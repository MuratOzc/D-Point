import * as THREE from 'three';
import type { V3 } from '../../../../core/types/ids.ts';
import { M26_FLANK, M26_HULL } from '../../../../content/ww2/usa/m26.ts';
import type { Shop } from '../shop.ts';
import { ruled, type Pair } from '../skin.ts';
import { M26_ARM, M26_DRIVE, M26_ROLLERS, M26_WHEELS } from './m26gear.ts';

const H = M26_HULL, L = H.half, RIM = 1.755, FENDER = 1.38, BOX = 1.6;
const GLACIS = Math.atan2(H.roof - H.edge, H.nose - H.brow), glacisY = (z: number) => H.edge + (H.nose - z) * Math.tan(GLACIS);
const SLOPE = Math.atan2(H.roof - H.tail, H.step - H.tailZ), deckY = (z: number) => H.roof - (H.step - z) * Math.tan(SLOPE);
type P2 = [y: number, z: number];

/** Bends a profile over the width: the middle line, the edge line, and the hump of the ventilator between the drivers. */
function casting(mid: P2[], edge: P2[], hump: P2[]): THREE.BufferGeometry {
  const nu = 30, nv = (mid.length - 1) * 3, pos: number[] = [], idx: number[] = [], line = (p: P2[]) => new THREE.SplineCurve(p.map((q) => new THREE.Vector2(...q)));
  const [m, d, u] = [line(mid), line(edge), line(hump)];
  for (let j = 0; j <= nv; j++) {
    const a = m.getPoint(j / nv), b = d.getPoint(j / nv), c = u.getPoint(j / nv);
    for (let i = 0; i <= nu; i++) {
      const x = Math.sin(((i / nu) * 2 - 1) * 1.25) / Math.sin(1.25) * L, q = Math.max(0, Math.abs(x) / L - 0.62) / 0.38, w = q * q, f = Math.min(1, Math.max(0, (0.43 - Math.abs(x)) / 0.1)), g = f * f * (3 - 2 * f);
      pos.push(x, a.x + (b.x - a.x) * w + (c.x - a.x) * g + 0.002, a.y + (b.y - a.y) * w + (c.y - a.y) * g);
    }
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = j * (nu + 1) + i, q = p + nu + 1; idx.push(p, q, q + 1, p, q + 1, p + 1); }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function hatch(s: Shop) {
  s.at([0.67, H.roof - 0.012, 1.68], [0.03, 0, -0.06], () => {
    s.at([0, 0, 0], [0, 0, 0], () => {
      s.turn('cast', [[0.292, -0.02], [0.292, 0.016], [0.28, 0.022], [0.272, 0.012]], 30).turn('cast', [[0.268, 0.01], [0.262, 0.03], [0.2, 0.04], [0, 0.044]], 30);
    }, [0.88, 1, 1]);
    s.scope([0, 0.03, 0.15], 0, [0.17, 0.06, 0.1], 'cast').handle([-0.06, 0.036, -0.08], [0.06, 0.036, -0.08], [0, 1, 0], 0.03);
    s.path('paint', [[-0.15, 0.01, 0.25], [-0.17, 0.105, 0.26], [0.17, 0.105, 0.26], [0.15, 0.01, 0.25]], 0.009, 5, 0.05, 2);
    s.rod('cast', [0.255, 0.03, -0.1], [0.255, 0.03, 0.1], 0.024, 8);
  });
}

function bow(s: Shop) {
  s.add('hull', 'cast', casting(
    [[1.58, 1.42], [1.58, 1.58], [1.58, 1.78], [1.565, 1.95], [1.46, 2.105], [1.3, 2.27], [1.07, 2.51], [H.edge, H.nose]],
    [[1.58, 1.25], [1.555, 1.5], [1.51, 1.75], [1.45, 1.93], [1.33, 2.07], [1.17, 2.245], [0.99, 2.455], [0.8, 2.68]],
    [[1.58, 1.42], [1.63, 1.52], [1.645, 1.76], [1.64, 2.0], [1.56, 2.16], [1.37, 2.32], [1.09, 2.53], [H.edge, H.nose]]));
  const lip: Pair[] = [[1.07, 0.437, 2.12, 1.07, 0.8, 2.68], [0.98, 0.437, 2.12, 0.98, 0.83, 2.73], [0.86, 0.437, 2.12, 0.86, H.edge, H.nose], [0.62, 0.475, 2.18, 0.62, H.edge, H.nose], [0.4, 0.437, 2.12, 0.4, H.edge, H.nose], [0, 0.43, 2.11, 0, H.edge, H.nose]];
  ruled(s, 'cast', [...lip, ...lip.slice(0, -1).reverse().map(([a, b, c, d, e, f]): Pair => [-a, b, c, -d, e, f])].reverse(), 3);
  s.at([-0.76, glacisY(2.36) - 0.01, 2.36], [GLACIS - Math.PI / 2, 0, 0], () => {
    s.lathe('hull', 'cast', [[0.175, -0.03], [0.17, 0.016], [0.155, 0.022], [0.142, 0.018], [0.132, -0.004], [0.122, 0.01], [0.105, 0.055], [0.07, 0.095], [0.03, 0.11], [0, 0.112]], [0, 0, 0], 26);
    for (let i = 0; i < 12; i++) s.stud([Math.cos(i * 0.524) * 0.158, Math.sin(i * 0.524) * 0.158, 0.02], [0, 0, 1], 0.01, 0.008, 'cast');
  });
  s.rod('dark', [-0.76, glacisY(2.36) + 0.045, 2.42], [-0.76, glacisY(2.36) + 0.055, 2.62], 0.024, 9).rod('steel', [-0.76, glacisY(2.36) + 0.055, 2.62], [-0.76, glacisY(2.36) + 0.057, 2.67], 0.012, 7);
  s.both((k) => {
    hatch(s);
    s.scope([0.28, H.roof + 0.045, 1.9], 0, [0.17, 0.06, 0.1], 'cast');
    for (const x of [0.31, 0.41]) s.extrude('hull', 'cast', [[-0.1, -0.07], [0.09, -0.1], [0.12, -0.03], [0.09, 0.05], [0.0, 0.1]], 0.026, [x - 0.013, 1.0, 2.6], [0, -Math.PI / 2, 0], 0.005);
    s.rod('steel', [0.28, 0.995, 2.685], [0.44, 0.995, 2.685], 0.024, 9);
    s.eye([0.8, glacisY(2.09) - 0.005, 2.09], [GLACIS, 0, 0], 0.062, 0.02, 'cast');
    s.at([0.94, 1.42, 2.42], () => {
      s.rod('paint', [0, -0.42, -0.03], [0, -0.04, -0.03], 0.02, 7).lamp([0, 0, 0], 0.078).path('paint', [[-0.115, -0.36, 0.0], [-0.115, 0.06, 0.09], [-0.06, 0.15, 0.1], [0.06, 0.15, 0.1], [0.115, 0.06, 0.09], [0.115, -0.38, 0.0]], 0.012, 5, 0.4, 3);
    });
    if (k < 0) s.at([1.22, FENDER - 0.01, 2.42], () => { s.lathe('hull', 'paint', [[0, -0.13], [0.06, -0.12], [0.065, 0.0], [0.09, 0.05], [0.07, 0.05], [0, 0.02]], [0, 0.11, 0], 16).slab('paint', [0, 0.03, -0.04], [0.05, 0.08, 0.1]).path('paint', [[-0.1, 0, 0.1], [-0.1, 0.18, 0.1], [0, 0.23, 0.08], [0.1, 0.18, 0.1], [0.1, 0, 0.1]], 0.011, 5, 0.4, 3); });
  });
}

function sides(s: Shop) {
  const bend = (a: P2, b: P2, c: P2, n: number): P2[] => Array.from({ length: n + 1 }, (_, i): P2 => { const t = i / n, u = 1 - t; return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]]; });
  const nose = bend([2.5, FENDER], [3.0, 1.37], [3.1, 0.955], 6), rump = bend([-2.24, FENDER], [-2.98, 1.32], [-3.135, 0.715], 6);
  s.both((k) => {
    s.guard('paint', nose.filter((_, i) => i % 2 === 0), 0.99, RIM, 0, 0.034).guard('paint', rump.filter((_, i) => i % 2 === 0), 0.96, RIM, 0, 0.034);
    s.block('paint', [(L + RIM) / 2, FENDER - 0.017, 0.13], [RIM - L, 0.034, 4.76], 'XYy');
    s.extrude('hull', 'paint', [[1.455, 1.125], ...[...nose].reverse(), ...rump, [-1.61, 1.13]], 0.034, [RIM, 0, 0], [0, -Math.PI / 2, 0], 0);
    s.extrude('hull', 'paint', [[2.0, 1.36], ...nose, [2.74, 0.86], [2.45, 0.9]].reverse() as P2[], 0.034, [1.06, 0, 0], [0, -Math.PI / 2, 0], 0);
    s.bolts([RIM, FENDER - 0.03, 2.3], [RIM, FENDER - 0.03, -2.1], 12, [1, 0, 0], 0.013);
    for (const z of [1.455, -0.085, -1.61]) s.block('paint', [RIM + 0.004, 1.25, z], [0.008, 0.24, 0.012], 'XZz').bolts([RIM + 0.002, 1.33, z + 0.03], [RIM + 0.002, 1.17, z + 0.03], 2, [1, 0, 0], 0.011);
    for (const [a, b] of [[0.88, -0.98], [-1.01, -2.15]] as const) {
      const c = (a + b) / 2, l = a - b;
      s.block('paint', [1.385, (FENDER + BOX) / 2, c], [0.61, BOX - FENDER, l], 'XxZz', { X: 0.2 }).slab('paint', [1.385, BOX, c], [0.63, 0.022, l + 0.012], 0.006);
      for (const z of [a - 0.2, b + 0.2]) s.handle([1.6, BOX + 0.01, z - 0.06], [1.6, BOX + 0.01, z + 0.06], [0, 1, 0], 0.024).rod('paint', [1.1, BOX + 0.01, z - 0.05], [1.1, BOX + 0.01, z + 0.05], 0.02, 6).block('paint', [1.695, 1.52, z], [0.012, 0.07, 0.035], 'XYyZz');
    }
    s.extrude('hull', 'paint', [[0.92, FENDER], [1.66, FENDER], [1.66, 1.46], [0.92, BOX]], 0.6, [1.69, 0, 0], [0, -Math.PI / 2, 0], 0.006);
    s.handle([1.6, 1.565, 1.12], [1.6, 1.535, 1.26], [0, 1, 0], 0.024);
    for (const z of [0.9, -0.995, -2.165]) s.extrude('hull', 'paint', [[0, 0], [0.16, 0], [0.1, 0.05], [0.055, 0.12], [0.03, 0.22], [0, 0.22]].map(([x, y]): P2 => [x! * 0.38, y!]), 0.036, [1.69, FENDER, z + 0.018], [0, 0, 0], 0);
    for (const z of [-2.35, -2.6]) s.rod('paint', [1.12, FENDER - (z < -2.5 ? 0.055 : 0.005), z], [1.7, FENDER - (z < -2.5 ? 0.055 : 0.005), z], 0.014, 5);
    M26_WHEELS.forEach((z, i) => {
      s.spin('base', [[0.13, 0], [0.125, 0.07], [0.08, 0.1], [0, 0.1]], 14, [L, 0.39 + M26_ARM[0], z + M26_ARM[1]]);
      s.extrude('hull', 'base', [[-0.1, 0.96], [-0.045, 0.79], [0.045, 0.79], [0.1, 0.96]], 0.12, [L + 0.12, 0, z], [0, -Math.PI / 2, 0], 0.006);
      if (i < 2 || i > 3) { const d = i < 2 ? -1 : 1; s.rod('base', [1.15, 0.64, z + d * 0.1], [1.15, 0.98, z + d * 0.3], 0.046, 9).rod('steel', [1.15, 0.5, z + d * 0.02], [1.15, 0.64, z + d * 0.1], 0.024, 7); }
    });
    for (const z of M26_ROLLERS) s.block('base', [1.13, 0.99, z], [0.16, 0.09, 0.1], 'XYyZz');
    s.spin('cast', [[0.29, -0.25], [0.28, 0.02], [0.2, 0.06], [0.16, 0.16], [0, 0.17]], 20, [L - 0.02, M26_DRIVE.y, M26_DRIVE.z]).slab('cast', [1.1, 0.72, 2.33], [0.12, 0.15, 0.38], [-0.35, 0, 0], 0.03);
    if (k > 0) s.at([1.725, FENDER + 0.03, 0], () => { s.tool('bar', [0, 0, -0.5]); });
  });
}

function bars(s: Shop, c: V3, w: number, d: number) {
  s.at(c, () => {
    s.block('dark', [0, 0.004, 0], [w, 0.008, d], 'Y');
    for (const x of [-w / 2, w / 2]) s.block('paint', [x, 0.014, 0], [0.034, 0.036, d + 0.034], 'XxYZz', { Y: 0.3 });
    for (const z of [-d / 2, d / 2]) s.block('paint', [0, 0.014, z], [w, 0.036, 0.034], 'YZz', { Y: 0.3 });
    const n = Math.round(d / 0.034);
    for (let i = 1; i < n; i++) s.block('paint', [0, 0.016, -d / 2 + (d * i) / n], [w, 0.02, 0.016], 'YZz');
    for (const x of [-w / 6, w / 6]) s.block('paint', [x, 0.024, 0], [0.018, 0.018, d], 'XxY');
  });
}

function deck(s: Shop) {
  s.both(() => {
    for (const z of [-0.87, -1.39]) {
      bars(s, [0.7, H.roof, z], 0.58, 0.48);
      for (const q of [-0.15, 0.15]) s.slab('paint', [1.0, H.roof + 0.024, z + q], [0.1, 0.044, 0.07], 0.01).rod('paint', [0.96, H.roof + 0.045, z + q - 0.045], [0.96, H.roof + 0.045, z + q + 0.045], 0.02, 7);
      s.handle([0.36, H.roof, z - 0.05], [0.36, H.roof, z + 0.05], [0, 1, 0], 0.035);
    }
    s.turn('cast', [[0.1, 0], [0.1, 0.035], [0.07, 0.055], [0, 0.06]], 18, [0.9, H.roof, -0.42]);
    const cz = (H.step + H.tailZ) / 2;
    s.at([0, deckY(cz), cz], [-SLOPE, 0, 0], () => {
      bars(s, [0.46, 0, 0.19], 0.74, 0.35);
      bars(s, [0.4, 0, -0.19], 0.6, 0.34);
      for (const [x, z] of [[0.84, 0.19], [0.74, -0.19]] as const) s.slab('paint', [x, 0.03, z], [0.2, 0.05, 0.1], 0.012).slab('paint', [x + 0.05, 0.034, z + 0.0], [0.07, 0.06, 0.22], 0.012);
    });
    s.weld([L, H.roof, H.bulkhead], [L, H.roof, H.step], 0.011);
    s.bolts([0.3, H.roof, -1.72], [1.0, H.roof, -1.72], 4, [0, 1, 0]).bolts([0.3, H.roof, -2.14], [1.0, H.roof, -2.14], 4, [0, 1, 0]);
  });
  s.weld([-L, H.roof, -1.68], [L, H.roof, -1.68], 0.008).turn('cast', [[0.13, 0], [0.13, 0.02], [0.09, 0.035], [0, 0.04]], 20, [0.0, H.roof, -1.92]);
}

function rear(s: Shop) {
  const n = H.tailZ - H.lowZ, face = (y: number) => H.lowZ + ((y - H.low) / (H.tail - H.low)) * n;
  s.weld([-0.75, H.tail, H.tailZ], [0.75, H.tail, H.tailZ], 0.012);
  s.both((k) => {
    const under = (z: number) => H.floor + ((H.heel - z) / (H.heel - H.lowZ)) * (H.low - H.floor);
    ruled(s, 'cast', M26_FLANK.map(([x, z], i): Pair => { const q = z + (i ? 0.08 : 0); return [x, under(q), q, x, deckY(z), z]; }), 4);
    s.weld([0.75, H.low, H.lowZ], [0.75, H.tail, H.tailZ], 0.014);
    s.eye([0.93, 1.42, -2.64], [0, 0.75, 0], 0.06, 0.02, 'cast');
    s.at([0.9, 1.22, -2.78], [0, Math.PI - 0.62, 0], () => {
      s.lathe('hull', 'paint', [[0, -0.03], [0.07, -0.03], [0.074, 0.12], [0.066, 0.122], [0.064, 0.05]], [0, 0, 0], 18).lathe('hull', 'dark', [[0.066, 0.05], [0, 0.052]], [0, 0, 0], 14).slab(k > 0 ? 'lens' : 'redlamp', [0, 0.012, 0.055], [0.07, 0.03, 0.01]);
      s.slab('paint', [0, -0.085, 0.03], [0.12, 0.024, 0.12]);
    });
    s.extrude('hull', 'cast', [[-0.08, 0.1], [0.05, 0.1], [0.12, 0.04], [0.13, -0.04], [0.07, -0.09], [0, -0.07], [-0.08, 0]], 0.05, [0.47, 0.83, H.lowZ - 0.02], [0, Math.PI / 2, 0], 0.008);
    s.rod('steel', [0.45, 0.82, H.lowZ - 0.1], [0.54, 0.82, H.lowZ - 0.1], 0.022, 9);
  });
  s.at([0, 1.2, face(1.2)], [0, Math.PI, 0], () => {
    for (const x of [-0.09, 0.09]) s.lathe('hull', 'cast', [[0.12, -0.03], [0.115, 0.07], [0.1, 0.13]], [x, 0.045, 0], [-0.18, 0, 0], 18);
    s.slab('cast', [0, 0.05, 0.09], [0.36, 0.15, 0.2], 0.05).slab('rust', [0, 0.035, 0.19], [0.32, 0.12, 0.03], 0.012).slab('dark', [0, 0.035, 0.203], [0.27, 0.078, 0.01], 0.004).slab('rust', [0, 0.035, 0.206], [0.022, 0.09, 0.012]);
    for (const x of [-0.2, 0.2]) s.slab('cast', [x, 0.12, 0.1], [0.05, 0.12, 0.14], 0.016);
    s.path('cast', [[-0.2, 0.14, 0.12], [-0.21, 0.27, 0.15], [-0.15, 0.36, 0.17], [-0.105, 0.4, 0.17]], 0.024, 7, 0.4, 3).path('cast', [[0.2, 0.14, 0.12], [0.21, 0.27, 0.15], [0.15, 0.36, 0.17], [0.105, 0.4, 0.17]], 0.024, 7, 0.4, 3);
    s.path('cast', Array.from({ length: 9 }, (_, i): V3 => { const a = Math.PI + (i / 8) * Math.PI; return [Math.cos(a) * 0.105, 0.42 + Math.sin(a) * 0.1, 0.17]; }), 0.026, 7, 0.4, 2);
    const loop = Array.from({ length: 15 }, (_, i): V3 => { const a = -0.62 + (i / 14) * 4.38; return [Math.cos(a) * 0.5, -0.02 + Math.sin(a) * 0.28, 0.045 + Math.max(0, Math.sin(a)) ** 4 * 0.2]; });
    s.cable(loop, 0.02);
    for (const a of [0.2, 2.94]) s.slab('paint', [Math.cos(a) * 0.5, -0.02 + Math.sin(a) * 0.28, 0.035], [0.05, 0.05, 0.07], 0.008);
  });
  s.at([0, 0.8, H.lowZ], [0, Math.PI, 0], () => {
    s.slab('cast', [0, 0.02, 0], [0.32, 0.15, 0.07], 0.02);
    s.extrude('hull', 'cast', [[-0.13, -0.02], [-0.13, 0.13], [-0.08, 0.2], [0.08, 0.2], [0.13, 0.13], [0.13, -0.02], [0.078, -0.02], [0.078, 0.11], [0.05, 0.145], [-0.05, 0.145], [-0.078, 0.11], [-0.078, -0.02]], 0.09, [0, 0.05, 0], [Math.PI / 2, 0, 0], 0.006);
    s.rod('steel', [0, -0.07, 0.17], [0, 0.08, 0.17], 0.024, 9);
  });
}

export function m26Hull(s: Shop): void {
  bow(s);
  sides(s);
  deck(s);
  rear(s);
}
