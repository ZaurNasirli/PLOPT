/** One field for the whole app (Ctrl+K): pages, actions, routes, drivers, stores and order numbers. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CornerDownLeft, MapPin, PackageX, Search } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Order, Route } from '../types';
import type { RoutingLimits } from '../services/routingService';
import { buildRouteInsights } from '../services/routeInsights';
import { clock } from '../services/stopTimes';
import { routeBadge } from '../components/routes/RouteViewParts';
import { useDirectory } from '../directory/directory';
import { WAREHOUSE_LOCATION } from '../mockData';
import { buildDayPlan } from '../day/sim';
import { Shield, useDayText } from '../day/parts';
import { cn } from '../lib/utils';
import { Indexed, indexText, search } from './match';

export interface SearchAction {
  id: string;
  kind: 'page' | 'action' | 'look';
  title: string;
  /** other words people use for it, never shown */
  words?: string;
  icon: LucideIcon;
  run: () => void;
  /** offered before anything is typed */
  first?: boolean;
}

interface QuickSearchProps {
  orders: Order[];
  routes: Route[];
  limits: RoutingLimits;
  departure: number;
  actions: SearchAction[];
  /** a truck of the plan; `minute` = when it is at the store that was found */
  onTruck: (routeId: string, minute?: number) => void;
  /** a store whose orders are on no truck */
  onLoose: (storeName: string) => void;
  /** a card of the store directory; without it the directory is not searched (phone) */
  onCard?: (key: string) => void;
  onClose: () => void;
}

type Kind = SearchAction['kind'] | 'route' | 'store' | 'loose' | 'card';
interface Item {
  id: string;
  kind: Kind;
  name: string;
  hint?: string;
  icon?: LucideIcon;
  shield?: { no: string; color: string };
  run: () => void;
  first?: boolean;
  title: Indexed;
  extra: Indexed;
  weight: number;
}

const RECENT_KEY = 'quick_recent_v1';
const recent = (): string[] => { try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); return Array.isArray(v) ? v.filter(x => typeof x === 'string') : []; } catch { return []; } };
const remember = (id: string) => { try { localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...recent().filter(x => x !== id)].slice(0, 4))); } catch { /* storage unavailable */ } };

/** pages and trucks before cards of the directory when the match is equally good */
const WEIGHT: Record<Kind, number> = { page: 14, action: 6, route: 10, store: 5, loose: 6, card: 0, look: 2 };

export const QuickSearch: React.FC<QuickSearchProps> = ({ orders, routes, limits, departure, actions, onTruck, onLoose, onCard, onClose }) => {
  const { t, num, count } = useDayText();
  const directory = useDirectory();
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // everything is listed once, when the window opens
  const items = useMemo(() => {
    const out: Item[] = [];
    const add = (i: Omit<Item, 'title' | 'extra' | 'weight'>, words = '') => out.push({ ...i, title: indexText(i.name), extra: indexText(words), weight: WEIGHT[i.kind] });
    for (const a of actions) add({ id: a.id, kind: a.kind, name: a.title, icon: a.icon, run: a.run, first: a.first }, a.words);
    const plan = buildDayPlan(buildRouteInsights(routes, orders, limits), { departure, depot: WAREHOUSE_LOCATION, numberOf: (i, k) => routeBadge(i.route.name, k + 1) });
    const numbers = new Map<string, string[]>();
    for (const o of orders) { const l = numbers.get(o.customerName); if (l) l.push(o.orderNumber); else numbers.set(o.customerName, [o.orderNumber]); }
    for (const x of plan.trucks) {
      const shield = { no: x.no, color: x.color };
      add({ id: `r:${x.id}`, kind: 'route', name: `${t('shRoute', { n: x.no })}, ${x.direction}`, shield,
        hint: [x.driver, count('dayStores', x.stops.length), `${num(x.volume, 1)} ${t('unitM3')}`, `${clock(x.depart)}–${clock(x.back)}`].filter(Boolean).join(', '),
        run: () => onTruck(x.id) }, [x.name, x.driver, x.phone, x.truckName].join(' '));
      for (const s of x.stops) {
        add({ id: `s:${x.id}:${s.name}`, kind: 'store', name: s.name, shield, hint: [t('qsStop', { t: clock(s.arrive) }), s.volume > 0 ? `${num(s.volume, 1)} ${t('unitM3')}` : '', s.code].filter(Boolean).join(', '),
          run: () => onTruck(x.id, Math.floor(s.arrive) + 1.01) }, [s.code, ...(numbers.get(s.name) ?? [])].join(' '));
      }
    }
    const loose = new Map<string, { volume: number; code: string }>();
    for (const o of orders) if (o.status !== 'in-route') { const l = loose.get(o.customerName) ?? { volume: 0, code: o.code }; l.volume += o.volume || 0; loose.set(o.customerName, l); }
    for (const [name, l] of loose) add({ id: `l:${name}`, kind: 'loose', name, icon: PackageX, hint: [t('qsLoose'), `${num(l.volume, 1)} ${t('unitM3')}`, l.code].filter(Boolean).join(', '), run: () => onLoose(name) }, [l.code, ...(numbers.get(name) ?? [])].join(' '));
    if (onCard) for (const r of directory) add({ id: `c:${r.key}`, kind: 'card', name: r.name || r.code, icon: MapPin, hint: [r.code, r.region, r.address].filter(Boolean).join(', '), run: () => onCard(r.key) }, [r.code, r.address, r.contactPerson, r.phone].filter(Boolean).join(' '));
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders, routes, directory, t]);

  const { shown, heads } = useMemo(() => {
    if (query.trim()) return { shown: search(query, items, 12), heads: new Map<number, string>() };
    const last = recent().map(id => items.find(i => i.id === id)).filter((i): i is Item => Boolean(i));
    const pages = items.filter(i => i.kind === 'page' && i.first && !last.includes(i));
    const acts = items.filter(i => i.kind !== 'page' && i.first && !last.includes(i));
    const heads = new Map<number, string>();
    if (last.length) heads.set(0, t('qsRecent'));
    if (pages.length) heads.set(last.length, t('qsPages'));
    if (acts.length) heads.set(last.length + pages.length, t('qsActions'));
    return { shown: [...last, ...pages, ...acts], heads };
  }, [query, items, t]);
  const active = Math.min(at, Math.max(0, shown.length - 1));

  const run = (i: Item | undefined) => { if (!i) return; remember(i.id); onClose(); i.run(); };

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    return () => { if (before?.isConnected) before.focus?.(); };
  }, []);
  useEffect(() => { listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [active, shown]);

  const onKey = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === 'ArrowDown') { e.preventDefault(); setAt((active + 1) % Math.max(1, shown.length)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((active - 1 + shown.length) % Math.max(1, shown.length)); }
    else if (e.key === 'Enter') { e.preventDefault(); run(shown[active]); }
    else if (e.key === 'Escape' || ((e.ctrlKey || e.metaKey) && e.code === 'KeyK')) { e.preventDefault(); onClose(); }
    else if (e.key === 'Tab') e.preventDefault();
  };

  return createPortal(
    <div className="fixed inset-0 z-[6000] bg-black/45 flex justify-center items-start px-3 pt-[12vh]" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={t('qsTitle')} onKeyDown={onKey} data-testid="quick-search"
        className="w-full max-w-[640px] max-h-[72vh] flex flex-col rounded-2xl bg-popover text-popover-foreground font-sans shadow-[0_24px_80px_rgba(0,0,0,.45)] ring-1 ring-border overflow-hidden">
        <div className="flex items-center gap-3 px-5 h-[60px] shrink-0 border-b">
          <Search size={20} className="shrink-0 text-muted-foreground" />
          <input
            ref={inputRef} value={query} onChange={e => { setQuery(e.target.value); setAt(0); }} placeholder={t('qsPlaceholder')} spellCheck={false} autoComplete="off"
            role="combobox" aria-expanded="true" aria-controls="quick-list" aria-activedescendant={shown[active] ? `quick-${active}` : undefined} aria-label={t('qsTitle')}
            className="flex-1 min-w-0 h-full bg-transparent outline-none text-[17px] font-medium placeholder:text-muted-foreground placeholder:font-normal"
          />
        </div>
        <ul ref={listRef} id="quick-list" role="listbox" aria-label={t('qsTitle')} className="flex-1 min-h-0 overflow-y-auto p-2">
          {shown.length === 0 && <li className="px-3 py-6 text-[14px] text-muted-foreground" role="presentation">{t('qsNothing')}</li>}
          {shown.map((i, k) => {
            const Icon = i.icon;
            return (
              <React.Fragment key={i.id}>
                {heads.has(k) && <li role="presentation" className="px-3 pt-2.5 pb-1 text-[12.5px] font-semibold text-muted-foreground">{heads.get(k)}</li>}
                <li
                  id={`quick-${k}`} role="option" aria-selected={k === active}
                  onMouseMove={() => { if (k !== active) setAt(k); }} onClick={() => run(i)}
                  className={cn('flex items-center gap-3 px-3 min-h-[44px] py-1.5 rounded-lg cursor-pointer', k === active && 'bg-muted')}
                >
                  <span className="w-7 shrink-0 grid place-items-center text-muted-foreground">
                    {i.shield ? <Shield no={i.shield.no} color={i.shield.color} /> : Icon ? <Icon size={18} /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-medium leading-snug">{i.name}</span>
                    {i.hint && <span className="block truncate text-[12.5px] leading-snug text-muted-foreground tabular-nums">{i.hint}</span>}
                  </span>
                  {k === active ? <CornerDownLeft size={15} className="shrink-0 text-muted-foreground" /> : query.trim() ? <span className="shrink-0 text-[12px] text-muted-foreground">{t(`qsKind_${i.kind}`)}</span> : null}
                </li>
              </React.Fragment>
            );
          })}
        </ul>
        <p className="shrink-0 px-5 py-2.5 border-t text-[12.5px] text-muted-foreground max-sm:hidden">{t('qsHint')}</p>
      </div>
    </div>,
    document.fullscreenElement ?? document.body,
  );
};

export default QuickSearch;
