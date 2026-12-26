import * as THREE from 'three';
import type { V3 } from '../../../../core/types/ids.ts';
import { star, stamp } from '../marks.ts';
import type { MatKey } from '../../kit.ts';
import { blade, leaf, sheet } from './nkl26gear.ts';
import type { Shop } from '../shop.ts';

export const HUB: V3 = [0, 1.66, -2.05];
const AXIS = HUB[1], TAU = Math.PI * 2, HALF = Math.PI / 2, COWL = 0.26;
const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const pipe = (s: Shop, mat: MatKey, a: V3, b: V3, r: number, seg = 8): void => {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), len = d.length();
  s.add(s.g, mat, new THREE.CylinderGeometry(r, r, len, seg, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())), new THREE.Matrix4().makeTranslation(...mix(a, b, 0.5)));
};
export const striped = (s: Shop, a: V3, b: V3, r = 0.0125): void => {
  const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.15) | 1;
  for (let i = 0; i < n; i++) pipe(s, i % 2 ? 'white' : 'signal', mix(a, b, i / n), mix(a, b, (i + 1) / n), r);
};

function cylinder(s: Shop): void {
  const fins: [number, number][] = [[0.066, 0.2]], n = 7, y0 = 0.215, y1 = 0.39;
  for (let i = 0; i < n; i++) { const y = y0 + ((y1 - y0) * i) / n, d = (y1 - y0) / n; fins.push([0.058, y], [0.086, y + d * 0.35], [0.086, y + d * 0.68]); }
  s.turn('teal', [[0.092, 0.16], [0.092, 0.182], [0.074, 0.187], [0.066, 0.2]], 14).turn('dark', fins, 14);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; s.bolt([Math.cos(a) * 0.081, 0.182, Math.sin(a) * 0.081], [0, 1, 0], 0.008, 0.012, 'steel'); }
  for (let i = 0; i < 6; i++) s.block('steel', [0, 0.402 + i * 0.0145, 0], [0.182 - i * 0.004, 0.0055, 0.172 - i * 0.004]);
  s.slab('steel', [0, 0.44, 0], [0.142, 0.095, 0.135], 0.018).slab('dark', [0, 0.506, 0], [0.15, 0.05, 0.12], 0.014).slab('dark', [0, 0.533, 0], [0.162, 0.01, 0.132], 0.004);
  for (const k of [1, -1]) {
    s.bolt([k * 0.055, 0.538, 0], [0, 1, 0], 0.009, 0.01, 'steel').rod('steel', [k * 0.05, 0.48, -0.078], [k * 0.034, 0.18, -0.1], 0.009, 7);
    s.path('dark', [[k * 0.07, 0.445, -0.03], [k * 0.125, 0.45, -0.035], [k * 0.13, 0.37, -0.02], [k * 0.075, 0.24, 0.07], [k * 0.06, 0.18, 0.11]], 0.0042, 4, 0.4, 3);
  }
  s.path('pipe', [[-0.035, 0.44, 0.06], [-0.038, 0.455, 0.112], [-0.046, 0.52, 0.128], [-0.05, 0.66, 0.112]], 0.0235, 9, 0.5, 3).add(s.g, 'black', new THREE.CircleGeometry(0.0215, 10).rotateX(-HALF), new THREE.Matrix4().makeTranslation(-0.05, 0.657, 0.1124));
  s.path('pipe', [[0.042, 0.43, 0.06], [0.044, 0.438, 0.115], [0.046, 0.38, 0.142], [0.05, 0.2, 0.135], [0.045, 0.15, 0.1]], 0.024, 9, 0.5, 3);
}

const FALL: [y: number, x: number, front: number, back: number][] = [[1.645, COWL, -1.335, -1.6], [1.5, COWL + 0.002, -1.335, -1.585], [1.34, 0.284, -1.337, -1.555], [1.1, 0.344, -1.35, -1.475], [0.89, 0.402, -1.366, -1.4]];
const bentEdge = (end: 1 | -1): THREE.BufferGeometry => {
  const pos: number[] = [], nor: number[] = [], edge: number[] = [];
  FALL.slice(1).forEach(([y1, x1, f1, b1], i) => {
    const [y0, x0, f0, b0] = FALL[i], p = end > 0 ? f0 : b0, q = end > 0 ? f1 : b1, W = 0.03, A: V3 = [x0, y0, p], B: V3 = [x1, y1, q], C: V3 = [x1 - W, y1, q], D: V3 = [x0 - W, y0, p], fore = [A, D, C, A, C, B], aft = [A, C, D, A, B, C];
    for (const [list, n] of [[fore, 1], [aft, -1]] as const) for (const v of list) { pos.push(v[0], v[1], v[2] - (n === end ? 0 : 0.002 * end)); nor.push(0, 0, n); edge.push(v === A || v === B ? 0.95 : 0.2); }
  });
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)).setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1));
};
function cowl(s: Shop, marks: MatKey | null): void {
  const round = (r: number, deg: number, z: number): V3 => { const a = (deg * Math.PI) / 180; return [Math.sin(a) * r, AXIS + Math.cos(a) * r, z]; };
  const arc = Array.from({ length: 10 }, (_, i) => i * 10.4);
  s.both((side) => {
    leaf(s, 'tin', arc.map((d) => [-1.2, -1.33, -1.47, -1.6].map((z) => round(COWL, d, z))), 0.005);
    leaf(s, 'tin', FALL.map(([y, x, f, b]) => [f, (f + b) / 2, b].map((z): V3 => [x, y, z])), 0.004);
    s.add('hull', 'tin', bentEdge(1)).add('hull', 'tin', bentEdge(-1));
    leaf(s, 'tin', Array.from({ length: 11 }, (_, i) => i * 9.5).map((d) => [-1.192, -1.238].map((z) => round(COWL + 0.004, d, z))), 0.004);
    s.add('hull', 'dark', sheet(Array.from({ length: 11 }, (_, i) => i * 9.5).map((d) => [-1.1885, -1.1925].map((z) => round(COWL - 0.002, d, z)))));
    for (let d = side > 0 ? 0 : 15; d <= 91; d += 15) { const p = round(COWL + 0.004, d, -1.215); s.stud(p, [p[0], p[1] - AXIS, 0], 0.008, 0.005, 'steel'); }
    for (const [y, x, f, b] of FALL.slice(1)) for (const z of [f - 0.017, b + 0.017]) if (y > 0.95) s.stud([x, y - 0.03, z], [1, -0.18, 0], 0.0065, 0.004, 'tin');
    s.rod('steel', [0.37, 0.905, -1.383], [0.425, 0.885, -1.345], 0.011, 8).bolt([0.405, 0.9, -1.385], [1, -0.2, 0], 0.016, 0.012, 'steel');
    if (marks) stamp(s, marks, star(0.052), [COWL + 0.002, 1.585, -1.462], [1, 0, 0], [0, 0, -side], undefined, 0.004);
  });
}

function cone(s: Shop): void {
  const nose: [number, number][] = [[0, -1.3], [0.17, -1.3], [0.236, -1.29], [0.25, -1.262], [0.25, -1.225], [0.2425, -1.18], [0.224, -1.12], [0.194, -1.05], [0.158, -0.975], [0.118, -0.898], [0.082, -0.832], [0.0605, -0.798], [0.058, -0.7965]];
  s.lathe('hull', 'tin', nose, [0, AXIS, 0], 36).lathe('hull', 'tin', [[0.0595, -0.8], [0.0595, -0.7935], [0.047, -0.778], [0.029, -0.7665], [0.012, -0.762], [0, -0.7615]], [0, AXIS, 0], 20).lathe('hull', 'black', [[0.0615, -0.7985], [0.0608, -0.7965]], [0, AXIS, 0], 20);
}
export function radial(s: Shop): void {
  s.at([0, AXIS, 0], () => {
    s.lathe('hull', 'steel', [[0, -2.0], [0.036, -2.0], [0.036, -1.95], [0.06, -1.945]], 20);
    s.lathe('hull', 'teal', [[0.05, -1.95], [0.082, -1.945], [0.094, -1.925], [0.118, -1.9], [0.156, -1.885], [0.196, -1.878], [0.196, -1.862], [0.168, -1.855], [0.168, -1.7], [0.21, -1.692], [0.21, -1.674], [0.178, -1.666], [0.172, -1.64], [0.15, -1.605], [0.11, -1.58], [0, -1.575]], 32);
    for (let i = 0; i < 15; i++) { const a = ((i + 0.5) / 15) * TAU; s.bolt([Math.cos(a) * 0.182, Math.sin(a) * 0.182, -1.878], [0, 0, -1], 0.0085, 0.01, 'dark').bolt([Math.cos(a) * 0.196, Math.sin(a) * 0.196, -1.674], [0, 0, 1], 0.0085, 0.01, 'dark'); }
    for (let i = 0; i < 5; i++) s.at([0, 0, -1.775], [0, 0, (i / 5) * TAU], () => { cylinder(s); });
    for (const x of [0.085, -0.085]) s.lathe('hull', 'dark', [[0, -0.09], [0.04, -0.09], [0.046, -0.02], [0.046, 0.06], [0.02, 0.07], [0, 0.07]], [x, -0.05, -1.49], 12);
    s.slab('dark', [0, -0.17, -1.52], [0.12, 0.13, 0.15], 0.02).rod('dark', [0, -0.23, -1.52], [0, -0.3, -1.5], 0.022, 8).rod('dark', [0, -0.2, -1.6], [0, -0.19, -1.68], 0.035, 10);
    s.add('hull', 'tin', new THREE.TorusGeometry(0.215, 0.012, 7, 30), new THREE.Matrix4().makeTranslation(0, 0, -1.585));
  });
}
export function engine(s: Shop, marks: MatKey | null): void {
  radial(s);
  cone(s);
  s.turn('pipe', [[0.036, 0.205], [0.036, 0.218], [0.027, 0.224], [0.027, 0.262], [0.036, 0.266], [0.036, 0.279], [0.03, 0.284], [0, 0.284]], 18, [0, AXIS, -1.08]).rod('pipe', [-0.03, AXIS + 0.288, -1.08], [0.03, AXIS + 0.288, -1.08], 0.005, 6);
  s.path('dark', [[0.05, AXIS - 0.235, -1.2], [0.07, AXIS - 0.3, -1.27], [0.06, AXIS - 0.31, -1.42], [0.02, AXIS - 0.25, -1.5]], 0.008, 6, 0.4).path('dark', [[-0.1, AXIS - 0.21, -1.22], [-0.16, 1.36, -1.25], [-0.17, 1.2, -1.16], [-0.17, 1.02, -1.14]], 0.008, 6, 0.3);
  cowl(s, marks);

  pipe(s, 'tin', [-0.284, 1.372, -1.42], [0.284, 1.372, -1.42], 0.014, 9);
  s.both(() => {
    const tube = (a: V3, b: V3, r = 0.0125) => { pipe(s, 'tin', a, b, r, 9); };
    if (marks) { tube([0.03, AXIS - 0.04, -0.812], [0.17, 1.474, -0.39]); tube([0.262, 1.652, -1.262], [0.462, 1.262, -0.856], 0.0135); }
    tube([0.268, 1.4, -1.42], [0.13, AXIS - 0.17, -1.585]); tube([0.262, 1.56, -1.45], [0.19, AXIS - 0.1, -1.585]);
    tube([0.262, 1.5, -1.36], [0.06, 1.372, -1.42], 0.011);
    if (!marks) return;
    s.slab('tin', [0.171, 1.468, -0.386], [0.07, 0.01, 0.09], [0.16, 0, 0], 0.003).bolt([0.171, 1.476, -0.352], [0, 1, 0], 0.009, 0.007, 'steel').bolt([0.171, 1.464, -0.422], [0, 1, 0], 0.009, 0.007, 'steel');
    s.lathe('hull', 'steel', [[0, -0.02], [0.019, -0.02], [0.019, 0.02], [0, 0.02]], [0.268, 1.65, -1.262], [0, HALF, 0], 10).rod('steel', [0.455, 1.276, -0.862], [0.49, 1.276, -0.862], 0.014, 8);

    const tip: V3 = [1.36, 1.82, -1.965], up: V3 = [0.482, 1.2, -0.905], low: V3 = [0.375, 0.425, -1.6], eng: V3 = [0.275, AXIS + 0.004, -1.605];
    for (const p of [up, low, eng]) striped(s, p, tip);
    s.add('hull', 'signal', new THREE.SphereGeometry(0.0165, 9, 7), new THREE.Matrix4().makeTranslation(...tip));
    s.slab('steel', up, [0.05, 0.026, 0.026], [0, 0.5, 0.3], 0.004).slab('steel', low, [0.05, 0.05, 0.026], 0.004).slab('steel', eng, [0.036, 0.026, 0.026], 0.004);
  });
}

export function propeller(s: Shop): void {
  blade(s);
  s.at([0, 0, 0], [0, 0, Math.PI], () => { blade(s); });
  s.lathe('hull', 'blond', [[0, -0.05], [0.082, -0.05], [0.094, -0.03], [0.094, 0.03], [0.082, 0.05], [0, 0.05]], 22);
  s.lathe('hull', 'steel', [[0, -0.1], [0.024, -0.098], [0.032, -0.064], [0.076, -0.062], [0.078, -0.05]], 20).lathe('hull', 'steel', [[0.08, 0.05], [0.078, 0.064], [0, 0.066]], 20);
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU; s.bolt([Math.cos(a) * 0.056, Math.sin(a) * 0.056, -0.062], [0, 0, -1], 0.009, 0.012, 'steel'); }
}
