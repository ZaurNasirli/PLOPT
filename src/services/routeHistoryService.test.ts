import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Order, Route } from '../types';

const KEY = 'route_history_snapshots_v1';
/** a browser storage with little room */
class SmallStorage {
  data = new Map<string, string>();
  constructor(public room: number) {}
  getItem(k: string) { return this.data.get(k) ?? null; }
  removeItem(k: string) { this.data.delete(k); }
  setItem(k: string, v: string) {
    const others = [...this.data].reduce((n, [key, x]) => n + (key === k ? 0 : key.length + x.length), 0);
    if (others + k.length + v.length > this.room) throw new Error('QuotaExceededError');
    this.data.set(k, v);
  }
}
const order = (id: string) => ({ id, customerName: `Store ${id}`, lat: 40.4, lng: 49.8, weight: 100, volume: 1, satir: 1, region: 'A', status: 'in-route' }) as unknown as Order;
const orders = Array.from({ length: 20 }, (_, i) => order(String(i)));
const plan = (ids: string[]) => [{ id: 'r', name: 'R', color: '#000', orderIds: ids, isVisible: true, distance: 1 } as unknown as Route];
const ids = orders.map(o => o.id);

async function fresh(room = 5_000_000) {
  const storage = new SmallStorage(room);
  vi.stubGlobal('localStorage', storage);
  vi.resetModules();
  const { routeHistoryService } = await import('./routeHistoryService');
  const step = (title: string, before: Route[], after: Route[], mergeKey?: string) =>
    routeHistoryService.recordChange({ title, actionType: 'stops_reordered', mergeKey, routesBefore: before, routesAfter: after, ordersBefore: orders, ordersAfter: orders });
  return { storage, history: routeHistoryService, step };
}

describe('history of the plan', () => {
  beforeEach(() => { vi.unstubAllGlobals(); });

  it('takes several moves in a row back as one step', async () => {
    const { history, step } = await fresh();
    step('first', plan(ids), plan(ids));
    step('move', plan(ids), plan([...ids].reverse()), 'stops-r');
    step('move', plan([...ids].reverse()), plan(ids.slice(5)), 'stops-r');
    expect(history.getHistory()).toHaveLength(2);
    expect(history.popUndoSnapshot()!.routes[0].orderIds).toEqual(ids);
    expect(history.getHistory()[0].title).toBe('first');
  });

  it('does not join changes of different things', async () => {
    const { history, step } = await fresh();
    step('a', plan(ids), plan(ids), 'stops-1'); step('b', plan(ids), plan(ids), 'stops-2'); step('c', plan(ids), plan(ids)); step('d', plan(ids), plan(ids));
    expect(history.getHistory()).toHaveLength(4);
  });

  it('keeps the newest steps when the browser has little room', async () => {
    const { storage, step } = await fresh(60_000);
    for (let i = 0; i < 12; i++) step(`step ${i}`, plan(ids), plan(ids));
    const saved = JSON.parse(storage.getItem(KEY)!);
    expect(saved.length).toBeGreaterThan(1);
    expect(saved[0].title).toBe('step 11');
  });

  it('gives its room to the plan until nothing is left', async () => {
    const { storage, history, step } = await fresh();
    for (let i = 0; i < 6; i++) step(`step ${i}`, plan(ids), plan(ids));
    const sizes: number[] = [];
    while (history.giveBack()) sizes.push(JSON.parse(storage.getItem(KEY) ?? '[]').length);
    expect(sizes).toEqual([3, 1, 0]);
    // the steps of this session can still be taken back
    expect(history.getHistory()).toHaveLength(6);
  });
});
