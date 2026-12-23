/** Small colour helpers: route colours come as #hex or hsl(…) strings. */

export type Rgb = [number, number, number];

const cache = new Map<string, Rgb | null>();

/** #rgb, #rrggbb, rgb(…) and hsl(…) → [0–255, 0–255, 0–255] */
export function toRgb(color: string): Rgb | null {
  const hit = cache.get(color);
  if (hit !== undefined) return hit;
  const out = parse(color);
  if (cache.size > 500) cache.clear();
  cache.set(color, out);
  return out;
}

function parse(color: string): Rgb | null {
  const c = (color || '').trim();
  let m = /^#([0-9a-f]{3})$/i.exec(c);
  if (m) return m[1].split('').map(x => parseInt(x + x, 16)) as Rgb;
  m = /^#?([0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(c);
  if (m) { const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(c);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  m = /^hsla?\(\s*(-?[\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%/i.exec(c);
  if (m) {
    const h = ((Number(m[1]) % 360) + 360) % 360, s = Number(m[2]) / 100, l = Number(m[3]) / 100;
    const a = s * Math.min(l, 1 - l);
    const f = (n: number) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    return [f(0), f(8), f(4)];
  }
  return null;
}

/** WCAG relative luminance, 0 (black) … 1 (white) */
export function luminance([r, g, b]: Rgb): number {
  const lin = (c: number) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrast(a: Rgb, b: Rgb): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** Dark or white text, whichever reads better on the colour */
export function inkOnColor(color: string, darkInk = '#16212A'): string {
  const rgb = toRgb(color);
  if (!rgb) return darkInk;
  const dark = toRgb(darkInk) ?? [22, 33, 42];
  return contrast(rgb, dark as Rgb) >= contrast(rgb, [255, 255, 255]) ? darkInk : '#FFFFFF';
}

/** The colour with an alpha value, for canvas drawing */
export function withAlpha(color: string, alpha: number): string {
  const rgb = toRgb(color);
  return rgb ? `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})` : color;
}
