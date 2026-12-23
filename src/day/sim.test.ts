import { describe, expect, it } from 'vitest';
import type { Order, Route } from '../types';
import { buildRouteInsights } from '../services/routeInsights';
import type { RoutingLimits } from '../services/routingService';
import { buildDayPlan, cumulativeKm, fleetAt, placeStops, pointAt, truckStateAt } from './sim';
import { parseReceivingWindow, windowMiss } from './windows';

const DEPOT = { lat: 40.53460729507707, lng: 49.95244177878465 };
const limits = { maxWeight: 0, maxVolume: 0, maxSatir: 0, maxCustomers: 0, maxRegions: 0, serviceTimeMinutes: 10, truckTypes: [{ id: 't', name: 'T', maxWeight: 5000, maxVolume: 30, rank: 1 }], costPerRoute: 0, costPerKm: 0, costPerStore: 0, costPerKg: 0 } as RoutingLimits;
const order = (id: string, lat: number, lng: number, extra: Partial<Order> = {}): Order => ({
  id, orderNumber: id, customerName: `Store ${id}`, code: id, weight: 100, volume: 2, region: 'R', satir: 1, days: [1], timeSlot: 'День', lat, lng, status: 'in-route', ...extra,
});
const route = (id: string, ids: string[], extra: Partial<Route> = {}): Route => ({ id, name: `R-${id}`, color: '#336699', orderIds: ids, isVisible: true, distance: 40, truckTypeId: 't', ...extra });
const plan = (routes: Route[], orders: Order[], departure = 420, windowOf?: (c: string) => ReturnType<typeof parseReceivingWindow>) =>
  buildDayPlan(buildRouteInsights(routes, orders, limits), { departure, depot: DEPOT, windowOf });

describe('stops on the route line', () => {
  it('keeps the visiting order when the line goes out and back past the same places', () => {
    // straight out 10 km east along one road and back the same way; the third stop is visited on the way back
    const path: [number, number][] = [];
    for (let i = 0; i <= 20; i++) path.push([40.4, 49.8 + i * 0.006]);
    for (let i = 19; i >= 0; i--) path.push([40.4, 49.8 + i * 0.006]);
    const cum = cumulativeKm(path);
    const total = cum[cum.length - 1];
    const at = placeStops(path, cum, [
      { lat: 40.401, lng: 49.83, share: 0.12 },
      { lat: 40.401, lng: 49.92, share: 0.5 },
      { lat: 40.401, lng: 49.86, share: 0.75 },
    ]);
    expect(at[0]).toBeGreaterThan(total * 0.1);
    expect(at[0]).toBeLessThan(total * 0.15);
    expect(at[1]).toBeGreaterThan(total * 0.48);
    expect(at[1]).toBeLessThan(total * 0.52);
    expect(at[2]).toBeGreaterThan(total * 0.7);
    expect(at[2]).toBeLessThan(total * 0.8);
  });

  it('never moves backwards and copes with an empty or a one-point line', () => {
    expect(placeStops([], [], [{ lat: 1, lng: 1, share: 0 }])).toEqual([0]);
    const path: [number, number][] = [[40, 49], [40, 49.1]];
    const at = placeStops(path, cumulativeKm(path), [{ lat: 40, lng: 49.08, share: 0.8 }, { lat: 40, lng: 49.02, share: 0.9 }]);
    expect(at[1]).toBeGreaterThanOrEqual(at[0]);
  });
});

describe('the day of a truck', () => {
  const orders = [order('a', 40.45, 49.9), order('b', 40.42, 49.86, { volume: 3 }), order('c', 40.4, 49.88, { volume: 5 })];
  const p = plan([route('1', ['a', 'b', 'c'])], orders);
  const truck = p.trucks[0];

  it('starts at the depot at departure and ends there at the return time', () => {
    expect(truck.depart).toBe(420);
    expect(truck.back).toBe(p.end);
    expect(pointAt(truck, truckStateAt(truck, 420).at)[0]).toBeCloseTo(DEPOT.lat, 6);
    expect(pointAt(truck, truckStateAt(truck, p.end).at)[1]).toBeCloseTo(DEPOT.lng, 6);
    expect(truckStateAt(truck, 400).phase).toBe('depot');
    expect(truckStateAt(truck, p.end).phase).toBe('done');
  });

  it('stands at each stop while unloading', () => {
    truck.stops.forEach((s, i) => {
      const st = truckStateAt(truck, (s.arrive + s.leave) / 2);
      expect(st.phase).toBe('unload');
      expect(st.stop).toBe(i);
      const [lat, lng] = pointAt(truck, st.at);
      expect(lat).toBeCloseTo(s.lat, 4);
      expect(lng).toBeCloseTo(s.lng, 4);
    });
  });

  it('delivers everything by the end and empties the truck', () => {
    let last = -1;
    for (let t = 410; t <= p.end + 5; t += 1) {
      const f = fleetAt(p, t);
      expect(f.delivered).toBeGreaterThanOrEqual(last - 1e-9);
      last = f.delivered;
      expect(f.driving + f.unloading + f.returning + f.atDepot + f.done).toBe(1);
    }
    expect(last).toBeCloseTo(10, 6);
    expect(fleetAt(p, p.end).km).toBeCloseTo(p.km, 6);
    expect(truck.board[0]).toBeCloseTo(1, 6);
    expect(truck.board[3]).toBeCloseTo(0, 6);
  });

  it('uses the own departure of a truck', () => {
    const q = plan([route('1', ['a']), route('2', ['b'], { departureMin: 600 })], orders);
    expect(q.trucks.map(t => t.depart)).toEqual([420, 600]);
    expect(q.start).toBe(420);
    expect(q.end).toBe(q.trucks[1].back);
  });

  it('skips empty routes and survives stores without coordinates', () => {
    const q = plan([route('0', []), route('1', ['z'])], [order('z', 0, 0)]);
    expect(q.trucks).toHaveLength(1);
    expect(q.trucks[0].stops[0].lat).toBeCloseTo(DEPOT.lat, 6);
    expect(Number.isFinite(truckStateAt(q.trucks[0], 430).at)).toBe(true);
  });

  it('a store-to-store transfer is loaded on the way, not at the depot', () => {
    const pick = order('p', 40.45, 49.9, { stopType: 'pickup', transferId: 'x', volume: 0, weight: 0, transferVolume: 4, transferWeight: 50 });
    const drop = order('d', 40.4, 49.88, { stopType: 'drop', transferId: 'x', volume: 4 });
    const q = plan([route('1', ['p', 'b', 'd'])], [pick, orders[1], drop]);
    const [atDepot, afterPick, afterB, afterDrop] = q.trucks[0].board;
    expect(q.trucks[0].stops[0].pickup).toBe(true);
    expect(atDepot).toBeCloseTo(3 / 7, 5);
    expect(afterPick).toBeCloseTo(1, 5);
    expect(afterB).toBeCloseTo(4 / 7, 5);
    expect(afterDrop).toBeCloseTo(0, 5);
  });
});

describe('receiving windows', () => {
  it('reads the forms used in the store directory', () => {
    expect(parseReceivingWindow('08:00 - 23:00')).toEqual({ from: 480, to: 1380 });
    expect(parseReceivingWindow('07:00 - 00:00')).toEqual({ from: 420, to: 1440 });
    expect(parseReceivingWindow('07:00 - 02:00')).toEqual({ from: 420, to: 1560 });
    expect(parseReceivingWindow('7/24')).toBeNull();
    expect(parseReceivingWindow('')).toBeNull();
    expect(parseReceivingWindow('День')).toBeNull();
  });
  it('measures how early or late a truck comes', () => {
    const w = parseReceivingWindow('08:00 - 23:00');
    expect(windowMiss(w, 430)).toBe(-50);
    expect(windowMiss(w, 500)).toBe(0);
    expect(windowMiss(w, 1400)).toBe(20);
    expect(windowMiss(parseReceivingWindow('07:00 - 02:00'), 1500)).toBe(0);
    expect(windowMiss(null, 100)).toBe(0);
  });
  it('marks the stop that comes before opening', () => {
    const q = plan([route('1', ['a'])], [order('a', 40.45, 49.9)], 420, () => parseReceivingWindow('09:00 - 18:00'));
    expect(q.trucks[0].stops[0].miss).toBeLessThan(0);
  });
});
