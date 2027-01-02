import { body, foilAt, foilPoint, secAt, secPoint, wing, type Body, type Foil, type Sec } from '../../air/lines.ts';
import type { V3 } from '../../../core/types/ids.ts';

const clamp = (t: number) => Math.max(0, Math.min(1, t)), ease = (t: number) => { const k = clamp(t); return k * k * (3 - 2 * k); };
const TAIL = -8.6;
const EDGE = body([
  [0.95, 18.5, 0.3, 1, 1], [1.2, 17.7, 0.42, 1, 1], [1.5, 16.4, 0.55, 1, 1], [1.8, 15.38, 0.63, 1, 1], [2.17, 14.36, 0.69, 1, 1], [2.57, 13.36, 0.72, 1, 1], [3.43, 11.36, 0.71, 1, 1], [4.46, 9.35, 0.65, 1, 1],
  [5.6, 7.38, 0.54, 1, 1], [6.55, 5.78, 0.45, 1, 1], [7.4, 4.36, 0.37, 1, 1], [8, 3.35, 0.31, 1, 1], [8.5, 2.5, 0.26, 1, 1], [8.9, 1.8, 0.2, 1, 1],
]);
const REAR: [number, number][] = [[5.9, TAIL], [6.1, -8.2], [6.35, -7], [6.55, -5], [6.7, -1.65], [7.4, -1.4], [8, -1.05], [8.5, 0.57], [8.8, 1.4], [8.9, 1.5]];
const rear = (x: number) => { const i = REAR.findIndex((q) => q[0] >= x); if (i <= 0) return TAIL; const [a, b] = [REAR[i - 1]!, REAR[i]!]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); };
export const TU160_GLOVE: Foil[] = wing([0.95, 1.02, 1.1, 1.2, 1.3, 1.4, 1.5, 1.8, 2.17, 2.57, 3, 3.43, 3.95, 4.46, 5, 5.6, 6.1, 6.55, 6.7, 7.4, 8, 8.3, 8.5, 8.7, 8.82, 8.88].map((x) => { const e = secAt(EDGE, x), chord = e.y - rear(x), end = x > 8.5 ? Math.sqrt(1 - ((x - 8.5) / 0.4) ** 2) : 1; return [x, 0, e.y, chord, (2 * e.w * (0.45 + 0.55 * end)) / chord, 0, 0]; }));

const UNDER = body([[0, -0.738, 1, 1, 1], [1.5, -0.732, 1, 1, 1], [2.5, -0.68, 1, 1, 1], [3.2, -0.63, 1, 1, 1], [4, -0.55, 1, 1, 1], [5.5, -0.42, 1, 1, 1], [7, -0.32, 1, 1, 1], [8.9, -0.21, 1, 1, 1]]);
const plain = (x: number, z: number, side: 1 | -1): number => {
  let i = 0;
  while (i < TU160_GLOVE.length - 2 && TU160_GLOVE[i + 1]!.le[0] < x) i++;
  const a = TU160_GLOVE[i]!.le[0], f = foilAt(TU160_GLOVE, i + clamp((x - a) / (TU160_GLOVE[i + 1]!.le[0] - a)));
  return foilPoint(f, clamp((f.le[2] - z) / f.c), side)[1];
};
export const roofAt = (b: Body, x: number, z: number): number => { const s = secAt(b, z); return s.y + s.t * (1 - Math.min(1, Math.abs(x) / s.w) ** s.n) ** (1 / s.n); };

/** How far the skin of the wing root stands off its aerofoil: a hollow curve up to the fuselage above, a flat belly below. */
export const tu160Blend = (fuselage: Body) => (x: number, z: number, upper: boolean): number => {
  const ahead = secAt(EDGE, x).y - z;
  if (!upper) {
    if (x > 6.56) return 0;
    const d = clamp(ahead / 5), round = Math.sqrt(1 - (1 - d) ** 2) * ease((z - TAIL) / 2), want = round * (secAt(UNDER, x).y + 0.35 * (1 - ease((x - 0.97) / 0.14)));
    return (want - plain(x, z, -1)) * (1 - ease((x - 5.9) / 0.65));
  }
  const s = secAt(fuselage, z), at = 0.8 * s.w, base = plain(x, z, 1), fade = ease(ahead / 2.2) * ease((z - TAIL) / 3);
  if (x <= at) return (roofAt(fuselage, x, z) - 0.03 - base) * fade;
  const high = roofAt(fuselage, at, z) - 0.02 - plain(at, z, 1);
  if (high <= 0) return 0;
  const fall = ((roofAt(fuselage, at - 0.05, z) - roofAt(fuselage, at + 0.05, z)) / 0.1) / high;
  return high * Math.exp(-Math.max(0.7, fall) * (x - at)) * fade * (1 - ease((x - 4.5) / 1.5));
};

const LEAN = body([[2.95, 0, 0.01, 1, 1], [0.5, 0.18, 0.06, 1, 1], [-3, 0.34, 0.1, 1, 1], [-6, 0.3, 0.14, 1, 1], [-8.9, 0.1, 0.06, 1, 1]]);
/** The nacelle's own shape on top of its sections: walls that lean in below, a sloping floor, two barrels at the rear. */
export function tu160Pod(s: Sec, a: number): V3 {
  const [x, y, z] = secPoint(s, a), lean = secAt(LEAN, z), low = clamp((-1 - y) / 1.05), side = (x - s.x) / s.w, split = ease((-z - 2) / 6);
  const pinch = side > 0 ? lean.y : lean.w;
  return [x - side * pinch * low ** 1.3, y + 0.065 * side * low + 0.3 * split * low * Math.exp(-(((x - s.x) / 0.4) ** 2)), z];
}
