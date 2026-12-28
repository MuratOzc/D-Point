import { Matrix4 } from 'three';
import type { ArmorPlate } from '../../../../core/types/armour.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { polyNormal } from '../../../../content/blueprint.ts';
import type { MatKey } from '../../kit.ts';
import type { Detailer } from '../detail.ts';
import { hinge } from '../fittings.ts';
import { cross3, mid3, sub3, unit3 } from '../soup.ts';

const Q = Math.PI / 2, UP: V3 = [0, 1, 0];

/** Flat faces between rows of points, seen from both sides. */
export function facets(d: Detailer, rows: readonly (readonly V3[])[], mat: MatKey = 'paint', closed = false): void {
  d.soup(mat, (s) => {
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < rows[i]!.length - (closed ? 0 : 1); j++) {
      const k = (j + 1) % rows[i]!.length, [a, b, c, e] = [rows[i]![j]!, rows[i]![k]!, rows[i + 1]![k]!, rows[i + 1]![j]!];
      for (const t of [[a, b, c], [a, c, e]] as const) {
        const g = cross3(sub3(t[1], t[0]), sub3(t[2], t[0]));
        if (Math.hypot(...g) < 1e-7) continue;
        const n = unit3(g), m: V3 = [-n[0], -n[1], -n[2]];
        s.tri(...t, n, n, n); s.tri(...t, m, m, m);
      }
    }
  });
}
export const line3 = (a: V3, b: V3, t: number): V3 => mid3(a, b, t);

export function net(d: Detailer, pts: readonly V3[], drop: number, rows = 3, step = 0.115): void {
  pts.slice(1).forEach((b, k) => {
    const a = pts[k]!, t = sub3(b, a), len = Math.hypot(...t), n = Math.max(1, Math.round(len / step)), u = unit3(t), out = unit3(cross3(UP, u)), w = 0.007;
    d.soup('base', (s) => {
      const both = (p: V3, q: V3, r: V3, e: V3) => { s.quad(p, q, r, e, out); s.quad(p, q, r, e, [-out[0], -out[1], -out[2]]); };
      const at = (i: number, j: number): V3 => { const f = i / n, sway = Math.sin(i * 2.4 + k + j) * 0.012 * j; return [a[0] + t[0] * f + out[0] * sway, a[1] + t[1] * f - (drop * j) / rows, a[2] + t[2] * f + out[2] * sway]; };
      const off = (p: V3, x: number, y: number): V3 => [p[0] + u[0] * x, p[1] + y, p[2] + u[2] * x];
      for (let i = 0; i <= n; i++) {
        both(off(at(i, 0), -w, 0), off(at(i, 0), w, 0), off(at(i, rows), w, -0.03), off(at(i, rows), -w, -0.03));
        for (let j = 1; j <= rows; j++) {
          const p = at(i, j), g = 0.02;
          both(off(p, -g, 0), off(p, 0, g), off(p, g, 0), off(p, 0, -g));
          if (i < n) { const q = at(i + 1, j); both(off(p, 0, -w), off(q, 0, -w), off(q, 0, w), off(p, 0, w)); }
        }
      }
    });
  });
}

export interface SkirtPlan { x: number; joints: readonly number[]; slots?: boolean; seam?: number; hem: number; tip: number; notch: number; }
/** Two rows of flat panels over the reactive plates, a hinged strip with saw teeth below. */
export function sawSkirt(d: Detailer, of: ReadonlyMap<string, ArmorPlate>, p: SkirtPlan, thick = 0.035): void {
  for (const s of ['l', 'r'] as const) for (let i = 0; i < p.joints.length - 1; i++) {
    const a = of.get(`era_skirt_${i}_${s}`)!, [f0, f1, r0, r1] = [...a.verts].sort((v, w) => w[2] - v[2] || v[1] - w[1]) as [V3, V3, V3, V3], sx = Math.sign(f0[0]), out = (q: V3[]) => (polyNormal(q)[0] * sx > 0 ? q : [...q].reverse());
    d.era(a.id, () => {
      if (p.seam) { const y = p.seam, m = (v: V3): V3 => [v[0], y, v[2]]; for (const q of [[f0, r0, m(r0), m(f0)], [m(f0), m(r0), r1, f1]]) d.panel('paint', out(q), thick, { inset: 0.004, ch: 0.006 }); }
      else d.panel('paint', out([f0, r0, r1, f1]), thick, { inset: 0.004, ch: 0.006 });
      for (const v of [f1, r1]) d.stand([v[0] + sx * thick, v[1] - 0.07, v[2] + (v === f1 ? -0.07 : 0.07)], [sx, 0, 0], () => { d.nut([0, 0, 0], 0.016); }, UP);
    });
  }
  d.both(() => {
    for (let i = 0; i < p.joints.length - 1; i++) {
      const z = p.joints[i]!, e = p.joints[i + 1]!, m = (z + e) / 2;
      d.prism('paint', [[z - 0.004, p.hem], [z - 0.004, p.notch], [m + 0.03, p.tip], [m - 0.03, p.tip], [e + 0.004, p.notch], [e + 0.004, p.hem]], p.x + 0.012, 0.034, 0);
      if (p.slots) d.bx('dark', [p.x + 0.03, p.notch + 0.09, z - 0.12], [0.006, 0.06, 0.13]);
      d.rod('paint', [p.x + 0.036, p.hem, z - 0.1], [p.x + 0.036, p.hem, e + 0.1], 0.009, 5);
      d.place([p.x + 0.04, p.hem, z], () => { d.bx('paint', [0, 0, 0], [0.03, 0.06, 0.05]).rod('dark', [0.012, -0.012, -0.07], [0.012, -0.012, 0.07], 0.013, 6); });
    }
  });
}
/** Slats across an armour plate that stands on edge, cut off by its outline. */
export function bars(d: Detailer, p: ArmorPlate, gap: number, posts: number[], wall: number, o: { deep?: number; thick?: number } = {}): void {
  const x = p.verts[0]![0], sx = Math.sign(x), ys = p.verts.map((v) => v[1]), [lo, hi] = [Math.min(...ys), Math.max(...ys)], n = Math.max(1, Math.round((hi - lo) / gap)), deep = o.deep ?? 0.05, thick = o.thick ?? 0.012;
  const cut = (axis: 1 | 2, at: number): [number, number] | null => {
    const k = axis === 1 ? 2 : 1, hits = p.verts.flatMap((v, i) => { const w = p.verts[(i + 1) % p.verts.length]!, [a, b] = [v[axis], w[axis]]; return (a - at) * (b - at) <= 0 && Math.abs(a - b) > 1e-6 ? [v[k] + ((w[k] - v[k]) * (at - a)) / (b - a)] : []; });
    return hits.length > 1 ? [Math.min(...hits), Math.max(...hits)] : null;
  };
  for (let i = 0; i <= n; i++) { const y = lo + 0.002 + ((hi - lo - 0.004) * i) / n, r = cut(1, y); if (r && r[1] - r[0] > 0.05) d.bar('paint', [x, y, r[0]], [x, y, r[1]], deep, thick, UP); }
  for (const z of posts) { const r = cut(2, z); if (!r) continue; d.bar('paint', [x - sx * 0.01, r[0], z], [x - sx * 0.01, r[1], z], 0.045, 0.016, [sx, 0, 0]); for (const y of [r[0] + 0.12, r[1] - 0.1]) d.rod('paint', [wall * sx, y, z], [x, y, z], 0.013, 6); }
}

export type Station = readonly [z: number, pts: readonly (readonly [x: number, y: number, dz?: number])[]];
export const stations = (list: readonly Station[]): V3[][] => list.map(([z, pts]) => pts.map(([x, y, dz]): V3 => [x, y, z + (dz ?? 0)]));

export function hood(d: Detailer, z: number, y: number, x: number): void {
  d.prism('paint', [[z + 0.2, y], [z + 0.24, y - 0.26], [z - 0.24, y - 0.26], [z - 0.2, y]], x + 0.07, 0.04, 0.008);
  facets(d, [[[x - 0.1, y + 0.015, z + 0.2], [x - 0.1, y + 0.015, z - 0.2]], [[x + 0.09, y, z + 0.2], [x + 0.09, y, z - 0.2]]]);
  for (const s of [-1, 1]) facets(d, [[[x - 0.1, y + 0.015, z + s * 0.2], [x + 0.09, y, z + s * 0.2]], [[x - 0.1, y - 0.24, z + s * 0.23], [x + 0.09, y - 0.26, z + s * 0.24]]]);
  for (const k of [-0.12, 0, 0.12]) d.bx('paint', [x + 0.092, y - 0.13, z + k], [0.012, 0.18, 0.03]);
  d.bx('rust', [x - 0.01, y - 0.2, z], [0.12, 0.02, 0.4]);
}
/** A lamp in a hoop guard on the glacis: `dark` for the infrared one, else a hooded driving lamp. */
export function gloomLamp(d: Detailer, c: V3, r: number, dark: boolean): void {
  d.place(c, () => {
    d.turned('paint', [[0, -r * 1.3], [r * 0.7, -r * 1.1], [r, -r * 0.4], [r, r * 0.4], [r * 0.86, r * 0.42], [r * 0.82, r * 0.2]], 18);
    d.turned(dark ? 'black' : 'lamp', [[r * 0.84, r * 0.22], [0, r * 0.26]], 16);
    if (!dark) for (const y of [0.05, 0.5]) d.bb('paint', [0, y * r, r * 0.5], [r * 1.7, r * 0.12, r * 0.42], [0.25, 0, 0], 0.004);
    d.post('paint', [0, -r * 1.9, -r * 0.3], 0.024, r, 7);
    for (const k of [-1.35, 1.35]) d.wire('paint', [[k * r, -r * 1.7, r * 0.9], [k * r, r * 0.9, r * 0.8], [k * r, r * 1.35, r * 0.3], [k * r, r * 1.1, -r * 1.5]], 0.013, 5);
    for (const [y, z] of [[1.2, 0.6], [1.3, -0.4]] as const) d.rod('paint', [-r * 1.35, y * r, z * r], [r * 1.35, y * r, z * r], 0.013, 5);
  });
}
export function noseWork(d: Detailer, o: { y: number; z: number; half: number }): void {
  const { y, z, half } = o;
  d.bb('paint', [0, y, z], [half * 2, 0.13, 0.09], [-0.12, 0, 0], 0.014);
  for (let i = 0; i < 6; i++) d.place([-half * 0.84 + (i * half * 1.68) / 5, y, z + 0.045], () => { d.turned('paint', [[0.042, 0], [0.042, 0.008], [0.03, 0.01]], 12).turned('steel', [[0.024, 0], [0.024, 0.022], [0, 0.024]], 6); });
  for (const x of [-0.92, -0.46, -0.155, 0.155, 0.46, 0.92]) d.rod('paint', [x, y - 0.06, z - 0.01], [x, y - 0.21, z - 0.09], 0.03, 8).rod('steel', [x, y - 0.12, z - 0.02], [x, y - 0.24, z - 0.09], 0.021, 7);
  d.both(() => {
    d.wire('paint', [[0.66, y - 0.05, z - 0.01], [0.66, y - 0.1, z + 0.08], [0.66, y - 0.19, z + 0.07], [0.66, y - 0.22, z - 0.03]], 0.034, 7);
    d.bb('paint', [0.79, y - 0.02, z + 0.04], [0.34, 0.025, 0.09], [0, -0.35, 0.05], 0.004);
    for (const x of [0.42, 0.98]) d.prism('paint', [[z - 0.14, y - 0.17], [z - 0.02, y - 0.2], [z + 0.02, y - 0.36], [z - 0.08, y - 0.38]], x, 0.07, 0.01).rod('steel', [x - 0.06, y - 0.33, z - 0.02], [x + 0.06, y - 0.33, z - 0.02], 0.018, 7);
  });
  d.slab('paint', [[-1.02, y - 0.2, z - 0.07], [-1.02, y - 0.29, z - 0.07], [-0.28, y - 0.31, z - 0.07], [0, y - 0.39, z - 0.07], [0.28, y - 0.31, z - 0.07], [1.02, y - 0.29, z - 0.07], [1.02, y - 0.2, z - 0.07]] as V3[], 0.045, 0.01);
}
export function rack(d: Detailer, z: number, w: number, y0: number, y1: number, tilt: number, panels: number, rows = 6): void {
  const step = (w * 2) / panels, at = (x: number, k: number): V3 => [x, y0 + (y1 - y0) * k, z + tilt * (1 - k)];
  for (let i = 0; i < panels; i++) {
    const [a, b] = [-w + step * i + 0.02, -w + step * (i + 1) - 0.02];
    for (let j = 0; j < rows; j++) d.bar('paint', at(a, j / (rows - 1)), at(b, j / (rows - 1)), 0.05, 0.012, UP);
    for (const x of [a + 0.03, b - 0.03]) d.bar('paint', at(x, -0.03), at(x, 1.03), 0.035, 0.014, [0, 0, 1]);
  }
}
/** The 2A46M: the evacuator is hardly thicker than the sleeve and lies between narrow clamp rings. */
export function barrel2a46(d: Detailer, evac: readonly [number, number], from = 0.8): void {
  const [a, b] = evac;
  d.on('barrel');
  d.turned('paint', [[0.13, from], [0.128, from + 0.3], [0.118, from + 0.34], [0.114, a - 0.09], [0.125, a - 0.085], [0.125, a - 0.055], [0.118, a - 0.05], [0.118, a - 0.03], [0.128, a - 0.025], [0.128, a + 0.01], [0.119, a + 0.02], [0.118, b - 0.02], [0.127, b - 0.01], [0.127, b + 0.025], [0.113, b + 0.03], [0.113, b + 0.05], [0.12, b + 0.055], [0.12, b + 0.085], [0.099, b + 0.1], [0.091, 4.8], [0.099, 4.81], [0.099, 4.86], [0.092, 4.87], [0.092, 5.07], [0.088, 5.1], [0.068, 5.1], [0.064, 5.09]], 26);
  d.turned('dark', [[0.0645, 5.092], [0.062, 4.75], [0, 4.75]], 16);
  for (const [p, q, r] of [[from + 0.45, a - 0.14, 0.114], [b + 0.14, 4.76, 0.096]] as const) for (const x of [-0.012, 0.012]) d.bar('paint', [x, r, p], [x, r - (q > 4 ? 0.004 : 0), q], 0.012, 0.018, UP);
  d.both(() => { d.bb('paint', [0.045, 0.097, 4.95], [0.022, 0.05, 0.1], 0.006); });
  d.bb('paint', [0, 0.106, 4.99], [0.08, 0.035, 0.05], 0.006);
}
export const lids = (d: Detailer, x: number, y: number, list: readonly (readonly [z: number, l: number])[], w: number): void => {
  for (const [z, l] of list) { d.block('paint', [x, y, z], [w, 0.022, l], { ch: 0.008 }); d.handle([x, y + 0.02, z], 0.16, [0, Q, 0], 0.03); hinge(d, [x - w / 2 + 0.03, y + 0.02, z], 0.18, [0, Q, 0]); }
};
/** The wind sensor on its stepped mast, with the round station lamp at its side. */
export function stepMast(d: Detailer, at: V3, o: { tall?: number; bare?: boolean } = {}): void {
  d.within(new Matrix4().makeScale(1, o.tall ?? 1, 1).setPosition(...at), () => {
    d.vase('paint', [[0.07, 0], [0.07, 0.02], [0.035, 0.03], [0.035, 0.32], [0.05, 0.33], [0.05, 0.4], [0.032, 0.41], [0.032, 0.62], [0.055, 0.64], [0.055, 0.68], [0.038, 0.7], [0.05, 0.74], [0.062, 0.76], [0.062, 0.9], [0.03, 0.93], [0.024, 1.03], [0.04, 1.04], [0.04, 1.09], [0, 1.1]], 12);
    if (o.bare) { d.bb('paint', [0, 0.2, 0.04], [0.09, 0.3, 0.09], 0.008); for (let i = 0; i < 6; i++) d.bx('paint', [0, 0.1 + i * 0.045, 0.04], [0.12, 0.014, 0.12]); return; }
    d.block('paint', [0, 0.65, 0], [0.32, 0.02, 0.1], { ch: 0.004 }).bb('paint', [0, 0.17, 0.05], [0.07, 0.2, 0.07], 0.006);
    for (const x of [-0.13, 0.13]) d.bb('paint', [x, 0.63, 0], [0.05, 0.05, 0.06], 0.006);
    d.turned('paint', [[0, -0.05], [0.07, -0.03], [0.09, 0.02], [0.09, 0.05], [0, 0.055]], [-0.16, 0.36, -0.05], [0, 2.6, 0], 14).rod('paint', [-0.14, 0.36, -0.04], [0, 0.36, 0], 0.02, 6);
  });
}
export function whip(d: Detailer, c: V3, tall: number, thick: number): void {
  d.vase('paint', [[0.085, -0.02], [0.085, 0.05], [0.06, 0.07], [0.05, 0.12]], c, 14).vase('dark', [[0.036, 0.12], [0.03, 0.3], [0.02, 0.36]], c, 10).rod('dark', [c[0], c[1] + 0.34, c[2]], [c[0], c[1] + tall, c[2]], thick, 6, thick * 0.6);
}
