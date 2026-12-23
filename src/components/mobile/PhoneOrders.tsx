/** Phone, tab «Orders»: stores with their orders and the number of the truck that brings them. */
import React, { useMemo, useState } from 'react';
import { Check, Minus, Plus, Search } from 'lucide-react';
import { Order, Route, Store } from '../../types';
import { useDayText } from '../../day/parts';
import { RouteBadge, routeBadge } from '../routes/RouteViewParts';
import { cn } from '../../lib/utils';
import { phoneMain } from './PhoneRoutes';

type Show = 'all' | 'in' | 'out';

interface PhoneOrdersProps {
  stores: Store[];
  routes: Route[];
  selectedOrderIds: string[];
  onToggleOrder: (ids: string[]) => void;
  onOpenStore: (store: Store) => void;
  onCreateRoute: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
}

const sum = (orders: Order[], key: 'volume' | 'weight') => orders.reduce((s, o) => s + (o[key] || 0), 0);

export const PhoneOrders: React.FC<PhoneOrdersProps> = ({ stores, routes, selectedOrderIds, onToggleOrder, onOpenStore, onCreateRoute, searchQuery, onSearchChange }) => {
  const { t, num, count } = useDayText();
  const [show, setShow] = useState<Show>('all');
  const selected = useMemo(() => new Set(selectedOrderIds), [selectedOrderIds]);
  // an order is on a route only when the route still exists
  const routeOf = useMemo(() => {
    const map = new Map<string, { color: string; no: string }>();
    routes.forEach((r, k) => (r.orderIds || []).forEach(id => map.set(id, { color: r.color, no: routeBadge(r.name, k + 1) })));
    return map;
  }, [routes]);
  const out = useMemo(() => stores.filter(s => s.orders.some(o => !routeOf.has(o.id))), [stores, routeOf]);
  const list = show === 'all' ? stores : show === 'out' ? out : stores.filter(s => s.orders.some(o => routeOf.has(o.id)));
  const chips: [Show, string][] = [['all', `${t('rvFilterAll')} ${num(stores.length)}`], ['in', t('orderStatusInRoute')], ['out', `${t('phNoRoute')} ${num(out.length)}`]];

  return (
    <>
      <div className="relative">
        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          placeholder={t('searchPlaceholder')}
          aria-label={t('searchPlaceholder')}
          value={searchQuery}
          onChange={e => onSearchChange(e.target.value)}
          className="w-full h-11 pl-10 pr-3 rounded-lg bg-card border text-[16px] focus:outline-none focus:ring-2 focus:ring-primary"
        />
      </div>
      <div className="flex gap-1.5" role="group" aria-label={t('filterStatus')}>
        {chips.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={show === id} onClick={() => setShow(id)}
            className={cn('h-9 px-3 rounded-lg border text-[14px] font-semibold whitespace-nowrap cursor-pointer tabular-nums', show === id ? 'bg-accent text-accent-foreground border-primary' : 'bg-card text-muted-foreground')}>
            {label}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <p className="py-10 text-center text-[14.5px] text-muted-foreground">{t(show === 'out' && stores.length > 0 ? 'phAllOnRoutes' : 'phOrdersEmpty')}</p>
      ) : (
        <ul className="rounded-xl border bg-card divide-y overflow-hidden">
          {list.map((store, k) => {
            const ids = store.orders.map(o => o.id);
            const picked = ids.filter(id => selected.has(id)).length;
            const all = picked === ids.length && picked > 0;
            const truck = store.orders.map(o => routeOf.get(o.id)).find(Boolean);
            return (
              <li key={`${store.name}-${k}`} className={cn('flex items-stretch', picked > 0 && 'bg-accent/50')}>
                <button type="button" role="checkbox" aria-checked={all ? true : picked > 0 ? 'mixed' : false} aria-label={store.name} onClick={() => onToggleOrder(ids)}
                  className="w-12 shrink-0 grid place-items-center cursor-pointer active:bg-muted">
                  <span className={cn('w-[22px] h-[22px] rounded-[5px] border-2 grid place-items-center', picked > 0 ? 'bg-primary border-primary text-primary-foreground' : 'border-muted-foreground/50')}>
                    {all ? <Check size={15} strokeWidth={3} /> : picked > 0 ? <Minus size={15} strokeWidth={3} /> : null}
                  </span>
                </button>
                <button type="button" onClick={() => onOpenStore(store)} className="flex-1 min-w-0 flex items-center gap-3 py-2.5 pr-3 text-left cursor-pointer active:bg-muted">
                  <span className="flex-1 min-w-0">
                    <b className="block truncate text-[15.5px] font-semibold">{store.name}</b>
                    <span className="block truncate text-[13.5px] text-muted-foreground">{[store.region, count('dayOrders', store.orders.length)].filter(Boolean).join(', ')}</span>
                  </span>
                  <span className="text-right text-[13.5px] leading-snug tabular-nums text-muted-foreground">
                    <b className="block text-[14.5px] font-semibold text-foreground">{num(sum(store.orders, 'volume'), 1)} {t('unitM3')}</b>
                    {num(sum(store.orders, 'weight'))} {t('unitKg')}
                  </span>
                  {truck
                    ? <RouteBadge color={truck.color} label={truck.no} className="!min-w-[26px] !h-[26px] !text-[13.5px]" />
                    : <span className="w-[26px] h-[26px] shrink-0 rounded-md border-2 border-dashed border-warning" role="img" aria-label={t('phNoRoute')} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {selectedOrderIds.length > 0 && (
        <div className="sticky -bottom-4 -mx-3 px-3 pt-3 pb-4 bg-gradient-to-t from-background via-background to-transparent">
          <button type="button" onClick={onCreateRoute} className={cn(phoneMain, 'w-full shadow-lg')} id="phone-create-route"><Plus size={18} /> {t('phCreateRoute', { n: num(selectedOrderIds.length) })}</button>
        </div>
      )}
    </>
  );
};
