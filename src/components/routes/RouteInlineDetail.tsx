import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Eye, EyeOff, Info, Lock, Trash2, Unlock, Wand2 } from 'lucide-react';
import { RouteInsight } from '../../services/routeInsights';
import { clock, stopTimes } from '../../services/stopTimes';
import { useDayText } from '../../day/parts';
import { cn } from '../../lib/utils';
import { inkOn } from './RouteViewParts';

interface RouteInlineDetailProps {
  insight: RouteInsight;
  /** common departure in minutes; a truck may have its own */
  departure: number;
  isLocked: boolean;
  onShowDetails: () => void;
  onOptimize: () => void;
  onToggleVisibility: () => void;
  onToggleLock: () => void;
  onDelete: () => void;
}

/** How many stops are shown before «ещё N точек» */
const FIRST_STOPS = 8;

/** The chosen route opens right inside the list: stops in visit order with the time of arrival, then the actions. */
export const RouteInlineDetail: React.FC<RouteInlineDetailProps> = ({
  insight, departure, isLocked, onShowDetails, onOptimize, onToggleVisibility, onToggleLock, onDelete
}) => {
  const { t, num, locale } = useDayText();
  const [allStops, setAllStops] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  // keep the opened route in sight inside the scrolling panel
  useEffect(() => { rootRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, []);
  const { route } = insight;
  const shown = allStops ? insight.stops : insight.stops.slice(0, FIRST_STOPS);
  const hidden = insight.stops.length - shown.length;
  const ink = inkOn(route.color);
  const times = stopTimes(insight, departure);

  const act = 'h-8 px-2 inline-flex items-center gap-1.5 rounded-lg border bg-card text-[12px] font-semibold hover:bg-accent hover:text-accent-foreground cursor-pointer transition-colors';

  return (
    <div ref={rootRef} className="pl-[46px] pr-3 pb-3 pt-0.5 bg-accent/45 scroll-mb-2" onClick={e => e.stopPropagation()}>
      <div className="text-[12px] text-muted-foreground mb-1">
        {[insight.truckName, `${t('tlDeparture').toLocaleLowerCase(locale)} ${clock(times.depart)}`, insight.isRealRoad ? null : t('rvKmStraightShort')].filter(Boolean).join(', ')}
      </div>

      <ol className="space-y-px text-[12.5px]" aria-label={t('rvStopsLong')}>
        {shown.map((s, k) => (
          <li key={`ins-${route.id}-${k}`} className="grid grid-cols-[22px_minmax(0,1fr)_auto_42px] items-center gap-2 py-1" title={`${s.name}, +${num(s.legKm, 1)} ${t('unitKm')}`}>
            <span className="w-[18px] h-[18px] rounded-full grid place-items-center text-[10px] font-bold" style={{ backgroundColor: route.color, color: ink }}>{k + 1}</span>
            <span className="truncate">{s.name}</span>
            <span className="tabular-nums text-muted-foreground">{num(s.volume, 1)} {t('unitM3')}</span>
            <span className="tabular-nums font-semibold text-right">{clock(times.arrivals[k])}</span>
          </li>
        ))}
      </ol>
      <div className="flex items-center justify-between gap-2 pt-1 text-[12px] text-muted-foreground">
        {hidden > 0 ? (
          <button type="button" onClick={() => setAllStops(true)} className="inline-flex items-center gap-1 font-semibold text-primary hover:underline cursor-pointer">
            <ChevronDown size={13} /> {t('rvMoreStops', { n: hidden })}
          </button>
        ) : allStops && insight.stops.length > FIRST_STOPS ? (
          <button type="button" onClick={() => setAllStops(false)} className="inline-flex items-center gap-1 font-semibold text-primary hover:underline cursor-pointer">
            <ChevronUp size={13} /> {t('rvFewerStops')}
          </button>
        ) : <span />}
        <span className="tabular-nums" title={`+${num(insight.returnKm, 1)} ${t('unitKm')}`}>{t('rvDepotEnd')} <b className="font-semibold text-foreground">{clock(times.back)}</b></span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
        <button type="button" className={act} onClick={onShowDetails}><Info size={14} /> {t('rvDetails')}</button>
        <button type="button" className={cn(act, 'w-8 px-0 justify-center')} onClick={onOptimize} title={t('rvOptimize')} aria-label={t('rvOptimize')}><Wand2 size={14} /></button>
        <button type="button" className={cn(act, 'w-8 px-0 justify-center')} onClick={onToggleVisibility}
          title={route.isVisible ? t('rvHide') : t('rvShow')} aria-label={route.isVisible ? t('rvHide') : t('rvShow')}>
          {route.isVisible ? <Eye size={14} /> : <EyeOff size={14} />}
        </button>
        <button type="button" className={cn(act, 'w-8 px-0 justify-center')} onClick={onToggleLock}
          title={isLocked ? t('rvUnlock') : t('rvLock')} aria-label={isLocked ? t('rvUnlock') : t('rvLock')}>
          {isLocked ? <Unlock size={14} /> : <Lock size={14} />}
        </button>
        {confirmDelete ? (
          <span className="inline-flex items-center gap-1">
            <button type="button" className="h-8 px-2.5 rounded-lg bg-destructive text-destructive-foreground text-[12px] font-bold cursor-pointer" onClick={() => { setConfirmDelete(false); onDelete(); }}>{t('rvDelete')}</button>
            <button type="button" className="h-8 px-2 rounded-lg border bg-card text-[12px] cursor-pointer" onClick={() => setConfirmDelete(false)}>{t('rvCancel')}</button>
          </span>
        ) : (
          <button type="button" className={cn(act, 'w-8 px-0 justify-center hover:text-destructive')} onClick={() => setConfirmDelete(true)} title={t('rvDelete')} aria-label={t('rvDelete')}>
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </div>
  );
};
