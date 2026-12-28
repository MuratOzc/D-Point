import { BMP_TURRET } from '../../../../content/modern/russia/bmp2m.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import type { Detailer } from '../detail.ts';
import { aerial, eye, latch, scope } from '../fittings.ts';
import { pill } from './bmphull.ts';

const Q = Math.PI / 2, UP: V3 = [0, 1, 0];
const { low, top, h } = BMP_TURRET, SLOPE = (low - top) / (h - 0.03);
const cone = (deg: number, y: number, out = 0): V3 => { const a = (deg * Math.PI) / 180, r = low - (y - 0.03) * SLOPE + out; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
const onCone = (d: Detailer, deg: number, y: number, f: () => void): void => { const a = (deg * Math.PI) / 180; d.stand(cone(deg, y), [Math.sin(a), SLOPE, Math.cos(a)], f, UP); };
function applique(d: Detailer, a0: number, a1: number, y0: number, y1: number, t = 0.016): void {
  const n = Math.max(2, Math.round(Math.abs(a1 - a0) / 9)), row = (y: number, out: number) => Array.from({ length: n + 1 }, (_, i) => cone(a0 + ((a1 - a0) * i) / n, y, out)), mid = (((a0 + a1) / 2) * Math.PI) / 180;
  d.skin('paint', [row(y0, 0), row(y0, t), row(y1, t), row(y1, 0)], [Math.sin(mid), 0.7, Math.cos(mid)]);
  for (const a of [a0, a1]) d.bar('paint', cone(a, y0, t / 2), cone(a, y1, t / 2), 0.012, t);
  for (let i = 0; i <= n; i++) for (const y of [y0 + 0.03, y1 - 0.03]) onCone(d, a0 + ((a1 - a0) * (i + 0.12)) / (n + 0.24), y, () => { d.nut([0, t, 0], 0.01, 0.007); });
}

function shell(d: Detailer): void {
  d.vase('paint', [[low + 0.03, -0.005], [low + 0.03, 0.02], [low, 0.03], [top + 0.012, h - 0.014], [top - 0.012, h + 0.004], [0, h + 0.004]], 44);
  for (const s of [1, -1]) { applique(d, s * 25, s * 62, 0.05, 0.4); applique(d, s * 104, s * 152, 0.05, 0.26); }
  applique(d, -23, 23, 0.04, 0.12);
  d.panel('paint', ([[0.42, 0.66], [0.6, 0.42], [0.2, 0.36], [0.16, -0.06], [-0.06, -0.12], [-0.12, 0.34], [-0.42, 0.52], [-0.36, 0.7]] as const).map(([x, z]): V3 => [x, h + 0.004, z]), 0.014, { ch: 0.004 });
}
function bustle(d: Detailer): void {
  const arc = Array.from({ length: 12 }, (_, i): [number, number] => { const a = 1.72 + (i / 11) * 2.05; return [Math.sin(a) * 0.91, Math.cos(a) * 0.91]; });
  const xz: [number, number][] = [[0.1, -0.33], [0.22, -0.44], [0.82, -0.44], ...arc.filter(([x, z]) => z < -0.46 && x > -0.42), [-0.42, -0.62], [-0.44, -0.44], [-0.24, -0.33]];
  d.slab('paint', xz.map(([x, z]): V3 => [x, h, z]), 0.17, 0.01);
  d.soup('dark', (s) => { for (let i = 3; i < xz.length - 4; i++) { const [a, b] = [xz[i], xz[i + 1]], n: V3 = [a[0], 0, a[1]]; s.quad([a[0] * 1.004, h + 0.03, a[1] * 1.004], [b[0] * 1.004, h + 0.03, b[1] * 1.004], [b[0] * 1.004, h + 0.042, b[1] * 1.004], [a[0] * 1.004, h + 0.042, a[1] * 1.004], n); } });
  for (const i of [5, 8, 11]) { const [x, z] = xz[i], a = Math.atan2(x, z); d.place([x * 1.006, h + 0.06, z * 1.006], [0, a, 0], () => { latch(d, [0, 0, 0], [Q, 0, 0]); }); }
  d.block('paint', [-0.12, h + 0.17, -0.56], [0.5, 0.012, 0.36], { ch: 0.004 }).handle([-0.16, h + 0.182, -0.46], 0.2, 0.035).bolts([-0.33, h + 0.182, -0.7], [0.09, h + 0.182, -0.7], 5, 0.009);
  d.vase('paint', [[0.07, 0], [0.07, 0.03], [0.05, 0.035], [0.05, 0.17], [0.06, 0.175], [0.06, 0.215], [0, 0.22]], [0.13, h, -0.24], 14);
}
function gunnerSight(d: Detailer): void {
  const z0 = 0.02, shape: [number, number][] = [[-0.19, 0.17], [-0.19, 0.02], [-0.16, -0.1], [-0.09, -0.18], [0, -0.205], [0.09, -0.18], [0.16, -0.1], [0.19, 0.02], [0.19, 0.17]];
  d.place([0.47, h, 0.2], [0, 0.03, 0], () => {
    d.block('paint', [0, -0.02, z0 - 0.02], [0.48, 0.045, 0.46], { ch: 0.01 });
    for (const x of [-0.21, 0.21]) d.bolts([x, 0.025, -0.2], [x, 0.025, 0.2], 4, 0.012);
    d.slab('paint', shape.map(([x, z]): V3 => [x, 0.02, z]).reverse(), 0.4, 0.03);
    d.prism('paint', [[0.15, 0.3], [0.19, 0.3], [0.17, 0.385], [0.13, 0.41]], 0, 0.37, 0.006);
    for (const x of [-0.088, 0.088]) d.pane([x, 0.17, 0.172], 0.14, 0.25, { rim: 0.018, depth: 0.028, glass: x < 0 ? 'lens' : 'coat' });
    for (const s of [-1, 1]) d.place([s * 0.195, 0.17, 0.185], [0, s * 0.62, 0], () => { d.bb('dark', [0, 0, 0.09], [0.024, 0.29, 0.18], 0.004).bb('paint', [s * 0.008, 0, 0.09], [0.016, 0.24, 0.13], 0.003); });
    for (const [x, z] of [[-0.09, 0], [0.09, 0], [-0.08, 0.11], [0.08, 0.11], [0, -0.1]] as const) d.vase('paint', [[0.026, 0.42], [0.024, 0.428], [0, 0.429]], [x, 0, z], 8);
  });
}
function commander(d: Detailer): void {
  d.place([-0.38, h, 0.04], () => {
    d.vase('paint', [[0.35, -0.05], [0.345, 0.03], [0.32, 0.045], [0.31, 0.04], [0.27, 0.05], [0, 0.052]], 34).boltRing([0, 0.042, 0], 0.33, 16, 0.01);
    d.panel('paint', pill(0.36, 0.44, 0.12, 0.05, 4).reverse(), 0.024, { ch: 0.008 }).block('paint', [0, 0.074, -0.02], [0.15, 0.03, 0.12], { ch: 0.008 });
    for (const x of [-0.12, 0.12]) d.block('paint', [x, 0.07, 0.16], [0.05, 0.05, 0.1]); d.rod('steel', [-0.16, 0.105, 0.17], [0.16, 0.105, 0.17], 0.013, 7);
    scope(d, [0, 0.05, 0.26], 0, 0.2, 0.09); for (const s of [-1, 1]) scope(d, [s * 0.22, 0.05, 0.18], s * 0.85, 0.2, 0.08);
  });
  d.place([-0.6, h - 0.03, 0.4], [0, -0.2, 0], () => { d.block('paint', [0, -0.02, 0], [0.17, 0.13, 0.15], { ch: 0.012 }).pane([0, 0.05, 0.075], 0.1, 0.08, { rim: 0.012, depth: 0.02, glass: 'coat' }).bb('paint', [-0.17, 0.08, 0.06], [0.12, 0.13, 0.05], [0, -0.6, 0], 0.02).bar('paint', [-0.07, 0.02, 0.06], [-0.15, 0.03, 0.07], 0.03, 0.02); });
  d.place([0.52, h, -0.2], () => { d.panel('paint', pill(0.42, 0.32, 0.1, 0.002, 4).reverse(), 0.02, { ch: 0.007 }).block('paint', [0, 0.022, 0], [0.16, 0.012, 0.1], { ch: 0.004 }); });
}
function panoramic(d: Detailer): void {
  d.place([-0.6, 0.27, -0.88], () => {
    d.vase('paint', [[0, 0], [0.18, 0], [0.18, 0.13], [0.195, 0.132], [0.195, 0.15], [0.165, 0.152], [0.165, 0.26], [0.18, 0.262], [0.21, 0.27], [0.21, 0.292], [0.19, 0.294], [0.19, 0.425], [0.215, 0.427], [0.215, 0.447], [0.155, 0.45], [0.152, 0.715], [0.14, 0.735], [0, 0.738]], 30);
    for (const a of [0.6, 1.9, 3.1, 4.4, 5.5]) d.block('paint', [Math.cos(a) * 0.18, 0.05, Math.sin(a) * 0.18], [0.04, 0.03, 0.04]);
    d.bb('paint', [0, 0.59, 0.13], [0.2, 0.19, 0.07], 0.01).bb('dark', [0, 0.675, 0.155], [0.17, 0.03, 0.04], 0.004).bolts([-0.07, 0.738, 0.04], [0.07, 0.738, 0.04], 3, 0.018);
    d.wire('paint', [[0.2, 0.4, 0.02], [0.2, 0.72, 0.02], [0.16, 0.79, 0.02], [0.03, 0.8, 0.02], [-0.02, 0.735, 0.02]], 0.017, 7, 2);
  });
  d.bar('paint', [-0.44, 0.36, -0.74], [-0.56, 0.36, -0.84], 0.16, 0.1);
  d.prism('paint', [[-0.99, h + 0.05], [-0.79, h + 0.05], [-0.79, h + 0.28], [-0.99, h + 0.28]], -0.385, 0.06, 0.008);
  d.turned('paint', [[0, -0.1], [0.072, -0.1], [0.072, 0.045], [0.08, 0.05], [0.08, 0.1], [0, 0.1]], [-0.29, h + 0.3, -0.89], [0, Q, 0], 18);
}
function grenadeLauncher(d: Detailer): void {
  const arm = ([[-0.2, 0.34, 0.12], [-0.13, 0.36, 0.13], [-0.06, 0.355, 0.13], [0.01, 0.31, 0.12], [0.06, 0.29, 0.11]] as const).map(([x, y, w]): V3[] => [[x, h + y, -0.89 - w / 2], [x, h + y, -0.89 + w / 2]]);
  d.skin('paint', arm, UP, { both: true }).skin('paint', arm.map((r) => r.map(([x, y, z]): V3 => [x, y - 0.05, z])), UP, { both: true });
  for (const k of [0, 1]) d.skin('paint', arm.map((r): V3[] => [r[k], [r[k][0], r[k][1] - 0.05, r[k][2]]]), [0, 0, k ? 1 : -1], { both: true });
  d.place([0.14, h + 0.29, -0.78], [-0.04, 0, 0], () => {
    d.bb('black', [0, 0, -0.27], [0.18, 0.19, 0.34], 0.012).bb('black', [0, 0.004, 0.09], [0.155, 0.15, 0.42], 0.012).block('black', [0, -0.07, 0.38], [0.13, 0.13, 0.2], { ch: 0.02 });
    for (const z of [-0.38, -0.28, -0.18]) d.bx('black', [0, 0.012, z], [0.19, 0.176, 0.022]);
    d.bx('black', [0, 0, -0.09], [0.2, 0.19, 0.05]).rod('black', [-0.17, 0, -0.07], [0.1, 0, -0.07], 0.038, 12).turned('black', [[0.036, 0.46], [0.034, 0.98], [0.038, 0.985], [0.038, 1.02], [0.024, 1.02], [0.022, 0.9]], 14);
    d.wire('black', [[-0.08, 0.09, -0.36], [-0.08, 0.13, -0.36], [0.08, 0.13, -0.36], [0.08, 0.09, -0.36]], 0.009, 5, 1);
  });
  aerial(d, [-0.3, 0.26, -1.01], 2.2, [-0.03, 0, -0.08]);
  d.bb('paint', [-0.3, 0.235, -0.98], [0.2, 0.05, 0.2], 0.01);
}
function pods(d: Detailer): void {
  d.both(() => {
    const [z0, z1] = [-0.6, 0.7], y = 0.39, r = 0.125, x0 = 1.015, x1 = 1.235;
    const ring = (z: number, k: number): V3[] => [...Array.from({ length: 8 }, (_, i): V3 => { const a = -0.75 + ((Q + 0.75) * i) / 7; return [x1 + Math.cos(a) * k, y + Math.sin(a) * k, z]; }), ...Array.from({ length: 8 }, (_, i): V3 => { const a = Q + ((Q + 0.75) * i) / 7; return [x0 + Math.cos(a) * k, y + Math.sin(a) * k, z]; })];
    d.skin('paint', [ring(z0, r - 0.018), ring(z0, r), ring(z1, r), ring(z1, r - 0.018)], UP);
    d.skin('paint', [ring(z0, r - 0.018), ring(z1, r - 0.018)], [0, -1, 0]);
    for (const x of [x0, x1]) {
      d.turned('dark', [[0.08, z0 + 0.03], [0.105, z0 + 0.03], [0.105, z1 - 0.03], [0.08, z1 - 0.03]], [x, y, 0], 20);
      for (const [z, k] of [[z1 - 0.034, 1], [z0 + 0.034, -1]] as const) d.turned('paint', [[0.086, 0], [0.084, 0.012], [0.05, 0.014], [0.046, 0.006], [0.022, 0.006], [0.02, 0.028], [0, 0.03]], [x, y, z], [0, k > 0 ? 0 : Math.PI, 0], 18);
      for (const z of [-0.36, 0.36]) d.turned('paint', [[0.105, -0.025], [0.118, -0.02], [0.118, 0.02], [0.105, 0.025]], [x, y, z], 18);
    }
    d.block('paint', [1.14, y - 0.18, 0.02], [0.3, 0.05, 0.86], { ch: 0.012 }).block('paint', [1.12, y - 0.25, 0.04], [0.22, 0.08, 0.34], { ch: 0.012 });
    for (const z of [-0.36, 0.36]) d.bar('paint', [1.31, y - 0.17, z], [1.36, y - 0.02, z], 0.05, 0.02);
    d.prism('paint', [[-0.07, 0.14], [0.08, 0.14], [0.1, 0.42], [0.05, 0.46], [-0.04, 0.46], [-0.09, 0.42]], 1.385, 0.03, 0.008).turned('paint', [[0.04, 0], [0.04, 0.012], [0.02, 0.014], [0, 0.014]], [1.4, 0.4, 0], [0, Q, 0], 12);
    d.bar('paint', [1.385, 0.17, 0], [0.98, 0.16, 0], 0.15, 0.06).rod('paint', [1.2, 0.15, 0.1], [1.2, 0.15, 0.36], 0.055, 12).bar('paint', [0.9, 0.17, 0], [1.1, 0.2, 0], 0.26, 0.09);
    d.wire('paint', [[1.02, 0.16, -0.3], [0.98, 0.12, -0.42], [0.86, 0.17, -0.6]], 0.02, 6, 2);
  });
}
function smoke(d: Detailer): void {
  d.both(() => {
    for (const [x, y, z] of [[0.65, 0.18, 0.78], [0.77, 0.16, 0.7], [0.7, 0.28, 0.67]] as const) d.stand([x, y, z], [0.14, 1, 0.9], () => {
      d.vase('paint', [[0, -0.06], [0.05, -0.06], [0.05, 0.02], [0.045, 0.024], [0.045, 0.22]], 14).vase('rubber', [[0.045, 0.21], [0.056, 0.215], [0.056, 0.255], [0.048, 0.26], [0, 0.256]], 14).boltRing([0, 0.022, 0], 0.046, 4, 0.008);
    });
    d.bar('paint', [0.6, 0.15, 0.74], [0.8, 0.15, 0.62], 0.12, 0.05, [0, 0.8, 0.6]);
    onCone(d, 38, 0.36, () => { d.vase('paint', [[0.03, 0], [0.03, 0.02], [0, 0.02]], 10); eye(d, [0, 0.01, 0], Q, 0.7); });
  });
}
function cradle(d: Detailer): void {
  const w = 0.36;
  d.on('turret');
  d.prism('paint', [[0.6, 0.12], [1.05, 0.12], [1.03, 0.2], [0.9, 0.4], [0.74, 0.5], [0.6, 0.47]], w / 2 + 0.02, 0.045, 0.01).prism('paint', [[0.6, 0.12], [1.05, 0.12], [1.03, 0.2], [0.9, 0.4], [0.74, 0.5], [0.6, 0.47]], -w / 2 - 0.02, 0.045, 0.01);
  d.on('gun');
  const roll = Array.from({ length: 10 }, (_, i): [number, number] => { const a = -0.75 + (i / 9) * 2.5; return [Math.cos(a) * 0.32, Math.sin(a) * 0.23]; });
  d.skin('paint', roll.map(([z, y]): V3[] => [[-w / 2, y, z], [w / 2, y, z]]), [0, 0, 1]);
  const bag = (k: number, y: number, z: number, m: number): V3[] => Array.from({ length: 16 }, (_, i): V3 => { const a = (i / 16) * Q * 4; return [Math.cos(a) * 0.15 * k * (1 + 0.05 * Math.sin(i * 2.4) * m), y + Math.sin(a) * 0.105 * k * (1 + 0.07 * Math.sin(i * 3.1) * m), z + 0.012 * Math.sin(i * 2.1) * m]; });
  d.skin('canvas', [bag(1.1, 0.01, 0.27, 1), bag(1.04, 0.01, 0.36, 1), bag(0.86, 0.005, 0.385, 1), bag(0.72, 0, 0.43, 1), bag(0.46, 0, 0.45, 0)], [1, 0, 0], { closed: true });
  d.turned('dark', [[0.026, 0.38], [0.026, 0.46], [0.016, 0.47], [0.015, 0.6], [0.03, 0.62], [0.03, 0.64], [0.006, 0.64]], [-0.13, 0.005, 0], 10);
}
function barrel(d: Detailer): void {
  d.on('barrel');
  d.turned('dark', [[0.055, 0.42], [0.055, 0.56], [0.046, 0.6], [0.044, 1.0], [0.038, 1.04], [0.034, 2.02], [0.04, 2.03], [0.04, 2.06], [0.046, 2.065], [0.046, 2.15], [0.038, 2.155], [0.038, 2.21]], 16);
  d.bb('black', [0.015, 0.012, 0.76], [0.1, 0.13, 0.5], 0.008).bb('paint', [0.018, 0.018, 0.52], [0.115, 0.14, 0.1], 0.005);
  for (const y of [0.046, -0.046]) d.bb('dark', [0, y, 2.3], [0.1, 0.018, 0.2], 0.004);
  for (const [z, t] of [[2.212, 0.024], [2.3, 0.018], [2.388, 0.024]] as const) d.bb('dark', [0, 0, z], [0.1, 0.09, t], 0.004);
  d.turned('black', [[0.02, 2.4005], [0, 2.4005]], 12);
}

export function bmpTurret(d: Detailer): void {
  d.on('turret');
  shell(d); bustle(d); gunnerSight(d); commander(d); panoramic(d); grenadeLauncher(d); pods(d); smoke(d); cradle(d); barrel(d);
}
