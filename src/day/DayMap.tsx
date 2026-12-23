/** The map of the day: tiles of the app, trucks on their roads, a tooltip for whatever is under the pointer. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Maximize2, Minimize2, Minus, Plus, Scan } from 'lucide-react';
import type { DayPlan } from './sim';
import { truckStateAt } from './sim';
import { dayClock } from './dayClock';
import { LooseStore, MapHit, TruckLayer, TruckLayerTheme } from './TruckLayer';
import { clock } from '../services/stopTimes';
import { useTranslation } from '../i18n/I18nContext';
import { useDesign } from '../design/design';
import { TruckNow } from './parts';

interface DayMapProps {
  plan: DayPlan;
  depot: { lat: number; lng: number };
  loose: LooseStore[];
  selected: string | null;
  hovered: string | null;
  onSelect: (id: string | null) => void;
  onHover: (id: string | null) => void;
  isDark: boolean;
  /** changes when the map must show the whole plan again */
  fitKey: string;
  /** room taken by the board over the map, px */
  padLeft: number;
  padTop: number;
  isFull: boolean;
  onToggleFull?: () => void;
}

function readTheme(el: HTMLElement): TruckLayerTheme {
  const css = getComputedStyle(el);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    halo: v('--day-halo', '#ffffff'), ink: v('--day-mark-ink', '#1C2126'), paper: v('--day-mark-paper', '#ffffff'),
    depot: v('--day-depot', '#0A4FA0'), depotInk: v('--day-depot-ink', '#ffffff'), warn: v('--day-warn', '#E0A100'), font: css.fontFamily || 'sans-serif',
  };
}

export const DayMap: React.FC<DayMapProps> = ({ plan, depot, loose, selected, hovered, onSelect, onHover, isDark, fitKey, padLeft, padTop, isFull, onToggleFull }) => {
  const { t } = useTranslation();
  const design = useDesign();
  const boxRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<TruckLayer | null>(null);
  const [hit, setHit] = useState<MapHit>(null);
  const moved = useRef(false);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const cb = useRef({ onSelect, onHover });
  cb.current = { onSelect, onHover };

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const map = L.map(box, { zoomControl: false, center: [depot.lat, depot.lng], zoom: 11, zoomSnap: 0.25, wheelPxPerZoomLevel: 90 });
    map.attributionControl.setPrefix(false);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      crossOrigin: '', attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    const layer = new TruckLayer({ trucks: [], start: 0, end: 0, volume: 0, stops: 0, km: 0 }, depot, readTheme(box));
    layer.addTo(map);
    mapRef.current = map;
    layerRef.current = layer;
    const offFrame = dayClock.onFrame(time => layer.setTime(time));

    let lastId: string | null = null;
    const over = (e: L.LeafletMouseEvent) => {
      const h = layer.hit(e.containerPoint);
      setHit(h);
      box.style.cursor = h ? 'pointer' : '';
      const id = h?.truck ?? null;
      if (id !== lastId) { lastId = id; cb.current.onHover(id); }
    };
    const out = () => { setHit(null); lastId = null; cb.current.onHover(null); };
    map.on('mousemove', over);
    map.on('mouseout', out);
    map.on('movestart', () => setHit(null));
    map.on('click', e => { const h = layer.hit((e as L.LeafletMouseEvent).containerPoint); cb.current.onSelect(h?.truck ?? null); });
    // until the user moves the map by hand, everything stays in view when the window changes its size
    const byHand = () => { moved.current = true; };
    map.on('dragstart', byHand);
    box.addEventListener('wheel', byHand, { passive: true });
    let later: ReturnType<typeof setTimeout> | undefined;
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
      map.invalidateSize({ pan: false });
      clearTimeout(later);
      if (!moved.current) later = setTimeout(() => fitRef.current(selectedRef.current, false), 140);
    });
    ro?.observe(box);
    return () => { clearTimeout(later); box.removeEventListener('wheel', byHand); ro?.disconnect(); offFrame(); map.remove(); mapRef.current = null; layerRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { layerRef.current?.setPlan(plan); }, [plan]);
  useEffect(() => { layerRef.current?.setLoose(loose); }, [loose]);
  useEffect(() => { layerRef.current?.setFocus(selected); }, [selected]);
  useEffect(() => { layerRef.current?.setHover(hovered); }, [hovered]);
  useEffect(() => {
    // the colours come from CSS: read them after the design or the theme has been applied
    const id = requestAnimationFrame(() => { if (boxRef.current) layerRef.current?.setTheme(readTheme(boxRef.current)); });
    return () => cancelAnimationFrame(id);
  }, [design, isDark]);

  const fit = (only: string | null, animate: boolean) => {
    const map = mapRef.current;
    if (!map) return;
    moved.current = false;
    const trucks = only ? plan.trucks.filter(x => x.id === only) : plan.trucks;
    const pts: [number, number][] = [[depot.lat, depot.lng]];
    for (const x of trucks) { for (const p of x.path) pts.push(p); for (const s of x.stops) pts.push([s.lat, s.lng]); }
    if (!only) for (const s of loose) pts.push([s.lat, s.lng]);
    if (pts.length < 2) { map.setView([depot.lat, depot.lng], 11, { animate }); return; }
    const size = map.getSize();
    const left = size.x > 760 ? padLeft : 24;
    map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [left, padTop], paddingBottomRight: [size.x > 760 ? 64 : 24, 28], maxZoom: 14, animate });
  };
  const fitRef = useRef(fit);
  fitRef.current = fit;
  useEffect(() => { fitRef.current(null, false); }, [fitKey]);
  const firstSelect = useRef(true);
  useEffect(() => {
    if (firstSelect.current) { firstSelect.current = false; if (!selected) return; }
    fitRef.current(selected, true);
  }, [selected]);

  // the map has another size in full screen: show everything again
  const wasFull = useRef(isFull);
  useEffect(() => {
    if (wasFull.current === isFull) return;
    wasFull.current = isFull;
    const id = setTimeout(() => { mapRef.current?.invalidateSize({ pan: false }); fitRef.current(selected, false); }, 160);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFull]);

  const tip = useMemo(() => (hit ? plan.trucks.find(x => x.id === hit.truck) ?? null : null), [hit, plan]);
  const stop = tip && hit?.stop !== null && hit?.stop !== undefined ? tip.stops[hit.stop] : null;
  const width = boxRef.current?.clientWidth ?? 0;

  const btn = 'day-mapbtn';
  return (
    <div className="day-map absolute inset-0">
      <div ref={boxRef} className="absolute inset-0" aria-label={t('dayMap')} role="application" />
      <div className="absolute top-3 right-3 z-[500] flex flex-col gap-1.5">
        <span className="day-mapgroup">
          <button type="button" className={btn} onClick={() => { moved.current = true; mapRef.current?.zoomIn(); }} title={t('dayZoomIn')} aria-label={t('dayZoomIn')}><Plus size={17} /></button>
          <button type="button" className={btn} onClick={() => { moved.current = true; mapRef.current?.zoomOut(); }} title={t('dayZoomOut')} aria-label={t('dayZoomOut')}><Minus size={17} /></button>
        </span>
        <span className="day-mapgroup">
          <button type="button" className={btn} onClick={() => { onSelect(null); fit(null, true); }} title={t('dayFit')} aria-label={t('dayFit')}><Scan size={17} /></button>
          {onToggleFull && (
            <button type="button" className={btn} onClick={onToggleFull} title={isFull ? t('dayFullExit') : t('dayFull')} aria-label={isFull ? t('dayFullExit') : t('dayFull')}>
              {isFull ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
          )}
        </span>
      </div>
      {hit && tip && (
        <div className="day-tip" style={{ left: hit.x, top: hit.y, transform: `translate(${hit.x > width - 260 ? 'calc(-100% - 14px)' : '14px'}, ${hit.y > 140 ? 'calc(-100% - 8px)' : '14px'})` }}>
          {stop ? (
            <>
              <b className="block text-[13px] leading-snug">{(hit.stop ?? 0) + 1}. {stop.name}</b>
              <span className="tabular-nums">{clock(stop.arrive)}–{clock(stop.leave)}</span>
              <span className="block text-muted-foreground">{stop.pickup ? t('dayPickup') : t('dayStopLoad', { v: fmt1(stop.volume), w: Math.round(stop.weight) })}</span>
              {stop.miss !== 0 && stop.window && <span className="block font-semibold text-[var(--day-warn-text)]">{t('dayWindow', { a: clock(stop.window.from), b: clock(stop.window.to) })}</span>}
            </>
          ) : (
            <TruckNow truck={tip} state={truckStateAt(tip, dayClock.get().t)} />
          )}
        </div>
      )}
    </div>
  );
};

const fmt1 = (v: number) => String(Math.round(v * 10) / 10);
