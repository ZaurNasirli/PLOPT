/** What stands on a route sheet: stops with times, what to load and the way as map links. */
import type { Order, Route, StoreRecord } from '../types';
import type { RoutingLimits } from '../services/routingService';
import { buildRouteInsights } from '../services/routeInsights';
import { normalizeDateStr, parseOrderDate } from '../services/orderDates';
import { clock } from '../services/stopTimes';
import { findRecord } from '../directory/directory';
import { routeBadge } from '../components/routes/RouteViewParts';
import { buildDayPlan } from '../day/sim';
import { parseReceivingWindow, ReceivingWindow } from '../day/windows';
import type { DayText } from '../day/parts';

type Point = { lat: number; lng: number };

export interface SheetStop {
  /** place in the visiting order, from 1 */
  n: number;
  name: string;
  code: string;
  arrive: number;
  leave: number;
  orders: string[];
  /** delivered here */
  volume: number;
  weight: number;
  /** store-to-store transfers: goods taken here for other stores, goods brought from other stores */
  takes: { store: string; volume: number; weight: number }[];
  from: string[];
  window: ReceivingWindow | null;
  address: string;
  phone: string;
  contact: string;
  note: string;
  lat: number;
  lng: number;
}

export interface WayPart { from: number; to: number; /** the last part ends at the depot */ home: boolean; url: string }

export interface RouteSheet {
  id: string;
  no: string;
  name: string;
  color: string;
  direction: string;
  truckName: string;
  driver: string;
  phone: string;
  date: Date | null;
  depart: number;
  back: number;
  km: number;
  volume: number;
  weight: number;
  stops: SheetStop[];
  /** the road line, for the small sketch */
  path: [number, number][];
  way: WayPart[];
  /** loaded at the depot, first to load = last to visit */
  loading: { n: number; name: string; code: string; orders: string[]; volume: number; weight: number }[];
}

const good = (p: Point) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && !(p.lat === 0 && p.lng === 0);
/** a map link takes nine stops on the way and the end of the way */
const PER_LINK = 10;
const c5 = (v: number) => String(Math.round(v * 1e5) / 1e5);

/** The way through the stops as Google Maps links: from where the phone is, stop by stop, the last one home */
export function wayParts(stops: readonly Point[], depot: Point): WayPart[] {
  const pts = [...stops.map((p, i) => ({ ...p, n: i + 1 })).filter(good), { ...depot, n: 0 }];
  if (pts.length < 2) return [];
  const out: WayPart[] = [];
  for (let i = 0; i < pts.length; i += PER_LINK) {
    let part = pts.slice(i, i + PER_LINK);
    // the depot alone is not worth a link of its own: it takes the last store with it
    if (part.length === 1 && i > 0) part = [pts[i - 1], part[0]];
    const end = part[part.length - 1];
    const via = part.slice(0, -1).map(p => `${c5(p.lat)},${c5(p.lng)}`).join('%7C');
    const named = part.filter(p => p.n > 0);
    out.push({
      from: named[0].n, to: named[named.length - 1].n, home: end.n === 0,
      url: `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${c5(end.lat)},${c5(end.lng)}${via ? `&waypoints=${via}` : ''}`,
    });
  }
  return out;
}

export function buildSheets(routes: Route[], orders: Order[], limits: RoutingLimits, departure: number, depot: Point, directory: StoreRecord[]): RouteSheet[] {
  const plan = buildDayPlan(buildRouteInsights(routes, orders, limits), {
    departure, depot,
    numberOf: (i, k) => routeBadge(i.route.name, k + 1),
    windowOf: (code, name) => (directory.length ? parseReceivingWindow(findRecord(directory, code, name)?.receivingWindow) : null),
  });
  return plan.trucks.map(x => {
    const list = x.insight.orders;
    const stops = x.stops.map((s, i): SheetStop => {
      const mine = list.filter(o => o.customerName === s.name);
      const card = findRecord(directory, s.code, s.name);
      return {
        n: i + 1, name: s.name, code: s.code, arrive: s.arrive, leave: s.leave, volume: s.volume, weight: s.weight, window: s.window, lat: s.lat, lng: s.lng,
        orders: [...new Set(mine.filter(o => o.stopType !== 'pickup').map(o => o.orderNumber).filter(Boolean))],
        takes: mine.filter(o => o.stopType === 'pickup').map(o => ({ store: o.transferStoreName || o.transferStoreCode || '', volume: o.transferVolume || 0, weight: o.transferWeight || 0 })),
        from: [...new Set(mine.filter(o => o.stopType === 'drop').map(o => o.transferStoreName || o.transferStoreCode || '').filter(Boolean))],
        address: card?.address?.trim() || '', phone: card?.phone?.trim() || '', contact: card?.contactPerson?.trim() || '',
        note: [card?.access, card?.vehicleLimits, card?.notes].map(v => v?.trim()).filter(Boolean).join('. '),
      };
    });
    const loading = stops.map(s => {
      const mine = list.filter(o => o.customerName === s.name && !o.transferId);
      return {
        n: s.n, name: s.name, code: s.code, orders: [...new Set(mine.map(o => o.orderNumber).filter(Boolean))],
        volume: mine.reduce((v, o) => v + (o.volume || 0), 0), weight: mine.reduce((v, o) => v + (o.weight || 0), 0),
      };
    }).filter(s => s.volume > 0 || s.weight > 0 || s.orders.length > 0).reverse();
    const day = list.map(o => normalizeDateStr(o.shippingDate)).find(Boolean);
    return {
      id: x.id, no: x.no, name: x.name, color: x.color, direction: x.direction, truckName: x.truckName ?? '', driver: x.driver, phone: x.phone,
      date: day ? parseOrderDate(day) : null, depart: x.depart, back: x.back, km: x.km,
      volume: stops.reduce((v, s) => v + s.volume, 0), weight: stops.reduce((v, s) => v + s.weight, 0),
      stops, path: x.path, way: wayParts(stops, depot), loading,
    };
  });
}

/** The route as a message for WhatsApp or any other messenger */
export function sheetMessage(s: RouteSheet, x: DayText): string {
  const { t, num, count, dateText } = x;
  const lines = [
    `*${t('shRoute', { n: s.no })}, ${s.direction}*`,
    [s.date ? dateText(s.date) : '', `${t('dayDepart').toLowerCase()} ${clock(s.depart)}`].filter(Boolean).join(', '),
    `${count('dayStores', s.stops.length)}, ${num(s.km)} ${t('unitKm')}, ${num(s.volume, 1)} ${t('unitM3')}, ${num(s.weight)} ${t('unitKg')}`,
    '',
    ...s.stops.map(p => {
      const load = p.volume > 0 ? `, ${num(p.volume, 1)} ${t('unitM3')}` : '';
      const take = p.takes.map(k => `, ${t('shTake', { s: k.store, v: num(k.volume, 1), w: num(k.weight) })}`).join('');
      return `${p.n}. ${clock(p.arrive)} ${p.name}${load}${take}`;
    }),
    `${clock(s.back)} ${t('dayDepot').toLowerCase()}`,
  ];
  if (s.way.length) lines.push('', ...s.way.map(w => `${wayName(w, x)}: ${w.url}`));
  return lines.join('\n');
}

export const wayName = (w: WayPart, x: DayText) => {
  const span = w.from === w.to ? String(w.from) : `${w.from}–${w.to}`;
  return x.t(w.home ? 'shWayHome' : 'shWay', { n: span });
};
