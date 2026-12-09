/**
 * Look of the app («дизайн»): the classic one plus three alternatives.
 * The choice is kept per browser; <html data-design="…"> switches the colours and fonts in CSS,
 * and the few layout differences read it through useDesign().
 */
import { useSyncExternalStore } from 'react';

export type DesignId = 'classic' | 'night' | 'caspian' | 'vedomost';
export const DESIGNS: readonly DesignId[] = ['classic', 'night', 'caspian', 'vedomost'];

/** light or dark look a design opens in when it is picked (the sun/moon button still switches it) */
export const DESIGN_PREFERS_DARK: Record<DesignId, boolean> = { classic: true, night: true, caspian: false, vedomost: false };

/** colour chips shown next to each design in the picker: background, card, accent */
export const DESIGN_SWATCHES: Record<DesignId, [string, string, string]> = {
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
  return 'classic';
}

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
