import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RoadBarrier } from '../../types';
import { clearDetourCache, osrmDetourLeg, osrmDetourRoute } from './osrmDetour';
import { applyBarriersToMatrix } from './barrierMatrix';
import { anyBarrierTouchesPath, setRoadBarriers } from './barrierStore';
import { haversineMeters } from './geometry';

// A street running west → east; a barrier closes it in the middle
const A = { lat: 40.4, lng: 49.8 };
const B = { lat: 40.4, lng: 49.9 };
const barrier: RoadBarrier = { id: 'b1', name: 'Закрыто', kind: 'point', lat: 40.4, lng: 49.85, isActive: true, createdAt: '' };

const line = (pts: { lat: number; lng: number }[], n = 40): [number, number][] => {
  const out: [number, number][] = [];
  for (let k = 0; k + 1 < pts.length; k++) for (let s = 0; s < n; s++) {
    const t = s / n;
    out.push([pts[k].lat + (pts[k + 1].lat - pts[k].lat) * t, pts[k].lng + (pts[k + 1].lng - pts[k].lng) * t]);
  }
  out.push([pts[pts.length - 1].lat, pts[pts.length - 1].lng]);
  return out;
};
const km = (c: [number, number][]) => c.slice(1).reduce((s, p, i) => s + haversineMeters({ lat: c[i][0], lng: c[i][1] }, { lat: p[0], lng: p[1] }), 0) / 1000;
const osrm = (paths: [number, number][][]) => ({
  ok: true,
  json: async () => ({ code: 'Ok', routes: paths.map(c => ({ geometry: { coordinates: c.map(p => [p[1], p[0]]) }, distance: km(c) * 1000, duration: km(c) * 1000 / 8.3 })) }),
});
const parse = (url: string) => decodeURIComponent(url.split('/driving/')[1].split('?')[0]).split(';').map(s => { const [lng, lat] = s.split(',').map(Number); return { lat, lng }; });

let calls: string[] = [];
function mockServers(opts: { alternativeAvoids: boolean }) {
  calls = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    calls.push(url);
    if (url.includes('valhalla')) return { ok: false, status: 503, text: async () => 'down' };
    if (url.includes('/table/')) return { ok: false, status: 503 };
    const pts = parse(url);
    if (url.includes('alternatives')) {
      const direct = line(pts);
      const around = line([pts[0], { lat: 40.412, lng: (pts[0].lng + pts[1].lng) / 2 }, pts[1]]);
      return osrm(opts.alternativeAvoids ? [direct, around] : [direct, line(pts, 41)]);
    }
    return osrm([line(pts)]);
  }));
}

beforeEach(() => { clearDetourCache(); setRoadBarriers([barrier]); });
afterEach(() => { vi.unstubAllGlobals(); setRoadBarriers([]); });

describe('detours around barriers with OSRM (Valhalla unavailable)', () => {
  it('takes the alternative that does not touch the barrier', async () => {
    mockServers({ alternativeAvoids: true });
    const p = await osrmDetourLeg(A, B, [barrier]);
    expect(p).not.toBeNull();
    expect(anyBarrierTouchesPath([barrier], p!.coordinates)).toBe(false);
    expect(p!.distanceKm).toBeGreaterThan(km(line([A, B])));
  });

  it('when every alternative crosses, routes via a point beside the barrier', async () => {
    mockServers({ alternativeAvoids: false });
    const p = await osrmDetourLeg(A, B, [barrier]);
    expect(p).not.toBeNull();
    expect(anyBarrierTouchesPath([barrier], p!.coordinates)).toBe(false);
    expect(calls.some(u => parse(u).length === 3)).toBe(true);
  });

  it('a whole route: only the crossing leg is rebuilt, the distance is the detour', async () => {
    mockServers({ alternativeAvoids: true });
    const C = { lat: 40.45, lng: 49.9 };
    const r = await osrmDetourRoute([A, B, C], [barrier]);
    expect(r).not.toBeNull();
    expect(r!.blockedLegs).toBe(0);
    expect(anyBarrierTouchesPath([barrier], r!.coordinates)).toBe(false);
    expect(r!.distanceKm).toBeGreaterThan(Math.round((km(line([A, B])) + km(line([B, C]))) * 10) / 10);
  });

  it('the routing matrix gets the detour distance for pairs through the barrier', async () => {
    mockServers({ alternativeAvoids: true });
    const direct = Math.round(km(line([A, B])) * 1000) / 1000;
    const dist = [[0, direct], [direct, 0]];
    const dur = [[0, direct / 0.5], [direct / 0.5, 0]];
    const res = await applyBarriersToMatrix([A, B], dist, dur, [barrier]);
    expect(res.info.affectedPairs).toBe(2);
    expect(res.info.osrmPairs).toBe(2);
    expect(res.distances[0][1]).toBeGreaterThan(direct);
    expect(res.distances[1][0]).toBeGreaterThan(direct);
  });

  it('nothing reachable at all: an estimated detour, never the plain value', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503, text: async () => '' })));
    const dist = [[0, 8.5], [8.5, 0]];
    const res = await applyBarriersToMatrix([A, B], dist, [[0, 17], [17, 0]], [barrier]);
    expect(res.info.estimatedPairs).toBe(2);
    expect(res.distances[0][1]).toBeGreaterThan(8.5);
  });
});
