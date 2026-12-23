import React from 'react';
import { motion } from 'motion/react';
import { Check, Loader2, Truck } from 'lucide-react';
import { useTranslation } from '../../i18n/I18nContext';
import { cn } from '../../lib/utils';

const STAGES = ['rpStage1', 'rpStage2', 'rpStage3', 'rpStage4'];

/** Where a calculation is, by its percent: every method goes through the same four steps */
export const routingStage = (percent: number) => (percent < 10 ? 0 : percent < 20 ? 1 : percent < 90 ? 2 : 3);
/** Text key of the current step */
export const routingStageText = (percent: number) => STAGES[routingStage(percent)];

/** The window over the page while the routes are being built: a truck drives along the road from 0 to 100% */
export const RoutingProgress: React.FC<{ percent: number; onCancel: () => void }> = ({ percent, onCancel }) => {
  const { t } = useTranslation();
  const p = Math.max(0, Math.min(100, Math.round(percent) || 0));
  const stage = routingStage(p);
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[2000] bg-background/80 backdrop-blur-sm flex items-center justify-center p-5"
    >
      <div role="dialog" aria-modal="true" aria-label={t('rpTitle')} data-window="progress" className="w-full max-w-md rounded-2xl border bg-card text-card-foreground shadow-2xl p-6">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-xl font-bold">{t('rpTitle')}</h2>
          <span className="text-xl font-bold tabular-nums">{p}%</span>
        </div>
        <div className="road-progress mt-4" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p}>
          <i style={{ width: `${p}%` }} />
          <span style={{ left: `calc((100% - 34px) * ${p / 100})` }}><Truck size={20} /></span>
        </div>
        <ol className="mt-5 space-y-2 text-[15px]">
          {STAGES.map((key, k) => (
            <li key={key} aria-current={k === stage ? 'step' : undefined} className={cn('flex items-center gap-2.5', k === stage ? 'font-semibold' : 'text-muted-foreground')}>
              <span className="w-4 grid place-items-center shrink-0">
                {k < stage ? <Check size={16} className="text-primary" /> : k === stage ? <Loader2 size={16} className="animate-spin text-primary" /> : <span className="w-1.5 h-1.5 rounded-full bg-border" />}
              </span>
              {t(key)}
            </li>
          ))}
        </ol>
        <div className="mt-5 flex justify-end">
          <button type="button" onClick={onCancel} className="h-10 px-4 rounded-lg border text-sm font-medium hover:bg-accent transition-colors cursor-pointer">{t('btnCancel')}</button>
        </div>
      </div>
    </motion.div>
  );
};
