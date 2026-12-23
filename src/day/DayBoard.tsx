/** The sign over the map: the time of the day and what the trucks do at this minute, like a distance board by the road. */
import React from 'react';
import { ArrowUp, ChevronLeft, ChevronRight, CornerDownLeft, Package, SquareParking } from 'lucide-react';
import type { DayPlan } from './sim';
import { fleetAt } from './sim';
import { useDayMinute, useDayMode } from './dayClock';
import { clock } from '../services/stopTimes';
import { useDayText } from './parts';
import { cn } from '../lib/utils';

interface DayBoardProps {
  plan: DayPlan;
  /** «вт, 22 декабря»; empty when the orders have no date */
  dateText: string;
  onPrevDate?: () => void;
  onNextDate?: () => void;
  big?: boolean;
  compact?: boolean;
  note?: string;
}

export const DayBoard: React.FC<DayBoardProps> = ({ plan, dateText, onPrevDate, onNextDate, big, compact, note }) => {
  const { t, num } = useDayText();
  const minute = useDayMinute();
  const mode = useDayMode();
  const f = fleetAt(plan, minute);
  const rows: [string, React.ReactNode, number][] = [
    [t('dayOnRoad'), <ArrowUp key="i" size={16} strokeWidth={3} />, f.driving],
    [t('dayUnloading'), <Package key="i" size={16} strokeWidth={2.4} />, f.unloading],
    [t('dayReturning'), <CornerDownLeft key="i" size={16} strokeWidth={3} />, f.returning],
    [t('dayAtDepot'), <SquareParking key="i" size={16} strokeWidth={2.4} />, f.atDepot + f.done],
  ];
  const share = plan.volume > 0 ? f.delivered / plan.volume : 0;
  return (
    <div className={cn('day-sign', big && 'day-sign-big', compact && 'day-sign-compact')} role="status" aria-live="off">
      {(dateText || onPrevDate || onNextDate) && (
        <div className="day-sign-date">
          {(onPrevDate || onNextDate) && <button type="button" onClick={onPrevDate} disabled={!onPrevDate} aria-label={t('dayPrevDate')} title={t('dayPrevDate')}><ChevronLeft size={16} strokeWidth={3} /></button>}
          <span>{dateText}</span>
          {(onPrevDate || onNextDate) && <button type="button" onClick={onNextDate} disabled={!onNextDate} aria-label={t('dayNextDate')} title={t('dayNextDate')}><ChevronRight size={16} strokeWidth={3} /></button>}
          {note && <b>{note}</b>}
        </div>
      )}
      <div className="day-sign-clock">
        {clock(minute)}
        {mode === 'now' && <span className="day-live" title={t('dayNow')} />}
      </div>
      <dl className="day-sign-rows">
        {rows.map(([label, icon, v]) => (
          <div key={label} className={v === 0 ? 'is-zero' : undefined}><dt>{icon}{label}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      <div className="day-sign-total">
        <span>{t('dayDelivered', { a: num(f.delivered, plan.volume < 100 ? 1 : 0), b: num(plan.volume, plan.volume < 100 ? 1 : 0) })}</span>
        <span className="day-sign-bar"><i style={{ width: `${share * 100}%` }} /></span>
        <span>{t('dayServed', { a: f.served, b: plan.stops })}</span>
      </div>
    </div>
  );
};
