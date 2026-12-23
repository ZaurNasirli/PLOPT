/** Short numbers of Ritm and Proqnoz for the day page. Loaded after the page itself. */
import { ALL_WEEKDAYS, DAY_DIGIT } from '../rota/types';
import { rotaStore, whenRotaLoaded } from '../rota/store/workspace';
import { activeRuleSet, buildStoreViews, dayTotals } from '../rota/state/views';
import { workingDaysOf } from '../rota/state/planMetrics';
import { forecastStore } from '../forecast/store';
import { analyze } from '../forecast/engine';

export async function ritmWeek() {
  await whenRotaLoaded();
  const ws = rotaStore.getState().ws;
  if (!ws.dataset?.stores.length) return null;
  const rules = activeRuleSet(ws);
  const totals = dayTotals(buildStoreViews(ws, rules));
  const today = ((new Date().getDay() + 6) % 7) + 1;
  const bars = ALL_WEEKDAYS.map(d => ({ day: DAY_DIGIT[d], value: totals[d].volume, today: DAY_DIGIT[d] === today }));
  if (!bars.some(b => b.value > 0)) return null;
  const top = bars.reduce((a, b) => (b.value > a.value ? b : a));
  // the busiest day against the average working day, the same «+18%» as in the balance of Ritm
  const work = workingDaysOf(ws, rules);
  const mean = work.reduce((s, d) => s + totals[d].volume, 0) / Math.max(1, work.length);
  return { bars, top: top.day, over: mean > 0 ? (top.value / mean - 1) * 100 : 0 };
}

export function nextForecast() {
  const { data, options } = forecastStore.get();
  if (!data?.rows.length) return null;
  const a = analyze(data.rows, options);
  const m = a.mainMeasure;
  const full = a.weeks.filter(w => w.complete);
  const last = full[full.length - 1]?.totals[m] ?? 0;
  return {
    value: a.totals.forecast[m], low: a.totals.low[m], high: a.totals.high[m], unit: `fcUnit_${m}`,
    vsLast: last > 0 ? ((a.totals.forecast[m] - last) / last) * 100 : null,
    weeks: full.slice(-5).map(w => w.totals[m]),
  };
}
