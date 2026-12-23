/**
 * Money by the dispatcher's own prices from the router settings: either the tariffs (trip, km, store, kg) or,
 * with the check box on, fuel, driver, truck and toll roads. One place, so that every window names the same sum.
 */
import type { RoutingLimits } from './routingService';

export type PriceKey = 'truck' | 'km' | 'hour' | 'store' | 'kg' | 'toll';
export type Prices = Record<PriceKey, number>;

/** null = the dispatcher set no prices */
export function pricesOf(limits: RoutingLimits): Prices | null {
  const m = limits.costModel;
  const p: Prices = m?.enabled
    ? { truck: m.vehicleFixedCost || 0, km: m.fuelCostPerKm || 0, hour: m.driverCostPerHour || 0, store: 0, kg: 0, toll: m.tollCostPerRoute || 0 }
    : { truck: limits.costPerRoute || 0, km: limits.costPerKm || 0, hour: 0, store: limits.costPerStore || 0, kg: limits.costPerKg || 0, toll: 0 };
  return Object.values(p).some(v => v > 0) ? p : null;
}

/** What is paid for: trips, km, minutes on the road and at the stores, stores, kilograms */
export interface PaidWork { trucks: number; km: number; minutes: number; stores: number; kg: number }

export interface MoneyPart { key: PriceKey; amount: number; price: number; sum: number }

export function moneyParts(work: PaidWork, p: Prices): MoneyPart[] {
  const amounts: Array<[PriceKey, number]> = [
    ['truck', work.trucks], ['km', work.km], ['hour', work.minutes / 60], ['store', work.stores], ['kg', work.kg], ['toll', work.trucks],
  ];
  return amounts.filter(([key]) => p[key] > 0).map(([key, amount]) => ({ key, amount, price: p[key], sum: amount * p[key] }));
}

export const moneyOf = (work: PaidWork, p: Prices): number => moneyParts(work, p).reduce((s, x) => s + x.sum, 0);
