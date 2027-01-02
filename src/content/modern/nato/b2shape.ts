import { body, foilAt, foilPoint, secAt, type Foil } from '../../air/lines.ts';

type P2 = [number, number];
export const curve = (rows: P2[]) => { const s = body(rows.map(([a, v]) => [a, v, 0, 0, 0])); return (a: number): number => secAt(s, a).y; };
const rising = (rows: P2[]) => { const f = curve(rows), k = rows[1]![1] / rows[1]![0]; return (a: number): number => (a < 0 ? a * k : f(a)); };
const smooth = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };

const SWEEP = 0.7, NOSE = 9.9, TAIL = 20.1, RISE = 0.15;
export const B2_PLAN = { notch: 3.95, tooth: 6.85, kink: 13.416, tip: 22.36, span: 26.215 };
const aft = (x: number) => {
  const p = B2_PLAN, a = TAIL - SWEEP * p.notch, b = a + SWEEP * (p.tooth - p.notch), c = b - SWEEP * (p.kink - p.tooth);
  if (x <= p.notch) return TAIL - SWEEP * x;
  if (x <= p.tooth) return a + SWEEP * (x - p.notch);
  if (x <= p.kink) return b - SWEEP * (x - p.tooth);
  return Math.min(c + SWEEP * (x - p.kink), SWEEP * (2 * p.span - x));
};
export const b2Edge = (x: number): { le: number; te: number } => ({ le: NOSE - SWEEP * x, te: NOSE - aft(x) });


export const b2Lead = curve([[0, 0.13], [2.4, 0.09], [4.5, 0.04], [6.7, 0], [9, 0], [11.4, 0.01], [14, 0.05], [16.8, 0.09], [19.7, 0.17], [22.8, 0.32], [26.215, 0.5]]), b2Trail = curve([[0, 0.11], [3.95, 0.1], [6.85, 0.12], [13.416, 0.27], [22.36, 0.52], [26.215, 0.5]]);
const BEAK = rising([[0, 0], [0.15, 0.15], [0.57, 0.42], [1.2, 0.7], [2.2, 0.9], [3.5, 1], [30, 1]]);
const WAKE = rising([[0, 0], [2, 0.2], [4, 0.42], [8, 0.85], [10.5, 1], [30, 1]]);
const CHIN = rising([[0, 0], [0.45, 0.11], [1, 0.2], [1.93, 0.46], [2.5, 0.76], [3, 0.91], [3.6, 0.98], [4.6, 1], [30, 1]]);
const KEEL = rising([[0, 0], [4, 0.33], [7.4, 0.74], [9.5, 0.95], [11, 1], [30, 1]]);
const DECK = curve([[0, 0.72], [4, 0.72], [5.5, 0.66], [9, 0.5], [13.5, 0.36]]), BELLY = curve([[0, 1.36], [2.5, 1.3], [5.4, 0.98], [8.7, 0.62], [13.5, 0.34]]);
const RIDGE = body([
  [9.9, 0, 0.3, 1, 0], [9.33, 0.33, 0.35, 1, 0], [8.74, 0.56, 0.5, 1, 0], [8.25, 0.8, 0.85, 1, 0], [7.73, 1.14, 1.2, 1, 0], [7.34, 1.37, 1.38, 1, 0], [6.6, 1.73, 1.75, 1, 0], [5.96, 1.9, 1.98, 1, 0], [5.37, 1.98, 2.14, 1, 0], [4.58, 2.05, 2.3, 1.05, 0], [3.55, 2.06, 2.44, 1.1, 0],
  [2.3, 2, 2.5, 1.3, 0], [1, 1.89, 2.5, 1.5, 0], [-0.28, 1.77, 2.5, 1.75, 0], [-2.3, 1.46, 2.48, 1.85, 0], [-3.68, 1.2, 2.45, 1.7, 0], [-5.74, 0.8, 2.35, 1.4, 0], [-7.5, 0.46, 2.2, 1.2, 0], [-9, 0.18, 1.9, 1.1, 0], [-10.2, 0, 1.6, 1, 0],
]);
const ROUND = curve([[0, 1], [0.1, 0.995], [0.31, 0.945], [0.486, 0.8], [0.6, 0.62], [0.69, 0.44], [0.78, 0.26], [0.88, 0.09], [1, 0], [99, 0]]);

export interface B2Shape { deck: (x: number, z: number) => number; top: (x: number, z: number) => number; bottom: (x: number, z: number) => number; }
export function b2Shape(w: Foil[]): B2Shape {
  const foil = (x: number, z: number, side: 1 | -1) => {
    let i = 0;
    while (i < w.length - 2 && w[i + 1]!.le[0] < x) i++;
    const f = foilAt(w, i + (x - w[i]!.le[0]) / (w[i + 1]!.le[0] - w[i]!.le[0]));
    return foilPoint(f, Math.max(0, Math.min(1, (f.le[2] - z) / f.c)), side)[1];
  };
  const blend = (x: number, z: number, side: 1 | -1, y: number) => { const k = smooth((x - 9) / (B2_PLAN.kink - 9)); return k ? y + (foil(x, z, side) - y) * k : y; };
  const ends = (x: number, z: number) => { const { le, te } = b2Edge(x); return { d: le - z, r: ((z - te) * 20) / (le - te), chord: b2Lead(x) + ((b2Trail(x) - b2Lead(x)) * (le - z)) / (le - te) }; };
  const plain = (x: number, z: number) => { const { d, r, chord } = ends(x, z); return chord + DECK(x) * BEAK(d) * WAKE(r); };
  const deck = (q: number, z: number) => blend(Math.abs(q), z, 1, plain(Math.abs(q), z));
  return {
    deck,
    top: (q, z) => { const s = secAt(RIDGE, z); return deck(q, z) + Math.max(0, s.y + RISE - plain(0, z)) * ROUND((Math.abs(q) / s.w) ** s.t); },
    bottom: (q, z) => { const x = Math.abs(q), { d, r, chord } = ends(x, z); return blend(x, z, -1, chord - BELLY(x) * CHIN(d) * KEEL(r)); },
  };
}

const DOME = curve([[-9, 0.1], [-5, 0.1], [-4.2, 0.17], [-3, 0.28], [-1, 0.5], [1, 0.66], [2.5, 0.7], [4, 0.63], [9, 0.6]]);
export const B2_POD = { x0: 2.5, x1: 5.2, mid: 3.85 };
export const b2Pod = (x: number, z: number): number => DOME(z) * Math.max(0, 1 - Math.abs((x - B2_POD.mid) / (B2_POD.mid - B2_POD.x0)) ** 2.7);
const broken = (rows: P2[]) => (x: number): number => { let i = 0; while (i < rows.length - 2 && x > rows[i + 1]![0]) i++; const [a, b] = [rows[i]!, rows[i + 1]!]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); };
const mouth = broken([[2.5, 3.72], [3.2, 3.33], [3.85, 3.78], [4.55, 3.33], [5.2, 3.75]]), slot = broken([[2.5, -5], [3.75, -4.16], [3.95, -4.16], [5.2, -5]]), sill = broken([[2.5, -7.85], [3.95, -6.6], [5.2, -6.96]]);
export const b2Lines = {
  mouth: (x: number): number => (x < 2.5 ? 3.72 : x > 5.2 ? Math.min(3.75, b2Edge(x).le - 1.9) : mouth(x)),
  slot: (x: number): number => (x < 2.5 ? -5 : x > 5.2 ? -5 + 0.24 * (x - 5.2) : slot(x)),
  hinge: (x: number): number => (x < 2.5 ? -7.85 : x > 5.2 ? b2Edge(x).te + 1.35 : sill(x)),
  bayFront: (x: number): number => (x < 6.95 ? Math.min(3.95, 1.6 + 0.47 * (6.95 - x)) : b2Edge(x).le - 3.435),
  bayRear: (x: number): number => (x < 4.95 ? -3.45 : x < 6.95 ? -3.45 + 0.7 * (x - 4.95) : -2.05 - 0.24 * (x - 6.95)),
};
