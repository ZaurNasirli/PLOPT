// Detours around road barriers with the public OSRM server, used when Valhalla (which can exclude
// roads directly) is unavailable. OSRM cannot be told to avoid a road, so a barrier-free path is found by:
//   1. asking OSRM for alternative routes between two points and taking the fastest one that does not
//      touch any active barrier;
//   2. if every alternative still goes through, routing via a point beside the barrier (rings of points
//      around it, nearest detours first) and taking the fastest barrier-free result.
// Every result is a real road path on the OSRM scale, so its km and minutes fit the routing matrix.

import { RoadBarrier } from '../../types';
import { anyBarrierTouchesPath, barrierTouchesPath } from './barrierStore';
import { LatLng, circleRingLonLat, haversineMeters } from './geometry';

const OSRM_ROUTE_ENDPOINTS = [
  'https://router.project-osrm.org/route/v1/driving/',
  'https://routing.openstreetmap.de/routed-car/route/v1/driving/'
];
const TIMEOUT_MS = 8000;
/** via points tried per leg when no alternative avoids the barriers */
const MAX_VIA_TRIES = 8;

export interface DetourPath {
  /** [lat, lng] */
  coordinates: [number, number][];
  distanceKm: number;
  durationMinutes: number;
}

const cache = new Map<string, DetourPath | null>();
const key = (pts: LatLng[], extra: string) => `${extra}#${pts.map(p => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join(';')}`;

/** Routes between the points (alternatives only for two points), or null when OSRM cannot be reached */
export async function osrmRoutes(points: LatLng[], alternatives: boolean): Promise<DetourPath[] | null> {
  const coords = points.map(p => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(';');
  const query = `?overview=full&geometries=geojson${alternatives && points.length === 2 ? '&alternatives=3' : ''}`;
  for (const base of OSRM_ROUTE_ENDPOINTS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(base + coords + query, { signal: controller.signal });
      if (!res.ok) continue;
      const data = await res.json();
      if (data?.code !== 'Ok' || !Array.isArray(data.routes) || !data.routes.length) continue;
      return data.routes.map((r: { geometry: { coordinates: [number, number][] }; distance: number; duration: number }) => ({
        coordinates: r.geometry.coordinates.map(c => [c[1], c[0]] as [number, number]),
        distanceKm: Math.round((r.distance / 1000) * 1000) / 1000,
        durationMinutes: Math.round((r.duration / 60) * 100) / 100,
      }));
    } catch {
      // next endpoint
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

/** Centre and size of a barrier, for placing via points around it */
function barrierCircle(b: RoadBarrier): { centre: LatLng; radius: number } {
  if (b.kind === 'zone') return { centre: { lat: b.lat, lng: b.lng }, radius: b.radiusMeters || 200 };
  if (b.kind === 'street') {
    const pts = (b.path || []).flat();
    if (pts.length) {
      const centre = { lat: pts.reduce((s, p) => s + p[0], 0) / pts.length, lng: pts.reduce((s, p) => s + p[1], 0) / pts.length };
      const radius = Math.max(...pts.map(p => haversineMeters(centre, { lat: p[0], lng: p[1] })));
      return { centre, radius };
    }
  }
  return { centre: { lat: b.lat, lng: b.lng }, radius: 30 };
}

/** Points around the barriers on the way, nearest detours (a → v → b by straight line) first */
export function viaCandidates(a: LatLng, b: LatLng, touched: RoadBarrier[]): LatLng[] {
  const out: LatLng[] = [];
  for (const bar of touched.slice(0, 2)) {
    const { centre, radius } = barrierCircle(bar);
    for (const extra of [300, 700, 1300]) {
      for (const [lng, lat] of circleRingLonLat(centre, radius + extra, 8).slice(0, 8)) out.push({ lat, lng });
    }
  }
  const straight = (v: LatLng) => haversineMeters(a, v) + haversineMeters(v, b);
  return out.sort((x, y) => straight(x) - straight(y));
}

/**
 * Fastest barrier-free road path a → b. Null when OSRM is unreachable or nothing barrier-free was found
 * within the tries. `base` is the plain fastest path when already known (saves a request).
 */
export async function osrmDetourLeg(a: LatLng, b: LatLng, barriers: RoadBarrier[]): Promise<DetourPath | null> {
  if (!barriers.length) return null;
  const k = key([a, b], barriers.map(x => x.id).sort().join(','));
  if (cache.has(k)) return cache.get(k)!;
  let best: DetourPath | null = null;
  const consider = (p: DetourPath) => {
    if (anyBarrierTouchesPath(barriers, p.coordinates)) return;
    if (!best || p.durationMinutes < best.durationMinutes) best = p;
  };
  const alts = await osrmRoutes([a, b], true);
  if (!alts) return null; // OSRM unreachable: do not cache, try again next time
  alts.forEach(consider);
  if (!best) {
    const touched = barriers.filter(bar => alts.some(r => barrierTouchesPath(bar, r.coordinates)));
    const vias = viaCandidates(a, b, touched.length ? touched : barriers);
    for (const v of vias.slice(0, MAX_VIA_TRIES)) {
      const r = await osrmRoutes([a, v, b], false);
      if (r?.[0]) consider(r[0]);
      if (best) break; // candidates go from the shortest detour up: the first barrier-free one is good enough
    }
  }
  cache.set(k, best);
  return best;
}

/**
 * A whole route (stops in driving order) with every leg that crosses a barrier rebuilt around it.
 * Legs that are free stay as OSRM gives them. Null when OSRM is unreachable.
 */
export async function osrmDetourRoute(points: LatLng[], barriers: RoadBarrier[]): Promise<(DetourPath & { blockedLegs: number }) | null> {
  const coordinates: [number, number][] = [];
  let distanceKm = 0, durationMinutes = 0, blockedLegs = 0;
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i], b = points[i + 1];
    if (haversineMeters(a, b) < 1) continue;
    const plain = await osrmRoutes([a, b], false);
    if (!plain?.[0]) return null;
    let leg: DetourPath = plain[0];
    if (anyBarrierTouchesPath(barriers, leg.coordinates)) {
      const detour = await osrmDetourLeg(a, b, barriers);
      if (detour) leg = detour; else blockedLegs++;
    }
    coordinates.push(...(coordinates.length ? leg.coordinates.slice(1) : leg.coordinates));
    distanceKm += leg.distanceKm;
    durationMinutes += leg.durationMinutes;
  }
  return { coordinates, distanceKm: Math.round(distanceKm * 10) / 10, durationMinutes: Math.round(durationMinutes), blockedLegs };
}

/** For tests */
export function clearDetourCache(): void {
  cache.clear();
}
