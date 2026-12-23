import React, { useState, useMemo } from 'react';
import { motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Lock, Unlock, Wand2, X, XCircle } from 'lucide-react';
import { Route, Order, TruckType } from '../../types';
import { RoutingLimits } from '../../services/routingService';
import { Button, Card, Badge } from '../common/UIComponents';
import { cn } from '../../lib/utils';
import { getRouteDistanceInfo, calculateRouteLegs } from '../../services/distanceHelper';
import { buildRouteInsights, formatHoursMinutes } from '../../services/routeInsights';
import { moneyParts, pricesOf, type MoneyPart, type PriceKey } from '../../services/money';
import { useDayText } from '../../day/parts';
import { RouteBadge, routeBadge } from './RouteViewParts';
import { issueText, validateSingleRoute } from '../../services/routeValidator';
import { getCorridorSectorName } from '../../services/optimizer';
import { SplitBadge, TransferBadge } from '../orders/TransferBadge';
import { peakLoad } from '../../services/loadProfile';

/** «Южный сектор» of the optimizer as a key of the texts */
const SECTORS: Record<string, string> = {
  'Восточный сектор': 'rdmEast', 'Северо-Восточный сектор': 'rdmNorthEast', 'Северный сектор': 'rdmNorth', 'Северо-Западный сектор': 'rdmNorthWest',
  'Западный сектор': 'rdmWest', 'Юго-Западный сектор': 'rdmSouthWest', 'Южный сектор': 'rdmSouth', 'Юго-Восточный сектор': 'rdmSouthEast',
};
const sectorKey = (orders: Order[]) => SECTORS[getCorridorSectorName(orders)] ?? 'rdmCenter';

interface RouteDetailsModalProps {
  route: Route;
  orders: Order[];
  allRoutes?: Route[];
  limits: RoutingLimits;
  onClose: () => void;
  onUpdateRouteOrders?: (routeId: string, newOrderIds: string[]) => void;
  onMoveOrdersToRoute?: (orderIds: string[], sourceRouteId: string, targetRouteId: string) => void;
  onToggleLockStore?: (orderId: string, routeId: string) => void;
  onToggleLockRoute?: (routeId: string) => void;
  onReoptimizeRoute?: (route: Route) => void;
}

export const RouteDetailsModal: React.FC<RouteDetailsModalProps> = ({
  route,
  orders,
  allRoutes = [],
  limits,
  onClose,
  onUpdateRouteOrders,
  onMoveOrdersToRoute,
  onToggleLockStore,
  onToggleLockRoute,
  onReoptimizeRoute
}) => {
  const { t, num } = useDayText();
  const hm = (min: number) => formatHoursMinutes(min, t('unitHourShort'), t('unitMinShort'));
  const [viewMode, setViewMode] = useState<'stores' | 'orders' | 'dates' | 'validation' | 'quality'>('stores');

  const distInfo = useMemo(() => {
    return getRouteDistanceInfo(route, orders);
  }, [route, orders]);

  const legs = useMemo(() => {
    return calculateRouteLegs(route, orders);
  }, [route, orders]);

  const validation = useMemo(() => {
    return validateSingleRoute(route, orders, limits);
  }, [route, orders, limits]);

  const assignedTruck: TruckType | undefined = route.truckTypeId
    ? limits.truckTypes?.find(t => t.id === route.truckTypeId)
    : undefined;

  const maxW = assignedTruck?.maxWeight || limits.maxWeight || 1500;
  const maxV = assignedTruck?.maxVolume || limits.maxVolume || 12;

  // load % = highest load along the route (transfers are picked up on the way)
  const { w: totalW, v: totalV } = peakLoad(orders);

  const weightPercent = maxW > 0 ? Math.round((totalW / maxW) * 100) : 80;
  const volumePercent = maxV > 0 ? Math.round((totalV / maxV) * 100) : 80;

  // the same way, time and money as in the list of routes and in the window after a calculation
  const insight = useMemo(() => buildRouteInsights([route], orders, limits)[0], [route, orders, limits]);
  const costs = useMemo(() => {
    const prices = pricesOf(limits);
    if (!prices) return null;
    const kg = orders.reduce((sum, o) => sum + (o.weight || 0), 0);
    const parts = moneyParts({ trucks: 1, km: insight.km, minutes: insight.totalMin, stores: insight.stopsCount, kg }, prices);
    return { parts, total: parts.reduce((sum, x) => sum + x.sum, 0) };
  }, [insight, orders, limits]);
  const costHow = ({ key, amount, price }: MoneyPart): string => {
    const x = num(price, 2);
    if (key === 'km') return `${num(amount, 1)} ${t('unitKm')} × ${x}`;
    if (key === 'hour') return `${hm(insight.totalMin)} × ${x}`;
    if (key === 'store') return `${num(amount)} × ${x}`;
    if (key === 'kg') return `${num(amount)} ${t('unitKg')} × ${x}`;
    return '';
  };
  const costName: Record<PriceKey, string> = {
    truck: 'rdmCostTruck', km: limits.costModel?.enabled ? 'rdmCostFuel' : 'mnKm', hour: 'rdmCostDriver', store: 'mnStores', kg: 'mnKg', toll: 'rdmCostToll',
  };

  // Route Quality Score breakdown (Requirement 12)
  const qualityScore = useMemo(() => {
    const detourRatio = distInfo.roadDistanceKm && distInfo.straightDistanceKm > 0
      ? distInfo.roadDistanceKm / distInfo.straightDistanceKm
      : 1.25;

    // 1. Geography: 100 if detour <= 1.2, drops gracefully
    const geography = Math.round(Math.max(50, Math.min(100, 100 - (detourRatio - 1.1) * 45)));

    // 2. Volume: Volume utilization %
    const volume = Math.round(volumePercent >= 80 ? Math.min(100, volumePercent + 6) : Math.max(35, volumePercent));

    // 3. Distance: Compactness vs radial baseline
    const distance = Math.round(Math.max(55, Math.min(100, 95 - (detourRatio - 1.15) * 35)));

    // 4. Duration: Shift fit using Total Duration = Driving + Waiting + Service
    const durationMin = insight.totalMin;
    const duration = Math.round(durationMin <= 480 ? 93 : Math.max(40, 100 - (durationMin - 480) * 0.2));

    // 5. Time Windows: Violations penalty
    const timeWindows = validation.issues.filter(i => i.message.toLowerCase().includes('окн') || i.message.toLowerCase().includes('slot')).length === 0 ? 100 : 75;

    // 6. Balance: Stop count
    const stopsCount = orders.length;
    const balance = stopsCount >= 6 && stopsCount <= 28 ? 92 : 84;

    const overall = Math.round(
      volume * 0.25 +
      geography * 0.20 +
      distance * 0.20 +
      duration * 0.15 +
      timeWindows * 0.10 +
      balance * 0.10
    );

    const reasons = [
      t('rdmWhySector', { s: t(sectorKey(orders)) }),
      t('rdmWhyVolume', { v: num(totalV, 1), max: num(maxV, 1), p: volumePercent }),
      t('rdmWhyWeight', { v: num(totalW), max: num(maxW), p: weightPercent }),
    ];
    if (distInfo.roadDistanceKm && distInfo.straightDistanceKm > 0) reasons.push(t('rdmWhyDetour', { x: num(detourRatio, 1) }));
    if (assignedTruck) reasons.push(t('rdmWhyTruck', { s: assignedTruck.name }));

    return {
      overall,
      geography,
      volume,
      distance,
      duration,
      timeWindows,
      balance,
      reasons
    };
  }, [distInfo, orders, volumePercent, weightPercent, validation, totalV, totalW, maxV, maxW, assignedTruck, insight, t]);

  const stats = useMemo(() => {
    return {
      weight: totalW,
      volume: totalV,
      satir: orders.reduce((sum, o) => sum + o.satir, 0),
      customers: new Set(orders.map(o => o.customerName)).size
    };
  }, [orders, totalW, totalV]);

  const routeStores = useMemo(() => {
    const storeMap = new Map<string, { name: string; orders: Order[]; weight: number; volume: number; region: string }>();
    (orders || []).forEach(o => {
      const existing = storeMap.get(o.customerName);
      if (existing) {
        existing.orders.push(o);
        existing.weight += o.weight;
        existing.volume += o.volume;
      } else {
        storeMap.set(o.customerName, {
          name: o.customerName,
          orders: [o],
          weight: o.weight,
          volume: o.volume,
          region: o.region
        });
      }
    });
    return Array.from(storeMap.values());
  }, [orders]);

  const routeDatesGrouped = useMemo(() => {
    const map = new Map<string, { date: string; orders: Order[]; weight: number; volume: number; stores: Set<string> }>();
    (orders || []).forEach(o => {
      const d = o.shippingDate || '—';
      if (!map.has(d)) {
        map.set(d, { date: d, orders: [], weight: 0, volume: 0, stores: new Set() });
      }
      const item = map.get(d)!;
      item.orders.push(o);
      item.weight += o.weight;
      item.volume += o.volume;
      item.stores.add(o.customerName);
    });
    return Array.from(map.values());
  }, [orders]);

  const isRouteLocked = limits.lockedRoutes?.includes(route.id) ?? false;

  const handleMoveStoreOrder = (storeName: string, direction: 'up' | 'down') => {
    if (!onUpdateRouteOrders) return;
    const storeIdx = routeStores.findIndex(s => s.name === storeName);
    if (storeIdx < 0) return;
    const targetIdx = direction === 'up' ? storeIdx - 1 : storeIdx + 1;
    if (targetIdx < 0 || targetIdx >= routeStores.length) return;

    const newStoreList = [...routeStores];
    const temp = newStoreList[storeIdx];
    newStoreList[storeIdx] = newStoreList[targetIdx];
    newStoreList[targetIdx] = temp;

    // Flatten back to order IDs
    const newOrderIds = newStoreList.flatMap(s => s.orders.map(o => o.id));
    onUpdateRouteOrders(route.id, newOrderIds);
  };

  const handleMoveStoreToAnotherRoute = (storeName: string, targetRouteId: string) => {
    if (!onMoveOrdersToRoute || !targetRouteId) return;
    const targetStore = routeStores.find(s => s.name === storeName);
    if (!targetStore) return;
    const ids = targetStore.orders.map(o => o.id);
    onMoveOrdersToRoute(ids, route.id, targetRouteId);
  };

  const tabs: { id: typeof viewMode; label: React.ReactNode }[] = [
    { id: 'stores', label: t('rdmTabStores', { count: routeStores.length }) },
    { id: 'orders', label: t('rdmTabOrders', { count: orders.length }) },
    { id: 'dates', label: t('rdmTabDates', { count: routeDatesGrouped.length }) },
    { id: 'quality', label: t('rdmTabScore', { n: qualityScore.overall }) },
    {
      id: 'validation',
      label: (
        <>
          {validation.status === 'VALID' ? <CheckCircle2 size={14} className="text-emerald-600" /> : validation.status === 'WARNING' ? <AlertTriangle size={14} className="text-amber-600" /> : <XCircle size={14} className="text-rose-600" />}
          {t('rdmTabAudit', { count: validation.issues.length })}
        </>
      ),
    },
  ];
  const km = (v: number) => `${num(v, 1)} ${t('unitKm')}`;
  const legParts = [
    { key: 'first', label: t('rdmLegFirst'), km: legs.fromWarehouseKm, cls: 'bg-primary/35' },
    { key: 'between', label: t('rdmLegBetween'), km: legs.betweenStoresKm, cls: 'bg-primary' },
    { key: 'back', label: t('rdmLegBack'), km: legs.toWarehouseKm, cls: 'bg-primary/35' },
  ];
  const isAi = route.routingSource === 'AI_GEMINI';
  const explanation = route.description || route.aiExplanation || route.whyThisRoute;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[3000] bg-black/50 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('rdmRouteTitle', { name: route.name })}
    >
      <Card className="w-full max-w-5xl h-[92vh] sm:h-[90vh] flex flex-col shadow-2xl border-border">
        <div className="px-4 sm:px-5 pt-4 border-b bg-card shrink-0">
          <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
            <RouteBadge color={route.color} label={routeBadge(route.name, 1)} className="mt-0.5" />
            <div className="flex-1 min-w-[220px]">
              <h2 className="text-[19px] leading-tight font-bold flex flex-wrap items-center gap-x-2.5 gap-y-1">
                {route.driverName ? `${route.driverName}, ${route.name}` : route.name}
                {isRouteLocked && <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[12px]"><Lock size={11} /> {t('rdmLocked')}</Badge>}
                {isAi && <Badge className="bg-purple-500/15 text-purple-700 dark:text-purple-300 text-[12px]">Gemini AI</Badge>}
              </h2>
              <p className="mt-1 text-[13px] text-muted-foreground flex flex-wrap gap-x-4 gap-y-0.5 tabular-nums">
                {assignedTruck && <span>{assignedTruck.name}</span>}
                <span>{t('rdmVolume')} <b className="text-foreground">{num(stats.volume, 1)} {t('unitM3')}, {volumePercent}%</b></span>
                <span>{t('rdmWeight')} <b className="text-foreground">{num(stats.weight)} {t('unitKg')}, {weightPercent}%</b></span>
                <span>{t('rdmTime')} <b className="text-foreground">{hm(insight.totalMin)}</b></span>
                {costs && <span>{t('rdmCost')} <b className="text-foreground">{num(costs.total)} ₼</b></span>}
              </p>
            </div>
            <div className="flex items-center gap-2 ml-auto">
              {onToggleLockRoute && (
                <Button variant="outline" size="sm" className={cn('text-[13px] gap-1.5 whitespace-nowrap', isRouteLocked && 'border-amber-500 text-amber-700 dark:text-amber-300 bg-amber-500/10')} onClick={() => onToggleLockRoute(route.id)} title={t('rdmLockHint')}>
                  {isRouteLocked ? <Lock size={14} /> : <Unlock size={14} />}
                  <span>{isRouteLocked ? t('rdmLocked') : t('rdmLock')}</span>
                </Button>
              )}
              {onReoptimizeRoute && (
                <Button variant="outline" size="sm" className="text-[13px] gap-1.5 whitespace-nowrap" onClick={() => onReoptimizeRoute(route)}>
                  <Wand2 size={14} />
                  <span>{t('rdmReorder')}</span>
                </Button>
              )}
              <Button variant="ghost" size="icon" onClick={onClose} title={t('btnClose')}><X size={20} /></Button>
            </div>
          </div>

          <div className="mt-3 flex gap-1 overflow-x-auto scrollbar-thin" role="tablist">
            {tabs.map(tab => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={viewMode === tab.id}
                onClick={() => setViewMode(tab.id)}
                className={cn(
                  'h-9 px-3 -mb-px border-b-2 text-[13.5px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer',
                  viewMode === tab.id ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* The way of the truck: depot, stores, depot */}
        {orders.length > 0 && (
          <div className="px-4 sm:px-5 py-3 border-b bg-muted/20 shrink-0">
            <div className="flex items-center gap-4">
              <div className="flex-1 flex gap-[2px] h-2" aria-hidden="true">
                {legParts.map(p => <span key={p.key} className={cn('rounded-full min-w-[6px]', p.cls)} style={{ flexGrow: Math.max(p.km, 0.1), flexBasis: 0 }} />)}
              </div>
              <b className="text-[15px] tabular-nums whitespace-nowrap">{km(legs.totalRoundTripKm)}</b>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-0.5 text-[12.5px] text-muted-foreground tabular-nums">
              {legParts.map(p => <span key={p.key}>{p.label} <b className="text-foreground font-semibold">{km(p.km)}</b></span>)}
            </div>
            {distInfo.isFallback && (
              <p className="mt-1.5 text-[12.5px] text-amber-700 dark:text-amber-300 flex items-start gap-1.5">
                <AlertTriangle size={14} className="shrink-0 mt-0.5" /> {t('rdmStraightNote')}
              </p>
            )}
          </div>
        )}

        {/* Body content */}
        <div className="flex-1 flex overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 scrollbar-thin">
            {viewMode === 'quality' && (
              <div className="grid gap-x-10 gap-y-7 md:grid-cols-2 text-[13.5px]">
                <section>
                  <h3 className="text-[15px] font-bold">{t('rdmScoreTitle')}</h3>
                  <p className="mt-1 flex items-baseline gap-2"><span className="text-[40px] leading-none font-bold tabular-nums">{qualityScore.overall}</span><span className="text-muted-foreground">{t('rdmScoreOf')}</span></p>
                  <dl className="mt-3 space-y-2">
                    {([
                      ['rdmSGeo', qualityScore.geography], ['rdmSVol', qualityScore.volume], ['rdmSDist', qualityScore.distance],
                      ['rdmSDur', qualityScore.duration], ['rdmSBal', qualityScore.balance],
                    ] as const).map(([key, v]) => (
                      <div key={key} className="grid grid-cols-[minmax(0,1fr)_110px_32px] items-center gap-3">
                        <dt>{t(key)}</dt>
                        <dd className="h-1.5 rounded-full bg-muted overflow-hidden"><span className="block h-full rounded-full bg-primary" style={{ width: `${v}%` }} /></dd>
                        <dd className="text-right font-semibold tabular-nums">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </section>

                <section>
                  <h3 className="text-[15px] font-bold">{t('rdmWhy')}</h3>
                  <ul className="mt-2 space-y-1.5 leading-snug">
                    {qualityScore.reasons.map((reason, idx) => <li key={`why-reason-${idx}`} className="pl-3.5 relative before:content-[''] before:absolute before:left-0 before:top-[0.6em] before:w-1.5 before:h-1.5 before:rounded-full before:bg-primary">{reason}</li>)}
                  </ul>
                  {isAi && explanation && (
                    <p className="mt-3 rounded-lg bg-muted/40 px-3 py-2 leading-relaxed text-[13px]">
                      <b className="block">{t('rdmWhyAi')}</b>{explanation}
                    </p>
                  )}
                </section>

                <section>
                  <h3 className="text-[15px] font-bold flex justify-between gap-3">{t('rdmTimeTitle')} <span className="tabular-nums">{hm(insight.totalMin)}</span></h3>
                  <div className="mt-2.5 flex gap-[2px] h-2" aria-hidden="true">
                    <span className="rounded-full bg-primary" style={{ flexGrow: Math.max(1, insight.drivingMin), flexBasis: 0 }} />
                    <span className="rounded-full bg-primary/35" style={{ flexGrow: Math.max(1, insight.serviceMin), flexBasis: 0 }} />
                  </div>
                  <p className="mt-2 flex justify-between gap-3"><span>{t('rdmTimeDrive')}</span><b className="tabular-nums">{hm(insight.drivingMin)}</b></p>
                  <p className="mt-1 flex justify-between gap-3">
                    <span>{t('rdmTimeServe')} <span className="text-muted-foreground">{t('rdmTimeServeHow', { n: insight.stopsCount, m: limits.serviceTimeMinutes ?? 10 })}</span></span>
                    <b className="tabular-nums">{hm(insight.serviceMin)}</b>
                  </p>
                </section>

                <section>
                  <h3 className="text-[15px] font-bold flex justify-between gap-3">{t('rdmCostTitle')} {costs && <span className="tabular-nums">{num(costs.total)} ₼</span>}</h3>
                  {!costs && <p className="mt-1.5 text-muted-foreground">{t('mnNone')}</p>}
                  {costs?.parts.map(part => (
                    <p key={part.key} className="mt-1.5 flex justify-between gap-3">
                      <span>{t(costName[part.key])} <span className="text-muted-foreground tabular-nums">{costHow(part)}</span></span>
                      <b className="tabular-nums">{num(part.sum, 1)}</b>
                    </p>
                  ))}
                </section>
              </div>
            )}

            {/* Stores in the order of the trip: move up and down, keep on this truck, send to another route */}
            {viewMode === 'stores' && (
              <div>
                <p className="pb-2 text-[13px] text-muted-foreground">{t('rdmMoveHint')}</p>
                <ol className="border rounded-xl divide-y overflow-hidden">
                  {routeStores.map((store, i) => {
                    const firstOrder = store.orders[0];
                    const isStoreLocked = Boolean(firstOrder && limits.lockedStops && limits.lockedStops[firstOrder.id]);
                    const otherRoutes = allRoutes.filter(r => r.id !== route.id);
                    const storeLeg = legs.storeLegs[i];
                    const step = 'h-6 w-7 grid place-items-center rounded-md border bg-background hover:bg-muted disabled:opacity-30 disabled:pointer-events-none cursor-pointer';
                    return (
                      <li key={`route-store-${store.name || 'store'}-${i}`} className={cn('px-3 py-2.5 bg-card flex flex-wrap items-center gap-x-4 gap-y-2', isStoreLocked && 'bg-amber-500/5')}>
                        <span className="w-6 text-right text-[14px] font-bold tabular-nums text-muted-foreground">{i + 1}</span>
                        <div className="flex-1 min-w-[190px]">
                          <p className="text-[14px] font-semibold leading-snug">
                            {store.name}
                            {store.region && <span className="ml-2 font-normal text-[12.5px] text-muted-foreground">{store.region}</span>}
                            {isStoreLocked && <span className="ml-2 inline-flex items-center gap-1 text-[12px] font-semibold text-amber-700 dark:text-amber-300"><Lock size={11} /> {t('rdmPinned')}</span>}
                          </p>
                          <p className="text-[12.5px] text-muted-foreground tabular-nums">
                            {storeLeg && <>{t(i === 0 ? 'rdmLegFromDepot' : 'rdmLegStep', { km: num(storeLeg.distanceKm, 1), sum: num(storeLeg.cumulativeKm, 1) })}. </>}
                            {store.orders.map(o => o.orderNumber).join(', ')}
                          </p>
                          {store.orders.some(o => o.stopType || o.splitPart) && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {store.orders.filter(o => o.stopType).map(o => <TransferBadge key={`tb-${o.id}`} order={o} />)}
                              {store.orders.filter(o => o.splitPart).map(o => <SplitBadge key={`sb-${o.id}`} order={o} />)}
                            </div>
                          )}
                        </div>
                        <span className="text-[13px] tabular-nums whitespace-nowrap">{num(store.volume, 1)} {t('unitM3')}, {num(store.weight)} {t('unitKg')}</span>
                        <div className="flex items-center gap-1.5">
                          <button type="button" className={step} disabled={i === 0 || !onUpdateRouteOrders} onClick={() => handleMoveStoreOrder(store.name, 'up')} title={t('rdmUp')} aria-label={t('rdmUp')}><ChevronUp size={14} /></button>
                          <button type="button" className={step} disabled={i === routeStores.length - 1 || !onUpdateRouteOrders} onClick={() => handleMoveStoreOrder(store.name, 'down')} title={t('rdmDown')} aria-label={t('rdmDown')}><ChevronDown size={14} /></button>
                          {onToggleLockStore && firstOrder && (
                            <button type="button" onClick={() => onToggleLockStore(firstOrder.id, route.id)} aria-pressed={isStoreLocked} title={t(isStoreLocked ? 'rdmUnpin' : 'rdmPin')} aria-label={t(isStoreLocked ? 'rdmUnpin' : 'rdmPin')} className={cn(step, isStoreLocked && 'border-amber-500 text-amber-700 dark:text-amber-300 bg-amber-500/15')}>
                              {isStoreLocked ? <Lock size={13} /> : <Unlock size={13} />}
                            </button>
                          )}
                          {otherRoutes.length > 0 && onMoveOrdersToRoute && (
                            <select
                              defaultValue=""
                              aria-label={t('rdmMoveTo')}
                              onChange={(e) => { if (e.target.value) { handleMoveStoreToAnotherRoute(store.name, e.target.value); e.target.value = ''; } }}
                              className="h-7 max-w-[170px] text-[12.5px] rounded-md border border-input bg-background px-2 cursor-pointer"
                            >
                              <option value="" disabled>{t('rdmMoveTo')}</option>
                              {otherRoutes.map((or, orIdx) => <option key={`move-to-${or.id || 'route'}-${orIdx}`} value={or.id}>{or.driverName ? `${or.name}, ${or.driverName}` : or.name} ({or.orderIds.length})</option>)}
                            </select>
                          )}
                        </div>
                      </li>
                    );
                  })}
                  <li className="px-3 py-2.5 bg-muted/30 flex flex-wrap items-baseline justify-between gap-2 text-[13px]">
                    <span className="pl-10 text-muted-foreground">{t('rdmLegBack')} <b className="text-foreground tabular-nums">{km(legs.toWarehouseKm)}</b></span>
                    <b className="tabular-nums">{t('rdmLoop', { km: num(legs.totalRoundTripKm, 1) })}</b>
                  </li>
                </ol>
              </div>
            )}

            {viewMode === 'orders' && (
              <div className="space-y-2">
                {orders.map((o, idx) => (
                  <div key={`route-order-${o.id || 'order'}-${idx}`} className="p-3 bg-card border rounded-xl flex items-center justify-between gap-4 text-xs">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold">#{idx + 1} {o.orderNumber}</span>
                        <span className="font-semibold text-muted-foreground">{o.customerName}</span>
                        <TransferBadge order={o} />
                        <SplitBadge order={o} />
                        {o.shippingDate && (
                          <span className="text-[10px] text-primary bg-primary/10 px-1.5 py-0.2 rounded font-bold">
                            {o.shippingDate}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        {[o.region, `${t('formCode')} ${o.code}`, o.timeSlot].filter(Boolean).join(', ')}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold">{o.stopType === 'pickup' ? `+${num(o.transferVolume || 0, 1)} ${t('unitM3')}, +${num(o.transferWeight || 0)} ${t('unitKg')}` : `${num(o.volume, 1)} ${t('unitM3')}, ${num(o.weight)} ${t('unitKg')}`}</div>
                      <div className="text-[10px] text-muted-foreground">Sətir: {o.satir}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {viewMode === 'dates' && (
              <div className="space-y-3">
                {routeDatesGrouped.map((group, gIdx) => (
                  <div key={`route-date-grp-${group.date || 'date'}-${gIdx}`} className="p-4 bg-card border rounded-xl shadow-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-foreground">{group.date}</span>
                      <span className="text-xs text-muted-foreground">
                        {t('rdmTabStores', { count: group.stores.size })}, {t('rdmTabOrders', { count: group.orders.length }).toLowerCase()}, {num(group.weight)} {t('unitKg')}, {num(group.volume, 1)} {t('unitM3')}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground pl-4 border-l-2 border-primary/40 space-y-1">
                      {group.orders.map((o, oIdx) => (
                        <div key={`grp-order-${o.id || 'order'}-${oIdx}`} className="flex justify-between">
                          <span>{o.customerName} ({o.orderNumber})</span>
                          <span>{Math.ceil(o.weight)} {t('unitKg')}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {viewMode === 'validation' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-2 border-b">
                  <div className="font-bold text-sm flex items-center gap-2">
                    {t('rdmAuditStatus')}{' '}
                    <span className={cn(
                      "px-2.5 py-0.5 rounded-full text-xs font-bold",
                      validation.status === 'VALID' && "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
                      validation.status === 'WARNING' && "bg-amber-500/15 text-amber-700 dark:text-amber-300",
                      validation.status === 'ERROR' && "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                    )}>
                      {validation.status === 'VALID' ? t('rdmReady') : validation.status === 'WARNING' ? t('rdmHasWarnings') : t('rdmHasErrors')}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {t('rdmErrorsCount', { errors: validation.errorCount, warnings: validation.warningCount })}
                  </div>
                </div>

                {validation.issues.length === 0 ? (
                  <div className="p-6 text-center text-emerald-600 dark:text-emerald-400 space-y-2">
                    <CheckCircle2 size={36} className="mx-auto" />
                    <div className="font-bold text-sm">{t('rdmAllCorrect')}</div>
                    <div className="text-xs text-muted-foreground">{t('rdmAllCorrectDesc')}</div>
                  </div>
                ) : (
                  validation.issues.map((issue, idx) => {
                    const said = issueText({ t, num }, issue);
                    return (
                    <div 
                      key={`rdm-issue-${issue.severity}-${idx}`} 
                      className={cn(
                        "p-3 rounded-xl border text-xs flex items-start gap-3",
                        issue.severity === 'ERROR' && "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300",
                        issue.severity === 'WARNING' && "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300",
                        issue.severity === 'INFO' && "bg-muted/40 border-border text-foreground"
                      )}
                    >
                      {issue.severity === 'ERROR' ? (
                        <XCircle size={18} className="text-rose-500 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle size={18} className="text-amber-500 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className="font-bold">{said.title}</div>
                        {said.how && <div className="opacity-85 mt-0.5">{said.how}</div>}
                      </div>
                    </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      </Card>
    </motion.div>
  );
};
