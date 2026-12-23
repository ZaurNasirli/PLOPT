/** Small pieces shared by the map, the strip, the board and the side panel. */
import React from 'react';
import { useTranslation } from '../i18n/I18nContext';
import type { Language } from '../i18n/types';
import { pluralForm } from '../i18n/plural';
import { inkOnColor } from '../lib/color';
import { clock } from '../services/stopTimes';
import { cn } from '../lib/utils';
import type { TruckDay, TruckState } from './sim';

const LOCALE: Record<string, string> = { ru: 'ru-RU', az: 'az-Latn-AZ', tr: 'tr-TR', en: 'en-GB' };

export type DayText = ReturnType<typeof dayText>;

/** A number never parts from its unit at the end of a line */
const UNIT = /(\d) (?=(?:₼|%|км|km|м³|m³|кг|kq|kg|ч|мин|saat|sa|dəq|dk|h|min)(?!\p{L}))/gu;

/** Numbers, dates and word forms of one language */
export function dayText(language: Language, t: (key: string, params?: Record<string, string | number>) => string) {
  const locale = LOCALE[language] ?? 'ru-RU';
  const num = (v: number, digits = 0) => {
    // az data is missing in some browsers: the Turkish grouping is the same there
    try { return new Intl.NumberFormat(locale === 'az-Latn-AZ' ? 'tr-TR' : locale, { maximumFractionDigits: digits }).format(v); } catch { return String(Math.round(v * 10 ** digits) / 10 ** digits); }
  };
  return {
    language, locale, num,
    t: (key: string, params?: Record<string, string | number>) => (params ? t(key, params).replace(UNIT, '$1\u00a0') : t(key)),
    /** «3 машины»: the number with the right form of the word */
    count: (key: string, n: number) => `${num(n)}\u00a0${pluralForm(language, n, t(key))}`,
    word: (key: string, n: number) => pluralForm(language, n, t(key)),
    /** 1 = Monday */
    weekday: (day: number) => t('dayWeekdays').split('|')[day - 1] ?? '',
    /** «вт, 22 декабря» */
    dateText: (d: Date) => t('dayDateForm', { w: t('dayWeekdays').split('|')[(d.getDay() + 6) % 7] ?? '', d: d.getDate(), m: t('dayMonths').split('|')[d.getMonth()] ?? '' }),
  };
}

export function useDayText(): DayText {
  const { t, language } = useTranslation();
  return React.useMemo(() => dayText(language, t), [language, t]);
}

/** Route number in the colour of the route, like a road number on a sign */
export const Shield: React.FC<{ no: string; color: string; size?: 's' | 'm' | 'l'; className?: string }> = ({ no, color, size = 'm', className }) => (
  <span
    className={cn('day-shield', size === 's' && 'day-shield-s', size === 'l' && 'day-shield-l', className)}
    style={{ background: color, color: inkOnColor(color) }}
  >
    {no}
  </span>
);

/** One phrase: what the truck does at this minute */
export function useTruckPhrase() {
  const { t } = useDayText();
  return (truck: TruckDay, s: TruckState): string => {
    const stop = truck.stops[s.stop];
    switch (s.phase) {
      case 'depot': return t('dayStDepot', { t: clock(truck.depart) });
      case 'drive': return t('dayStDrive', { s: stop?.name ?? '' });
      case 'unload': return t(stop?.pickup ? 'dayStPickup' : 'dayStUnload', { s: stop?.name ?? '' });
      case 'return': return t('dayStReturn', { t: clock(truck.back) });
      default: return t('dayStDone', { t: clock(truck.back) });
    }
  };
}

export const TruckNow: React.FC<{ truck: TruckDay; state: TruckState }> = ({ truck, state }) => {
  const phrase = useTruckPhrase();
  return (
    <span className="flex items-start gap-2">
      <Shield no={truck.no} color={truck.color} size="s" />
      <span className="min-w-0">
        <b className="block text-[13px] leading-snug">{phrase(truck, state)}</b>
        <span className="block text-muted-foreground">{[truck.direction, truck.driver || truck.truckName].filter(Boolean).join(', ')}</span>
      </span>
    </span>
  );
};

/** A truck from the side, its body filled as much as it still carries */
export const TruckSide: React.FC<{ board: number; color: string; className?: string; title?: string }> = ({ board, color, className, title }) => {
  const id = React.useId();
  const w = 74 * Math.max(0, Math.min(1, board));
  return (
    <svg viewBox="0 0 118 50" className={className} role="img" aria-label={title}>
      <clipPath id={id}><rect x="4" y="5" width="74" height="30" rx="2.5" /></clipPath>
      <rect x="3" y="4" width="76" height="32" rx="3.5" fill="none" stroke="currentColor" strokeWidth="2" />
      <g clipPath={`url(#${id})`}>
        <rect x="4" y="5" width={w} height="30" fill={color} />
        {[22.5, 41, 59.5].map(x => <line key={x} x1={x} x2={x} y1="5" y2="35" stroke="currentColor" strokeOpacity=".22" strokeWidth="1.2" />)}
      </g>
      <path d="M82 36V13.5a3 3 0 0 1 3-3h13.6a4 4 0 0 1 3.4 1.9l9 14.4a6 6 0 0 1 .9 3.2V33a3 3 0 0 1-3 3Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M88 15.5h9.6l6.6 10.5H88Z" fill="currentColor" fillOpacity=".18" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M3 38.5h109" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      {[21, 35, 95].map(x => <g key={x}><circle cx={x} cy="41" r="6.4" fill="var(--day-truck-wheel, #23272C)" stroke="var(--day-truck-ground, #fff)" strokeWidth="1.6" /><circle cx={x} cy="41" r="2.1" fill="var(--day-truck-ground, #fff)" /></g>)}
    </svg>
  );
};
