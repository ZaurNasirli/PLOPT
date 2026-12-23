import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Play, RefreshCw, X } from 'lucide-react';
import { Route, Order } from '../../types';
import { RoutingLimits } from '../../services/routingService';
import { runSmartLogistics, getVRPConfigForMode } from '../../services/smartLogisticsOptimizer';
import { calculateSolutionMetrics } from '../../services/optimizer/OptimizationResult';
import { buildRoadMatrixLookup } from '../../services/optimizer/DistanceMatrix';
import { WAREHOUSE_LOCATION } from '../../mockData';
import { cn } from '../../lib/utils';
import { useDayText } from '../../day/parts';
import { formatHoursMinutes } from '../../services/routeInsights';
import { moneyOf, pricesOf } from '../../services/money';

export interface WhatIfScenarioResult {
  id: string;
  name: string;
  targetTrucks: number;
  actualTrucks: number;
  totalDistanceKm: number;
  totalDurationMin: number;
  avgRouteDurationMin: number;
  worstRouteDurationMin: number;
  worstRouteDistanceKm: number;
  avgVolumeUtilization: number;
  avgWeightUtilization: number;
  /** by the dispatcher's prices; null = none are set */
  cost: number | null;
  routes: Route[];
  /** orders that found no place in this option */
  left: number;
}

interface WhatIfModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentRoutes: Route[];
  orders: Order[];
  limits: RoutingLimits;
  onApplyScenario: (routes: Route[]) => void;
}

export const WhatIfModal: React.FC<WhatIfModalProps> = ({
  isOpen,
  onClose,
  currentRoutes,
  orders,
  limits,
  onApplyScenario
}) => {
  const { t, num, count } = useDayText();
  const [isRunning, setIsRunning] = useState(false);
  const [scenarios, setScenarios] = useState<WhatIfScenarioResult[]>([]);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const planned = currentRoutes.filter(r => r.orderIds.length > 0);
  const currentVehicleCount = planned.length || 6;

  const prices = pricesOf(limits);

  const handleRunWhatIfAnalysis = async () => {
    setIsRunning(true);
    setFailed(false);
    setScenarios([]);
    try {
      const activeOrders = orders;
      if (activeOrders.length === 0) {
        setIsRunning(false);
        return;
      }

      const matrix = await buildRoadMatrixLookup(activeOrders, WAREHOUSE_LOCATION);
      const fleetOptions = [
        Math.max(1, currentVehicleCount - 1),
        currentVehicleCount,
        currentVehicleCount + 1
      ];

      // Remove duplicate counts
      const uniqueCounts = Array.from(new Set(fleetOptions)).sort((a, b) => a - b);
      const results: WhatIfScenarioResult[] = [];

      for (const targetFleet of uniqueCounts) {
        const scenarioLimits: RoutingLimits = {
          ...limits,
          maxVehicles: targetFleet,
          optimizationMode: 'fast'
        };

        const generatedRoutes = await runSmartLogistics(
          activeOrders,
          scenarioLimits,
          () => {}
        );

        const activeGenRoutes = generatedRoutes.filter(r => r.orderIds.length > 0);
        const actualCount = activeGenRoutes.length;

        // Calculate route metrics
        const solutionIndices = activeGenRoutes.map(r => 
          r.orderIds.map(id => {
            const idx = activeOrders.findIndex(o => o.id === id);
            return idx >= 0 ? idx + 1 : -1;
          }).filter(i => i > 0)
        );

        const metrics = calculateSolutionMetrics(
          solutionIndices,
          activeOrders,
          matrix,
          scenarioLimits,
          getVRPConfigForMode('fast')
        );

        // Find worst route (longest route)
        let worstDur = 0;
        let worstDist = 0;
        activeGenRoutes.forEach(r => {
          const rIndices = r.orderIds.map(id => activeOrders.findIndex(o => o.id === id) + 1).filter(i => i > 0);
          const d = matrix.calculateRoundTripDistance(rIndices);
          const dur = matrix.calculateRoundTripDuration(rIndices) + (r.orderIds.length * 10);
          if (dur > worstDur) worstDur = dur;
          if (d > worstDist) worstDist = d;
        });

        const avgDur = actualCount > 0 ? Math.round(metrics.totalDurationMin / actualCount) : 0;
        const byId = new Map(activeOrders.map(o => [o.id, o]));
        const loads = activeGenRoutes.map(r => r.orderIds.flatMap(id => byId.get(id) ?? []));
        const totalCost = prices && Math.round(moneyOf({
          trucks: actualCount, km: metrics.totalDistanceKm, minutes: metrics.totalDurationMin,
          stores: loads.reduce((n, list) => n + new Set(list.map(o => o.customerName)).size, 0),
          kg: loads.reduce((n, list) => n + list.reduce((k, o) => k + (o.weight || 0), 0), 0),
        }, prices));

        const routed = activeGenRoutes.reduce((n, r) => n + r.orderIds.length, 0);

        results.push({
          id: `scenario-${targetFleet}-trucks`,
          name: String(targetFleet),
          targetTrucks: targetFleet,
          actualTrucks: actualCount,
          totalDistanceKm: metrics.totalDistanceKm,
          totalDurationMin: metrics.totalDurationMin,
          avgRouteDurationMin: avgDur,
          worstRouteDurationMin: worstDur,
          worstRouteDistanceKm: worstDist,
          avgVolumeUtilization: metrics.avgVolumeUtilization,
          avgWeightUtilization: metrics.avgWeightUtilization,
          cost: totalCost,
          routes: generatedRoutes,
          left: Math.max(0, activeOrders.length - routed)
        });
      }

      setScenarios(results);
      if (results.length > 0) {
        setSelectedScenarioId(results[1]?.id || results[0].id);
      }
    } catch (e) {
      console.error('What-If analysis error:', e);
      setFailed(true);
    } finally {
      setIsRunning(false);
    }
  };

  const currentScenario = scenarios.find(s => s.id === selectedScenarioId);
  const base = scenarios.find(s => s.targetTrucks === currentVehicleCount) || scenarios[0];
  const cheapest = scenarios.filter(s => s.left === 0 && s.cost !== null).reduce<WhatIfScenarioResult | null>((a, s) => (!a || s.cost! < a.cost! ? s : a), null);
  const hm = (m: number) => formatHoursMinutes(m, t('unitHourShort'), t('unitMinShort'));

  /** «Машин на 1 меньше, путь длиннее на 3%, дешевле на 12 ₼» */
  const difference = (sc: WhatIfScenarioResult): string => {
    const trucks = sc.actualTrucks - base.actualTrucks;
    const road = base.totalDistanceKm > 0 ? ((sc.totalDistanceKm - base.totalDistanceKm) / base.totalDistanceKm) * 100 : 0;
    const money = sc.cost === null || base.cost === null ? null : sc.cost - base.cost;
    return [
      trucks === 0 ? t('wiSameTrucks') : t(trucks < 0 ? 'wiFewer' : 'wiMore', { n: Math.abs(trucks) }),
      Math.abs(road) < 0.05 ? t('wiSameRoad') : t(road > 0 ? 'wiLonger' : 'wiShorter', { p: num(Math.abs(road), 1) }),
      money !== null && (money === 0 ? t('wiSameCost') : t(money > 0 ? 'wiDearer' : 'wiCheaper', { c: num(Math.abs(money)) })),
    ].filter(Boolean).join(', ');
  };

  return (
    <div className="fixed inset-0 z-[3500] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <motion.div
        initial={{ scale: 0.95, opacity: 0, y: 15 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        role="dialog"
        aria-modal="true"
        aria-label={t('wiTitle')}
        data-window="whatif"
        className="bg-card border shadow-2xl rounded-2xl w-full max-w-5xl overflow-hidden flex flex-col max-h-[92vh] text-card-foreground"
      >
        <div className={cn('p-5 flex items-start justify-between gap-4', (scenarios.length > 0 || failed || orders.length === 0) && 'border-b')}>
          <div>
            <h2 className="text-lg font-bold text-foreground">{t('wiTitle')}</h2>
            <p className="text-sm text-muted-foreground mt-0.5 max-w-[68ch]">
              {planned.length > 0 && `${t('wiNowPlan', { n: count('dayTrucks', planned.length) })} `}
              {t(currentVehicleCount > 1 ? 'wiLead' : 'wiLeadOne')}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isRunning || orders.length === 0}
              onClick={handleRunWhatIfAnalysis}
              className={cn(
                'px-4 h-10 rounded-lg text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap',
                isRunning || orders.length === 0 ? 'bg-muted text-muted-foreground cursor-not-allowed' : 'bg-primary text-primary-foreground hover:bg-primary/90'
              )}
            >
              {isRunning ? <RefreshCw size={16} className="animate-spin" /> : <Play size={16} />}
              <span>{isRunning ? t('wiRunning') : t('wiRun')}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('btnClose')}
              title={t('btnClose')}
              className="h-10 w-10 grid place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className={cn('overflow-y-auto space-y-4 scrollbar-thin', (scenarios.length > 0 || failed || orders.length === 0) && 'p-5')}>
          {orders.length === 0 && <p className="text-sm text-muted-foreground">{t('wiNoOrders')}</p>}
          {failed && <p className="text-sm text-destructive">{t('wiFail')}</p>}

          {scenarios.length > 0 && base && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3" role="radiogroup" aria-label={t('wiTitle')}>
                {scenarios.map((sc, idx) => {
                  const isSelected = sc.id === selectedScenarioId;
                  const rows: [string, string][] = [
                    ['wiRoad', `${num(sc.totalDistanceKm, 1)}\u00a0${t('unitKm')}`],
                    ['wiHours', hm(sc.totalDurationMin)],
                    ['rdmSVol', `${num(sc.avgVolumeUtilization)}%`],
                    ['wiWeight', `${num(sc.avgWeightUtilization)}%`],
                    ['wiLongest', `${hm(sc.worstRouteDurationMin)}, ${num(sc.worstRouteDistanceKm, 1)}\u00a0${t('unitKm')}`],
                  ];
                  return (
                    <button
                      key={`whatif-sc-${sc.id}-${idx}`}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => setSelectedScenarioId(sc.id)}
                      className={cn(
                        'p-4 rounded-xl border-2 text-left transition-colors cursor-pointer flex flex-col gap-3',
                        isSelected ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50 bg-card'
                      )}
                    >
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="text-xl font-bold">{count('dayTrucks', sc.actualTrucks)}</span>
                        <span className="text-xs text-muted-foreground">
                          {[sc === base && t('wiNow'), sc === cheapest && t('wiBest')].filter(Boolean).join(', ')}
                        </span>
                      </span>
                      <span className="grid gap-1.5 text-sm">
                        {rows.map(([label, value]) => (
                          <span key={label} className="flex justify-between gap-3">
                            <span className="text-muted-foreground">{t(label)}</span>
                            <span className="font-semibold tabular-nums text-right">{value}</span>
                          </span>
                        ))}
                        {sc.cost !== null && (
                          <span className="flex justify-between gap-3 pt-1.5 border-t">
                            <span className="text-muted-foreground">{t('wiCost')}</span>
                            <span className="font-bold tabular-nums">{num(sc.cost)} ₼</span>
                          </span>
                        )}
                      </span>
                      {sc !== base && <span className="text-[13px] leading-snug">{difference(sc)}</span>}
                      {sc.actualTrucks > sc.targetTrucks && <span className="text-[13px] leading-snug text-muted-foreground">{t('wiMissed', { m: count('dayTrucks', sc.actualTrucks) })}</span>}
                      {sc.actualTrucks < sc.targetTrucks && <span className="text-[13px] leading-snug text-muted-foreground">{t('wiSpare', { m: count('dayTrucks', sc.actualTrucks) })}</span>}
                      {sc.left > 0 && <span className="text-[13px] leading-snug font-semibold text-destructive">{t('wiLeft', { n: num(sc.left) })}</span>}
                    </button>
                  );
                })}
              </div>

              {currentScenario && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <p className="text-sm text-muted-foreground">{t('wiReplace')}</p>
                  <button
                    type="button"
                    onClick={() => {
                      onApplyScenario(currentScenario.routes);
                      onClose();
                    }}
                    className="px-4 h-10 rounded-lg text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Check size={16} />
                    <span>{t('wiApply', { m: count('dayTrucks', currentScenario.actualTrucks) })}</span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
};
