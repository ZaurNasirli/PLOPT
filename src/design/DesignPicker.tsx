import React, { useEffect, useRef, useState } from 'react';
import { Check, Palette } from 'lucide-react';
import { useTranslation } from '../i18n/I18nContext';
import { cn } from '../lib/utils';
import { DESIGNS, DESIGN_SWATCHES, DesignId, useDesign } from './design';

interface DesignPickerProps {
  /** called with the chosen design (the app switches light/dark to the design's own look) */
  onPick: (design: DesignId) => void;
  /** where the list opens: under the button (top bars) or to its right (side rail) */
  placement?: 'below' | 'side';
  /** look of the button itself, so it fits each top bar */
  triggerClassName: string;
  labelClassName?: string;
  iconSize?: number;
  className?: string;
}

/** «Дизайн» button: the classic look and three alternatives, remembered in this browser */
export const DesignPicker: React.FC<DesignPickerProps> = ({ onPick, placement = 'below', triggerClassName, labelClassName, iconSize = 15, className }) => {
  const { t } = useTranslation();
  const design = useDesign();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={t('designPicker')}
        className={triggerClassName}
        id="btn-design-picker"
      >
        <Palette size={iconSize} />
        <span className={labelClassName}>{t('designPicker')}</span>
      </button>
      {open && (
        <div
          role="menu"
          aria-label={t('designPicker')}
          className={cn(
            'absolute w-64 rounded-xl border bg-popover text-popover-foreground shadow-2xl p-1.5 z-[3600] text-left',
            placement === 'side' ? 'left-full bottom-0 ml-3' : 'right-0 top-full mt-2'
          )}
        >
          <div className="px-2.5 pt-1 pb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">{t('designPicker')}</div>
          {DESIGNS.map(d => (
            <button
              key={d}
              type="button"
              role="menuitemradio"
              aria-checked={design === d}
              onClick={() => { onPick(d); setOpen(false); }}
              className={cn(
                'w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] cursor-pointer transition-colors',
                design === d ? 'bg-muted font-semibold' : 'hover:bg-muted/70'
              )}
            >
              <span className="flex -space-x-1 shrink-0" aria-hidden="true">
                {DESIGN_SWATCHES[d].map((c, i) => (
                  <span key={i} className="w-3.5 h-3.5 rounded-full border border-black/15" style={{ backgroundColor: c }} />
                ))}
              </span>
              <span className="flex-1 min-w-0 text-left truncate">{t(`design_${d}`)}</span>
              {design === d && <Check size={14} className="shrink-0 text-primary" />}
            </button>
          ))}
          <p className="px-2.5 pt-1.5 pb-1 text-[11px] leading-snug text-muted-foreground">{t('designHint')}</p>
        </div>
      )}
    </div>
  );
};
