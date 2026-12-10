import { ALL_WEEKDAYS, DAY_DIGIT, StoreView, Weekday } from '../types';
import type { RotaWorkspace } from '../store/workspace';
import type { RuleSet } from '../rules/types';
import { nameKey, sameDays } from '../core/names';
import { partyWindowsFromStores } from '../data/storeImport';
import { makeSplitter } from './split';

export function activeRuleSet(ws: RotaWorkspace): RuleSet | null {
  return ws.ruleSets.find(r => r.id === ws.activeRuleSetId) ?? null;
}

/** Party name key -> window: from the rule set first, otherwise as written in the store file */
export function partyWindowLookup(ws: RotaWorkspace, rules: RuleSet | null): Map<string, string> {
  const map = ws.dataset ? partyWindowsFromStores(ws.dataset.stores) : new Map<string, string>();
  for (const p of rules?.parties ?? []) if (p.name && p.window) map.set(nameKey(p.name), p.window);
  return map;
}

export function buildStoreViews(ws: RotaWorkspace, rules: RuleSet | null): StoreView[] {
  if (!ws.dataset) return [];
  const windows = partyWindowLookup(ws, rules);
  const split = makeSplitter(ws);
  return ws.dataset.stores.map(s => {
    const currentDays = ws.current.days[s.storeCode] ?? s.originalDays;
    const originalDays = ws.original.days[s.storeCode] ?? s.originalDays;
    const currentParty = ws.current.party[s.storeCode] ?? s.party;
    const originalParty = ws.original.party[s.storeCode] ?? s.party;
    const n = currentDays.length;
    return {
      ...s,
      originalDays,
      party: originalParty,
      currentDays,
      currentParty,
      currentPartyWindow: windows.get(nameKey(currentParty)) ?? '',
      // average per shipment day; the amount of a given day comes from onDay()
      dailyVolume: n > 0 ? s.weeklyVolume / n : 0,
      dailyWeight: n > 0 ? s.weeklyWeight / n : 0,
      dailyQty: n > 0 ? s.weeklyQty / n : 0,
      shareCur: split ? split(s.storeCode, currentDays) : null,
      shareOrig: split ? split(s.storeCode, originalDays) : null,
      daysChanged: !sameDays(currentDays, originalDays),
      partyChanged: nameKey(currentParty) !== nameKey(originalParty),
    };
  });
}

export interface DayTotal {
  volume: number;
  weight: number;
  qty: number;
  stores: number;
}

export function emptyDayTotals(): Record<Weekday, DayTotal> {
  return Object.fromEntries(ALL_WEEKDAYS.map(d => [d, { volume: 0, weight: 0, qty: 0, stores: 0 }])) as Record<Weekday, DayTotal>;
}

export type Amount = 'volume' | 'weight' | 'qty';
const weeklyOf = (v: StoreView, m: Amount) => (m === 'volume' ? v.weeklyVolume : m === 'weight' ? v.weeklyWeight : v.weeklyQty);

/** A store's amount on one day of its plan (0 if it has no shipment that day) */
export function onDay(v: StoreView, d: Weekday, m: Amount = 'volume', which: 'current' | 'original' = 'current'): number {
  const days = which === 'current' ? v.currentDays : v.originalDays;
  if (!days.includes(d)) return 0;
  const share = which === 'current' ? v.shareCur : v.shareOrig;
  return share ? weeklyOf(v, m) * share[DAY_DIGIT[d] - 1] : weeklyOf(v, m) / days.length;
}

/** Per-day totals of a plan; `which` = current or original days */
export function dayTotals(views: StoreView[], which: 'current' | 'original' = 'current'): Record<Weekday, DayTotal> {
  const out = emptyDayTotals();
  for (const v of views) {
    const days = which === 'current' ? v.currentDays : v.originalDays;
    for (const d of days) {
      out[d].volume += onDay(v, d, 'volume', which);
      out[d].weight += onDay(v, d, 'weight', which);
      out[d].qty += onDay(v, d, 'qty', which);
      out[d].stores += 1;
    }
  }
  return out;
}

/**
 * Spread of a measure over the working days: (max − min) / (weekly total / number of working days).
 * The mean includes what is still on non-working days (e.g. Sunday before re-planning),
 * which is how the reference report counts it.
 */
export function spreadPct(totals: Record<Weekday, DayTotal>, key: keyof DayTotal, workingDays: Weekday[]): number {
  if (!workingDays.length) return 0;
  const vals = workingDays.map(d => totals[d][key]);
  const all = ALL_WEEKDAYS.reduce((s, d) => s + totals[d][key], 0);
  const mean = all / workingDays.length;
  if (mean <= 0) return 0;
  return ((Math.max(...vals) - Math.min(...vals)) / mean) * 100;
}

export interface RotaFilters {
  regions: string[];
  parties: string[];
  segments: string[];
  formats: string[];
  day: Weekday | 'all';
  onlyChanged: boolean;
  onlyViolations: boolean;
  onlyLocked: boolean;
  onlyUneven: boolean;
  search: string;
}

export const EMPTY_FILTERS: RotaFilters = {
  regions: [], parties: [], segments: [], formats: [], day: 'all', onlyChanged: false, onlyViolations: false, onlyLocked: false, onlyUneven: false, search: '',
};

export function filtersActive(f: RotaFilters): boolean {
  return f.regions.length > 0 || f.parties.length > 0 || f.segments.length > 0 || f.formats.length > 0 || f.day !== 'all'
    || f.onlyChanged || f.onlyViolations || f.onlyLocked || f.onlyUneven || f.search.trim() !== '';
}

export interface FilterFlags {
  /** store code -> has any issue / has the "uneven" warning */
  issues: Map<string, Array<{ code: string }>>;
  locked: Map<string, unknown>;
}

export function applyFilters(views: StoreView[], f: RotaFilters, flags?: FilterFlags): StoreView[] {
  const q = f.search.trim().toLowerCase();
  return views.filter(v =>
    (!f.onlyViolations || (flags?.issues.get(v.storeCode)?.some(i => i.code !== 'uneven') ?? false)) &&
    (!f.onlyUneven || (flags?.issues.get(v.storeCode)?.some(i => i.code === 'uneven') ?? false)) &&
    (!f.onlyLocked || (flags?.locked.has(v.storeCode) ?? false)) &&
    (!f.regions.length || f.regions.includes(v.region)) &&
    (!f.parties.length || f.parties.includes(v.currentParty)) &&
    (!f.segments.length || f.segments.includes(v.segment)) &&
    (!f.formats.length || f.formats.includes(v.storeFormat)) &&
    (f.day === 'all' || v.currentDays.includes(f.day)) &&
    (!f.onlyChanged || v.daysChanged || v.partyChanged) &&
    (!q || v.storeCode.toLowerCase().includes(q) || v.storeName.toLowerCase().includes(q))
  );
}

/**
 * The ‹ › buttons of a filter: one step to the neighbouring value, in the order of `options`.
 * Nothing picked (= all) steps to the first / last value; past either end it comes back to all.
 * With several values picked, it steps from the last one (forward) or the first one (back).
 */
export function stepChoice(options: string[], selected: string[], dir: 1 | -1): string[] {
  if (!options.length) return selected;
  const idx = selected.map(s => options.indexOf(s)).filter(i => i >= 0);
  if (!idx.length) return [dir === 1 ? options[0] : options[options.length - 1]];
  const next = dir === 1 ? Math.max(...idx) + 1 : Math.min(...idx) - 1;
  return next < 0 || next >= options.length ? [] : [options[next]];
}

export function distinct(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
