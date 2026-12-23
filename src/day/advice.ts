/**
 * Advice for a finished plan: small, safe changes with their price in km and trucks.
 *
 *  add    — orders without a route that still fit into the trucks of the plan
 *  close  — a route whose stores fit into the other trucks: one truck stays home
 *  move   — a store that is on the way of another truck
 *  order  — a shorter visiting order inside one route
 *  depart — another departure, so that the truck does not wait at a closed store
 *
 * Every variant passes the same limits as the routers (checkHardLimits, the truck of the route, overload
 * tolerance, dates and slots). Locked routes and stores are never touched; routes with store-to-store
 * transfers are left alone (their stop order has its own rules).
 * Distances: learned road km when known, otherwise the straight line stretched to the road km of this plan.
 */
import type { Order } from '../types';
import type { RoutingLimits } from '../services/routingService';
import type { RouteInsight } from '../services/routeInsights';
import { calculateDistance } from '../services/geo';
import { checkHardLimits, truckFits } from '../services/optimizer/ConstraintValidator';
import { isTransfer } from '../services/transfers';
import { pricesOf } from '../services/money';
import { DayPlan, TruckDay } from './sim';
import { windowMiss } from './windows';

export interface PlanChange {
  /** new visiting order of the changed routes */
  orderIds: Record<string, string[]>;
  /** routes that disappear */
  removed: string[];
  /** new departures, minutes from midnight */
  departures: Record<string, number>;
}

export type AdviceKind = 'add' | 'close' | 'move' | 'order' | 'depart';

export interface Advice {
  id: string;
  kind: AdviceKind;
  /** touched routes; for close and move the first one gives, the others take */
  routes: string[];
  stores: string[];
  orders: number;
  volume: number;
  /** km saved (negative: the plan gets longer) */
  km: number;
  /** trucks that stay home */
  trucks: number;
  /** depart: the old and the new time, minutes from midnight */
  from?: number;
  to?: number;
  change: PlanChange;
}

export interface AdviceInput {
  insights: readonly RouteInsight[];
  orders: readonly Order[];
  limits: RoutingLimits;
  plan: DayPlan;
  depot: { lat: number; lng: number };
  /** learned road km between two points, when known */
  roadKm?: (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => number | undefined;
}

interface Stop { key: string; orders: Order[]; lat: number; lng: number; volume: number; fixed: boolean }
interface Work { id: string; stops: Stop[]; truckId?: string; date: string }

const EMPTY: PlanChange = { orderIds: {}, removed: [], departures: {} };
const usable = (o: Order) => Number.isFinite(o.lat) && Number.isFinite(o.lng) && !(o.lat === 0 && o.lng === 0);

export function planAdvice(input: AdviceInput): Advice[] {
  const { insights, orders, limits, plan, depot } = input;
  const out: Advice[] = [];

  // --- distances -------------------------------------------------------------------------------------------
  let road = 0, straight = 0;
  for (const i of insights) {
    if (!i.isRealRoad) continue;
    let prev: { lat: number; lng: number } = depot, km = 0;
    for (const o of i.orders) if (usable(o)) { km += calculateDistance(prev.lat, prev.lng, o.lat, o.lng); prev = o; }
    km += calculateDistance(prev.lat, prev.lng, depot.lat, depot.lng);
    road += i.km; straight += km;
  }
  const stretch = straight > 0 ? Math.max(1, road / straight) : 1;
  const memo = new Map<{ lat: number; lng: number }, Map<{ lat: number; lng: number }, number>>();
  const d = (a: { lat: number; lng: number }, b: { lat: number; lng: number }): number => {
    if (a === b) return 0;
    let row = memo.get(a);
    if (!row) { row = new Map(); memo.set(a, row); }
    let km = row.get(b);
    if (km === undefined) {
      km = input.roadKm?.(a, b) ?? calculateDistance(a.lat, a.lng, b.lat, b.lng) * stretch;
      row.set(b, km);
    }
    return km;
  };
  const length = (stops: readonly Stop[]) => {
    if (!stops.length) return 0;
    let km = d(depot, stops[0]);
    for (let i = 1; i < stops.length; i++) km += d(stops[i - 1], stops[i]);
    return km + d(stops[stops.length - 1], depot);
  };
  const insertCost = (stops: readonly Stop[], s: Stop) => {
    let best = Infinity, at = 0;
    for (let k = 0; k <= stops.length; k++) {
      const p = k > 0 ? stops[k - 1] : depot, q = k < stops.length ? stops[k] : depot;
      const c = d(p, s) + d(s, q) - d(p, q);
      if (c < best) { best = c; at = k; }
    }
    return { km: best, at };
  };

  // --- what may be moved ----------------------------------------------------------------------------------
  const lockedRoutes = new Set(limits.lockedRoutes ?? []);
  const bound = new Set<string>([...Object.keys(limits.lockedStops ?? {}), ...(limits.mustStayTogether ?? []).flat()]);
  const group = (list: readonly Order[], byDate = false): Stop[] => {
    const by = new Map<string, Stop>();
    for (const o of list) {
      const name = o.customerName || o.id;
      // orders without a route may be for different days: each day is its own delivery
      const key = byDate ? `${name}\n${o.shippingDate || ''}\n${o.timeSlot || ''}` : name;
      const s = by.get(key);
      if (s) { s.orders.push(o); s.volume += o.volume || 0; s.fixed ||= bound.has(o.id) || !!o.isLocked; }
      else by.set(key, { key: name, orders: [o], lat: o.lat, lng: o.lng, volume: o.volume || 0, fixed: bound.has(o.id) || !!o.isLocked });
    }
    return [...by.values()];
  };
  const work: Work[] = [];
  for (const i of insights) {
    if (!i.orders.length || lockedRoutes.has(i.route.id) || i.route.isLocked || i.route.barrierStatus) continue;
    if (i.orders.some(o => isTransfer(o) || !usable(o))) continue;
    work.push({ id: i.route.id, stops: group(i.orders), truckId: i.route.truckTypeId, date: i.orders[0].shippingDate || '' });
  }
  const truckOf = (w: Work) => limits.truckTypes?.find(t => t.id === w.truckId);
  const fits = (w: Work, stops: readonly Stop[]) => {
    const list = stops.flatMap(s => s.orders);
    if (!checkHardLimits(list, limits)) return false;
    const truck = truckOf(w);
    return !truck || truckFits(list, truck, limits);
  };
  const idsOf = (stops: readonly Stop[]) => stops.flatMap(s => s.orders.map(o => o.id));
  const sum = (stops: readonly Stop[]) => ({ orders: stops.reduce((n, s) => n + s.orders.length, 0), volume: stops.reduce((n, s) => n + s.volume, 0) });
  const planKm = Math.max(1, plan.km);
  const round = (km: number) => Math.round(km * 10) / 10;

  /** puts every store into its cheapest truck that has room; null when one of them fits nowhere */
  const spread = (stores: readonly Stop[], targets: readonly Work[], allOrNothing: boolean) => {
    const state = new Map(targets.map(w => [w.id, w.stops]));
    const placed: Stop[] = [];
    let km = 0;
    for (const s of [...stores].sort((a, b) => b.volume - a.volume)) {
      let best: { w: Work; km: number; at: number } | null = null;
      for (const w of targets) {
        const c = insertCost(state.get(w.id)!, s);
        if (best && c.km >= best.km) continue;
        const next = state.get(w.id)!.slice();
        next.splice(c.at, 0, s);
        if (fits(w, next)) best = { w, ...c };
      }
      if (!best) { if (allOrNothing) return null; continue; }
      const next = state.get(best.w.id)!.slice();
      next.splice(best.at, 0, s);
      state.set(best.w.id, next);
      placed.push(s);
      km += best.km;
    }
    const changed = targets.filter(w => state.get(w.id) !== w.stops);
    return { placed, km, changed, orderIds: Object.fromEntries(changed.map(w => [w.id, idsOf(state.get(w.id)!)])) };
  };

  // --- 1. orders without a route --------------------------------------------------------------------------
  const free = group(orders.filter(o => o.status !== 'in-route' && usable(o) && !isTransfer(o)), true);
  if (free.length && work.length) {
    const r = spread(free, work, false);
    if (r && r.placed.length) {
      out.push({
        id: 'add', kind: 'add', routes: r.changed.map(w => w.id), stores: r.placed.map(s => s.key), ...sum(r.placed),
        km: round(-r.km), trucks: 0, change: { ...EMPTY, orderIds: r.orderIds },
      });
    }
  }

  // --- 2. a route that can be given away ------------------------------------------------------------------
  // a truck less is worth the extra km the dispatcher's own costs say (router settings: price of a route and of a km)
  const prices = pricesOf(limits);
  const kmPerTruck = prices && prices.km > 0 ? (prices.truck + prices.toll) / prices.km : 0;
  const byLoad = insights.filter(i => work.some(w => w.id === i.route.id)).sort((a, b) => (a.loadPct ?? 0) - (b.loadPct ?? 0));
  let close: Advice | null = null;
  for (const i of byLoad) {
    const w = work.find(x => x.id === i.route.id)!;
    if (w.stops.some(s => s.fixed) || work.length < 2) continue;
    const r = spread(w.stops, work.filter(x => x !== w), true);
    if (!r) continue;
    const saved = length(w.stops) - r.km;
    if (saved < -kmPerTruck * 0.8 || (close && round(saved) <= close.km)) continue;
    close = {
      id: `close-${w.id}`, kind: 'close', routes: [w.id, ...r.changed.map(x => x.id)], stores: w.stops.map(s => s.key), ...sum(w.stops),
      km: round(saved), trucks: 1, change: { ...EMPTY, orderIds: r.orderIds, removed: [w.id] },
    };
  }
  // the most profitable one only: the next one is looked for on the changed plan
  if (close) out.push(close);
  const closing = new Set(out.filter(a => a.kind === 'close').flatMap(a => a.routes));

  // --- 3. a better visiting order inside a route ----------------------------------------------------------
  const reordered = new Set<string>();
  for (const w of work) {
    if (w.stops.length < 3) continue;
    const before = length(w.stops);
    const next = shorten(w.stops, d, depot);
    const saved = before - length(next);
    if (saved < Math.max(2, before * 0.03)) continue;
    reordered.add(w.id);
    if (closing.has(w.id)) continue;
    out.push({
      id: `order-${w.id}`, kind: 'order', routes: [w.id], stores: [], ...sum(w.stops),
      km: round(saved), trucks: 0, change: { ...EMPTY, orderIds: { [w.id]: idsOf(next) } },
    });
  }

  // --- 4. a store that is on the way of another truck -----------------------------------------------------
  const moves: Advice[] = [];
  const least = Math.max(2, planKm * 0.005);
  for (const w of work) {
    if (closing.has(w.id) || reordered.has(w.id) || w.stops.length < 2) continue;
    for (let k = 0; k < w.stops.length; k++) {
      const s = w.stops[k];
      if (s.fixed) continue;
      const p = k > 0 ? w.stops[k - 1] : depot, q = k + 1 < w.stops.length ? w.stops[k + 1] : depot;
      const gain = d(p, s) + d(s, q) - d(p, q);
      if (gain < least) continue;
      let best: { to: Work; km: number; stops: Stop[] } | null = null;
      for (const to of work) {
        if (to === w || closing.has(to.id) || reordered.has(to.id)) continue;
        const c = insertCost(to.stops, s);
        if (gain - c.km < least || (best && gain - c.km <= best.km)) continue;
        const next = to.stops.slice();
        next.splice(c.at, 0, s);
        if (fits(to, next)) best = { to, km: gain - c.km, stops: next };
      }
      if (!best) continue;
      moves.push({
        id: `move-${w.id}-${s.key}`, kind: 'move', routes: [w.id, best.to.id], stores: [s.key], ...sum([s]), km: round(best.km), trucks: 0,
        change: { ...EMPTY, orderIds: { [w.id]: idsOf(w.stops.filter(x => x !== s)), [best.to.id]: idsOf(best.stops) } },
      });
    }
  }
  moves.sort((a, b) => b.km - a.km);
  const touched = new Set<string>();
  for (const m of moves) {
    // independent moves only: each one keeps its price when another is applied
    if (m.routes.some(r => touched.has(r))) continue;
    m.routes.forEach(r => touched.add(r));
    out.push(m);
    if (touched.size >= 8) break;
  }

  // --- 5. departure for the receiving windows -------------------------------------------------------------
  for (const truck of plan.trucks) {
    const best = betterDeparture(truck);
    if (best === null || lockedRoutes.has(truck.id)) continue;
    const early = truck.stops.filter(s => s.miss !== 0);
    out.push({
      id: `depart-${truck.id}`, kind: 'depart', routes: [truck.id], stores: early.map(s => s.name), orders: early.length, volume: 0,
      km: 0, trucks: 0, from: truck.depart, to: best, change: { ...EMPTY, departures: { [truck.id]: best } },
    });
  }
  return out;
}

const STEP = 5;
/** The departure closest to the current one that brings the truck into every receiving window it can; null = nothing to gain */
export function betterDeparture(truck: TruckDay): number | null {
  const misses = (shift: number) => truck.stops.reduce((n, s) => n + (windowMiss(s.window, s.arrive + shift) !== 0 ? 1 : 0), 0);
  const now = misses(0);
  if (now === 0) return null;
  let best = 0, bestMisses = now;
  for (let shift = STEP; shift <= 360; shift += STEP) {
    for (const s of [shift, -shift]) {
      if (truck.depart + s < 0 || truck.depart + s >= 1440 || (s < 0 && -s > 180)) continue;
      const m = misses(s);
      if (m < bestMisses) { bestMisses = m; best = s; }
    }
    if (bestMisses === 0) break;
  }
  return best === 0 ? null : Math.round((truck.depart + best) / STEP) * STEP;
}

/** 2-opt and single-stop moves until nothing gets shorter (routes have a few dozen stops at most) */
function shorten(stops: readonly Stop[], d: (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => number, depot: { lat: number; lng: number }): Stop[] {
  const seq = stops.slice();
  const n = seq.length;
  const pt = (k: number) => (k < 0 || k >= n ? depot : seq[k]);
  const len = (list: readonly Stop[]) => {
    let km = d(depot, list[0]);
    for (let i = 1; i < list.length; i++) km += d(list[i - 1], list[i]);
    return km + d(list[list.length - 1], depot);
  };
  for (let pass = 0; pass < 30; pass++) {
    let better = false;
    for (let i = 0; i < n - 1; i++) {
      for (let j = i + 1; j < n; j++) {
        const cut = d(pt(i - 1), pt(i)) + d(pt(j), pt(j + 1)) - d(pt(i - 1), pt(j)) - d(pt(i), pt(j + 1));
        if (cut <= 1e-6) continue;
        const next = [...seq.slice(0, i), ...seq.slice(i, j + 1).reverse(), ...seq.slice(j + 1)];
        // road km differ by direction: accept only what is shorter as a whole
        if (len(next) < len(seq) - 1e-6) { seq.splice(0, n, ...next); better = true; }
      }
    }
    for (let i = 0; i < n; i++) {
      const s = seq[i];
      const rest = seq.filter((_, k) => k !== i);
      let bestKm = len(seq), bestAt = -1;
      for (let k = 0; k <= rest.length; k++) {
        const km = len([...rest.slice(0, k), s, ...rest.slice(k)]);
        if (km < bestKm - 1e-6) { bestKm = km; bestAt = k; }
      }
      if (bestAt >= 0) { rest.splice(bestAt, 0, s); seq.splice(0, n, ...rest); better = true; }
    }
    if (!better) break;
  }
  return seq;
}
