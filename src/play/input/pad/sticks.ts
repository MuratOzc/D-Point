import { clamp } from '../../../core/math.ts';

const DEAD = 0.13, FULL = 0.94, FINE = 0.22;
const CROSS_DEAD = 0.14, CROSS_MORE = 0.16, CROSS_FULL = 0.86;

/** Aiming: a round dead zone, fine near the middle, quick at the edge. */
export function aimCurve(x: number, y: number): [number, number] {
  const r = Math.hypot(x, y);
  if (r <= DEAD) return [0, 0];
  const t = clamp((r - DEAD) / (FULL - DEAD), 0, 1), k = (FINE * t + (1 - FINE) * t ** 3) / r;
  return [x * k, y * k];
}
/** Driving and flying: a stick pushed one way must not leak into the other. */
export function crossed(x: number, y: number): [number, number] {
  const one = (v: number, other: number) => { const dead = CROSS_DEAD + CROSS_MORE * Math.abs(other); return Math.sign(v) * clamp((Math.abs(v) - dead) / (CROSS_FULL - dead), 0, 1); };
  return [one(x, y), one(y, x)];
}
