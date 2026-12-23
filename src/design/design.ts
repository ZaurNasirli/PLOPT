/**
 * Look of the app («дизайн»): «Магистраль» (road signs) plus four alternatives, the classic one among them.
 * The choice is kept per browser; <html data-design="…"> switches the colours and fonts in CSS,
 * and the few layout differences read it through useDesign().
 */
import { useSyncExternalStore } from 'react';

export type DesignId = 'magistral' | 'classic' | 'night' | 'caspian' | 'vedomost';
export const DESIGNS: readonly DesignId[] = ['magistral', 'classic', 'night', 'caspian', 'vedomost'];
/** designs with the modules in a rail on the left and the plan summary above the list */
export const hasRail = (d: DesignId) => d === 'magistral' || d === 'caspian';

/** light or dark look a design opens in when it is picked (the sun/moon button still switches it) */
export const DESIGN_PREFERS_DARK: Record<DesignId, boolean> = { magistral: false, classic: true, night: true, caspian: false, vedomost: false };

/** colour chips shown next to each design in the picker: background, card, accent */
export const DESIGN_SWATCHES: Record<DesignId, [string, string, string]> = {
  magistral: ['#0B57A4', '#FFFFFF', '#FFC91F'],
  classic: ['#1B2130', '#232A3A', '#2B8AF0'],
  night: ['#0F1B2E', '#16253C', '#F0A63A'],
  caspian: ['#F2F4F5', '#FFFFFF', '#0B6B75'],
  vedomost: ['#1D2129', '#FFFFFF', '#A3173F'],
};

const STORAGE_KEY = 'app_design';

function readStored(): DesignId {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v && (DESIGNS as readonly string[]).includes(v)) return v as DesignId;
  } catch { /* storage unavailable */ }
  return 'magistral';
}

/** the look a person had before the app moved to «Магистраль» */
export interface LookBefore { design: DesignId; dark: boolean }
const MOVED_KEY = 'app_look_moved';
const BEFORE_KEY = 'app_look_before';

/** Once per browser the app opens in the new look; the previous one is kept for the card with the way back */
function moveOnce() {
  try {
    if (localStorage.getItem(MOVED_KEY)) return;
    localStorage.setItem(MOVED_KEY, '1');
    const theme = localStorage.getItem('app_theme');
    const saved = localStorage.getItem(STORAGE_KEY);
    // a new browser has nothing to go back to
    if (theme || saved) {
      const design = (DESIGNS as readonly string[]).includes(saved ?? '') ? saved as DesignId : 'classic';
      localStorage.setItem(BEFORE_KEY, JSON.stringify({ design, dark: theme ? theme === 'dark' : DESIGN_PREFERS_DARK[design] }));
    }
    localStorage.setItem(STORAGE_KEY, 'magistral');
    localStorage.setItem('app_theme', DESIGN_PREFERS_DARK.magistral ? 'dark' : 'light');
  } catch { /* storage unavailable */ }
}
moveOnce();

/** what the card offers to bring back; null when it has been answered */
export function lookBefore(): LookBefore | null {
  try {
    const v = JSON.parse(localStorage.getItem(BEFORE_KEY) || 'null');
    return v && (DESIGNS as readonly string[]).includes(v.design) ? { design: v.design, dark: Boolean(v.dark) } : null;
  } catch { return null; }
}
export function forgetLookBefore() { try { localStorage.removeItem(BEFORE_KEY); } catch { /* storage unavailable */ } }

let current: DesignId = readStored();
const listeners = new Set<() => void>();

function applyToDocument() {
  if (typeof document !== 'undefined') document.documentElement.dataset.design = current;
}
applyToDocument();

export function getDesign(): DesignId {
  return current;
}

export function setDesign(next: DesignId) {
  if (next === current) return;
  current = next;
  try { localStorage.setItem(STORAGE_KEY, next); } catch { /* storage unavailable */ }
  applyToDocument();
  listeners.forEach(l => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useDesign(): DesignId {
  return useSyncExternalStore(subscribe, getDesign, getDesign);
}

export interface MarkerTheme {
  depotFill: string;
  depotStroke: string;
  unassignedBg: string;
  unassignedBorder: string;
  unassignedText: string;
}

/** Map look of the depot and of stores without a route; undefined keeps the classic red depot and blue stores */
export function designMarkerTheme(design: DesignId, dark: boolean): MarkerTheme | undefined {
  switch (design) {
    case 'magistral': // the depot is a blue sign, a store without a truck a yellow one
      return dark
        ? { depotFill: '#6DB1F5', depotStroke: '#14181C', unassignedBg: '#FFC91F', unassignedBorder: '#14181C', unassignedText: '#14191E' }
        : { depotFill: '#0B57A4', depotStroke: '#FFFFFF', unassignedBg: '#FFC91F', unassignedBorder: '#14191E', unassignedText: '#14191E' };
    case 'night':
      return dark ? { depotFill: '#F0A63A', depotStroke: '#0F1B2E', unassignedBg: '#16253C', unassignedBorder: '#F0A63A', unassignedText: '#F0A63A' } : undefined;
    case 'caspian':
      return dark
        ? { depotFill: '#E6ECEF', depotStroke: '#111619', unassignedBg: '#182026', unassignedBorder: '#F0A63A', unassignedText: '#F0A63A' }
        : { depotFill: '#16212A', depotStroke: '#FFFFFF', unassignedBg: '#FFFFFF', unassignedBorder: '#B26A00', unassignedText: '#8A5300' };
    case 'vedomost':
      return dark
        ? { depotFill: '#E8EAEE', depotStroke: '#14161B', unassignedBg: '#1B1E25', unassignedBorder: '#E0466F', unassignedText: '#F5B8C9' }
        : { depotFill: '#1D2129', depotStroke: '#FFFFFF', unassignedBg: '#FFFFFF', unassignedBorder: '#A3173F', unassignedText: '#7E0F2F' };
    default:
      return undefined;
  }
}
