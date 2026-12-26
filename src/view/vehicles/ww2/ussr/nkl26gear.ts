import * as THREE from 'three';
import { clamp, damp } from '../../../../core/math.ts';
import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import type { VehicleState } from '../../../../core/types/state.ts';
import { ORIGIN, turnOr, type AnimatedNode, type MatKey, type MovingParts, type PartGeo, type RigGroup } from '../../kit.ts';
import { lying } from './nkl26wreck.ts';
import { Shop } from '../shop.ts';

const TAU = Math.PI * 2, HALF = Math.PI / 2;
export const AXLE_Z = 1.5, AXLE_Y = 0.36;
const HINGE: V3 = [0.37, 0.38, 0], STRUT_LOW: V3 = [0.72, 0.42, 0];
const STRUT_TOP: Record<'front' | 'rear', V3> = { front: [0.54, 1.35, -0.005], rear: [0.3, 1.585, -0.05] };
const UP_M = 0.13, DOWN_M = -0.1;

export function sheet(rows: V3[][], flip = false): THREE.BufferGeometry {
  const w = rows[0].length, pos = rows.flat(2), idx: number[] = [];
  for (let r = 0; r + 1 < rows.length; r++) for (let c = 0; c + 1 < w; c++) {
    const a = r * w + c, b = a + 1, d = a + w, e = d + 1;
    if (flip) idx.push(a, b, e, a, e, d); else idx.push(a, e, b, a, d, e);
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
export function leaf(s: Shop, mat: MatKey, rows: V3[][], t: number, flip = false): void {
  const outer = sheet(rows, flip), n = outer.getAttribute('normal'), w = rows[0].length, last = rows.length - 1, back = rows.map((r, i) => r.map(([x, y, z], j): V3 => { const k = i * w + j; return [x - n.getX(k) * t, y - n.getY(k) * t, z - n.getZ(k) * t]; }));
  outer.setAttribute('edge', new THREE.Float32BufferAttribute(rows.flatMap((r, i) => r.map((_, j) => (i === 0 || i === last || j === 0 || j === w - 1 ? 0.9 : 0))), 1));
  s.add(s.g, mat, outer).add(s.g, mat, sheet(back, !flip));
  const rim = (line: [V3, V3][], turn: boolean): void => { s.add(s.g, mat, sheet(line, turn).setAttribute('edge', new THREE.Float32BufferAttribute(line.flatMap(() => [1, 0.8]), 1))); };
  rim(rows[0]!.map((p, j) => [p, back[0]![j]!]), !flip);
  rim(rows[last]!.map((p, j) => [p, back[last]![j]!]), flip);
  rim(rows.map((r, i) => [r[0]!, back[i]![0]!]), !flip);
  rim(rows.map((r, i) => [r[w - 1]!, back[i]![w - 1]!]), flip);
}
const coil = (s: Shop, mat: MatKey, a: V3, b: V3, r: number, turns: number, wire: number, seg = 4): void => {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), len = d.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), n = Math.round(turns * (s instanceof Lean ? 6 : 7)), pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) { const t = i / n, k = t * turns * TAU; pts.push(new THREE.Vector3(Math.cos(k) * r, t * len, Math.sin(k) * r).applyQuaternion(q).add(A)); }
  s.add(s.g, mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, wire, seg, false));
};
const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const TAIL = -1.1, TIP = 1.4;
const lift = (z: number) => (z > 0.72 ? 0.2 * ((z - 0.72) / (TIP - 0.72)) ** 1.9 : z < -0.72 ? 0.075 * ((-0.72 - z) / (-0.72 - TAIL)) ** 1.8 : 0);
const halfWide = (z: number) => (z > 0.5 ? 0.175 * (1 - 0.62 * ((z - 0.5) / (TIP - 0.5)) ** 2.1) : z < -0.55 ? 0.165 * (1 - 0.4 * ((-0.55 - z) / (-0.55 - TAIL)) ** 2) : 0.165 + (0.01 * (z + 0.55)) / 1.05);
function ski(s: Shop) {
  const N = 24, stations = Array.from({ length: N + 1 }, (_, i) => TAIL + ((TIP - TAIL) * i) / N), across = [-1, -0.9, -0.72, 0, 0.72, 0.9, 1];
  const side = (u: number) => { const k = Math.max(0, (Math.abs(u) - 0.72) / 0.28); return 0.062 * k ** 1.3; };
  const row = (z: number, t: number): V3[] => across.map((u): V3 => [u * (halfWide(z) - (Math.abs(u) > 0.8 ? t * 0.9 : 0)), lift(z) + side(u) * (0.55 + 0.45 * Math.min(1, (TIP - z) * 3)) + t, z]);
  const low = stations.map((z) => row(z, 0)), top = stations.map((z) => row(z, 0.014));
  s.add('hull', 'ply', sheet(top)).add('hull', 'ply', sheet(low, true)).add('hull', 'wood', sheet(low.map((r) => r.slice(1, -1).map(([x, y, z]): V3 => [x, y - 0.0015, z])), true));
  for (const c of [0, across.length - 1]) s.add('hull', 'ply', sheet(stations.map((_, i) => [low[i]![c]!, top[i]![c]!]), c > 0));
  for (const [i, f] of [[0, false], [N, true]] as const) s.add('hull', 'ply', sheet([low[i]!, top[i]!], f));

  const rib = stations.filter((z) => z > -0.98 && z < 1.2);
  for (const x of [-0.011, 0.011]) s.add('hull', 'ply', sheet(rib.map((z): V3[] => [[x, lift(z) + 0.012, z], [x, lift(z) + 0.075 * Math.min(1, (1.24 - z) * 3.2, (z + 1.02) * 4), z]]), x > 0));
  s.add('hull', 'ply', sheet(rib.map((z): V3[] => [-0.011, 0.011].map((x): V3 => [x, lift(z) + 0.075 * Math.min(1, (1.24 - z) * 3.2, (z + 1.02) * 4), z]))));
  for (const x of [-0.1, 0.1]) s.path('steel', stations.filter((_, i) => i % 3 === 0 && i < 22).map((z): V3 => [x, lift(z) - 0.002, z]), 0.006, 4);
  for (const z of [-0.82, -0.5, -0.2, 0.22, 0.52, 0.84, 1.08]) for (const k of [1, -1]) {
    const w = halfWide(z) * 0.86, y = lift(z) + 0.014;
    s.block('base', [k * w * 0.52, y + 0.004, z], [w * 0.94, 0.007, 0.034], 'XxYZz').add('hull', 'base', sheet([[[k * 0.012, y, z], [k * w, y, z]], [[k * 0.012, y + 0.056, z], [k * w, y + 0.03, z]]], k > 0)).add('hull', 'base', sheet([[[k * 0.012, y, z - 0.004], [k * w, y, z - 0.004]], [[k * 0.012, y + 0.056, z - 0.004], [k * w, y + 0.03, z - 0.004]]], k < 0));
    s.stud([k * w * 0.6, y + 0.007, z + 0.004], [0, 1, 0], 0.006, 0.004, 'steel');
  }
  s.path('steel', [-1, -0.72, 0.72, 1].map((u): V3 => [u * halfWide(TIP), lift(TIP) + (Math.abs(u) === 1 ? 0.041 : 0.007), TIP + 0.002]), 0.0105, 6, 0.05, 2);

  for (const k of [1, -1]) {
    for (const z of [0.21, -0.19]) s.rod('base', [k * 0.105, 0.02, z], [k * 0.042, AXLE_Y, z * 0.12], 0.0165, 8, 0.014).slab('base', [k * 0.108, 0.022, z], [0.07, 0.012, 0.09], 0.004).stud([k * 0.125, 0.027, z + 0.03], [0, 1, 0], 0.008, 0.007, 'steel').stud([k * 0.125, 0.027, z - 0.03], [0, 1, 0], 0.008, 0.007, 'steel');
    s.rod('base', [k * 0.083, 0.13, 0.142], [k * 0.083, 0.13, -0.13], 0.009, 6);
  }
  s.spin('base', [[0, -0.075], [0.03, -0.075], [0.034, -0.06], [0.034, 0.06], [0.03, 0.075], [0, 0.075]], 14, [0, AXLE_Y, 0]).spin('steel', [[0.017, 0.074], [0.017, 0.092], [0, 0.094]], 8, [0, AXLE_Y, 0]);
  coil(s, 'steel', [0, 0.082, 0.56], [0, 0.23, 0.13], 0.024, 9, 0.0045, 4);
  s.rod('steel', [0, 0.05, 0.63], [0, 0.082, 0.56], 0.008, 6).rod('steel', [0, 0.23, 0.13], [0, 0.32, 0.03], 0.008, 6).rod('steel', [0, 0.05, -0.68], [0, 0.31, -0.03], 0.006, 5);
  s.slab('steel', [0, 0.085, -0.34], [0.05, 0.12, 0.016], [0.35, 0, 0], 0.003).rod('base', [0, 0.14, -0.32], [0, 0.2, -0.1], 0.009, 6);
}

function wheel(s: Shop): void {
  const R = 0.36, rim = 0.248, ring = (r: number, x: number): [number, number] => [r, x];
  s.spin('rubber', [ring(rim - 0.004, -0.046), ring(rim + 0.01, -0.0535), ring(0.278, -0.06), ring(0.305, -0.0625), ring(0.33, -0.057), ring(0.3475, -0.0455), ring(R - 0.0105, -0.04), ring(R - 0.0095, 0.04), ring(0.3475, 0.0455), ring(0.33, 0.057), ring(0.305, 0.0625), ring(0.278, 0.06), ring(rim + 0.01, 0.0535), ring(rim - 0.004, 0.046)], 34);
  for (let i = 0; i < 6; i++) { const a = -0.0425 + i * 0.0144, b = a + 0.0098, high = (x: number) => R - x * x * 4; s.spin('rubber', [[R - 0.012, a - 0.0012], [high(a), a], [high(b), b], [R - 0.012, b + 0.0012]], 34); }
  s.spin('rubber', [[0.2915, 0.0618], [0.2945, 0.0645], [0.2975, 0.0622]], 32);
  s.spin('tin', [[rim + 0.004, 0.05], [rim + 0.003, 0.0575], [rim - 0.005, 0.061], [rim - 0.013, 0.058], [rim - 0.0165, 0.05]], 32).spin('dark', [[rim - 0.0165, 0.05], [rim - 0.0195, 0.0455]], 32);
  s.spin('tin', [[rim - 0.0195, 0.0455], [rim - 0.023, 0.0505], [0.15, 0.0545], [0.0925, 0.0575]], 32).spin('dark', [[0.0925, 0.0578], [0.0865, 0.0578]], 24);
  s.spin('tin', [[0.0865, 0.0578], [0.086, 0.0655], [0.082, 0.068], [0.047, 0.0685], [0.0455, 0.088], [0.042, 0.0915], [0.03, 0.0915], [0.028, 0.088], [0.028, 0.066]], 24).spin('black', [[0.028, 0.068], [0, 0.068]], 16);
  s.spokes(6, () => { s.bolt([0.068, 0.0655, 0], [1, 0, 0], 0.0095, 0.009, 'steel'); });
  s.at([0, 0, 0], [2.3, 0, 0], () => { s.spin('black', [[0.0185, 0], [0, 0]], 14, [0.0552, 0.178, 0]).spin('tin', [[0.0225, 0], [0.0205, 0.002], [0.0185, 0]], 14, [0.0549, 0.178, 0]); });
  s.spin('tin', [[0, -0.02], [0.19, -0.022], [rim - 0.012, -0.03], [rim + 0.004, -0.05]].map(([r, x]) => [r, x] as [number, number]), 28).spin('dark', [[0, -0.1], [0.05, -0.1], [0.1, -0.08], [0.112, -0.07], [0.112, -0.02]], 20);
}
function arm(s: Shop, skis: boolean, fore: 1 | -1, footX: number): void {
  const end: V3 = [footX - (skis ? 0 : 0.06), AXLE_Y, 0], mid = -fore * AXLE_Z;
  s.rod('tin', HINGE, end, 0.023, 12);
  s.lathe('hull', 'steel', [[0, -0.045], [0.019, -0.045], [0.019, 0.045], [0, 0.045]], HINGE, 10).slab('tin', [HINGE[0] + 0.018, HINGE[1], 0], [0.06, 0.056, 0.06], 0.008);
  const hub: V3 = [footX - 0.105, AXLE_Y + (fore > 0 ? -0.05 : 0.045), -fore * 0.05], lever: V3 = [0.452, fore > 0 ? 0.292 : 0.548, mid];
  s.rod('tin', hub, lever, 0.0105, 9).rod('steel', mix(lever, hub, 0.012), mix(lever, hub, 0.035), 0.0135, 6).slab('steel', lever, [0.034, 0.022, 0.034], 0.004).slab('tin', [hub[0] + 0.02, (hub[1] + AXLE_Y) / 2, hub[2] * 0.7], [0.022, 0.085, 0.05], 0.005);
  s.slab('tin', [STRUT_LOW[0], STRUT_LOW[1] - 0.026, 0], [0.05, 0.05, 0.05], 0.006).rod('steel', [STRUT_LOW[0], STRUT_LOW[1], -0.036], [STRUT_LOW[0], STRUT_LOW[1], 0.036], 0.011, 8);
  if (skis) s.rod('tin', [end[0], end[1] - 0.05, 0], [end[0], end[1] + 0.06, 0], 0.022, 10).rod('tin', [end[0], end[1] + 0.055, 0], [end[0] - 0.02, end[1] + 0.055, 0.14], 0.01, 6);
}
function strut(s: Shop, top: V3, fore: boolean) {
  const [cup, upper, lower, foot] = fore ? [0.235, 0.485, 0.555, 0.8] : [0.36, 0.595, 0.652, 0.86], d = new THREE.Vector3(STRUT_LOW[0] - top[0], STRUT_LOW[1] - top[1], STRUT_LOW[2] - top[2]), len = d.length(), q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), 'YXZ');
  s.at(top, [q.x, q.y, q.z], () => {
    const y = (t: number) => t * len, tube = (a: number, b: number, r: number, mat: MatKey = 'tin', seg = 12) => { s.rod(mat, [0, y(a), 0], [0, y(b), 0], r, seg); };
    if (fore) {
      s.turn('tin', [[0, -0.026], [0.017, -0.024], [0.023, -0.014], [0.0235, 0.022], [0.019, 0.027], [0.019, 0.046], [0.0245, 0.05], [0.0245, 0.066], [0.018, 0.071], [0.0135, 0.092]], 14).slab('tin', [0, 0.034, 0], [0.034, 0.03, 0.054], 0.005);
      tube(0.1, cup, 0.0135);
    } else { tube(0, 0.21, 0.021); s.turn('tin', [[0.021, -0.022], [0.027, -0.018], [0.027, 0.014], [0.018, 0.022]], 14, [0, y(0.21), 0]); tube(0.2, cup, 0.0135); }
    for (let i = 0; i < 4; i++) s.at([0, 0, 0], [0, (i + 0.5) * HALF, 0], () => { s.add(s.g, 'tin', new THREE.ExtrudeGeometry(new THREE.Shape([[0.006, y(cup) - 0.085], [0.017, y(cup) - 0.078], [0.043, y(cup) - 0.004], [0.006, y(cup) - 0.002]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: 0.006, bevelEnabled: false }), new THREE.Matrix4().makeTranslation(0, 0, -0.003)); });
    s.turn('tin', [[0, -0.004], [0.052, -0.004], [0.053, 0], [0.052, 0.004], [0.044, 0.005], [0.044, 0.03], [0.03, 0.031]], 16, [0, y(cup), 0]);
    s.turn('white', [[0.03, y(upper) - 0.004], [0.045, y(upper) - 0.003], [0.047, y(upper) + 0.002], [0.047, y(lower) - 0.002], [0.045, y(lower) + 0.003], [0.03, y(lower) + 0.004]], 16);
    s.turn('tin', [[0.03, -0.022], [0.042, -0.02], [0.046, -0.004], [0.046, 0.004], [0.02, 0.012], [0.017, 0.02]], 14, [0, y(foot), 0]);
    tube(cup, foot, 0.017, 'dark', 9); tube(foot, 1, 0.017);
    coil(s, 'white', [0, y(cup) + 0.034, 0], [0, y(upper), 0], 0.0355, 9, 0.0098);
    coil(s, 'white', [0, y(lower), 0], [0, y(foot) - 0.018, 0], 0.0355, 8.5, 0.0098);
    s.lathe('hull', 'tin', [[0, -0.03], [0.024, -0.03], [0.024, 0.03], [0, 0.03]], [0, len, 0], 12);
  });
}

const lean = (n: number) => (n <= 8 ? n : n >= 30 ? Math.round(n * 0.95) : Math.max(8, Math.round(n * 0.72)));
export class Lean extends Shop {
  override slab(mat: MatKey, c: V3, s: V3, rot: V3 | number = ORIGIN, bevel = 0) { const [turn, edge] = turnOr(rot, bevel); return super.slab(mat, c, s, turn, edge < 0.0035 ? 0 : edge); }
  override lathe(group: RigGroup, mat: MatKey, pts: [number, number][], c: V3 | number = ORIGIN, rot: V3 | number = ORIGIN, seg = 24) { const [turn, n] = turnOr(rot, seg), [at, sides] = turnOr(c, n); return super.lathe(group, mat, pts, at, turn, lean(sides)); }
  override turn(mat: MatKey, pts: [number, number][], seg = 20, c?: V3) { return super.turn(mat, pts, lean(seg), c); }
  override rod(mat: MatKey, a: V3, b: V3, r: number, seg = 8, r1 = r) { return super.rod(mat, a, b, r, lean(seg), r1); }
  override path(mat: MatKey, pts: V3[], r: number, seg = 6, tension?: number, steps = 4) { return super.path(mat, pts, r, Math.min(seg, 7), tension, Math.min(steps, 3)); }
}

interface Corner { side: 1 | -1; end: 1 | -1; foot: AnimatedNode; arm: AnimatedNode; strut: AnimatedNode; top: V3; }
const built = (s: Shop, side: 1 | -1, pivot: V3, turned: boolean, f: (s: Shop) => void): PartGeo => {
  const back: V3 = [-pivot[0], -pivot[1], -pivot[2]];
  if (turned && side < 0) s.at(back, [0, Math.PI, 0], () => { f(s); }); else s.at(back, [0, 0, 0], () => { f(s); }, [side, 1, 1]);
  return s.part();
};
export function corners(def: GroundDef, tops = STRUT_TOP, shop: new () => Shop = Shop): Corner[] {
  const skis = !!def.skis, footX = def.running.gauge / 2, out: Corner[] = [];
  const node = (pivot: V3, z: number, parts: PartGeo): AnimatedNode => ({ name: 'flush', group: 'hull', pivot: [pivot[0], pivot[1], pivot[2] + z], axis: [1, 0, 0], gain: 0, parts });
  for (const side of [1, -1] as const) {
    const at = (p: V3): V3 => [p[0] * side, p[1], p[2]], footParts = built(new shop(), side, [0, AXLE_Y, 0], !skis, (s) => { if (skis) ski(s); else s.at([0, AXLE_Y, 0], () => { wheel(s); }); });
    for (const end of [1, -1] as const) {
      const top = tops[end > 0 ? 'front' : 'rear'], z = end * AXLE_Z;
      out.push({ side, end, top, foot: node([side * footX, AXLE_Y, 0], z, footParts), arm: node(at(HINGE), z, built(new shop(), side, at(HINGE), false, (s) => { arm(s, skis, end, footX); })), strut: node(at(top), z, built(new shop(), side, at(top), false, (s) => { strut(s, top, end > 0); })) });
    }
  }
  return out;
}

const _p = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
export function moving(def: GroundDef, list: Corner[], prop: AnimatedNode, disc: AnimatedNode) {
  return ({ nodes }: MovingParts): ((s: VehicleState, dt: number, first: boolean, height?: (x: number, z: number) => number) => void) => {
    const objOf = (n: AnimatedNode) => nodes.find((x) => x.def === n)!.obj, skis = !!def.skis, FOOT_X = def.running.gauge / 2, R = def.running.wheelRadius, drive = def.modules.flatMap((m, i) => (m.type === 'engine' || m.type === 'transmission' ? [i] : []));
    const feet = list.map((c) => ({ c, foot: objOf(c.foot), arm: objOf(c.arm), strut: objOf(c.strut), up: 0, tilt: 0, spin: 0, gone: def.modules.findIndex((m) => m.type === (c.side > 0 ? 'track_l' : 'track_r')) })), propObj = objOf(prop), discObj = objOf(disc);
    for (const f of feet) f.strut.matrixAutoUpdate = false;
    propObj.rotation.z = -1.27;
    let yaw = NaN, steer = 0, run = -1, time = 0;
    const brace = (f: (typeof feet)[number], swing: number) => {
      const { side } = f.c;
      _a.set(side * (STRUT_LOW[0] - f.c.top[0]), STRUT_LOW[1] - f.c.top[1], -f.c.top[2]);
      _b.set(side * (HINGE[0] + (STRUT_LOW[0] - HINGE[0]) * Math.cos(swing) - f.c.top[0]), HINGE[1] + (STRUT_LOW[0] - HINGE[0]) * Math.sin(swing) + (STRUT_LOW[1] - HINGE[1]) - f.c.top[1], -f.c.top[2]);
      const rest = _a.length(), len = _b.length();
      _q.setFromUnitVectors(Y, _a.divideScalar(rest));
      _m.makeRotationFromQuaternion(_q2.copy(_q).invert()).premultiply(_r.makeScale(1, len / rest, 1)).premultiply(_r.makeRotationFromQuaternion(_q.setFromUnitVectors(Y, _b.divideScalar(len))));
      f.strut.matrix.copy(_m).setPosition(f.c.strut.pivot[0], f.c.strut.pivot[1], f.c.strut.pivot[2]);
      f.strut.matrixWorldNeedsUpdate = true;
    };
    return (s, dt, _first, height) => {
      time += dt;
      const { x, y, z, w } = s.quat, now = Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)), u = _p.set(0, 0, 1).applyQuaternion(s.quat).dot(s.vel), turn = Number.isNaN(yaw) || dt <= 0 ? 0 : Math.atan2(Math.sin(now - yaw), Math.cos(now - yaw)) / dt;
      yaw = now;
      const want = s.alive ? (Math.abs(u) > 1.5 ? Math.atan((turn / u) * AXLE_Z) : (s.stick?.y ?? 0) * 0.3) : steer;
      steer = damp(steer, clamp(want, -0.34, 0.34), 7, dt);
      if (!s.alive && !height) {
        for (const f of feet) {
          const off = lying(f.foot, { side: f.c.side, end: f.c.end, pivot: f.c.foot.pivot }, s, def), swing = off ? -0.35 : Math.atan2(f.foot.position.y - f.c.foot.pivot[1], FOOT_X - HINGE[0]);
          f.arm.quaternion.setFromAxisAngle(Z, f.c.side * swing);
          f.strut.visible = !off && f.c.end > 0;
          if (f.strut.visible) brace(f, swing);
        }
        propObj.visible = discObj.visible = false;
        return;
      }
      for (const f of feet) {
        const { side, end } = f.c, broken = (s.modules[f.gone]?.hp ?? 1) <= 0, reach = skis ? 0.85 : 0.1;
        let up = s.alive ? 0 : 0.065, tilt = 0;
        if (height) {
          const at = (dz: number) => { _p.set(side * FOOT_X, 0, end * AXLE_Z + dz).applyQuaternion(s.quat).add(s.pos); return height(_p.x, _p.z) - _p.y; }, fore = at(reach), aft = at(-reach);
          up = clamp(Math.max((fore + aft) / 2, at(0)), DOWN_M, UP_M);
          if (skis) { tilt = up <= DOWN_M ? -0.1 : clamp(-Math.atan2(fore - aft, reach * 2), -0.3, 0.3); up += Math.sin(time * 31 + end * 2 + side) * Math.min(0.006, Math.abs(u) * 0.0004); }
        }
        f.up = height ? damp(f.up, up, 18, dt) : up;
        f.tilt = damp(f.tilt, tilt, 12, dt);
        f.spin = (f.spin + ((side > 0 ? s.trackL : s.trackR) * dt) / R) % TAU;
        f.foot.position.y = f.c.foot.pivot[1] + f.up;
        f.foot.quaternion.setFromAxisAngle(Y, broken && end > 0 ? side * 0.62 : steer * end);
        if (broken) f.foot.quaternion.multiply(_q2.setFromAxisAngle(Z, -side * (skis ? 0.3 : 0.42)));
        f.foot.quaternion.multiply(_q2.setFromAxisAngle(X, skis ? f.tilt : f.spin));
        const swing = Math.atan2(f.up, FOOT_X - HINGE[0]);
        f.arm.quaternion.setFromAxisAngle(Z, side * swing);
        brace(f, swing);
      }
      const fit = s.alive && drive.every((i) => (s.modules[i]?.hp ?? 1) > 0), pull = fit ? Math.max(s.rpm ?? 0, Math.abs(s.throttle) * 0.9) : 0;
      run = run < 0 ? pull : run + (pull - run) * (1 - Math.exp(-dt * (pull > run ? 1.8 : 0.7)));
      const fast = run > 0.3;
      propObj.visible = !fast;
      discObj.visible = fast;
      (fast ? discObj : propObj).rotateOnAxis(Z, (fast ? 11 : run * 130) * dt);
    };
  };
}

const RADIUS = 1.2;
export function blade(s: Shop, dir: 1 | -1 = 1, scale = 1): void {
  const N = 22, rows: V3[][] = [], R = RADIUS * scale, section: [number, number][] = [[0.5, 0], [0.34, 0.62], [0.05, 1], [-0.28, 0.72], [-0.5, 0.04], [-0.2, -0.12], [0.2, -0.12], [0.5, 0]];
  for (let k = 0; k <= N; k++) {
    const f = 1 - (1 - k / N) ** 1.5, r = 0.06 + (R - 0.06) * f, chord = 0.118 + 0.105 * Math.sin(Math.min(1, f * 1.7) * HALF) - (f > 0.5 ? 0.085 * ((f - 0.5) / 0.5) ** 1.7 : 0), tip = Math.sqrt(Math.max(0, 1 - Math.max(0, (f - 0.88) / 0.12) ** 2.4)), th = 0.014 + 0.077 * (1 - f) ** 2.2, tw = (HALF * 0.78 * (1 - f) ** 0.9 + 0.2) * dir;
    rows.push(section.map(([u, v]): V3 => { const a = u * chord * tip * dir, b = v * th; return [a * Math.cos(tw) - b * Math.sin(tw), r, a * Math.sin(tw) + b * Math.cos(tw)]; }));
  }
  s.add(s.g, 'blond', sheet(rows, dir < 0).setAttribute('edge', new THREE.Float32BufferAttribute(rows.flatMap(() => section.map(([u]) => u + 0.5)), 1)));
}
export function film(): THREE.Material {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  m.userData.dry = true;
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);\nvec3 nonPerturbedNormal = normal;'); };
  m.customProgramCacheKey = () => 'nkl-film';
  return m;
}
export function veil(): PartGeo {
  const rings = [0.1, 0.24, 0.45, 0.75, 1.0, 1.13, 1.185, 1.2], m = 48, pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
  rings.forEach((r, i) => {
    const cover = (0.46 - 0.12 * r) * (i === rings.length - 1 ? 0 : 1), tip = i > 4;
    for (let j = 0; j <= m; j++) {
      const a = (j / m) * TAU, off = ((j / (m / 2)) % 1) - 0.5, smear = Math.exp(-off * off * 55) + 0.4 * Math.exp(-((Math.abs(off) - 0.27) ** 2) * 90);
      pos.push(Math.cos(a) * r, Math.sin(a) * r, 0);
      nor.push(0, 0, 1);
      col.push(...(tip ? [0.3, 0.235, 0.125] : [0.17, 0.115, 0.05]), cover * (0.28 + 0.88 * smear));
      if (i < rings.length - 1 && j < m) { const q = i * (m + 1) + j; idx.push(q, q + m + 2, q + 1, q, q + m + 1, q + m + 2); }
    }
  });
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  return new Map([['blur', g]]) as unknown as PartGeo;
}
