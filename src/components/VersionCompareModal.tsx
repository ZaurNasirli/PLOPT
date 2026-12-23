/** «Что изменилось»: one step of the action history, the plan before it and after it */
import React, { useEffect, useMemo } from 'react';
import { X } from 'lucide-react';
import type { RouteHistoryEntry } from '../services/routeHistoryService';
import type { RouteInsight } from '../services/routeInsights';
import type { RoutingLimits } from '../services/routingService';
import type { Route, Order } from '../types';
import { comparePlans, withRoads } from '../services/planNumbers';
import { useEntryTime } from './RouteHistoryPanel';
import { useDayText } from '../day/parts';
import { PlanCompareTable } from './routes/PlanCompareTable';
import { RouteBadge, routeBadge } from './routes/RouteViewParts';
import { Button } from './common/UIComponents';

interface VersionCompareModalProps {
  isOpen: boolean;
  onClose: () => void;
  entry: RouteHistoryEntry | null;
  limits: RoutingLimits;
  /** the plan as it is now, with its road distances */
  routes: Route[];
  onRestoreSnapshot: (routes: Route[], orders: Order[], message: string) => void;
}

const RouteLines: React.FC<{ title: string; routes: RouteInsight[] }> = ({ title, routes }) => {
  const { t, num, count } = useDayText();
  return (
    <section>
      <h3 className="text-[15px] font-semibold pb-1.5 border-b">{title}</h3>
      {routes.length === 0 ? <p className="py-3 text-sm text-muted-foreground">{t('planNoRoutes')}</p> : (
        <ol className="max-h-60 overflow-y-auto scrollbar-thin">
          {routes.map((i, k) => (
            <li key={i.route.id} className="flex items-center gap-2.5 py-1.5 border-b border-border/60 last:border-0 text-sm tabular-nums">
              <RouteBadge color={i.route.color} label={routeBadge(i.route.name, k + 1)} />
              <span className="min-w-0 flex-1"><b className="block truncate font-medium">{i.route.name}</b></span>
              <span className="text-right whitespace-nowrap text-muted-foreground">{count('dayStores', i.stopsCount)}, {num(i.km, 1)} {t('unitKm')}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
};

export const VersionCompareModal: React.FC<VersionCompareModalProps> = ({ isOpen, onClose, entry, limits, routes, onRestoreSnapshot }) => {
  const { t } = useDayText();
  const time = useEntryTime();
  const comparison = useMemo(() => (entry ? comparePlans(entry.snapshotBefore, withRoads(entry.snapshotAfter, routes), limits) : null), [entry, routes, limits]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !entry || !comparison) return null;

  return (
    <div className="fixed inset-0 z-[3200] flex items-center justify-center p-4 bg-black/60 animate-in fade-in duration-150">
      <div role="dialog" aria-modal="true" aria-labelledby="plan-change-title" data-window="change" className="bg-card border rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden text-card-foreground">
        <div className="p-6 pb-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">{time(entry)}</p>
            <h2 id="plan-change-title" className="mt-0.5 text-xl leading-tight font-bold">{entry.title}</h2>
            {entry.description && entry.description !== entry.title && <p className="mt-0.5 text-sm">{entry.description}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label={t('btnClose')} title={t('btnClose')} className="p-1.5 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer">
            <X size={18} />
          </button>
        </div>
        <div className="px-6 pb-5 overflow-y-auto space-y-5 scrollbar-thin">
          <PlanCompareTable comparison={comparison} />
          <div className="grid gap-5 md:grid-cols-2">
            <RouteLines title={t('pcBefore')} routes={comparison.routesBefore} />
            <RouteLines title={t('pcAfter')} routes={comparison.routesAfter} />
          </div>
        </div>
        <div className="px-6 py-4 border-t flex flex-wrap items-center justify-end gap-2.5">
          <Button variant="outline" className="h-10 px-4" onClick={onClose}>{t('btnClose')}</Button>
          <Button
            className="h-10 px-5 font-semibold"
            onClick={() => { onRestoreSnapshot(entry.snapshotBefore.routes, entry.snapshotBefore.orders, t('hsRestored', { name: entry.title })); onClose(); }}
          >
            {t('historyRestoreBtn')}
          </Button>
        </div>
      </div>
    </div>
  );
};
