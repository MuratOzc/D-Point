import * as THREE from 'three';
import type { V3 } from '../../../core/types/ids.ts';
import { add, type AirBuilder, type Style } from '../air/build.ts';

const TAU = Math.PI * 2;
export interface Airscrew {
  r: number; blades: number;
  chord: [r: number, width: number][];
  twist: [root: number, tip: number];
  blade: number; tip?: number; tipFrom?: number;
  cuff?: number;
  round?: number;
}
const between = (rows: [number, number][], x: number): number => {
  let i = 0;
  while (i < rows.length - 2 && rows[i + 1][0] < x) i++;
  const [a, b] = [rows[i], rows[i + 1]], u = Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0])));
  return a[1] + (b[1] - a[1]) * u;
};
const FOIL: [number, number][] = [[0.5, 0], [0.38, 0.62], [0.15, 1], [-0.15, 0.8], [-0.5, 0], [-0.15, -0.3], [0.15, -0.4], [0.38, -0.3]];

export function airscrew(b: AirBuilder, p: V3, o: Airscrew): void {
  const root = o.chord[0][0], from = o.tipFrom ?? 0.93, N = 22;
  const end = o.round ?? 0, neck = o.r - end, arc = end ? 8 : 0;
  const radii = Array.from({ length: N + 1 }, (_, k) => (k > N - arc ? neck + end * Math.sin(((k - N + arc) / arc) * 0.49 * Math.PI) : root + (neck - root) * (k / (N - arc)) ** 0.85));
  const width = (r: number) => between(o.chord, r) * (r > neck ? Math.sqrt(Math.max(0, 1 - ((r - neck) / end) ** 2)) : 1);
  b.node('prop', p, [0, 0, 1], 26, () => {
    for (let i = 0; i < o.blades; i++) {
      const a = (i / o.blades) * TAU - Math.PI / 2, out: V3 = [Math.cos(a), Math.sin(a), 0], tan: V3 = [-Math.sin(a), Math.cos(a), 0];
      const rows = radii.map((r) => {
        const f = (r - root) / (o.r - root), ch = Math.max(0.012, width(r)), th = 0.02 + 0.085 * (1 - f) ** 3 + ch * 0.035;
        const be = ((o.twist[0] + (o.twist[1] - o.twist[0]) * f ** 0.6) * Math.PI) / 180;
        const cd: V3 = [tan[0] * Math.cos(be), tan[1] * Math.cos(be), Math.sin(be)], nd: V3 = [-tan[0] * Math.sin(be), -tan[1] * Math.sin(be), Math.cos(be)], at = add(p, out, r);
        return FOIL.map(([u, v]) => add(add(at, cd, u * ch), nd, v * th * 0.5));
      });
      const cut = o.tip === undefined ? N : radii.findIndex((r) => r >= o.r * from);
      b.rings(rows.slice(0, cut + 1), { mat: 'decal', color: o.blade });
      if (cut < N) b.rings(rows.slice(cut), { mat: 'decal', color: o.tip });
      if (o.cuff) b.rod({ mat: 'decal', color: o.blade }, add(p, out, root - 0.1), add(p, out, root + 0.05), o.cuff, o.cuff * 0.9, 14);
    }
  });
  const flat = add(p, [0, 0, 0.02]);
  b.node('propdisc', flat, [0, 0, 1], 7, () => blur(b, flat, o));
}
function blur(b: AirBuilder, p: V3, o: Airscrew): void {
  const root = o.chord[0][0], m = 16 * o.blades, pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], tip = new THREE.Color(o.tip ?? o.blade);
  const rows = [0, 0.12, 0.3, 0.55, 0.8, 0.915, 0.93, 0.985, 1];
  rows.forEach((f, i) => {
    const r = root + (o.r - root) * f, cover = Math.min(0.75, (o.blades * 0.2) / (TAU * r)), edge = f >= 1 ? 0 : f === 0 ? 0.4 : 1;
    for (let j = 0; j <= m; j++) {
      const a = (j / m) * TAU, u = ((j / 16) % 1) - 0.5;
      pos.push(Math.cos(a) * r, Math.sin(a) * r, 0);
      nor.push(0, 0, 1);
      if (f >= 0.93) col.push(tip.r * 0.55, tip.g * 0.55, tip.b * 0.55); else col.push(0.028, 0.029, 0.03);
      col.push(edge * cover * (0.42 + 1.05 * Math.exp(-u * u * 30)));
      if (i < rows.length - 1 && j < m) { const q = i * (m + 1) + j; idx.push(q, q + m + 2, q + 1, q, q + m + 1, q + m + 2); }
    }
  });
  b.raw('blur', pos, nor, col, idx, p);
}
