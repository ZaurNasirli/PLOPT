/** Phone, tab «Routes»: one row per truck. A tap opens the truck on «Gün», the small button shows its road on the map. */
import React from 'react';
import { FileText, Map as MapIcon, Play } from 'lucide-react';
import { RouteInsight, formatHoursMinutes } from '../../services/routeInsights';
import { useDayText } from '../../day/parts';
import { LoadBar, RouteBadge, StatusPill, routeBadge } from '../routes/RouteViewParts';
import { cn } from '../../lib/utils';

export const phoneMain = 'h-11 px-4 inline-flex items-center justify-center gap-2 rounded-lg bg-primary text-primary-foreground text-[15px] font-semibold cursor-pointer active:opacity-80 disabled:opacity-45';
export const phonePlain = 'h-11 px-4 inline-flex items-center justify-center gap-2 rounded-lg border bg-card text-foreground text-[15px] font-semibold cursor-pointer active:bg-muted disabled:opacity-45';

interface PhoneRoutesProps {
  items: RouteInsight[];
  selectedRouteId: string | null;
  onOpen: (routeId: string) => void;
  onMap: (routeId: string) => void;
  onBuild: () => void;
  onSheets: () => void;
}

export const PhoneRoutes: React.FC<PhoneRoutesProps> = ({ items, selectedRouteId, onOpen, onMap, onBuild, onSheets }) => {
  const { t, num, count } = useDayText();
  const km = items.reduce((s, i) => s + i.km, 0);

  if (items.length === 0) {
    return (
      <div className="pt-10 px-3 text-center">
        <h2 className="text-[19px] font-bold">{t('planNoRoutes')}</h2>
        <p className="mt-1.5 text-[14.5px] leading-snug text-muted-foreground">{t('phRoutesEmpty')}</p>
        <button type="button" onClick={onBuild} className={cn(phoneMain, 'mt-5')}><Play size={16} fill="currentColor" /> {t('planBuild')}</button>
      </div>
    );
  }
  return (
    <>
      <h2 className="text-[21px] font-bold leading-tight tabular-nums">{count('dayRoutes', items.length)}, {num(km)} {t('unitKm')}</h2>
      <div className="flex gap-2">
        <button type="button" onClick={onSheets} className={cn(phoneMain, 'flex-1 min-w-0')} id="phone-sheets"><FileText size={17} className="shrink-0" /><span className="truncate">{t('daySheets')}</span></button>
        <button type="button" onClick={onBuild} className={phonePlain}><Play size={16} className="shrink-0" /><span className="truncate">{t('mobileRunRouting')}</span></button>
      </div>
      <ul className="rounded-xl border bg-card divide-y overflow-hidden">
        {items.map((i, k) => (
          <li key={i.route.id} className={cn('flex items-stretch', i.route.id === selectedRouteId && 'bg-accent/50')}>
            <button type="button" onClick={() => onOpen(i.route.id)} className="flex-1 min-w-0 flex gap-3 pl-3 py-3 text-left cursor-pointer active:bg-muted">
              <RouteBadge color={i.route.color} label={routeBadge(i.route.name, k + 1)} className="!min-w-[30px] !h-[30px] !text-[15px] mt-0.5" />
              <span className="flex-1 min-w-0">
                <span className="flex items-center gap-2 min-w-0">
                  <b className="truncate text-[15.5px] font-semibold">{i.route.driverName || i.route.name}</b>
                  {i.status !== 'ok' && <StatusPill status={i.status} className="shrink-0" />}
                </span>
                <span className="block text-[13.5px] text-muted-foreground tabular-nums">
                  {count('dayStores', i.stopsCount)}, {num(i.km, 1)} {t('unitKm')}, {formatHoursMinutes(i.totalMin, t('unitHourShort'), t('unitMinShort'))}
                </span>
                <LoadBar pct={i.loadPct} status={i.status} className="mt-1.5 w-full" />
              </span>
            </button>
            <button type="button" onClick={() => onMap(i.route.id)} title={t('rvShow')} aria-label={`${t('rvShow')}: ${i.route.name}`}
              className="w-13 shrink-0 grid place-items-center text-muted-foreground cursor-pointer active:bg-muted">
              <MapIcon size={20} />
            </button>
          </li>
        ))}
      </ul>
    </>
  );
};
