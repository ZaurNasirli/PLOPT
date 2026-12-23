import React from 'react';
import { AlertTriangle, Loader2, Play, Sliders } from 'lucide-react';
import { formatHoursMinutes } from '../../services/routeInsights';
import { useDayText } from '../../day/parts';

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
  /** «Магистраль»: the plan on a blue road sign, orders without a truck on a yellow plate under it */
  sign?: boolean;
}

const n1 = (v: number) => String(Math.round(v * 10) / 10);

/** The plan in one block at the top of the left panel, with the main action next to it («Каспий», «Магистраль»). */
export const PlanSummary: React.FC<PlanSummaryProps> = ({ data, isRouting, canRoute, onRun, onOpenParams, onShowUnrouted, sign }) => {
  const { t, num, count } = useDayText();
  const hm = (m: number) => formatHoursMinutes(m, t('unitHourShort'), t('unitMinShort'));
  const has = data.routes > 0;

  if (sign) return (
    <section aria-label={t('planLabel')} className="space-y-3">
      <div className="sign-plate m-[3px] px-3.5 pt-3 pb-3.5">
        {has ? (
          <>
            <h2 className="flex items-baseline justify-between gap-3 text-[23px] font-bold leading-tight tabular-nums"><span>{count('dayRoutes', data.routes)}</span><span>{num(data.km)} {t('unitKm')}</span></h2>
            <dl className="mt-2 grid gap-1 [@media(max-height:760px)]:hidden text-[13.5px] font-medium leading-snug tabular-nums [&>div]:flex [&>div]:justify-between [&>div]:gap-3 [&_dt]:text-nav-muted [&_dd]:font-semibold">
              <div><dt>{t('planRowOrders')}</dt><dd>{t('planRowOf', { a: data.ordersInRoute, b: data.ordersTotal })}</dd></div>
              <div><dt>{t('planRowVolume')}</dt><dd>{num(data.volume, 1)} {t('unitM3')}</dd></div>
              <div><dt>{t('planRowTime')}</dt><dd>{hm(data.totalMin)}</dd></div>
            </dl>
          </>
        ) : (
          <>
            <h2 className="text-[23px] font-bold leading-tight">{t('planNoRoutes')}</h2>
            <p className="mt-1 text-[13.5px] font-medium text-nav-muted">{data.ordersTotal > 0 ? t('planReady', { n: data.ordersTotal }) : t('planLoadFirst')}</p>
          </>
        )}
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={onRun} disabled={isRouting || !canRoute}
            className="h-9 px-3 min-w-0 flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-white text-[#0A4380] text-[13.5px] font-bold hover:bg-[#E6F0FA] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed">
            {isRouting ? <Loader2 size={15} className="animate-spin" /> : <Play size={14} fill="currentColor" />}
            <span className="truncate">{has ? t('planRebuild') : t('planBuild')}</span>
          </button>
          <button type="button" onClick={onOpenParams} title={t('planParams')} aria-label={t('planParams')}
            className="h-9 w-10 shrink-0 grid place-items-center rounded-md border border-white/55 text-white hover:bg-white/15 cursor-pointer">
            <Sliders size={16} />
          </button>
        </div>
      </div>
      {has && data.unrouted > 0 && (
        <div className="mx-[3px] rounded-lg bg-[var(--sign-yellow)] text-[#14191E] pl-3 pr-2 py-2 flex items-center gap-2.5">
          <AlertTriangle size={18} className="shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="text-[13.5px] font-bold leading-snug">{t('planUnrouted', { n: data.unrouted })}</div>
            {data.unroutedNames.length > 0 && <div className="text-[12.5px] leading-snug truncate" title={data.unroutedNames.join(', ')}>{data.unroutedNames.join(', ')}</div>}
          </div>
          <button type="button" onClick={onShowUnrouted} className="h-8 px-3 rounded-md bg-[#14191E] text-white text-[13px] font-bold hover:bg-black cursor-pointer shrink-0">{t('planShow')}</button>
        </div>
      )}
    </section>
  );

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
