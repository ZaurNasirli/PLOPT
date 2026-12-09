import React from 'react';
import { AlertTriangle, Loader2, Play, Sliders } from 'lucide-react';
import { formatHoursMinutes } from '../../services/routeInsights';
import { useTranslation } from '../../i18n/I18nContext';

export interface PlanSummaryData {
  routes: number;
  km: number;
  ordersInRoute: number;
  ordersTotal: number;
  volume: number;
  /** total time of all routes, minutes */
  totalMin: number;
  unrouted: number;
  /** names of the stores whose orders are left without a route (first few) */
  unroutedNames: string[];
}

interface PlanSummaryProps {
  data: PlanSummaryData;
  isRouting: boolean;
  canRoute: boolean;
  onRun: () => void;
  onOpenParams: () => void;
  onShowUnrouted: () => void;
}

const n1 = (v: number) => String(Math.round(v * 10) / 10);

/** «Каспий»: the day's plan in one block at the top of the left panel, with the main action next to it. */
export const PlanSummary: React.FC<PlanSummaryProps> = ({ data, isRouting, canRoute, onRun, onOpenParams, onShowUnrouted }) => {
  const { t } = useTranslation();
  const hm = (m: number) => formatHoursMinutes(m, t('unitHourShort'), t('unitMinShort'));
  const has = data.routes > 0;

  return (
    <section aria-label={t('planLabel')} className="space-y-2.5">
      <div>
        {has ? (
          <>
            <h2 className="text-[21px] font-bold leading-tight tabular-nums">{t('planHead', { routes: data.routes, km: Math.round(data.km) })}</h2>
            <p className="text-[12.5px] text-muted-foreground mt-1 tabular-nums">
              {t('planOrders', { done: data.ordersInRoute, total: data.ordersTotal })} · {n1(data.volume)} {t('unitM3')} · {t('planOnRoad', { time: hm(data.totalMin) })}
            </p>
          </>
        ) : (
          <>
            <h2 className="text-[19px] font-bold leading-tight">{t('planNoRoutes')}</h2>
            <p className="text-[12.5px] text-muted-foreground mt-1">{data.ordersTotal > 0 ? t('planReady', { n: data.ordersTotal }) : t('planLoadFirst')}</p>
          </>
        )}
      </div>

      <div className="flex gap-2">
        <button type="button" onClick={onRun} disabled={isRouting || !canRoute}
          className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-lg bg-primary text-primary-foreground text-[13px] font-semibold hover:bg-primary/90 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
          {isRouting ? <Loader2 size={15} className="animate-spin" /> : <Play size={14} />}
          {has ? t('planRebuild') : t('planBuild')}
        </button>
        <button type="button" onClick={onOpenParams}
          className="h-9 px-3 inline-flex items-center gap-1.5 rounded-lg border bg-card text-[13px] font-semibold hover:bg-accent hover:text-accent-foreground cursor-pointer">
          <Sliders size={14} /> {t('planParams')}
        </button>
      </div>

      {has && data.unrouted > 0 && (
        <div className="rounded-lg border border-warning/35 bg-warning/10 px-3 py-2.5 flex items-start gap-2.5">
          <AlertTriangle size={16} className="text-warning shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-semibold">{t('planUnrouted', { n: data.unrouted })}</div>
            {data.unroutedNames.length > 0 && (
              <div className="text-[12px] text-muted-foreground truncate" title={data.unroutedNames.join(', ')}>{data.unroutedNames.join(', ')}</div>
            )}
          </div>
          <button type="button" onClick={onShowUnrouted}
            className="h-7 px-2.5 rounded-md border bg-card text-[12px] font-semibold hover:bg-accent cursor-pointer shrink-0">{t('planShow')}</button>
        </div>
      )}
    </section>
  );
};
