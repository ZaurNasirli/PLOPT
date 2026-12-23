/** Canvas drawings shared by the map and the road strip. */
import { contrast, inkOnColor, Rgb, toRgb, withAlpha } from '../lib/color';

/** A truck from above, nose to the right: the cab in front, the body filled as much as there is still on board */
export function drawTruck(g: CanvasRenderingContext2D, x: number, y: number, angle: number, color: string, board: number, scale = 1) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.scale(scale, scale);
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 5; g.shadowOffsetY = 1;
  g.fillStyle = '#FFFFFF';
  g.beginPath(); g.roundRect(-14, -6.5, 28.5, 13, 3); g.fill();
  g.shadowColor = 'transparent';
  g.fillStyle = withAlpha(color, 0.3);
  g.beginPath(); g.roundRect(-12.5, -5, 17, 10, 1.5); g.fill();
  if (board > 0.01) {
    g.fillStyle = color;
    g.beginPath(); g.roundRect(-12.5, -5, 17 * Math.min(1, board), 10, 1.5); g.fill();
  }
  // cab with the windscreen
  g.fillStyle = color;
  g.beginPath(); g.roundRect(6, -4.8, 7, 9.6, 2.2); g.fill();
  g.fillStyle = 'rgba(255,255,255,.85)';
  g.fillRect(9.2, -3.4, 1.8, 6.8);
  g.restore();
}

/** Text centred by its real glyph height: fonts keep different room above and below */
export function drawCentered(g: CanvasRenderingContext2D, s: string, x: number, y: number, px: number, color: string, font: string, weight = 800) {
  g.font = `${weight} ${px}px ${font}`;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  const m = g.measureText(s);
  g.fillStyle = color;
  g.fillText(s, x, y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
}

export function drawShield(g: CanvasRenderingContext2D, x: number, y: number, no: string, color: string, halo: string, font: string) {
  g.font = `800 11px ${font}`;
  const w = Math.max(17, g.measureText(no).width + 9);
  g.fillStyle = halo;
  g.beginPath(); g.roundRect(x - w / 2 - 1.5, y - 9.5, w + 3, 19, 6); g.fill();
  g.fillStyle = color;
  g.beginPath(); g.roundRect(x - w / 2, y - 8, w, 16, 4.5); g.fill();
  drawCentered(g, no, x, y, 11, inkOnColor(color), font);
}

const lifted = new Map<string, string>();

/** The route colour, lightened until it stands out on a dark ground (at least `min` : 1) */
export function liftOn(color: string, ground: string, min = 3.2): string {
  const key = `${color}|${ground}|${min}`;
  const hit = lifted.get(key);
  if (hit) return hit;
  const c = toRgb(color), bg = toRgb(ground);
  let out = color;
  if (c && bg) {
    let rgb: Rgb = c;
    for (let k = 0; k <= 20 && contrast(rgb, bg) < min; k++) rgb = c.map(v => Math.round(v + (255 - v) * (k / 20))) as Rgb;
    out = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
  }
  if (lifted.size > 400) lifted.clear();
  lifted.set(key, out);
  return out;
}
