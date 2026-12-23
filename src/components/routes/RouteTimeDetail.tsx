import React, { useState } from 'react';
import { Eye, EyeOff, Info, Lock, Trash2, Unlock, Wand2 } from 'lucide-react';
import { RouteInsight } from '../../services/routeInsights';
import { useTranslation } from '../../i18n/I18nContext';
import { cn } from '../../lib/utils';
import { RouteBadge, StatusPill, routeBadge } from './RouteViewParts';
import { clock, stopTimes } from './RouteTimeline';

interface RouteTimeDetailProps {
  insight: RouteInsight;
  position: number;
  departure: number;
  isLocked: boolean;
  onShowDetails: () => void;
  onOptimize: () => void;
  onToggleVisibility: () => void;
  onToggleLock: () => void;
  onDelete: () => void;
}

const n1 = (v: number) => String(Math.round(v * 10) / 10);

/** «Ведомость»: the chosen route as a sheet: key numbers, then each stop with its estimated time. */
export const RouteTimeDetail: React.FC<RouteTimeDetailProps> = ({
  insight, position, departure, isLocked, onShowDetails, onOptimize, onToggleVisibility, onToggleLock, onDelete
}) => {
  const { t } = useTranslation();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { route } = insight;
  const { depart, arrivals, back } = stopTimes(insight, departure);
  const act = 'h-8 w-8 inline-flex items-center justify-center rounded-lg border bg-card hover:bg-accent hover:text-accent-foreground cursor-pointer transition-colors';

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex items-center gap-2 px-4 pt-1 pb-2">
        <RouteBadge color={route.color} label={routeBadge(route.name, position)} />
        <h2 className="font-display text-[16px] font-semibold truncate" title={route.name}>{route.name}</h2>
        {insight.truckName && <span className="text-[12px] text-muted-foreground truncate">{insight.truckName}</span>}
        <span className="ml-auto text-[12px] text-muted-foreground tabular-nums whitespace-nowrap">{insight.stopsCount} {t('rvStops')}</span>
      </div>
      {insight.status !== 'ok' && <div className="px-4 pb-2"><StatusPill status={insight.status} /></div>}

      <div className="grid grid-cols-3 gap-2 px-4">
        {[
          { v: n1(insight.km), l: insight.isRealRoad ? t('unitKm') : `${t('unitKm')}, ${t('rvKmStraightShort')}` },
          { v: insight.volPct === null ? '—' : `${insight.volPct} %`, l: t('tlVolume') },
          { v: insight.wtPct === null ? '—' : `${insight.wtPct} %`, l: t('tlWeight') },
        ].map(k => (
          <div key={k.l} className="rounded-lg border bg-card px-2.5 py-2">
            <div className="font-display text-[17px] font-semibold tabular-nums leading-tight">{k.v}</div>
            <div className="text-[11.5px] text-muted-foreground truncate">{k.l}</div>
          </div>
        ))}
      </div>

      <ol className="mx-4 mt-3 rounded-lg border bg-card divide-y overflow-y-auto min-h-0 flex-1 text-[12.5px]" aria-label={t('rvStopsLong')}>
        <li className="grid grid-cols-[44px_minmax(0,1fr)_auto] gap-2 px-3 py-1.5 text-muted-foreground">
          <span className="tabular-nums">{clock(depart)}</span><span>{t('rvDepotStart')}</span><span />
        </li>
        {insight.stops.map((s, k) => (
          <li key={`td-${route.id}-${k}`} className="grid grid-cols-[44px_minmax(0,1fr)_auto] gap-2 px-3 py-1.5">
            <span className="tabular-nums text-muted-foreground">{clock(arrivals[k])}</span>
            <span className="truncate" title={s.name}>{s.name}</span>
            <span className="tabular-nums text-muted-foreground">{n1(s.volume)} {t('unitM3')}</span>
          </li>
        ))}
        <li className="grid grid-cols-[44px_minmax(0,1fr)_auto] gap-2 px-3 py-1.5 text-muted-foreground">
          <span className="tabular-nums">{clock(back)}</span><span>{t('rvDepotEnd')}</span><span className="tabular-nums">+{insight.returnKm} {t('unitKm')}</span>
        </li>
      </ol>
      <p className="px-4 pt-1.5 text-[11px] text-muted-foreground">{t('tlTimesNote')}</p>

      <div className="flex items-center gap-1.5 px-4 py-3">
        <button type="button" className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg border bg-card text-[12px] font-semibold hover:bg-accent hover:text-accent-foreground cursor-pointer" onClick={onShowDetails}>
          <Info size={14} /> {t('rvDetails')}
        </button>
        <button type="button" className={act} onClick={onOptimize} title={t('rvOptimize')} aria-label={t('rvOptimize')}><Wand2 size={14} /></button>
        <button type="button" className={act} onClick={onToggleVisibility} title={route.isVisible ? t('rvHide') : t('rvShow')} aria-label={route.isVisible ? t('rvHide') : t('rvShow')}>
          {route.isVisible ? <Eye size={14} /> : <EyeOff size={14} />}
        </button>
        <button type="button" className={act} onClick={onToggleLock} title={isLocked ? t('rvUnlock') : t('rvLock')} aria-label={isLocked ? t('rvUnlock') : t('rvLock')}>
          {isLocked ? <Unlock size={14} /> : <Lock size={14} />}
        </button>
        {confirmDelete ? (
          <span className="inline-flex items-center gap-1">
            <button type="button" className="h-8 px-2.5 rounded-lg bg-destructive text-destructive-foreground text-[12px] font-bold cursor-pointer" onClick={() => { setConfirmDelete(false); onDelete(); }}>{t('rvDelete')}</button>
            <button type="button" className="h-8 px-2 rounded-lg border bg-card text-[12px] cursor-pointer" onClick={() => setConfirmDelete(false)}>{t('rvCancel')}</button>
          </span>
        ) : (
          <button type="button" className={cn(act, 'hover:text-destructive')} onClick={() => setConfirmDelete(true)} title={t('rvDelete')} aria-label={t('rvDelete')}><Trash2 size={14} /></button>
        )}
      </div>
    </div>
  );
};
