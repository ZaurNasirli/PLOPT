import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import { GROUP_LABEL, MethodGroup, PLANNING_METHODS, PlanningMethod, getPlanningMethod } from '../data/algorithmsData';
import { useTranslation } from '../i18n/I18nContext';
import { cn } from '../lib/utils';

/** The routers used in almost every case: they handle store-to-store transfers with the exact load along the route */
const MAIN_HINT: Record<string, string> = { sisr: 'algoMainSisr', hgs: 'algoMainHgs', smart_logistics: 'algoMainSmart' };
const GROUPS: MethodGroup[] = ['main', 'ai', 'basic', 'heuristic', 'local', 'meta'];

interface AlgorithmSelectorProps {
  value: string;
  onChange: (val: string) => void;
  disabled?: boolean;
}

export const AlgorithmSelector: React.FC<AlgorithmSelectorProps> = ({ value, onChange, disabled = false }) => {
  const { t, language } = useTranslation();
  const [comparing, setComparing] = useState(false);
  const [group, setGroup] = useState<MethodGroup | 'all'>('all');
  const current = getPlanningMethod(value);

  // Escape closes this window only, not the planner below it
  useEffect(() => {
    if (!comparing) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); setComparing(false); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [comparing]);

  const facts = (m: PlanningMethod) => (
    <dl className="grid grid-cols-2 gap-x-4 text-[13px]">
      <div><dt className="text-muted-foreground">{t('algoSpeedLabel')}</dt><dd className="font-semibold">{t(`alSpeed${m.speed}`)}</dd></div>
      <div><dt className="text-muted-foreground">{t('algoAccuracyLabel')}</dt><dd className="font-semibold">{t(`alAcc${m.quality}`)}</dd></div>
    </dl>
  );
  const nameOf = (m: PlanningMethod) => (m.id === 'ai_mode' ? t('rmAiTitle') : m.name);

  return (
    <div className="space-y-2" id="algorithm-selector-container">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-semibold">{t('algoRoutingAlgorithm')}</span>
        <button
          type="button"
          id="algorithm-compare-button"
          onClick={() => setComparing(true)}
          className="text-[13px] font-medium text-primary hover:underline cursor-pointer"
        >
          {t('algoCompareButton')}
        </button>
      </div>

      {/* The three main routers: exact transfers and load along the route; used in almost every case */}
      <div className="grid grid-cols-3 gap-2" id="algorithm-main-routers">
        {PLANNING_METHODS.filter(m => m.group === 'main').map(m => (
          <button
            key={`main-${m.id}`}
            type="button"
            id={`algorithm-main-${m.id}`}
            disabled={disabled}
            onClick={() => onChange(m.id)}
            aria-pressed={value === m.id}
            className={cn(
              'min-h-[52px] rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer disabled:opacity-50',
              value === m.id ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border hover:border-primary/50'
            )}
          >
            <span className="block text-sm font-bold leading-tight">{m.name}</span>
            <span className={cn('block text-xs leading-tight mt-0.5', value === m.id ? 'text-primary-foreground/85' : 'text-muted-foreground')}>{t(MAIN_HINT[m.id])}</span>
          </button>
        ))}
      </div>

      <select
        id="algorithm-select-dropdown"
        aria-label={t('algoRoutingAlgorithm')}
        className="h-9 w-full bg-background border rounded-lg px-2.5 text-sm font-medium focus:ring-1 focus:ring-primary focus:border-primary transition-colors cursor-pointer"
        value={value}
        onChange={e => onChange(e.target.value)}
        disabled={disabled}
      >
        <option value="">{t('algoSelectPlaceholder')}</option>
        {GROUPS.map(g => (
          <optgroup key={g} label={t(GROUP_LABEL[g])}>
            {PLANNING_METHODS.filter(m => m.group === g).map(m => (
              <option key={m.id} value={m.id}>{MAIN_HINT[m.id] ? `${m.name}, ${t(MAIN_HINT[m.id])}` : nameOf(m)}</option>
            ))}
          </optgroup>
        ))}
      </select>

      {current && (
        <div id={`algorithm-card-${current.id}`} className="rounded-lg border bg-muted/20 p-3 space-y-2">
          {facts(current)}
          <p className="text-[13px] leading-snug">{current.text[language][0]} <span className="text-muted-foreground">{t('algoBestForLabel')} {current.text[language][1]}.</span></p>
        </div>
      )}

      {comparing && createPortal(
        <div className="fixed inset-0 z-[3600] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onMouseDown={e => { if (e.target === e.currentTarget) setComparing(false); }}>
          <div role="dialog" aria-modal="true" aria-label={t('algoCompareTitle')} className="bg-card border text-card-foreground shadow-2xl rounded-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="p-5 border-b flex justify-between items-start gap-4">
              <div>
                <h2 className="text-lg font-bold">{t('algoCompareTitle')}</h2>
                <p className="text-sm text-muted-foreground">{t('algoCompareSubtitle')}</p>
              </div>
              <button
                type="button"
                onClick={() => setComparing(false)}
                aria-label={t('btnClose')}
                title={t('btnClose')}
                className="rounded-lg h-10 w-10 grid place-items-center hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            <div className="px-5 py-3 border-b flex flex-wrap items-center gap-2">
              {(['all', ...GROUPS] as const).map(g => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGroup(g)}
                  aria-pressed={group === g}
                  className={cn(
                    'text-[13px] px-3 h-8 rounded-lg border font-medium transition-colors cursor-pointer',
                    group === g ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border hover:bg-muted'
                  )}
                >
                  {g === 'all' ? t('algoAllAlgorithms') : t(GROUP_LABEL[g])}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-5 scrollbar-thin">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {PLANNING_METHODS.filter(m => group === 'all' || m.group === group).map(m => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={value === m.id}
                    onClick={() => { onChange(m.id); setComparing(false); }}
                    className={cn(
                      'p-4 rounded-xl border-2 text-left transition-colors cursor-pointer flex flex-col gap-2.5',
                      value === m.id ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50 bg-card'
                    )}
                  >
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="text-[15px] font-bold">{nameOf(m)}</span>
                      {value === m.id
                        ? <span className="flex items-center gap-1 text-[13px] font-semibold text-primary"><Check size={14} />{t('algoSelectedBadge')}</span>
                        : <span className="text-xs text-muted-foreground">{t(GROUP_LABEL[m.group])}</span>}
                    </span>
                    <span className="text-[13px] leading-snug">{m.text[language][0]} <span className="text-muted-foreground">{t('algoBestForLabel')} {m.text[language][1]}.</span></span>
                    {facts(m)}
                  </button>
                ))}
              </div>
            </div>

            <p className="px-5 py-3 border-t text-[13px] text-muted-foreground">{t('algoSelectPrompt')}</p>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
