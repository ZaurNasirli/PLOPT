/** The side of the day page: what to fix, what can be better, the week of Ritm and the forecast of Proqnoz. */
import React, { useEffect, useState } from 'react';
import { Check, ChevronRight, TriangleAlert, Upload, FileSpreadsheet, Sliders, Undo2 } from 'lucide-react';
import type { DayPlan } from './sim';
import type { Issue } from './attention';
import type { Advice } from './advice';
import { clock } from '../services/stopTimes';
import type { Prices } from '../services/money';
import { cn } from '../lib/utils';
import { Shield, useDayText } from './parts';
import { routingStageText } from '../components/map/RoutingProgress';

type TruckRef = { no: string; color: string };

const Names: React.FC<{ list: string[]; max?: number }> = ({ list, max = 3 }) => {
  const { t } = useDayText();
  const rest = list.length - max;
  return <>{list.slice(0, max).join(', ')}{rest > 0 ? ` ${t('dayAndMore', { n: rest })}` : ''}</>;
};

// ---------------------------------------------------------------------------------------------- what to fix

export const IssueList: React.FC<{ issues: Issue[]; plan: DayPlan; onOpenTruck: (id: string) => void; onShowUnrouted?: () => void; onOpenStores?: () => void }> =
  ({ issues, plan, onOpenTruck, onShowUnrouted, onOpenStores }) => {
    const { t, num, count } = useDayText();
    const [all, setAll] = useState(false);
    const colorOf = new Map(plan.trucks.map(x => [x.id, x.color]));
    const text = (i: Issue): [React.ReactNode, React.ReactNode] => {
      switch (i.kind) {
        case 'unrouted': return [t('dayIs_unrouted', { n: count('dayOrders', i.n) }), <><span className="tabular-nums">{num(i.value ?? 0, 1)} {t('unitM3')}</span>: <Names list={i.names} /></>];
        case 'coords': return [t('dayIs_coords', { n: count('dayStores', i.n) }), <Names key="n" list={i.names} />];
        case 'closed': return i.window
          ? [t('dayIs_closed', { n: i.names[0] }), t('dayIs_closedWhy', { t: clock(i.arrive ?? 0), a: clock(i.window.from), b: clock(i.window.to) })]
          : [t('dayIs_closed', { n: count('dayStores', i.n) }), <Names key="n" list={i.names} />];
        case 'over': return [t('dayIs_over', { p: i.value ?? 0 }), null];
        case 'low': return [t('dayIs_low', { p: i.value ?? 0 }), null];
        default: return [t(`dayIs_${i.kind}`), null];
      }
    };
    if (!issues.length) return <p className="day-good"><Check size={17} strokeWidth={3} />{t('dayFixNone')}</p>;
    const shown = all ? issues : issues.slice(0, 4);
    return (
      <>
        <ul className="day-issues">
          {shown.map(i => {
            const [head, sub] = text(i);
            const run = i.truck ? () => onOpenTruck(i.truck!) : i.kind === 'unrouted' ? onShowUnrouted : onOpenStores;
            return (
              <li key={i.id}>
                <button type="button" onClick={run} disabled={!run} className={cn(i.tone === 'bad' && 'is-bad')}>
                  {i.truck && i.no ? <Shield no={i.no} color={colorOf.get(i.truck) ?? '#666'} size="s" /> : <TriangleAlert size={17} className="day-issue-icon" />}
                  <span className="min-w-0"><b>{head}</b>{sub && <em>{sub}</em>}</span>
                  {run && <ChevronRight size={16} className="day-go" />}
                </button>
              </li>
            );
          })}
        </ul>
        {issues.length > 4 && <button type="button" className="day-link" onClick={() => setAll(v => !v)}>{all ? t('dayLess') : t('dayMore', { n: issues.length - 4 })}</button>}
      </>
    );
  };

// -------------------------------------------------------------------------------------------- better plan

export const AdviceList: React.FC<{
  advice: Advice[]; plan: DayPlan; onApply: (a: Advice) => void; onHover: (id: string | null) => void;
  prices: Prices | null; ready: boolean;
}> = ({ advice, plan, onApply, onHover, prices, ready }) => {
  const { t, num, count } = useDayText();
  const [all, setAll] = useState(false);
  const ref = new Map<string, TruckRef>(plan.trucks.map(x => [x.id, { no: x.no, color: x.color }]));
  const tag = (id: string) => { const r = ref.get(id); return r ? <Shield key={id} no={r.no} color={r.color} size="s" /> : null; };
  if (!ready) return <div className="day-advice-wait" aria-hidden="true"><i /><i /></div>;
  if (!advice.length) return <p className="day-good"><Check size={17} strokeWidth={3} />{t('dayBetterNone')}</p>;
  const shown = all ? advice : advice.slice(0, 3);

  const body = (a: Advice): [string, React.ReactNode, React.ReactNode] => {
    const [first, ...others] = a.routes;
    switch (a.kind) {
      case 'add': return [t('dayAd_add', { n: count('dayOrders', a.orders) }), a.routes.slice(0, 6).map(tag), <Names key="n" list={a.stores} />];
      case 'close': return [t('dayAd_close', { n: count('dayStores', a.stores.length) }), <>{tag(first)}<span className="day-arrow" aria-hidden="true" />{others.slice(0, 5).map(tag)}</>, null];
      case 'move': return [t('dayAd_move', { s: a.stores[0] }), <>{tag(first)}<span className="day-arrow" aria-hidden="true" />{others.map(tag)}</>, null];
      case 'order': return [t('dayAd_order'), tag(first), null];
      default: return [t('dayAd_depart', { a: clock(a.from ?? 0), b: clock(a.to ?? 0) }), tag(first), <>{t('dayAd_departWhy')} <Names list={a.stores} max={2} /></>];
    }
  };
  return (
    <>
      <ul className="day-advice">
        {shown.map(a => {
          const [head, tags, sub] = body(a);
          const money = prices ? Math.round(a.trucks * (prices.truck + prices.toll) + a.km * prices.km) : 0;
          return (
            <li key={a.id} onMouseEnter={() => onHover(a.routes[a.kind === 'close' ? 0 : a.routes.length - 1])} onMouseLeave={() => onHover(null)}>
              <span className="day-advice-tags">{tags}</span>
              <b>{head}</b>
              {sub && <em>{sub}</em>}
              <span className="day-advice-foot">
                <span className="day-price">
                  {a.trucks > 0 && <i className="is-good">{t('dayTrucksLess', { n: count('dayTrucks', a.trucks) })}</i>}
                  {Math.abs(a.km) >= 0.5 && <i className={a.km > 0 ? 'is-good' : undefined}>{a.km > 0 ? '−' : '+'}{num(Math.abs(a.km))} {t('unitKm')}</i>}
                  {money >= 1 && <i className="is-good">−{num(money)} ₼</i>}
                </span>
                <button type="button" className="day-btn day-btn-small" onClick={() => onApply(a)}>{t('dayApply')}</button>
              </span>
            </li>
          );
        })}
      </ul>
      {advice.length > 3 && <button type="button" className="day-link" onClick={() => setAll(v => !v)}>{all ? t('dayLess') : t('dayMore', { n: advice.length - 3 })}</button>}
    </>
  );
};

export const AppliedNote: React.FC<{ text: string; onUndo: () => void }> = ({ text, onUndo }) => {
  const { t } = useDayText();
  return (
    <p className="day-applied" role="status"><Check size={16} strokeWidth={3} /><span>{text}</span>
      <button type="button" onClick={onUndo}><Undo2 size={14} />{t('dayUndo')}</button></p>
  );
};

// ------------------------------------------------------------------------------------- the other modules

interface WeekBars { bars: { day: number; value: number; today: boolean }[]; top: number; over: number }
interface NextWeek { value: number; low: number; high: number; unit: string; vsLast: number | null; weeks: number[] }

/** Numbers of Ritm and Proqnoz, counted after the page is on the screen (both can be big) */
export const ModulesPeek: React.FC<{ onOpenRitm: () => void; onOpenForecast: () => void }> = ({ onOpenRitm, onOpenForecast }) => {
  const { t, num, weekday } = useDayText();
  const [week, setWeek] = useState<WeekBars | null | undefined>(undefined);
  const [next, setNext] = useState<NextWeek | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    const idle = (run: () => void) => { const w = window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void }; if (w.requestIdleCallback) w.requestIdleCallback(run, { timeout: 1500 }); else setTimeout(run, 250); };
    idle(() => { import('./peek').then(async m => {
      const [a, b] = [await m.ritmWeek(), m.nextForecast()];
      if (alive) { setWeek(a); setNext(b); }
    }).catch(() => { if (alive) { setWeek(null); setNext(null); } }); });
    return () => { alive = false; };
  }, []);
  const max = week ? Math.max(...week.bars.map(b => b.value), 1) : 1;
  const wmax = next ? Math.max(...next.weeks, next.high, 1) : 1;
  return (
    <>
      <section className="day-block">
        <button type="button" className="day-block-open" onClick={onOpenRitm}><h2>{t('dayRitmTitle')}</h2><ChevronRight size={16} /></button>
        {week ? (
          <>
            <div className="day-week" role="img" aria-label={week.bars.map(b => `${weekday(b.day)}: ${num(b.value)} ${t('unitM3')}`).join(', ')}>
              {week.bars.map(b => (
                <span key={b.day} className={cn(b.today && 'is-today', b.day === week.top && 'is-top')} title={`${weekday(b.day)}: ${num(b.value)} ${t('unitM3')}`}>
                  <em>{b.value > 0 ? num(b.value) : ''}</em><i style={{ height: `${Math.max(b.value > 0 ? 4 : 0, (b.value / max) * 52)}px` }} /><small>{weekday(b.day)}</small>
                </span>
              ))}
            </div>
            <p className="day-note">{week.over < 5 ? t('dayRitmEven') : t('dayRitmTop', { d: weekday(week.top), p: num(week.over) })}</p>
          </>
        ) : week === null ? <p className="day-note">{t('dayRitmNone')}</p> : <div className="day-wait" />}
      </section>
      <section className="day-block">
        <button type="button" className="day-block-open" onClick={onOpenForecast}><h2>{t('dayForecastTitle')}</h2><ChevronRight size={16} /></button>
        {next ? (
          <div className="day-forecast">
            <div>
              <b>{num(next.value)} <small>{t(next.unit)}</small></b>
              <p className="day-note">{t('dayForecastRange', { a: num(next.low), b: num(next.high) })}</p>
              {next.vsLast !== null && Math.abs(next.vsLast) >= 1 && <p className="day-note">{t(next.vsLast > 0 ? 'dayForecastMore' : 'dayForecastLess', { p: num(Math.abs(next.vsLast)) })}</p>}
            </div>
            <span className="day-weeks" aria-hidden="true">
              {next.weeks.map((w, i) => <i key={i} style={{ height: `${Math.max(3, (w / wmax) * 46)}px` }} />)}
              <i className="is-next" style={{ height: `${Math.max(3, (next.value / wmax) * 46)}px` }} />
            </span>
          </div>
        ) : next === null ? <p className="day-note">{t('dayForecastNone')}</p> : <div className="day-wait" />}
      </section>
    </>
  );
};

// ------------------------------------------------------------------------------------------- empty states

export const DemoCard: React.FC<{ onImport: (e: React.ChangeEvent<HTMLInputElement>) => void; onTemplate: () => void }> = ({ onImport, onTemplate }) => {
  const { t } = useDayText();
  return (
    <div className="day-start">
      <h2>{t('dayDemoTitle')}</h2>
      <p>{t('dayDemoText')}</p>
      <div className="day-panel-actions">
        <label className="day-btn day-btn-main"><input type="file" className="sr-only" accept=".xlsx, .xls" onChange={onImport} /><Upload size={16} />{t('dayImport')}</label>
        <button type="button" className="day-btn" onClick={onTemplate}><FileSpreadsheet size={16} />{t('dayTemplate')}</button>
      </div>
    </div>
  );
};

export const BuildCard: React.FC<{ orders: number; stores: number; volume: number; busy: boolean; percent: number; onBuild: () => void; onSettings: () => void; onCancel: () => void }> =
  ({ orders, stores, volume, busy, percent, onBuild, onSettings, onCancel }) => {
    const { t, num, count } = useDayText();
    return (
      <div className="day-start">
        <h2>{t('dayNoPlanTitle')}</h2>
        <p>{t('dayNoPlanText', { o: count('dayOrders', orders), s: count('dayStores', stores), v: num(volume, 1) })}</p>
        {busy ? (
          <div className="day-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}>
            <span><i style={{ width: `${Math.max(3, percent)}%` }} /></span>
            <em>{t(routingStageText(percent))} <button type="button" className="day-link" onClick={onCancel}>{t('btnCancel')}</button></em>
          </div>
        ) : (
          <div className="day-panel-actions">
            <button type="button" className="day-btn day-btn-main" onClick={onBuild} id="day-build">{t('dayBuild')}</button>
            <button type="button" className="day-btn" onClick={onSettings}><Sliders size={16} />{t('btnRouter')}</button>
          </div>
        )}
      </div>
    );
  };
