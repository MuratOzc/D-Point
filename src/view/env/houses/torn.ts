import type { Tear } from './surfaces.ts';

export type P2 = readonly [number, number];
export const mix = (a: P2, b: P2, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
export const gap = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const dice = (...v: number[]) => { let h = 2166136261; for (const x of v) h = Math.imul(h ^ Math.round(x * 97.31 + 0.217), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822519) + 0x9e3779b9; h ^= h >>> 13; return ((h >>> 0) % 65536) / 65536; }; };

export function torn(a: P2, b: P2, tear: Tear, tooth: readonly [number, number], amp: number, key: number) {
  const len = gap(a, b);
  if (tear === 'none' || len < 0.12 || amp < 0.02) return [a, b];
  const flip = a[0] > b[0] + 1e-4 || (Math.abs(a[0] - b[0]) <= 1e-4 && a[1] > b[1]), p = flip ? b : a, q = flip ? a : b, rnd = dice(key, p[0], p[1], q[0], q[1]), upright = Math.abs(p[0] - q[0]) < len * 0.3;
  const nx = -(q[1] - p[1]) / len, ny = (q[0] - p[0]) / len, at = (t: number, o: number): P2 => { const m = mix(p, q, t); return [m[0] + nx * o, m[1] + ny * o]; }, out = [p], n = Math.max(2, Math.round(len / tooth[0])), d = Math.min(tooth[1], amp);
  if (tear === 'splinter' && upright) return [a, b];
  if (tear === 'block') {
    let t = 0;
    for (let i = 0; i < n; i++) { const e = i === n - 1 ? 1 : (i + 1 + (rnd() - 0.5) * 0.5) / n, o = (i % 2 ? 1 : -1) * d * (0.35 + 0.65 * rnd()); out.push(at(t, o), at(e, o)); t = e; }
  } else for (let i = 1; i < n * (tear === 'crack' ? 1 : 2); i++) out.push(at((i + (rnd() - 0.5) * 0.6) / (n * (tear === 'crack' ? 1 : 2)), (rnd() - 0.5) * 2 * d * (tear === 'splinter' && i % 2 ? 1.2 : 0.8)));
  out.push(q);
  return flip ? out.reverse() : out;
}
