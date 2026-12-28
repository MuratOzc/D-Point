import type { ArmorPlate } from '../../../../core/types/armour.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { centroid, polyNormal } from '../../../../content/blueprint.ts';
import { shift } from '../../../../content/modern/build.ts';
import { BRIM, CAGE, FOOT, LIP, SIDES, WALL } from '../../../../content/modern/russia/t90m.ts';
import type { Detailer } from '../detail.ts';
import { eye, hatch, kord, launchers, scope } from '../fittings.ts';
import { mid3 } from '../soup.ts';
import { barrel2a46, facets, line3, net, stepMast, whip } from './parts.ts';
import { quadOf, seamOf } from './shared.ts';

const Q = Math.PI / 2, UP: V3 = [0, 1, 0];
const flip = (v: V3, s: string): V3 => (s === 'l' ? v : [-v[0], v[1], v[2]]);

function armour(d: Detailer, of: ReadonlyMap<string, ArmorPlate>) {
  for (const s of ['l', 'r'] as const) {
    for (const row of ['up', 'low'] as const) for (let i = 0; i < 4; i++) {
      const a = of.get(`era_${row}_${i}a_${s}`)!, b = of.get(`era_${row}_${i}b_${s}`)!, up = row === 'up', t = up ? 0.05 : 0.03;
      for (const [p, o] of [[a, b], [b, a]] as const) d.era(p.id, () => { d.panel(up ? 'grip' : 'paint', shift(p.verts, up ? -0.02 : -t), t, { inset: 0.006, ch: 0.01, seam: seamOf(p.verts, o.verts) }); });
      if (up) d.era(a.id, () => { const q = quadOf(a.verts, b.verts), n = polyNormal(q); for (const v of q) d.stand(mid3(v, centroid(q), 0.17), n, () => { d.nut([0, 0.024, 0], 0.014); }); });
    }
    for (const i of [0, 1]) {
      const p = of.get(`era_top_${i}_${s}`)!;
      d.era(p.id, () => { d.bricks(shift(p.verts, -0.03), 2, 1, 0.055, { ch: 0.012, mat: 'grip', gap: 0.012 }); for (const v of p.verts) d.stand(mid3(v, centroid(p.verts), 0.16), polyNormal(p.verts), () => { d.nut([0, 0.022, 0], 0.018, 0.01); }); });
    }
    for (let i = 0; i < SIDES; i++) {
      const p = of.get(`era_side_${i}_${s}`)!, wide = p.verts.map((v): V3 => v);
      d.era(p.id, () => { d.bricks(shift(wide, -0.035), Math.abs(wide[0]![1] - wide[1]![1]) < 0.12 ? 2 : 1, Math.abs(wide[0]![1] - wide[1]![1]) < 0.12 ? 1 : 2, 0.04, { ch: 0.006, gap: 0.01 }); });
    }
    const lip = [BRIM[0], LIP[0], LIP[1]].map((v) => flip(v, s));
    for (let k = 0; k < 2; k++) {
      const [a, b] = [lip[k]!, lip[k + 1]!], n = k ? 5 : 4;
      for (let i = 0; i < n; i++) {
        const [p, q] = [line3(a, b, (i + 0.006) / n), line3(a, b, (i + 0.994) / n)], x = s === 'l' ? 1 : -1, out: V3 = k ? [x, 0, 0.04] : [x * 0.656, 0, 0.754];
        d.bar('paint', p, q, 0.035, 0.075, UP);
        for (const t of [0.12, 0.88]) d.stand([line3(p, q, t)[0] + out[0] * 0.017, line3(p, q, t)[1] + 0.008, line3(p, q, t)[2] + out[2] * 0.017], out, () => { d.nut([0, 0, 0], 0.013); }, UP);
      }
    }
    net(d, lip.map((v): V3 => [v[0], v[1] - 0.035, v[2]]), 0.3);
  }
  for (const h of [0.3, 0.52, 0.74]) { const at = (z: number): V3 => { const k = (z + 0.15) / -2.2; return [-1.79 + 0.11 * k + h * 0.12, 0.475 + h * 0.27, z]; }; d.bar('paint', at(-1.66), at(-2.32), 0.05, 0.022, UP); }
  d.both(() => {
    const [f, e, g] = [LIP[1], WALL[1], [1.343, 0.1, -2.35] as V3];
    facets(d, [[FOOT[1], LIP[0]], [g, f]]);
    facets(d, [[g, f, e, [1.0, 0.8, -2.35]], [[1.0, 0.1, -2.35], [1.0, 0.5, -2.35], [1.0, 0.78, -2.35], [1.0, 0.8, -2.35]]]);
    facets(d, [[WALL[0], [1.1, 0.825, -0.1]], [[1.562, 0.745, -1.25], [0.75, 0.801, -1.25]], [WALL[1], [0.75, 0.79, -2.35]]]);
    facets(d, [[LIP[0], WALL[0], [1.72, 0.52, -0.3]]]);
    facets(d, [[BRIM[0], [0.5, 0.72, 0.82], [0.5, 0.86, 0.22]], [FOOT[0], [0.42, 0.1, 0.8], [0.42, 0.6, 0.2]]]);
    d.bb('grip', [0.44, 0.63, 1.12], [0.17, 0.08, 0.52], [0.42, 0, 0], 0.012);
    d.place([0.72, 0.5, 1.17], () => {
      d.block('paint', [0, 0, -0.04], [0.24, 0.16, 0.2], { ch: 0.012 }).turned('black', [[0.062, 0.05], [0.062, 0.1], [0.045, 0.11], [0.04, 0.095], [0, 0.1]], [0.03, 0.085, 0], 16);
      d.post('paint', [0.03, 0.16, -0.04], 0.026, 0.03, 8);
    });
  });
}
function smoke(d: Detailer) {
  const tube = { r: 0.055, len: 0.24, pitch: 0.28, cap: 'black' as const };
  launchers(d, [-1.38, 0.83, -0.66], -0.6, [[-0.13, 0.09, 0], [0, 0.09, 0], [0.13, 0.09, 0], [-0.065, -0.03, 0], [0.065, -0.03, 0], [-0.19, -0.03, 0]], tube);
  launchers(d, [1.34, 0.8, -0.7], 0.55, [[-0.065, 0, 0], [0.065, 0, 0]], tube);
  launchers(d, [1.12, 0.98, -0.74], 0.5, [[-0.065, 0, 0], [0.065, 0, 0]], tube);
  d.bb('paint', [1.1, 0.88, -0.78], [0.2, 0.16, 0.12], [0, 0.5, 0], 0.01);
}
function cupola(d: Detailer) {
  d.place([-0.66, 0.8, -0.74], () => {
    d.vase('paint', [[0.42, -0.05], [0.42, 0.04], [0.395, 0.06], [0.36, 0.075], [0.345, 0.17], [0.37, 0.18], [0.37, 0.2], [0.33, 0.215], [0.3, 0.24], [0.17, 0.262], [0, 0.268]], 30);
    for (let i = 0; i < 8; i++) d.place([0, 0, 0], [0, (i / 8) * Math.PI * 2, 0], () => { d.bb('lens', [0, 0.125, 0.352], [0.16, 0.055, 0.02], [-0.12, 0, 0], 0.004); for (const x of [-0.1, 0.1]) d.bb('paint', [x, 0.125, 0.352], [0.03, 0.09, 0.03], [-0.12, 0, 0], 0.004); });
    d.boltRing([0, 0.226, 0], 0.27, 8, 0.014);
    d.rod('paint', [-0.17, 0.285, 0.31], [0.17, 0.285, 0.31], 0.042, 12);
    for (const x of [-0.13, 0.13]) d.bb('paint', [x, 0.24, 0.34], [0.05, 0.12, 0.09], 0.008);
  });
}
function station(d: Detailer) {
  d.place([-0.68, 0.8, -1.82], () => {
    d.vase('paint', [[0.4, -0.05], [0.4, 0.26], [0.385, 0.275], [0, 0.275]], 28).bb('paint', [0.15, 0.11, -0.1], [0.42, 0.32, 0.5], 0.02).bb('paint', [-0.2, 0.11, -0.12], [0.36, 0.32, 0.5], 0.02);
    d.vase('paint', [[0.265, 0.27], [0.265, 0.42], [0.28, 0.43], [0.28, 0.76], [0.268, 0.775], [0, 0.78]], 28).bb('paint', [0, 0.6, 0.14], [0.42, 0.32, 0.29], 0.02);
    for (const y of [0.33, 0.45]) d.vase('paint', [[0.284, y], [0.29, y + 0.004], [0.29, y + 0.014], [0.284, y + 0.018]], 28);
    d.bb('paint', [-0.14, 0.59, -0.18], [0.24, 0.36, 0.2], 0.014).bb('paint', [0, 0.785, -0.02], [0.46, 0.02, 0.42], 0.006);
    d.handle([-0.14, 0.7, -0.282], 0.13, [-Q, 0, 0], 0.03);
    for (const z of [-0.12, 0.1]) d.bb('paint', [0.285, 0.55, z], [0.025, 0.26, 0.03], 0.004);
    d.prism('paint', [[0.32, 0.6], [0.3, 0.52], [-0.05, 0.36], [-0.12, 0.62], [-0.05, 0.76], [0.2, 0.8]], 0.35, 0.12, 0.014);
    d.prism('paint', [[0.55, 0.79], [0.54, 0.85], [0.1, 0.95], [-0.5, 0.95], [-0.55, 0.88], [-0.55, 0.74], [-0.2, 0.72], [0.1, 0.74]], 0.38, 0.2, 0.016);
    d.prism('dark', [[-0.16, 0.8], [-0.16, 0.92], [-0.32, 0.92], [-0.32, 0.8]], 0.482, 0.012, 0);
    d.bar('paint', [0.36, 0.72, -0.32], [0.34, 0.34, -0.1], 0.1, 0.05, [1, 0, 0]);
    d.place([0.38, 0.86, 0.5], () => { kord(d, 0.68, { box: 1 }); });
  });
}
function roof(d: Detailer) {
  d.place([0.9, 0.8, -0.56], () => {
    d.vase('paint', [[0.24, -0.04], [0.24, 0.03], [0.19, 0.04], [0.18, 0.35], [0.165, 0.37], [0, 0.375]], 20);
    for (let i = 0; i < 7; i++) d.place([0, 0, 0], [0, -1.2 + i * 0.4, 0], () => { d.bb('paint', [0, 0.2, 0.183], [0.05, 0.26, 0.018], 0.004); });
    d.boltRing([0, 0.37, 0], 0.14, 6, 0.012);
  });
  d.block('paint', [0.56, 0.8, -0.42], [0.22, 0.18, 0.24], { ch: 0.02 }).pane([0.56, 0.92, -0.3], 0.13, 0.05, { rim: 0.014, depth: 0.018 });
  hatch(d, [0.58, 0.8, -1.0], 0.25, { h: 0.04 });
  d.block('grip', [0, 0.825, -0.12], [0.44, 0.05, 0.42], { ch: 0.01 }).block('grip', [-0.02, 0.8, -0.95], [0.34, 0.04, 0.5], { ch: 0.01 });
  stepMast(d, [0.51, 0.79, -1.4]);
  whip(d, [0.53, 0.8, -1.78], 2.6, 0.011); whip(d, [-0.76, 0.78, -2.86], 1.02, 0.019);
  d.both(() => { eye(d, [1.0, 0.8, -1.2], 0.3); });
}
function bustle(d: Detailer) {
  for (const [z, l] of [[-1.88, 0.5], [-2.42, 0.52]] as const) { d.block('paint', [0.2, 0.77, z], [1.3, 0.022, l], { ch: 0.008 }); for (const x of [-0.25, 0.6]) d.handle([x, 0.79, z], 0.16, 0.035); }
  d.both(() => { d.bar('paint', [1.0, 0.6, -2.7], [0.86, 0.6, -3.2], 0.03, 0.03).rod('paint', [0.98, 0.82, -2.7], [0.88, 0.82, -3.14], 0.02, 7); });
  facets(d, [[[0.98, 0.82, -2.7], [0.88, 0.82, -3.14], [0.74, 0.82, -3.24], [-0.74, 0.82, -3.24], [-0.88, 0.82, -3.14], [-0.98, 0.82, -2.7]], [[0.98, 0.4, -2.7], [0.88, 0.4, -3.14], [0.74, 0.4, -3.24], [-0.74, 0.4, -3.24], [-0.88, 0.4, -3.14], [-0.98, 0.4, -2.7]]], 'base');
  facets(d, [[[1.02, 0.41, -2.7], [0.74, 0.41, -3.24]], [[-1.02, 0.41, -2.7], [-0.74, 0.41, -3.24]]], 'base');
  d.rod('paint', [0.74, 0.82, -3.24], [-0.74, 0.82, -3.24], 0.02, 7);
  const [a, b] = CAGE, ring: V3[] = [a, b, [-b[0], b[1], b[2]], [-a[0], a[1], a[2]]];
  ring.slice(1).forEach((q, k) => {
    const p = ring[k]!, n = k === 1 ? 5 : 3;
    for (let i = 0; i < 6; i++) d.bar('paint', [p[0], 0.5 + i * 0.074, p[2]], [q[0], 0.5 + i * 0.074, q[2]], 0.045, 0.012);
    for (let i = 0; i < n; i++) { const c = line3(p, q, (i + 0.03) / (n - 0.94)); d.bar('paint', [c[0], 0.485, c[2]], [c[0], 0.885, c[2]], 0.04, 0.016, k === 1 ? [0, 0, 1] : [1, 0, 0]).rod('paint', [c[0], 0.8, c[2]], [c[0] * 0.8, 0.8, Math.max(c[2] + 0.1, -3.22)], 0.014, 6); }
  });
  net(d, ring.map((v): V3 => [v[0], v[1] - 0.02, v[2]]), 0.28);
}
function gun(d: Detailer) {
  d.on('gun');
  const x = 0.4;
  d.both(() => {
    facets(d, [[[0, 0.37, 0.62], [x * 0.96, 0.27, 0.8]], [[0, 0.46, 0.0], [x * 0.86, 0.45, 0.0]]]);
    facets(d, [[[0.13, 0.31, 0.79], [x * 0.96, 0.27, 0.8]], [[0.14, 0.1, 0.84], [x, -0.05, 0.84]], [[0.16, -0.14, 0.76], [x * 0.9, -0.24, 0.7]]]);
    facets(d, [[[x * 0.96, 0.27, 0.8], [x * 0.86, 0.45, 0]], [[x, -0.05, 0.84], [x, -0.05, 0]], [[x * 0.9, -0.24, 0.7], [x * 0.9, -0.24, 0]]]);
    facets(d, [[[0, 0.37, 0.62], [0.13, 0.31, 0.79]], [[0, 0.3, 0.62], [0.13, 0.15, 0.82]]]);
    d.nut([0.27, 0.375, 0.45], 0.022, 0.012);
  });
  d.bb('paint', [0.16, 0.42, 0.62], [0.13, 0.07, 0.4], [0.12, 0, 0], 0.012);
  const fold = (rx: number, ry: number, z: number, y: number): V3[] => Array.from({ length: 16 }, (_, i): V3 => { const a = (i / 16) * Math.PI * 2, k = 1 + 0.06 * Math.sin(i * 2.7 + z * 9); return [Math.cos(a) * rx * k, y + Math.sin(a) * ry * k, z]; });
  d.skin('tarp', [fold(0.34, 0.24, 0.5, -0.03), fold(0.31, 0.22, 0.72, -0.06), fold(0.25, 0.2, 0.86, -0.04), fold(0.19, 0.17, 0.98, -0.01), fold(0.15, 0.15, 1.06, 0)], [1, 0, 0], { closed: true });
  d.turned('dark', [[0.03, 0.8], [0.03, 0.87], [0, 0.87]], [-0.27, 0.06, 0], 10);
  barrel2a46(d, [2.86, 3.55], 0.85);
}
export function turret90(d: Detailer, of: ReadonlyMap<string, ArmorPlate>): void {
  d.on('turret');
  armour(d, of); smoke(d); cupola(d); station(d); roof(d); bustle(d);
  gun(d);
}
