import type { Cart } from './addons';
import { cartLines } from './addons';
import type { Category } from './lib/data';

interface Product {
  id: string;
  name: string;
  category: Category;
  price: number;
}
/** One sheet of paper, from names such as "Sesi Foto (2 strip)". 0 = a whole photo, not strips. */
const stripsOf = (name: string) => Math.min(6, Number(/(\d+)\s*strip/i.exec(name)?.[1] ?? 0));

const SKIN = ['#e9b99a', '#c98f6b', '#f1cdb2'];
const TOP = ['#cfad63', '#537796', '#a4685a'];
const WALL = ['#d5e1eb', '#ecd9ac', '#dfe3cf', '#f0d5c8'];
/** Two friends posing; every photo of a strip has another pose. */
const Pose = ({ n, y }: { n: number; y: number }) => {
  const person = (x: number, i: number, tilt: number) => (
    <g transform={`translate(${x} ${y + 22}) rotate(${tilt})`}>
      <path d="M-10 18a10 11 0 0 1 20 0Z" fill={TOP[i % 3]} />
      <circle r="7.5" fill={SKIN[i % 3]} />
      {i % 2 ? <path d="M-8 1a8 8.5 0 0 1 16 0q-3-5-8-5t-8 5Z" fill="#3a2f28" /> : <path d="M-8.500 7V-1a8.500 8.500 0 0 1 17 0V7h-2.500V-1q-6 0-8-3-1 3-4 3V7Z" fill="#3a2f28" />}
      <path d="M-3.200 1.200v.6M3.200 1.200v.6" stroke="#3a2f28" strokeWidth="1.600" strokeLinecap="round" />
      <path d="M-2.200 3.800q2.200 2 4.400 0" fill="none" stroke="#3a2f28" strokeWidth="1.200" strokeLinecap="round" />
    </g>
  );
  const tilt = [-8, 6, 0][n % 3];
  return (
    <>
      <rect x="5" y={y} width="42" height="38" rx="3" fill={WALL[n % 4]} />
      {person(18, n, tilt)}
      {person(34, n + 1, -tilt)}
      {n % 3 === 1 && <path d={`M26 ${y + 5}c-2-3-6 0 0 4 6-4 2-7 0-4Z`} fill="#c25a4a" />}
      {n % 3 === 2 && <path d={`M26 ${y + 2}q1 4 5 5-4 1-5 5-1-4-5-5 4-1 5-5Z`} fill="#b98f3d" />}
    </>
  );
};

const Strip = ({ extra }: { extra: boolean }) => (
  <svg viewBox="0 0 52 148" aria-hidden="true">
    <rect width="52" height="148" rx="5" fill={extra ? '#cfad63' : '#2e4c66'} />
    {[0, 1, 2].map((n) => <Pose key={n} n={n} y={6 + n * 41} />)}
    <path d="M26 131q1.500 6 7.500 7.500-6 1.500-7.500 7.500-1.500-6-7.500-7.500 6-1.500 7.500-7.500Z" fill={extra ? '#1c3044' : '#ecd08d'} />
  </svg>
);
const Sheet = ({ extra }: { extra: boolean }) => (
  <svg viewBox="0 0 104 148" aria-hidden="true">
    <rect width="104" height="148" rx="6" fill={extra ? '#cfad63' : '#2e4c66'} />
    {[0, 1].map((side) => <g key={side} transform={`translate(${side * 52} 0)`}>{[0, 1, 2].map((n) => <Pose key={n} n={n + side} y={6 + n * 41} />)}</g>)}
  </svg>
);

const Phone = () => (
  <svg viewBox="0 0 80 96" aria-hidden="true">
    <rect x="14" y="2" width="52" height="92" rx="9" fill="#1c3044" />
    <rect x="18" y="8" width="44" height="80" rx="5" fill="#fff9ee" />
    <g transform="translate(19 12) scale(.82)"><Pose n={1} y={0} /></g>
    <g transform="translate(19 46) scale(.82)"><Pose n={2} y={0} /></g>
    <rect x="42" y="66" width="34" height="18" rx="6" fill="#cfad63" />
    <text x="59" y="79.500" textAnchor="middle" fontSize="12" fontWeight="800" fill="#1c3044">GIF</text>
  </svg>
);
const Gift = () => (
  <svg viewBox="0 0 80 96" aria-hidden="true">
    <rect x="12" y="44" width="56" height="42" rx="5" fill="#537796" /><rect x="7" y="32" width="66" height="16" rx="5" fill="#2e4c66" />
    <path d="M34 32h12v54H34Z" fill="#cfad63" />
    <path d="M40 31c-22 2-26-20-12-20 8 0 11 10 12 20 1-10 4-20 12-20 14 0 10 22-12 20Z" fill="none" stroke="#cfad63" strokeWidth="6" strokeLinejoin="round" />
  </svg>
);

/** More pictures than this no longer help anyone count: then one of each kind, with its number. */
const SHOWN = 12;

/** Draws what the guest takes home with the current choice. */
export const WhatYouGet = ({ products, cart }: { products: Product[]; cart: Cart }) => {
  const lines = cartLines(products, cart);
  const sessions = lines.filter((l) => l.category === 'sesi').reduce((n, l) => n + l.qty, 0);
  const papers = lines
    .filter((l) => l.category !== 'merch')
    .sort((a, b) => Number(a.category === 'cetak') - Number(b.category === 'cetak'))
    .flatMap((l) => {
      const strips = stripsOf(l.name);
      return Array.from({ length: l.qty * (strips || 1) }, () => ({ strip: strips > 0, extra: l.category === 'cetak' }));
    });
  const kinds = [false, true].flatMap((extra) => [true, false].map((strip) => ({ extra, strip, times: papers.filter((p) => p.extra === extra && p.strip === strip).length }))).filter((k) => k.times);
  const count = (extra: boolean) => {
    const of = papers.filter((p) => p.extra === extra);
    const strips = of.filter((p) => p.strip).length;
    return [strips && `${strips} strip foto`, of.length - strips && `${of.length - strips} lembar foto`].filter(Boolean).join(' + ');
  };
  const split = lines.filter((l) => l.category === 'cetak').flatMap((l) => l.prints ?? []).some((n) => n > 0) && sessions > 1;
  const perSession = Array.from({ length: sessions }, (_, i) =>
    lines.filter((l) => l.category === 'cetak').reduce((n, l) => n + (l.prints?.[i] ?? 0) * (stripsOf(l.name) || 1), 0),
  );

  if (!sessions) return <div className="get empty"><p>Pilih minimal 1 sesi, nanti yang kamu dapat muncul di sini.</p></div>;
  return (
    <div className="get">
      <h3>Yang kamu dapat</h3>
      <div className="get-prints">
        <div className="get-strips">
          {(papers.length > SHOWN ? kinds : papers.map((p) => ({ ...p, times: 0 }))).map((p, i) => (
            <span key={`${p.extra}:${i}`} className={p.strip ? '' : 'sheet'}>
              {p.strip ? <Strip extra={p.extra} /> : <Sheet extra={p.extra} />}
              {p.times > 0 && <b>×{p.times}</b>}
            </span>
          ))}
        </div>
        <ul>
          <li><i className="dot" />{count(false)}<small>dari {sessions} sesi foto</small></li>
          {count(true) && <li><i className="dot gold" />{count(true)} tambahan{split && <small>{perSession.flatMap((n, i) => (n ? [`sesi ke-${i + 1}: +${n}`] : [])).join(', ')}</small>}</li>}
        </ul>
      </div>
      <ul className="get-more-items">
        <li><Phone /><span>Foto dan GIF digital<small>Download dari HP lewat QR setelah sesi</small></span></li>
        {lines.filter((l) => l.category === 'merch').map((l) => (
          <li key={l.id}><Gift /><span>{l.name} ×{l.qty}</span></li>
        ))}
      </ul>
    </div>
  );
};
