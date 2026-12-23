/** Puts an accepted advice into the plan: new visiting orders, a closed route, another departure. */
import type { Order, Route } from '../types';
import { calculateStraightRouteDistance } from '../services/distanceHelper';
import type { PlanChange } from './advice';

/**
 * Returns new lists; `reroute` holds the routes whose road line has to be asked again.
 * Until the road service answers, such a route shows straight km and has no road line.
 */
export function applyPlanChange(routes: readonly Route[], orders: readonly Order[], change: PlanChange): { routes: Route[]; orders: Order[]; reroute: string[] } {
  const byId = new Map(orders.map(o => [o.id, o]));
  const removed = new Set(change.removed);
  const owner = new Map<string, string>();
  const reroute: string[] = [];
  const nextRoutes = routes.filter(r => !removed.has(r.id)).map(r => {
    let next = r;
    const ids = change.orderIds[r.id];
    if (ids) {
      ids.forEach(id => owner.set(id, r.id));
      const km = calculateStraightRouteDistance(ids.map(id => byId.get(id)).filter((o): o is Order => Boolean(o)));
      reroute.push(r.id);
      next = {
        ...next, orderIds: ids, distance: km, straightDistanceKm: km, roadDistanceKm: undefined, roadDurationMin: undefined,
        isRealRoad: false, geometry: undefined, routingSource: r.routingSource === 'AI_GEMINI' ? 'AI_GEMINI' : 'HAVERSINE',
        drivingDurationMin: undefined, durationMinutes: undefined, totalDurationMin: undefined, noTruck: ids.length ? next.noTruck : undefined,
      };
    }
    if (change.departures[r.id] !== undefined) next = { ...next, departureMin: change.departures[r.id] };
    return next;
  }).filter(r => r.orderIds.length > 0);
  const kept = new Set(nextRoutes.map(r => r.id));
  const nextOrders = orders.map(o => {
    const to = owner.get(o.id);
    if (to) return o.routeId === to && o.status === 'in-route' ? o : { ...o, status: 'in-route' as const, routeId: to };
    // an order of a closed route that found no place goes back to the list
    if (o.routeId && removed.has(o.routeId) && !kept.has(o.routeId)) return { ...o, status: 'not-in-route' as const, routeId: undefined };
    return o;
  });
  return { routes: nextRoutes, orders: nextOrders, reroute: reroute.filter(id => kept.has(id)) };
}
