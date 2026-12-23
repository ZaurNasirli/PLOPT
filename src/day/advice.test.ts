import { describe, expect, it } from 'vitest';
import type { Order, Route } from '../types';
import { buildRouteInsights } from '../services/routeInsights';
import type { RoutingLimits } from '../services/routingService';
import { Advice, betterDeparture, planAdvice } from './advice';
import { buildDayPlan } from './sim';
import { parseReceivingWindow } from './windows';

const DEPOT = { lat: 40.5, lng: 49.9 };
const base = {
  maxWeight: 0, maxVolume: 0, maxSatir: 0, maxCustomers: 0, maxRegions: 0, serviceTimeMinutes: 10, loadTolerancePercent: 0,
  truckTypes: [{ id: 'small', name: 'S', maxWeight: 1500, maxVolume: 10, rank: 1 }, { id: 'big', name: 'B', maxWeight: 5000, maxVolume: 30, rank: 2 }],
  costPerRoute: 50, costPerKm: 2, costPerStore: 0, costPerKg: 0,
} as RoutingLimits;
const order = (id: string, lat: number, lng: number, extra: Partial<Order> = {}): Order => ({
  id, orderNumber: id, customerName: `S-${id}`, code: id, weight: 100, volume: 2, region: 'R', satir: 1, days: [1], timeSlot: 'День', lat, lng, status: 'in-route', ...extra,
});
const route = (id: string, ids: string[], extra: Partial<Route> = {}): Route => ({ id, name: `R-${id}`, color: '#336699', orderIds: ids, isVisible: true, distance: 0, truckTypeId: 'big', ...extra });
const ask = (routes: Route[], orders: Order[], limits: RoutingLimits = base, windows: Record<string, string> = {}) => {
  const insights = buildRouteInsights(routes, orders, limits);
  const plan = buildDayPlan(insights, { departure: 420, depot: DEPOT, windowOf: code => parseReceivingWindow(windows[code]) });
  return planAdvice({ insights, orders, limits, plan, depot: DEPOT });
};
const of = (list: Advice[], kind: Advice['kind']) => list.filter(a => a.kind === kind);

// west cluster and east cluster, about 25 km apart
const west = [order('w1', 40.42, 49.70), order('w2', 40.43, 49.69), order('w3', 40.41, 49.71)];
const east = [order('e1', 40.42, 50.05), order('e2', 40.43, 50.06), order('e3', 40.41, 50.04)];

describe('plan advice', () => {
  it('stays fast on a big plan', () => {
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const orders: Order[] = [], routes: Route[] = [];
    for (let r = 0; r < 45; r++) {
      const lat = 40.3 + rnd() * 0.3, lng = 49.6 + rnd() * 0.6, ids: string[] = [];
      for (let k = 0; k < 12; k++) { const id = `${r}-${k}`; ids.push(id); orders.push(order(id, lat + rnd() * 0.08, lng + rnd() * 0.08, { volume: 1 + rnd() * 1.6 })); }
      routes.push(route(String(r), ids));
    }
    const t = performance.now();
    const list = ask(routes, orders);
    expect(list.length).toBeGreaterThan(0);
    expect(performance.now() - t).toBeLessThan(1500);
  });

  it('has nothing to say about a tidy plan', () => {
    expect(ask([route('1', ['w3', 'w1', 'w2']), route('2', ['e3', 'e1', 'e2'])], [...west, ...east]).filter(a => a.kind !== 'close')).toEqual([]);
  });

  it('puts an order without a route into the nearest truck with room, and only if it fits', () => {
    const free = order('x', 40.425, 49.695, { status: 'not-in-route' });
    const plan = [route('1', ['w1', 'w2']), route('2', ['e1', 'e2'])];
    const [a] = of(ask(plan, [...west.slice(0, 2), ...east.slice(0, 2), free]), 'add');
    expect(a.routes).toEqual(['1']);
    expect([...a.change.orderIds['1']].sort()).toEqual(['w1', 'w2', 'x']);
    expect(a.km).toBeLessThanOrEqual(0);
    const huge = { ...free, volume: 40 };
    expect(of(ask(plan, [...west.slice(0, 2), ...east.slice(0, 2), huge]), 'add')).toEqual([]);
  });

  it('closes a half-empty route when its stores fit into the others', () => {
    const [a] = of(ask([route('1', ['w1', 'w2']), route('2', ['w3'], { truckTypeId: 'small' })], west), 'close');
    expect(a.trucks).toBe(1);
    expect(a.change.removed).toHaveLength(1);
    const left = a.change.removed[0] === '1' ? '2' : '1';
    expect([...a.change.orderIds[left]].sort()).toEqual(['w1', 'w2', 'w3']);
    expect(a.km).toBeGreaterThan(0);
  });

  it('does not overload a truck, touch a locked route or split stores that must stay together', () => {
    const heavy = west.map(o => ({ ...o, volume: 14 }));
    expect(of(ask([route('1', ['w1', 'w2']), route('2', ['w3'])], heavy), 'close')).toEqual([]);
    expect(of(ask([route('1', ['w1', 'w2']), route('2', ['w3'])], west, { ...base, lockedRoutes: ['1'] }), 'close')).toEqual([]);
    const tied = { ...base, mustStayTogether: [['w1', 'w3'], ['w2', 'w1']] };
    expect(of(ask([route('1', ['w1', 'w2']), route('2', ['w3'])], west, tied), 'close')).toEqual([]);
  });

  it('moves a store to the truck that passes by', () => {
    // e1 rides with the west truck
    const full = { ...base, maxCustomers: 4 };
    const list = ask([route('1', ['w1', 'w2', 'w3', 'e1']), route('2', ['e2', 'e3'])], [...west, ...east], full);
    const [a] = of(list, 'move');
    expect(a.stores).toEqual(['S-e1']);
    expect(a.routes).toEqual(['1', '2']);
    expect(a.km).toBeGreaterThan(10);
    expect(a.change.orderIds['1']).not.toContain('e1');
    expect(a.change.orderIds['2']).toContain('e1');
  });

  it('shortens a zigzag and keeps every order', () => {
    const line = [0, 1, 2, 3, 4, 5].map(i => order(`l${i}`, 40.45 - i * 0.02, 49.8));
    const zigzag = ['l0', 'l4', 'l1', 'l5', 'l2', 'l3'];
    const [a] = of(ask([route('1', zigzag)], line), 'order');
    expect(a.km).toBeGreaterThan(5);
    expect([...a.change.orderIds['1']].sort()).toEqual([...zigzag].sort());
  });

  it('never touches routes with store-to-store transfers', () => {
    const pick = order('p', 40.45, 49.9, { stopType: 'pickup', transferId: 'x', volume: 0, weight: 0, transferVolume: 4, transferWeight: 50 });
    const drop = order('d', 40.4, 49.7, { stopType: 'drop', transferId: 'x', volume: 4 });
    const list = ask([route('1', ['p', 'w1', 'd']), route('2', ['w2'])], [pick, drop, ...west]);
    expect(list.filter(a => a.routes.includes('1'))).toEqual([]);
  });

  it('offers the nearest departure that fits the receiving windows', () => {
    const orders = west;
    const insights = buildRouteInsights([route('1', ['w3', 'w1', 'w2'])], orders, base);
    const plan = buildDayPlan(insights, { departure: 420, depot: DEPOT, windowOf: code => parseReceivingWindow(code === 'w3' ? '09:00 - 18:00' : '08:00 - 23:00') });
    const to = betterDeparture(plan.trucks[0])!;
    const again = buildDayPlan(insights, { departure: to, depot: DEPOT, windowOf: code => parseReceivingWindow(code === 'w3' ? '09:00 - 18:00' : '08:00 - 23:00') });
    expect(again.trucks[0].stops.every(s => s.miss === 0)).toBe(true);
    const five = buildDayPlan(insights, { departure: to - 5, depot: DEPOT, windowOf: code => parseReceivingWindow(code === 'w3' ? '09:00 - 18:00' : '08:00 - 23:00') });
    expect(five.trucks[0].stops.some(s => s.miss !== 0)).toBe(true);
    const [a] = of(ask([route('1', ['w3', 'w1', 'w2'])], orders, base, { w3: '09:00 - 18:00' }), 'depart');
    expect(a.change.departures['1']).toBeGreaterThan(420);
  });
});
