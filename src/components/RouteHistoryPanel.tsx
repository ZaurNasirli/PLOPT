import React, { useState, useEffect, useMemo } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { routeHistoryService, RouteHistoryEntry } from '../services/routeHistoryService';
import type { RoutingLimits } from '../services/routingService';
import { comparePlans, withRoads } from '../services/planNumbers';
import { Route, Order } from '../types';
import { cn } from '../lib/utils';
import { useDayText } from '../day/parts';

/** «02:19» today, «вт, 22 декабря, 22:40» before */
export function useEntryTime() {
  const { locale, dateText } = useDayText();
  return (entry: RouteHistoryEntry): string => {
    const d = new Date(entry.timestamp);
    const time = d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false });
    return d.toDateString() === new Date().toDateString() ? time : `${dateText(d)}, ${time}`;
  };
}

/** What the step did to the trucks and to the way, in the same numbers as in the window «Что изменилось» */
const StepNumbers: React.FC<{ entry: RouteHistoryEntry; routes: Route[]; limits: RoutingLimits }> = ({ entry, routes, limits }) => {
  const { t, num } = useDayText();
  const { before, after } = useMemo(() => comparePlans(entry.snapshotBefore, withRoads(entry.snapshotAfter, routes), limits), [entry, routes, limits]);
  const said = [
    after.trucks !== before.trucks && t('hsTrucksWas', { a: after.trucks, b: before.trucks }),
    Math.abs(after.km - before.km) >= 1 && t('hsWay', { a: num(after.km), b: num(before.km) }),
  ].filter(Boolean);
  return said.length ? <p className="text-[13px] leading-snug text-muted-foreground tabular-nums mt-0.5">{said.join('. ')}</p> : null;
};

interface RouteHistoryPanelProps {
  currentRoutes: Route[];
  currentOrders: Order[];
  limits: RoutingLimits;
  onRestoreState: (routes: Route[], orders: Order[], message: string) => void;
  onCompareVersions: (entry: RouteHistoryEntry) => void;
}

export const RouteHistoryPanel: React.FC<RouteHistoryPanelProps> = ({
  currentRoutes,
  currentOrders,
  limits,
  onRestoreState,
  onCompareVersions
}) => {
  const { t } = useDayText();
  const time = useEntryTime();
  const [history, setHistory] = useState<RouteHistoryEntry[]>(() => routeHistoryService.getHistory());
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'optimization' | 'routes' | 'orders' | 'scenarios'>('all');

  useEffect(() => {
    const unsub = routeHistoryService.subscribe(entries => {
      setHistory(entries);
    });
    return unsub;
  }, []);

  const handleUndo = () => {
    const undoData = routeHistoryService.popUndoSnapshot();
    if (undoData) {
      onRestoreState(undoData.routes, undoData.orders, t('msUndone', { name: undoData.entryTitle }));
    }
  };

  const handleRestoreEntry = (entry: RouteHistoryEntry) => {
    const snapshot = routeHistoryService.getSnapshotToRestore(entry.id);
    if (snapshot) {
      onRestoreState(
        snapshot.routes,
        snapshot.orders,
        t('hsRestored', { name: entry.title })
      );
    }
  };

  const handleClearHistory = () => {
    if (window.confirm(t('historyConfirmClear'))) {
      routeHistoryService.clearHistory();
    }
  };

  const filteredHistory = history.filter(item => {
    if (selectedFilter === 'all') return true;
    if (selectedFilter === 'optimization') return item.actionType === 'route_optimized' || item.actionType === 'mass_optimized';
    if (selectedFilter === 'routes') return item.actionType === 'route_created' || item.actionType === 'route_deleted' || item.actionType === 'stops_reordered' || item.actionType === 'route_updated' || item.actionType === 'vehicle_changed';
    if (selectedFilter === 'orders') return item.actionType === 'order_added' || item.actionType === 'order_removed' || item.actionType === 'order_moved' || item.actionType === 'batch_action';
    if (selectedFilter === 'scenarios') return item.actionType === 'scenario_saved' || item.actionType === 'scenario_restored';
    return true;
  });

  const filters: Array<[typeof selectedFilter, string]> = [
    ['all', t('historyFilterAll')], ['optimization', t('historyFilterOptimization')], ['routes', t('historyFilterRoutes')],
    ['orders', t('historyFilterOrders')], ['scenarios', t('historyFilterScenarios')],
  ];

  return (
    <div className="flex flex-col h-full gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[15px] font-bold">{t('historyPanelTitle')} <span className="font-normal text-muted-foreground">{history.length || ''}</span></h3>
        {history.length > 0 && (
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={handleUndo} title={t('historyUndoTitle')} className="h-8 px-3 inline-flex items-center gap-1.5 rounded-lg text-[13px] font-semibold bg-primary text-primary-foreground hover:bg-primary/90 cursor-pointer">
              <RotateCcw size={13} /> {t('historyUndoBtn')}
            </button>
            <button type="button" onClick={handleClearHistory} title={t('historyClearTitle')} aria-label={t('historyClearTitle')} className="h-8 w-8 grid place-items-center rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer">
              <Trash2 size={15} />
            </button>
          </div>
        )}
      </div>

      {history.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {filters.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={selectedFilter === id}
              onClick={() => setSelectedFilter(id)}
              className={cn('h-7 px-2.5 rounded-full border text-[13px] cursor-pointer', selectedFilter === id ? 'bg-primary/10 border-primary text-foreground font-semibold' : 'text-muted-foreground hover:bg-accent')}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <div className="flex-1 overflow-y-auto scrollbar-thin">
        {filteredHistory.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-[15px] font-semibold">{t('historyPanelEmpty')}</p>
            {history.length === 0 && <p className="mt-1 text-sm text-muted-foreground max-w-[34ch] mx-auto">{t('historyEmptyDesc')}</p>}
          </div>
        ) : (
          <ol className="border rounded-xl bg-card overflow-hidden">
            {filteredHistory.map((entry, idx) => (
              <li key={`history-entry-${entry.id || 'entry'}-${idx}`} className="p-3 border-b last:border-0">
                <div className="flex items-baseline justify-between gap-3">
                  <b className="text-[14px] font-semibold leading-snug">{entry.title}</b>
                  <span className="text-[12.5px] text-muted-foreground tabular-nums whitespace-nowrap">{time(entry)}</span>
                </div>
                {entry.description && entry.description !== entry.title && <p className="text-[13px] leading-snug mt-0.5">{entry.description}</p>}
                <StepNumbers entry={entry} routes={currentRoutes} limits={limits} />
                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
                  <button type="button" onClick={() => onCompareVersions(entry)} title={t('historyCompareTitle')} className="text-primary hover:underline underline-offset-4 cursor-pointer">{t('historyCompareBtn')}</button>
                  <button type="button" onClick={() => handleRestoreEntry(entry)} className="text-primary hover:underline underline-offset-4 cursor-pointer">{t('historyRestoreBtn')}</button>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
};
