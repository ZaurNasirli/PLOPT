import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useTranslation } from '../../i18n/I18nContext';

/** A filter with a list; the number of chosen values stands next to its name */
export function DropdownFilter({ label, chosen = 0, right = false, children, isOpen, onToggle, onClose }: {
  label: string;
  chosen?: number;
  /** The list hangs from the right edge: for the second column */
  right?: boolean;
  children: React.ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
}) {
  return (
    <div className="relative flex-1 min-w-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className={cn('w-full h-9 px-2.5 rounded-lg border flex items-center justify-between gap-1.5 text-[13px] transition-colors cursor-pointer', chosen > 0 ? 'border-primary bg-accent text-accent-foreground font-semibold' : 'bg-background hover:bg-muted')}
      >
        <span className="truncate">{label}</span>
        <span className="flex items-center gap-1 shrink-0 tabular-nums">{chosen > 0 && chosen}<ChevronDown size={14} className={cn('transition-transform', isOpen && 'rotate-180')} /></span>
      </button>
      <AnimatePresence>
        {isOpen && (
          <motion.div 
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 5 }}
            className={cn('absolute top-full w-56 bg-card border shadow-lg rounded-lg z-[60] p-1.5 max-h-64 overflow-y-auto scrollbar-thin mt-1', right ? 'right-0' : 'left-0')}
            onMouseLeave={onClose}
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export const FilterItem: React.FC<{ 
  label: string; 
  /** How many orders have this value */
  count?: number;
  checked: boolean; 
  onChange: () => void; 
}> = ({ label, count, checked, onChange }) => {
  return (
    <label className="flex items-center gap-2 px-2 py-1.5 hover:bg-accent rounded cursor-pointer text-[13px]">
      <input type="checkbox" checked={checked} onChange={onChange} className="rounded border-input shrink-0" />
      <span className="min-w-0 truncate">{label}</span>
      {count !== undefined && <span className="ml-auto text-muted-foreground tabular-nums">{count}</span>}
    </label>
  );
};

export function StatBlock({ 
  label, 
  data, 
  color, 
  isRoute, 
  rangeType 
}: { 
  label: string; 
  data: any; 
  color: string; 
  isRoute?: boolean; 
  rangeType: 'volume' | 'weight' | 'satir'; 
}) {
  const { t } = useTranslation();
  const metricValue = rangeType === 'volume' 
    ? `${Math.ceil(data.volume)} ${t('m3')}` 
    : rangeType === 'weight' 
      ? `${Math.ceil(data.weight)} ${t('kg')}` 
      : `${data.satir} ${t('satirUnit')}`;
  
  const ordersText = `${data.orders} ${t('ordersShort') || 'зак.'}`;
  const routesText = isRoute ? ` · ${data.routeCount} ${t('routesShortLabel')} · ${Math.round((Number(data.distance) || 0) * 10) / 10} ${t('unitKm')}` : '';

  return (
    <div className="flex flex-col min-w-0 shrink">
      <span className="text-[9px] xl:text-[10px] text-muted-foreground uppercase tracking-wider font-semibold leading-none mb-0.5 truncate">{label}</span>
      <div className={cn("text-[11px] xl:text-[12px] font-semibold whitespace-nowrap", color)}>
        <span>{ordersText} · {metricValue}</span>
        {routesText && <span className="hidden xl:inline text-opacity-90">{routesText}</span>}
      </div>
    </div>
  );
}

export function DataValue({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex flex-col min-w-0">
      <dt className="text-[12px] text-muted-foreground truncate">{label}</dt>
      <dd className="text-[14px] font-semibold tabular-nums truncate">{value}</dd>
    </div>
  );
}
