import React from 'react';
import { AlertTriangle, Table2 } from 'lucide-react';
import { RouteInsight, formatHoursMinutes } from '../../services/routeInsights';
import { useTranslation } from '../../i18n/I18nContext';
import { cn } from '../../lib/utils';

/** Dark or light text, whichever reads better on the route colour */
export function inkOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return '#0B1424';
  const n = parseInt(m[1], 16);
  const lin = (c: number) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return L > 0.22 ? '#0B1424' : '#FFFFFF';
}

/** Short label for the route badge: the number at the end of its name, otherwise its place in the list */
export function routeBadge(name: string, fallback: number): string {
  const m = /(\d+)\s*$/.exec(name || '');
  return m ? m[1] : String(fallback);
}

export interface RouteRibbonSummary {
  routes: number;
  km: number;
  ordersInRoute: number;
  ordersTotal: number;
  volume: number;
  unrouted: number;
}

interface RouteRibbonProps {
  items: RouteInsight[];
  summary: RouteRibbonSummary;
  selectedRouteId: string | null;
  hoveredRouteId: string | null;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  onShowUnrouted: () => void;
  onOpenTable: () => void;
  style?: React.CSSProperties;
}

const nf1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString('ru-RU', { maximumFractionDigits: 1 });
const nf0 = (n: number) => Math.round(n).toLocaleString('ru-RU');

/** «Ночная смена»: the plan in one strip along the bottom of the map. A card per route; click to focus it. */
export const RouteRibbon: React.FC<RouteRibbonProps> = ({
  items, summary, selectedRouteId, hoveredRouteId, onSelect, onHover, onShowUnrouted, onOpenTable, style
}) => {
  const { t } = useTranslation();
  const hm = (m: number) => formatHoursMinutes(m, t('unitHourShort'), t('unitMinShort'));

  return (
    <section
      aria-label={t('rvRoutes')}
      className="absolute bottom-4 right-4 z-[900] night-float h-[150px] grid grid-cols-[236px_minmax(0,1fr)] overflow-hidden"
      style={style}
      onClick={e => e.stopPropagation()}
    >
      {/* Plan totals */}
      <div className="px-4 py-3 border-r flex flex-col min-w-0">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t('rvRoutes')}</div>
        <div className="text-[30px] font-semibold leading-none tabular-nums mt-1">{summary.routes}</div>
        <p className="text-[12px] text-muted-foreground mt-1.5 leading-snug tabular-nums">
          {t('ribbonSummary', { km: nf1(summary.km), inRoute: summary.ordersInRoute, total: summary.ordersTotal, volume: nf0(summary.volume) })}
        </p>
        <div className="mt-auto flex items-center gap-1.5 flex-wrap">
          {summary.unrouted > 0 && (
            <button
              type="button"
              onClick={onShowUnrouted}
              className="h-7 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[12px] font-semibold bg-[var(--night-amber-soft)] text-primary hover:brightness-110 cursor-pointer"
              title={t('ribbonUnroutedHint')}
            >
              <AlertTriangle size={13} />
              {t('ribbonUnrouted', { n: summary.unrouted })}
            </button>
          )}
          {items.length > 0 && (
            <button
              type="button"
              onClick={onOpenTable}
              className="h-7 w-7 rounded-lg inline-grid place-items-center text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer"
              title={t('rvSummaryTable')}
              aria-label={t('rvSummaryTable')}
            >
              <Table2 size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Route cards */}
      {items.length === 0 ? (
        <div className="grid place-items-center px-6 text-[13px] text-muted-foreground text-center">{t('ribbonEmpty')}</div>
      ) : (
        <ol className="flex gap-2 p-3 overflow-x-auto overscroll-x-contain" onMouseLeave={() => onHover(null)}>
          {items.map((it, k) => {
            const r = it.route;
            const on = r.id === selectedRouteId;
            const hovered = r.id === hoveredRouteId;
            const load = it.loadPct;
            const over = it.status === 'over' || it.status === 'notruck' || it.status === 'blocked';
            return (
              <li key={r.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => onSelect(r.id)}
                  onMouseEnter={() => onHover(r.id)}
                  aria-pressed={on}
                  title={`${r.name}${it.truckName ? ` · ${it.truckName}` : ''}`}
                  className={cn(
                    'w-[142px] h-full rounded-[10px] border px-2.5 pt-2 pb-2 flex flex-col gap-0.5 text-left cursor-pointer transition-colors',
                    on ? 'border-primary bg-accent' : hovered ? 'border-border bg-accent/70' : 'border-transparent bg-secondary hover:bg-accent/70',
                    r.isVisible === false && 'opacity-55'
                  )}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span className="w-[22px] h-[22px] rounded-md grid place-items-center text-[11.5px] font-bold shrink-0" style={{ backgroundColor: r.color, color: inkOn(r.color) }}>
                      {routeBadge(r.name, k + 1)}
                    </span>
                    <span className="text-[12px] text-muted-foreground truncate">{it.stopsCount} {t('rvStops')}</span>
                  </span>
                  <span className="text-[15px] font-semibold tabular-nums mt-1">{nf1(it.km)} {t('unitKm')}</span>
                  <span className="text-[12px] text-muted-foreground tabular-nums truncate">{hm(it.totalMin)}</span>
                  <span className="mt-auto grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1.5 text-[12px] tabular-nums">
                    <span className="h-1.5 rounded-full bg-background/60 overflow-hidden">
                      <span className="block h-full rounded-full" style={{ width: `${Math.min(100, load ?? 0)}%`, backgroundColor: over ? 'var(--color-destructive)' : r.color }} />
                    </span>
                    <span className={cn(over ? 'text-destructive font-semibold' : 'text-muted-foreground')}>{load === null ? '—' : `${load} %`}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
};
