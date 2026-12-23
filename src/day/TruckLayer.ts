/**
 * The trucks on the map: a canvas over the tiles, redrawn while the day runs.
 * Two canvases: the still one (road lines ahead, stores, depot) changes with the view only; the moving one
 * (road already driven, served stores, trucks) is cheap enough to repaint on every frame.
 */
import L from 'leaflet';
import type { DayPlan, TruckDay, TruckState } from './sim';
import { truckStateAt } from './sim';
import { inkOnColor, withAlpha } from '../lib/color';
import { drawCentered, drawShield, drawTruck } from './glyph';

export interface TruckLayerTheme {
  /** line around the roads and marks, the colour of the map ground */
  halo: string;
  ink: string;
  paper: string;
  depot: string;
  depotInk: string;
  warn: string;
  font: string;
}

export interface LooseStore { lat: number; lng: number; name: string }

export type MapHit = { truck: string; stop: number | null; x: number; y: number } | null;

interface Line {
  truck: TruckDay;
  xs: Float64Array;
  ys: Float64Array;
  kms: Float64Array;
  /** screen place of every stop */
  sx: number[];
  sy: number[];
  minX: number; minY: number; maxX: number; maxY: number;
}

interface LeafletInternals { _getNewPixelOrigin(center: L.LatLng, zoom: number): L.Point }

const PAD = 0.15;

export class TruckLayer extends L.Layer {
  private plan: DayPlan;
  private theme: TruckLayerTheme;
  private depot: { lat: number; lng: number };
  private loose: LooseStore[] = [];
  private focus: string | null = null;
  private hover: string | null = null;
  private t = 0;
  private box?: HTMLDivElement;
  private still?: HTMLCanvasElement;
  private moving?: HTMLCanvasElement;
  private lines: Line[] = [];
  private looseXY: [number, number][] = [];
  private depotXY: [number, number] = [0, 0];
  private origin = L.point(0, 0);
  private size = L.point(0, 0);
  private center = L.latLng(0, 0);
  private zoom = 0;
  private raf = 0;
  private stillDirty = true;
  private dpr = 1;
  private places = new Map<string, { x: number; y: number; state: TruckState }>();

  constructor(plan: DayPlan, depot: { lat: number; lng: number }, theme: TruckLayerTheme) {
    super();
    this.plan = plan;
    this.depot = depot;
    this.theme = theme;
  }

  onAdd(map: L.Map): this {
    this.box = L.DomUtil.create('div', 'leaflet-zoom-animated day-trucks') as HTMLDivElement;
    this.box.style.pointerEvents = 'none';
    this.still = L.DomUtil.create('canvas', '', this.box) as HTMLCanvasElement;
    this.moving = L.DomUtil.create('canvas', '', this.box) as HTMLCanvasElement;
    for (const c of [this.still, this.moving]) { c.style.position = 'absolute'; c.style.left = '0'; c.style.top = '0'; }
    (this.getPane() ?? map.getPanes().overlayPane).appendChild(this.box);
    this.project();
    this.place();
    return this;
  }

  onRemove(): this {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.box?.remove();
    this.box = this.still = this.moving = undefined;
    return this;
  }

  getEvents(): { [name: string]: L.LeafletEventHandlerFn } {
    return {
      viewreset: () => { this.project(); this.place(); },
      zoomend: () => { this.project(); this.place(); },
      zoom: () => this.follow(this._map.getCenter(), this._map.getZoom()),
      zoomanim: e => { const z = e as L.ZoomAnimEvent; this.follow(z.center, z.zoom); },
      moveend: () => this.place(),
      // keep the picture under the hand while the map is dragged far
      move: () => { if (!this.covers()) this.place(); },
      resize: () => this.place(),
    };
  }

  // --- data ------------------------------------------------------------------------------------------------

  setPlan(plan: DayPlan) { this.plan = plan; if (this._map) { this.project(); this.stillDirty = true; this.repaint(); } }
  setTheme(theme: TruckLayerTheme) { this.theme = theme; this.stillDirty = true; this.repaint(); }
  setLoose(loose: LooseStore[]) { this.loose = loose; if (this._map) { this.project(); this.stillDirty = true; this.repaint(); } }
  setFocus(id: string | null) { if (id !== this.focus) { this.focus = id; this.stillDirty = true; this.repaint(); } }
  setHover(id: string | null) { if (id !== this.hover) { this.hover = id; this.stillDirty = true; this.repaint(); } }
  setTime(t: number) { this.t = t; this.repaint(); }

  /** Truck, stop or road under the pointer (container pixels) */
  hit(p: L.Point): MapHit {
    if (!this._map) return null;
    const q = this._map.containerPointToLayerPoint(p);
    let best: MapHit = null, bestD = 20 * 20;
    for (const [id, pl] of this.places) {
      if (this.focus && id !== this.focus) continue;
      const dd = (pl.x - q.x) ** 2 + (pl.y - q.y) ** 2;
      if (dd < bestD) { bestD = dd; best = { truck: id, stop: null, x: p.x, y: p.y }; }
    }
    if (best) return best;
    bestD = 11 * 11;
    for (const l of this.lines) {
      if (this.focus && l.truck.id !== this.focus) continue;
      for (let i = 0; i < l.sx.length; i++) {
        const dd = (l.sx[i] - q.x) ** 2 + (l.sy[i] - q.y) ** 2;
        if (dd < bestD) { bestD = dd; best = { truck: l.truck.id, stop: i, x: p.x, y: p.y }; }
      }
    }
    if (best) return best;
    bestD = 7 * 7;
    for (const l of this.lines) {
      if (this.focus && l.truck.id !== this.focus) continue;
      if (q.x < l.minX - 8 || q.x > l.maxX + 8 || q.y < l.minY - 8 || q.y > l.maxY + 8) continue;
      for (let i = 1; i < l.xs.length; i++) {
        const dx = l.xs[i] - l.xs[i - 1], dy = l.ys[i] - l.ys[i - 1];
        const len2 = dx * dx + dy * dy;
        const u = len2 > 0 ? Math.min(1, Math.max(0, ((q.x - l.xs[i - 1]) * dx + (q.y - l.ys[i - 1]) * dy) / len2)) : 0;
        const dd = (l.xs[i - 1] + u * dx - q.x) ** 2 + (l.ys[i - 1] + u * dy - q.y) ** 2;
        if (dd < bestD) { bestD = dd; best = { truck: l.truck.id, stop: null, x: p.x, y: p.y }; }
      }
    }
    return best;
  }

  // --- view ------------------------------------------------------------------------------------------------

  private project() {
    const map = this._map;
    if (!map) return;
    const pt = (lat: number, lng: number) => map.latLngToLayerPoint([lat, lng]);
    this.lines = this.plan.trucks.map(truck => {
      const xs: number[] = [], ys: number[] = [], kms: number[] = [];
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      truck.path.forEach((p, i) => {
        const q = pt(p[0], p[1]);
        const lastOne = i === truck.path.length - 1;
        const k = xs.length - 1;
        // points closer than a pixel and a half add nothing to the picture
        if (k >= 0 && !lastOne && (q.x - xs[k]) ** 2 + (q.y - ys[k]) ** 2 < 2.2) return;
        xs.push(q.x); ys.push(q.y); kms.push(truck.cum[i]);
        if (q.x < minX) minX = q.x; if (q.x > maxX) maxX = q.x;
        if (q.y < minY) minY = q.y; if (q.y > maxY) maxY = q.y;
      });
      const st = truck.stops.map(s => pt(s.lat, s.lng));
      return { truck, xs: Float64Array.from(xs), ys: Float64Array.from(ys), kms: Float64Array.from(kms), sx: st.map(p => p.x), sy: st.map(p => p.y), minX, minY, maxX, maxY };
    });
    this.looseXY = this.loose.map(s => { const p = pt(s.lat, s.lng); return [p.x, p.y]; });
    const d = pt(this.depot.lat, this.depot.lng);
    this.depotXY = [d.x, d.y];
  }

  private covers(): boolean {
    const size = this._map.getSize();
    const min = this._map.containerPointToLayerPoint([0, 0]);
    return min.x >= this.origin.x && min.y >= this.origin.y && min.x + size.x <= this.origin.x + this.size.x && min.y + size.y <= this.origin.y + this.size.y;
  }

  private place() {
    const map = this._map;
    if (!map || !this.box || !this.still || !this.moving) return;
    const size = map.getSize();
    this.origin = map.containerPointToLayerPoint(size.multiplyBy(-PAD)).round();
    this.size = size.multiplyBy(1 + PAD * 2).round();
    this.center = map.getCenter();
    this.zoom = map.getZoom();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    L.DomUtil.setTransform(this.box, this.origin, 1);
    for (const c of [this.still, this.moving]) {
      const w = Math.round(this.size.x * this.dpr), h = Math.round(this.size.y * this.dpr);
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; c.style.width = `${this.size.x}px`; c.style.height = `${this.size.y}px`; }
    }
    this.stillDirty = true;
    this.draw();
  }

  /** While the zoom is animated the ready picture is stretched together with the tiles */
  private follow(center: L.LatLng, zoom: number) {
    const map = this._map;
    if (!map || !this.box) return;
    const scale = map.getZoomScale(zoom, this.zoom);
    const half = map.getSize().multiplyBy(0.5 + PAD);
    const at = map.project(this.center, zoom);
    const offset = half.multiplyBy(-scale).add(at).subtract((map as unknown as LeafletInternals)._getNewPixelOrigin(center, zoom));
    L.DomUtil.setTransform(this.box, offset, scale);
  }

  private repaint() {
    if (!this._map || this.raf) return;
    this.raf = requestAnimationFrame(() => { this.raf = 0; this.draw(); });
  }

  // --- drawing ---------------------------------------------------------------------------------------------

  private open(c: HTMLCanvasElement): CanvasRenderingContext2D | null {
    const g = c.getContext('2d');
    if (!g) return null;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.setTransform(this.dpr, 0, 0, this.dpr, -this.origin.x * this.dpr, -this.origin.y * this.dpr);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    return g;
  }

  private draw() {
    if (!this.still || !this.moving) return;
    if (this.stillDirty) { this.drawStill(); this.stillDirty = false; }
    this.drawMoving();
  }

  private inView(l: Line) {
    return l.maxX >= this.origin.x && l.minX <= this.origin.x + this.size.x && l.maxY >= this.origin.y && l.minY <= this.origin.y + this.size.y;
  }

  /** the line between two km marks */
  private trace(g: CanvasRenderingContext2D, l: Line, a: number, b: number): [number, number] {
    const { xs, ys, kms } = l;
    const n = kms.length;
    const [x0, y0] = this.at(l, a);
    g.beginPath();
    g.moveTo(x0, y0);
    let i = this.seg(kms, a) + 1;
    for (; i < n && kms[i] < b; i++) g.lineTo(xs[i], ys[i]);
    const end = this.at(l, b);
    g.lineTo(end[0], end[1]);
    return end;
  }

  private seg(kms: Float64Array, km: number): number {
    let lo = 0, hi = Math.max(0, kms.length - 2);
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (kms[m] <= km) lo = m; else hi = m - 1; }
    return lo;
  }

  private at(l: Line, km: number): [number, number] {
    const { xs, ys, kms } = l;
    if (kms.length < 2) return [xs[0] ?? 0, ys[0] ?? 0];
    const i = this.seg(kms, km);
    const len = kms[i + 1] - kms[i];
    const u = len > 0 ? Math.min(1, Math.max(0, (km - kms[i]) / len)) : 0;
    return [xs[i] + (xs[i + 1] - xs[i]) * u, ys[i] + (ys[i + 1] - ys[i]) * u];
  }

  private drawStill() {
    const g = this.open(this.still!);
    if (!g) return;
    const { halo, paper, warn } = this.theme;
    const lit = this.focus ?? this.hover;

    for (const p of this.looseXY) {
      g.beginPath(); g.arc(p[0], p[1], 4.5, 0, 7); g.fillStyle = paper; g.fill();
      g.lineWidth = 2; g.strokeStyle = this.theme.ink; g.stroke();
    }

    const order = lit ? [...this.lines].sort((a, b) => Number(a.truck.id === lit) - Number(b.truck.id === lit)) : this.lines;
    for (const l of order) {
      if (!this.inView(l)) continue;
      const on = l.truck.id === lit;
      if (this.focus && !on) continue;
      g.globalAlpha = lit && !on ? 0.28 : 1;
      this.trace(g, l, 0, l.truck.lineKm);
      g.strokeStyle = halo; g.lineWidth = on ? 8 : 5.5; g.globalAlpha *= 0.85; g.stroke();
      g.globalAlpha = lit && !on ? 0.28 : 1;
      // the road ahead is a lane marking: dashes in the colour of the route
      g.setLineDash(on ? [10, 8] : [7, 7]);
      g.strokeStyle = l.truck.color; g.lineWidth = on ? 3.5 : 2.4; g.stroke();
      g.setLineDash([]);
    }
    for (const l of order) {
      if (!this.inView(l)) continue;
      const on = l.truck.id === lit;
      if (this.focus && !on) continue;
      g.globalAlpha = lit && !on ? 0.28 : 1;
      l.truck.stops.forEach((s, i) => {
        const r = on ? 8.5 : 4.2;
        g.beginPath(); g.arc(l.sx[i], l.sy[i], r + 1.6, 0, 7); g.fillStyle = halo; g.fill();
        g.beginPath(); g.arc(l.sx[i], l.sy[i], r, 0, 7); g.fillStyle = paper; g.fill();
        g.lineWidth = on ? 2.4 : 2; g.strokeStyle = s.miss !== 0 ? warn : l.truck.color; g.stroke();
        if (on) drawCentered(g, String(i + 1), l.sx[i], l.sy[i], 10, this.theme.ink, this.theme.font);
      });
    }
    g.globalAlpha = 1;
    this.drawDepot(g);
  }

  private drawMoving() {
    const g = this.open(this.moving!);
    if (!g) return;
    this.places.clear();
    const lit = this.focus ?? this.hover;
    const trucks: { l: Line; state: TruckState; x: number; y: number; a: number }[] = [];
    for (const l of this.lines) {
      const on = l.truck.id === lit;
      if (this.focus && !on) continue;
      const state = truckStateAt(l.truck, this.t);
      const [x, y] = this.at(l, state.at);
      this.places.set(l.truck.id, { x, y, state });
      if (!this.inView(l)) continue;
      g.globalAlpha = lit && !on ? 0.28 : 1;
      if (state.at > 0) {
        this.trace(g, l, 0, state.at);
        g.strokeStyle = l.truck.color; g.lineWidth = on ? 6 : 4; g.stroke();
      }
      for (let i = 0; i < state.served; i++) {
        const r = on ? 8.5 : 4.2;
        g.beginPath(); g.arc(l.sx[i], l.sy[i], r, 0, 7); g.fillStyle = l.truck.color; g.fill();
        g.lineWidth = 1.6; g.strokeStyle = this.theme.halo; g.stroke();
        if (on) drawCentered(g, String(i + 1), l.sx[i], l.sy[i], 10, inkOnColor(l.truck.color), this.theme.font);
      }
      // direction: a short look ahead keeps the turn smooth
      const [ax, ay] = this.at(l, Math.max(0, state.at - 0.04));
      const [bx, by] = this.at(l, Math.min(l.truck.lineKm, state.at + 0.06));
      trucks.push({ l, state, x, y, a: Math.atan2(by - ay, bx - ax) });
    }
    for (const { l, state, x, y, a } of trucks) {
      // waiting and returned trucks stand inside the depot
      if ((state.phase === 'depot' || state.phase === 'done') && l.truck.id !== lit) continue;
      g.globalAlpha = lit && l.truck.id !== lit ? 0.35 : 1;
      if (state.phase === 'unload') {
        g.beginPath(); g.arc(x, y, 17, 0, Math.PI * 2);
        g.lineWidth = 4; g.strokeStyle = withAlpha(l.truck.color, 0.28); g.stroke();
        g.beginPath(); g.arc(x, y, 17, -Math.PI / 2, -Math.PI / 2 + state.progress * Math.PI * 2);
        g.strokeStyle = l.truck.color; g.stroke();
      }
      drawTruck(g, x, y, a, l.truck.color, state.board);
      drawShield(g, x, y - 22, l.truck.no, l.truck.color, this.theme.halo, this.theme.font);
    }
    g.globalAlpha = 1;
  }

  private drawDepot(g: CanvasRenderingContext2D) {
    const [x, y] = this.depotXY;
    g.fillStyle = this.theme.halo;
    g.beginPath(); g.roundRect(x - 14, y - 14, 28, 28, 8); g.fill();
    g.fillStyle = this.theme.depot;
    g.beginPath(); g.roundRect(x - 12, y - 12, 24, 24, 6); g.fill();
    g.strokeStyle = this.theme.depotInk; g.lineWidth = 1.8; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(x - 7, y + 6.5); g.lineTo(x - 7, y - 2); g.lineTo(x, y - 6.5); g.lineTo(x + 7, y - 2); g.lineTo(x + 7, y + 6.5); g.stroke();
    g.beginPath(); g.moveTo(x - 3.4, y + 6.5); g.lineTo(x - 3.4, y + 1); g.lineTo(x + 3.4, y + 1); g.lineTo(x + 3.4, y + 6.5); g.stroke();
  }
}
