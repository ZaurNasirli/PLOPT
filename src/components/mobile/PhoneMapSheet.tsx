/** Phone, tab «Map»: what the bottom sheet says about the tapped store, the chosen truck or the whole plan. */
import React from 'react';
import { ChevronRight, FileText, Navigation, Phone, SquarePlay } from 'lucide-react';
import { Order, Route, Store } from '../../types';
import { RouteInsight, formatHoursMinutes } from '../../services/routeInsights';
import { useDayText } from '../../day/parts';
import { RouteBadge, routeBadge } from '../routes/RouteViewParts';
import { cn } from '../../lib/utils';
import { openExternalNavigation } from './navigation';
import { phoneMain, phonePlain } from './PhoneRoutes';

const sum = (orders: Order[], key: 'volume' | 'weight') => orders.reduce((s, o) => s + (o[key] || 0), 0);

interface Common {
  store: Store | null;
  item: RouteInsight | null;
  items: RouteInsight[];
  orders: Order[];
}

/** One line that is always visible */
export const MapSheetPeek: React.FC<Common> = ({ store, item, items, orders }) => {
  const { t, num, count } = useDayText();
  const inRoutes = items.reduce((s, i) => s + i.orders.length, 0);
  const [title, note] = store
    ? [store.name, `${count('dayOrders', store.orders.length)}, ${num(sum(store.orders, 'volume'), 1)} ${t('unitM3')}, ${num(sum(store.orders, 'weight'))} ${t('unitKg')}`]
    : item
      ? [item.route.driverName || item.route.name, `${count('dayStores', item.stopsCount)}, ${num(item.km, 1)} ${t('unitKm')}, ${num(item.volume, 1)} ${t('unitM3')}`]
      : [count('dayRoutes', items.length), `${t('planRowOrders')}: ${t('planRowOf', { a: num(inRoutes), b: num(orders.length) })}`];
  return (
    <div className="flex items-center gap-3">
      {!store && item && <RouteBadge color={item.route.color} label={routeBadge(item.route.name, items.indexOf(item) + 1)} className="!min-w-[30px] !h-[30px] !text-[15px]" />}
      <span className="min-w-0">
        <b className="block truncate text-[15.5px] font-semibold leading-snug">{title}</b>
        <span className="block truncate text-[13.5px] text-muted-foreground tabular-nums">{note}</span>
      </span>
    </div>
  );
};

interface BodyProps extends Common {
  routes: Route[];
  onSelectRoute: (id: string) => void;
  onOpenDay: (routeId: string) => void;
  onSheets: (routeId: string) => void;
}

export const MapSheetBody: React.FC<BodyProps> = ({ store, item, items, onSelectRoute, onOpenDay, onSheets }) => {
  const { t, num, count } = useDayText();

  if (store) {
    return (
      <div className="space-y-3">
        {store.address && <p className="text-[14px] text-muted-foreground">{store.address}</p>}
        <div className="flex gap-2">
          <button type="button" className={cn(phoneMain, 'flex-1')} onClick={() => openExternalNavigation(store.lat, store.lng, store.name)}><Navigation size={17} /> {t('mobileOpenNavigator')}</button>
          {store.phone && <a className={cn(phonePlain, 'flex-1')} href={`tel:${store.phone}`}><Phone size={17} /> {t('dayCall')}</a>}
        </div>
        <ul className="rounded-xl border divide-y overflow-hidden">
          {store.orders.map((o, k) => (
            <li key={`${o.id}-${k}`} className="px-3 py-2.5 flex items-center justify-between gap-3 text-[14px]">
              <span className="min-w-0">
                <b className="block truncate font-semibold">{o.orderNumber || o.id}</b>
                <span className="text-muted-foreground">{[o.shippingDate, o.timeSlot].filter(Boolean).join(', ')}</span>
              </span>
              <span className="shrink-0 text-right tabular-nums"><b className="block font-semibold">{num(o.volume || 0, 1)} {t('unitM3')}</b><span className="text-muted-foreground">{num(o.weight || 0)} {t('unitKg')}</span></span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (item) {
    const first = new Map<string, Order>();
    item.orders.forEach(o => { const k = o.customerName || o.id; if (!first.has(k)) first.set(k, o); });
    const stops = [...first.values()];
    return (
      <div className="space-y-3">
        <div className="flex gap-2">
          <button type="button" className={cn(phoneMain, 'flex-1 min-w-0')} onClick={() => onOpenDay(item.route.id)}><SquarePlay size={17} className="shrink-0" /><span className="truncate">{t('dayMap')}</span></button>
          <button type="button" className={cn(phonePlain, 'flex-1 min-w-0')} onClick={() => onSheets(item.route.id)}><FileText size={17} className="shrink-0" /><span className="truncate">{t('daySheet')}</span></button>
        </div>
        <ol className="rounded-xl border divide-y overflow-hidden">
          {stops.map((o, k) => (
            <li key={`${o.id}-${k}`} className="flex items-stretch">
              <span className="flex-1 min-w-0 flex items-center gap-3 pl-3 py-2.5">
                <span className="w-6 shrink-0 text-right text-[14px] font-bold tabular-nums text-muted-foreground">{k + 1}</span>
                <span className="min-w-0"><b className="block truncate text-[15px] font-semibold">{o.customerName}</b>{o.region && <span className="block truncate text-[13px] text-muted-foreground">{o.region}</span>}</span>
              </span>
              <button type="button" onClick={() => openExternalNavigation(o.lat, o.lng, o.customerName)} title={t('mobileOpenNavigator')} aria-label={`${t('mobileOpenNavigator')}: ${o.customerName}`}
                className="w-13 shrink-0 grid place-items-center text-primary cursor-pointer active:bg-muted"><Navigation size={18} /></button>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  if (items.length === 0) return <p className="py-6 text-center text-[14.5px] text-muted-foreground">{t('phRoutesEmpty')}</p>;
  return (
    <ul className="rounded-xl border divide-y overflow-hidden">
      {items.map((i, k) => (
        <li key={i.route.id}>
          <button type="button" onClick={() => onSelectRoute(i.route.id)} className="w-full flex items-center gap-3 px-3 py-2.5 text-left cursor-pointer active:bg-muted">
            <RouteBadge color={i.route.color} label={routeBadge(i.route.name, k + 1)} className="!min-w-[28px] !h-[28px] !text-[14px]" />
            <span className="flex-1 min-w-0">
              <b className="block truncate text-[15px] font-semibold">{i.route.driverName || i.route.name}</b>
              <span className="block truncate text-[13.5px] text-muted-foreground tabular-nums">{count('dayStores', i.stopsCount)}, {num(i.km, 1)} {t('unitKm')}, {formatHoursMinutes(i.totalMin, t('unitHourShort'), t('unitMinShort'))}</span>
            </span>
            <ChevronRight size={18} className="shrink-0 text-muted-foreground/60" />
          </button>
        </li>
      ))}
    </ul>
  );
};
