/** The day on a phone: one slider instead of the road strip, and every truck as a row with its own small road. */
import React, { useEffect, useRef } from 'react';
import { Pause, Play } from 'lucide-react';
import type { DayPlan } from './sim';
import { truckStateAt } from './sim';
import { dayClock, useDayMinute, useDayMode, useDayPlaying } from './dayClock';
import { clock } from '../services/stopTimes';
import { cn } from '../lib/utils';
import { Shield, useDayText, useTruckPhrase } from './parts';

export const DaySlider: React.FC<{ plan: DayPlan }> = ({ plan }) => {
  const { t } = useDayText();
  const playing = useDayPlaying();
  const mode = useDayMode();
  const ref = useRef<HTMLInputElement>(null);
  const from = Math.floor(plan.start), to = Math.ceil(plan.end);
  // moved every frame without React
  useEffect(() => dayClock.onFrame(time => {
    const el = ref.current;
    if (!el) return;
    el.value = String(time);
    el.style.setProperty('--at', `${(Math.min(1, Math.max(0, (time - from) / Math.max(1, to - from))) * 100).toFixed(2)}%`);
  }), [from, to]);
  return (
    <div className="day-slider">
      <button type="button" className="day-play" onClick={() => dayClock.toggle()} aria-label={playing ? t('dayPause') : t('dayPlay')} id="day-play">
        {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="ml-0.5" />}
      </button>
      <span className="day-slider-end">{clock(from)}</span>
      <input ref={ref} type="range" min={from} max={to} step="any" defaultValue={dayClock.get().t} aria-label={t('dayStrip')}
        onPointerDown={() => dayClock.pause()} onChange={e => { dayClock.pause(); dayClock.seek(Number(e.target.value)); }} />
      <span className="day-slider-end">{clock(to)}</span>
      <button type="button" className={cn('day-chip', mode === 'now' && 'is-on')} aria-pressed={mode === 'now'} onClick={() => dayClock.now()}>{t('dayNow')}</button>
    </div>
  );
};

export const TruckRows: React.FC<{ plan: DayPlan; onSelect: (id: string) => void }> = ({ plan, onSelect }) => {
  const minute = useDayMinute();
  const phrase = useTruckPhrase();
  const { num } = useDayText();
  const span = Math.max(1, plan.end - plan.start);
  const at = (m: number) => `${Math.min(100, Math.max(0, ((m - plan.start) / span) * 100))}%`;
  return (
    <ul className="day-trucks">
      {plan.trucks.map(x => {
        const now = Math.min(Math.max(minute, x.depart), x.back);
        return (
          <li key={x.id}>
            <button type="button" onClick={() => onSelect(x.id)}>
              <Shield no={x.no} color={x.color} />
              <span className="min-w-0">
                <b>{x.driver || x.direction}</b>
                <em>{phrase(x, truckStateAt(x, minute))}</em>
              </span>
              {x.loadPct !== null && <span className="day-trucks-load">{num(x.loadPct)}%</span>}
              <span className="day-mini" aria-hidden="true">
                <i style={{ left: at(x.depart), right: `calc(100% - ${at(x.back)})`, background: x.color, opacity: .3 }} />
                <i style={{ left: at(x.depart), right: `calc(100% - ${at(now)})`, background: x.color }} />
                {x.stops.map((s, k) => <u key={k} style={{ left: at(s.arrive), background: x.color, opacity: s.arrive <= minute ? 1 : .45 }} />)}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
};
