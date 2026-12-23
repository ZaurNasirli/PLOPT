/** Clock helpers and the estimated times of a route's stops (shared by the time view, the day page and the driver sheets). */
import type { Route } from '../types';
import type { RouteInsight } from './routeInsights';

/** "07:00" → 420 */
export function parseClock(v: string, fallback: number): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(v || '');
  if (!m) return fallback;
  const h = Number(m[1]); const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : fallback;
}

/** 420 → "07:00" (wraps past midnight) */
export function clock(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** The truck's own departure when it is set, otherwise the common one */
export function departureOf(route: Pick<Route, 'departureMin'>, common: number): number {
  return typeof route.departureMin === 'number' && Number.isFinite(route.departureMin) ? route.departureMin : common;
}

/**
 * Estimated arrival at each stop and the return to the depot.
 * The route's own driving and unloading time (from the router settings) is spread over its legs:
 * driving in proportion to the leg length, unloading evenly between the stops.
 */
export function stopTimes(insight: RouteInsight, departure: number): { depart: number; arrivals: number[]; unload: number; back: number } {
  const depart = departureOf(insight.route, departure);
  // spread over the legs themselves, so the last stop plus the way back always ends at the return time
  const legTotal = insight.stops.reduce((sum, s) => sum + s.legKm, 0) + insight.returnKm;
  const perKm = legTotal > 0 ? insight.drivingMin / legTotal : 0;
  const unload = insight.stops.length ? insight.serviceMin / insight.stops.length : 0;
  let t = depart;
  const arrivals = insight.stops.map(s => {
    t += s.legKm * perKm;
    const at = t;
    t += unload;
    return at;
  });
  return { depart, arrivals, unload, back: depart + insight.totalMin };
}
