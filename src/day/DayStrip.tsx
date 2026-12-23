/**
 * The day as a road: time runs to the right, every truck has its own lane, blocks are the stores where it
 * unloads. The trucks stand on the time mark. Drag the road to move the time, drag the start of a lane to
 * move the departure of that truck.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import type { DayPlan, TruckDay } from './sim';
import { truckStateAt } from './sim';
import { dayClock, minutesNow, SPEEDS, useDayMinute, useDayMode, useDayPlaying, useDaySpeed } from './dayClock';
import { drawTruck, liftOn } from './glyph';
import { clock } from '../services/stopTimes';
import { cn } from '../lib/utils';
import { withAlpha } from '../lib/color';
import { Shield, useDayText, useTruckPhrase } from './parts';
import { useDesign } from '../design/design';

interface DayStripProps {
  plan: DayPlan;
  selected: string | null;
  hovered: string | null;
  onSelect: (id: string | null) => void;
  onHover: (id: string | null) => void;
  /** own departure of a truck, minutes from midnight */
  onDeparture: (id: string, minutes: number) => void;
  departureText: string;
  onDepartureText: (text: string) => void;
  isDark: boolean;
  /** room for the lanes, px; more trucks are scrolled */
  room: number;
}

const PAD = 14;
const SNAP = 5;

/** x, y in the lanes; left, top in the window (the tooltip is fixed, so the scroll box does not cut it) */
interface Tip { x: number; y: number; left: number; top: number; truck: TruckDay; stop: number | null; handle: boolean }

export const DayStrip: React.FC<DayStripProps> = ({ plan, selected, hovered, onSelect, onHover, onDeparture, departureText, onDepartureText, isDark, room }) => {
  const { t } = useDayText();
  const design = useDesign();
  const playing = useDayPlaying();
  const mode = useDayMode();
  const speed = useDaySpeed();
  const phrase = useTruckPhrase();

  const n = plan.trucks.length;
  const laneH = Math.max(18, Math.min(30, Math.floor(room / Math.max(1, n))));
  const height = laneH * n;
  const from = Math.floor((plan.start - 12) / 30) * 30;
  const to = Math.max(from + 60, Math.ceil((plan.end + 12) / 30) * 30);

  const lanesRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const flagRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [tip, setTip] = useState<Tip | null>(null);
  const [shift, setShift] = useState<{ id: string; by: number } | null>(null);

  const xOf = useCallback((min: number) => PAD + ((min - from) / (to - from)) * Math.max(1, width - PAD * 2), [from, to, width]);
  const tOf = useCallback((x: number) => from + ((x - PAD) / Math.max(1, width - PAD * 2)) * (to - from), [from, to, width]);

  useEffect(() => {
    const el = lanesRef.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // --- drawing ---------------------------------------------------------------------------------------------
  const colors = useRef({ road: '#2A3038', paint: '#FFFFFF', warn: '#FFC91F' });
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g || width === 0) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(width * dpr), H = Math.round(height * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const { road, paint, warn } = colors.current;
    g.fillStyle = road;
    g.fillRect(0, 0, width, height);
    const now = dayClock.get().t;
    const lit = selected ?? hovered;

    // hours, barely visible
    g.fillStyle = withAlpha(paint, 0.07);
    for (let h = Math.ceil(from / 60) * 60; h <= to; h += 60) g.fillRect(Math.round(xOf(h)), 0, 1, height);

    const at = plan.trucks.findIndex(x => x.id === lit);
    if (at >= 0) { g.fillStyle = withAlpha(paint, 0.09); g.fillRect(0, at * laneH, width, laneH); }

    // lane marks: long dashes between the lanes, solid edges of the road
    g.strokeStyle = withAlpha(paint, 0.34); g.lineWidth = 1.5; g.setLineDash([13, 15]); g.lineCap = 'butt';
    for (let i = 1; i < n; i++) { g.beginPath(); g.moveTo(0, i * laneH); g.lineTo(width, i * laneH); g.stroke(); }
    g.setLineDash([]);

    const bar = Math.max(7, Math.min(13, laneH * 0.46));
    plan.trucks.forEach((truck, i) => {
      const y = (i + 0.5) * laneH;
      const d = shift?.id === truck.id ? shift.by : 0;
      const color = liftOn(truck.color, road);
      g.globalAlpha = lit && lit !== truck.id ? 0.4 : 1;
      const x0 = xOf(truck.depart + d), x1 = xOf(truck.back + d);
      const cur = Math.min(Math.max(now, truck.depart + d), truck.back + d), xc = xOf(cur);
      g.lineCap = 'round';
      // the whole trip, then the part already driven
      g.strokeStyle = withAlpha(color, 0.5); g.lineWidth = 2;
      g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke();
      if (cur > truck.depart + d) {
        g.strokeStyle = color; g.lineWidth = 3.5;
        g.beginPath(); g.moveTo(x0, y); g.lineTo(xc, y); g.stroke();
      }
      truck.stops.forEach(s => {
        const a = xOf(s.arrive + d), b = Math.max(a + 3.5, xOf(s.leave + d));
        const w = b - a - 1;
        // road under the block keeps neighbours apart
        g.fillStyle = road; g.beginPath(); g.roundRect(a - 1, y - bar / 2 - 1, w + 2, bar + 2, 3); g.fill();
        g.fillStyle = withAlpha(color, 0.42); g.beginPath(); g.roundRect(a, y - bar / 2, w, bar, 2.5); g.fill();
        const done = Math.min(1, Math.max(0, (now - s.arrive - d) / Math.max(0.01, s.leave - s.arrive)));
        if (done > 0) { g.fillStyle = color; g.beginPath(); g.roundRect(a, y - bar / 2, Math.max(2, w * done), bar, 2.5); g.fill(); }
        if (s.miss !== 0) { g.strokeStyle = warn; g.lineWidth = 1.6; g.beginPath(); g.roundRect(a - 1.8, y - bar / 2 - 1.8, w + 3.6, bar + 3.6, 3.5); g.stroke(); }
      });
      // the start of the lane can be dragged
      if (lit === truck.id) {
        g.fillStyle = paint; g.beginPath(); g.roundRect(x0 - 2.5, y - laneH * 0.36, 5, laneH * 0.72, 2.5); g.fill();
      }
    });
    g.globalAlpha = 1;

    const x = xOf(now);
    if (x >= 0 && x <= width) {
      g.fillStyle = withAlpha(paint, 0.92); g.fillRect(x - 1, 0, 2, height);
    }
    const size = Math.min(1.05, laneH / 23);
    plan.trucks.forEach((truck, i) => {
      const d = shift?.id === truck.id ? shift.by : 0;
      const st = truckStateAt(truck, now - d);
      g.globalAlpha = lit && lit !== truck.id ? 0.45 : st.phase === 'depot' || st.phase === 'done' ? 0.75 : 1;
      drawTruck(g, xOf(Math.min(Math.max(now, truck.depart + d), truck.back + d)), (i + 0.5) * laneH, 0, liftOn(truck.color, road, 2.4), st.board, size);
    });
    g.globalAlpha = 1;
    if (flagRef.current) {
      const inside = x >= 0 && x <= width;
      flagRef.current.style.transform = `translateX(${x}px) translateX(-50%)`;
      flagRef.current.style.opacity = inside ? '1' : '0';
      flagRef.current.textContent = clock(Math.floor(now));
    }
  }, [plan, width, height, laneH, n, from, to, xOf, selected, hovered, shift]);

  const drawRef = useRef(draw);
  drawRef.current = draw;
  useEffect(() => dayClock.onFrame(() => drawRef.current()), []);
  useEffect(() => { draw(); }, [draw]);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const el = lanesRef.current;
      if (!el) return;
      const css = getComputedStyle(el);
      const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
      colors.current = { road: v('--day-road', '#2A3038'), paint: v('--day-paint', '#FFFFFF'), warn: v('--day-warn', '#FFC91F') };
      drawRef.current();
    });
    return () => cancelAnimationFrame(id);
  }, [design, isDark]);

  // --- pointer ---------------------------------------------------------------------------------------------
  const spot = (e: React.PointerEvent): Tip & { inLane: boolean } => {
    const box = lanesRef.current!.getBoundingClientRect();
    const x = e.clientX - box.left, y = e.clientY - box.top;
    const i = Math.min(n - 1, Math.max(0, Math.floor(y / laneH)));
    const truck = plan.trucks[i];
    let stop: number | null = null, best = 7;
    truck.stops.forEach((s, k) => {
      const a = xOf(s.arrive), b = Math.max(a + 3.5, xOf(s.leave));
      const off = x < a ? a - x : x > b ? x - b : 0;
      if (off < best) { best = off; stop = k; }
    });
    const handle = Math.abs(x - xOf(truck.depart)) < 9;
    return { x, y: (i + 0.5) * laneH, left: e.clientX, top: box.top + i * laneH, truck, stop: handle ? null : stop, handle, inLane: x >= xOf(truck.depart) - 9 && x <= xOf(truck.back) + 9 };
  };
  const drag = useRef<{ kind: 'time' | 'start'; id: string; x: number; moved: boolean; by: number } | null>(null);

  const onDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || n === 0) return;
    const s = spot(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { kind: s.handle ? 'start' : 'time', id: s.truck.id, x: s.x, moved: false, by: 0 };
    dayClock.pause();
    if (s.handle) onHover(s.truck.id);
    else dayClock.seek(tOf(s.x));
  };
  const onMove = (e: React.PointerEvent) => {
    if (n === 0) return;
    const s = spot(e);
    const d = drag.current;
    if (d) {
      if (Math.abs(s.x - d.x) > 3) d.moved = true;
      if (d.kind === 'time') { dayClock.seek(tOf(s.x)); return; }
      const truck = plan.trucks.find(q => q.id === d.id);
      if (!truck) return;
      const target = Math.round((truck.depart + tOf(s.x) - tOf(d.x)) / SNAP) * SNAP;
      d.by = Math.min(1435, Math.max(0, target)) - truck.depart;
      setShift({ id: d.id, by: d.by });
      return;
    }
    setTip(s.inLane ? s : null);
    if (hovered !== s.truck.id) onHover(s.truck.id);
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.kind === 'start') {
      const truck = plan.trucks.find(q => q.id === d.id);
      setShift(null);
      setTip(null);
      if (truck && d.moved && d.by !== 0) onDeparture(d.id, truck.depart + d.by);
      else if (!d.moved) onSelect(d.id);
      return;
    }
    if (!d.moved && spot(e).inLane) onSelect(d.id);
  };
  const onKey = (e: React.KeyboardEvent) => {
    const now = dayClock.get();
    const step = e.shiftKey ? 30 : 5;
    const keys: Record<string, () => void> = {
      ArrowRight: () => dayClock.seek(now.t + step), ArrowLeft: () => dayClock.seek(now.t - step),
      Home: () => dayClock.seek(now.from), End: () => dayClock.seek(now.to), ' ': () => dayClock.toggle(), Enter: () => dayClock.toggle(),
    };
    const run = keys[e.key];
    if (!run) return;
    e.preventDefault(); e.stopPropagation();
    if (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End') dayClock.pause();
    run();
  };

  // --- hours -----------------------------------------------------------------------------------------------
  const hours = useMemo(() => {
    const perMin = (width - PAD * 2) / (to - from);
    const step = [30, 60, 120, 180, 240].find(s => s * perMin >= 58) ?? 360;
    const out: number[] = [];
    for (let h = Math.ceil(from / step) * step; h <= to; h += step) if ((h - from) * perMin > 8 && (to - h) * perMin > 8) out.push(h);
    return out;
  }, [width, from, to]);
  const real = minutesNow();
  const dragged = shift ? plan.trucks.find(x => x.id === shift.id) : null;

  return (
    <section className="day-strip" aria-label={t('dayStrip')}>
      <div className="day-strip-bar">
        <button type="button" className="day-play" onClick={() => dayClock.toggle()} title={playing ? t('dayPause') : t('dayPlay')} aria-label={playing ? t('dayPause') : t('dayPlay')} id="day-play">
          {playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" className="ml-0.5" />}
        </button>
        <span className="day-seg" role="group" aria-label={t('daySpeed')}>
          {SPEEDS.map((s, i) => (
            <button key={s} type="button" aria-pressed={speed === s} onClick={() => dayClock.setSpeed(s)}>{t(`daySpeed${i + 1}`)}</button>
          ))}
        </span>
        <button type="button" className={cn('day-chip', mode === 'now' && 'is-on')} aria-pressed={mode === 'now'} onClick={() => dayClock.now()} title={t('dayNowHint')} id="day-now">
          <span className="day-live" aria-hidden="true" /> {t('dayNow')}
        </button>
        <label className="day-chip day-chip-field" title={t('tlDepartureHint')}>
          {t('dayDepartAll')}
          <input type="time" value={departureText} onChange={e => e.target.value && onDepartureText(e.target.value)} aria-label={t('dayDepartAll')} />
        </label>
        <span className="day-strip-hint">{t('dayStripHint')}</span>
      </div>

      <div className="day-strip-scroll" style={{ maxHeight: Math.min(height, Math.max(room, laneH * 4)) + 26 }}>
        <div className="day-ruler">
          <div />
          <div className="relative h-full">
            {width > 0 && hours.map(h => <span key={h} className="day-hour" style={{ left: xOf(h) }}>{clock(h)}</span>)}
            {width > 0 && mode !== 'now' && real > from && real < to && <span className="day-real" style={{ left: xOf(real) }} title={`${t('dayNow')}: ${clock(real)}`} />}
            <div ref={flagRef} className="day-flag" aria-hidden="true" />
          </div>
        </div>
        <div className="day-lanes">
          <div className="day-lane-names">
            {plan.trucks.map(x => (
              <button
                key={x.id} type="button" style={{ height: laneH }}
                className={cn('day-lane-name', selected === x.id && 'is-on')}
                onClick={() => onSelect(selected === x.id ? null : x.id)}
                onMouseEnter={() => onHover(x.id)} onMouseLeave={() => onHover(null)}
                title={[x.name, x.direction, x.truckName, x.driver].filter(Boolean).join(', ')}
              >
                <Shield no={x.no} color={x.color} size="s" />
                <span className="truncate">{x.driver || x.direction}</span>
              </button>
            ))}
          </div>
          <SliderBox
            lanesRef={lanesRef} height={height} from={plan.start} to={plan.end} label={t('dayStrip')}
            handle={tip?.handle ?? false}
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}
            onPointerLeave={() => { if (!drag.current) { setTip(null); onHover(null); } }}
            onKeyDown={onKey}
          >
            <canvas ref={canvasRef} style={{ width: '100%', height }} className="block" aria-hidden="true" />
            {dragged && shift && (
              <div className="day-tip !fixed" style={{ left: (lanesRef.current?.getBoundingClientRect().left ?? 0) + Math.min(width - 120, Math.max(60, xOf(dragged.depart + shift.by))), top: (lanesRef.current?.getBoundingClientRect().top ?? 0) + plan.trucks.indexOf(dragged) * laneH, transform: 'translate(-50%, calc(-100% - 4px))' }}>
                <b className="tabular-nums">{t('dayDepartNew', { t: clock(dragged.depart + shift.by) })}</b>
              </div>
            )}
            {tip && !shift && (
              <div className="day-tip !fixed" style={{ left: tip.left, top: tip.top, transform: `translate(${tip.x > width - 240 ? '-100%' : tip.x < 120 ? '0' : '-50%'}, calc(-100% - 6px))` }}>
                <TipBody tip={tip} phrase={phrase(tip.truck, truckStateAt(tip.truck, dayClock.get().t))} />
              </div>
            )}
          </SliderBox>
        </div>
      </div>
    </section>
  );
};

const TipBody: React.FC<{ tip: Tip; phrase: string }> = ({ tip, phrase }) => {
  const { t, num } = useDayText();
  const s = tip.stop !== null ? tip.truck.stops[tip.stop] : null;
  if (tip.handle) return <><b className="tabular-nums">{t('dayDepartAt', { t: clock(tip.truck.depart) })}</b><span className="block text-muted-foreground">{t('dayDragHint')}</span></>;
  if (!s) return <b>{phrase}</b>;
  return (
    <>
      <b className="block">{(tip.stop ?? 0) + 1}. {s.name}</b>
      <span className="tabular-nums">{clock(s.arrive)}–{clock(s.leave)}</span>
      <span className="text-muted-foreground">{s.pickup ? `, ${t('dayPickup')}` : `, ${num(s.volume, 1)} ${t('unitM3')}`}</span>
      {s.miss !== 0 && s.window && <span className="block font-semibold text-[var(--day-warn-text)]">{t('dayWindow', { a: clock(s.window.from), b: clock(s.window.to) })}</span>}
    </>
  );
};

/** The lanes as one slider: keyboard and screen readers get the time, the pointer gets the road */
const SliderBox: React.FC<React.HTMLAttributes<HTMLDivElement> & { lanesRef: React.RefObject<HTMLDivElement | null>; height: number; from: number; to: number; label: string; handle: boolean }> =
  ({ lanesRef, height, from, to, label, handle, children, ...rest }) => {
    const minute = useDayMinute();
    return (
      <div
        ref={lanesRef} role="slider" tabIndex={0} aria-label={label}
        aria-valuemin={Math.round(from)} aria-valuemax={Math.round(to)} aria-valuenow={Math.min(Math.round(to), Math.max(Math.round(from), minute))} aria-valuetext={clock(minute)}
        className={cn('day-road relative touch-none', handle ? 'cursor-ew-resize' : 'cursor-pointer')} style={{ height }} {...rest}
      >
        {children}
      </div>
    );
  };
