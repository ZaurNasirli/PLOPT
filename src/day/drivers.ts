/** Drivers entered once are offered again (this browser only: names and phones never go to outside services). */
export interface Driver { name: string; phone: string }

const KEY = 'day_drivers_v1';

export function knownDrivers(): Driver[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v.filter(d => d && typeof d.name === 'string' && d.name.trim()).map(d => ({ name: d.name, phone: typeof d.phone === 'string' ? d.phone : '' })) : [];
  } catch { return []; }
}

export function rememberDriver(d: Driver) {
  const name = d.name.trim();
  if (!name) return;
  const rest = knownDrivers().filter(x => x.name.toLowerCase() !== name.toLowerCase());
  const phone = d.phone.trim() || knownDrivers().find(x => x.name.toLowerCase() === name.toLowerCase())?.phone || '';
  try { localStorage.setItem(KEY, JSON.stringify([{ name, phone }, ...rest].slice(0, 60))); } catch { /* storage unavailable */ }
}

/** digits only, as wa.me wants them; a local Azerbaijani number (0XX …) gets the country code */
export function phoneDigits(phone: string): string {
  let d = (phone || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 10 && d.startsWith('0')) d = `994${d.slice(1)}`;
  else if (d.length === 9 && /^(1|4|5|6|7|9)/.test(d)) d = `994${d}`;
  return d.length >= 9 ? d : '';
}
