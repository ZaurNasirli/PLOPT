import React from 'react';
import { Table2, EyeOff, Lock } from 'lucide-react';
import { RouteInsight } from '../../services/routeInsights';
import { useDayText } from '../../day/parts';
import { cn } from '../../lib/utils';
import { formatHoursMinutes } from '../../services/routeInsights';
import { LoadBar, RouteBadge, RouteDot, RouteListFilter, RouteListSort, StatusPill, routeBadge } from './RouteViewParts';

interface RouteSummaryListProps {
  /** already filtered and sorted */
  items: RouteInsight[];
  totalCount: number;
  selectedRouteId: string | null;
  lockedRouteIds: string[];
  filter: RouteListFilter;
  sort: RouteListSort;
  onSetFilter: (f: RouteListFilter) => void;
  onSetSort: (s: RouteListSort) => void;
  onSelect: (id: string | null) => void;
  onHover: (id: string | null) => void;
  onOpenTable: () => void;
  /** Shown right under the chosen route (its stops and actions) */
  expanded?: React.ReactNode;
  /** «Каспий» rows: route number badge, km · time, load bar on the right */
  rich?: boolean;
}

/** Compact, uniform list of routes: status and load are readable at a glance. */
export const RouteSummaryList: React.FC<RouteSummaryListProps> = ({
  items, totalCount, selectedRouteId, lockedRouteIds, filter, sort, onSetFilter, onSetSort, onSelect, onHover, onOpenTable, expanded, rich = false
}) => {
  const { t, num, count } = useDayText();
  const hm = (m: number) => formatHoursMinutes(m, t('unitHourShort'), t('unitMinShort'));

  return (
    <div className="border rounded-xl bg-card overflow-hidden">
      <div className="px-3 py-2.5 border-b space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-bold">
            {t('rvRoutes')} {items.length !== totalCount || !rich ? <span className="text-muted-foreground font-semibold tabular-nums">{rich ? '' : '· '}{t('rvOf', { shown: items.length, total: totalCount })}</span> : <span className="text-muted-foreground font-semibold tabular-nums">{totalCount}</span>}
          </span>
          <button
            type="button"
            onClick={onOpenTable}
            className="inline-flex items-center gap-1 h-7 px-2 rounded-lg border text-[12px] font-semibold hover:border-primary hover:text-primary cursor-pointer"
            title={t('rvSummaryTable')}
          >
            <Table2 size={13} /> {t('rvSummaryTable')}
          </button>
        </div>
        <div className={cn("flex items-center justify-between gap-2", !rich && "flex-wrap")}>
          <div className="flex gap-1 shrink-0" role="group" aria-label={t('rvRoutes')}>
            {(['all', 'attention'] as RouteListFilter[]).map(f => (
              <button
                key={f}
                type="button"
                aria-pressed={filter === f}
                onClick={() => onSetFilter(f)}
                className={cn(
                  'h-7 px-2.5 rounded-full border text-[12px] font-semibold cursor-pointer',
                  filter === f ? 'bg-primary/12 border-primary text-foreground' : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {f === 'all' ? t('rvFilterAll') : t('rvFilterAttention')}
              </button>
            ))}
          </div>
          <select
            id="route-list-sort"
            value={sort}
            onChange={e => onSetSort(e.target.value as RouteListSort)}
            className={cn("h-7 px-1.5 rounded-lg border bg-background text-[12px] font-semibold cursor-pointer", rich && "flex-1 min-w-0 max-w-[190px]")}
            aria-label={t('rvSort')}
          >
            <option value="num">{t('rvSortNum')}</option>
            <option value="km">{t('rvSortKm')}</option>
            <option value="load">{t('rvSortLoad')}</option>
            <option value="low">{t('rvSortLow')}</option>
          </select>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="p-6 text-center text-[13px] text-muted-foreground">
          {totalCount === 0 ? t('rvEmpty') : t('rvNoAttention')}
        </div>
      ) : (
        <ul className="divide-y" role="listbox" aria-label={t('rvRoutes')}>
          {items.map((i, idx) => {
            const selected = i.route.id === selectedRouteId;
            const locked = lockedRouteIds.includes(i.route.id);
            const rowProps = {
              id: `rv-row-${i.route.id}`,
              role: 'option' as const,
              'aria-selected': selected,
              tabIndex: 0,
              onClick: () => onSelect(selected ? null : i.route.id),
              onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(selected ? null : i.route.id); } },
              onMouseEnter: () => onHover(i.route.id),
              onMouseLeave: () => onHover(null),
            };
            const marks = (
              <>
                {locked && <Lock size={12} className={cn('shrink-0', rich ? 'text-warning' : 'text-amber-500')} aria-label={t('rvLocked')} />}
                {i.route.barrierStatus === 'detour' && (
                  <span className="text-[11px] shrink-0" title={t('barrierRouteDetourBadge')} aria-label={t('barrierRouteDetourBadge')}>🚧</span>
                )}
                {!i.route.isVisible && <EyeOff size={12} className="text-muted-foreground shrink-0" />}
              </>
            );
            return (
              <React.Fragment key={`rv-row-${i.route.id}`}>
              {rich ? (
                <li
                  {...rowProps}
                  className={cn(
                    'relative grid grid-cols-[24px_minmax(0,1fr)_auto] gap-x-2.5 items-start px-3 py-2.5 cursor-pointer transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset',
                    selected ? 'bg-accent/45' : 'hover:bg-muted/60',
                    !i.route.isVisible && 'opacity-55'
                  )}
                >
                  <RouteBadge color={i.route.color} label={routeBadge(i.route.name, idx + 1)} className="mt-0.5 row-span-2" />
                  <span className="flex items-center gap-1.5 min-w-0 pt-px">
                    <span className="font-semibold text-[13.5px] truncate" title={i.route.name}>{i.route.driverName || i.route.name}</span>
                    {marks}
                  </span>
                  <span className="w-[92px] pt-0.5">
                    <LoadBar pct={i.loadPct} status={i.status} />
                  </span>
                  <span className="col-start-2 col-span-2 min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-muted-foreground tabular-nums">
                    {count('dayStores', i.stopsCount)}, {num(i.km, 1)} {t('unitKm')}, {hm(i.totalMin)}
                    {i.status !== 'ok' && <StatusPill status={i.status} />}
                  </span>
                </li>
              ) : (
                <li
                  {...rowProps}
                  className={cn(
                    'relative px-3 py-2.5 cursor-pointer transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset',
                    selected ? 'bg-primary/10' : 'hover:bg-muted/50',
                    !i.route.isVisible && 'opacity-55'
                  )}
                >
                  {selected && <span className="absolute left-0 inset-y-0 w-1" style={{ backgroundColor: i.route.color }} />}
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 min-w-0">
                      <RouteDot color={i.route.color} />
                      <span className="font-semibold text-[14px] truncate" title={i.route.name}>{i.route.name}</span>
                      {marks}
                    </span>
                    <StatusPill status={i.status} />
                  </div>
                  <div className="mt-1.5 flex items-center gap-3 text-[12.5px] text-muted-foreground">
                    <span className="tabular-nums shrink-0">
                      {i.stopsCount} {t('rvStops')} · <span className="text-foreground font-semibold">{i.km}</span> {t('unitKm')}
                    </span>
                    <LoadBar pct={i.loadPct} status={i.status} className="flex-1" />
                  </div>
                </li>
              )}
              {selected && expanded && <li role="presentation" className="!border-t-0">{expanded}</li>}
              </React.Fragment>
            );
          })}
        </ul>
      )}
    </div>
  );
};
