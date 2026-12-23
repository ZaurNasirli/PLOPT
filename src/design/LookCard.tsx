/** Shown once after the app moved to «Магистраль»: keep the new look or bring the previous one back with one click. */
import React, { useState } from 'react';
import { Undo2 } from 'lucide-react';
import { useTranslation } from '../i18n/I18nContext';
import { cn } from '../lib/utils';
import { forgetLookBefore, lookBefore, LookBefore } from './design';

export const LookCard: React.FC<{ onBack: (before: LookBefore) => void; className?: string }> = ({ onBack, className }) => {
  const { t } = useTranslation();
  const [before, setBefore] = useState(lookBefore);
  if (!before) return null;
  const answer = (back: boolean) => { forgetLookBefore(); setBefore(null); if (back) onBack(before); };
  return (
    <div role="status" data-testid="look-card" className={cn('fixed z-[2400] max-w-[calc(100vw-24px)] rounded-xl bg-popover text-popover-foreground ring-1 ring-border shadow-[0_18px_50px_rgba(0,0,0,.28)] p-4 font-sans', className)}>
      <h2 className="text-[16px] font-bold leading-snug">{t('lookTitle')}</h2>
      <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{t('lookText', { b: t('designPicker') })}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => answer(false)} className="h-9 px-3.5 rounded-lg bg-primary text-primary-foreground text-[13px] font-semibold hover:bg-primary/90 cursor-pointer">{t('lookKeep')}</button>
        <button type="button" onClick={() => answer(true)} className="h-9 px-3 inline-flex items-center gap-1.5 rounded-lg border text-[13px] font-semibold hover:bg-muted cursor-pointer"><Undo2 size={15} /> {t('lookBack')}</button>
      </div>
    </div>
  );
};
