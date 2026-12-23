import { describe, expect, it } from 'vitest';
import type { Order, Route } from '../types';
import { buildSheets, sheetMessage, wayParts } from './sheetData';
import { translate } from '../i18n/I18nContext';
import { dayText } from '../day/parts';

const depot = { lat: 40.53, lng: 49.95 };
const pts = (n: number) => Array.from({ length: n }, (_, i) => ({ lat: 40.4 + i * 0.001, lng: 49.8 }));
const order = (id: string, name: string, over: Partial<Order> = {}): Order => ({
  id, orderNumber: `N${id}`, customerName: name, code: `C${id}`, weight: 100, volume: 1, region: 'Yasamal', satir: 1, days: [], timeSlot: '', lat: 40.4 + Number(id) * 0.01, lng: 49.8, status: 'in-route', ...over,
});
const route = (ids: string[], over: Partial<Route> = {}): Route => ({ id: 'r', name: 'Маршрут 7', color: '#123456', orderIds: ids, isVisible: true, distance: 40, ...over });
const limits = { maxWeight: 5000, maxVolume: 25, maxStops: 0, maxDistance: 0, serviceTimeMinutes: 10, truckTypes: [] } as never;

describe('wayParts', () => {
  it('puts at most ten points in a link and ends at the depot', () => {
    const w = wayParts(pts(13), depot);
    expect(w.map(p => [p.from, p.to, p.home])).toEqual([[1, 10, false], [11, 13, true]]);
    for (const p of w) expect((p.url.match(/%7C/g) ?? []).length).toBeLessThanOrEqual(8);
    expect(w[1].url).toContain('destination=40.53,49.95');
  });
  it('one link when everything fits', () => {
    expect(wayParts(pts(9), depot).map(p => [p.from, p.to, p.home])).toEqual([[1, 9, true]]);
  });
  it('never makes a link of the depot alone', () => {
    const w = wayParts(pts(10), depot);
    expect(w.map(p => [p.from, p.to, p.home])).toEqual([[1, 10, false], [10, 10, true]]);
  });
  it('skips stores without a place but keeps their numbers', () => {
    const list = pts(4); list[1] = { lat: 0, lng: 0 };
    const w = wayParts(list, depot);
    expect(w).toHaveLength(1);
    expect(w[0].to).toBe(4);
    expect(w[0].url).not.toContain('0,0');
    expect(wayParts([], depot)).toEqual([]);
  });
});

describe('buildSheets', () => {
  it('keeps the visiting order, times and own departure; loads the last store first', () => {
    const orders = [order('1', 'A'), order('2', 'B'), order('3', 'B'), order('4', 'C')];
    const [s] = buildSheets([route(['1', '2', '3', '4'], { departureMin: 500, driverName: 'Rəşad' })], orders, limits, 420, depot, []);
    expect(s.no).toBe('7');
    expect(s.driver).toBe('Rəşad');
    expect(s.depart).toBe(500);
    expect(s.stops.map(x => x.name)).toEqual(['A', 'B', 'C']);
    expect(s.stops[1].orders).toEqual(['N2', 'N3']);
    expect(s.stops[0].arrive).toBeGreaterThan(500);
    expect(s.back).toBeGreaterThan(s.stops[2].leave);
    expect(s.volume).toBe(4);
    expect(s.loading.map(x => x.name)).toEqual(['C', 'B', 'A']);
  });
  it('goods taken from another store on the way are not loaded at the depot', () => {
    const orders = [
      order('1', 'A', { stopType: 'pickup', transferId: 't', transferStoreName: 'B', transferVolume: 2, transferWeight: 50, volume: 0, weight: 0 }),
      order('2', 'B', { stopType: 'drop', transferId: 't', transferStoreName: 'A', volume: 2, weight: 50 }),
      order('3', 'C'),
    ];
    const [s] = buildSheets([route(['1', '2', '3'])], orders, limits, 420, depot, []);
    expect(s.stops[0].takes).toEqual([{ store: 'B', volume: 2, weight: 50 }]);
    expect(s.stops[1].from).toEqual(['A']);
    expect(s.loading.map(x => x.name)).toEqual(['C']);
  });
});

describe('sheetMessage', () => {
  it('has every store with its time and the way, in the chosen language', () => {
    const orders = [order('1', 'A'), order('2', 'B')];
    const [s] = buildSheets([route(['1', '2'])], orders, limits, 420, depot, []);
    for (const lang of ['ru', 'az', 'tr', 'en'] as const) {
      const text = sheetMessage(s, dayText(lang, (k, p) => translate(lang, k, p)));
      expect(text).toContain('Yasamal');
      expect(text).toMatch(/1\. \d\d:\d\d A/);
      expect(text).toContain('https://www.google.com/maps/dir/');
      expect(text).not.toMatch(/sh[A-Z]|day[A-Z]|\{/);
    }
  });
});
