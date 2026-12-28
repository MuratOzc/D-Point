import * as THREE from 'three';
import type { V3 } from '../../../../core/types/ids.ts';
import type { PartGeo, RunningGear, WheelSpot } from '../../kit.ts';
import { innerDisc, part, swingArm, teeth } from '../running.ts';
import type { Shop } from '../shop.ts';

const HALF = Math.PI / 2, TAU = Math.PI * 2, THICK = 0.026;
export interface Link { w: number; pitch: number; horns: number[]; webs: number[]; }
const PZ5: Link = { w: 0.66, pitch: 0.15, horns: [0.157, -0.157], webs: [-0.29, -0.08, 0.08, 0.29] };
const R = 0.43, AXLE = 0.482, OUT = 0.235, IN = 0.08;

const wheel = (): PartGeo => part((s) => {
  const ri = R - 0.045, h = 0.045;
  s.spin('rubber', [[ri, -h], [R, -h], [R, h - 0.01], [R - 0.01, h], [ri, h]], 24);
  s.spin('base', [[ri + 0.002, h - 0.004], [ri - 0.048, h - 0.002], [ri - 0.056, h - 0.022], [0.25, h - 0.052], [0.17, h - 0.078], [0.122, h - 0.08], [0.118, h - 0.056], [0.07, h - 0.054], [0.066, h - 0.016], [0.045, h + 0.006], [0, h + 0.008]], 24);
  s.spin('base', [[0.03, -h + 0.006], [ri, -h + 0.002]], 13);
  s.spokes(16, () => { s.stud([h - 0.004, ri - 0.027, 0], [1, 0, 0], 0.013, 0.012, 'base'); });
  s.spokes(8, () => { s.stud([h - 0.055, 0.096, 0], [1, 0, 0], 0.014, 0.018, 'base'); });
});

export function ringWithWindows(rim: number, n: number, r0: number, r1: number, share: number, depth: number, teethAt?: { n: number; tip: number }): THREE.BufferGeometry {
  const arc = (r: number, a0: number, a1: number, k: number) => Array.from({ length: k + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / k; return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r); });
  const edge = teethAt
    ? Array.from({ length: teethAt.n }, (_, i) => ([[0.26, rim], [0.42, teethAt.tip], [0.66, teethAt.tip], [0.82, rim]] as const).map(([t, r]) => { const a = ((i + t - 0.54) / teethAt.n) * TAU + HALF; return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r); })).flat()
    : arc(rim, 0, TAU, 28).slice(0, -1);
  const shape = new THREE.Shape(edge);
  for (let i = 0; i < n; i++) {
    const c = ((i + 0.5) / n) * TAU + HALF, a = (share * Math.PI) / n;
    shape.holes.push(new THREE.Path([...arc(r1, c - a, c + a, 4), ...arc(r0, c + a * 0.62, c - a * 0.62, 2)]));
  }
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 }).rotateY(HALF);
}

const drive = (): PartGeo => part((s) => {
  s.at([0.215, 0, 0], () => { s.add('hull', 'base', ringWithWindows(0.355, 6, 0.185, 0.29, 0.72, 0.045, { n: 17, tip: 0.408 })); });
  teeth(s, 'steel', 17, 0.355, 0.408, 0.045, -0.2375);
  s.spin('base', [[0.31, -0.215], [0.31, 0.215]], 20).spin('base', [[0.03, -0.2], [0.31, -0.215]], 16).spin('dark', [[0.31, 0.12], [0.03, 0.1]], 18);
  s.spin('base', [[0.165, 0.2], [0.165, 0.29], [0.155, 0.302], [0, 0.306]], 24);
  s.slab('dark', [0.306, 0, 0], [0.006, 0.09, 0.022], [0.5, 0, 0], 0);
  s.spokes(17, () => { s.stud([0.26, 0.328, 0], [1, 0, 0], 0.013, 0.012, 'base'); });
  s.spokes(6, () => { s.stud([0.302, 0.135, 0], [1, 0, 0], 0.013, 0.012, 'base'); });
});

const idler = (): PartGeo => part((s) => {
  for (const [a, b] of [[0.185, 0.275], [-0.275, -0.185]] as const) s.spin('base', [[0.31, a], [0.345, a], [0.345, b], [0.31, b], [0.31, a]], 28);
  s.spin('base', [[0.3, -0.1], [0.345, -0.1], [0.345, 0.1], [0.3, 0.1], [0.3, -0.1]], 22);
  s.spokes(7, () => {
    s.block('base', [0.225, 0.22, 0], [0.034, 0.19, 0.055], 'XxZz').block('base', [0.225, 0.22, 0], [0.09, 0.19, 0.02], 'XZz');
    s.block('base', [-0.1, 0.22, 0], [0.2, 0.19, 0.03], 'XxZz');
  });
  s.spin('base', [[0.05, -0.28], [0.12, -0.26], [0.13, 0.27], [0.125, 0.3], [0.115, 0.306], [0, 0.308]], 22);
  s.spokes(6, () => { s.stud([0.306, 0.095, 0], [1, 0, 0], 0.013, 0.012, 'base'); });
});

export function cast(s: Shop, spare: boolean, { w: WIDE, pitch: PITCH, horns, webs }: Link = PZ5): void {
  const lug = WIDE / 5;
  s.block('track', [0, 0, -0.004], [WIDE * 0.97, THICK, PITCH * 0.58], 'XxYyZz', { Y: 0.4 });
  for (let i = 0; i < 5; i++) {
    const fore = i % 2 === 0;
    s.block('track', [(i - 2) * lug, 0, (fore ? 0.42 : -0.42) * PITCH], [lug * 0.88, THICK * 1.4, PITCH * 0.32], fore ? 'YyZ' : 'Yyz', { Y: 0.3, y: 0.3 });
  }
  for (const k of [1, -1]) {
    s.block('steel', [k * (WIDE / 2 + 0.004), 0, PITCH * 0.5], [0.024, 0.024, 0.024], k > 0 ? 'XZ' : 'xZ');
    s.sheet('dark', [k * 0.2, -THICK / 2 - 0.001, 0.02], 0.04, 0.062, [Math.PI, 0, 0]);
  }
  for (const x of horns) horn(s, x);
  if (spare) return;
  s.block('track', [0, -THICK / 2 - 0.016, -PITCH * 0.24], [WIDE * 0.95, 0.036, 0.03], 'XxyZz', { y: 0.7 });
  for (const x of webs) s.block('track', [x, -THICK / 2 - 0.009, 0.02], [0.018, 0.018, PITCH * 0.56], 'Xx', {});
}
function horn(s: Shop, x: number): void {
  const pos: number[] = [], at = (y: number, w: number, d: number): V3[] => [[-w, y, d], [w, y, d], [w, y, -d], [-w, y, -d]], lo = at(THICK / 2, 0.019, 0.045), hi = at(0.095, 0.014, 0.018);
  const quad = (a: V3, b: V3, c: V3, d: V3) => { for (const p of [a, b, c, a, c, d]) pos.push(...p); };
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(lo[i]!, lo[j]!, hi[j]!, hi[i]!); }
  quad(hi[0]!, hi[1]!, hi[2]!, hi[3]!);
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  s.at([x, 0, 0], () => { s.add(s.g, 'track', g); });
}

export function pantherGear(): RunningGear {
  const z = (i: number) => 1.96 - i * 0.56, spots = (from: number, dx: number): WheelSpot[] => [0, 2, 4, 6].map((i) => ({ y: AXLE, z: z(i + from), r: R, dx }));
  return {
    roadWheels: [...spots(1, OUT), ...spots(0, IN)], wheelGeo: wheel(),
    extra: [{ spots: [...spots(1, -OUT), ...spots(0, -IN)], geo: innerDisc(R, 0.08), sprung: true }],
    sprocket: { y: 0.79, z: 2.73, r: 0.385 }, sprocketGeo: drive(),
    idler: { y: 0.765, z: -2.585, r: 0.345 }, idlerGeo: idler(),
    arms: [{ spots: Array.from({ length: 8 }, (_, i) => ({ y: AXLE, z: z(i), r: R, dx: -0.32 })), geo: swingArm([0.15, -0.3]), from: [0.15, -0.3] }],
    linkGeo: part((s) => { cast(s, false); }), linkPitch: PZ5.pitch, linkOffset: 0.026, sag: 0.16,
  };
}
