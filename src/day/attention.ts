/** What needs a hand in the plan of the day, worst first. */
import type { Order } from '../types';
import type { DayPlan } from './sim';

export type IssueKind = 'notruck' | 'blocked' | 'over' | 'closed' | 'unrouted' | 'coords' | 'low';

export interface Issue {
  id: string;
  kind: IssueKind;
  tone: 'bad' | 'warn';
  truck?: string;
  no?: string;
  /** stores or orders it is about */
  n: number;
  names: string[];
  /** over, low: load %; unrouted: m³ */
  value?: number;
  /** closed, a single store: arrival and its receiving hours, minutes from midnight */
  arrive?: number;
  window?: { from: number; to: number };
}

const TONE: Record<IssueKind, Issue['tone']> = { notruck: 'bad', blocked: 'bad', over: 'bad', closed: 'warn', unrouted: 'bad', coords: 'warn', low: 'warn' };
const RANK: IssueKind[] = ['unrouted', 'notruck', 'blocked', 'over', 'closed', 'coords', 'low'];

export function dayIssues(plan: DayPlan, orders: readonly Order[]): Issue[] {
  const out: Issue[] = [];
  const add = (kind: IssueKind, i: Omit<Issue, 'kind' | 'tone' | 'id'>) => out.push({ id: `${kind}-${i.truck ?? ''}`, kind, tone: TONE[kind], ...i });
  for (const t of plan.trucks) {
    const s = t.insight.status;
    if (s === 'notruck' || s === 'blocked') add(s, { truck: t.id, no: t.no, n: 0, names: [] });
    if (s === 'over') add('over', { truck: t.id, no: t.no, n: 0, names: [], value: t.loadPct ?? undefined });
    if (s === 'low') add('low', { truck: t.id, no: t.no, n: 0, names: [], value: t.loadPct ?? undefined });
    const closed = t.stops.filter(x => x.miss !== 0);
    if (closed.length) add('closed', { truck: t.id, no: t.no, n: closed.length, names: closed.map(x => x.name), ...(closed.length === 1 && closed[0].window ? { arrive: closed[0].arrive, window: closed[0].window } : {}) });
  }
  const free = orders.filter(o => o.status !== 'in-route');
  if (free.length && plan.trucks.length) {
    add('unrouted', { n: free.length, names: [...new Set(free.map(o => o.customerName))], value: free.reduce((s, o) => s + (o.volume || 0), 0) });
  }
  const lost = new Set(orders.filter(o => !Number.isFinite(o.lat) || !Number.isFinite(o.lng) || (o.lat === 0 && o.lng === 0)).map(o => o.customerName));
  if (lost.size) add('coords', { n: lost.size, names: [...lost] });
  return out.sort((a, b) => RANK.indexOf(a.kind) - RANK.indexOf(b.kind) || (Number(a.no) || 0) - (Number(b.no) || 0));
}
