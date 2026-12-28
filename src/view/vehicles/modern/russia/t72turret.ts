import type { ArmorPlate } from '../../../../core/types/armour.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import type { Detailer } from '../detail.ts';
import { kord, latch } from '../fittings.ts';
import { facets, line3 } from './parts.ts';

const Q = Math.PI / 2, UP: V3 = [0, 1, 0];

/** One reactive box of the side row: flat front, bevelled upper edge, bolts in the corners. */
export function rowBox(d: Detailer, p: ArmorPlate, side: 1 | -1): void {
  const [a, b] = [...new Map(p.verts.map((v) => [v[2], v])).values()].sort((v, w) => w[2] - v[2]) as [V3, V3], ys = p.verts.map((v) => v[1]), [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const len = Math.hypot(b[0] - a[0], b[2] - a[2]), t: V3 = [(b[0] - a[0]) / len, 0, (b[2] - a[2]) / len], out: V3 = [-t[2] * side, 0, t[0] * side], deep = 0.24;
  const at = (k: number, y: number, h: number): V3 => [a[0] + t[0] * k + out[0] * h, y, a[2] + t[2] * k + out[2] * h], row = (k: number): V3[] => [at(k, y0, -deep), at(k, y0, 0.01), at(k, y1 - 0.09, 0.015), at(k, y1, -0.08), at(k, y1, -deep)];
  const [r0, r1] = [row(0.006), row(len - 0.006)];
  d.era(p.id, () => {
    facets(d, [r0, r1], 'paint', true);
    for (const r of [r0, r1]) facets(d, [[r[0]!, r[1]!, r[2]!], [r[4]!, r[3]!, r[2]!]]);
    for (const [k, y] of [[0.05, y0 + 0.05], [len - 0.05, y0 + 0.05], [0.05, y1 - 0.13], [len - 0.05, y1 - 0.13]] as const) d.stand(at(k, y, 0.012), out, () => { d.nut([0, 0, 0], 0.016); }, UP);
  });
}
export function sosnaShut(d: Detailer, c: V3, w = 0.38): void {
  d.place(c, () => {
    d.prism('paint', [[0.2, -0.06], [0.2, 0.3], [-0.12, 0.3], [-0.2, 0.24], [-0.22, -0.06]], 0, w, 0.018);
    d.bb('paint', [0, 0.14, 0.21], [w * 0.86, 0.25, 0.03], 0.006).block('paint', [0, 0.295, 0.03], [w + 0.03, 0.02, 0.42], { ch: 0.006 });
    for (const x of [-0.4, 0.4]) for (const y of [0.05, 0.14, 0.23]) d.stand([x * w * 0.92, y, 0.226], [0, 0, 1], () => { d.nut([0, 0, 0], 0.012); }, UP);
    latch(d, [w / 2, 0.14, 0], [Q, Q, 0]);
  });
}
/** Commander's ring with sunk vision blocks and the slim NSVT on its swinging cradle. */
export function nsvt(d: Detailer, c: V3): void {
  d.place(c, () => {
    d.vase('paint', [[0.42, -0.08], [0.41, 0.03], [0.37, 0.06], [0.355, 0.13], [0.33, 0.15], [0.29, 0.155], [0.29, 0.18], [0.24, 0.2], [0, 0.215]], 28);
    for (const a of [-1.2, -0.6, 0, 0.6, 1.2, 3.14]) d.place([0, 0, 0], [0, a, 0], () => { d.bb('paint', [0, 0.1, 0.35], [0.16, 0.07, 0.05], 0.008).bb('lens', [0, 0.1, 0.377], [0.12, 0.035, 0.006], 0); });
    d.handle([0, 0.2, -0.1], 0.14, 0.035).bb('paint', [0, 0.16, -0.31], [0.22, 0.05, 0.08], 0.008);
    for (const x of [-0.12, 0.12]) d.bar('paint', [x, 0.12, 0.3], [x, 0.34, 0.4], 0.03, 0.05).rod('paint', [x, 0.36, 0.46], [x, 0.3, -0.02], 0.026, 9);
    d.rod('paint', [-0.16, 0.35, 0.4], [0.16, 0.35, 0.4], 0.028, 9).bar('paint', [0, 0.34, 0.5], [0, 0.34, 0.0], 0.1, 0.03);
    d.place([0, 0.41, 0.34], () => { kord(d, 1.0, { box: -1 }); });
    d.place([-0.22, 0.24, 0.24], () => { d.block('paint', [0, 0, 0], [0.13, 0.24, 0.32], { ch: 0.012 }); for (let i = 0; i < 4; i++) d.bx('paint', [-0.066, 0.05 + i * 0.045, 0], [0.01, 0.014, 0.28]); });
    d.place([0.25, 0.32, 0.36], () => { d.turned('paint', [[0, -0.12], [0.07, -0.1], [0.115, -0.02], [0.12, 0.05], [0.108, 0.055], [0, 0.058]], 18).bar('paint', [0, -0.04, -0.05], [-0.1, -0.16, -0.08], 0.03, 0.03); });
    d.bar('paint', [0.05, 0.44, 0.14], [0.05, 0.58, 0.12], 0.025, 0.025, [0, 0, 1]).bb('paint', [0.05, 0.62, 0.14], [0.13, 0.11, 0.1], 0.02).pane([0.05, 0.62, 0.19], 0.07, 0.05, { rim: 0.01, depth: 0.012 });
  });
}
export function ringCage(d: Detailer, ring: readonly V3[], tall: number, rows: number): void {
  ring.slice(1).forEach((q, k) => {
    const p = ring[k]!, long = Math.hypot(q[0] - p[0], q[2] - p[2]), n = Math.max(2, Math.round(long / 0.42) + 1), flat = Math.abs(q[0] - p[0]) > Math.abs(q[2] - p[2]);
    for (let i = 0; i < rows; i++) { const y = p[1] + (tall * i) / (rows - 1); d.bar('paint', [p[0], y, p[2]], [q[0], y, q[2]], 0.045, 0.012); }
    for (let i = 0; i < n; i++) { const c = line3(p, q, 0.02 + (0.96 * i) / (n - 1)); d.bar('paint', [c[0], c[1] - 0.012, c[2]], [c[0], c[1] + tall + 0.012, c[2]], 0.04, 0.016, flat ? [0, 0, 1] : [1, 0, 0]); for (const y of [0.09, tall - 0.08]) d.rod('paint', [c[0], c[1] + y, c[2]], [c[0] * 0.86, c[1] + y, c[2] + (flat ? 0.14 : 0.02)], 0.013, 6); }
  });
}
/** Soft wrinkled canvas from the turret roof down to a clamp round the barrel. */
export function sleeve(d: Detailer): void {
  d.on('gun');
  const fold = (rx: number, ry: number, z: number, y: number, k = 0.05): V3[] => Array.from({ length: 20 }, (_, i): V3 => { const a = (i / 20) * Math.PI * 2, w = 1 + k * Math.sin(i * 2.7 + z * 17); return [Math.cos(a) * rx * w, y + Math.sin(a) * ry * w, z + 0.012 * Math.sin(i * 1.9)]; });
  d.skin('tarp', [fold(0.42, 0.36, 0.02, 0.05), fold(0.42, 0.34, 0.3, 0.03), fold(0.36, 0.29, 0.48, 0.0), fold(0.35, 0.27, 0.58, -0.02, 0.08), fold(0.27, 0.23, 0.7, -0.01, 0.07), fold(0.26, 0.21, 0.78, 0, 0.08), fold(0.18, 0.17, 0.9, 0), fold(0.15, 0.15, 0.98, 0, 0.02)], [1, 0, 0], { closed: true });
  d.turned('paint', [[0.13, 0.95], [0.156, 0.955], [0.156, 1.0], [0.13, 1.005]], 20);
  d.turned('paint', [[0.075, 0.42], [0.075, 0.56], [0.05, 0.57], [0.045, 0.5]], [-0.44, 0.03, 0], [0, -0.35, 0], 14).turned('dark', [[0.05, 0.5], [0, 0.5]], [-0.44, 0.03, 0], [0, -0.35, 0], 12);
}
