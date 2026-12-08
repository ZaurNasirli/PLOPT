/**
 * Proqnoz: real orders of the last weeks → next week's orders per store, openings and closures,
 * the real split of a week between the order days; the result can be sent to Ritm.
 */
import React, { useMemo, useRef, useState } from 'react';
import { ArrowRightLeft, Download, FileSpreadsheet, Search, Settings2, Sparkles, Trash2, Upload } from 'lucide-react';
import { cn } from '../lib/utils';
import { useTranslation } from '../i18n/I18nContext';
import { useRotaI18n } from '../rota/i18n';
import { ALL_WEEKDAYS } from '../rota/types';
import { scheduleShares } from '../rota/core/rhythm';
import { applyIncoming, directoryStore, findConflicts, findRecord, IncomingStore, resolvedKey } from '../directory/directory';
import { askDirectoryConflicts } from '../directory/ConflictDialog';
import { addDays, analyze, Analysis, fmtDate, Measure, MEASURES, METHODS, mondayOf, StoreStatus } from './engine';
import { autoDetectOrderMapping, buildOrders, missingOrderFields, OrderMapping, OrdersSheet, readOrdersWorkbook, ORDER_FIELDS } from './ordersImport';
import { forecastStore, useForecastState } from './store';
import { generateDemoOrders } from './demo';
import { dmy, exportForecast } from './exportXlsx';
import { RhythmChart, WeeksChart, WeekPoint } from './components/Charts';
import { MappingDialog } from './components/MappingDialog';
import { TransferDialog } from './components/TransferDialog';
import { StoreDetail } from './components/StoreDetail';
import { StatusBadge } from './components/StatusBadge';
import './forecast.css';

type SortKey = 'forecast' | 'change' | 'code';
const btn = 'h-9 px-3 inline-flex items-center gap-1.5 rounded-lg border text-[13px] font-semibold hover:bg-muted cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';


/** Last weeks as a thin pencil line, the forecast as a garnet dot at the end */
const Spark: React.FC<{ values: Array<number | null>; forecast: number | null }> = ({ values, forecast }) => {
  const pts = [...values, forecast];
  const nums = pts.filter((v): v is number => v !== null);
  if (nums.length < 2) return <span className="text-muted-foreground">—</span>;
  const W = 92, H = 22, pad = 3;
  const lo = Math.min(...nums), hi = Math.max(...nums), span = hi - lo || 1;
  const xy = (v: number, i: number) => [pad + (i * (W - 2 * pad)) / (pts.length - 1), H - pad - ((v - lo) / span) * (H - 2 * pad)] as const;
  const hist = values.map((v, i) => (v === null ? null : xy(v, i))).filter((p): p is readonly [number, number] => p !== null);
  const lastHist = hist[hist.length - 1];
  const f = forecast === null ? null : xy(forecast, pts.length - 1);
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" className="block">
      {hist.length > 1 && <polyline points={hist.map(p => p.join(',')).join(' ')} fill="none" stroke="var(--fc-fact)" strokeWidth="1.5" strokeLinejoin="round" />}
      {hist.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="1.6" fill="var(--fc-fact)" />)}
      {f && lastHist && <line x1={lastHist[0]} y1={lastHist[1]} x2={f[0]} y2={f[1]} stroke="var(--fc-forecast)" strokeWidth="1.5" strokeDasharray="2 2" />}
      {f && <circle cx={f[0]} cy={f[1]} r="2.6" fill="var(--fc-forecast)" />}
    </svg>
  );
};

const SideBlock: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section>
    <h2 className="font-display text-[14px] font-semibold mb-2">{title}</h2>
    {children}
  </section>
);


const ForecastPage: React.FC<{ onOpenRitm?: () => void }> = ({ onOpenRitm }) => {
  const { t } = useTranslation();
  const { dayShort, m3, int, pct, num } = useRotaI18n();
  const { data, options, saveError } = useForecastState();
  const [mapping, setMapping] = useState<{ sheet: OrdersSheet; initial: OrderMapping } | null>(null);
  const lastSheet = useRef<OrdersSheet | null>(null);
  const [toast, setToast] = useState<{ text: string; action?: { label: string; run: () => void } } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [busy, setBusy] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [draftOpts, setDraftOpts] = useState(options);
  const [showTransfer, setShowTransfer] = useState(false);
  const [measurePick, setMeasurePick] = useState<Measure | null>(null);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState<StoreStatus | 'all'>('all');
  const [sort, setSort] = useState<SortKey>('forecast');
  const [openCode, setOpenCode] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const flash = (text: string, action?: { label: string; run: () => void }) => {
    setToast({ text, action });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), action ? 8000 : 4500);
  };

  const analysis: Analysis | null = useMemo(() => {
    if (!data?.rows.length) return null;
    try { return analyze(data.rows, options); } catch { return null; }
  }, [data, options]);
  const measure: Measure = analysis ? (measurePick && analysis.measures[measurePick] ? measurePick : analysis.mainMeasure) : 'volume';
  const fmt = (m: Measure, v: number) => (m === 'volume' ? m3(v) : int(v));
  const unit = (m: Measure) => t(`fcUnit_${m}`);

  // ------------------------------------------------------------------ import
  const finishImport = async (sheet: OrdersSheet, m: OrderMapping) => {
    const res = buildOrders(sheet, m);
    if (!res.rows.length) { flash(t('fcNoRows')); return; }
    // the store directory decides names / regions / formats when the file disagrees with it
    const seen = new Map<string, IncomingStore>();
    for (const r of res.rows) {
      const s = seen.get(r.code) ?? { code: r.code };
      if (r.name) s.name = r.name;
      if (r.region) s.region = r.region;
      if (r.format) s.format = r.format;
      seen.set(r.code, s);
    }
    const incoming = [...seen.values()];
    const dir = directoryStore.get();
    const conflicts = findConflicts(dir, incoming);
    const newCount = incoming.filter(s => !findRecord(dir, s.code, s.name)).length;
    const resolution = await askDirectoryConflicts(conflicts, `Proqnoz · ${sheet.fileName}`, newCount);
    const resolved = applyIncoming(incoming, resolution);
    const rows = res.rows.map(r => {
      const rec = resolved.get(resolvedKey(r.code, r.name));
      return rec ? { ...r, name: rec.name || r.name, region: rec.region || r.region, format: rec.format || r.format } : r;
    });
    forecastStore.setData({ fileName: sheet.fileName, importedAt: new Date().toISOString(), isDemo: false, rows, headers: res.headers, skipped: res.skipped });
    setMeasurePick(null);
    const sk = res.skipped;
    if (sk.noDate + sk.noCode + sk.noValue + sk.negative > 0) {
      flash(`${t('fcSkipped', sk)}${res.badDateExample ? ` · ${t('fcBadDate', { value: res.badDateExample })}` : ''}`);
    }
  };

  const onFile = async (file: File) => {
    setBusy(true);
    try {
      const sheet = readOrdersWorkbook(await file.arrayBuffer(), file.name);
      lastSheet.current = sheet;
      const m = autoDetectOrderMapping(sheet.headers);
      if (missingOrderFields(m).length) setMapping({ sheet, initial: m });
      else await finishImport(sheet, m);
    } catch (e) {
      flash(t('fcReadError', { error: e instanceof Error ? e.message : String(e) }));
    } finally {
      setBusy(false);
    }
  };

  const loadDemo = () => {
    const start = addDays(mondayOf(fmtDate(new Date())), -28);
    const { rows } = generateDemoOrders({ start, weeks: 4, stores: 140, openingsPerWeek: 2, closures: 3 });
    forecastStore.setData({ fileName: t('fcDemoName'), importedAt: new Date().toISOString(), isDemo: true, rows, headers: {}, skipped: { noDate: 0, noCode: 0, noValue: 0, negative: 0 } });
    setMeasurePick(null);
  };

  // ------------------------------------------------------------------ derived views
  const weekData: WeekPoint[] = useMemo(() => {
    if (!analysis) return [];
    const pts: WeekPoint[] = analysis.weeks.map(w => ({
      label: dmy(w.start).slice(0, 5), title: `${dmy(w.start)} – ${dmy(addDays(w.start, 6))}`,
      fact: w.totals[measure], forecast: null, err: null, partial: !w.complete,
    }));
    const f = analysis.totals.forecast[measure], lo = analysis.totals.low[measure], hi = analysis.totals.high[measure];
    pts.push({
      label: dmy(analysis.targetWeek).slice(0, 5), title: `${dmy(analysis.targetWeek)} – ${dmy(addDays(analysis.targetWeek, 6))}`,
      fact: null, forecast: f, err: [f - lo, hi - f], partial: false, rangeText: t('fcRange', { low: fmt(measure, lo), high: fmt(measure, hi) }),
    });
    return pts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analysis, measure, t]);

  const dayData = useMemo(() => {
    if (!analysis) return [];
    const even = new Array(7).fill(0), rhythm = new Array(7).fill(0);
    for (const s of analysis.stores) {
      if (s.status === 'closed' || !s.orderDays.length) continue;
      const f = s.forecast[measure];
      const sh = scheduleShares(s.profile, s.orderDays, analysis.rhythm.direction);
      for (const d of s.orderDays) { even[d] += f / s.orderDays.length; rhythm[d] += f * sh[d]; }
    }
    return ALL_WEEKDAYS.map((d, i) => ({ label: dayShort(d), even: even[i], rhythm: rhythm[i] })).filter(x => x.even > 0 || x.rhythm > 0);
  }, [analysis, measure, dayShort]);

  const heroInsights = useMemo(() => {
    if (!analysis) return [] as string[];
    const out: string[] = [];
    const f = analysis.totals.forecast[measure];
    const last = [...analysis.weeks].reverse().find(w => w.complete);
    if (last && last.totals[measure] > 0) {
      const d = (f - last.totals[measure]) / last.totals[measure] * 100;
      out.push(Math.abs(d) < 0.05 ? t('fcHeroSame') : t(d > 0 ? 'fcHeroMore' : 'fcHeroLess', { pct: pct(Math.abs(d)) }));
    }
    const total = dayData.reduce((acc, x) => acc + x.rhythm, 0);
    if (total > 0 && dayData.length >= 3) {
      const top = [...dayData].sort((x, y) => y.rhythm - x.rhythm).slice(0, 2);
      out.push(t('fcHeroTopDays', { days: top.map(x => x.label).join(' + '), pct: pct((top[0].rhythm + top[1].rhythm) / total * 100) }));
    }
    if (analysis.openings.total > 0) out.push(t('fcHeroNew', { n: analysis.openings.total }));
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analysis, measure, dayData, t]);

  // all seven days, with the share of the week; the two biggest days are marked
  const dayTiles = useMemo(() => {
    const total = dayData.reduce((acc, x) => acc + x.rhythm, 0);
    if (!analysis || total <= 0) return [];
    const byLabel = new Map(dayData.map(x => [x.label, x]));
    const tiles = ALL_WEEKDAYS.map(d => {
      const x = byLabel.get(dayShort(d));
      return { label: dayShort(d), rhythm: x?.rhythm ?? 0, even: x?.even ?? 0, share: ((x?.rhythm ?? 0) / total) * 100, top: false };
    });
    [...tiles].sort((p, r) => r.rhythm - p.rhythm).slice(0, 2).forEach(x => { if (x.rhythm > 0) x.top = true; });
    return tiles;
  }, [analysis, dayData, dayShort]);
  const dayMaxShare = Math.max(1, ...dayTiles.map(d => d.share));

  const openList = useMemo(() => (analysis ? [
    ...analysis.stores.filter(x => x.openedWeek).map(x => ({ s: x, kind: 'new' as const, date: x.firstDate })),
    ...analysis.stores.filter(x => x.status === 'closed').map(x => ({ s: x, kind: 'closed' as const, date: x.lastDate })),
  ].sort((p, r) => r.date.localeCompare(p.date)) : []), [analysis]);

  const counts = useMemo(() => {
    const c: Record<StoreStatus | 'all', number> = { all: 0, active: 0, new: 0, silent: 0, closed: 0 };
    for (const s of analysis?.stores ?? []) { c.all++; c[s.status]++; }
    return c;
  }, [analysis]);

  const lastIdx = useMemo(() => {
    if (!analysis) return -1;
    for (let i = analysis.weeks.length - 1; i >= 0; i--) if (analysis.weeks[i].complete) return i;
    return -1;
  }, [analysis]);
  const shownWeeks = useMemo(() => (analysis ? analysis.weeks.map((w, i) => ({ w, i })).filter(x => x.w.complete).slice(-4) : []), [analysis]);

  const rows = useMemo(() => {
    if (!analysis) return [];
    const s = q.trim().toLowerCase();
    const list = analysis.stores
      .filter(x => statusFilter === 'all' || x.status === statusFilter)
      .filter(x => !s || x.code.toLowerCase().includes(s) || x.name.toLowerCase().includes(s))
      .map(x => {
        const last = lastIdx >= 0 ? x.weekly[measure][lastIdx] : null;
        const change = last !== null && last > 0 && x.status !== 'closed' ? (x.forecast[measure] - last) / last : null;
        return { x, change };
      });
    if (sort === 'forecast') list.sort((p, r) => r.x.forecast[measure] - p.x.forecast[measure]);
    else if (sort === 'change') list.sort((p, r) => Math.abs(r.change ?? 0) - Math.abs(p.change ?? 0));
    else list.sort((p, r) => p.x.code.localeCompare(r.x.code));
    return list;
  }, [analysis, q, statusFilter, sort, measure, lastIdx]);
  const [limit, setLimit] = useState(200);

  const open = analysis?.stores.find(s => s.code === openCode) ?? null;
  const completeWeeks = analysis ? analysis.weeks.filter(w => w.complete).length : 0;
  const method = analysis?.method;
  const accuracy = analysis && method && analysis.backtest[method] !== null ? Math.max(0, 100 - (analysis.backtest[method] as number)) : null;
  const example = analysis ? scheduleShares(analysis.rhythm.chain, [0, 3], analysis.rhythm.direction) : null;

  // ------------------------------------------------------------------ render
  return (
    <div className="fc-root flex-1 min-w-0 flex flex-col overflow-hidden bg-background">
      {/* «Ведомость»: the module head reads like the title of a report */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 border-b bg-card">
        <div className="min-w-0 mr-auto">
          <h1 className="font-display text-[22px] font-semibold leading-tight tracking-tight">
            {analysis ? t('fcReportTitle', { from: dmy(analysis.targetWeek), to: dmy(addDays(analysis.targetWeek, 6)) }) : t('pageForecast')}
          </h1>
          <div className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-muted-foreground min-w-0">
            <FileSpreadsheet size={14} className="shrink-0" />
            <span className="truncate max-w-[640px]">
              {data && analysis
                ? t('fcFileInfo', { file: data.fileName, from: dmy(analysis.dataStart), to: dmy(analysis.dataEnd), rows: int(analysis.rowCount), stores: int(analysis.stores.length) })
                : t('fcSubtitle')}
            </span>
          </div>
        </div>
        {analysis && (
          <span className="inline-flex rounded-lg border overflow-hidden" role="group" aria-label={t('fcMeasure')}>
            {MEASURES.filter(m => analysis.measures[m]).map(m => (
              <button key={m} type="button" aria-pressed={measure === m} onClick={() => setMeasurePick(m)}
                className={cn('h-9 px-3 text-[12.5px] font-semibold border-r last:border-r-0 cursor-pointer', measure === m ? 'bg-foreground text-background' : 'bg-card hover:bg-muted')}>{unit(m)}</button>
            ))}
          </span>
        )}
        <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} title={t('fcLoad')}
          className={analysis ? btn : 'h-9 px-3 inline-flex items-center gap-1.5 rounded-lg bg-primary text-primary-foreground text-[13px] font-semibold cursor-pointer disabled:opacity-50'}>
          <Upload size={14} /> {analysis ? <span className="hidden xl:inline">{t('fcLoad')}</span> : t('fcLoad')}
        </button>
        {!data && <button type="button" onClick={loadDemo} className={btn}><Sparkles size={14} /> {t('fcDemo')}</button>}
        {analysis && <button type="button" onClick={() => exportForecast(analysis, t, dayShort, t('fcXlsFile'))} className={btn}><Download size={14} /> Excel</button>}
        <div className="relative">
          <button type="button" onClick={() => { setDraftOpts(options); setShowSettings(s => !s); }} aria-expanded={showSettings} className={btn} title={t('fcSettings')}><Settings2 size={14} /><span className="hidden 2xl:inline">{t('fcSettings')}</span></button>
          {showSettings && (
            <div className="absolute right-0 top-10 z-[1500] w-80 rounded-xl border bg-popover text-popover-foreground shadow-xl p-3 space-y-2.5">
              {([['closedAfterDays', 'fcClosedAfter', 1, 90], ['newAfterWeeks', 'fcNewAfter', 1, 8]] as const).map(([k, label, min, max]) => (
                <label key={k} className="block">
                  <span className="block text-[12px] text-muted-foreground mb-0.5">{t(label)}</span>
                  <input type="number" min={min} max={max} value={draftOpts[k]} onChange={e => setDraftOpts({ ...draftOpts, [k]: Math.max(min, Math.min(max, Math.round(Number(e.target.value) || min))) })}
                    className="h-9 w-24 px-2 rounded-lg border bg-background text-[13px]" />
                </label>
              ))}
              <div className="flex justify-end">
                <button type="button" onClick={() => { forecastStore.setOptions(draftOpts); setShowSettings(false); }} className="h-8 px-3 rounded-lg bg-primary text-primary-foreground text-[12.5px] font-bold cursor-pointer">{t('fcApply')}</button>
              </div>
            </div>
          )}
        </div>
        {data && (
          <button type="button" aria-label={t('fcClear')} title={t('fcClear')} onClick={() => { if (window.confirm(t('fcClearConfirm'))) forecastStore.setData(null); }}
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg border hover:bg-muted hover:text-destructive cursor-pointer"><Trash2 size={14} /></button>
        )}
        {analysis && (
          <button type="button" onClick={() => setShowTransfer(true)} className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-lg bg-primary text-primary-foreground text-[13px] font-semibold hover:bg-primary/90 cursor-pointer"><ArrowRightLeft size={14} /> {t('fcToRitm')}</button>
        )}
        <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) void onFile(f); e.target.value = ''; }} />
      </div>

      {!analysis ? (
        <div className="flex-1 overflow-auto p-5">
          <div className="max-w-2xl rounded-xl border bg-card p-5 space-y-2">
            <h2 className="font-display text-[17px] font-semibold">{t('fcEmptyTitle')}</h2>
            <p className="text-[13px]">{t('fcEmptyText')}</p>
            <p className="text-[12.5px] text-muted-foreground">{t('fcEmptyHint')}</p>
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => fileRef.current?.click()} className="h-9 px-3 inline-flex items-center gap-1.5 rounded-lg bg-primary text-primary-foreground text-[13px] font-semibold cursor-pointer"><Upload size={14} /> {t('fcLoad')}</button>
              <button type="button" onClick={loadDemo} className={btn}><Sparkles size={14} /> {t('fcDemo')}</button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-auto lg:overflow-hidden grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="lg:overflow-auto px-5 py-4 space-y-5 bg-card">
            {(saveError || completeWeeks < 2 || (data && Object.keys(data.headers).length > 0)) && (
              <div className="space-y-1 text-[12px]">
                {completeWeeks < 2 && <p className="text-warning">{t('fcShortData')}</p>}
                {saveError && <p className="text-warning">{t('fcSaveError')}</p>}
                {data && Object.keys(data.headers).length > 0 && (
                  <p className="text-muted-foreground">
                    {t('fcColumnsInfo', { list: ORDER_FIELDS.filter(f => data.headers[f]).map(f => `${t(`fcField_${f}`)} ← «${data.headers[f]}»`).join(' · ') })}
                    {lastSheet.current && (
                      <button type="button" className="ml-2 text-primary font-semibold hover:underline cursor-pointer"
                        onClick={() => lastSheet.current && setMapping({ sheet: lastSheet.current, initial: autoDetectOrderMapping(lastSheet.current.headers) })}>{t('fcChangeColumns')}</button>
                    )}
                  </p>
                )}
              </div>
            )}

            {/* the headline number and what it means, in words */}
            <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
              <div className="font-display font-semibold leading-none tracking-tight tabular-nums whitespace-nowrap">
                <span className="text-[64px] xl:text-[76px]">{fmt(measure, analysis.totals.forecast[measure])}</span>
                <span className="text-[22px] text-muted-foreground ml-2 align-top">{unit(measure)}</span>
              </div>
              <p className="text-[14px] leading-relaxed max-w-[520px] min-w-[260px] flex-1">
                {t('fcHeroRangeNote')}: <b className="tabular-nums">{fmt(measure, analysis.totals.low[measure])} – {fmt(measure, analysis.totals.high[measure])}</b> {unit(measure)}.
                {heroInsights.map(x => <React.Fragment key={x}> {x}.</React.Fragment>)}
                {' '}<span className="text-muted-foreground">{t('fcOrdersNext')}: <b className="text-foreground tabular-nums">{int(analysis.ordersNext)}</b>, {t('fcStoresActive').toLowerCase()}: <b className="text-foreground tabular-nums">{int(counts.active + counts.new + counts.silent)}</b>.</span>
              </p>
            </div>

            {/* the week by day: share and amount, the two biggest days marked */}
            {dayTiles.length > 0 && (
              <div className="grid grid-cols-4 md:grid-cols-7 gap-2" aria-label={t('fcByDayTitle')}>
                {dayTiles.map(d => (
                  <div key={d.label} title={`${t('fcRhythm')}: ${fmt(measure, d.rhythm)}\n${t('fcEven')}: ${fmt(measure, d.even)}`}
                    className={cn('rounded-lg px-2.5 py-2 min-w-0', d.top ? 'bg-accent text-accent-foreground' : 'bg-muted/70')}>
                    <div className="flex items-baseline justify-between text-[12px]">
                      <span className="font-semibold">{d.label}</span>
                      <span className={cn('tabular-nums', !d.top && 'text-muted-foreground')}>{pct(d.share)}</span>
                    </div>
                    <div className="font-display text-[19px] font-semibold tabular-nums mt-1 truncate">{d.rhythm > 0 ? fmt(measure, d.rhythm) : '—'}</div>
                    <div className="h-1 rounded-full bg-background/70 mt-1.5 overflow-hidden">
                      <div className={cn('h-full rounded-full', d.top ? 'bg-primary' : 'bg-foreground/70')} style={{ width: `${Math.min(100, d.share / dayMaxShare * 100)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}

            <section>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <h2 className="font-display text-[15px] font-semibold mr-2">{t('fcStoresTitle')}</h2>
                <div className="relative">
                  <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={t('fcSearch')} aria-label={t('fcSearch')} className="h-8 pl-8 pr-2 w-52 rounded-lg border bg-background text-[12.5px]" />
                </div>
                <span className="inline-flex rounded-lg border overflow-hidden" role="group">
                  {(['all', 'active', 'new', 'silent', 'closed'] as const).map(st => (
                    <button key={st} type="button" aria-pressed={statusFilter === st} onClick={() => setStatusFilter(st)}
                      className={cn('h-8 px-2.5 text-[12px] font-semibold border-r last:border-r-0 cursor-pointer whitespace-nowrap', statusFilter === st ? 'bg-foreground text-background' : 'bg-card hover:bg-muted')}>
                      {st === 'all' ? t('fcAll') : t(`fcStatus_${st}`)} · {counts[st]}
                    </button>
                  ))}
                </span>
                <select value={sort} onChange={e => setSort(e.target.value as SortKey)} className="h-8 px-2 rounded-lg border bg-background text-[12.5px] cursor-pointer ml-auto" aria-label="sort">
                  <option value="forecast">↓ {t('fcColForecast')}</option>
                  <option value="change">↕ {t('fcColChange')}</option>
                  <option value="code">{t('fcColCode')}</option>
                </select>
                <span className="text-[12px] text-muted-foreground">{t('fcShownOf', { shown: int(rows.length), total: int(counts.all) })}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-[12.5px]">
                  <thead className="text-muted-foreground text-[11.5px]">
                    <tr className="border-b">
                      <th className="text-left font-medium py-2 pr-2">{t('fcColName')}</th>
                      <th className="text-left font-medium px-2">{t('fcColRegion')}</th>
                      <th className="text-left font-medium px-2 whitespace-nowrap">{t('fcSparkCol')}</th>
                      <th className="text-right font-medium px-2 whitespace-nowrap">{t('fcColForecast')}, {unit(measure)}</th>
                      <th className="text-right font-medium px-2 whitespace-nowrap">{t('fcColRange')}</th>
                      <th className="text-right font-medium pl-2 whitespace-nowrap">{t('fcColChange')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, limit).map(({ x, change }) => (
                      <tr key={x.code} onClick={() => setOpenCode(x.code)} className="border-b border-border/70 hover:bg-muted/60 cursor-pointer">
                        <td className="py-1.5 pr-2 max-w-[280px]">
                          <span className="flex items-center gap-1.5 min-w-0">
                            <b className="whitespace-nowrap">{x.code}</b>
                            <span className="truncate">{x.name}</span>
                            {x.status !== 'active' && <StatusBadge status={x.status} />}
                          </span>
                        </td>
                        <td className="px-2 text-muted-foreground whitespace-nowrap">{x.region}</td>
                        <td className="px-2 py-1"><Spark values={shownWeeks.map(({ i }) => x.weekly[measure][i])} forecast={x.status === 'closed' ? null : x.forecast[measure]} /></td>
                        <td className="px-2 text-right tabular-nums font-bold" title={x.lowData ? t('fcLowData') : undefined}>{x.status === 'closed' ? '—' : `${x.lowData ? '≈ ' : ''}${fmt(measure, x.forecast[measure])}`}</td>
                        <td className="px-2 text-right tabular-nums text-muted-foreground whitespace-nowrap">{x.status === 'closed' ? '' : `${fmt(measure, x.low[measure])} – ${fmt(measure, x.high[measure])}`}</td>
                        <td className={cn('pl-2 text-right tabular-nums whitespace-nowrap', change !== null && change < 0 && 'text-primary', change !== null && Math.abs(change) >= 0.2 && 'font-semibold')}>
                          {change === null ? '' : `${change > 0 ? '+' : ''}${pct(change * 100)}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {rows.length > limit && (
                <button type="button" onClick={() => setLimit(l => l + 300)} className="mt-2 text-[12.5px] font-semibold text-primary hover:underline cursor-pointer">+{Math.min(300, rows.length - limit)}</button>
              )}
            </section>
          </div>

          {/* right column: how much to trust it, the weeks, the rhythm, who opened and closed */}
          <aside className="lg:overflow-auto border-l bg-muted/50 px-4 py-4 space-y-5">
            <SideBlock title={t('fcAccuracy')}>
              <div className="rounded-lg border bg-card px-3 py-2.5 flex items-baseline gap-2"
                title={`${t('fcMethodsTitle')}:\n${METHODS.map(mm => `${t(`fcMethod_${mm}`)}: ${analysis.backtest[mm] === null ? '—' : pct(analysis.backtest[mm] as number)}`).join('\n')}`}>
                <span className="font-display text-[26px] font-semibold tabular-nums">{accuracy === null ? '—' : pct(accuracy)}</span>
                <span className="text-[12px] text-muted-foreground">{accuracy === null ? t('fcAccuracyNA') : t('fcAccuracyHint', { method: t(`fcMethod_${method}`) })}</span>
              </div>
            </SideBlock>
            <SideBlock title={`${t('fcWeeksTitle')}, ${unit(measure)}`}>
              <div className="rounded-lg border bg-card p-2">
                <WeeksChart height={170} data={weekData} fmt={v => fmt(measure, v)} labels={{ fact: t('fcHistory'), forecast: t('fcForecast'), partial: t('fcPartialWeek') }} />
              </div>
            </SideBlock>
            <SideBlock title={t('fcOpeningsTitle')}>
              <ul className="rounded-lg border bg-card divide-y text-[12.5px] max-h-[260px] overflow-y-auto">
                {openList.length === 0 && <li className="px-3 py-2 text-muted-foreground">{t('fcNoOpenings')} · {t('fcNoClosures')}</li>}
                {openList.map(({ s: st, kind, date }) => (
                  <li key={`${kind}-${st.code}`}>
                    <button type="button" onClick={() => setOpenCode(st.code)} className="w-full grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-2 px-3 py-1.5 hover:bg-muted text-left cursor-pointer"
                      title={kind === 'new' ? t('fcFirstOrder', { date: dmy(date) }) : t('fcLastOrder', { date: dmy(date) })}>
                      <span className="text-muted-foreground tabular-nums">{dmy(date).slice(0, 5)}</span>
                      <span className="truncate">{st.name || st.code}</span>
                      {kind === 'new'
                        ? <span className="px-1.5 py-px rounded text-[11px] font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 tabular-nums whitespace-nowrap">+{fmt(measure, st.forecast[measure])}</span>
                        : <StatusBadge status="closed" />}
                    </button>
                  </li>
                ))}
              </ul>
              <p className="text-[12px] text-muted-foreground mt-1.5">
                {analysis.openings.expected === null ? t('fcNewUnknown') : t('fcNewExpected', { exp: num(analysis.openings.expected, 1), low: analysis.openings.low, high: analysis.openings.high })}
              </p>
            </SideBlock>
            <SideBlock title={t('fcRhythmTitle')}>
              <div className="rounded-lg border bg-card p-2">
                <RhythmChart data={ALL_WEEKDAYS.map((d, i) => ({ label: dayShort(d), share: analysis.rhythm.chain[i] * 100 }))} fmt={v => pct(v)} />
              </div>
              <p className="text-[12px] text-muted-foreground mt-1.5">{t('fcRhythmText', { dir: t(analysis.rhythm.direction === 'forward' ? 'fcDirForward' : 'fcDirBackward') })}</p>
              {example && <p className="text-[12px] text-muted-foreground mt-1">{t('fcRhythmExample', { a: m3(20 * example[0]), b: m3(20 * example[3]) })}</p>}
            </SideBlock>
          </aside>
        </div>
      )}

      {mapping && (
        <MappingDialog sheet={mapping.sheet} initial={mapping.initial} onCancel={() => setMapping(null)}
          onApply={m => { const s = mapping.sheet; setMapping(null); void finishImport(s, m); }} />
      )}
      {showTransfer && analysis && data && (
        <TransferDialog analysis={analysis} fileName={data.fileName} onClose={() => setShowTransfer(false)}
          onDone={r => {
            setShowTransfer(false);
            const parts = [r.volumes ? t('fcToRitmDone', { n: r.volumes }) : '', r.rhythm ? t('fcToRitmDoneRhythm') : ''].filter(Boolean);
            flash(parts.join(' · '), onOpenRitm ? { label: t('fcOpenRitm'), run: onOpenRitm } : undefined);
          }} />
      )}
      {open && analysis && <StoreDetail s={open} a={analysis} measure={measure} fmt={fmt} onClose={() => setOpenCode(null)} />}
      {toast && (
        <div role="status" className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[3100] bg-foreground text-background text-[13px] font-semibold px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-3 max-w-[90vw]">
          <span>{toast.text}</span>
          {toast.action && <button type="button" onClick={() => { toast.action!.run(); setToast(null); }} className="underline font-bold cursor-pointer whitespace-nowrap">{toast.action.label}</button>}
        </div>
      )}
    </div>
  );
};

export default ForecastPage;
