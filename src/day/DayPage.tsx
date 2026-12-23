/**
 * «Gün»: the delivery day on one screen. The trucks drive over the map by the plan, the road strip below shows
 * the whole day, the side says what to fix and what can be better.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { FileText, Sliders } from 'lucide-react';
import type { Order, Route } from '../types';
import type { RoutingLimits } from '../services/routingService';
import { getRouteNavDetails } from '../services/routingService';
import { applyNavDetailsToRoute } from '../services/distanceHelper';
import { buildRouteInsights } from '../services/routeInsights';
import { pricesOf } from '../services/money';
import { coordKey, roadCache } from '../services/cloud/roadCache';
import { normalizeDateStr, parseOrderDate } from '../services/orderDates';
import { clock, parseClock } from '../services/stopTimes';
import { routeBadge } from '../components/routes/RouteViewParts';
import { MOCK_ORDERS, WAREHOUSE_LOCATION } from '../mockData';
import { findRecord, useDirectory } from '../directory/directory';
import { cn } from '../lib/utils';
import { buildDayPlan } from './sim';
import { parseReceivingWindow } from './windows';
import { dayClock, minutesNow } from './dayClock';
import { dayIssues } from './attention';
import { Advice, PlanChange, planAdvice } from './advice';
import { applyPlanChange } from './applyChange';
import { demoDay } from './demo';
import { DayMap } from './DayMap';
import { DayStrip } from './DayStrip';
import { DaySlider, TruckRows } from './DayPhone';
import { DayBoard } from './DayBoard';
import { TruckPanel } from './TruckPanel';
import { AdviceList, AppliedNote, BuildCard, DemoCard, IssueList, ModulesPeek } from './DaySide';
import { Shield, useDayText } from './parts';
import './day.css';

const DriverSheets = React.lazy(() => import('../sheets/DriverSheets'));

export interface DayPageProps {
  orders: Order[];
  routes: Route[];
  limits: RoutingLimits;
  isDark: boolean;
  departureText: string;
  onDepartureText: (text: string) => void;
  selectedRouteId: string | null;
  onSelectRoute: (id: string | null) => void;
  isRouting: boolean;
  onCancelRouting: () => void;
  routingProgress: { percent: number; message: string };
  /** builds routes for these orders */
  onBuild: (orders: Order[]) => void;
  onRouterSettings: () => void;
  onImport: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onTemplate: () => void;
  onUpdateRoute: (id: string, patch: Partial<Route>) => void;
  onApplyChange: (change: PlanChange, title: string) => void;
  onUndo: () => void;
  onOpenYol: (routeId?: string) => void;
  onShowUnrouted: () => void;
  onOpenRitm: () => void;
  onOpenForecast: () => void;
  onOpenStores?: () => void;
  /** route sheets of these routes; `only` = start with one of them */
  onSheets: (routeIds: string[], only?: string) => void;
  /** the phone view: a slider instead of the strip, trucks in a list */
  phone?: boolean;
}

/** the five sample orders the app starts with do not count as the user's data */
const isSample = (orders: readonly Order[]) => orders.length > 0 && orders.length <= MOCK_ORDERS.length && orders.every(o => MOCK_ORDERS.some(m => m.id === o.id && m.orderNumber === o.orderNumber));

const todayText = () => { const d = new Date(); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`; };
/** the film starts by itself once per plan and visit */
const played = new Set<string>();

const NARROW = '(max-width: 1040px)';
const isNarrow = () => window.matchMedia(NARROW).matches;
const onWidth = (run: () => void) => { const m = window.matchMedia(NARROW); m.addEventListener('change', run); return () => m.removeEventListener('change', run); };

const DayPage: React.FC<DayPageProps> = props => {
  const { limits, isDark, departureText, onDepartureText, selectedRouteId, onSelectRoute, phone } = props;
  const { t, num, count, word, dateText } = useDayText();
  const directory = useDirectory();

  // --- the data: the user's own plan, or the example day ---------------------------------------------------
  const demo = props.routes.length === 0 && (props.orders.length === 0 || isSample(props.orders));
  const [example, setExample] = useState(() => demoDay(todayText(), limits.truckTypes ?? [], limits.serviceTimeMinutes ?? 10));
  const exampleBefore = useRef<typeof example | null>(null);
  const allOrders = demo ? example.orders : props.orders;
  const allRoutes = demo ? example.routes : props.routes;

  // --- which day -------------------------------------------------------------------------------------------
  const orderById = useMemo(() => new Map(allOrders.map(o => [o.id, o])), [allOrders]);
  const dateOfRoute = useCallback((r: Route) => { for (const id of r.orderIds) { const d = normalizeDateStr(orderById.get(id)?.shippingDate); if (d) return d; } return ''; }, [orderById]);
  const dates = useMemo(() => {
    const set = new Set(allRoutes.map(dateOfRoute));
    if (allRoutes.length === 0) allOrders.forEach(o => set.add(normalizeDateStr(o.shippingDate)));
    return [...set].sort((a, b) => (parseOrderDate(a)?.getTime() ?? Infinity) - (parseOrderDate(b)?.getTime() ?? Infinity));
  }, [allRoutes, allOrders, dateOfRoute]);
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const date = useMemo(() => {
    if (pickedDate !== null && dates.includes(pickedDate)) return pickedDate;
    const midnight = parseOrderDate(todayText())!.getTime();
    // today, else the next day with routes, else the last one
    return dates.find(d => (parseOrderDate(d)?.getTime() ?? -1) >= midnight) ?? dates[dates.length - 1] ?? '';
  }, [dates, pickedDate]);
  const at = dates.indexOf(date);
  const day = parseOrderDate(date);
  const isToday = date === todayText();
  // a truck picked elsewhere (quick search, Yol) brings its own day
  useEffect(() => {
    const r = selectedRouteId ? allRoutes.find(x => x.id === selectedRouteId) : undefined;
    if (r && dates.length > 1 && dateOfRoute(r) !== date) setPickedDate(dateOfRoute(r));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRouteId]);

  const routes = useMemo(() => (dates.length > 1 ? allRoutes.filter(r => dateOfRoute(r) === date) : allRoutes), [allRoutes, dates.length, date, dateOfRoute]);
  const orders = useMemo(() => (dates.length > 1 ? allOrders.filter(o => normalizeDateStr(o.shippingDate) === date) : allOrders), [allOrders, dates.length, date]);

  const departure = parseClock(departureText, 7 * 60);
  const insights = useMemo(() => buildRouteInsights(routes, orders, limits), [routes, orders, limits]);
  const plan = useMemo(() => buildDayPlan(insights, {
    departure, depot: WAREHOUSE_LOCATION,
    numberOf: (i, k) => routeBadge(i.route.name, k + 1),
    windowOf: (code, name) => (directory.length ? parseReceivingWindow(findRecord(directory, code, name)?.receivingWindow) : null),
  }), [insights, departure, directory]);
  const issues = useMemo(() => dayIssues(plan, orders), [plan, orders]);
  const loose = useMemo(() => {
    const seen = new Set<string>();
    return orders.filter(o => o.status !== 'in-route' && Number.isFinite(o.lat) && Number.isFinite(o.lng) && !(o.lat === 0 && o.lng === 0) && !seen.has(o.customerName) && seen.add(o.customerName))
      .map(o => ({ lat: o.lat, lng: o.lng, name: o.customerName }));
  }, [orders]);

  // advice is counted after the picture is on the screen
  const [advice, setAdvice] = useState<Advice[] | null>(null);
  useEffect(() => {
    if (!plan.trucks.length) { setAdvice([]); return; }
    const id = setTimeout(() => {
      setAdvice(planAdvice({ insights, orders, limits, plan, depot: WAREHOUSE_LOCATION, roadKm: (a, b) => roadCache.get(coordKey(a), coordKey(b))?.km }));
    }, 180);
    return () => clearTimeout(id);
  }, [plan, insights, orders, limits]);

  // --- selection -------------------------------------------------------------------------------------------
  const [hovered, setHovered] = useState<string | null>(null);
  const selected = selectedRouteId && plan.trucks.some(x => x.id === selectedRouteId) ? selectedRouteId : null;
  const truck = selected ? plan.trucks.find(x => x.id === selected) ?? null : null;
  const select = useCallback((id: string | null) => onSelectRoute(id), [onSelectRoute]);

  // --- the film --------------------------------------------------------------------------------------------
  const hasPlan = plan.trucks.length > 0;
  const planRef = useRef(plan);
  planRef.current = plan;
  const filmKey = `${demo ? 'demo' : date}|${routes.map(r => r.id).join(',')}`;
  useEffect(() => { if (hasPlan) dayClock.setRange(plan.start, plan.end); }, [hasPlan, plan.start, plan.end]);
  useEffect(() => {
    if (!hasPlan) return;
    const now = minutesNow();
    const { start, end } = planRef.current;
    if (dayClock.isHeld()) { played.add(filmKey); return () => dayClock.stop(); }
    if (isToday && !demo && now > start && now < end) { dayClock.now(); return () => dayClock.stop(); }
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (still || played.has(filmKey)) {
      if (dayClock.get().t <= start) dayClock.seek(start + (end - start) * 0.42);
      return () => dayClock.stop();
    }
    dayClock.seek(start);
    // counted as played only when it really started (the page may be left at once)
    const id = setTimeout(() => { played.add(filmKey); dayClock.play(); }, 700);
    return () => { clearTimeout(id); dayClock.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filmKey, hasPlan]);

  // space starts and stops the day; Escape leaves the truck
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === 'Escape' && selectedRef.current) select(null);
      // on a button the space presses that button
      if (e.key === ' ' && planRef.current.trucks.length && !(el && /^(BUTTON|A)$/.test(el.tagName))) { e.preventDefault(); dayClock.toggle(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [select]);

  // --- changes ---------------------------------------------------------------------------------------------
  const [applied, setApplied] = useState<string | null>(null);
  useEffect(() => { if (!applied) return; const id = setTimeout(() => setApplied(null), 12000); return () => clearTimeout(id); }, [applied]);
  const adviceTitle = (a: Advice): string => {
    const no = (id: string) => plan.trucks.find(x => x.id === id)?.no ?? '';
    switch (a.kind) {
      case 'add': return t('dayAd_add', { n: count('dayOrders', a.orders) });
      case 'close': return t('dayDone_close', { r: no(a.routes[0]) });
      case 'move': return t('dayAd_move', { s: a.stores[0] });
      case 'order': return t('dayDone_order', { r: no(a.routes[0]) });
      default: return t('dayDone_depart', { r: no(a.routes[0]), t: clock(a.to ?? 0) });
    }
  };
  const apply = (a: Advice) => {
    const title = adviceTitle(a);
    if (demo) {
      exampleBefore.current = example;
      const next = applyPlanChange(example.routes, example.orders, a.change);
      setExample({ routes: next.routes, orders: next.orders });
      const byId = new Map(next.orders.map(o => [o.id, o]));
      for (const id of next.reroute) {
        const r = next.routes.find(x => x.id === id);
        if (!r) continue;
        const list = r.orderIds.map(x => byId.get(x)).filter((o): o is Order => Boolean(o));
        getRouteNavDetails([WAREHOUSE_LOCATION, ...list, WAREHOUSE_LOCATION])
          .then(nav => setExample(prev => ({ ...prev, routes: prev.routes.map(x => (x.id === id && x.orderIds.join() === r.orderIds.join() ? applyNavDetailsToRoute(x, list, nav) : x)) })))
          .catch(() => {});
      }
    } else props.onApplyChange(a.change, title);
    setHovered(null);
    setApplied(title);
  };
  const undo = () => {
    setApplied(null);
    if (demo) { if (exampleBefore.current) setExample(exampleBefore.current); exampleBefore.current = null; } else props.onUndo();
  };
  const update = (id: string, patch: Partial<Route>) => {
    if (demo) setExample(prev => ({ ...prev, routes: prev.routes.map(r => (r.id === id ? { ...r, ...patch } : r)) }));
    else props.onUpdateRoute(id, patch);
  };

  // the example day prints its own routes, the real one is opened by the app
  const [demoSheets, setDemoSheets] = useState<{ only?: string } | null>(null);
  const sheets = (only?: string) => { if (demo) setDemoSheets({ only }); else props.onSheets(routes.map(r => r.id), only); };
  const closeSheets = useCallback(() => setDemoSheets(null), []);

  // --- full screen -----------------------------------------------------------------------------------------
  const rootRef = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  // in a narrow window the big sign would cover the map
  const narrow = useSyncExternalStore(onWidth, isNarrow, () => false);
  const small = phone || (narrow && !full);
  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === rootRef.current);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  const toggleFull = () => {
    if (document.fullscreenElement) { void document.exitFullscreen(); return; }
    const el = rootRef.current;
    if (el?.requestFullscreen) el.requestFullscreen().catch(() => setFull(v => !v)); else setFull(v => !v);
  };

  const stores = useMemo(() => new Set(orders.map(o => o.customerName)).size, [orders]);
  const volume = useMemo(() => orders.reduce((s, o) => s + (o.volume || 0), 0), [orders]);
  const load = plan.trucks.filter(x => x.loadPct !== null);
  const meanLoad = load.length ? load.reduce((s, x) => s + (x.loadPct ?? 0), 0) / load.length : null;

  return (
    <div ref={rootRef} className={cn('day-root', full && 'is-full', isDark && 'is-dark', phone && 'is-phone')} data-testid="day-page">
      <div className="day-main">
        <div className="day-stage">
          <DayMap
            plan={plan} depot={WAREHOUSE_LOCATION} loose={loose} selected={selected} hovered={hovered} onSelect={select} onHover={setHovered}
            isDark={isDark} fitKey={filmKey + (hasPlan ? '' : `|${orders.length}`)} padLeft={full ? 380 : 300} padTop={small ? 122 : 28} isFull={full} onToggleFull={phone ? undefined : toggleFull}
          />
          {hasPlan && (
            <DayBoard
              plan={plan} big={full} compact={small}
              dateText={day ? dateText(day) : ''} note={demo ? t('dayDemoShort') : isToday ? t('dayToday') : undefined}
              onPrevDate={at > 0 ? () => { select(null); setPickedDate(dates[at - 1]); } : undefined}
              onNextDate={at >= 0 && at < dates.length - 1 ? () => { select(null); setPickedDate(dates[at + 1]); } : undefined}
            />
          )}
        </div>
        {hasPlan && phone && <DaySlider plan={plan} />}
        {hasPlan && !phone && (
          <DayStrip
            plan={plan} selected={selected} hovered={hovered} onSelect={select} onHover={setHovered}
            onDeparture={(id, m) => update(id, { departureMin: m })}
            departureText={departureText} onDepartureText={onDepartureText} isDark={isDark} room={full ? 230 : 190}
          />
        )}
      </div>

      <aside className="day-side">
        {truck ? (
          <TruckPanel
            truck={truck} commonDeparture={departure} onClose={() => select(null)} onUpdate={patch => update(truck.id, patch)}
            onOpenYol={demo ? undefined : () => props.onOpenYol(truck.id)} onSheet={() => sheets(truck.id)}
          />
        ) : (
          <div className="day-panel">
            {demo && <DemoCard onImport={props.onImport} onTemplate={props.onTemplate} />}
            {hasPlan ? (
              <>
                <header className="day-summary">
                  <div><b>{plan.trucks.length}</b><span>{word('dayTrucks', plan.trucks.length)}</span></div>
                  <div><b>{num(plan.km)}</b><span>{t('unitKm')}</span></div>
                  <div><b>{num(plan.volume, plan.volume < 100 ? 1 : 0)}</b><span>{t('unitM3')}</span></div>
                  {meanLoad !== null && <div><b>{num(meanLoad)}%</b><span>{t('dayMeanLoad')}</span></div>}
                </header>
                <div className="day-panel-actions">
                  <button type="button" className="day-btn day-btn-main" onClick={() => sheets()} id="day-sheets"><FileText size={16} />{t('daySheets')}</button>
                  {!demo && <button type="button" className="day-btn day-btn-icon" onClick={props.onRouterSettings} title={t('btnRouter')} aria-label={t('btnRouter')}><Sliders size={17} /></button>}
                </div>
                {applied && <AppliedNote text={applied} onUndo={undo} />}
                {phone && <TruckRows plan={plan} onSelect={select} />}
                <section className="day-block">
                  <h2>{t('dayFixTitle')}{issues.length > 0 && <span className="day-count">{issues.length}</span>}</h2>
                  <IssueList issues={issues} plan={plan} onOpenTruck={select} onShowUnrouted={demo ? undefined : props.onShowUnrouted} onOpenStores={demo ? undefined : props.onOpenStores} />
                </section>
                <section className="day-block">
                  <h2>{t('dayBetterTitle')}</h2>
                  <AdviceList advice={advice ?? []} ready={advice !== null} plan={plan} onApply={apply} onHover={setHovered} prices={pricesOf(limits)} />
                </section>
              </>
            ) : !demo && (
              <BuildCard orders={orders.length} stores={stores} volume={volume} busy={props.isRouting} percent={props.routingProgress.percent}
                onBuild={() => props.onBuild(orders)} onSettings={props.onRouterSettings} onCancel={props.onCancelRouting} />
            )}
            {!phone && <ModulesPeek onOpenRitm={props.onOpenRitm} onOpenForecast={props.onOpenForecast} />}
          </div>
        )}
      </aside>
      {demoSheets && (
        <React.Suspense fallback={null}>
          <DriverSheets routes={routes} orders={orders} limits={limits} departure={departure} only={demoSheets.only} onUpdateRoute={update} onClose={closeSheets} />
        </React.Suspense>
      )}
      {full && truck && (
        <div className="day-fullcard">
          <Shield no={truck.no} color={truck.color} size="l" /><b>{truck.direction}</b>
        </div>
      )}
    </div>
  );
};

export default DayPage;
