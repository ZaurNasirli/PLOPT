import { describe, expect, it } from 'vitest';
import type { RoutingLimits } from './routingService';
import { moneyOf, moneyParts, pricesOf } from './money';

const base = { maxWeight: 0, maxVolume: 0, maxSatir: 0, maxCustomers: 0, maxRegions: 0, costPerRoute: 50, costPerKm: 2, costPerStore: 5, costPerKg: 0.1 } as RoutingLimits;
const work = { trucks: 1, km: 40, minutes: 180, stores: 13, kg: 5000 };

describe('money', () => {
  it('uses the tariffs while the check box is off', () => {
    const p = pricesOf({ ...base, costModel: { enabled: false, fuelCostPerKm: 9, driverCostPerHour: 9, vehicleFixedCost: 9, tollCostPerRoute: 9 } })!;
    expect(moneyOf(work, p)).toBeCloseTo(50 + 80 + 65 + 500);
    expect(moneyParts(work, p).map(x => x.key)).toEqual(['truck', 'km', 'store', 'kg']);
  });
  it('uses fuel, driver, truck and toll roads while it is on', () => {
    const p = pricesOf({ ...base, costModel: { enabled: true, fuelCostPerKm: 0.5, driverCostPerHour: 8, vehicleFixedCost: 35, tollCostPerRoute: 0 } })!;
    expect(moneyOf(work, p)).toBeCloseTo(35 + 20 + 24);
    expect(moneyParts(work, p).map(x => x.key)).toEqual(['truck', 'km', 'hour']);
  });
  it('knows nothing about money when there are no prices', () => {
    expect(pricesOf({ ...base, costPerRoute: 0, costPerKm: 0, costPerStore: 0, costPerKg: 0 })).toBeNull();
  });
});
