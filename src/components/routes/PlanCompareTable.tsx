/** «Было и стало» of a plan: one table for the window after a calculation and for the action history */
import React from 'react';
import { useDayText } from '../../day/parts';
import { cn } from '../../lib/utils';
import { formatHoursMinutes } from '../../services/routeInsights';
import { planVerdict, type PlanComparison, type PlanNumbers } from '../../services/planNumbers';

/** «Новый план дешевле на 47 ₼» */
export function usePlanVerdict() {
  const { t, num, count } = useDayText();
  return (c: PlanComparison): string => {
    const v = planVerdict(c);
    switch (v.kind) {
      case 'first': return t('pcFirst', { trucks: count('dayTrucks', c.after.trucks), km: num(c.after.km) });
      case 'orders': return t('pcOrders', { n: num(c.after.ordersIn), all: num(c.after.ordersAll) });
      case 'sameCost': return t('pcSameCost');
      case 'sameWay': return t('pcSameWay');
      case 'cheaper': return t('pcCheaper', { n: num(v.by) });
      case 'dearer': return t('pcDearer', { n: num(v.by) });
      case 'shorter': return t('pcShorter', { n: num(v.by, 1) });
      default: return t('pcLonger', { n: num(v.by, 1) });
    }
  };
}

/** `from`: a smaller difference is shown, but not called good or bad */
type Row = { key: string; label: string; of: (p: PlanNumbers) => number | null; show: (v: number) => string; more?: 'good'; from?: number };

/** `note`: why the way is measured in straight lines */
export const PlanCompareTable: React.FC<{ comparison: PlanComparison; note?: string }> = ({ comparison: { before, after, straight }, note }) => {
  const { t, num } = useDayText();
  const hm = (m: number) => formatHoursMinutes(m, t('unitHourShort'), t('unitMinShort'));
  const first = before.trucks === 0;
  const rows: Row[] = [
    { key: 'money', label: t('pcMoney'), of: p => p.money, show: v => num(v) },
    { key: 'km', label: t('bmKm'), of: p => p.km, show: v => num(v, 1), from: 1 },
    { key: 'trucks', label: t('bmTrucks'), of: p => p.trucks, show: v => num(v) },
    { key: 'time', label: t('planRowTime'), of: p => p.minutes, show: hm, from: 5 },
    { key: 'load', label: t('pcLoad'), of: p => p.load, show: v => num(v), more: 'good' },
    { key: 'orders', label: t('planRowOrders'), of: p => p.ordersIn, show: v => num(v), more: 'good' },
  ];

  return (
    <div>
      <table className="w-full text-[15px] tabular-nums">
        {!first && (
          <thead>
            <tr className="border-b text-muted-foreground">
              <td />
              {['pcBefore', 'pcAfter', 'pcChange'].map(k => <th key={k} scope="col" className="py-1.5 pl-3 text-right text-[13px] font-normal">{t(k)}</th>)}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map(r => {
            const [a, b] = [r.of(before), r.of(after)];
            if (b === null || (a === null && !first)) return null;
            const d = first || a === null ? 0 : Math.round((b - a) * 10) / 10;
            const good = (d > 0) === (r.more === 'good');
            return (
              <tr key={r.key} className="border-b border-border/60 last:border-0">
                <th scope="row" className="py-2 pr-2 text-left font-normal">{r.label}</th>
                {!first && <td className="py-2 pl-3 text-right text-muted-foreground whitespace-nowrap">{r.show(a!)}</td>}
                <td className="py-2 pl-3 text-right font-semibold whitespace-nowrap">{r.show(b)}</td>
                {!first && (
                  <td className={cn('py-2 pl-3 text-right font-semibold whitespace-nowrap', Math.abs(d) >= (r.from ?? 1) && (good ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'))}>
                    {d === 0 ? '' : `${d > 0 ? '+' : '−'}${r.show(Math.abs(d))}`}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {straight && <p className="mt-2 text-[13px] text-muted-foreground">{note ?? t('pcStraightOld')}</p>}
    </div>
  );
};
