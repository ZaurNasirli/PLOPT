import React from 'react';
import { AlertTriangle, Lock, Map as MapIcon } from 'lucide-react';
import { RouteInsight } from '../../services/routeInsights';
import { useTranslation } from '../../i18n/I18nContext';
import { cn } from '../../lib/utils';
import { RouteBadge, StatusPill, inkOn, routeBadge } from './RouteViewParts';

/** "07:00" → 420 */
export function parseClock(v: string, fallback: number): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(v || '');
  if (!m) return fallback;
  const h = Number(m[1]); const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : fallback;
}

/** 420 → "07:00" (wraps past midnight) */
export function clock(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/**
 * Estimated arrival at each stop and the return to the depot.
 * The route's own driving and unloading time (from the router settings) is spread over its legs:
 * driving in proportion to the leg length, unloading evenly between the stops.
 */
export function stopTimes(insight: RouteInsight, departure: number): { arrivals: number[]; back: number } {
  // spread over the legs themselves, so the last stop plus the way back always ends at the return time
  const legTotal = insight.stops.reduce((sum, s) => sum + s.legKm, 0) + insight.returnKm;
  const perKm = legTotal > 0 ? insight.drivingMin / legTotal : 0;
  const unload = insight.stops.length ? insight.serviceMin / insight.stops.length : 0;
  let t = departure;
  const arrivals = insight.stops.map(s => {
    t += s.legKm * perKm;
    const at = t;
    t += unload;
    return at;
  });
  return { arrivals, back: departure + insight.totalMin };
}

interface RouteTimelineProps {
  items: RouteInsight[];
  departure: number;
  selectedRouteId: string | null;
  lockedRouteIds: string[];
  onSelect: (id: string | null) => void;
  onHover: (id: string | null) => void;
  unrouted: { count: number; names: string[] };
  onShowUnrouted: () => void;
  emptyAction?: React.ReactNode;
}

const n1 = (v: number) => String(Math.round(v * 10) / 10);

/** «Ведомость»: every route is a line on the clock, from leaving the depot to coming back. */
export const RouteTimeline: React.FC<RouteTimelineProps> = ({
  items, departure, selectedRouteId, lockedRouteIds, onSelect, onHover, unrouted, onShowUnrouted, emptyAction
}) => {
  const { t } = useTranslation();
  const timed = items.map(i => ({ i, ...stopTimes(i, departure) }));
  const from = Math.floor(departure / 60) * 60;
  const lastBack = timed.reduce((m, x) => Math.max(m, x.back), departure + 60);
  const to = Math.max(from + 120, Math.ceil(lastBack / 60) * 60);
  const span = to - from;
  const x = (min: number) => `${((min - from) / span) * 100}%`;
  const hours: number[] = [];
  const step = span > 12 * 60 ? 120 : 60;
  for (let h = from; h <= to; h += step) hours.push(h);

  return (
    <div className="flex-1 min-w-0 overflow-auto bg-card">
      {/* hours along the top */}
      <div className="sticky top-0 z-10 bg-card/95 backdrop-blur grid grid-cols-[210px_minmax(0,1fr)_48px] gap-3 px-5 pt-3 pb-1.5 border-b text-[11.5px] text-muted-foreground">
        <span>{t('rvRoutes')}</span>
        <span className="relative h-4">
          {hours.map(h => (
            <span key={h} className="absolute -translate-x-1/2 tabular-nums" style={{ left: x(h) }}>{clock(h)}</span>
          ))}
        </span>
        <span />
      </div>

      {items.length === 0 ? (
        <div className="px-5 py-10 text-center space-y-3">
          <p className="text-[14px] text-muted-foreground">{t('rvEmpty')}</p>
          {emptyAction}
        </div>
      ) : (
        <ul className="px-3 py-2 space-y-1" role="listbox" aria-label={t('rvRoutes')}>
          {timed.map(({ i, arrivals, back }, idx) => {
            const selected = i.route.id === selectedRouteId;
            const color = i.route.color;
            const firstAt = arrivals[0] ?? departure;
            const lastAt = arrivals[arrivals.length - 1] ?? departure;
            return (
              <li
                key={i.route.id}
                id={`rv-row-${i.route.id}`}
                role="option"
                aria-selected={selected}
                tabIndex={0}
                onClick={() => onSelect(selected ? null : i.route.id)}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(selected ? null : i.route.id); } }}
                onMouseEnter={() => onHover(i.route.id)}
                onMouseLeave={() => onHover(null)}
                className={cn(
                  'grid grid-cols-[210px_minmax(0,1fr)_48px] gap-3 items-center px-2 py-2 rounded-lg cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors',
                  selected ? 'bg-accent' : 'bg-muted/60 hover:bg-muted',
                  !i.route.isVisible && 'opacity-55'
                )}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <RouteBadge color={color} label={routeBadge(i.route.name, idx + 1)} />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1 text-[13px] font-semibold tabular-nums">
                      <span className="truncate">{t('tlRouteLine', { km: n1(i.km), stops: i.stopsCount })}</span>
                      {lockedRouteIds.includes(i.route.id) && <Lock size={11} className="text-warning shrink-0" aria-label={t('rvLocked')} />}
                    </span>
                    {i.status !== 'ok' ? (
                      <StatusPill status={i.status} className="mt-0.5 px-1.5! py-0! text-[10.5px]!" />
                    ) : (
                      <span className="block text-[11.5px] text-muted-foreground truncate">
                        {[i.truckName, i.loadPct === null ? null : t('tlLoad', { pct: i.loadPct })].filter(Boolean).join(', ')}
                      </span>
                    )}
                  </span>
                </span>

                <span className="relative h-7" aria-hidden="true">
                  {/* out from the depot and back: dotted; the delivery part: solid */}
                  <span className="absolute top-1/2 -translate-y-1/2 border-t-2 border-dotted" style={{ left: x(departure), width: `calc(${x(firstAt)} - ${x(departure)})`, borderColor: color }} />
                  <span className="absolute top-1/2 -translate-y-1/2 h-[3px] rounded-full" style={{ left: x(firstAt), width: `calc(${x(lastAt)} - ${x(firstAt)})`, backgroundColor: color }} />
                  <span className="absolute top-1/2 -translate-y-1/2 border-t-2 border-dotted" style={{ left: x(lastAt), width: `calc(${x(back)} - ${x(lastAt)})`, borderColor: color }} />
                  <span className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2 h-2 bg-foreground rounded-[2px]" style={{ left: x(departure) }} />
                  <span className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2 h-2 bg-foreground rounded-[2px]" style={{ left: x(back) }} />
                  {arrivals.map((at, k) => selected ? (
                    <span key={k} className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[17px] h-[17px] rounded-full grid place-items-center text-[9px] font-bold ring-2 ring-card"
                      style={{ left: x(at), backgroundColor: color, color: inkOn(color) }}>{k + 1}</span>
                  ) : (
                    <span key={k} className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[9px] h-[9px] rounded-full bg-card border-2"
                      style={{ left: x(at), borderColor: color }} />
                  ))}
                </span>

                <span className="text-[12px] tabular-nums text-muted-foreground">{clock(back)}</span>
              </li>
            );
          })}
        </ul>
      )}

      {unrouted.count > 0 && (
        <div className="mx-3 mb-4 mt-1 rounded-lg border border-primary/25 bg-accent/60 px-3 py-2.5 flex flex-wrap items-center gap-2">
          <AlertTriangle size={15} className="text-primary shrink-0" />
          <span className="text-[13px] font-semibold text-accent-foreground">{t('planUnrouted', { n: unrouted.count })}</span>
          {unrouted.names.map(n => (
            <span key={n} className="px-2 py-0.5 rounded-md border bg-card text-[12px] max-w-[180px] truncate" title={n}>{n}</span>
          ))}
          <button type="button" onClick={onShowUnrouted}
            className="ml-auto h-8 px-3 inline-flex items-center gap-1.5 rounded-lg border bg-card text-[12.5px] font-semibold hover:bg-muted cursor-pointer">
            <MapIcon size={14} /> {t('tlShowOnMap')}
          </button>
        </div>
      )}
    </div>
  );
};
