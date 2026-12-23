import { describe, expect, it } from 'vitest';
import { applyPlanChange } from './applyChange';
import { demoDay } from './demo';
import { buildRouteInsights } from '../services/routeInsights';
import type { RoutingLimits } from '../services/routingService';
import { buildDayPlan, truckStateAt } from './sim';
import { planAdvice } from './advice';

const DEPOT = { lat: 40.53460729507707, lng: 49.95244177878465 };
const limits = {
  maxWeight: 0, maxVolume: 0, maxSatir: 0, maxCustomers: 0, maxRegions: 0, serviceTimeMinutes: 10,
  truckTypes: [{ id: 'truck-1', name: 'S', maxWeight: 1500, maxVolume: 10, rank: 1 }, { id: 'truck-2', name: 'M', maxWeight: 3000, maxVolume: 18, rank: 2 }, { id: 'truck-3', name: 'L', maxWeight: 5000, maxVolume: 30, rank: 3 }],
  costPerRoute: 50, costPerKm: 2, costPerStore: 5, costPerKg: 0.1,
} as RoutingLimits;

describe('the example day', () => {
  const demo = demoDay('21.12.2026', limits.truckTypes!, 10);
  const insights = buildRouteInsights(demo.routes, demo.orders, limits);
  const plan = buildDayPlan(insights, { departure: 420, depot: DEPOT });

  it('has trucks on real roads that pass close to every stop', () => {
    expect(plan.trucks).toHaveLength(6);
    for (const t of plan.trucks) {
      expect(t.realRoad).toBe(true);
      expect(t.loadPct).toBeLessThanOrEqual(103);
      expect(t.path.length).toBeGreaterThan(50);
      // the drawn line is as long as the route (it is only thinned out)
      expect(Math.abs(t.lineKm - t.km)).toBeLessThan(t.km * 0.06);
      let last = 0;
      for (const s of t.stops) {
        expect(s.at).toBeGreaterThanOrEqual(last);
        last = s.at;
        const st = truckStateAt(t, s.arrive + 1);
        expect(st.phase).toBe('unload');
      }
    }
  });

  it('gives advice, and applying it keeps every order exactly once', () => {
    const list = planAdvice({ insights, orders: demo.orders, limits, plan, depot: DEPOT });
    expect(list.map(a => a.kind)).toContain('add');
    for (const a of list) {
      const next = applyPlanChange(demo.routes, demo.orders, a.change);
      const all = next.routes.flatMap(r => r.orderIds);
      expect(new Set(all).size).toBe(all.length);
      expect(all.length).toBe(demo.routes.flatMap(r => r.orderIds).length + (a.kind === 'add' ? a.orders : 0));
      for (const r of next.routes) for (const id of r.orderIds) {
        const o = next.orders.find(x => x.id === id)!;
        expect(o.status).toBe('in-route');
        expect(o.routeId).toBe(r.id);
      }
      expect(next.routes).toHaveLength(demo.routes.length - a.trucks);
      const again = buildRouteInsights(next.routes, next.orders, limits);
      for (const i of again) expect(i.loadPct ?? 0).toBeLessThanOrEqual(103);
    }
  });
});
