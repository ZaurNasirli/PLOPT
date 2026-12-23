/** One truck: what it does now, its load, driver, departure and the road through its stores. */
import React, { useEffect, useMemo, useState } from 'react';
import { FileText, Map as MapIcon, Minus, Phone, Plus, X } from 'lucide-react';
import type { Route } from '../types';
import type { TruckDay } from './sim';
import { truckStateAt } from './sim';
import { dayClock, useDayMinute } from './dayClock';
import { clock, parseClock } from '../services/stopTimes';
import { cn } from '../lib/utils';
import { Shield, TruckSide, useDayText, useTruckPhrase } from './parts';
import { knownDrivers, rememberDriver } from './drivers';

interface TruckPanelProps {
  truck: TruckDay;
  commonDeparture: number;
  onClose: () => void;
  onUpdate: (patch: Partial<Route>) => void;
  onOpenYol?: () => void;
  onSheet: () => void;
}

export const TruckPanel: React.FC<TruckPanelProps> = ({ truck, commonDeparture, onClose, onUpdate, onOpenYol, onSheet }) => {
  const { t, num, count } = useDayText();
  const minute = useDayMinute();
  const phrase = useTruckPhrase();
  const s = truckStateAt(truck, minute);
  const [driver, setDriver] = useState(truck.driver);
  const [phone, setPhone] = useState(truck.phone);
  useEffect(() => { setDriver(truck.driver); setPhone(truck.phone); }, [truck.id, truck.driver, truck.phone]);
  const drivers = useMemo(() => knownDrivers(), [truck.id]);
  const saveDriver = (name: string, tel: string) => {
    if (name.trim() === truck.driver && tel.trim() === truck.phone) return;
    onUpdate({ driverName: name.trim() || undefined, driverPhone: tel.trim() || undefined });
    rememberDriver({ name, phone: tel });
  };
  const own = truck.insight.route.departureMin !== undefined;
  const setDepart = (m: number) => onUpdate({ departureMin: Math.min(1435, Math.max(0, m)) });
  const i = truck.insight;
  const next = truck.stops[s.stop];

  return (
    <div className="day-panel" aria-label={`${t('dayTruck')} ${truck.no}`}>
      <header className="day-panel-head">
        <Shield no={truck.no} color={truck.color} size="l" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate" title={truck.name}>{truck.direction}</h2>
          <p>{truck.truckName ? `${truck.truckName}, ` : ''}{count('dayStores', truck.stops.length)}, {num(truck.km, 0)} {t('unitKm')}</p>
        </div>
        <button type="button" className="day-icon" onClick={onClose} aria-label={t('dayClose')} title={t('dayClose')}><X size={18} /></button>
      </header>

      <div className="day-truck">
        <TruckSide board={s.board} color={truck.color} className="day-truck-pic" title={t('dayOnBoard', { p: Math.round(s.board * 100) })} />
        <div className="min-w-0">
          <b className="block leading-snug">{phrase(truck, s)}</b>
          {s.phase === 'drive' && next && <span className="text-muted-foreground">{t('dayArrives', { t: clock(next.arrive) })}</span>}
          {s.phase === 'unload' && next && <span className="text-muted-foreground">{t('dayLeaves', { t: clock(next.leave) })}</span>}
        </div>
      </div>

      <dl className="day-facts">
        <div>
          <dt>{t('dayLoad')}</dt>
          <dd className={cn(i.status === 'over' && 'is-bad', i.status === 'low' && 'is-warn')}>{i.loadPct === null ? '—' : `${i.loadPct}%`}</dd>
        </div>
        <div><dt>{t('unitM3')}</dt><dd>{num(i.volume, 1)}</dd></div>
        <div><dt>{t('unitKg')}</dt><dd>{num(i.weight)}</dd></div>
      </dl>

      <div className="day-form">
        <label>
          <span>{t('dayDepart')}</span>
          <span className="day-stepper">
            <button type="button" onClick={() => setDepart(truck.depart - 15)} aria-label={t('dayEarlier')} title={t('dayEarlier')}><Minus size={14} /></button>
            <input type="time" value={clock(truck.depart)} onChange={e => e.target.value && setDepart(parseClock(e.target.value, truck.depart))} aria-label={t('dayDepart')} />
            <button type="button" onClick={() => setDepart(truck.depart + 15)} aria-label={t('dayLater')} title={t('dayLater')}><Plus size={14} /></button>
          </span>
        </label>
        {own && truck.depart !== commonDeparture && (
          <button type="button" className="day-link justify-self-end" onClick={() => onUpdate({ departureMin: undefined })}>{t('dayDepartCommon', { t: clock(commonDeparture) })}</button>
        )}
        <label>
          <span>{t('dayDriver')}</span>
          <input
            type="text" list="day-drivers" value={driver} placeholder={t('dayDriverName')} autoComplete="off"
            onChange={e => {
              const v = e.target.value;
              setDriver(v);
              const known = drivers.find(d => d.name === v);
              if (known?.phone && !phone) setPhone(known.phone);
            }}
            onBlur={() => saveDriver(driver, phone)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
          />
        </label>
        <datalist id="day-drivers">{drivers.map(d => <option key={d.name} value={d.name}>{d.phone}</option>)}</datalist>
        <label>
          <span>{t('dayPhone')}</span>
          <span className="flex items-center gap-1">
            <input type="tel" value={phone} placeholder="050 000 00 00" onChange={e => setPhone(e.target.value)} onBlur={() => saveDriver(driver, phone)}
              onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
            {truck.phone && <a className="day-icon" href={`tel:${truck.phone.replace(/[^\d+]/g, '')}`} aria-label={t('dayCall')} title={t('dayCall')}><Phone size={15} /></a>}
          </span>
        </label>
      </div>

      <div className="day-panel-actions">
        <button type="button" className="day-btn day-btn-main" onClick={onSheet}><FileText size={16} />{t('daySheet')}</button>
        {onOpenYol && <button type="button" className="day-btn" onClick={onOpenYol}><MapIcon size={16} />{t('dayOpenYol')}</button>}
      </div>

      <ol className="day-stops" style={{ '--route': truck.color } as React.CSSProperties}>
        <li className="is-depot is-done"><button type="button" onClick={() => dayClock.seek(truck.depart)}><time>{clock(truck.depart)}</time><span>{t('dayDepot')}</span></button></li>
        {truck.stops.map((x, k) => {
          const done = k < s.served, here = s.phase === 'unload' && s.stop === k;
          return (
            <li key={x.name + k} className={cn(done && 'is-done', here && 'is-here', x.miss !== 0 && 'is-miss')}>
              <button type="button" onClick={() => { dayClock.pause(); dayClock.seek(x.arrive + 0.5); }}>
                <time>{clock(x.arrive)}</time>
                <span className="min-w-0">
                  <b>{x.name}</b>
                  <em>{x.pickup ? t('dayPickup') : `${num(x.volume, 1)} ${t('unitM3')}, ${num(x.weight)} ${t('unitKg')}`}</em>
                  {x.miss !== 0 && x.window && <strong>{t(x.miss < 0 ? 'dayTooEarly' : 'dayTooLate', { t: clock(x.miss < 0 ? x.window.from : x.window.to) })}</strong>}
                </span>
              </button>
            </li>
          );
        })}
        <li className={cn('is-depot', s.phase === 'done' && 'is-done')}><button type="button" onClick={() => { dayClock.pause(); dayClock.seek(truck.back); }}><time>{clock(truck.back)}</time><span>{t('dayDepot')}</span></button></li>
      </ol>
    </div>
  );
};
