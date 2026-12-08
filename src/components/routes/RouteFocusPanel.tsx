import React, { useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Eye, EyeOff, Info, Lock, Trash2, Unlock, Wand2, Warehouse, X } from 'lucide-react';
import { RouteInsight, formatHoursMinutes } from '../../services/routeInsights';
import { useTranslation } from '../../i18n/I18nContext';
import { cn } from '../../lib/utils';
import { StatusPill } from './RouteViewParts';
import { inkOn, routeBadge } from './RouteRibbon';

interface RouteFocusPanelProps {
  insight: RouteInsight;
  position: number; // 1-based, 0 when the route is hidden by the list filter
  total: number;
  isLocked: boolean;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  onShowDetails: () => void;
  onOptimize: () => void;
  onToggleVisibility: () => void;
  onToggleLock: () => void;
  onDelete: () => void;
  /** css position of the card (it sits on the right, above the route ribbon) */
  style?: React.CSSProperties;
}

const nf1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString('ru-RU', { maximumFractionDigits: 1 });

/** «Ночная смена»: the route in focus as a card on the right: key numbers, load and the stops in visit order. */
export const RouteFocusPanel: React.FC<RouteFocusPanelProps> = ({
  insight, position, total, isLocked, onPrev, onNext, onClose, onShowDetails, onOptimize, onToggleVisibility, onToggleLock, onDelete, style
}) => {
  const { t } = useTranslation();
  const [collapsed, setCollapsed] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { route } = insight;
  const hm = (m: number) => formatHoursMinutes(m, t('unitHourShort'), t('unitMinShort'));
  const ink = inkOn(route.color);

  const iconBtn = 'h-8 w-8 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer transition-colors';

  const loads: { label: string; pct: number | null }[] = [
    { label: t('rvColVolume'), pct: insight.volPct },
    { label: t('rvColWeight'), pct: insight.wtPct },
  ];

  return (
    <section
      aria-label={route.name}
      className={cn('absolute right-4 z-[1000] w-[372px] max-w-[calc(100%-32px)] flex flex-col night-float overflow-hidden', collapsed && 'bottom-auto')}
      style={style}
      onClick={e => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-start gap-3 px-4 pt-4 pb-3">
        <span className="w-10 h-10 rounded-[11px] grid place-items-center text-[18px] font-bold shrink-0" style={{ backgroundColor: route.color, color: ink }}>
          {routeBadge(route.name, position || 1)}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[17px] font-semibold truncate leading-tight" title={route.name}>{route.name}</h2>
          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
            {insight.truckName && <span className="text-[12.5px] text-muted-foreground truncate">{insight.truckName}</span>}
            <StatusPill status={insight.status} className="text-[10.5px] px-1.5" />
            {isLocked && <Lock size={13} className="text-primary" aria-label={t('rvLocked')} />}
            {route.barrierStatus === 'detour' && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[var(--night-amber-soft)] text-primary text-[10.5px] font-bold whitespace-nowrap">
                🚧 {t('barrierRouteDetourBadge')}
              </span>
            )}
          </div>
        </div>
        <button type="button" className={iconBtn} onClick={() => setCollapsed(c => !c)} title={collapsed ? t('rvExpand') : t('rvCollapse')} aria-label={collapsed ? t('rvExpand') : t('rvCollapse')}>
          {collapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
        </button>
        <button type="button" className={iconBtn} onClick={onClose} title={t('rvClose')} aria-label={t('rvClose')}><X size={16} /></button>
      </div>

      {!collapsed && (
        <>
          {/* Key numbers */}
          <div className="grid grid-cols-3 gap-px bg-border border-y shrink-0">
            {[
              { v: nf1(insight.km), l: insight.isRealRoad ? t('unitKm') : `${t('unitKm')} · ${t('rvKmStraightShort')}` },
              { v: hm(insight.totalMin), l: t('rvTimeShort') },
              { v: String(insight.stopsCount), l: t('rvStopsLong') },
            ].map(k => (
              <div key={k.l} className="bg-card px-4 py-2.5 min-w-0">
                <div className="text-[18px] font-semibold tabular-nums leading-tight truncate">{k.v}</div>
                <div className="text-[12px] text-muted-foreground truncate" title={k.l}>{k.l}</div>
              </div>
            ))}
          </div>

          {/* Load */}
          <div className="px-4 py-3 grid gap-2 shrink-0">
            {loads.map(l => {
              // red only when the route is really over the limit (a few % above 100 is the allowed overload)
              const over = l.pct !== null && l.pct > 100 && insight.status === 'over';
              return (
                <div key={l.label} className="grid grid-cols-[64px_minmax(0,1fr)_48px] items-center gap-2.5 text-[12.5px]">
                  <span className="text-muted-foreground">{l.label}</span>
                  <span className="h-1.5 rounded-full bg-secondary overflow-hidden">
                    <span className="block h-full rounded-full" style={{ width: `${Math.min(100, l.pct ?? 0)}%`, backgroundColor: over ? 'var(--color-destructive)' : 'var(--color-primary)' }} />
                  </span>
                  <b className={cn('text-right tabular-nums font-semibold', over && 'text-destructive')}>{l.pct === null ? '—' : `${l.pct} %`}</b>
                </div>
              );
            })}
          </div>

          {/* Stops in visit order */}
          <div className="text-[12.5px] font-semibold text-muted-foreground px-4 pt-1 pb-1.5">{t('rvStopsInOrder', { n: insight.stopsCount })}</div>
          <ol className="flex-1 min-h-0 overflow-y-auto px-4 pb-2">
            <StopRow first icon name={t('rvDepotStart')} right="" />
            {insight.stops.map((s, k) => (
              <StopRow
                key={`stop-${route.id}-${k}`}
                n={String(k + 1)}
                color={route.color}
                ink={ink}
                name={s.name}
                sub={`${s.orders} ${t('rvOrdersShort')} · ${nf1(s.weight)} ${t('unitKg')}`}
                right={`${nf1(s.volume)} ${t('unitM3')}`}
                rightSub={`+${s.legKm} ${t('unitKm')}`}
              />
            ))}
            <StopRow icon name={t('rvDepotEnd')} right={`+${insight.returnKm} ${t('unitKm')}`} />
          </ol>

          {/* Actions */}
          <div className="flex items-center gap-1 px-3 py-2.5 border-t shrink-0">
            <button type="button" className={iconBtn} onClick={onPrev} title={t('rvPrev')} aria-label={t('rvPrev')}><ChevronLeft size={16} /></button>
            <span className="text-[12px] text-muted-foreground tabular-nums min-w-[46px] text-center" title={t('rvKeyboardHint')}>
              {position > 0 ? t('rvOf', { shown: position, total }) : `— / ${total}`}
            </span>
            <button type="button" className={iconBtn} onClick={onNext} title={t('rvNext')} aria-label={t('rvNext')}><ChevronRight size={16} /></button>
            <span className="flex-1" />
            <button type="button" className={iconBtn} onClick={onShowDetails} title={t('rvDetails')} aria-label={t('rvDetails')}><Info size={15} /></button>
            <button type="button" className={iconBtn} onClick={onOptimize} title={t('rvOptimize')} aria-label={t('rvOptimize')}><Wand2 size={15} /></button>
            <button type="button" className={iconBtn} onClick={onToggleVisibility} title={route.isVisible ? t('rvHide') : t('rvShow')} aria-label={route.isVisible ? t('rvHide') : t('rvShow')}>
              {route.isVisible ? <Eye size={15} /> : <EyeOff size={15} />}
            </button>
            <button type="button" className={cn(iconBtn, isLocked && 'text-primary')} onClick={onToggleLock} title={isLocked ? t('rvUnlock') : t('rvLock')} aria-label={isLocked ? t('rvUnlock') : t('rvLock')}>
              {isLocked ? <Unlock size={15} /> : <Lock size={15} />}
            </button>
            {confirmDelete ? (
              <span className="inline-flex items-center gap-1">
                <button type="button" className="h-8 px-2.5 rounded-lg bg-destructive text-destructive-foreground text-[12px] font-bold cursor-pointer" onClick={() => { setConfirmDelete(false); onDelete(); }}>
                  {t('rvDelete')}
                </button>
                <button type="button" className="h-8 px-2 rounded-lg border text-[12px] cursor-pointer" onClick={() => setConfirmDelete(false)}>{t('rvCancel')}</button>
              </span>
            ) : (
              <button type="button" className={cn(iconBtn, 'hover:text-destructive')} onClick={() => setConfirmDelete(true)} title={t('rvDelete')} aria-label={t('rvDelete')}><Trash2 size={15} /></button>
            )}
          </div>
        </>
      )}
    </section>
  );
};

/** One line of the stop timeline: a numbered dot on a vertical line, the store and its load */
const StopRow: React.FC<{ n?: string; name: string; sub?: string; right: string; rightSub?: string; color?: string; ink?: string; icon?: boolean; first?: boolean }> = ({ n, name, sub, right, rightSub, color, ink, icon, first }) => (
  <li className="relative grid grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-2.5 py-1.5">
    {!first && <span className="absolute left-[10px] -top-1/2 h-full w-0.5 bg-border" aria-hidden="true" />}
    <span
      className={cn('relative z-[1] w-[22px] h-[22px] rounded-full grid place-items-center text-[11px] font-bold', icon && 'bg-secondary text-muted-foreground border')}
      style={!icon ? { backgroundColor: color, color: ink } : undefined}
    >
      {icon ? <Warehouse size={12} /> : n}
    </span>
    <div className="min-w-0">
      <div className={cn('text-[13px] truncate', icon ? 'text-muted-foreground' : 'font-medium')} title={name}>{name}</div>
      {sub && <div className="text-[11.5px] text-muted-foreground tabular-nums truncate">{sub}</div>}
    </div>
    <div className="text-right text-[12.5px] tabular-nums leading-tight">
      {right}
      {rightSub && <div className="text-[11.5px] text-muted-foreground">{rightSub}</div>}
    </div>
  </li>
);
