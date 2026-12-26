import type { ArmorPlate } from '../../../../core/types/armour.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { centroid, polyNormal } from '../../../../content/blueprint.ts';
import { shift } from '../../../../content/modern/build.ts';
import type { CastPlan } from '../../../../content/modern/russia/t72.ts';
import type { RunningGear } from '../../kit.ts';
import { opened, type Detailer } from '../detail.ts';
import { bin, hatch, headlamp, hinge, kord, latch, scope } from '../fittings.ts';
import { roadWheel, sprocket, trackGear } from '../running.ts';
import { mid3 } from '../soup.ts';

const Q = Math.PI / 2, UP: V3 = [0, 1, 0];
const near = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-6;
export const seamOf = (a: readonly V3[], b: readonly V3[]): number => a.findIndex((v, i) => [v, a[(i + 1) % a.length]].every((p) => b.some((w) => near(p, w))));
export const quadOf = (a: readonly V3[], b: readonly V3[]): V3[] => { const k = a.findIndex((v) => !b.some((w) => near(v, w))), far = b.find((v) => !a.some((w) => near(v, w)))!; return [a[k], a[(k + 1) % 3], far, a[(k + 2) % 3]]; };

export const cut72 = (shell: ArmorPlate[]): ArmorPlate[] => opened(opened(shell, 'hull_deck_2', { x: [-0.92, 0.92], z: [-2.68, -2.22] }), 'hull_deck_2', { x: [-0.92, 0.92], z: [-3.14, -2.8] });
export function deck72(d: Detailer): void {
  d.well([0, 1.32, -2.45], 1.84, 0.46, 6, { ribs: 4, depth: 0.16, tilt: Math.PI - 1.0, slat: 0.07 }).well([0, 1.32, -2.97], 1.84, 0.34, 9, { ribs: 5, depth: 0.16, tilt: Math.PI - 1.15, slat: 0.045 });
  d.both(() => { hinge(d, [0.5, 1.334, -2.7], 0.24); d.cover([0.55, 1.32, -1.62], 0.95, 0.72).handle([0.55, 1.336, -1.8], 0.16, 0.035).nut([0.2, 1.336, -1.4], 0.03, 0.012); });
  d.vase('paint', [[0.13, 0], [0.13, 0.03], [0.1, 0.045], [0, 0.047]], [0, 1.32, -1.62], 16).boltRing([0, 1.35, -1.62], 0.115, 6, 0.01);
  d.bb('paint', [1.45, 1.215, -2.08], [0.56, 0.3, 0.44], 0.014).stand([1.73, 1.2, -2.08], [1, 0, 0], () => { d.well([0, 0, 0], 0.22, 0.36, 5, { depth: 0.004, tilt: 0.9, floor: 'rust', slat: 0.05, mat: 'rust' }); }, UP);
  bin(d, [-1.4, 1.06, -2.1], [0.42, 0.27, 0.6], [0, -Q, 0], { latches: 1 });
  for (const [s, m] of [[1, 'paint'], [-1, 'paint']] as const) d.bb(m, [s * 1.4, 1.17, -2.86], [0.6, 0.22, 0.72], 0.014);
  hatch(d, [0, 1.315, 1.72], 0.27, { h: 0.035, hinge: Q });
  scope(d, [0, 1.262, 2.12], 0, 0.27, 0.1); d.bar('paint', [-0.22, 1.33, 2.02], [0.22, 1.33, 2.02], 0.02, 0.035);
  d.stand([0, 0.665, 2.93], [0, -0.533, 0.846], () => {
    d.panel('paint', [[0.98, 0, -0.33], [-0.98, 0, -0.33], [-0.98, 0, 0.27], [0.98, 0, 0.27]].map(([x, y, z]): V3 => [x!, y! + 0.03, -z!]).reverse(), 0.03, { ch: 0.012 });
    for (const x of [-0.7, -0.25, 0.25, 0.7]) d.bar('paint', [x, 0.075, -0.24], [x, 0.075, 0.26], 0.03, 0.04);
    d.bar('steel', [-0.96, 0.07, -0.29], [0.96, 0.07, -0.29], 0.05, 0.03);
  }, [0, 0.846, 0.533]);
}
export function drawWedges(d: Detailer, of: ReadonlyMap<string, ArmorPlate>, s: 'l' | 'r', n: number, ends = false): void {
  for (const row of ['up', 'low']) for (let i = 0; i < n; i++) {
    const a = of.get(`era_${row}_${i}a_${s}`)!, b = of.get(`era_${row}_${i}b_${s}`)!, q = quadOf(a.verts, b.verts);
    for (const [p, o] of [[a, b], [b, a]] as const) d.era(p.id, () => {
      d.panel('paint', shift(p.verts, -0.045), 0.045, { inset: 0.005, ch: 0.012, seam: seamOf(p.verts, o.verts) });
      for (const v of p === a ? [q[0], q[1]] : [q[2], q[3]]) d.stand(mid3(v, centroid(q), 0.2), polyNormal(p.verts), () => { d.nut([0, 0, 0], 0.016); });
    });
    if (ends) {
      const twin = row === 'up' ? 'low' : 'up', other = quadOf(of.get(`era_${twin}_${i}a_${s}`)!.verts, of.get(`era_${twin}_${i}b_${s}`)!.verts), apex = q.filter((v) => other.some((w) => near(v, w)));
      const root = (v: V3, from: V3[]) => { const k = from.findIndex((w) => near(v, w)), next = from[(k + 1) % 4]; return apex.some((w) => near(w, next)) ? from[(k + 3) % 4] : next; };
      d.era(a.id, () => { d.soup('paint', (m) => { for (const v of apex) { const r = root(v, q), half = mid3(r, root(v, other)), n = polyNormal([v, r, half]), back: V3 = [-n[0], -n[1], -n[2]]; m.tri(v, r, half, n, n, n); m.tri(v, r, half, back, back, back); } }); });
    }
  }
}
export function gun2a46(d: Detailer): void {
  d.on('gun');
  const rim = (rx: number, ry: number, z: number, p: number): V3[] => Array.from({ length: 18 }, (_, i): V3 => { const a = (i / 18) * Math.PI * 2, [u, v] = [Math.cos(a), Math.sin(a)], q = (Math.abs(u) ** p + Math.abs(v) ** p) ** (-1 / p); return [u * q * rx, v * q * ry, z + Math.sin(i * 2.7) * 0.008]; });
  d.skin('tarp', [rim(0.335, 0.255, 0.36, 7), rim(0.35, 0.27, 0.46, 7), rim(0.325, 0.245, 0.53, 6), rim(0.34, 0.26, 0.62, 6), rim(0.3, 0.235, 0.7, 5), rim(0.31, 0.24, 0.79, 4), rim(0.23, 0.2, 0.88, 3), rim(0.215, 0.19, 0.95, 2.4), rim(0.158, 0.158, 1.0, 2)], [1, 0, 0], { closed: true });
  d.turned('steel', [[0.156, 0.985], [0.164, 0.985], [0.164, 1.015], [0.156, 1.015]], 20);
  d.turned('dark', [[0.03, 0.72], [0.03, 0.86], [0.015, 0.87], [0.015, 0.95], [0, 0.95]], [-0.24, 0.02, 0], 9);
  d.bar('paint', [-0.33, 0.235, 0.4], [0.33, 0.235, 0.4], 0.03, 0.02);

  d.on('barrel');
  d.turned('paint', [[0.145, 0.7], [0.145, 1.04], [0.12, 1.06], [0.116, 1.72], [0.124, 1.723], [0.124, 1.78], [0.113, 1.783], [0.111, 2.5], [0.12, 2.503], [0.12, 2.56], [0.138, 2.62], [0.15, 2.7], [0.15, 3.32], [0.142, 3.4], [0.112, 3.48], [0.106, 3.5], [0.104, 4.26], [0.112, 4.263], [0.112, 4.32], [0.099, 4.323], [0.095, 4.88], [0.105, 4.885], [0.105, 5.05], [0.097, 5.1], [0.068, 5.1], [0.064, 5.09]], 26);
  d.turned('dark', [[0.0645, 5.092], [0.062, 4.75], [0, 4.75]], 16);
  for (const [z, r] of [[1.75, 0.124], [2.53, 0.12], [4.29, 0.112]] as const) d.block('steel', [0, r, z], [0.05, 0.018, 0.04], { ch: 0.004 });
  for (const [z0, z1, r] of [[1.12, 1.68, 0.118], [1.82, 2.46, 0.112], [3.54, 4.22, 0.105], [4.36, 4.84, 0.097]] as const) d.bar('paint', [0, r, z0], [0, r, z1], 0.026, 0.012).stand([0, r + 0.006, z0], UP, () => { d.bolts([0, 0, 0.05], [0, 0, z1 - z0 - 0.05], 4, 0.007); });
  d.block('paint', [0, 0.1, 4.97], [0.07, 0.055, 0.12], { ch: 0.012 });
}
export const gear72 = (): RunningGear => trackGear({
  r: 0.375, z: [2.14, 1.28, 0.43, -0.42, -1.28, -2.14], wheel: roadWheel({ r: 0.375, w: 0.44, gap: 0.1, tyre: 0.062, hub: 0.095, dish: 0.05, ribs: 6, holes: 6 }),
  idler: { y: 0.66, z: 2.86, r: 0.26 }, idlerGeo: roadWheel({ r: 0.26, w: 0.4, gap: 0.12, tyre: 0.02, hub: 0.07, dish: 0.04, holes: 6, seg: 16 }),
  sprocket: { y: 0.66, z: -2.95, r: 0.304 }, sprocketGeo: sprocket(0.304, 0.54, 14, 0.1),
  rollers: { y: 0.9, z: [1.5, 0, -1.5], r: 0.09, w: 0.22 }, link: { w: 0.58, pitch: 0.15, pads: 1, cast: true },
});

const soft = (pts: V3[]) => pts.flatMap((p, i) => { const q = pts[(i + 1) % pts.length]; return [mid3(p, q, 0.25), mid3(p, q, 0.75)]; });
export function castDome(d: Detailer, c: CastPlan): void {
  const zc = -0.2, half = [c.brow, c.ear, c.hip, c.tail], ring = (y: number, x: number, f: number, b: number): V3[] => {
    const at = ([px, pz]: readonly [number, number], s: number): V3 => [px * x * s, y, zc + (pz - zc) * (pz > zc ? f : b)];
    return soft(soft([...half.map((p) => at(p, 1)), ...[...half].reverse().map((p) => at(p, -1))]));
  }, up = c.roofY - c.browY;
  d.skin('cast', [ring(0, 0.98, 0.97, 0.98), ring(0.05, 1.03, 1.02, 1.03), ring(c.browY * 0.5, 1.03, 1.01, 1.03), ring(c.browY * 0.82, 1, 0.96, 1), ring(c.browY, 0.96, 0.89, 0.97), ring(c.browY + up * 0.55, 0.87, 0.72, 0.9), ring(c.roofY - 0.02, 0.79, 0.5, 0.82), ring(c.roofY + 0.004, 0.7, 0.36, 0.72), ring(c.roofY + 0.006, 0, 0, 0)], [0, 0, 1], { closed: true });
}
export function mudguard(d: Detailer, top: number, rear = 2.04): void {
  const [xi, xo] = [1.07, 1.79], line: [z: number, y: number, low: number][] = [[rear, top, 0.62], [2.75, top - 0.02, 0.62], [3.08, top - 0.1, 0.65], [3.3, top - 0.24, 0.7], [3.46, top - 0.46, 0.76], [3.5, 0.76, 0.75]];
  d.both(() => {
    d.skin('paint', line.map(([z, y, low]): V3[] => [[xi, y, z], [xo - 0.12, y, z], [xo - 0.04, y - 0.025, z], [xo, Math.max(low, y - 0.1), z], [xo, low, z - 0.02]]), [0, 1, 0], { both: true });
    for (const x of [1.2, 1.42, 1.64]) d.nut([x, top - 0.012, 2.5], 0.014);
  });
}
export function flatSkirts(d: Detailer, of: ReadonlyMap<string, ArmorPlate>, n: number, y: readonly [number, number]): void {
  for (const s of ['l', 'r'] as const) for (let i = 0; i < n; i++) {
    const p = of.get(`era_skirt_${i}_${s}`)!, [f0, f1, r0, r1] = [...p.verts].sort((a, b) => b[2] - a[2] || a[1] - b[1]) as [V3, V3, V3, V3], sx = Math.sign(f0[0]), q = [f0, r0, r1, f1], quad = polyNormal(q)[0] * sx > 0 ? q : [...q].reverse(), [z0, z1] = [f0[2], r0[2]];
    d.era(p.id, () => { d.bricks(quad, 1, 2, 0.05, { ch: 0.012, gap: 0.016 }); });
    d.slab('paint', shift(quad, -0.03), 0.018, 0);
    d.prism('paint', [[z0, y[0]], [z0, y[1] + 0.1], [z0 - 0.22, y[1]], [z1 + 0.22, y[1]], [z1, y[1] + 0.1], [z1, y[0]]], sx * 1.8, 0.02, 0.005);
    d.bx('dark', [sx * 1.811, y[1] + 0.1, (z0 + z1) / 2], [0.003, 0.05, 0.1]);
    d.place([sx * 1.815, y[0], z1 + 0.02], () => { d.bx('steel', [0, 0, 0], [0.03, 0.05, 0.035]).rod('steel', [0, 0, -0.05], [0, 0, 0.05], 0.011, 5); });
  }
}
export function slats(d: Detailer, p: ArmorPlate, rows: number, posts: number): void {
  const [f0, f1, r0, r1] = [...p.verts].sort((a, b) => b[2] - a[2] || a[1] - b[1]) as [V3, V3, V3, V3], x = f0[0], sx = Math.sign(x), foot = (z: number) => f0[1] + ((r0[1] - f0[1]) * (z - f0[2])) / (r0[2] - f0[2]);
  for (let i = 0; i < rows; i++) { const y = f0[1] + ((f1[1] - f0[1]) * i) / (rows - 1), k = Math.min(1, (y - f0[1]) / (r0[1] - f0[1])); if (k > 0.03) d.bar('paint', [x, y, f0[2]], [x, y, f0[2] + (r0[2] - f0[2]) * k], 0.045, 0.006); }
  for (let i = 0; i < posts; i++) { const z = f0[2] + ((r0[2] - f0[2]) * i) / (posts - 1); d.bar('paint', [x - sx * 0.02, foot(z), z], [x - sx * 0.02, r1[1], z], 0.022, 0.012, [sx, 0, 0]).rod('paint', [x - sx * 0.02, r1[1] - 0.1, z], [sx * 1.74, r1[1] - 0.1, z], 0.011, 5); }
}
export function guardedLamp(d: Detailer, c: V3, r: number): void {
  headlamp(d, c, r);
  d.post('paint', [c[0], c[1] - r * 2.1, c[2] - r * 0.4], 0.02, r * 1.3, 7);
  for (const k of [-1, 1]) d.wire('paint', [[c[0] + k * r * 1.5, c[1] - r * 2, c[2] + r * 1.7], [c[0] + k * r * 1.5, c[1] + r * 1.1, c[2] + r * 1.4], [c[0] + k * r * 1.5, c[1] + r * 1.5, c[2]], [c[0] + k * r * 1.5, c[1] + r * 0.6, c[2] - r * 1.8]], 0.011, 5);
  d.rod('paint', [c[0] - r * 1.5, c[1] + r * 1.1, c[2] + r * 1.4], [c[0] + r * 1.5, c[1] + r * 1.1, c[2] + r * 1.4], 0.011, 5);
}
export function sosna(d: Detailer, c: V3): void {
  d.place(c, () => {
    d.bb('paint', [0, 0.18, 0], [0.42, 0.38, 0.44], 0.02).block('paint', [0, 0.365, 0.02], [0.46, 0.022, 0.54]);
    for (const x of [-0.19, 0.19]) d.bolts([x, 0.387, -0.19], [x, 0.387, 0.24], 4, 0.011);
    d.pane([0.07, 0.2, 0.222], 0.19, 0.19, { rim: 0.018, depth: 0.045, glass: 'coat' }).pane([-0.12, 0.21, 0.222], 0.09, 0.12, { rim: 0.016, depth: 0.045 });
    for (const s of [-1, 1]) d.bb('paint', [s * 0.235, 0.19, 0.31], [0.018, 0.27, 0.18], [0, s * 0.35, 0], 0.005);
    d.block('paint', [0, 0, 0], [0.5, 0.03, 0.52]).block('cast', [0, -0.14, -0.02], [0.44, 0.14, 0.46], { ch: 0 });
  });
}
export function cupola(d: Detailer, c: V3): void {
  d.place(c, () => {
    d.vase('paint', [[0.4, -0.06], [0.39, 0.03], [0.36, 0.05]], 26);
    hatch(d, [0, 0.03, 0], 0.27, { scopes: 5, h: 0.1, arc: [-1.9, 1.9] });
    for (const s of [-1, 1]) d.prism('paint', [[0.24, 0.08], [0.44, 0.08], [0.38, 0.4], [0.26, 0.4]], s * 0.085, 0.024, 0.006).bar('paint', [s * 0.085, 0.16, 0.26], [s * 0.3, 0.1, 0.02], 0.03, 0.03);
    d.rod('paint', [-0.16, 0.36, 0.32], [0.16, 0.36, 0.32], 0.034, 11).bb('paint', [0, 0.33, 0.26], [0.13, 0.04, 0.46], 0.008);
    d.place([0, 0.42, 0.28], () => { kord(d, 1.08, { box: -1 }); });
    d.place([-0.25, 0.24, 0.24], () => {
      d.block('paint', [0, 0, 0], [0.2, 0.32, 0.36], { ch: 0.014 }).bx('dark', [0, 0.27, 0], [0.204, 0.006, 0.364]);
      for (let i = 0; i < 4; i++) d.bx('paint', [0, 0.05 + i * 0.055, 0.181], [0.16, 0.014, 0.01]);
      latch(d, [-0.1, 0.26, 0.06], [Q, -Q, 0]);
    });
    d.place([0.23, 0.33, 0.36], () => { d.turned('paint', [[0, -0.13], [0.07, -0.11], [0.12, -0.02], [0.125, 0.05], [0.112, 0.055], [0.108, 0.045], [0, 0.05]], 18).bar('paint', [-0.03, -0.02, -0.06], [-0.13, -0.05, -0.08], 0.03, 0.03); for (const a of [0.6, 2.5, 4.7]) d.bx('steel', [Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0.05], [0.02, 0.02, 0.02], [0, 0, a]); });
    d.bar('paint', [0.03, 0.48, 0.12], [0.03, 0.6, 0.1], 0.025, 0.02, [0, 0, 1]).bb('dark', [0.03, 0.65, 0.12], [0.1, 0.1, 0.09], 0.01);
  });
}
export function windMast(d: Detailer, c: V3): void {
  d.vase('paint', [[0.07, 0], [0.07, 0.02], [0.045, 0.03], [0.045, 0.2], [0.062, 0.21], [0.062, 0.32], [0.03, 0.34], [0.028, 0.46], [0.045, 0.47], [0.045, 0.52], [0.022, 0.54], [0.02, 0.6], [0.036, 0.61], [0.036, 0.65], [0, 0.66]], c, 10);
  for (const y of [0.225, 0.255, 0.285]) d.vase('dark', [[0.064, y], [0.064, y + 0.012]], c, 10);
}
export function boxRow(d: Detailer, p: ArmorPlate, n: number, t: number): void {
  const [f0, f1, r0, r1] = [...p.verts].sort((a, b) => b[2] - a[2] || a[1] - b[1]) as [V3, V3, V3, V3], q = [f0, r0, r1, f1], quad = polyNormal(q)[0] * f0[0] > 0 ? q : [...q].reverse();
  d.era(p.id, () => { d.bricks(shift(quad, -t * 0.7), n, 1, t, { ch: 0.014, gap: 0.012 }); for (const v of quad) d.stand(mid3(v, centroid(quad), 0.14), polyNormal(quad), () => { d.nut([0, t * 0.3, 0], 0.015); }, UP); });
}
