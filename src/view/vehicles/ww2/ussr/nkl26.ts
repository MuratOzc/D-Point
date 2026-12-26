import type { Seat } from '../../../men/man.ts';
import { onGun } from '../../../men/seats.ts';
import * as THREE from 'three';
import type { ArmorPlate } from '../../../../core/types/armour.ts';
import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { GUN, halfWidth, NKL_FRAMES, NKL_SHIELD, PIVOT, SHIELD_R } from '../../../../content/ww2/ussr/nkl26.ts';
import { plateGeometry, type AnimatedNode, type MatKey, type VehicleModel } from '../../kit.ts';
import { digits, stamp } from '../marks.ts';
import { engine, HUB, propeller } from './nkl26engine.ts';
import { blade, corners, film, leaf, moving, sheet, veil } from './nkl26gear.ts';
import { wreckage } from './nkl26wreck.ts';
import { Shop } from '../shop.ts';

const HALF = Math.PI / 2, ROOF = PIVOT[1], RING_Z = PIVOT[2], HOLE = 0.405, ROUND = 0.01, LAST = NKL_FRAMES.length - 1;
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const plus = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const board = (y: number, z: number): V3 => [halfWidth(y), y, z];

type Pair = { top: V3; low: V3 };
export const loft = (F: readonly Pair[], on: (y: number, z: number) => V3) => (t: number): Pair => {
  const i = Math.min(LAST - 1, Math.floor(t)), k = t - i, a = F[i], b = F[i + 1];
  if (i === 0) return { top: lerp(a.top, b.top, k), low: on(b.low[1] + (a.low[1] - b.low[1]) * (1 - k) ** 1.9, a.low[2] + (b.low[2] - a.low[2]) * k) };
  if (i === 1) return { top: lerp(a.top, b.top, k), low: lerp(a.low, b.low, k) };
  const z = i > 2 ? F[i - 1] : a, d = F[Math.min(LAST, i + 2)], on1 = (p: number, q: number, r: number, s: number) => 0.5 * (2 * q + (r - p) * k + (2 * p - 5 * q + 4 * r - s) * k * k + (3 * q - p - 3 * r + s) * k ** 3), cr = (p: V3, q: V3, r: V3, s: V3) => on(on1(p[1], q[1], r[1], s[1]), on1(p[2], q[2], r[2], s[2]));
  return { top: cr(z.top, a.top, b.top, d.top), low: cr(z.low, a.low, b.low, d.low) };
};
const section = loft(NKL_FRAMES, board);
export const STATIONS = [0, 0.2, 0.4, 0.7, 1, 1.5, 2, 2.35, 2.7, 3, 3.25, 3.5, 3.75, 4, 4.25, 4.5, 4.75, 5, 5.25, 5.5, 5.75, 6];
type Body = typeof section;
const flat = (t: number, body: Body = section) => body(t).top[0] - ROUND;
const SLOPE = halfWidth(1) - halfWidth(0);
const OUT: V3 = unit([1, -SLOPE, 0]);
const profile = (t: number, inset = 0, body: Body = section): V3[] => {
  const { top, low } = body(t), a = lerp(top, low, ROUND / Math.max(0.05, top[1] - low[1]));
  return [low, lerp(low, a, 0.5), a, [top[0] - ROUND * 0.35, top[1] - ROUND * 0.3, top[2]] as V3, [flat(t, body), top[1], top[2]] as V3].map(([x, y, z], i): V3 => [x - inset, y - (i > 1 ? inset : 0), z]);
};
const mount = (s: Shop, z: number, y: number, f: () => void): void => { s.at(board(y, z), [0, 0, Math.asin(OUT[1])], f); };
const crown = (z: number) => 0.012 * Math.min(1, Math.max(0, (0.02 - z) / 0.3));

function ringed(s: Shop) {
  const hx = flat(1), hz = 0.5, corner = Math.atan2(hx, hz), angles = [...Array.from({ length: 49 }, (_, i) => (i / 48) * Math.PI * 2), corner, Math.PI - corner, Math.PI + corner, Math.PI * 2 - corner].sort((a, b) => a - b);
  const deck = (r: number | null, y: number): V3[] => angles.map((a): V3 => { const [x, z] = [Math.sin(a), Math.cos(a)], k = r ?? Math.min(hx / Math.max(1e-6, Math.abs(x)), hz / Math.max(1e-6, Math.abs(z))); return [x * k, y, RING_Z + z * k]; });
  s.add('hull', 'ply', sheet([deck(HOLE - 0.01, ROOF), deck(null, ROOF)])).add('hull', 'wood', sheet([deck(HOLE - 0.01, ROOF - 0.018), deck(null, ROOF - 0.018)], true)).add('hull', 'wood', sheet([deck(HOLE - 0.01, ROOF - 0.018), deck(HOLE - 0.01, ROOF)]));
}
export function skin(s: Shop, body: Body = section, list = STATIONS, roof = 0): void {
  const rows = list.map((t) => profile(t, 0, body)), lined = list.map((t) => profile(t, 0.016, body)), across = [1, 0.66, 0.33, 0, -0.33, -0.66, -1], wear = (list: V3[][], hot: number[]): number[] => list.flatMap((r) => r.map((_, i) => (hot.includes(i) ? 0.92 : 0)));
  s.both(() => { s.add('hull', 'ply', sheet(rows).setAttribute('edge', new THREE.Float32BufferAttribute(wear(rows, [0, 3]), 1))).add('hull', 'wood', sheet(lined, true)); });
  const lid = (ts: number[], drop: number): V3[][] => ts.map((t) => { const { top } = body(t); return across.map((u): V3 => [u * flat(t, body), top[1] - drop + crown(top[2]) * (1 - u * u), top[2]]); });
  for (const ts of [list.filter((t) => t >= roof && t <= 1), list.filter((t) => t >= 2)]) s.add('hull', 'ply', sheet(lid(ts, 0))).add('hull', 'wood', sheet(lid(ts, 0.016), true));
  const floor = (up: number): V3[][] => list.map((t) => { const { low } = body(t); return [-1, 0, 1].map((u): V3 => [u * low[0], low[1] + up, low[2]]); });
  s.add('hull', 'ply', sheet(floor(0))).add('hull', 'wood', sheet(floor(0.012), true));
  const { top, low } = body(LAST);
  s.add('hull', 'ply', sheet([across.map((u): V3 => [u * low[0], low[1], low[2]]), across.map((u): V3 => [u * top[0], top[1] + 0.012 * (1 - u * u), top[2]])], true));
}

const LEAN = Math.atan2(2.0 - 1.36, ROOF - 0.42), TALL = Math.hypot(2.0 - 1.36, ROOF - 0.42);
function front(s: Shop): void {
  const T = 0.012, B = -0.014, H = TALL + 0.006, w = (y: number) => 0.357 + (0.15 * y) / TALL;
  const q = (verts: V3[]): ArmorPlate => ({ id: '', name: '', group: 'hull', material: 'rha', thicknessMm: 0, verts });
  s.at([0, 0.42, 2.0], [-LEAN, 0, 0], () => {
    s.add('hull', 'tin', plateGeometry([
      q([[-w(B), B, T], [w(B), B, T], [w(H), H, T], [-w(H), H, T]]), q([[w(B), B, -0.004], [-w(B), B, -0.004], [-w(H), H, -0.004], [w(H), H, -0.004]]),
      q([[w(B), B, T], [w(B), B, -0.004], [w(H), H, -0.004], [w(H), H, T]]), q([[-w(B), B, -0.004], [-w(B), B, T], [-w(H), H, T], [-w(H), H, -0.004]]),
      q([[-w(H), H, T], [w(H), H, T], [w(H), H, -0.004], [-w(H), H, -0.004]]), q([[-w(B), B, -0.004], [w(B), B, -0.004], [w(B), B, T], [-w(B), B, T]]),
    ], 0.0035));
    const us = [-1, -0.9, -0.45, 0, 0.45, 0.9, 1], vs = [0, 0.05, 0.35, 0.65, 0.955, 1], face = vs.map((v) => { const y = B + 0.003 + (H - B - 0.006) * v; return us.map((u): V3 => [u * (w(y) - 0.003), y, T + 0.0005]); });
    s.add('hull', 'tin', sheet(face, true).setAttribute('edge', new THREE.Float32BufferAttribute(vs.flatMap((_, i) => us.map((_u, k) => (i === 0 ? 1 : k === 0 || k === us.length - 1 || i === vs.length - 1 ? 0.9 : 0))), 1)));
    for (const [x, y] of [[0.3, 1.265], [-0.3, 1.265], [0, 1.265], [0.285, 0.815], [-0.285, 0.815], [0.186, 0.34], [-0.186, 0.34], [0.3, 0.056], [-0.3, 0.056], [0, 0.056]] as const) {
      s.add('hull', 'dark', new THREE.CircleGeometry(0.0225, 14), new THREE.Matrix4().makeTranslation(x, y, T + 0.001)).bolt([x, y, T], [0, 0, 1], 0.0165, 0.0125, 'dark').rod('dark', [x, y, T + 0.012], [x, y, T + 0.0165], 0.0095, 8);
    }
    s.at([0, 1.0, T], () => {
      s.add('hull', 'dark', new THREE.PlaneGeometry(0.408, 0.214), new THREE.Matrix4().makeTranslation(0, 0, 0.0008));
      const X = 0.196, Y = 0.099, D = 0.042, ringAt = (r: number, z: number): V3[] => Array.from({ length: 24 }, (_, i): V3 => { const k = i % 6, c = Math.floor(i / 6), a = (c + k / 5) * HALF, cx = X - 0.03, cy = Y - 0.03; return [(c === 0 || c === 3 ? cx : -cx) + Math.cos(a) * r, (c < 2 ? cy : -cy) + Math.sin(a) * r, z]; });
      const rows = [ringAt(0.03, 0), ringAt(0.03, D - 0.016), ringAt(0.0265, D - 0.006), ringAt(0.018, D)].map((r) => [...r, r[0]!]);
      s.add('hull', 'tin', sheet(rows, true).setAttribute('edge', new THREE.Float32BufferAttribute(rows.flatMap((r, i) => r.map(() => [0.75, 0.2, 0.95, 0][i]!)), 1)));
      const face = ringAt(0.018, D);
      s.add('hull', 'tin', new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(face.flatMap((p, i) => [[0, 0, D] as V3, p, face[(i + 1) % 24]].flat()), 3)));
      s.slab('tin', [0, 0, D + 0.001], [0.212, 0.03, 0.011], 0.0045).slab('black', [0, 0, D + 0.0036], [0.19, 0.0115, 0.008], 0.001);
    });
  });
}

function shovel(s: Shop) {
  mount(s, -0.766, 0.918, () => {
    s.at([0.05, 0, 0], [-0.595, 0, 0], () => {
      s.rod('blond', [0, 0, 0.47], [0, 0, -0.27], 0.0155, 10, 0.0185).lathe('hull', 'blond', [[0.012, 0.452], [0.022, 0.462], [0.0295, 0.485], [0.0285, 0.506], [0.018, 0.524], [0, 0.529]], 14);
      s.lathe('hull', 'bright', [[0.006, -0.36], [0.014, -0.34], [0.0205, -0.27], [0.0215, -0.225], [0.0195, -0.225]], 12);
      const wide = [0.066, 0.086, 0.09, 0.0905, 0.09, 0.08], rows = wide.map((w, i): V3[] => [-1, -0.6, -0.2, 0.2, 0.6, 1].map((u): V3 => [-0.012 - 0.018 * (1 - u * u) + 0.006 * i * 0.6, u * w, -0.315 - i * 0.046 - (i === 0 ? 0 : 0.004 * (1 - u * u) * i)]));
      leaf(s, 'bright', rows, 0.003);
      s.at([0, 0, 0.36], () => { s.slab('steel', [-0.028, 0, 0], [0.045, 0.05, 0.02], 0.004).add('hull', 'steel', new THREE.TorusGeometry(0.021, 0.0035, 5, 16)); });
      s.slab('steel', [-0.035, 0.05, -0.54], [0.03, 0.022, 0.03], 0.004).slab('steel', [0.002, 0.05, -0.55], [0.055, 0.02, 0.006], 0.002);
    });
  });
}

function rib(s: Shop, z0: number, z1: number, y: number, r = 0.0185): void {
  const a = plus(board(y, z0), OUT, 0.006), b = plus(board(y, z1), OUT, 0.006), g = new THREE.CylinderGeometry(r, r, z0 - z1, 12, 3).rotateX(HALF);
  g.setAttribute('edge', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(0.86), 1));
  s.add('hull', 'ply', g, new THREE.Matrix4().makeTranslation(...lerp(a, b, 0.5)));
}
export function fixings(s: Shop): void {
  for (const z of [1.5, -1.5]) mount(s, z, 0.385, () => { s.slab('tin', [0.004, 0, 0], [0.01, 0.098, 0.118], 0.003).slab('dark', [0.0105, 0, 0], [0.004, 0.05, 0.062], 0.001); for (const y of [1, -1]) for (const k of [1, -1]) s.bolt([0.009, y * 0.036, k * 0.046], [1, 0, 0], 0.0075, 0.006, 'steel'); });
  mount(s, 0, 0.42, () => {
    s.slab('tin', [0.004, 0.005, 0.012], [0.008, 0.155, 0.095], [0.12, 0, 0], 0.003);
    for (const y of [1, -1]) for (const k of [1, -1]) s.bolt([0.008, y * 0.058 + 0.005, k * 0.032 + 0.012 + y * 0.007], [1, 0, 0], 0.008, 0.007, 'steel');
    s.rod('steel', [0, 0, 0], [0.082, 0, 0], 0.02, 14).bolt([0.082, 0, 0], [1, 0, 0], 0.0165, 0.012, 'steel');
  });
  for (const k of [1, -1]) s.slab('tin', [0.418 + k * 0.012, 0.42, k * 0.013], [0.007, 0.285, 0.024], 0.002);
  s.slab('tin', [0.44, 0.42, 0], [0.008, 0.29, 0.04], 0.002).slab('tin', [0.4, 0.42, 0], [0.008, 0.29, 0.04], 0.002).slab('dark', [0.42, 0.42, 0], [0.034, 0.27, 0.012], 0.001);
  for (const y of [0.548, 0.292]) s.rod('steel', [0.392, y, 0], [0.47, y, 0], 0.0085, 8).bolt([0.468, y, 0], [1, 0, 0], 0.013, 0.008, 'steel');
  for (const y of [0.5, 0.465, 0.375, 0.34]) s.stud([0.444, y, 0], [1, 0, 0], 0.0075, 0.005, 'steel');
}
export function bracket(s: Shop): void {
  mount(s, -0.882, 1.185, () => {
    s.add('hull', 'tin', new THREE.ExtrudeGeometry(new THREE.Shape([[0.034, 0.075], [0.0, 0.092], [-0.032, 0.05], [-0.052, -0.045], [-0.04, -0.09], [-0.008, -0.1], [0.028, -0.06]].map(([z, y]) => new THREE.Vector2(-z, y))), { depth: 0.005, bevelEnabled: true, bevelSize: 0.0025, bevelThickness: 0.0015, bevelSegments: 1 }), new THREE.Matrix4().makeRotationY(HALF));
    for (const [y, z] of [[-0.075, -0.02], [-0.045, 0.012], [-0.03, -0.034]] as const) s.bolt([0.006, y, z], [1, 0, 0], 0.0075, 0.006, 'steel');
    s.slab('steel', [0.018, 0.015, -0.02], [0.03, 0.03, 0.035], 0.004).slab('steel', [0.018, 0.075, 0.008], [0.03, 0.035, 0.026], 0.004);
  });
}
export function foot(s: Shop): void {
  const patch = [[0.83, -1.335], [0.775, -1.29], [0.7, -1.33], [0.6, -1.4], [0.56, -1.475], [0.572, -1.565], [0.62, -1.545], [0.72, -1.468], [0.8, -1.393]] as const, c = board(0.69, -1.44);
  s.add('hull', 'tin', (() => { const pos: number[] = [], edge: number[] = [], up = (y: number, z: number): V3 => plus(board(y, z), OUT, 0.004); patch.forEach(([y, z], i) => { const [y1, z1] = patch[(i + 1) % patch.length]!; for (const p of [plus(c, OUT, 0.004), up(y, z), up(y1, z1)]) pos.push(...p); for (const p of [up(y, z), board(y, z), board(y1, z1), up(y, z), board(y1, z1), up(y1, z1)]) pos.push(...p); edge.push(0, 0.95, 0.95, 0.95, 0.9, 0.9, 0.95, 0.9, 0.95); }); return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1)); })());
  patch.forEach(([y, z]) => { const p = lerp(board(y, z), c, 0.2); s.stud(plus(p, OUT, 0.004), OUT, 0.0085, 0.005, 'tin'); });
}
function door(s: Shop): void {
  mount(s, 0.6975, 0.984, () => {
    s.slab('dark', [0, 0, 0], [0.004, 0.892, 0.588], 0.0005).slab('ply', [0.001, 0, 0], [0.01, 0.88, 0.576], 0.0025);
    for (const y of [0.335, -0.32]) {
      s.rod('tin', [0.011, y - 0.026, 0.2925], [0.011, y + 0.026, 0.2925], 0.0085, 10);
      for (const k of [1, -1]) s.slab('tin', [0.0075, y, 0.2925 + k * 0.024], [0.006, 0.042, 0.036], 0.002).stud([0.0105, y + 0.01, 0.2925 + k * 0.028], [1, 0, 0], 0.005, 0.003, 'steel').stud([0.0105, y - 0.01, 0.2925 + k * 0.028], [1, 0, 0], 0.005, 0.003, 'steel');
    }
    s.at([0, 0.012, -0.2925], () => {
      s.spin('bright', [[0.02, 0.004], [0.02, 0.011], [0.013, 0.014], [0.0105, 0.03], [0, 0.03]], 16, [0, 0, 0.012]);
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.034, 0.001, -0.012], [0.037, 0, 0.03], [0.034, -0.002, 0.1], [0.024, -0.004, 0.142]].map((p) => new THREE.Vector3(...p))), 12, 0.0095, 10, false);
      s.add('hull', 'bright', g.setAttribute('edge', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(1), 1))).add('hull', 'bright', new THREE.SphereGeometry(0.0095, 10, 6), new THREE.Matrix4().makeTranslation(0.034, 0.001, -0.012)).add('hull', 'bright', new THREE.SphereGeometry(0.0095, 10, 6), new THREE.Matrix4().makeTranslation(0.024, -0.004, 0.142));
    });
  });
}
export function spare(s: Shop): void {
  s.at([-0.458, 0.765, -0.12], [0, -HALF, 0], () => {
    s.at([0, 0, 0.02], [0, 0, -HALF], () => { blade(s, 1, 0.94); });
    s.at([0, 0, 0.02], [0, 0, HALF], () => { blade(s, 1, 0.94); });
    s.lathe('hull', 'blond', [[0, -0.04], [0.085, -0.04], [0.09, 0], [0.085, 0.05], [0.03, 0.05], [0.028, 0.02], [0, 0.02]], [0, 0, 0.02], 20);
    for (const z of [0.62, -0.66]) s.slab('tan', [z, 0, 0.041], [0.034, 0.198, 0.004], 0.0015).slab('tan', [z, 0.098, 0.008], [0.034, 0.004, 0.068], 0.0015).slab('tan', [z, -0.098, -0.004], [0.034, 0.004, 0.09], 0.0015).slab('steel', [z, 0.06, 0.044], [0.046, 0.03, 0.005], 0.002);
  });
}
function hull(s: Shop, marks: MatKey | null) {
  skin(s);
  ringed(s);
  front(s);
  s.both((side) => {
    rib(s, 1.4, -0.4, 1.452); rib(s, 1.885, -1.6, 0.53, 0.0195);
    if (side > 0) { rib(s, 1.655, 1.006, 1.0); rib(s, 0.392, -1.195, 1.0); } else rib(s, 1.655, -1.195, 1.0);
    for (const [z, y] of [[1.18, 0.64], [1.1, 0.86], [0.22, 1.23], [0.16, 0.86], [-0.28, 0.74], [-0.4, 0.86], [-0.62, 1.32], [0.3, 0.645]] as const) for (const k of [0, 0.045]) s.stud(board(y + k * 0.12, z - k), OUT, 0.0085, 0.0045, 'ply');
    mount(s, 1.235, 1.276, () => {
      const [w, h] = [0.139, 0.0715];
      s.slab('glass', [0.0005, 0, 0], [0.006, h * 2 - 0.02, w * 2 - 0.02], 0.001);
      for (const k of [1, -1]) s.slab('tin', [0.004, 0, k * (w - 0.008)], [0.014, h * 2, 0.0165], 0.003).slab('tin', [0.004, k * (h - 0.008), 0], [0.014, 0.0165, w * 2 - 0.03], 0.003).slab('tin', [0.002, 0, k * (w - 0.021)], [0.011, h * 2 - 0.03, 0.007], 0.002).slab('tin', [0.002, k * (h - 0.02), 0], [0.011, 0.007, w * 2 - 0.05], 0.002);
    });
    mount(s, 1.44, 1.345, () => {
      s.add('hull', 'tin', new THREE.ExtrudeGeometry(new THREE.Shape([[0.05, 0.05], [0.012, 0.078], [-0.03, 0.05], [-0.075, -0.03], [-0.06, -0.075], [0.0, -0.08], [0.032, -0.04]].map(([z, y]) => new THREE.Vector2(-z, y))), { depth: 0.006, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 1 }), new THREE.Matrix4().makeRotationY(HALF));
      for (const [y, z] of [[-0.05, -0.045], [-0.055, -0.012], [-0.018, -0.045], [0.03, -0.02]] as const) s.bolt([0.007, y, z], [1, 0, 0], 0.0085, 0.007, 'steel');
      s.slab('tin', [0.025, 0.02, 0.022], [0.05, 0.075, 0.012], 0.003).slab('tin', [0.025, 0.02, -0.012], [0.05, 0.075, 0.012], 0.003).rod('steel', [0.034, 0.022, 0.036], [0.034, 0.022, -0.026], 0.0085, 8);
    });
    fixings(s);
    bracket(s);
    foot(s);
  });

  door(s);
  if (marks) shovel(s);

  s.at([0.455, 0.995, 1.795], [-0.05, -0.04, 0], () => {
    s.lathe('hull', 'dark', [[0, -0.118], [0.026, -0.115], [0.054, -0.1], [0.075, -0.072], [0.0865, -0.036], [0.0895, 0.004], [0.0935, 0.006], [0.0945, 0.014], [0.0915, 0.0205], [0.084, 0.0205], [0.082, 0.013]], 28);
    s.lathe('hull', 'glass', [[0.083, 0.0125], [0.06, 0.0205], [0.03, 0.0245], [0, 0.0255]], 28).bolt([0, 0.09, 0.012], [0, 1, 0], 0.006, 0.006, 'steel');
    s.slab('steel', [-0.004, -0.096, -0.022], [0.036, 0.022, 0.044], 0.004);
  }, [0.88, 0.88, 0.88]);
  s.path('dark', [[0.462, 0.98, 1.688], [0.46, 0.94, 1.66], [0.443, 0.92, 1.62]], 0.0055, 5);
  s.slab('steel', [0.452, 0.888, 1.772], [0.01, 0.055, 0.045], [0, 0, 0.15], 0.002).slab('steel', [0.424, 0.872, 1.758], [0.066, 0.011, 0.05], [-0.5, 0, 0], 0.003).slab('steel', [0.413, 0.858, 1.745], [0.02, 0.05, 0.034], [-0.5, 0, 0], 0.004).bolt([0.4, 0.876, 1.772], [0, 0.5, 0.87], 0.009, 0.008, 'steel');

  if (marks) spare(s);
  if (marks) for (const k of [1, -1]) { const p = board(1.225, 0.08); stamp(s, marks, digits('13', 0.16), [k * p[0], p[1], p[2]], [k * OUT[0], OUT[1], 0], [0, 0, -k], undefined, 0.003); }

  s.turn('tin', [[HOLE - 0.006, ROOF - 0.05], [HOLE - 0.006, ROOF + 0.004], [HOLE, ROOF + 0.009]], 48, [0, 0, RING_Z]).turn('tin', [[0.452, ROOF - 0.002], [0.452, ROOF + 0.006], [0.449, ROOF + 0.009], [HOLE, ROOF + 0.009]], 48, [0, 0, RING_Z]);
  for (let i = 0; i < 14; i++) { const a = ((i + 0.5) / 14) * Math.PI * 2; s.stud([Math.sin(a) * 0.414, ROOF + 0.009, RING_Z + Math.cos(a) * 0.414], [0, 1, 0], 0.006, 0.004, 'steel'); }
  if (marks) engine(s, marks); else wreckage(s, section);
}

function ring(s: Shop): void {
  const rad = (d: number): number => (d * Math.PI) / 180, foot = 0.013, wide = 8.2, slim = 3.7;
  const top = (d: number) => { const next = NKL_SHIELD.findIndex((k) => k[0] > d), i = next < 0 ? NKL_SHIELD.length - 2 : Math.max(0, next - 1), [a, ha] = NKL_SHIELD[i], [b, hb] = NKL_SHIELD[i + 1]; return ha + ((hb - ha) * Math.min(1, Math.max(0, (d - a) / (b - a)))); };
  const at = (d: number, y: number, r = SHIELD_R): V3 => [Math.sin(rad(d)) * r, y, Math.cos(rad(d)) * r];
  const shell = (from: number, to: number, lo: (d: number) => number, hi: (d: number) => number, step = 5) => {
    const n = Math.max(2, Math.ceil((to - from) / step)), ds = [...new Set([...Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n), ...NKL_SHIELD.map((k) => k[0]).filter((d) => d > from + 0.1 && d < to - 0.1)])].sort((a, b) => a - b), t = 0.006, cols = [0, 0.04, 0.5, 0.96, 1];
    const face = (r: number, turn: boolean): void => {
      const rows = ds.map((d) => cols.map((v) => at(d, lo(d) + (hi(d) - lo(d)) * v, r))), g = sheet(rows, turn), nor = g.getAttribute('normal') as THREE.BufferAttribute;
      ds.forEach((d, i) => { cols.forEach((_, j) => { const k = turn ? -1 : 1; nor.setXYZ(i * cols.length + j, Math.sin(rad(d)) * k, 0, Math.cos(rad(d)) * k); }); });
      s.add('turret', 'tin', g.setAttribute('edge', new THREE.Float32BufferAttribute(ds.flatMap((_, i) => cols.map((_v, c) => (c === 0 || c === 4 || i === 0 || i === ds.length - 1 ? 0.92 : 0))), 1)));
    };
    face(SHIELD_R + t / 2, false); face(SHIELD_R - t / 2, true);
    const rim = (line: V3[], turn: boolean) => { const r = t / 2 / SHIELD_R; s.add('turret', 'tin', sheet(line.map((p): V3[] => [[p[0] * (1 - r), p[1], p[2] * (1 - r)], [p[0] * (1 + r), p[1], p[2] * (1 + r)]]), turn).setAttribute('edge', new THREE.Float32BufferAttribute(line.flatMap(() => [0.9, 1]), 1))); };
    rim(ds.map((d) => at(d, hi(d))), true); rim(ds.map((d) => at(d, lo(d))), false);
    rim([at(from, lo(from)), at(from, hi(from))], false); rim([at(to, lo(to)), at(to, hi(to))], true);
  };
  const base = (): number => foot, sill = (): number => 0.127, arch = (d: number): number => 0.302 - ((Math.abs(d) - slim) / (wide - slim)) ** 2 * 0.055;
  shell(-53, -wide, base, top); shell(wide, 53, base, top); shell(-wide, wide, base, sill);
  shell(-wide, -slim, arch, top, 1.2); shell(slim, wide, arch, top, 1.2); shell(-slim, slim, () => 0.376, top);
  for (const [d, y] of [[-2.6, 0.06], [2.6, 0.06], [43.5, 0.056], [50, 0.036], [-43.5, 0.056], [-50, 0.036]] as const) s.stud(at(d, y, SHIELD_R + 0.003), at(d, 0, 1), 0.0095, 0.005, 'steel');

  const rail = (r: number, wire: number, y: number): void => { const g = new THREE.TorusGeometry(r, wire, 6, 38).rotateX(HALF); s.add('turret', 'tin', g.setAttribute('edge', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(0.8), 1)), new THREE.Matrix4().makeTranslation(0, y, 0)); };
  rail(0.427, 0.0115, 0.024); rail(0.427, 0.0125, 0.068);
  for (let d = 62; d < 300; d += 29.5) s.at([0, 0, 0], [0, rad(d), 0], () => { s.slab('tin', [0, 0.046, 0.427], [0.03, 0.036, 0.013], 0.002).slab('tin', [0, 0.052, 0.4], [0.034, 0.05, 0.008], 0.002).lathe('turret', 'steel', [[0, -0.013], [0.014, -0.013], [0.014, 0.013], [0, 0.013]], [0, 0.046, 0.411], [0, HALF, 0], 12).bolt([0, 0.052, 0.396], [0, 0, -1], 0.007, 0.006, 'steel'); });
  for (const k of [1, -1]) {
    s.at([0, 0, 0], [0, rad(k * 71), 0], () => { s.turn('tin', [[0.0165, 0.01], [0.0165, 0.142], [0.0135, 0.146], [0, 0.146]], 14, [0, 0, 0.43]).turn('tin', [[0.021, 0.056], [0.021, 0.08]], 14, [0, 0, 0.43]); });
    s.at([0, 0, 0], [0, rad(k * 84), 0], () => { s.rod('steel', [0, 0.034, 0.415], [0, 0.034, 0.458], 0.0085, 10).bolt([0, 0.034, 0.458], [0, 0, 1], 0.012, 0.008, 'steel').rod('tin', [0, 0.034, 0.45], [k * 0.04, 0.118, 0.45], 0.0085, 9, 0.007).add('turret', 'tin', new THREE.SphereGeometry(0.0125, 10, 7), new THREE.Matrix4().makeTranslation(k * 0.041, 0.121, 0.45)); });
    s.path('steel', [at(k * 52, 0.13, SHIELD_R - 0.008), at(k * 55, 0.145, SHIELD_R + 0.002), at(k * 55, 0.235, SHIELD_R + 0.002), at(k * 52, 0.25, SHIELD_R - 0.008)], 0.005, 6, 0.4);
    s.rod('tin', at(k * 30, 0.068, 0.427), at(k * 30, 0.33, SHIELD_R - 0.01), 0.007, 7).rod('tin', at(k * 13, 0.068, 0.427), at(k * 13, 0.3, SHIELD_R - 0.01), 0.007, 7);
  }

  s.slab('steel', [0, 0.066, GUN[2]], [0.15, 0.016, 0.07], 0.004).slab('steel', [0, 0.066, 0.4], [0.09, 0.014, 0.07], 0.004).lathe('turret', 'steel', [[0.026, 0], [0.022, 0.03], [0.017, 0.07], [0.022, 0.078], [0.022, 0.092], [0, 0.094]], [0, 0.07, GUN[2]], [-HALF, 0, 0], 12);
  s.both(() => { s.slab('steel', [0.041, GUN[1] - 0.035, GUN[2]], [0.009, 0.09, 0.045], 0.003).slab('steel', [0.022, GUN[1] - 0.078, GUN[2]], [0.045, 0.012, 0.045], 0.003); });
  s.rod('steel', [-0.05, GUN[1], GUN[2]], [0.05, GUN[1], GUN[2]], 0.009, 9);
  s.both(() => { s.slab('base', [0.31, -0.2, -0.16], [0.09, 0.2, 0.2], [0, 0.4, 0], 0.01); for (const y of [-0.12, -0.18]) s.turn('dark', [[0.088, -0.024], [0.092, -0.01], [0.092, 0.01], [0.088, 0.024], [0, 0.024]], 16, [0.31, y, -0.16]); });
}

export function machineGun(s: Shop, muzzle: number): void {
  s.into('gun', () => {
    s.slab('dark', [0, 0, -0.1], [0.052, 0.074, 0.36], 0.008).slab('steel', [0.0275, 0.008, -0.12], [0.004, 0.03, 0.2], 0.001).slab('dark', [0, 0.036, -0.13], [0.04, 0.014, 0.24], 0.004);
    s.turn('dark', [[0, 0.044], [0.05, 0.044], [0.085, 0.052], [0.0885, 0.06], [0.0885, 0.094], [0.083, 0.102], [0.03, 0.104], [0.026, 0.112], [0, 0.113]], 24, [0, 0, -0.035]);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; s.slab('dark', [Math.cos(a) * 0.058, 0.1035, -0.035 + Math.sin(a) * 0.058], [0.036, 0.004, 0.007], [0, -a, 0], 0.001); }
    s.lathe('gun', 'bright', [[0.0105, 0.08], [0.0105, 0.4], [0.016, 0.405], [0.016, 0.435], [0.0125, 0.44], [0, 0.44]], [0, -0.034, 0], 12).slab('dark', [0, -0.02, 0.33], [0.022, 0.034, 0.022], 0.003).slab('dark', [0, -0.018, 0.418], [0.024, 0.034, 0.03], 0.003);
    s.lathe('gun', 'steel', [[0.024, 0.062], [0.052, 0.064], [0.055, 0.07], [0.052, 0.077], [0.024, 0.08]], 22);
    s.slab('dark', [0, -0.05, -0.24], [0.014, 0.012, 0.09], 0.003).slab('wood', [0, -0.088, -0.262], [0.032, 0.1, 0.044], [0.28, 0, 0], 0.01).rod('steel', [0, -0.042, -0.205], [0, -0.066, -0.214], 0.004, 5);
    s.both(() => { s.rod('steel', [0.022, 0.012, -0.27], [0.022, 0.012, -0.43], 0.0055, 6).path('steel', [[0.022, 0.012, -0.43], [0.019, -0.03, -0.44], [0.0, -0.075, -0.44]], 0.0055, 6, 0.4); });
    s.rod('steel', [0.026, 0.012, -0.03], [0.055, 0.012, -0.03], 0.0055, 6).slab('dark', [0, 0.062, -0.24], [0.03, 0.05, 0.022], 0.004).add('gun', 'dark', new THREE.TorusGeometry(0.013, 0.0035, 5, 14), new THREE.Matrix4().makeTranslation(0, 0.099, -0.24));
  });
  const ribs: [number, number][] = [[0.0185, 0.075], [0.0185, 0.1]];
  for (let i = 0; i < 14; i++) { const z = 0.104 + i * 0.022; ribs.push([0.0135, z], [0.0185, z + 0.006], [0.0185, z + 0.013]); }
  ribs.push([0.0195, 0.413], [0.02, 0.44], [0.0105, 0.443], [0.0098, muzzle - 0.042], [0.013, muzzle - 0.038], [0.013, muzzle - 0.022], [0.0112, muzzle - 0.018], [0.0145, muzzle - 0.002], [0.013, muzzle], [0.0065, muzzle], [0.006, muzzle - 0.04], [0, muzzle - 0.04]);
  s.lathe('barrel', 'steel', ribs, 12);
  s.box('barrel', 'dark', [0, 0.024, muzzle - 0.05], [0.004, 0.026, 0.01], 0.001);
}

const GUNNER: V3 = [0, -0.42, -0.14];
const gunner = (snow: boolean): Seat => ({
  group: 'turret', tag: 'gunner', at: GUNNER, face: 'veit', outfit: snow ? 'sledgeWhite' : 'sledge',
  pose: { nod: 0.06, left: { at: [0.075, 0.6, 0.29], along: [-0.35, 0.1, 1], palm: [-1, -0.2, 0], around: 0.02 }, right: { at: [-0.035, 0.565, 0.22], along: [0.3, 0.1, 1], palm: [1, -0.2, 0], around: 0.018 }, feet: [[0.1, -0.76, 0.02], [-0.1, -0.76, 0]] },
  follow: onGun(GUNNER, [0, 0.22, 0.34]),
});
function remains(): VehicleModel {
  const s = new Shop();
  hull(s, null);
  return { groups: s.build() };
}
export function buildNKL(def: GroundDef): VehicleModel {
  const s = new Shop(), snow = !!def.skis, marks: MatKey = snow ? 'red' : 'white', left: { model?: VehicleModel } = {}, list = corners(def), screw = new Shop();
  hull(s, marks);
  s.into('turret', () => { ring(s); });
  machineGun(s, def.gun.barrelLength);
  propeller(screw);
  const hub = { name: 'own', group: 'hull', pivot: HUB, axis: [0, 0, 1], gain: 0 } as const, prop: AnimatedNode = { ...hub, axis: [0, 0, 1], parts: screw.part() }, disc: AnimatedNode = { ...hub, axis: [0, 0, 1], parts: veil() };
  return {
    groups: s.build(),
    men: [gunner(snow)],
    nodes: [...list.flatMap((c) => [c.foot, c.arm, c.strut]), prop, disc],
    livery: { snow: { wash: 1.35, washColor: 0xb2b3a9 } },
    animate: moving(def, list, prop, disc),
    materials: (_, wreck) => ({ blur: wreck ? new THREE.MeshBasicMaterial({ visible: false }) : film() }),
    charred: () => (left.model ??= remains()),
    stains: [[0, 1.93, -1.06, -0.13], [0, 0.62, -1.72, -0.3]],
  };
}
