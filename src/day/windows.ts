/** Receiving windows of the stores («07:00 - 23:00», «7/24», «07:00 - 02:00») as the directory keeps them. */

export interface ReceivingWindow {
  /** minutes from midnight; `to` may pass 1440 when the store works after midnight */
  from: number;
  to: number;
}

/** null = no window known, or the store takes goods round the clock */
export function parseReceivingWindow(text?: string | null): ReceivingWindow | null {
  const s = (text ?? '').trim();
  if (!s || /^(7\s*\/\s*24|24\s*\/\s*7|24)$/i.test(s)) return null;
  const m = /(\d{1,2})[:.](\d{2})\s*[-–—]+\s*(\d{1,2})[:.](\d{2})/.exec(s);
  if (!m) return null;
  const from = Number(m[1]) * 60 + Number(m[2]);
  let to = Number(m[3]) * 60 + Number(m[4]);
  if (from >= 1440 || Number(m[2]) > 59 || Number(m[4]) > 59 || to > 1440) return null;
  if (to <= from) to += 1440;
  // a full day is the same as no window
  return to - from >= 1440 ? null : { from, to };
}

/** Minutes before opening (negative) or after closing (positive); 0 = inside the window or no window */
export function windowMiss(w: ReceivingWindow | null, arrive: number): number {
  if (!w) return 0;
  const day = ((arrive % 1440) + 1440) % 1440;
  // a window that runs past midnight also covers the first hours of the day
  if (day >= w.from && day <= w.to) return 0;
  if (day + 1440 <= w.to) return 0;
  return day < w.from ? day - w.from : day - w.to;
}
