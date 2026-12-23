/**
 * One delivery day as a film: where every truck is at any minute.
 *
 * The times come from the same estimate the rest of the app shows (stopTimes): the route's own driving and
 * unloading time spread over its legs. This file only puts them on the road: it finds the place of every
 * stop on the route line and moves the truck along the line between them.
 */
import type { RouteInsight } from '../services/routeInsights';
import { stopTimes } from '../services/stopTimes';
import { calculateDistance } from '../services/geo';
import { ReceivingWindow, windowMiss } from './windows';

export type LatLngPair = [number, number];

export interface DayStop {
  name: string;
  code: string;
  lat: number;
  lng: number;
  /** minutes from midnight */
  arrive: number;
  leave: number;
  orders: number;
  /** delivered here (0 for a pickup of a store-to-store transfer) */
  volume: number;
  weight: number;
  /** goods taken here for another store */
  pickup: boolean;
  window: ReceivingWindow | null;
  /** minutes too early (negative) or too late (positive) for the store's receiving window; 0 = fine or unknown */
  miss: number;
  /** place on the route line, km from its start */
  at: number;
}

export interface TruckDay {
  id: string;
  /** short number on the route shield */
  no: string;
  name: string;
  color: string;
  truckName: string | null;
  /** where it goes, like the name on a road sign: the region with most stores, else the farthest store */
  direction: string;
  driver: string;
  phone: string;
  depart: number;
  back: number;
  stops: DayStop[];
  path: LatLngPair[];
  /** km along the line at every point of `path` */
  cum: number[];
  lineKm: number;
  /** route km as shown everywhere else */
  km: number;
  realRoad: boolean;
  volume: number;
  weight: number;
  /** fullest measure of the truck at its peak, % (null = no truck limits set) */
  loadPct: number | null;
  /** share of the peak load on board after leaving the depot (index 0) and after each stop */
  board: number[];
  insight: RouteInsight;
}

export interface DayPlan {
  trucks: TruckDay[];
  /** first departure and last return, minutes from midnight */
  start: number;
  end: number;
  volume: number;
  stops: number;
  km: number;
}

export interface DayPlanOptions {
  departure: number;
  depot: { lat: number; lng: number };
  /** route id → short number for the shield */
  numberOf?: (insight: RouteInsight, index: number) => string;
  /** receiving window of a store (code, name), when the directory knows it */
  windowOf?: (code: string, name: string) => ReceivingWindow | null;
}

const goodPoint = (p: { lat: number; lng: number }) =>
  Number.isFinite(p.lat) && Number.isFinite(p.lng) && !(p.lat === 0 && p.lng === 0) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;

/** km along a line at each of its points */
export function cumulativeKm(path: readonly LatLngPair[]): number[] {
  const cum = new Array<number>(path.length);
  let km = 0;
  for (let i = 0; i < path.length; i++) {
    if (i > 0) km += calculateDistance(path[i - 1][0], path[i - 1][1], path[i][0], path[i][1]);
    cum[i] = km;
  }
  return cum;
}

/**
 * Finds the stops on the route line, in visiting order. The line may pass the same place twice (out and back),
 * so the nearest point alone is not enough: the best match of the whole ordered sequence is taken, and among
 * equal places the one closest to the expected share of the way wins.
 * Returns km from the start of the line for every stop.
 */
export function placeStops(path: readonly LatLngPair[], cum: readonly number[], stops: readonly { lat: number; lng: number; share: number }[]): number[] {
  const n = stops.length;
  const segs = path.length - 1;
  const total = cum[cum.length - 1] || 0;
  if (n === 0) return [];
  if (segs < 1 || total <= 0) return stops.map(() => 0);
  const kLat = 110.57, kLng = 111.32 * Math.cos((path[0][0] * Math.PI) / 180);
  const X = path.map(p => p[1] * kLng), Y = path.map(p => p[0] * kLat);

  const prev = new Float64Array(segs);
  const best = new Float64Array(segs);
  const from: Int32Array[] = [];
  const kmAt: Float64Array[] = [];
  for (let i = 0; i < n; i++) {
    const sx = stops[i].lng * kLng, sy = stops[i].lat * kLat;
    const want = Math.min(1, Math.max(0, stops[i].share)) * total;
    const back = new Int32Array(segs);
    const place = new Float64Array(segs);
    let bestPrev = Infinity, bestPrevAt = 0;
    for (let j = 0; j < segs; j++) {
      const dx = X[j + 1] - X[j], dy = Y[j + 1] - Y[j];
      const len2 = dx * dx + dy * dy;
      const u = len2 > 0 ? Math.min(1, Math.max(0, ((sx - X[j]) * dx + (sy - Y[j]) * dy) / len2)) : 0;
      const px = X[j] + u * dx - sx, py = Y[j] + u * dy - sy;
      const km = cum[j] + u * (cum[j + 1] - cum[j]);
      place[j] = km;
      const cost = Math.sqrt(px * px + py * py) + 0.02 * Math.abs(km - want);
      if (i === 0) { best[j] = cost; back[j] = -1; continue; }
      if (prev[j] < bestPrev) { bestPrev = prev[j]; bestPrevAt = j; }
      best[j] = bestPrev + cost;
      back[j] = bestPrevAt;
    }
    from.push(back);
    kmAt.push(place);
    prev.set(best);
  }
  let j = 0;
  for (let k = 1; k < segs; k++) if (prev[k] < prev[j]) j = k;
  const out = new Array<number>(n);
  for (let i = n - 1; i >= 0; i--) { out[i] = kmAt[i][j]; if (i > 0) j = from[i][j]; }
  // two stops on one segment may come out in the wrong order: never let the truck drive backwards
  for (let i = 1; i < n; i++) if (out[i] < out[i - 1]) out[i] = out[i - 1];
  return out;
}

export function buildDayPlan(insights: readonly RouteInsight[], opts: DayPlanOptions): DayPlan {
  const { depot, departure } = opts;
  const trucks: TruckDay[] = [];
  insights.forEach((insight, index) => {
    if (insight.stops.length === 0) return;
    const { depart, arrivals, unload, back } = stopTimes(insight, departure);

    // first order of every store of the route, in visiting order (the same grouping as insight.stops)
    const firstOf = new Map<string, (typeof insight.orders)[number]>();
    const pickupOnly = new Map<string, boolean>();
    for (const o of insight.orders) {
      const key = o.customerName || o.id;
      if (!firstOf.has(key)) firstOf.set(key, o);
      pickupOnly.set(key, (pickupOnly.get(key) ?? true) && o.stopType === 'pickup');
    }
    const heads = [...firstOf.entries()];
    const points = heads.map(([, o]) => (goodPoint(o) ? { lat: o.lat, lng: o.lng } : { ...depot }));

    const drawn = insight.route.geometry;
    const path: LatLngPair[] = drawn && drawn.length > 1
      ? drawn
      : [[depot.lat, depot.lng], ...points.map(p => [p.lat, p.lng] as LatLngPair), [depot.lat, depot.lng]];
    const cum = cumulativeKm(path);
    const lineKm = cum[cum.length - 1] || 0;
    const legTotal = insight.stops.reduce((s, x) => s + x.legKm, 0) + insight.returnKm;
    let way = 0;
    const at = placeStops(path, cum, points.map((p, i) => { way += insight.stops[i]?.legKm ?? 0; return { ...p, share: legTotal > 0 ? way / legTotal : 0 }; }));

    const stops: DayStop[] = heads.map(([key, o], i) => {
      const s = insight.stops[i];
      const arrive = arrivals[i] ?? depart;
      const window = opts.windowOf?.(o.code || '', o.customerName || '') ?? null;
      return {
        name: s?.name ?? key, code: o.code || '', lat: points[i].lat, lng: points[i].lng,
        arrive, leave: arrive + unload, orders: s?.orders ?? 1, volume: s?.volume ?? 0, weight: s?.weight ?? 0,
        pickup: pickupOnly.get(key) === true, window, miss: windowMiss(window, arrive), at: at[i] ?? 0,
      };
    });

    trucks.push({
      id: insight.route.id,
      no: opts.numberOf?.(insight, index) ?? String(index + 1),
      name: insight.route.name,
      color: insight.route.color || '#4E5451',
      truckName: insight.truckName,
      direction: directionOf(insight, stops, depot),
      driver: insight.route.driverName?.trim() || '',
      phone: insight.route.driverPhone?.trim() || '',
      depart, back, stops, path, cum, lineKm,
      km: insight.km, realRoad: insight.isRealRoad,
      volume: insight.volume, weight: insight.weight, loadPct: insight.loadPct,
      board: boardShares(insight),
      insight,
    });
  });
  return {
    trucks,
    start: trucks.length ? Math.min(...trucks.map(t => t.depart)) : departure,
    end: trucks.length ? Math.max(...trucks.map(t => t.back)) : departure + 60,
    volume: trucks.reduce((s, t) => s + t.stops.reduce((a, x) => a + x.volume, 0), 0),
    stops: trucks.reduce((s, t) => s + t.stops.length, 0),
    km: trucks.reduce((s, t) => s + t.km, 0),
  };
}

function directionOf(insight: RouteInsight, stops: readonly DayStop[], depot: { lat: number; lng: number }): string {
  const regions = new Map<string, Set<string>>();
  for (const o of insight.orders) {
    const r = (o.region || '').trim();
    if (!r || r === '-') continue;
    if (!regions.has(r)) regions.set(r, new Set());
    regions.get(r)!.add(o.customerName);
  }
  const top = [...regions.entries()].sort((a, b) => b[1].size - a[1].size)[0];
  if (top) return top[0];
  let far = '', best = -1;
  for (const s of stops) {
    const d = calculateDistance(depot.lat, depot.lng, s.lat, s.lng);
    if (d > best) { best = d; far = s.name; }
  }
  return far;
}

/** How full the truck is (share of its own peak) after the depot and after each stop; transfers are picked up on the way */
function boardShares(insight: RouteInsight): number[] {
  const byWeight = (insight.wtPct ?? 0) > (insight.volPct ?? 0) || !(insight.volume > 0);
  const own = (o: RouteInsight['orders'][number]) => (byWeight ? o.weight : o.volume) || 0;
  const moved = (o: RouteInsight['orders'][number]) => (byWeight ? o.transferWeight : o.transferVolume) || 0;
  const picked = new Set(insight.orders.filter(o => o.stopType === 'pickup' && o.transferId).map(o => o.transferId));
  let load = insight.orders.reduce((s, o) => s + (o.stopType === 'pickup' || (o.stopType === 'drop' && picked.has(o.transferId)) ? 0 : own(o)), 0);
  const out = [load];
  const seen = new Map<string, number>();
  for (const o of insight.orders) {
    const key = o.customerName || o.id;
    load += o.stopType === 'pickup' ? moved(o) : -own(o);
    let i = seen.get(key);
    if (i === undefined) { i = seen.size; seen.set(key, i); }
    out[i + 1] = load;
  }
  const peak = Math.max(...out, 1e-9);
  return out.map(v => Math.max(0, v / peak));
}

export type TruckPhase = 'depot' | 'drive' | 'unload' | 'return' | 'done';

export interface TruckState {
  phase: TruckPhase;
  /** km along the route line */
  at: number;
  /** stop being served, or the next one; stops.length on the way back */
  stop: number;
  /** 0…1 inside the current leg or unloading */
  progress: number;
  /** stops completely served */
  served: number;
  /** delivered m³ so far (the current unloading counts in proportion) */
  delivered: number;
  /** share of the peak load still on board */
  board: number;
}

export function truckStateAt(truck: TruckDay, t: number): TruckState {
  const { stops, depart, back } = truck;
  const n = stops.length;
  const full = truck.board[0] ?? 0;
  if (t < depart) return { phase: 'depot', at: 0, stop: 0, progress: 0, served: 0, delivered: 0, board: full };
  let delivered = 0;
  let prevLeave = depart, prevAt = 0;
  for (let i = 0; i < n; i++) {
    const s = stops[i];
    if (t < s.arrive) {
      const p = s.arrive > prevLeave ? (t - prevLeave) / (s.arrive - prevLeave) : 1;
      return { phase: 'drive', at: prevAt + (s.at - prevAt) * p, stop: i, progress: p, served: i, delivered, board: truck.board[i] ?? 0 };
    }
    if (t < s.leave) {
      const p = (t - s.arrive) / (s.leave - s.arrive);
      const a = truck.board[i] ?? 0, b = truck.board[i + 1] ?? 0;
      return { phase: 'unload', at: s.at, stop: i, progress: p, served: i, delivered: delivered + s.volume * p, board: a + (b - a) * p };
    }
    delivered += s.volume;
    prevLeave = s.leave;
    prevAt = s.at;
  }
  if (t < back) {
    const p = back > prevLeave ? (t - prevLeave) / (back - prevLeave) : 1;
    return { phase: 'return', at: prevAt + (truck.lineKm - prevAt) * p, stop: n, progress: p, served: n, delivered, board: truck.board[n] ?? 0 };
  }
  return { phase: 'done', at: truck.lineKm, stop: n, progress: 1, served: n, delivered, board: truck.board[n] ?? 0 };
}

/** Index of the line segment that holds the given km */
export function segmentAt(cum: readonly number[], km: number): number {
  let lo = 0, hi = cum.length - 2;
  if (hi < 0) return 0;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cum[mid] <= km) lo = mid; else hi = mid - 1;
  }
  return lo;
}

export function pointAt(truck: Pick<TruckDay, 'path' | 'cum'>, km: number): LatLngPair {
  const { path, cum } = truck;
  if (path.length === 1) return path[0];
  const i = segmentAt(cum, km);
  const len = cum[i + 1] - cum[i];
  const u = len > 0 ? Math.min(1, Math.max(0, (km - cum[i]) / len)) : 0;
  return [path[i][0] + (path[i + 1][0] - path[i][0]) * u, path[i][1] + (path[i + 1][1] - path[i][1]) * u];
}

export interface FleetNow {
  driving: number;
  unloading: number;
  returning: number;
  atDepot: number;
  done: number;
  served: number;
  delivered: number;
  km: number;
}

export function fleetAt(plan: DayPlan, t: number): FleetNow {
  const f: FleetNow = { driving: 0, unloading: 0, returning: 0, atDepot: 0, done: 0, served: 0, delivered: 0, km: 0 };
  for (const truck of plan.trucks) {
    const s = truckStateAt(truck, t);
    if (s.phase === 'drive') f.driving++;
    else if (s.phase === 'unload') f.unloading++;
    else if (s.phase === 'return') f.returning++;
    else if (s.phase === 'depot') f.atDepot++;
    else f.done++;
    f.served += s.served;
    f.delivered += s.delivered;
    f.km += truck.lineKm > 0 ? truck.km * (s.at / truck.lineKm) : 0;
  }
  return f;
}
