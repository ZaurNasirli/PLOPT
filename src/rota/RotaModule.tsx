/**
 * Rota page: shipment-day and party planning for stores.
 * Tabs: Analytics · Kanban · Map · Rules · Scenarios · Report, with filters shared by all of them.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, CalendarRange, FileSpreadsheet, FileText, Layers, Map as MapIcon, Redo2, Scale, Sparkles, Trash2, Undo2, Upload } from 'lucide-react';
import { cn } from '../lib/utils';
import { useRotaI18n } from './i18n';
import { SplitToggle, VolumeSourceNote } from './components/SplitToggle';
import { rotaStore, ensureRotaLoaded, useRotaState } from './store/workspace';
import { activeRuleSet, applyFilters, buildStoreViews, dayTotals, distinct, EMPTY_FILTERS, RotaFilters } from './state/views';
import { ALL_WEEKDAYS, RotaDataset, Weekday } from './types';
import { digitsToDays } from './core/names';
import { Btn, IconBtn } from './components/ui';
import { FilterBar } from './components/FilterBar';
import { BalancePanel } from './components/BalancePanel';
import { StoreImportFlow } from './components/StoreImportFlow';
import { downloadStoreTemplate } from './data/storeTemplate';
import { generateDemoDataset } from './data/demo';
import { RulesTab } from './components/rules/RulesTab';
import { OptimizeButton } from './components/OptimizePanel';
import { filtersActive, spreadPct } from './state/views';
import { validateRules } from './rules/validate';
import { buildChecker } from './state/checks';
import { applyMoves, LockKind, MoveRequest, MoveResult, setLocks } from './state/actions';
import { nameKey } from './core/names';
import { KanbanDrop, KanbanTab } from './components/kanban/KanbanTab';
import { BulkBar } from './components/kanban/BulkBar';
import { MapTab } from './components/map/MapTab';
import { ScenariosTab } from './components/ScenariosTab';
import { AnalyticsTab } from './components/analytics/AnalyticsTab';
import { ReportTab } from './components/report/ReportTab';
import { computePlanReport } from './state/planReport';
import { exportReferenceWorkbook } from './data/excelExport';
import { applyIncoming, directoryStore, findConflicts, findRecord, IncomingStore, resolvedKey } from '../directory/directory';
import { askDirectoryConflicts } from '../directory/ConflictDialog';
import { ConflictsPanel, BalanceWarning } from './components/ConflictsPanel';
import { StoreDrawer } from './components/StoreDrawer';
import { RejectionInfo, RejectionModal } from './components/RejectionModal';
import { AlertTriangle } from 'lucide-react';

export type RotaTab = 'analytics' | 'kanban' | 'map' | 'rules' | 'scenarios' | 'report';
export type RotaSkin = 'plopt' | 'logisticpro';

const TAB_ICONS: Record<RotaTab, React.ReactNode> = {
  analytics: <BarChart3 size={15} />,
  kanban: <CalendarRange size={15} />,
  map: <MapIcon size={15} />,
  rules: <Scale size={15} />,
  scenarios: <Layers size={15} />,
  report: <FileText size={15} />,
};
const TABS: RotaTab[] = ['analytics', 'kanban', 'map', 'rules', 'scenarios', 'report'];

function readPref<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = localStorage.getItem(key) as T | null;
    return v && allowed.includes(v) ? v : fallback;
  } catch {
    return fallback;
  }
}
function writePref(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore
  }
}

const RotaModule: React.FC = () => {
  const i18n = useRotaI18n();
  const { t, f, int } = i18n;
  useEffect(() => { ensureRotaLoaded(); }, []);

  const ws = useRotaState(s => s.ws);
  const canUndo = useRotaState(s => s.past.length > 0);
  const canRedo = useRotaState(s => s.future.length > 0);
  const saveState = useRotaState(s => s.saveState);

  const [skin, setSkin] = useState<RotaSkin>(() => readPref('rota_skin', ['plopt', 'logisticpro'] as const, 'plopt'));
  const [tab, setTab] = useState<RotaTab>(() => readPref('rota_tab', TABS, 'analytics'));
  const [filters, setFilters] = useState<RotaFilters>(EMPTY_FILTERS);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => writePref('rota_skin', skin), [skin]);
  useEffect(() => writePref('rota_tab', tab), [tab]);
  // the quick search of the app opens a tab by name
  useEffect(() => {
    const on = (e: Event) => { const next = (e as CustomEvent<RotaTab>).detail; if (TABS.includes(next)) setTab(next); };
    window.addEventListener('ritm-open-tab', on);
    return () => window.removeEventListener('ritm-open-tab', on);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(id);
  }, [toast]);

  const rules = activeRuleSet(ws);
  const views = useMemo(() => buildStoreViews(ws, rules), [ws, rules]);
  const rulesComplete = useMemo(
    () => Boolean(rules && ws.dataset) && validateRules(rules, ws.dataset?.stores ?? null, t).every(i => i.severity !== 'error'),
    [rules, ws.dataset, t]
  );
  const checker = useMemo(() => buildChecker(ws, rules, views, rulesComplete), [ws, rules, views, rulesComplete]);
  const filtered = useMemo(() => applyFilters(views, filters, { issues: checker.storeIssues, locked: checker.locked }), [views, filters, checker]);
  /** parties in the order of the rule table, then any other party of the data */
  const partyList = useMemo(() => {
    const list = (rules?.parties ?? []).map(p => p.name).filter(Boolean);
    for (const v of views) for (const p of [v.party, v.currentParty]) if (!list.some(x => nameKey(x) === nameKey(p))) list.push(p);
    return list;
  }, [rules, views]);

  // selection (cards "code__day"), open store card, focus from the conflicts panel
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openCode, setOpenCode] = useState<string | null>(null);
  const [focusCodes, setFocusCodes] = useState<Set<string>>(new Set());
  const [hoverCode, setHoverCode] = useState<string | null>(null);
  const [rejection, setRejection] = useState<RejectionInfo | null>(null);
  const [balanceWarning, setBalanceWarning] = useState<BalanceWarning | null>(null);
  const [showConflicts, setShowConflicts] = useState(() => readPref('rota_conflicts', ['1', '0'] as const, '1') === '1');
  useEffect(() => writePref('rota_conflicts', showConflicts ? '1' : '0'), [showConflicts]);
  const options = useMemo(() => ({
    regions: distinct(views.map(v => v.region)),
    parties: distinct(views.flatMap(v => [v.currentParty, v.party])),
    segments: distinct(views.map(v => v.segment)),
    formats: distinct(views.map(v => v.storeFormat)),
  }), [views]);

  /** Working days from the rules; without rules, the days that have shipments */
  const workingDays: Weekday[] = useMemo(() => {
    const fromRules = rules?.general.workingDays ? digitsToDays(rules.general.workingDays) : [];
    if (fromRules.length) return fromRules;
    const totals = dayTotals(views);
    return ALL_WEEKDAYS.filter(d => totals[d].stores > 0);
  }, [rules, views]);

  // Ctrl+Z / Ctrl+Y (also with the Russian layout), not while typing
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      const isZ = k === 'z' || k === 'я' || e.code === 'KeyZ';
      const isY = k === 'y' || k === 'н' || e.code === 'KeyY';
      if (isZ) { e.preventDefault(); if (e.shiftKey) rotaStore.redo(); else rotaStore.undo(); }
      else if (isY) { e.preventDefault(); rotaStore.redo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleImport = useCallback(async (dataset: RotaDataset) => {
    // the store directory is shared with Yol and Proqnoz: ask where the file and the directory disagree
    if (!dataset.isDemo) {
      const incoming: IncomingStore[] = dataset.stores.map(s => ({
        code: s.storeCode, name: s.storeName, region: s.region, format: s.storeFormat, lat: s.lat, lng: s.lng, receivingWindow: s.receivingTime || undefined,
      }));
      const dir = directoryStore.get();
      const conflicts = findConflicts(dir, incoming);
      const newCount = incoming.filter(x => !findRecord(dir, x.code, x.name)).length;
      const resolution = await askDirectoryConflicts(conflicts, dataset.name, newCount);
      const resolved = applyIncoming(incoming, resolution);
      dataset = {
        ...dataset,
        stores: dataset.stores.map(s => {
          const r = resolved.get(resolvedKey(s.storeCode, s.storeName));
          if (!r) return s;
          const coords = Number.isFinite(r.lat) && Number.isFinite(r.lng);
          return {
            ...s,
            storeName: r.name || s.storeName,
            region: r.region || s.region,
            storeFormat: r.format || s.storeFormat,
            lat: coords ? r.lat : s.lat,
            lng: coords ? r.lng : s.lng,
            receivingTime: r.receivingWindow ?? s.receivingTime,
          };
        }),
      };
    }
    rotaStore.setDataset(dataset);
    setFilters(EMPTY_FILTERS);
    setToast(f(t.importer.imported, { n: int(dataset.stores.length) }));
  }, [f, t, int]);

  const hasData = Boolean(ws.dataset);

  const names = useMemo(() => new Map(views.map(v => [v.storeCode, { name: v.storeName, region: v.region }])), [views]);
  const handleResult = useCallback((res: MoveResult, spreadBefore: number) => {
    if (res.rejected.length) setRejection({ ...res, names });
    if (res.applied) {
      const st = rotaStore.getState().ws;
      const after = spreadPct(dayTotals(buildStoreViews(st, activeRuleSet(st))), 'volume', workingDays);
      setBalanceWarning(after > spreadBefore + 0.05 ? { before: spreadBefore, after } : null);
    }
  }, [names, workingDays]);
  const runMoves = useCallback((requests: MoveRequest[]) => {
    const before = spreadPct(dayTotals(views), 'volume', workingDays);
    const res = applyMoves(rotaStore.getState().ws, checker, requests);
    handleResult(res, before);
    return res;
  }, [views, workingDays, checker, handleResult]);
  const handleDrop = useCallback((d: KanbanDrop) => {
    const requests: MoveRequest[] = d.cards.map(c => (c.day === d.toDay
      ? { code: c.code, party: d.toParty ?? undefined }
      : { code: c.code, fromDay: c.day, toDay: d.toDay, addDay: d.add, party: d.toParty ?? undefined }));
    runMoves(requests);
    if (d.cards.length > 1) setSelected(new Set());
  }, [runMoves]);
  const handleLock = useCallback((codes: string[], kind: LockKind) => {
    if (!setLocks(rotaStore.getState().ws, codes, kind)) setToast(t.bulk.needRules);
  }, [t]);
  const focusStores = useCallback((codes: string[]) => {
    const set = new Set(codes);
    setFocusCodes(set);
    setSelected(new Set(views.filter(v => set.has(v.storeCode)).flatMap(v => v.currentDays.map(d => `${v.storeCode}__${d}`))));
  }, [views]);
  const openView = openCode ? views.find(v => v.storeCode === openCode) ?? null : null;
  // the full report (chain moves, violations with reasons) is only computed when the report tab is open
  const planReport = useMemo(() => (tab === 'report' ? computePlanReport(ws, rules, rulesComplete) : null), [tab, ws, rules, rulesComplete]);
  const conflictCount = useMemo(() => {
    let n = checker.groupIssues.length;
    for (const l of checker.storeIssues.values()) if (l.some(i => i.severity === 'hard')) n++;
    return n;
  }, [checker]);
  const balanceRight = (withConflicts: boolean) => (
    <div className="flex flex-col items-end gap-1.5">
      <SplitToggle />
      <OptimizeButton filteredCodes={filtered.map(v => v.storeCode)} filtersOn={filtersActive(filters)} onToast={setToast} />
      {withConflicts && <button type="button" onClick={() => setShowConflicts(s => !s)} aria-pressed={showConflicts}
        className={cn('h-7 px-2 inline-flex items-center gap-1 rounded-lg border text-[12px] font-semibold cursor-pointer',
          conflictCount ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-ink-200 bg-ink-0 text-ink-600')}>
        <AlertTriangle size={12} /> {t.conflicts.title} · {conflictCount}
      </button>}
    </div>
  );

  return (
    <div className="rota-root flex-1 min-w-0 flex flex-col overflow-hidden" data-skin={skin}>
      {/* Header */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 border-b border-ink-200 bg-ink-0">
        <div className="min-w-0">
          <h1 className="text-[17px] font-bold text-ink-900 leading-tight">{t.module.title}</h1>
          <div className="text-[12px] text-ink-500 truncate max-w-[340px]">
            {ws.dataset
              ? <>{ws.dataset.isDemo ? t.header.demoName : ws.dataset.name} · {f(t.header.stores, { n: int(ws.dataset.stores.length) })}</>
              : t.module.subtitle}
          </div>
          {hasData && <div className="mt-0.5"><VolumeSourceNote onToast={setToast} /></div>}
        </div>

        <nav className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label={t.module.title}>
          {TABS.map(id => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn(
                'h-8.5 px-3 inline-flex items-center gap-1.5 rounded-lg text-[13px] font-semibold whitespace-nowrap cursor-pointer transition-colors',
                tab === id ? 'bg-brand-600 text-brand-ink' : 'text-ink-600 hover:bg-ink-100 hover:text-ink-900'
              )}
            >
              {TAB_ICONS[id]} {t.module.tabs[id]}
            </button>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          <IconBtn label={t.header.undo} disabled={!canUndo} onClick={() => rotaStore.undo()}><Undo2 size={15} /></IconBtn>
          <IconBtn label={t.header.redo} disabled={!canRedo} onClick={() => rotaStore.redo()}><Redo2 size={15} /></IconBtn>
          <span className="w-px h-6 bg-ink-200 mx-1" />
          <Btn icon={<Upload size={14} />} onClick={() => fileRef.current?.click()}>{t.header.importStores}</Btn>
          <IconBtn label={t.header.storeTemplate} onClick={downloadStoreTemplate}><FileSpreadsheet size={15} /></IconBtn>
          {!hasData && <Btn icon={<Sparkles size={14} />} variant="ghost" onClick={() => handleImport(generateDemoDataset(t.header.demoName))}>{t.header.loadDemo}</Btn>}
          {hasData && (
            <IconBtn
              label={t.header.clearData}
              className="hover:border-rose-300 hover:text-rose-700"
              onClick={() => { if (window.confirm(t.header.clearConfirm)) rotaStore.clearDataset(); }}
            >
              <Trash2 size={15} />
            </IconBtn>
          )}
          <label className="inline-flex items-center gap-1 text-[12px] text-ink-500 ml-1">
            <span className="hidden xl:inline">{t.header.skin}</span>
            <select
              value={skin}
              onChange={e => setSkin(e.target.value as RotaSkin)}
              aria-label={t.header.skin}
              className="h-8 px-1.5 rounded-lg border border-ink-200 bg-ink-0 text-[12px] font-semibold text-ink-700 cursor-pointer"
            >
              <option value="plopt">{t.header.skinPlopt}</option>
              <option value="logisticpro">{t.header.skinLogisticPro}</option>
            </select>
          </label>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={e => {
              const file = e.target.files?.[0];
              if (file) setImportFile(file);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {hasData && (tab === 'analytics' || tab === 'kanban' || tab === 'map' || tab === 'report') && (
        <FilterBar filters={filters} options={options} shown={filtered.length} total={views.length} onChange={setFilters} />
      )}

      {/* Content */}
      <div className="flex-1 min-h-0 overflow-auto bg-ink-50">
        {!hasData && tab !== 'rules' && tab !== 'scenarios' ? (
          <EmptyState onImport={() => fileRef.current?.click()} onDemo={() => handleImport(generateDemoDataset(t.header.demoName))} />
        ) : tab === 'scenarios' ? (
          <ScenariosTab onToast={setToast} />
        ) : tab === 'rules' ? (
          <RulesTab onToast={setToast} />
        ) : tab === 'kanban' || tab === 'map' ? (
          <div className="h-full flex flex-col min-h-0">
            <BalancePanel totals={dayTotals(filtered)} workingDays={workingDays} compact right={balanceRight(true)} />
            {selected.size > 0 && (
              <BulkBar
                selected={selected}
                parties={partyList}
                hasRules={Boolean(rules)}
                onParty={(codes, party) => runMoves(codes.map(code => ({ code, party })))}
                onMoveDay={(cards, to) => { runMoves(cards.map(c => ({ code: c.code, fromDay: c.day, toDay: to }))); setSelected(new Set()); }}
                onLock={handleLock}
                onClear={() => { setSelected(new Set()); setFocusCodes(new Set()); }}
              />
            )}
            <div className="flex-1 min-h-0 flex">
              <div className="flex-1 min-w-0 flex flex-col">
                {tab === 'kanban' ? (
                  <KanbanTab views={filtered} parties={partyList} workingDays={workingDays} checker={checker} selected={selected} focusCodes={focusCodes}
                    onSelect={setSelected} onOpen={setOpenCode} onDrop={handleDrop} onHover={setHoverCode} />
                ) : (
                  <MapTab views={filtered} parties={partyList} workingDays={workingDays} checker={checker} hovered={hoverCode} focusCodes={focusCodes}
                    onHover={setHoverCode} onOpen={setOpenCode} onMove={runMoves}
                    onSelectStores={codes => focusStores(codes)} />
                )}
              </div>
              {showConflicts && (
                <ConflictsPanel checker={checker} views={views} balanceWarning={balanceWarning} onDismissWarning={() => setBalanceWarning(null)}
                  onFocus={focusStores} onClose={() => setShowConflicts(false)} />
              )}
            </div>
          </div>
        ) : tab === 'analytics' ? (
          <AnalyticsTab views={filtered} rules={rules} rulesComplete={rulesComplete} workingDays={workingDays} right={balanceRight(false)} onToast={setToast}
            onExportExcel={() => exportReferenceWorkbook(ws, rules, views, computePlanReport(ws, rules, rulesComplete), workingDays, i18n)} />
        ) : tab === 'report' ? (
          <ReportTab views={filtered} rules={rules} report={planReport} workingDays={workingDays} onToast={setToast} onOpen={setOpenCode} />
        ) : (
          <div className="p-8 text-center text-[13px] text-ink-500">{t.module.tabSoon}</div>
        )}
      </div>

      {/* Footer: save state */}
      <div className="px-4 py-1 border-t border-ink-200 bg-ink-0 text-[11px] text-ink-400 flex items-center gap-3">
        <span>{saveState === 'saving' ? t.header.saving : saveState === 'saved' ? t.header.saved : ''}</span>
        {ws.dataset && <span className="ml-auto">{f(t.header.importedAt, { date: new Date(ws.dataset.importedAt).toLocaleString(t.locale) })}</span>}
      </div>

      {openView && (
        <StoreDrawer view={openView} ws={ws} rules={rules} checker={checker} parties={partyList} onClose={() => setOpenCode(null)}
          onMoved={res => handleResult(res, spreadPct(dayTotals(views), 'volume', workingDays))} />
      )}
      {rejection && <RejectionModal info={rejection} onClose={() => setRejection(null)} />}

      {importFile && (
        <StoreImportFlow file={importFile} hasData={hasData} onImport={handleImport} onClose={() => setImportFile(null)} />
      )}

      {toast && (
        <div role="status" className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[3100] bg-night-900 text-white text-[13px] font-semibold px-4 py-2.5 rounded-xl shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
};

const EmptyState: React.FC<{ onImport: () => void; onDemo: () => void }> = ({ onImport, onDemo }) => {
  const { t } = useRotaI18n();
  return (
    <div className="h-full grid place-items-center p-6">
      <div className="max-w-md text-center">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-brand-50 text-brand-700 grid place-items-center mb-4"><FileSpreadsheet size={26} /></div>
        <h2 className="text-[18px] font-bold text-ink-900">{t.empty.title}</h2>
        <p className="text-[13px] text-ink-600 mt-2 leading-relaxed">{t.empty.text}</p>
        <div className="mt-5 flex justify-center gap-2">
          <Btn variant="primary" icon={<Upload size={14} />} onClick={onImport}>{t.empty.importBtn}</Btn>
          <Btn icon={<Sparkles size={14} />} onClick={onDemo}>{t.empty.demoBtn}</Btn>
        </div>
        <button type="button" onClick={downloadStoreTemplate} className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-brand-700 hover:underline cursor-pointer">
          <FileSpreadsheet size={14} /> {t.header.storeTemplate}
        </button>
      </div>
    </div>
  );
};

export default RotaModule;
