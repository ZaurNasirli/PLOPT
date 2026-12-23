/** Two plans side by side in the same numbers as on the plan sign: way, trucks, time, load, orders, money. */
import type { Order, Route } from '../types';
import type { RoutingLimits } from './routingService';
import { calculateStraightRouteDistance } from './distanceHelper';
import { buildRouteInsights, type RouteInsight } from './routeInsights';
import { moneyOf, pricesOf } from './money';

export interface PlanNumbers {
  trucks: number;
  km: number;
  /** all trucks together; null = the two plans were timed in different ways, so the times say nothing */
  minutes: number | null;
  /** average load of the trucks, %; null = no truck is known */
  load: number | null;
  ordersIn: number;
  ordersAll: number;
  /** by the dispatcher's tariffs; null = none are set */
  money: number | null;
}

export interface PlanComparison {
  before: PlanNumbers;
  after: PlanNumbers;
  routesBefore: RouteInsight[];
  routesAfter: RouteInsight[];
  /** the way of both plans is measured in straight lines */
  straight: boolean;
}

export interface Snapshot { routes: Route[]; orders: Order[] }

/** A saved plan with the road distances measured since then: they arrive some seconds after the calculation */
export function withRoads(saved: Snapshot, now: Route[]): Snapshot {
  const measured = new Map(now.filter(r => r.isRealRoad).map(r => [r.id, r]));
  const routes = saved.routes.map(r => {
    const m = r.isRealRoad ? undefined : measured.get(r.id);
    if (!m || m.orderIds.join() !== r.orderIds.join()) return r;
    return { ...r, isRealRoad: true, distance: m.distance, roadDistanceKm: m.roadDistanceKm, roadDurationMin: m.roadDurationMin, durationMinutes: m.durationMinutes, routingSource: m.routingSource };
  });
  return { ...saved, routes };
}

export function comparePlans(before: Snapshot, after: Snapshot, limits: RoutingLimits): PlanComparison {
  const a = buildRouteInsights(before.routes, before.orders, limits);
  const b = buildRouteInsights(after.routes, after.orders, limits);
  const byRoad = (list: RouteInsight[]) => list.every(i => i.isRealRoad);
  // a plan measured by road and one measured straight cannot be compared: then both are measured straight
  const straight = !(byRoad(a) && byRoad(b));
  const timed = !straight || (!a.some(i => i.isRealRoad) && !b.some(i => i.isRealRoad));
  const prices = pricesOf(limits);

  const numbers = (list: RouteInsight[], orders: Order[]): PlanNumbers => {
    const sum = (value: (i: RouteInsight) => number) => list.reduce((s, i) => s + value(i), 0);
    const km = Math.round(sum(i => (straight ? calculateStraightRouteDistance(i.orders) : i.km)) * 10) / 10;
    const loads = list.map(i => i.loadPct).filter((v): v is number => v !== null);
    const kg = sum(i => i.orders.reduce((s, o) => s + (o.weight || 0), 0));
    const serviceMin = sum(i => i.serviceMin);
    // plans timed in different ways are paid by the same average speed
    const minutes = timed ? sum(i => i.totalMin) : (km / 38) * 60 + serviceMin;
    return {
      trucks: list.length,
      km,
      minutes: timed ? minutes : null,
      load: loads.length ? Math.round(loads.reduce((s, v) => s + v, 0) / loads.length) : null,
      ordersIn: sum(i => i.orders.length),
      ordersAll: orders.length,
      money: prices ? Math.round(moneyOf({ trucks: list.length, km, minutes, stores: sum(i => i.stopsCount), kg }, prices)) : null,
    };
  };

  return { before: numbers(a, before.orders), after: numbers(b, after.orders), routesBefore: a, routesAfter: b, straight };
}

export type PlanVerdict =
  | { kind: 'first' | 'orders' | 'sameCost' | 'sameWay' }
  | { kind: 'cheaper' | 'dearer' | 'shorter' | 'longer'; by: number };

/** The one thing to say about the new plan: more orders on the road first, then money, then the way */
export function planVerdict({ before, after }: Pick<PlanComparison, 'before' | 'after'>): PlanVerdict {
  if (before.trucks === 0) return { kind: 'first' };
  if (before.ordersIn !== after.ordersIn) return { kind: 'orders' };
  if (before.money !== null && after.money !== null) {
    const by = after.money - before.money;
    return by === 0 ? { kind: 'sameCost' } : { kind: by < 0 ? 'cheaper' : 'dearer', by: Math.abs(by) };
  }
  const by = after.km - before.km;
  return Math.abs(by) < 0.5 ? { kind: 'sameWay' } : { kind: by < 0 ? 'shorter' : 'longer', by: Math.abs(by) };
}
