/**
 * Route sheets: pick the trucks, write the drivers once, print A4 pages or send the route to a phone.
 * Nothing is sent by the app itself: WhatsApp opens with the text ready, the person presses «send».
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, MessageCircle, Printer, Share2, X } from 'lucide-react';
import type { Order, Route } from '../types';
import type { RoutingLimits } from '../services/routingService';
import type { Language } from '../i18n/types';
import { SUPPORTED_LANGUAGES } from '../i18n/types';
import { translate, useTranslation } from '../i18n/I18nContext';
import { useDirectory } from '../directory/directory';
import { WAREHOUSE_LOCATION } from '../mockData';
import { clock } from '../services/stopTimes';
import { dayText, Shield, useDayText } from '../day/parts';
import { knownDrivers, phoneDigits, rememberDriver } from '../day/drivers';
import { buildSheets, RouteSheet, sheetMessage } from './sheetData';
import { DriverSheet, LoadingSheet } from './Sheet';
import './sheets.css';

export interface DriverSheetsProps {
  routes: Route[];
  orders: Order[];
  limits: RoutingLimits;
  /** common departure, minutes from midnight */
  departure: number;
  /** start with this route only */
  only?: string | null;
  /** which pages open first */
  first?: 'driver' | 'depot';
  onUpdateRoute: (id: string, patch: Partial<Route>) => void;
  onClose: () => void;
}

const LANG_KEY = 'sheet_language';
const savedLanguage = (fallback: Language): Language => {
  try { const v = localStorage.getItem(LANG_KEY); if (v && SUPPORTED_LANGUAGES.some(l => l.code === v)) return v as Language; } catch { /* storage unavailable */ }
  return fallback;
};

export const DriverSheets: React.FC<DriverSheetsProps> = ({ routes, orders, limits, departure, only, first = 'driver', onUpdateRoute, onClose }) => {
  const { t, num, count } = useDayText();
  const { language } = useTranslation();
  const directory = useDirectory();
  const [lang, setLang] = useState<Language>(() => savedLanguage(language));
  const [kind, setKind] = useState<'driver' | 'depot'>(first);
  const [picked, setPicked] = useState<Set<string>>(() => new Set(only ? [only] : routes.map(r => r.id)));
  const [note, setNote] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const sheets = useMemo(() => buildSheets(routes, orders, limits, departure, WAREHOUSE_LOCATION, directory), [routes, orders, limits, departure, directory]);
  const x = useMemo(() => dayText(lang, (k, p) => translate(lang, k, p)), [lang]);
  const shown = sheets.filter(s => picked.has(s.id));
  const drivers = useMemo(() => knownDrivers(), [sheets]);

  const chooseLang = (l: Language) => { setLang(l); try { localStorage.setItem(LANG_KEY, l); } catch { /* storage unavailable */ } };
  const toggle = (id: string) => setPicked(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  useEffect(() => {
    document.body.classList.add('sheets-open');
    const before = document.activeElement as HTMLElement | null;
    rootRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => { document.body.classList.remove('sheets-open'); window.removeEventListener('keydown', onKey, true); before?.focus?.(); };
  }, [onClose]);
  useEffect(() => { if (!note) return; const id = setTimeout(() => setNote(null), 2200); return () => clearTimeout(id); }, [note]);

  const print = () => {
    // the title becomes the name of the PDF file
    const title = document.title;
    const day = shown[0]?.date;
    document.title = x.t('shFile', { d: day ? `${String(day.getDate()).padStart(2, '0')}.${String(day.getMonth() + 1).padStart(2, '0')}.${day.getFullYear()}` : '' }).trim();
    window.print();
    document.title = title;
  };
  const copy = async (s: RouteSheet) => {
    try { await navigator.clipboard.writeText(sheetMessage(s, x)); setNote(s.id); } catch { /* the browser forbids it */ }
  };
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function' && window.matchMedia?.('(pointer: coarse)').matches;
  const all = picked.size === sheets.length && sheets.length > 0;

  // the overlay must also be seen when a part of the page is on the whole screen
  const host = document.fullscreenElement ?? document.body;
  return createPortal(
    <div className="sheets-root" role="dialog" aria-modal="true" aria-label={t('daySheets')} ref={rootRef} tabIndex={-1} data-testid="sheets">
      <aside className="sheets-side">
        <header>
          <h1>{t('daySheets')}</h1>
          <button type="button" className="sheets-icon" onClick={onClose} aria-label={t('dayClose')} title={t('dayClose')}><X size={19} /></button>
        </header>
        <div className="sheets-choices">
          <span className="sheets-seg" role="group" aria-label={t('daySheets')}>
            <button type="button" aria-pressed={kind === 'driver'} onClick={() => setKind('driver')}>{t('shForDriver')}</button>
            <button type="button" aria-pressed={kind === 'depot'} onClick={() => setKind('depot')} id="sheets-depot">{t('shForDepot')}</button>
          </span>
          <span className="sheets-seg" role="group" aria-label={t('shLang')} title={t('shLang')}>
            {SUPPORTED_LANGUAGES.map(l => <button key={l.code} type="button" aria-pressed={lang === l.code} onClick={() => chooseLang(l.code)}>{l.code.toUpperCase()}</button>)}
          </span>
        </div>
        <label className="sheets-all"><input type="checkbox" checked={all} onChange={() => setPicked(all ? new Set() : new Set(sheets.map(s => s.id)))} />{t('shAll')}</label>
        <datalist id="sheet-drivers">{drivers.map(d => <option key={d.name} value={d.name}>{d.phone}</option>)}</datalist>
        <ul className="sheets-list" aria-label={t('shPick')}>
          {sheets.map(s => (
            <Row
              key={s.id} s={s} picked={picked.has(s.id)} onToggle={() => toggle(s.id)}
              meta={`${clock(s.depart)}, ${count('dayStores', s.stops.length)}, ${num(s.volume, 1)} ${t('unitM3')}`}
              onDriver={(name, phone) => { onUpdateRoute(s.id, { driverName: name || undefined, driverPhone: phone || undefined }); rememberDriver({ name, phone }); }}
              onCopy={() => void copy(s)} copied={note === s.id}
              whatsapp={() => `https://wa.me/${phoneDigits(s.phone)}?text=${encodeURIComponent(sheetMessage(s, x))}`}
              onShare={canShare ? () => { navigator.share({ text: sheetMessage(s, x) }).catch(() => {}); } : undefined}
            />
          ))}
        </ul>
        <p className="sheets-hint">{t('shDriversHint')}</p>
        <button type="button" className="sheets-print" onClick={print} disabled={shown.length === 0} id="sheets-print"><Printer size={18} />{t('shPrint')}{shown.length > 0 && <b>{shown.length}</b>}</button>
      </aside>
      <div className="sheets-paper">
        {shown.length === 0 && <p className="sheets-none">{t('shNothing')}</p>}
        {shown.map(s => (kind === 'driver' ? <DriverSheet key={s.id} s={s} x={x} depot={WAREHOUSE_LOCATION} /> : <LoadingSheet key={s.id} s={s} x={x} />))}
      </div>
    </div>,
    host,
  );
};

const Row: React.FC<{
  s: RouteSheet; picked: boolean; meta: string; onToggle: () => void; onDriver: (name: string, phone: string) => void;
  onCopy: () => void; copied: boolean; whatsapp: () => string; onShare?: () => void;
}> = ({ s, picked, meta, onToggle, onDriver, onCopy, copied, whatsapp, onShare }) => {
  const { t } = useDayText();
  const [name, setName] = useState(s.driver);
  const [phone, setPhone] = useState(s.phone);
  useEffect(() => { setName(s.driver); setPhone(s.phone); }, [s.driver, s.phone]);
  const save = () => { if (name.trim() !== s.driver || phone.trim() !== s.phone) onDriver(name.trim(), phone.trim()); };
  const enter = (e: React.KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') e.currentTarget.blur(); };
  return (
    <li className={picked ? 'is-picked' : undefined}>
      <label className="sheets-pick">
        <input type="checkbox" checked={picked} onChange={onToggle} />
        <Shield no={s.no} color={s.color} />
        <span><b>{s.direction}</b><small>{meta}</small></span>
      </label>
      <span className="sheets-acts">
        {onShare && <button type="button" className="sheets-icon" onClick={onShare} title={t('shShare')} aria-label={t('shShare')}><Share2 size={16} /></button>}
        <a className="sheets-icon" href={whatsapp()} target="_blank" rel="noopener noreferrer" title={t('shWhatsapp')} aria-label={t('shWhatsapp')}><MessageCircle size={17} /></a>
        <button type="button" className="sheets-icon" onClick={onCopy} title={copied ? t('shCopied') : t('shCopy')} aria-label={t('shCopy')}>{copied ? <Check size={16} strokeWidth={3} /> : <Copy size={16} />}</button>
      </span>
      <span className="sheets-driver">
        <input
          type="text" list="sheet-drivers" value={name} placeholder={t('dayDriver')} aria-label={`${t('dayDriver')} ${s.no}`} autoComplete="off" onKeyDown={enter} onBlur={save}
          onChange={e => {
            const v = e.target.value;
            setName(v);
            const known = knownDrivers().find(d => d.name === v);
            if (known) { setPhone(known.phone); onDriver(known.name, known.phone); }
          }}
        />
        <input type="tel" value={phone} placeholder={t('dayPhone')} aria-label={`${t('dayPhone')} ${s.no}`} onKeyDown={enter} onBlur={save} onChange={e => setPhone(e.target.value)} />
      </span>
    </li>
  );
};

export default DriverSheets;
