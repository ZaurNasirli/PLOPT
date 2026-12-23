import { describe, expect, it } from 'vitest';
import type { Order, Route } from '../types';
import type { RoutingLimits } from './routingService';
import { comparePlans, planVerdict, withRoads } from './planNumbers';

const limits = {
  maxWeight: 0, maxVolume: 0, maxSatir: 0, maxCustomers: 0, maxRegions: 0, serviceTimeMinutes: 10,
  truckTypes: [{ id: 't', name: 'T', maxWeight: 1000, maxVolume: 10, rank: 1 }],
  costPerRoute: 50, costPerKm: 2, costPerStore: 5, costPerKg: 0.1,
} as RoutingLimits;

const order = (id: string, lat: number, lng: number, volume = 2): Order =>
  ({ id, orderNumber: id, customerName: `Store ${id}`, lat, lng, volume, weight: 100, status: 'in-route' }) as Order;
const orders = [order('a', 40.41, 49.86), order('b', 40.42, 49.9), order('c', 40.38, 49.8)];
const road = (id: string, orderIds: string[], km: number): Route =>
  ({ id, name: id, color: '#000', orderIds, distance: km, roadDistanceKm: km, roadDurationMin: km * 2, isRealRoad: true, truckTypeId: 't' }) as Route;
const straight = (id: string, orderIds: string[]): Route =>
  ({ id, name: id, color: '#000', orderIds, distance: 99, isRealRoad: false, truckTypeId: 't' }) as Route;

describe('comparePlans', () => {
  it('counts way, trucks, time, load and money by the tariffs of the dispatcher', () => {
    const c = comparePlans({ routes: [road('1', ['a', 'b'], 20), road('2', ['c'], 10)], orders }, { routes: [road('1', ['a', 'b', 'c'], 24)], orders }, limits);
    expect(c.straight).toBe(false);
    expect(c.before).toMatchObject({ trucks: 2, km: 30, ordersIn: 3, ordersAll: 3, load: 30 });
    expect(c.after).toMatchObject({ trucks: 1, km: 24, load: 60 });
    // 2 routes × 50 + 30 km × 2 + 3 stores × 5 + 300 kg × 0.1
    expect(c.before.money).toBe(205);
    expect(c.after.money).toBe(143);
    expect(c.before.minutes).toBe(30 * 2 + 3 * 10);
    expect(planVerdict(c)).toEqual({ kind: 'cheaper', by: 62 });
  });

  it('measures both plans straight when one of them has no road distances', () => {
    const c = comparePlans({ routes: [road('1', ['a', 'b', 'c'], 500)], orders }, { routes: [straight('1', ['a', 'b', 'c'])], orders }, limits);
    expect(c.straight).toBe(true);
    expect(c.before.km).toBe(c.after.km);
    expect(c.after.minutes).toBeNull();
    expect(planVerdict(c)).toEqual({ kind: 'sameCost' });
  });

  it('says how many orders are on the road when that changed, and nothing about money', () => {
    const c = comparePlans({ routes: [road('1', ['a'], 5)], orders }, { routes: [road('1', ['a', 'b', 'c'], 24)], orders }, limits);
    expect(planVerdict(c)).toEqual({ kind: 'orders' });
  });

  it('takes road distances that arrived after the calculation, only for routes with the same stops', () => {
    const saved = { routes: [straight('1', ['a', 'b']), straight('2', ['c'])], orders };
    const all = withRoads(saved, [road('1', ['a', 'b'], 21), road('2', ['c'], 9)]);
    const c = comparePlans({ routes: [road('1', ['a', 'b', 'c'], 40)], orders }, all, limits);
    expect(c.straight).toBe(false);
    expect(c.after.km).toBe(30);
    // the second route was changed by hand meanwhile: its new distance is not the one of this plan
    const changed = withRoads(saved, [road('1', ['a', 'b'], 21), road('2', ['c', 'a'], 50)]);
    expect(changed.routes.map(r => Boolean(r.isRealRoad))).toEqual([true, false]);
    expect(saved.routes[0].isRealRoad).toBe(false);
  });

  it('compares the way when there are no tariffs, and does not compare the first plan', () => {
    const free = { ...limits, costPerRoute: 0, costPerKm: 0, costPerStore: 0, costPerKg: 0 };
    const c = comparePlans({ routes: [road('1', ['a', 'b', 'c'], 20)], orders }, { routes: [road('1', ['a', 'b', 'c'], 24)], orders }, free);
    expect(c.after.money).toBeNull();
    expect(planVerdict(c)).toEqual({ kind: 'longer', by: 4 });
    expect(planVerdict(comparePlans({ routes: [], orders }, { routes: [road('1', ['a'], 5)], orders }, limits))).toEqual({ kind: 'first' });
  });
});
