/** One A4 sheet on the screen and on paper: for the driver (stops, times, the way) or for the depot (what to load first). */
import React, { useMemo } from 'react';
import { encode } from 'uqr';
import type { DayText } from '../day/parts';
import { inkOnColor } from '../lib/color';
import { clock } from '../services/stopTimes';
import { cn } from '../lib/utils';
import { RouteSheet, wayName } from './sheetData';

export const Qr: React.FC<{ text: string; className?: string }> = ({ text, className }) => {
  const { d, size } = useMemo(() => {
    const q = encode(text, { ecc: 'L', border: 0 });
    let path = '';
    q.data.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (!row[x]) continue;
        const from = x;
        while (row[x + 1]) x++;
        path += `M${from} ${y}h${x - from + 1}v1h-${x - from + 1}z`;
      }
    });
    return { d: path, size: q.size };
  }, [text]);
  return <svg viewBox={`0 0 ${size} ${size}`} className={className} shapeRendering="crispEdges" aria-hidden="true"><path d={d} fill="#000" /></svg>;
};

/** The road of the route without a map, in the free place under the list: enough to see the order of the stores */
const Sketch: React.FC<{ s: RouteSheet; depot: { lat: number; lng: number } }> = ({ s, depot }) => {
  const W = 720, H = 340, PAD = 24;
  const pic = useMemo(() => {
    const stops = s.stops.filter(p => Number.isFinite(p.lat) && !(p.lat === 0 && p.lng === 0));
    const line: [number, number][] = s.path.length > 1 ? s.path : [[depot.lat, depot.lng], ...stops.map(p => [p.lat, p.lng] as [number, number]), [depot.lat, depot.lng]];
    if (stops.length === 0) return null;
    const kx = Math.cos((depot.lat * Math.PI) / 180);
    const all = [...line, ...stops.map(p => [p.lat, p.lng] as [number, number]), [depot.lat, depot.lng] as [number, number]];
    const xs = all.map(p => p[1] * kx), ys = all.map(p => -p[0]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const k = Math.min((W - PAD * 2) / Math.max(1e-6, x1 - x0), (H - PAD * 2) / Math.max(1e-6, y1 - y0));
    const ox = (W - (x1 - x0) * k) / 2, oy = (H - (y1 - y0) * k) / 2;
    const at = (lat: number, lng: number): [number, number] => [ox + (lng * kx - x0) * k, oy + (-lat - y0) * k];
    const step = Math.max(1, Math.floor(line.length / 400));
    const pts = line.filter((_, i) => i % step === 0 || i === line.length - 1).map(p => at(p[0], p[1]).map(v => v.toFixed(1)).join(','));
    // numbers that would lie on each other are left out, their dots stay
    const placed: [number, number][] = [at(depot.lat, depot.lng)];
    const marks = stops.map(p => {
      const [x, y] = at(p.lat, p.lng);
      const free = placed.every(([a, b]) => Math.hypot(a - x, b - y) > 25);
      if (free) placed.push([x, y]);
      return { x, y, n: p.n, free };
    });
    return { pts: pts.join(' '), marks, home: placed[0] };
  }, [s, depot]);
  if (!pic) return null;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="sheet-sketch" aria-hidden="true">
      <polyline points={pic.pts} fill="none" stroke={s.color} strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />
      {pic.marks.filter(m => !m.free).map(m => <circle key={m.n} cx={m.x} cy={m.y} r="5" fill="#fff" stroke="#000" strokeWidth="2.2" />)}
      {pic.marks.filter(m => m.free).map(m => (
        <g key={m.n}><circle cx={m.x} cy={m.y} r="12.5" fill="#fff" stroke="#000" strokeWidth="2.2" /><text x={m.x} y={m.y + 5.4} textAnchor="middle" fontSize="15" fontWeight="700" fill="#000">{m.n}</text></g>
      ))}
      <rect x={pic.home[0] - 11} y={pic.home[1] - 11} width="22" height="22" rx="4" fill="#000" />
    </svg>
  );
};

const Orders: React.FC<{ list: string[] }> = ({ list }) => <>{list.slice(0, 4).join(', ')}{list.length > 4 ? ` +${list.length - 4}` : ''}</>;

const Head: React.FC<{ s: RouteSheet; x: DayText; title?: string; children?: React.ReactNode }> = ({ s, x, title, children }) => (
  <header className="sheet-head">
    <span className="sheet-no" style={{ background: s.color, color: inkOnColor(s.color) }}>{s.no}</span>
    <div className="sheet-title">
      <h2>{title ? `${title}: ` : ''}{s.direction}</h2>
      <p>{[s.date ? x.dateText(s.date) : '', s.truckName].filter(Boolean).join(', ')}</p>
      <p className="sheet-driver">{x.t('dayDriver')}: {s.driver ? <b>{s.driver}{s.phone ? `, ${s.phone}` : ''}</b> : <i className="sheet-line" />}</p>
    </div>
    {children}
  </header>
);

const Sign: React.FC<{ labels: string[] }> = ({ labels }) => (
  <footer className="sheet-sign">{labels.map(l => <span key={l}>{l}<i /></span>)}</footer>
);

export const DriverSheet: React.FC<{ s: RouteSheet; x: DayText; depot: { lat: number; lng: number } }> = ({ s, x, depot }) => {
  const { t, num, count } = x;
  return (
    <article className={cn('sheet', s.stops.length > 15 && 'is-tight')} lang={x.language}>
      <Head s={s} x={x}>
        {s.way.map(w => (
          <figure key={w.url} className="sheet-qr"><Qr text={w.url} /><figcaption>{wayName(w, x)}</figcaption></figure>
        ))}
      </Head>
      <dl className="sheet-facts">
        <div><dt>{t('dayDepart')}</dt><dd>{clock(s.depart)}</dd></div>
        <div><dt>{t('shBack')}</dt><dd>{clock(s.back)}</dd></div>
        <div><dt>{t('unitKm')}</dt><dd>{num(s.km)}</dd></div>
        <div><dt>{x.word('dayStores', s.stops.length)}</dt><dd>{s.stops.length}</dd></div>
        <div><dt>{t('unitM3')}</dt><dd>{num(s.volume, 1)}</dd></div>
        <div><dt>{t('unitKg')}</dt><dd>{num(s.weight)}</dd></div>
        {s.way.length > 0 && <p>{t('shWayHint')}</p>}
      </dl>
      <table>
        <thead><tr><th>№</th><th>{t('shColTime')}</th><th>{t('shColStore')}</th><th>{t('shColOrders')}</th><th className="n">{t('unitM3')}</th><th className="n">{t('unitKg')}</th><th className="c">{t('shColDone')}</th></tr></thead>
        <tbody>
          {s.stops.map(p => (
            <tr key={p.n}>
              <td className="sheet-n">{p.n}</td>
              <td className="sheet-time">{clock(p.arrive)}</td>
              <td>
                <b>{p.name}</b>{p.code && <span className="sheet-code">{p.code}</span>}
                <small>
                  {p.window && <span>{t('shWindow', { a: clock(p.window.from), b: clock(p.window.to) })}</span>}
                  {p.address && <span>{p.address}</span>}
                  {(p.contact || p.phone) && <span>{[p.contact, p.phone].filter(Boolean).join(' ')}</span>}
                  {p.note && <span>{p.note}</span>}
                </small>
                {p.takes.map((k, i) => <em key={i}>{t('shTake', { s: k.store, v: num(k.volume, 1), w: num(k.weight) })}</em>)}
                {p.from.map(f => <em key={f}>{t('shFrom', { s: f })}</em>)}
              </td>
              <td className="sheet-orders"><Orders list={p.orders} /></td>
              <td className="n">{p.volume > 0 ? num(p.volume, 1) : ''}</td>
              <td className="n">{p.weight > 0 ? num(p.weight) : ''}</td>
              <td className="c"><i className="sheet-box" /></td>
            </tr>
          ))}
        </tbody>
        <tfoot><tr><td /><td className="sheet-time">{clock(s.back)}</td><td><b>{t('dayDepot')}</b></td><td>{count('dayStores', s.stops.length)}</td><td className="n">{num(s.volume, 1)}</td><td className="n">{num(s.weight)}</td><td /></tr></tfoot>
      </table>
      <Sketch s={s} depot={depot} />
      <Sign labels={[t('shIssued'), t('shTaken'), t('shLeft'), t('shReturned'), t('shOdo')]} />
    </article>
  );
};

/** For the depot: the last store goes in first; the bar shows where everything stands in the body */
export const LoadingSheet: React.FC<{ s: RouteSheet; x: DayText }> = ({ s, x }) => {
  const { t, num, count } = x;
  const volume = s.loading.reduce((v, p) => v + p.volume, 0), weight = s.loading.reduce((v, p) => v + p.weight, 0);
  const measure = volume > 0 ? (p: { volume: number }) => p.volume / volume : (p: { weight: number }) => (weight > 0 ? p.weight / weight : 0);
  return (
    <article className={cn('sheet', s.loading.length > 18 && 'is-tight')} lang={x.language}>
      <Head s={s} x={x} title={t('shLoadTitle')}>
        <dl className="sheet-facts sheet-facts-side">
          <div><dt>{t('dayDepart')}</dt><dd>{clock(s.depart)}</dd></div>
          <div><dt>{t('unitM3')}</dt><dd>{num(volume, 1)}</dd></div>
          <div><dt>{t('unitKg')}</dt><dd>{num(weight)}</dd></div>
        </dl>
      </Head>
      <p className="sheet-hint">{t('shLoadHint')}</p>
      <div className="sheet-body" aria-hidden="true">
        <svg viewBox="0 0 40 60" className="sheet-cab"><path d="M38 3H15a6 6 0 0 0-5.3 3.2L3 20v32a5 5 0 0 0 5 5h30Z" fill="none" stroke="#000" strokeWidth="2.2" /><path d="M31 9H17a3 3 0 0 0-2.7 1.7L9 23h22Z" fill="none" stroke="#000" strokeWidth="1.8" /></svg>
        <div className="sheet-cargo">
          {s.loading.map(p => { const w = measure(p) * 100; return <i key={p.n} style={{ width: `${w}%` }}>{w > 3.2 ? p.n : ''}</i>; })}
        </div>
      </div>
      <div className="sheet-body-names"><span>{t('shCab')}</span><span>{t('shDoors')}</span></div>
      <table>
        <thead><tr><th className="c">{t('shColLoaded')}</th><th>{t('shColStore')}</th><th>{t('shColOrders')}</th><th className="n">{t('unitM3')}</th><th className="n">{t('unitKg')}</th><th className="n">{t('shColVisit')}</th></tr></thead>
        <tbody>
          {s.loading.map(p => (
            <tr key={p.n}>
              <td className="c"><i className="sheet-box" /></td>
              <td><b>{p.name}</b>{p.code && <span className="sheet-code">{p.code}</span>}</td>
              <td className="sheet-orders"><Orders list={p.orders} /></td>
              <td className="n">{num(p.volume, 1)}</td>
              <td className="n">{num(p.weight)}</td>
              <td className="n sheet-n">{p.n}</td>
            </tr>
          ))}
        </tbody>
        <tfoot><tr><td /><td><b>{t('shTotal')}</b></td><td>{count('dayStores', s.loading.length)}</td><td className="n">{num(volume, 1)}</td><td className="n">{num(weight)}</td><td /></tr></tfoot>
      </table>
      <Sign labels={[t('shIssued'), t('shTaken'), t('shColTime')]} />
    </article>
  );
};
