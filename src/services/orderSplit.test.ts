import { describe, expect, it } from 'vitest';
import type { Order } from '../types';
import type { RoutingLimits } from './routingService';
import { orderCapacity, splitOversizedOrders, splitShares } from './orderSplit';
import { makeTransfer, brokenTransfers } from './transfers';
import { generateBenchmarkPoints } from './optimizer/Benchmark';
import { RoadMatrixLookup } from './optimizer/RoadMatrix';
import { optimizeAdvanced } from './optimizer/advanced';
import { getVRPConfigForMode } from './optimizer/types';
import { checkHardLimits, loadToleranceRatio } from './optimizer/ConstraintValidator';
import { WAREHOUSE_LOCATION } from '../mockData';
import { calculateDistance } from './geo';

const limits = (patch: Partial<RoutingLimits> = {}): RoutingLimits => ({
  maxWeight: 0, maxVolume: 0, maxSatir: 0, maxCustomers: 0, maxRegions: 0,
  truckTypes: [
    { id: 'small', name: 'Газель', maxWeight: 1500, maxVolume: 6, rank: 1 },
    { id: 'big', name: 'Грузовик', maxWeight: 5000, maxVolume: 10, rank: 2 },
  ],
  costPerRoute: 50, costPerKm: 2, costPerStore: 0, costPerKg: 0, ...patch,
});
const order = (patch: Partial<Order>): Order => ({
  id: 'o1', orderNumber: '100', customerName: 'Store A', code: 'A', weight: 2500, volume: 25, region: 'R', satir: 10,
  days: [1], timeSlot: 'День', shippingDate: '26.11.2026', lat: 40.4, lng: 49.85, status: 'not-in-route', ...patch,
});

describe('splitting orders bigger than a truck', () => {
  it('25 m³ with 10 m³ trucks → 10 + 10 + 5, weight and lines in the same proportion', () => {
    const res = splitOversizedOrders([order({})], limits());
    expect(res.splitCount).toBe(1);
    const parts = res.orders;
    expect(parts.map(p => p.volume)).toEqual([10, 10, 5]);
    expect(parts.map(p => p.weight)).toEqual([1000, 1000, 500]);
    expect(parts.reduce((a, p) => a + p.satir, 0)).toBe(10);
    expect(parts.map(p => `${p.splitPart}/${p.splitTotal}`)).toEqual(['1/3', '2/3', '3/3']);
    expect(new Set(parts.map(p => p.id)).size).toBe(3);
    expect(parts.every(p => p.splitFrom === 'o1' && p.customerName === 'Store A')).toBe(true);
  });

  it('an order within the allowed overload is not split; with 0% it is', () => {
    expect(splitOversizedOrders([order({ volume: 10.2, weight: 900 })], limits()).splitCount).toBe(0);
    const strict = splitOversizedOrders([order({ volume: 10.2, weight: 900 })], limits({ loadTolerancePercent: 0 }));
    expect(strict.orders.map(p => p.volume)).toEqual([10, 0.2]);
  });

  it('the weight can be the binding dimension', () => {
    const res = splitOversizedOrders([order({ volume: 8, weight: 12000 })], limits());
    expect(res.orders.map(p => p.weight)).toEqual([5000, 5000, 2000]);
    expect(res.orders.map(p => p.volume)).toEqual([3.333, 3.333, 1.334]);
  });

  it('a store reached only by the small truck is split by the small truck', () => {
    expect(orderCapacity(order({ allowedTruckType: 'small' }), limits()).v).toBe(6);
    const res = splitOversizedOrders([order({ volume: 14, weight: 1400, allowedTruckType: 'Газель' })], limits());
    expect(res.orders.map(p => p.volume)).toEqual([6, 6, 2]);
  });

  it('the general limits cap the truck', () => {
    const res = splitOversizedOrders([order({ volume: 25, weight: 100 })], limits({ maxVolume: 8 }));
    expect(res.orders.map(p => p.volume)).toEqual([8, 8, 8, 1]);
  });

  it('a transfer is split as pairs: every part keeps its own pickup', () => {
    const [drop, pickup] = makeTransfer(order({}), { code: 'B', name: 'Store B', lat: 40.45, lng: 49.9 });
    const res = splitOversizedOrders([pickup, drop], limits());
    const drops = res.orders.filter(o => o.stopType === 'drop');
    const pickups = res.orders.filter(o => o.stopType === 'pickup');
    expect(drops.length).toBe(3);
    expect(pickups.length).toBe(3);
    for (const d of drops) {
      const p = pickups.find(x => x.transferId === d.transferId)!;
      expect(p).toBeTruthy();
      expect(p.transferVolume).toBe(d.volume);
      expect(p.volume).toBe(0);
    }
    expect(res.splitCount).toBe(1);
  });

  it('splitShares: fits → one share', () => {
    expect(splitShares({ v: 5, w: 100, s: 1 }, { v: 10, w: 1000, s: Infinity }, 1.03)).toEqual([1]);
  });

  it('after splitting, a router fits every part into a truck', async () => {
    const base = generateBenchmarkPoints(25, 5).map(o => ({ ...o, timeSlot: 'День' }));
    const big = order({ id: 'big', volume: 23, weight: 2300, lat: 40.42, lng: 49.87 });
    const lim = limits();
    const all = splitOversizedOrders([...base, big], lim).orders;
    const pts = [WAREHOUSE_LOCATION, ...all];
    const d = pts.map(a => pts.map(b => calculateDistance(a.lat, a.lng, b.lat, b.lng) * 1.35));
    const mx = new RoadMatrixLookup(pts.length, d, d.map(r => r.map(k => (k / 38) * 60)), false, true);
    const plan = await optimizeAdvanced('sisr', all.map((_, i) => i + 1), all, mx, lim, getVRPConfigForMode('fast', { timeBudgetMs: 500 }));
    const tol = loadToleranceRatio(lim);
    for (const r of plan) {
      const ro = r.map(i => all[i - 1]);
      expect(ro.reduce((a, o) => a + o.volume, 0)).toBeLessThanOrEqual(10 * tol + 1e-9);
      expect(checkHardLimits(ro, lim)).toBe(true);
    }
    const routes = plan.map((r, k) => ({ id: `R${k}`, name: '', color: '', isVisible: true, distance: 0, orderIds: r.map(i => all[i - 1].id) }));
    expect(brokenTransfers(routes, all)).toEqual([]);
  });
});

describe('allowed overload from the settings', () => {
  it('3% by default, the set value otherwise, 0..50% only', () => {
    expect(loadToleranceRatio(limits())).toBeCloseTo(1.03);
    expect(loadToleranceRatio(limits({ loadTolerancePercent: 5 }))).toBeCloseTo(1.05);
    expect(loadToleranceRatio(limits({ loadTolerancePercent: 0 }))).toBe(1);
    expect(loadToleranceRatio(limits({ loadTolerancePercent: 80 }))).toBeCloseTo(1.5);
  });
  it('the route check follows it', () => {
    const two = [order({ id: 'a', volume: 5.25, weight: 100 }), order({ id: 'b', customerName: 'Store B', volume: 5.25, weight: 100 })];
    // 10.5 m³ in a 10 m³ truck: over the default 3% (10.3), within 5% (10.5)
    expect(checkHardLimits(two, limits())).toBe(false);
    expect(checkHardLimits(two, limits({ loadTolerancePercent: 3 }))).toBe(false);
    expect(checkHardLimits(two, limits({ loadTolerancePercent: 5 }))).toBe(true);
  });
});
