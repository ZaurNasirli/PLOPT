/** Phone, last tab: building the plan, files, looks and help in plain lists. */
import React from 'react';
import { ArrowLeftRight, BookOpen, ChevronRight, FileSpreadsheet, FileText, Monitor, Moon, Play, RotateCcw, ShieldCheck, Sun, Upload } from 'lucide-react';
import { useDayText } from '../../day/parts';
import { DESIGNS, DESIGN_SWATCHES, DesignId, useDesign } from '../../design/design';
import { LanguageSelector } from '../common/LanguageSelector';
import { cn } from '../../lib/utils';
import { phoneMain } from './PhoneRoutes';

interface PhoneMoreProps {
  ordersCount: number;
  routesCount: number;
  onBuild: () => void;
  onSheets: () => void;
  onCheck: () => void;
  onImportExcel: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onExportTemplate: () => void;
  onAddTransfer?: () => void;
  onUndo: () => void;
  onGuide: () => void;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  onPickDesign: (d: DesignId) => void;
  onSwitchToDesktop: () => void;
}

const row = 'w-full min-h-[52px] px-3.5 py-2 flex items-center gap-3 text-left text-[15.5px] font-medium cursor-pointer active:bg-muted disabled:opacity-45';

const Group: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section>
    <h3 className="px-1 mb-1.5 text-[14px] font-semibold text-muted-foreground">{title}</h3>
    <div className="rounded-xl border bg-card divide-y overflow-hidden">{children}</div>
  </section>
);

export const PhoneMore: React.FC<PhoneMoreProps> = ({
  ordersCount, routesCount, onBuild, onSheets, onCheck, onImportExcel, onExportTemplate, onAddTransfer, onUndo, onGuide,
  isDarkMode, onToggleDarkMode, onPickDesign, onSwitchToDesktop
}) => {
  const { t, count } = useDayText();
  const design = useDesign();
  const icon = 'shrink-0 text-primary';
  const line = (Icon: typeof Play, text: string, run: () => void, disabled = false) => (
    <button type="button" className={row} onClick={run} disabled={disabled}>
      <Icon size={20} className={icon} /><span className="flex-1 min-w-0">{text}</span><ChevronRight size={18} className="shrink-0 text-muted-foreground/60" />
    </button>
  );
  return (
    <>
      <div>
        <button type="button" onClick={onBuild} className={cn(phoneMain, 'w-full !h-12 !text-[16px]')}><Play size={17} fill="currentColor" /> {t(routesCount > 0 ? 'planRebuild' : 'planBuild')}</button>
        <p className="mt-2 px-1 text-[13.5px] leading-snug text-muted-foreground">{t('phBuildHint', { o: count('dayOrders', ordersCount) })}</p>
      </div>
      <Group title={t('planLabel')}>
        {line(FileText, t('daySheets'), onSheets, routesCount === 0)}
        {line(ShieldCheck, t('qaValidate'), onCheck)}
        <label className={row}>
          <input type="file" className="sr-only" onChange={onImportExcel} accept=".xlsx, .xls" />
          <Upload size={20} className={icon} /><span className="flex-1 min-w-0">{t('qaImport')}</span><ChevronRight size={18} className="shrink-0 text-muted-foreground/60" />
        </label>
        {line(FileSpreadsheet, t('qaTemplate'), onExportTemplate)}
        {onAddTransfer && line(ArrowLeftRight, t('transferAddTitle'), onAddTransfer)}
        {line(RotateCcw, t('qaUndo'), onUndo)}
      </Group>
      <Group title={t('designPicker')}>
        {DESIGNS.map(d => (
          <button key={d} type="button" role="radio" aria-checked={design === d} onClick={() => onPickDesign(d)} className={row}>
            <span className="flex -space-x-1.5 shrink-0" aria-hidden="true">
              {DESIGN_SWATCHES[d].map((c, i) => <span key={i} className="w-5 h-5 rounded-full border border-black/15" style={{ backgroundColor: c }} />)}
            </span>
            <span className="flex-1 min-w-0 truncate">{t(`design_${d}`)}</span>
            <span className={cn('w-[20px] h-[20px] shrink-0 rounded-full border-2', design === d ? 'border-primary border-[6px]' : 'border-muted-foreground/50')} />
          </button>
        ))}
        {line(isDarkMode ? Sun : Moon, t(isDarkMode ? 'qaLight' : 'qaDark'), onToggleDarkMode)}
      </Group>
      <Group title={t('phOther')}>
        {line(BookOpen, t('phGuide'), onGuide)}
        {line(Monitor, t('qaDesktop'), onSwitchToDesktop)}
      </Group>
      <div className="px-1 pb-2 flex items-center justify-between gap-3 text-[14px] text-muted-foreground">
        <span>{t('selectLanguage')}</span>
        <LanguageSelector placement="up" />
      </div>
    </>
  );
};
