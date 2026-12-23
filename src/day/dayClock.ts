/**
 * The clock of the day page: one time for the map, the road strip and the numbers.
 * film — the day is played or dragged by hand; now — the time of the real clock.
 * The map and the playhead listen to every frame; React parts only to whole minutes.
 */
import { useSyncExternalStore } from 'react';

export type ClockMode = 'film' | 'now';
export const SPEEDS = [2, 6, 20] as const;

interface ClockState {
  /** minutes from midnight, fractional */
  t: number;
  from: number;
  to: number;
  playing: boolean;
  /** minutes of the day per second */
  speed: number;
  mode: ClockMode;
}

let state: ClockState = { t: 480, from: 480, to: 1080, playing: false, speed: SPEEDS[1], mode: 'film' };
const frames = new Set<(t: number) => void>();
const listeners = new Set<() => void>();
let raf = 0;
let last = 0;
let tick: ReturnType<typeof setInterval> | null = null;
let held = false;

export function minutesNow(d = new Date()): number {
  return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
}

const notify = () => { for (const l of listeners) l(); };
const frame = () => { for (const f of frames) f(state.t); };

function set(next: Partial<ClockState>) {
  const before = state;
  state = { ...state, ...next };
  if (state.t !== before.t) frame();
  // React parts re-render once a minute of the day, not sixty times a second
  if (Math.floor(state.t) !== Math.floor(before.t) || state.playing !== before.playing || state.mode !== before.mode || state.speed !== before.speed
    || state.from !== before.from || state.to !== before.to) notify();
}

function loop(ts: number) {
  if (!state.playing) { raf = 0; return; }
  // a hidden tab stops the frames: never jump over the pause
  const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0;
  last = ts;
  const t = state.t + dt * state.speed;
  if (t >= state.to) { set({ t: state.to, playing: false }); raf = 0; return; }
  set({ t });
  raf = requestAnimationFrame(loop);
}

function stopNow() { if (tick) { clearInterval(tick); tick = null; } }

export const dayClock = {
  get: () => state,

  setRange(from: number, to: number) {
    if (from === state.from && to === state.to) return;
    set({ from, to, t: state.mode === 'now' ? state.t : Math.min(to, Math.max(from, state.t)) });
  },

  seek(t: number) {
    stopNow();
    set({ t: Math.min(state.to, Math.max(state.from, t)), mode: 'film' });
  },

  play() {
    stopNow();
    if (state.playing) return;
    set({ playing: true, mode: 'film', t: state.t >= state.to - 0.5 ? state.from : Math.max(state.from, state.t) });
    last = 0;
    if (!raf) raf = requestAnimationFrame(loop);
  },

  pause() { if (state.playing) set({ playing: false }); },
  toggle() { if (state.playing) dayClock.pause(); else dayClock.play(); },
  setSpeed(speed: number) { set({ speed }); },

  /** where the trucks should be right now by the plan */
  now() {
    stopNow();
    set({ playing: false, mode: 'now', t: minutesNow() });
    tick = setInterval(() => set({ t: minutesNow() }), 1000);
  },

  /** a minute asked for from another page: the film does not start over it */
  hold(t: number) {
    stopNow();
    held = true;
    setTimeout(() => { held = false; }, 1500);
    set({ playing: false, mode: 'film', t, from: Math.min(state.from, t), to: Math.max(state.to, t) });
  },
  isHeld: () => held,

  /** leaving the page: nothing keeps running */
  stop() { stopNow(); set({ playing: false }); },

  onFrame(fn: (t: number) => void): () => void {
    frames.add(fn);
    fn(state.t);
    return () => { frames.delete(fn); };
  },
};

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
/** the current whole minute */
export const useDayMinute = () => useSyncExternalStore(subscribe, () => Math.floor(state.t), () => 0);
export const useDayPlaying = () => useSyncExternalStore(subscribe, () => state.playing, () => false);
export const useDaySpeed = () => useSyncExternalStore(subscribe, () => state.speed, () => SPEEDS[1]);
export const useDayMode = () => useSyncExternalStore(subscribe, () => state.mode, () => 'film' as ClockMode);
