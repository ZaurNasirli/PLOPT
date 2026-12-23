/** The window after a calculation: is the new plan better than the one before it, and by how much */
import React, { useEffect, useMemo } from 'react';
import { X } from 'lucide-react';
import type { RouteHistoryEntry } from '../services/routeHistoryService';
import type { RoutingLimits } from '../services/routingService';
import type { Route, Order } from '../types';
import { comparePlans, withRoads } from '../services/planNumbers';
import { useDayText } from '../day/parts';
import { PlanCompareTable, usePlanVerdict } from './routes/PlanCompareTable';
import { Button } from './common/UIComponents';

interface OptimizationDiffModalProps {
  isOpen: boolean;
  onClose: () => void;
  entry: RouteHistoryEntry | null;
  limits: RoutingLimits;
  /** the plan as it is now: its road distances arrive while this window is open */
  routes: Route[];
  measuring: boolean;
  onRollback: (routes: Route[], orders: Order[]) => void;
  /** opens the page where the trucks drive this plan */
  onSeeDay: () => void;
}

export const OptimizationDiffModal: React.FC<OptimizationDiffModalProps> = ({ isOpen, onClose, entry, limits, routes, measuring, onRollback, onSeeDay }) => {
  const { t } = useDayText();
  const verdict = usePlanVerdict();
  const after = useMemo(() => (entry ? withRoads(entry.snapshotAfter, routes) : null), [entry, routes]);
  const comparison = useMemo(() => (entry && after ? comparePlans(entry.snapshotBefore, after, limits) : null), [entry, after, limits]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !entry || !after || !comparison) return null;
  const first = comparison.before.trucks === 0;
  const done = after.routes.filter(r => r.isRealRoad).length;
  const note = done === after.routes.length ? undefined
    : measuring ? t('pcRoadsSoon', { a: done, b: after.routes.length })
    : done === 0 ? t('pcStraight') : undefined;

  return (
    <div className="fixed inset-0 z-[3300] flex items-center justify-center p-4 bg-black/60 animate-in fade-in duration-150">
      <div role="dialog" aria-modal="true" aria-labelledby="plan-result-title" data-window="result" className="bg-card border rounded-2xl shadow-2xl w-full max-w-xl max-h-[92vh] overflow-y-auto text-card-foreground">
        <div className="p-6 pb-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">{entry.title}</p>
            <h2 id="plan-result-title" className="mt-0.5 text-[26px] leading-tight font-bold text-balance">{verdict(comparison)}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label={t('btnClose')} title={t('btnClose')} className="p-1.5 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer">
            <X size={18} />
          </button>
        </div>

        <div className="px-6 pb-5">
          <PlanCompareTable comparison={comparison} note={note} />
          <button type="button" onClick={() => { onClose(); onSeeDay(); }} className="mt-4 text-[15px] font-medium text-primary underline-offset-4 hover:underline cursor-pointer">
            {t('pcSeeDay')}
          </button>
        </div>

        <div className="px-6 py-4 border-t">
          <div className="flex flex-wrap items-center justify-end gap-2.5">
            {!first && (
              <Button variant="outline" className="h-10 px-4" onClick={() => { onRollback(entry.snapshotBefore.routes, entry.snapshotBefore.orders); onClose(); }}>
                {t('pcBack')}
              </Button>
            )}
            <Button className="h-10 px-5 font-semibold" onClick={onClose}>{first ? t('pcToRoutes') : t('pcKeep')}</Button>
          </div>
          {!first && <p className="mt-3 text-[13px] text-muted-foreground text-right">{t('pcSaved')}</p>}
        </div>
      </div>
    </div>
  );
};
