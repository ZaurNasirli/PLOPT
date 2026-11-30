/**
 * Orders bigger than a truck: split into parts before routing.
 *
 * The capacity of an order is the biggest truck it may ride in (its allowed truck type and every
 * smaller one), capped by the general weight / volume / lines limits. An order that does not fit even
 * with the allowed overload is cut into full-truck parts plus the rest:
 *   25 m³, trucks of 10 m³ → 10 + 10 + 5.
 * Weight, volume and lines are split in the same proportion, by the dimension that binds first.
 * A store-to-store transfer is split as pairs (every part keeps its own pickup).
 */
import type { Order } from '../types';
import type { RoutingLimits } from './routingService';
import { loadToleranceRatio } from './optimizer/ConstraintValidator';

export interface Capacity { w: number; v: number; s: number }

/** Biggest load one truck may carry for this order (Infinity = no limit on that dimension) */
export function orderCapacity(o: Pick<Order, 'allowedTruckType'>, limits: RoutingLimits): Capacity {
  let w = Infinity, v = Infinity;
  const trucks = limits.truckTypes ?? [];
  if (trucks.length) {
    let maxRank = Infinity;
    if (o.allowedTruckType) {
      const norm = o.allowedTruckType.trim().toLowerCase();
      const allowed = trucks.find(t => t.id.toLowerCase() === norm || t.name.trim().toLowerCase() === norm);
      if (allowed) maxRank = allowed.rank;
    }
    const fitting = trucks.filter(t => t.rank <= maxRank);
    const pool = fitting.length ? fitting : trucks;
    const biggest = [...pool].sort((a, b) => b.maxVolume - a.maxVolume || b.maxWeight - a.maxWeight)[0];
    if (biggest.maxVolume > 0) v = biggest.maxVolume;
    if (biggest.maxWeight > 0) w = biggest.maxWeight;
  }
  if (limits.maxVolume > 0) v = Math.min(v, limits.maxVolume);
  if (limits.maxWeight > 0) w = Math.min(w, limits.maxWeight);
  const s = limits.maxSatir > 0 ? limits.maxSatir : Infinity;
  return { w, v, s };
}

/** Shares of the order (summing to 1) for its parts; [1] when it fits one truck */
export function splitShares(load: Capacity, cap: Capacity, tol: number): number[] {
  const dims: Array<[number, number]> = [[load.v, cap.v], [load.w, cap.w], [load.s, cap.s]];
  const over = (share: number) => dims.some(([x, c]) => x > 0 && Number.isFinite(c) && c > 0 && share * x > c * tol + 1e-9);
  if (!over(1)) return [1];
  // a full part: as much as the dimension that binds first allows
  const full = Math.min(...dims.filter(([x, c]) => x > 0 && Number.isFinite(c) && c > 0).map(([x, c]) => c / x));
  if (!(full > 0) || full >= 1) return [1];
  const shares: number[] = [];
  let rest = 1;
  while (over(rest) && shares.length < 500) { shares.push(full); rest -= full; }
  if (rest > 1e-6) shares.push(rest);
  return shares;
}

const round = (x: number, d = 3) => Math.round(x * 10 ** d) / 10 ** d;

/** Splits a total into parts by shares; rounded, the last part takes the rounding rest so the sum stays exact */
function splitAmount(total: number, shares: number[], digits: number): number[] {
  const parts = shares.map(sh => round(total * sh, digits));
  parts[parts.length - 1] = round(total - parts.slice(0, -1).reduce((a, b) => a + b, 0), digits);
  return parts;
}

export interface SplitResult {
  /** the input list with every oversized order replaced by its parts (same positions) */
  orders: Order[];
  /** id of a split order → its parts */
  parts: Map<string, Order[]>;
  splitCount: number;
  partCount: number;
}

export function splitOversizedOrders(orders: Order[], limits: RoutingLimits): SplitResult {
  const tol = loadToleranceRatio(limits);
  const parts = new Map<string, Order[]>();
  const pickupOf = new Map<string, Order>();
  for (const o of orders) if (o.stopType === 'pickup' && o.transferId) pickupOf.set(o.transferId, o);

  for (const o of orders) {
    if (o.stopType === 'pickup') continue; // split together with its drop
    const shares = splitShares({ w: o.weight || 0, v: o.volume || 0, s: o.satir || 0 }, orderCapacity(o, limits), tol);
    if (shares.length < 2) continue;
    const n = shares.length;
    const w = splitAmount(o.weight || 0, shares, 3);
    const v = splitAmount(o.volume || 0, shares, 3);
    const s = splitAmount(o.satir || 0, shares, 0);
    const pickup = o.stopType === 'drop' && o.transferId ? pickupOf.get(o.transferId) : undefined;
    const list: Order[] = [];
    const pickups: Order[] = [];
    shares.forEach((_, k) => {
      const tag = `~p${k + 1}`;
      const transferId = pickup ? `${o.transferId}${tag}` : o.transferId;
      list.push({
        ...o,
        id: `${o.id}${tag}`,
        orderNumber: `${o.orderNumber}/${k + 1}`,
        weight: w[k], volume: v[k], satir: s[k],
        transferId,
        splitFrom: o.id, splitPart: k + 1, splitTotal: n,
        status: 'not-in-route', routeId: undefined,
      });
      if (pickup) {
        pickups.push({
          ...pickup,
          id: `${pickup.id}${tag}`,
          orderNumber: `${pickup.orderNumber}/${k + 1}`,
          transferId,
          transferWeight: w[k], transferVolume: v[k],
          splitFrom: pickup.id, splitPart: k + 1, splitTotal: n,
          status: 'not-in-route', routeId: undefined,
        });
      }
    });
    parts.set(o.id, list);
    if (pickup) parts.set(pickup.id, pickups);
  }

  if (!parts.size) return { orders, parts, splitCount: 0, partCount: 0 };
  const out = orders.flatMap(o => parts.get(o.id) ?? [o]);
  const drops = [...parts.values()].filter(l => l[0]?.stopType !== 'pickup');
  return { orders: out, parts, splitCount: drops.length, partCount: drops.reduce((a, l) => a + l.length, 0) };
}
