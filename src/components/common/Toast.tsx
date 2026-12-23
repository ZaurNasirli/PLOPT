/** A short message at the bottom of the screen: what was done (and a way to undo it) or what went wrong */
import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, TriangleAlert, Undo2 } from 'lucide-react';
import { useTranslation } from '../../i18n/I18nContext';
import { cn } from '../../lib/utils';

export interface ToastMessage {
  id: number;
  text: string;
  /** something did not work: a yellow sign instead of the usual plate */
  bad?: boolean;
  /** the step of the history that the button takes back */
  undo?: string;
}

/** long texts, failures and messages with a button stay longer */
const readingTime = (m: ToastMessage) => Math.min(12000, Math.max(m.bad || m.undo ? 6000 : 3000, 1800 + m.text.length * 55));

export const Toast: React.FC<{ message: ToastMessage | null; onClose: () => void; onUndo: (step: string) => void; className?: string }> = ({ message, onClose, onUndo, className }) => {
  const { t } = useTranslation();
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!message || held) return;
    const timer = setTimeout(onClose, readingTime(message));
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [message?.id, held]);
  useEffect(() => { if (!message) setHeld(false); }, [message]);

  return (
    <AnimatePresence>
      {message && (
        <motion.div
          key="toast"
          data-testid="toast"
          role={message.bad ? 'alert' : 'status'}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ duration: 0.18 }}
          onMouseEnter={() => setHeld(true)}
          onMouseLeave={() => setHeld(false)}
          className={cn(
            'fixed left-1/2 -translate-x-1/2 z-[5000] w-max max-w-[min(640px,calc(100vw-24px))] flex items-center gap-3 rounded-[10px] pl-4 pr-4 py-2.5 text-[14.5px] leading-snug font-medium shadow-[0_10px_30px_rgba(0,0,0,.3)]',
            message.bad ? 'bg-[#FFC91F] text-[#14191E]' : 'bg-foreground text-background',
            className
          )}
        >
          {message.bad ? <TriangleAlert size={19} strokeWidth={2.4} className="shrink-0" /> : <Check size={18} strokeWidth={3} className="shrink-0" />}
          <span className="min-w-0 py-0.5">{message.text}</span>
          {message.undo && (
            <button
              type="button"
              onClick={() => onUndo(message.undo!)}
              className="shrink-0 -mr-1.5 h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md font-bold cursor-pointer border border-current/35 hover:bg-background/15"
            >
              <Undo2 size={15} strokeWidth={2.6} />{t('historyUndoBtn')}
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};
