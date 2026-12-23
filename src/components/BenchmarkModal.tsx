/** «Проверить на тесте»: two methods work on the same trial orders side by side, the plan itself is not touched */
import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Play, X } from 'lucide-react';
import { BENCHMARK_SIZES, runComprehensiveBenchmark, type AlgorithmDetailedMetrics, type BenchmarkInstanceResult } from '../services/optimizer/Benchmark';
import type { AdvancedEngine } from '../services/optimizer/advanced';
import { useDayText } from '../day/parts';
import { Button } from './common/UIComponents';

interface BenchmarkModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** a new router to compare with SMART (otherwise: old SMART vs SMART) */
  engine?: AdvancedEngine;
}

export const BenchmarkModal: React.FC<BenchmarkModalProps> = ({ isOpen, onClose, engine }) => {
  const { t, num, word } = useDayText();
  const [isRunning, setIsRunning] = useState(false);
  const [failed, setFailed] = useState(false);
  const [results, setResults] = useState<BenchmarkInstanceResult[]>([]);
  const attempt = useRef(0);
  const first = engine ? 'SMART' : t('bmOld');
  const second = engine ? engine.toUpperCase() : 'SMART';

  // another method: the numbers on the screen are not about it
  useEffect(() => { attempt.current += 1; setResults([]); setFailed(false); setIsRunning(false); }, [engine]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const run = async () => {
    const mine = ++attempt.current;
    const current = () => mine === attempt.current;
    setIsRunning(true);
    setFailed(false);
    setResults([]);
    try {
      await new Promise(r => setTimeout(r, 100)); // let the button change first
      await runComprehensiveBenchmark(undefined, engine, r => { if (current()) setResults(prev => [...prev, r]); });
    } catch (e) {
      console.error('Benchmark failed:', e);
      if (current()) setFailed(true);
    } finally {
      if (current()) setIsRunning(false);
    }
  };

  const rows: Array<[string, (m: AlgorithmDetailedMetrics) => string]> = [
    ['bmKm', m => num(m.distanceKm, 1)],
    ['bmDrive', m => num(m.durationMin)],
    ['bmTrucks', m => num(m.vehicles)],
    ['bmVolume', m => num(m.volumeUtil)],
    ['bmWeight', m => num(m.weightUtil)],
    ['bmCalc', m => num(m.timeMs / 1000, 1)],
  ];
  const points = (n: number) => `${num(n)} ${word('bmPoints', n)}`;

  return (
    <div className="fixed inset-0 z-[3400] flex items-center justify-center p-4 bg-black/60 animate-in fade-in duration-200">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('rmBench')}
        data-window="bench"
        className="bg-card border shadow-2xl rounded-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh] text-card-foreground"
      >
        <div className="p-5 border-b flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold">{t('rmBench')}</h2>
            <p className="text-sm text-muted-foreground mt-0.5">{t('bmPair', { a: first, b: second })}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t('btnClose')} title={t('btnClose')} className="p-1.5 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer">
            <X size={18} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 scrollbar-thin">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm max-w-md">{t('bmLead')}</p>
            <Button className="h-10 px-5 gap-2 font-semibold" disabled={isRunning} onClick={run}>
              {isRunning ? <Loader2 size={16} className="animate-spin" /> : <Play size={15} fill="currentColor" />}
              {isRunning ? t('bmPart', { a: results.length, b: BENCHMARK_SIZES.length }) : t('bmRun')}
            </Button>
          </div>

          {failed && <p role="alert" className="text-sm text-destructive">{t('bmFailed')}</p>}

          {results.length > 0 && (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm tabular-nums">
                  <thead>
                    <tr className="border-b">
                      <th className="py-2 pr-3 text-left font-normal text-muted-foreground">{t('bmLegend', { a: first, b: second })}</th>
                      {results.map(r => <th key={r.pointCount} className="py-2 pl-4 text-right font-semibold whitespace-nowrap">{points(r.pointCount)}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(([key, value]) => (
                      <tr key={key} className="border-b border-border/60">
                        <th scope="row" className="py-2 pr-3 text-left font-normal">{t(key)}</th>
                        {results.map(r => (
                          <td key={r.pointCount} className="py-2 pl-4 text-right whitespace-nowrap">
                            <span className="text-muted-foreground">{value(r.baseline)}</span>
                            <b className="ml-2.5 font-semibold">{value(r.improved)}</b>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <ul className="space-y-1 text-sm">
                {results.map(r => {
                  const { distancePercent: p, vehiclesSaved: v } = r.savings;
                  const way = p === 0 ? t('bmSame') : t(p > 0 ? 'bmShorter' : 'bmLonger', { b: second, p: num(Math.abs(p), 1) });
                  const trucks = v === 0 ? t('bmEven') : t(v > 0 ? 'bmFewer' : 'bmMore', { n: Math.abs(v) });
                  return <li key={r.pointCount}><b className="font-semibold">{points(r.pointCount)}:</b> {way}, {trucks}</li>;
                })}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
