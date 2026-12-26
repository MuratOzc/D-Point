import * as THREE from 'three';
import { TOILET, egg } from '../../../../content/ww2/toilet.ts';
import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { Assembler, type AnimatedNode, type MatKey, type PartGeo, type RigGroup, type VehicleModel } from '../../kit.ts';
import { EYE_AT, bristles, eyeball, hairCards, headSkin, mouthGear } from './head.ts';
import { toiletMaterials, toiletMoves } from './moves.ts';
import { ball as globe, block, rope, sheet, spline } from './shapes.ts';

type Put = (mat: string, g: THREE.BufferGeometry) => void;
const TURN = Math.PI * 2;
function bowl(put: Put) {
  const wall = spline([[0.1, 0.98, 1.74, -2.36, 0.66], [0.16, 1.03, 1.8, -2.42, 0.66], [0.3, 0.98, 1.74, -2.38, 0.66], [0.7, 0.86, 1.56, -2.28, 0.7], [1.1, 0.98, 1.72, -2.24, 0.7], [1.42, 1.24, 2.12, -2.34, 0.66], [1.62, 1.38, 2.36, -2.44, 0.62], [1.73, 1.42, 2.43, -2.48, 0.6], [1.785, 1.39, 2.4, -2.45, 0.6], [1.795, 1.3, 2.31, -2.1, 0.66], [1.79, 1.14, 2.14, -1.0, 0.9], [1.74, 1.05, 2.04, -0.86, 1], [1.5, 0.98, 1.92, -0.74, 1], [1.1, 0.78, 1.55, -0.4, 1], [0.95, 0.4, 1.0, 0.1, 1]]);
  put('porcelain', sheet((u, v) => { const [y, w, front, rear, q] = wall(v), [x, z] = egg(Math.PI + u * TURN, w, front, rear, q); return [x, y, z]; }, 76, 56, { wrap: true }));
  put('pool', sheet((u, v) => { const [x, z] = egg(Math.PI + u * TURN, 0.99 * (1 - v), 0.45 + 1.49 * (1 - v), 0.45 - 1.2 * (1 - v), 1); return [x, 1.52 + 0.012 * Math.sin(v * 26), z]; }, 48, 14, { wrap: true }));
}
const skirt = (put: Put) => { put('dark', sheet((u, v) => { const [x, z] = egg(Math.PI + u * TURN, 0.95 - 0.04 * (1 - v), 1.7, -2.3, 0.66); return [x, 0.03 + v * 0.14, z]; }, 48, 1, { wrap: true })); };
function seat(put: Put) {
  put('seat', sheet((u, v) => {
    const a = v * TURN, k = 0.5 - 0.5 * Math.cos(a), h = Math.sin(a), y = 1.86 + 0.062 * Math.sign(h) * Math.abs(h) ** 0.55, [x, z] = egg(Math.PI + u * TURN, 0.94 + 0.4 * k, 1.93 + 0.43 * k, -0.78 - 0.34 * k, 0.9);
    return [x, y, z];
  }, 76, 14, { wrap: true, flip: true }));
  const [, ly, lz] = TOILET.lidAt;
  put('chrome', rope((t) => [(t - 0.5) * 1.5, ly - 0.01, lz - 0.02], () => 0.045, 6, 12));
  for (const k of [1, -1]) {
    put('chrome', globe([k * 0.75, ly - 0.01, lz - 0.02], [0.05, 0.075, 0.075], [0, 0, 0], 16, 12));
    put('chrome', block([k * 0.5, ly - 0.07, lz - 0.03], [0.09, 0.07, 0.08], 0.4));
    put('chrome', globe([k * 0.98, 0.24, -0.5], [0.05, 0.06, 0.06]));
    put('chrome', globe([k * 0.94, 0.24, 0.7], [0.05, 0.06, 0.06]));
  }
}
function lidShape(put: Put) {
  const { lidWide: w, lidLong: long } = TOILET, at = (u: number, r: number): [number, number] => { const a = u * TURN, c = Math.cos(a), s = Math.sin(a); return [w * Math.sign(s) * Math.abs(s) ** (c < 0 ? 0.62 : 0.92) * r, long * 0.44 + (c > 0 ? c ** 0.95 * long * 0.56 : -((-c) ** 0.62) * long * 0.44) * r]; };
  put('seat', sheet((u, v) => { const a = v * Math.PI, r = Math.sin(a) ** 0.32, [x, y] = at(u, r), h = -Math.cos(a); return [x, y, 0.06 + h * (h > 0 ? 0.055 : 0.05) + (h < 0 ? -0.06 : 0.03) * (1 - r * r)]; }, 60, 20, { wrap: true }));
}
function cistern(put: Put) {
  const { y0, y1, z0, z1, w } = TOILET.cistern, mid = (z0 + z1) / 2, deep = (z1 - z0) / 2;
  put('porcelain', block([0, (y0 + y1) / 2 - 0.02, mid], [w * 0.955, (y1 - y0) / 2 + 0.03, deep * 0.96], 0.2, 44, 16, 0.045));
  put('porcelain', block([0, y1 + 0.03, mid], [w * 1.06, 0.105, deep * 1.13], 0.26, 44, 10));
  put('chrome', globe([0.05, y1 + 0.13, mid], [0.17, 0.05, 0.17]));
  put('chrome', globe([w * 0.99, 2.72, mid + 0.18], [0.05, 0.1, 0.1]));
  const pipe = new THREE.CatmullRomCurve3([[-1.06, 1.98, -2.2], [-1.36, 1.98, -2.2], [-1.44, 1.86, -2.2], [-1.44, 1.2, -2.2], [-1.44, 0.6, -2.2], [-1.38, 0.46, -2.18], [-0.9, 0.44, -2.1]].map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.35);
  put('chrome', rope((t) => pipe.getPoint(t).toArray() as V3, () => 0.062, 44, 10));
  for (const [y, r] of [[1.62, 0.09], [0.72, 0.09]] as const) put('chrome', rope((t) => [-1.44, y + (t - 0.5) * 0.1, -2.2], () => r, 2, 16));
  put('chrome', globe([-1.56, 1.18, -2.2], [0.1, 0.045, 0.1], [0, 0, Math.PI / 2]));
  put('chrome', globe([-1.47, 1.18, -2.2], [0.09, 0.09, 0.09]));
  const x = -w - 0.2, y = 2.55, z = mid + 0.02;
  put('chrome', rope((t) => [-w + 0.02 - 0.2 * Math.min(1, t * 3), y, z - 0.3 + Math.max(0, t * 3 - 1) * 0.3], () => 0.022, 18, 8));
  put('paper', rope((t) => [x, y, z + (t - 0.5) * 0.44], (t) => (t < 0.02 || t > 0.98 ? 0.05 : 0.165), 4, 24));
  put('roll', rope((t) => [x, y, z + (t - 0.5) * 0.46], () => 0.058, 2, 16));
  put('paper', sheet((u, v) => [x - 0.166 - 0.012 * Math.sin(v * 7), y - v * 0.62, z + (u - 0.5) * 0.42], 4, 14, { both: true }));
}
function lever(put: Put) {
  put('chrome', rope((t) => [0.03 + 0.05 * Math.sin(t * Math.PI * 0.5), -0.03 * t, 0.46 * t], (t) => 0.036 + 0.018 * t, 12, 12));
  put('chrome', globe([0.08, -0.03, 0.47], [0.058, 0.058, 0.07]));
}
export function buildToilet(_: GroundDef): VehicleModel {
  const made = (fill: (put: Put) => void): PartGeo => { const a = new Assembler(); fill((mat, g) => { a.add('hull', mat as MatKey, g); }); return a.build().get('hull')!; };
  const node = (group: RigGroup, pivot: V3, fill: (put: Put) => void): AnimatedNode => ({ name: 'own', group, pivot, axis: [1, 0, 0], gain: 0, parts: made(fill) });
  const own = (group: RigGroup, pivot: V3, parts: Record<string, THREE.BufferGeometry>): AnimatedNode => ({ name: 'own', group, pivot, axis: [1, 0, 0], gain: 0, parts: new Map(Object.entries(parts)) as unknown as PartGeo }), { cistern: c } = TOILET;
  const body = node('hull', [0, 0, 0], (put) => { bowl(put); seat(put); cistern(put); }), lid = node('hull', TOILET.lidAt, lidShape), handle = node('hull', [c.w + 0.03, 2.72, (c.z0 + c.z1) / 2 + 0.18], lever);
  const head = own('gun', [0, 0, 0], { flesh: headSkin(), gob: mouthGear(), hair: hairCards(), bristle: bristles() }), ball = eyeball(), eyes = ([1, -1] as const).map((k) => own('gun', EYE_AT(k), { eye: ball }));
  return { groups: new Map([['hull', made(skirt)]]), nodes: [body, lid, handle, head, ...eyes], materials: toiletMaterials, animate: toiletMoves({ lid, handle, head, eyes, tilt: TOILET.lidTilt }) };
}
