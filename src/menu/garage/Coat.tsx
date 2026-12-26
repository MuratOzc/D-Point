import type { ReactNode } from 'react';
import type { Livery, Pattern } from '../../content/paints.ts';

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
const RUBS = 'M-4 22C8 19 16 24 28 21S50 23 66 19L66 30-4 30ZM8 5C16 2 22 8 30 5S24 11 16 10 4 9 8 5ZM42 13C48 10 54 15 58 12S54 19 48 18 38 17 42 13Z';
const SPOTS = ['M-4 6C4 -2 12 10 19 4S22-6 24-6L-6-8ZM26 14C29 5 38 14 44 8S58 10 64 4L66 20C56 16 50 24 42 20S24 24 26 14Z', 'M2 22C6 12 14 20 20 17S26 22 24 32L0 32ZM36-4C38 5 50 4 54-4Z'];
const PIXELS = [
  'M0 0h9v3h6v3h-3v6h-6v-3h-6ZM21 6h9v-3h12v3h6v6h-3v3h-9v3h-6v-3h-9ZM51 15h9v11h-12v-5h3ZM9 18h6v3h3v5h-12v-5h3Z',
  'M12 6h6v3h3v6h-6v-3h-3ZM42 0h9v3h3v6h-6v-3h-6ZM30 18h6v3h6v5h-9v-2h-3ZM0 15h6v3h3v3h-9Z',
];
const SHARDS = ['M0 0 15 0 21 13 6 18 0 12ZM27 6 44 0 52 11 38 19ZM52 26 45 20 60 12 60 26ZM14 26 21 17 31 26Z', 'M15 0 27 6 21 13ZM38 19 52 11 45 20 47 26 34 26ZM0 26 0 12 6 18 9 26ZM52 0 60 0 60 8Z'];
const ZEBRA = 'M-2 9 8-1 14-1-2 15ZM-2 21 20-1 25-1-2 27ZM5 27 22 10 25 14 12 27ZM25-1 31-1 41 27 35 27ZM37-1 43-1 47 9 46 25ZM46 7 61 1 61 6 47 12ZM47 17 61 11 61 16 47 22ZM48 27 61 21 61 27Z';
const DRAWN: Partial<Record<Pattern, (l: Livery) => ReactNode>> = {
  sheet: (l) => <path className="soft" d="M-1 19C14 16 40 21 61 17L61 27-1 27Z" fill={hex(l.camo[0])} />,
  bands: (l) => ['M-4 8C10-2 16 14 28 6S46-4 66 8', 'M-4 20C8 12 18 24 30 17S48 6 66 18'].map((d, k) => l.cover[k] > 0 && <path key={d} className="soft" d={d} fill="none" stroke={hex(l.camo[k])} strokeWidth="6" />),
  stripes: (l) => [0, 15, 30, 45, 60].map((x, k) => <path key={x} className="soft" d={`M${x - 8} 28C${x - 3} 18 ${x - 6} 14 ${x} ${8 + (k % 2) * 3}S${x + 3} 2 ${x + 8} -3`} fill="none" stroke={hex(l.camo[0])} strokeWidth={5 + (k % 3)} />),
  patches: (l) => SPOTS.map((d, k) => l.cover[k] > 0 && <path key={d} className="soft" d={d} fill={hex(l.camo[k])} />),
  splinter: (l) => SHARDS.map((d, k) => <path key={d} d={d} fill={hex(l.camo[k])} />),
  digital: (l) => PIXELS.map((d, k) => <path key={d} d={d} fill={hex(l.camo[k])} />),
  dazzle: (l) => <path d={ZEBRA} fill={hex(l.camo[0])} />,
};
export function Coat({ liveries }: { liveries: Livery[] }) {
  const w = 60 / liveries.length;
  return (
    <svg viewBox="0 0 60 26" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {liveries.map((l, i) => (
        <svg key={i} x={i * w} y="0" width={w + 0.2} height="26" viewBox={`${i * w} 0 ${w} 26`}>
          <rect x="-1" width="62" height="26" fill={hex(l.wash ? l.washColor ?? 0xc3c6c2 : l.base)} />
          {l.wash ? <path className="soft" d={RUBS} fill={hex(l.base)} /> : DRAWN[l.pattern]?.(l)}
        </svg>
      ))}
    </svg>
  );
}
