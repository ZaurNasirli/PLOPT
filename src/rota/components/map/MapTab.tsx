/**
 * Map tab: one big map (clusters, colour by days / party / segment, legend, lasso selection)
 * or seven mini maps (one per day) with the store list below; store days are dragged between
 * the mini maps with the same checks as on the Kanban.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import 'leaflet-lasso';
import { Lasso, Minus, Plus } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { useRotaI18n } from '../../i18n';
import { ALL_WEEKDAYS, StoreView, Weekday } from '../../types';
import type { PlanChecker } from '../../state/checks';
import type { MoveRequest } from '../../state/actions';
import { nameKey } from '../../core/names';
import { onDay } from '../../state/views';
import { IconBtn, inkOn, partyColor, ToggleChip } from '../ui';
import { checkText } from '../checkText';

export type ColorBy = 'day' | 'party' | 'segment';
/** Bright and clearly different, so the pins read on the map; no green (it gets lost in the parks) */
export const DAY_COLORS: Record<Weekday, string> = {
  Пн: '#1f6fff', Вт: '#ff2d55', Ср: '#ff9500', Чт: '#8e3dff', Пт: '#ff2bd6', Сб: '#00c2e0', Вс: '#5b6b82',
};
const SEGMENT_COLORS = ['#00b4ff', '#ff9500', '#ff2d55', '#8e3dff', '#00c853', '#ff2bd6', '#ffd000', '#0b2e8a'];
const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTR = '&copy; OpenStreetMap';
const DRAG_MIME = 'application/x-rota-store-day';

function segmentColor(seg: string, all: string[]): string {
  const i = all.indexOf(seg);
  return SEGMENT_COLORS[(i >= 0 ? i : 0) % SEGMENT_COLORS.length];
}

/** A single colour, or a pie of colours by weight */
function pieBackground(parts: Array<[string, number]>): string {
  const total = parts.reduce((s, [, w]) => s + w, 0);
  if (parts.length <= 1 || total <= 0) return parts[0]?.[0] ?? '#94a3b8';
  let from = 0;
  return `conic-gradient(${parts.map(([c, w]) => { const a = from; from += (w / total) * 360; return `${c} ${a}deg ${from}deg`; }).join(',')})`;
}

/** dark outline and shadow around pins and clusters, so they stand out on light and green tiles */
const PIN_EDGE = '0 0 0 1.5px rgba(15,23,42,.9),0 1px 4px 1px rgba(15,23,42,.35)';

/** Pin: a ring split by the shipment days, or a single colour; `size` includes the white rim */
function pinHtml(colors: string[], size: number, ring = false): string {
  const bg = pieBackground(colors.map(c => [c, 1]));
  return `<div style="width:${size}px;height:${size}px;box-sizing:border-box;border-radius:50%;background:${bg};border:2px solid #fff;box-shadow:${PIN_EDGE}${ring ? ',0 0 0 5px rgba(37,99,235,.55)' : ''}"></div>`;
}

const pinIcon = (colors: string[], size: number, ring = false) =>
  L.divIcon({ html: pinHtml(colors, size, ring), className: '', iconSize: [size, size], iconAnchor: [size / 2, size / 2] });

/** colours of each pin on the big map, for the cluster icons */
const pinColors = new WeakMap<L.Marker, string[]>();

/** Cluster: the number of stores on white, in a ring of the colours of its pins */
function clusterIcon(cluster: L.MarkerCluster): L.DivIcon {
  const share = new Map<string, number>();
  for (const m of cluster.getAllChildMarkers()) {
    const cols = pinColors.get(m) ?? [];
    for (const c of cols) share.set(c, (share.get(c) ?? 0) + 1 / cols.length);
  }
  const n = cluster.getChildCount();
  const size = n < 10 ? 32 : n < 50 ? 38 : 46;
  const inner = size - 14;
  const html = `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${pieBackground([...share])};box-shadow:${PIN_EDGE};display:flex;align-items:center;justify-content:center">`
    + `<span style="width:${inner}px;height:${inner}px;border-radius:50%;background:#fff;color:#0f172a;font:700 ${n < 100 ? 12 : 11}px/1 system-ui,sans-serif;display:flex;align-items:center;justify-content:center">${n}</span></div>`;
  return L.divIcon({ html, className: '', iconSize: [size, size] });
}

function pointInPolygon(lat: number, lng: number, poly: L.LatLng[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.lng > lng) !== (b.lng > lng) && lat < ((b.lat - a.lat) * (lng - a.lng)) / (b.lng - a.lng) + a.lat) inside = !inside;
  }
  return inside;
}

const withCoords = (v: StoreView) => v.lat !== null && v.lng !== null;

/**
 * Sizes of the mini maps, smallest first: at most `cols` maps in a row (fewer when a map would get
 * narrower than MINI_MIN_WIDTH), the map height and the pin size in px. Index 1 is the size the maps always had.
 */
const MINI_SIZES = [
  { cols: 7, h: 160, pin: 13 },
  { cols: 7, h: 224, pin: 15 },
  { cols: 5, h: 280, pin: 16 },
  { cols: 4, h: 340, pin: 17 },
  { cols: 3, h: 420, pin: 18 },
  { cols: 2, h: 500, pin: 19 },
  { cols: 1, h: 600, pin: 20 },
] as const;
/** pin size on the big map */
const BIG_PIN = 20;
const MINI_DEFAULT = 1;
const MINI_MIN_WIDTH = 140;
const MINI_GAP = 8;

export const MapTab: React.FC<{
  views: StoreView[];
  parties: string[];
  workingDays: Weekday[];
  checker: PlanChecker;
  hovered: string | null;
  focusCodes: Set<string>;
  onHover: (code: string | null) => void;
  onOpen: (code: string) => void;
  onSelectStores: (codes: string[]) => void;
  onMove: (requests: MoveRequest[]) => void;
}> = props => {
  const { t, f, int } = useRotaI18n();
  const [mode, setMode] = useState<'big' | 'mini'>(() => { try { return localStorage.getItem('rota_map_mode') === 'mini' ? 'mini' : 'big'; } catch { return 'big'; } });
  const [colorBy, setColorBy] = useState<ColorBy>('day');
  useEffect(() => { try { localStorage.setItem('rota_map_mode', mode); } catch { /* ignore */ } }, [mode]);
  const [miniSize, setMiniSize] = useState(() => {
    try {
      const raw = localStorage.getItem('rota_minimap_size');
      const n = raw === null ? NaN : Number(raw);
      return Number.isInteger(n) && n >= 0 && n < MINI_SIZES.length ? n : MINI_DEFAULT;
    } catch { return MINI_DEFAULT; }
  });
  useEffect(() => { try { localStorage.setItem('rota_minimap_size', String(miniSize)); } catch { /* ignore */ } }, [miniSize]);
  const resizeMini = (by: number) => setMiniSize(s => Math.min(MINI_SIZES.length - 1, Math.max(0, s + by)));
  const segments = useMemo(() => [...new Set(props.views.map(v => v.segment))].sort(), [props.views]);
  const { parties } = props;
  const colorsOf = useCallback((v: StoreView, day?: Weekday): string[] => {
    if (colorBy === 'party' || (colorBy === 'day' && day)) return [partyColor(v.currentParty, parties)];
    if (colorBy === 'segment') return [segmentColor(v.segment, segments)];
    return v.currentDays.map(d => DAY_COLORS[d]);
  }, [colorBy, parties, segments]);
  const missing = props.views.filter(v => !withCoords(v)).length;

  const legend: Array<{ label: string; color: string }> =
    colorBy === 'segment' ? segments.map(s => ({ label: s || '—', color: segmentColor(s, segments) }))
    : colorBy === 'party' || mode === 'mini' ? props.parties.filter(p => props.views.some(v => nameKey(v.currentParty) === nameKey(p))).map(p => ({ label: p, color: partyColor(p, props.parties) }))
    : ALL_WEEKDAYS.map(d => ({ label: d, color: DAY_COLORS[d] }));

  return (
    <div className="h-full flex flex-col min-h-0">
      <div className="flex flex-wrap items-center gap-2 px-4 py-2 border-b border-ink-200 bg-ink-0">
        <ToggleChip pressed={mode === 'big'} onClick={() => setMode('big')}>{t.mapv.big}</ToggleChip>
        <ToggleChip pressed={mode === 'mini'} onClick={() => setMode('mini')}>{t.mapv.mini}</ToggleChip>
        <span className="w-px h-5 bg-ink-200 mx-1" />
        <span className="text-[12px] text-ink-500">{t.mapv.colorBy}:</span>
        {(['day', 'party', 'segment'] as ColorBy[]).map(c => (
          <ToggleChip key={c} pressed={colorBy === c} onClick={() => setColorBy(c)}>
            {c === 'day' ? t.mapv.byDay : c === 'party' ? t.mapv.byParty : t.mapv.bySegment}
          </ToggleChip>
        ))}
        {mode === 'mini' && (
          <>
            <span className="w-px h-5 bg-ink-200 mx-1" />
            <span className="text-[12px] text-ink-500">{t.mapv.size}:</span>
            <IconBtn label={t.mapv.smaller} className="h-7 w-7" disabled={miniSize === 0} onClick={() => resizeMini(-1)}><Minus size={13} /></IconBtn>
            <input
              type="range"
              min={0}
              max={MINI_SIZES.length - 1}
              step={1}
              value={miniSize}
              onChange={e => setMiniSize(Number(e.target.value))}
              onDoubleClick={() => setMiniSize(MINI_DEFAULT)}
              aria-label={t.mapv.size}
              className="w-24 accent-brand-600 cursor-pointer"
            />
            <IconBtn label={t.mapv.larger} className="h-7 w-7" disabled={miniSize === MINI_SIZES.length - 1} onClick={() => resizeMini(1)}><Plus size={13} /></IconBtn>
          </>
        )}
        {missing > 0 && <span className="ml-auto text-[12px] text-amber-700">{f(t.mapv.noCoords, { n: int(missing) })}</span>}
      </div>
      {mode === 'big'
        ? <BigMap {...props} colorsOf={colorsOf} legend={legend} />
        : <MiniMaps {...props} colorsOf={colorsOf} legend={legend} size={miniSize} />}
    </div>
  );
};

type MapProps = React.ComponentProps<typeof MapTab> & {
  colorsOf: (v: StoreView, day?: Weekday) => string[];
  legend: Array<{ label: string; color: string }>;
};

const Legend: React.FC<{ items: Array<{ label: string; color: string }> }> = ({ items }) => {
  const { dayShort } = useRotaI18n();
  return (
    <div className="absolute left-3 bottom-3 z-[500] rounded-xl border border-ink-200 bg-ink-0/95 px-3 py-2 shadow-lg max-w-64">
      <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11.5px] text-ink-800">
        {items.map(i => (
          <li key={i.label} className="flex items-center gap-1.5 min-w-0">
            <span className="w-3.5 h-3.5 rounded-full shrink-0 border-2 border-white" style={{ backgroundColor: i.color, boxShadow: '0 0 0 1px rgba(15,23,42,.9)' }} />
            <span className="truncate">{(ALL_WEEKDAYS as string[]).includes(i.label) ? dayShort(i.label as Weekday) : i.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};

function useResize(el: HTMLElement | null, map: L.Map | null) {
  useEffect(() => {
    if (!el || !map) return;
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);
    return () => ro.disconnect();
  }, [el, map]);
}

function tooltipHtml(v: StoreView, dayShort: (d: Weekday) => string): string {
  const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
  return `<b>${esc(v.storeCode)}</b> ${esc(v.storeName)}<br/>${esc(v.currentParty)} · ${v.currentDays.map(dayShort).join(' ')}`;
}

// ------------------------------------------------------------------------------------------------

const BigMap: React.FC<MapProps> = ({ views, hovered, focusCodes, onHover, onOpen, onSelectStores, colorsOf, legend }) => {
  const { t, dayShort } = useRotaI18n();
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<L.Map | null>(null);
  const cluster = useRef<L.MarkerClusterGroup | null>(null);
  const highlight = useRef<L.CircleMarker | null>(null);
  const fittedFor = useRef('');
  const [lassoOn, setLassoOn] = useState(false);
  const lasso = useRef<{ enable(): void; disable(): void } | null>(null);
  const viewsRef = useRef(views);
  viewsRef.current = views;

  useEffect(() => {
    if (!box.current) return;
    const m = L.map(box.current, { zoomControl: true, attributionControl: true }).setView([40.4, 49.87], 10);
    L.tileLayer(TILE_URL, { attribution: TILE_ATTR, maxZoom: 19 }).addTo(m);
    cluster.current = L.markerClusterGroup({ maxClusterRadius: 38, disableClusteringAtZoom: 15, showCoverageOnHover: false, iconCreateFunction: clusterIcon });
    m.addLayer(cluster.current);
    lasso.current = L.lasso(m, { intersect: true });
    m.on('lasso.finished', (e: L.LeafletEvent) => {
      const poly = (e as unknown as { latLngs: L.LatLng[] }).latLngs;
      const codes = viewsRef.current.filter(v => withCoords(v) && pointInPolygon(v.lat!, v.lng!, poly)).map(v => v.storeCode);
      if (codes.length) onSelectStores(codes);
      setLassoOn(false);
    });
    setMap(m);
    return () => { m.remove(); setMap(null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useResize(box.current, map);

  useEffect(() => {
    if (!lasso.current) return;
    if (lassoOn) lasso.current.enable(); else lasso.current.disable();
  }, [lassoOn]);

  // markers
  useEffect(() => {
    const c = cluster.current;
    if (!map || !c) return;
    c.clearLayers();
    const markers: L.Marker[] = [];
    for (const v of views) {
      if (!withCoords(v)) continue;
      const colors = colorsOf(v);
      const mk = L.marker([v.lat!, v.lng!], { icon: pinIcon(colors, BIG_PIN) });
      pinColors.set(mk, colors);
      mk.bindTooltip(tooltipHtml(v, dayShort), { direction: 'top', offset: [0, -BIG_PIN / 2] });
      mk.on('click', () => onOpen(v.storeCode));
      mk.on('mouseover', () => onHover(v.storeCode));
      mk.on('mouseout', () => onHover(null));
      markers.push(mk);
    }
    c.addLayers(markers);
    const key = views.map(v => v.storeCode).join(',');
    if (key !== fittedFor.current && markers.length) {
      fittedFor.current = key;
      map.fitBounds(L.latLngBounds(markers.map(m => m.getLatLng())).pad(0.08), { animate: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, views, colorsOf]);

  // hover highlight (outside the clusters, so it is always visible)
  useEffect(() => {
    if (!map) return;
    highlight.current?.remove();
    highlight.current = null;
    const v = hovered ? views.find(x => x.storeCode === hovered) : null;
    if (v && withCoords(v)) highlight.current = L.circleMarker([v.lat!, v.lng!], { radius: BIG_PIN / 2 + 5, color: '#2563eb', weight: 3, fillOpacity: 0.1, interactive: false }).addTo(map);
  }, [map, hovered, views]);

  // stores picked in the conflicts panel
  useEffect(() => {
    if (!map || !focusCodes.size) return;
    const pts = views.filter(v => focusCodes.has(v.storeCode) && withCoords(v)).map(v => L.latLng(v.lat!, v.lng!));
    if (pts.length) map.fitBounds(L.latLngBounds(pts).pad(0.4), { maxZoom: 15 });
  }, [map, focusCodes, views]);

  return (
    <div className="relative flex-1 min-h-0">
      <div ref={box} className="absolute inset-0" />
      <div className="absolute top-3 right-3 z-[500]">
        <button type="button" onClick={() => setLassoOn(o => !o)} aria-pressed={lassoOn}
          className={cn('h-9 px-3 inline-flex items-center gap-1.5 rounded-lg border text-[12.5px] font-semibold shadow cursor-pointer', lassoOn ? 'bg-brand-600 border-brand-600 text-brand-ink' : 'bg-ink-0 border-ink-200 text-ink-800 hover:border-brand-400')}>
          <Lasso size={14} /> {lassoOn ? t.mapv.lassoOn : t.mapv.lasso}
        </button>
      </div>
      <Legend items={legend} />
    </div>
  );
};

// ------------------------------------------------------------------------------------------------

const MiniMaps: React.FC<MapProps & { size: number }> = ({ size, ...props }) => {
  const { views, workingDays } = props;
  const { cols, h, pin } = MINI_SIZES[size] ?? MINI_SIZES[MINI_DEFAULT];
  // at most `cols` in a row; on a narrow screen fewer, so a map does not get thinner than MINI_MIN_WIDTH
  const gridColumns = `repeat(auto-fill, minmax(max(${MINI_MIN_WIDTH}px, calc((100% - ${(cols - 1) * MINI_GAP}px) / ${cols})), 1fr))`;
  const { t, f } = useRotaI18n();
  const maps = useRef<Map<Weekday, L.Map>>(new Map());
  const syncing = useRef(false);
  const register = (d: Weekday, m: L.Map | null) => {
    if (!m) { maps.current.delete(d); return; }
    maps.current.set(d, m);
    m.on('moveend', () => {
      if (syncing.current) return;
      syncing.current = true;
      for (const [d2, other] of maps.current) if (d2 !== d) other.setView(m.getCenter(), m.getZoom(), { animate: false });
      syncing.current = false;
    });
  };
  const bounds = useMemo(() => {
    const pts = views.filter(withCoords).map(v => L.latLng(v.lat!, v.lng!));
    return pts.length ? L.latLngBounds(pts).pad(0.05) : null;
  }, [views]);
  const days = ALL_WEEKDAYS.filter(d => workingDays.includes(d) || views.some(v => v.currentDays.includes(d)));
  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <p className="px-4 pt-2 text-[11.5px] text-ink-500">{t.mapv.dragHint}</p>
      <div className="grid p-3" style={{ gridTemplateColumns: gridColumns, gap: MINI_GAP }}>
        {days.map(d => (
          <MiniMap key={d} day={d} working={workingDays.includes(d)} {...props} bounds={bounds} register={register} height={h} pin={pin} />
        ))}
      </div>
      <StoreList {...props} />
      <p className="px-4 pb-3 text-[11px] text-ink-400">{f(t.mapv.list, { n: views.length })}</p>
    </div>
  );
};

const MiniMap: React.FC<MapProps & { day: Weekday; working: boolean; bounds: L.LatLngBounds | null; register: (d: Weekday, m: L.Map | null) => void; height: number; pin: number }> = ({
  day, working, views, colorsOf, onOpen, onHover, onMove, hovered, bounds, register, height, pin,
}) => {
  const { t, f, dayShort, m3 } = useRotaI18n();
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const [over, setOver] = useState(false);
  const list = useMemo(() => views.filter(v => v.currentDays.includes(day)), [views, day]);

  useEffect(() => {
    if (!box.current) return;
    const m = L.map(box.current, { zoomControl: false, attributionControl: false }).setView([40.4, 49.87], 9);
    L.tileLayer(TILE_URL, { maxZoom: 19 }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    setMap(m);
    register(day, m);
    return () => { register(day, null); m.remove(); setMap(null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useResize(box.current, map);
  // also when the maps are resized: show all the stores again at the new size
  useEffect(() => {
    if (!map || !bounds) return;
    map.invalidateSize({ pan: false });
    map.fitBounds(bounds, { animate: false });
  }, [map, bounds, height]);

  useEffect(() => {
    if (!map || !layer.current) return;
    layer.current.clearLayers();
    for (const v of list) {
      if (!withCoords(v)) continue;
      const hot = hovered === v.storeCode;
      const mk = L.marker([v.lat!, v.lng!], { icon: pinIcon(colorsOf(v, day), hot ? pin + 4 : pin, hot), zIndexOffset: hot ? 1000 : 0 });
      mk.bindTooltip(tooltipHtml(v, dayShort), { direction: 'top', offset: [0, -pin / 2] });
      mk.on('click', () => onOpen(v.storeCode));
      mk.on('mouseover', () => onHover(v.storeCode));
      mk.on('mouseout', () => onHover(null));
      mk.on('add', () => {
        const el = mk.getElement();
        if (!el) return;
        el.draggable = true;
        el.addEventListener('dragstart', e => {
          e.dataTransfer?.setData(DRAG_MIME, JSON.stringify({ code: v.storeCode, day }));
          e.dataTransfer?.setData('text/plain', v.storeCode);
        });
      });
      mk.addTo(layer.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, list, colorsOf, hovered, pin]);

  const vol = list.reduce((s, v) => s + onDay(v, day), 0);
  return (
    <div
      className={cn('rounded-xl border overflow-hidden bg-ink-0 flex flex-col', over ? 'border-brand-500 ring-2 ring-brand-300' : working ? 'border-ink-200' : 'border-dashed border-ink-300')}
      onDragOver={e => { if (e.dataTransfer.types.includes(DRAG_MIME)) { e.preventDefault(); setOver(true); } }}
      onDragLeave={() => setOver(false)}
      onDrop={e => {
        e.preventDefault();
        setOver(false);
        try {
          const data = JSON.parse(e.dataTransfer.getData(DRAG_MIME)) as { code: string; day: Weekday };
          if (data.day !== day) onMove([{ code: data.code, fromDay: data.day, toDay: day, addDay: e.altKey || e.shiftKey }]);
        } catch { /* not a store day */ }
      }}
    >
      <div className={cn('flex items-center justify-between px-2.5 py-1.5 text-[12px]', working ? 'bg-night-900 text-white' : 'bg-ink-200 text-ink-600')}>
        <span className="font-bold">{dayShort(day)}</span>
        <span className="tabular-nums opacity-80">{f(t.mapv.storesOnDay, { n: list.length })} · {m3(vol)} {t.units.m3}</span>
      </div>
      {/* PL/OPT styles .leaflet-container with height: 100%, so the size is set on a wrapper */}
      <div className="w-full" style={{ height }}><div ref={box} className="w-full h-full" /></div>
    </div>
  );
};

const LIST_LIMIT = 150;

const StoreList: React.FC<MapProps> = ({ views, parties, checker, hovered, onHover, onOpen, onMove }) => {
  const i18n = useRotaI18n();
  const { t, f, dayShort, m3 } = i18n;
  const [shown, setShown] = useState(LIST_LIMIT);
  const rows = views.slice(0, shown);
  return (
    <div className="mx-3 mb-2 rounded-xl border border-ink-200 bg-ink-0 overflow-x-auto">
      <table className="w-full text-[12.5px]">
        <thead className="text-[11.5px] text-ink-500 bg-ink-50">
          <tr>
            <th className="text-left px-2 py-1.5">{t.importer.fields.storeCode}</th>
            <th className="text-left px-2">{t.importer.fields.storeName}</th>
            <th className="text-left px-2">{t.filters.region}</th>
            <th className="text-left px-2">{t.filters.segment}</th>
            <th className="text-left px-2">{t.mapv.party}</th>
            <th className="text-left px-2">{t.mapv.days}</th>
            <th className="text-right px-2">{t.mapv.perDay}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(v => (
            <tr key={v.storeCode} onMouseEnter={() => onHover(v.storeCode)} onMouseLeave={() => onHover(null)}
              className={cn('border-t border-ink-100', hovered === v.storeCode && 'bg-brand-50')}>
              <td className="px-2 py-1 font-semibold text-ink-900"><button type="button" className="hover:underline cursor-pointer" onClick={() => onOpen(v.storeCode)}>{v.storeCode}</button></td>
              <td className="px-2 truncate max-w-48 text-ink-800">{v.storeName}</td>
              <td className="px-2 text-ink-600">{v.region}</td>
              <td className="px-2 text-ink-600">{v.segment}</td>
              <td className="px-2">
                <select value={v.currentParty} onChange={e => onMove([{ code: v.storeCode, party: e.target.value }])}
                  className="h-7 px-1 rounded-md border border-ink-200 bg-ink-0 text-[12px] text-ink-900 cursor-pointer max-w-44"
                  style={{ boxShadow: `inset 3px 0 0 ${partyColor(v.currentParty, parties)}` }}>
                  {parties.map(p => {
                    const reason = nameKey(p) === nameKey(v.currentParty) ? null : checker.checkParty(v.storeCode, p);
                    return <option key={p} value={p} disabled={reason !== null}>{p}{reason ? ` — ${checkText(reason, i18n)}` : ''}</option>;
                  })}
                </select>
              </td>
              <td className="px-2">
                <span className="inline-flex gap-1">
                  {v.currentDays.map(d => (
                    <span key={d} draggable
                      onDragStart={e => { e.dataTransfer.setData(DRAG_MIME, JSON.stringify({ code: v.storeCode, day: d })); e.dataTransfer.setData('text/plain', v.storeCode); }}
                      className="px-1.5 rounded text-[11px] font-bold cursor-grab" style={{ backgroundColor: DAY_COLORS[d], color: inkOn(DAY_COLORS[d]) }}>
                      {dayShort(d)}
                    </span>
                  ))}
                </span>
              </td>
              <td className="px-2 text-right tabular-nums text-ink-800">{v.shareCur ? v.currentDays.map(d => m3(onDay(v, d))).join(' / ') : m3(v.dailyVolume)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {views.length > shown && (
        <button type="button" onClick={() => setShown(s => s + LIST_LIMIT)} className="w-full py-2 text-[12px] font-semibold text-brand-700 hover:bg-ink-50 cursor-pointer">
          {f(t.mapv.showMore, { n: views.length - shown })}
        </button>
      )}
    </div>
  );
};
