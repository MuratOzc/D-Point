import type { Seat } from '../../../men/man.ts';
import { onGun } from '../../../men/seats.ts';
import * as THREE from 'three';
import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { AXIS42, GUN42, halfWidth42, HOOD_END, HOOD_R, HOOD_TOP, hoodAt, hoodTop, NKL42_FRAMES, PIVOT42, RAIL_X, RAIL_Y, RAIL_Z, ROCKET_LONG, ROCKET_NOSE, ROCKET_Y } from '../../../../content/ww2/ussr/nkl42.ts';
import { hung } from '../../../../battle/match/fire.ts';
import type { AnimatedNode, MatKey, VehicleModel } from '../../kit.ts';
import { bracket, fixings, foot, loft, machineGun, skin, spare, STATIONS } from './nkl26.ts';
import { pipe, propeller, radial, striped } from './nkl26engine.ts';
import { corners, film, Lean, leaf, moving, sheet, veil } from './nkl26gear.ts';
import { wreckage } from './nkl26wreck.ts';
import { Shop } from '../shop.ts';

const HALF = Math.PI / 2, TAU = Math.PI * 2, ROOF = PIVOT42[1], RING_Z = PIVOT42[2], SLOPE = halfWidth42(1) - halfWidth42(0), LONG = Math.hypot(1, SLOPE), OUT: V3 = [1 / LONG, -SLOPE / LONG, 0];
const plus = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const board = (y: number, z: number): V3 => [halfWidth42(y), y, z];
const mount = (s: Shop, z: number, y: number, f: () => void): void => { s.at(board(y, z), [0, 0, Math.asin(OUT[1])], f); };
const moved = (s: Shop, dy: number, dz: number, f: () => void) => { s.under(new THREE.Matrix4().set(1, SLOPE - 0.15 / 1.13, 0, 0.309 - 0.35 + (0.15 * 0.42) / 1.13 + SLOPE * dy, 0, 1, 0, dy, 0, 0, 1, dz, 0, 0, 0, 1), f); };
function rib(s: Shop, z0: number, z1: number, y: number, r = 0.0175): void {
  const a = plus(board(y, z0), OUT, 0.005), g = new THREE.CylinderGeometry(r, r, z0 - z1, 12, 3).rotateX(HALF);
  s.add('hull', 'ply', g.setAttribute('edge', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(0.86), 1)), new THREE.Matrix4().makeTranslation(a[0], a[1], (z0 + z1) / 2));
}

const SHEET: readonly (readonly [z: number, y: number, edgeZ?: number, edgeY?: number])[] = [
  [1.9, 0.296], [2.0, 0.302], [2.09, 0.327], [2.16, 0.374], [2.2, 0.435], [2.212, 0.49], [2.204, 0.55], [2.155, 0.627], [1.972, 0.79], [1.769, 0.96], [1.6, 1.1],
  [1.512, 1.17, 1.5, 1.158], [1.474, 1.205, 1.41, 1.215], [1.458, 1.245, 1.342, 1.258], [1.394, 1.405, 1.215, 1.392], [1.352, 1.473, 1.165, 1.462], [1.29, 1.504, 1.132, 1.497], [1.2, 1.511, 1.1, 1.51], [1.04, 1.511],
];
const PANE = 12, FLAT = 0.2;
const front = (row: number, x: number, lift = 0.004): V3 => {
  const [z, y, ez = z, ey = y] = SHEET[row], w = halfWidth42(ey) + 0.004, q = Math.max(0, (Math.abs(x) - FLAT) / (w - FLAT)) ** 2;
  return [x, y + (ey - y) * q + lift * 0.6, z + (ez - z) * q + lift * 0.6];
};
const EDGE: [topZ: number, topY: number, lowZ: number, lowY: number][] = SHEET.slice(5).map(([z, y, ez = z, ey = y], i) => { const [lz, ly] = SHEET[Math.max(0, 5 - i)]; return [ez, ey, i < 6 ? lz : 1.9 - (i - 5) * 0.045, i < 6 ? ly : 0.302]; });
const N = EDGE.length - 1, NOSE_T = EDGE.slice(0, N).map((_, i) => i / N), after = loft(NKL42_FRAMES, board);
function body(t: number): { top: V3; low: V3 } {
  if (t >= 1) return after(t);
  const f = Math.max(0, t) * N, i = Math.min(N - 1, Math.floor(f)), k = f - i, end = after(1), to = i + 1 < N ? EDGE[i + 1] : [end.top[2], end.top[1], end.low[2], end.low[1]], [tz, ty, lz, ly] = EDGE[i].map((v, j) => v + (to[j] - v) * k) as [number, number, number, number];
  return { top: board(ty, tz), low: board(ly, lz) };
}

const smooth = (s: Shop, rows: V3[][], t = 0.005) => { const g = sheet(rows), n = g.getAttribute('normal'), w = rows[0].length; s.add(s.g, 'tin', g).add(s.g, 'tin', sheet(rows.map((r, i) => r.map(([x, y, z], j): V3 => { const k = i * w + j; return [x - n.getX(k) * t, y - n.getY(k) * t, z - n.getZ(k) * t]; })), true)); };
function nose(s: Shop): void {
  const across = [1, 0.985, 0.9, 0.8, 0.7, 0.6, 0.5, 0.25, 0, -0.25, -0.5, -0.6, -0.7, -0.8, -0.9, -0.985, -1], rows = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const w = (row: number) => halfWidth42(SHEET[row][3] ?? SHEET[row][1]) + 0.004, strip = (list: number[], us: (row: number) => number[]): void => { smooth(s, list.map((r) => us(r).map((x) => front(r, x)))); };
  strip(rows(0, PANE), (r) => across.map((u) => u * w(r)));
  strip(rows(PANE + 2, SHEET.length - 1), (r) => across.map((u) => u * w(r)));
  s.both(() => { s.path('tin', rows(3, PANE + 1).map((r): V3 => { const q = front(r, w(r) - 0.004); return [q[0] - 0.001, q[1] - 0.002, q[2] - 0.002]; }), 0.0045, 6, 0.3, 2); });
  const wide = (r: number) => [0.236, 0.232, 0.212][r - PANE], cheek = [0, 0.15, 0.3, 0.48, 0.66, 0.84, 0.97, 1];
  strip(rows(PANE, PANE + 2), (r) => cheek.map((k) => w(r) + (wide(r) - w(r)) * k)); strip(rows(PANE, PANE + 2), (r) => cheek.map((k) => -(wide(r) + (w(r) - wide(r)) * k)));
  const back = (p: V3, by: number): V3 => [p[0], p[1] - by * 0.35, p[2] - by], pane = (k: number, by: number): V3[][] => rows(PANE, PANE + 2).map((r) => [k > 0 ? wide(r) + 0.006 : -0.004, k > 0 ? 0.004 : -wide(r) - 0.006].map((x) => back(front(r, x), by)));
  for (const k of [1, -1]) s.add('hull', 'glass', sheet(pane(k, 0.012)));
  const line = (a: V3, b: V3, mat: MatKey, r: number): void => { s.rod(mat, a, b, r, 7); };
  for (let r = PANE; r < PANE + 2; r++) { line(back(front(r, 0), -0.002), back(front(r + 1, 0), -0.002), 'tin', 0.0115); for (const k of [1, -1]) line(back(front(r, k * wide(r)), 0.006), back(front(r + 1, k * wide(r + 1)), 0.006), 'dark', 0.0045); }
  for (const r of [PANE, PANE + 2]) line(back(front(r, wide(r)), 0.006), back(front(r, -wide(r)), 0.006), 'dark', 0.0045);
}

const shape = (pts: readonly (readonly [z: number, y: number])[], holes: (readonly (readonly [number, number])[])[] = []) => {
  const f = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(-z, y)));
  for (const h of holes) f.holes.push(new THREE.Path(h.map(([z, y]) => new THREE.Vector2(-z, y))));
  return f;
};
const flat = (s: Shop, mat: MatKey, pts: readonly (readonly [z: number, y: number])[], from: number, to: number, holes: (readonly (readonly [number, number])[])[] = [], bevel = 0.0015): void => {
  mount(s, 0, 1, () => {
    const turn = (list: readonly (readonly [number, number])[]): [number, number][] => list.map(([z, y]) => [z, (y - 1) / OUT[0]]);
    s.add(s.g, mat, new THREE.ExtrudeGeometry(shape(turn(pts), holes.map(turn)), { depth: to - from - bevel, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 }), new THREE.Matrix4().makeRotationY(HALF).setPosition(from, 0, 0));
  });
};
const rounded = (pts: [number, number][], r: number, n = 4): [number, number][] => pts.flatMap((p, i): [number, number][] => {
  const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length], go = (q: [number, number]): [number, number] => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.min(r / d, 0.45); return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; }, A = go(a), B = go(b);
  return Array.from({ length: n + 1 }, (_, j) => { const t = j / n, u = 1 - t; return [u * u * A[0] + 2 * u * t * p[0] + t * t * B[0], u * u * A[1] + 2 * u * t * p[1] + t * t * B[1]]; });
});
const grown = (pts: [number, number][], by: number): [number, number][] => { const c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]); return pts.map(([z, y]) => { const dz = z - c[0], dy = y - c[1], l = Math.hypot(dz, dy); return [z + (dz / l) * by, y + (dy / l) * by]; }); };

const WINDOW: [number, number][] = [[1.145, 1.117], [1.145, 1.25], [1.03, 1.323], [0.805, 1.33], [0.832, 1.117]];
function pane(s: Shop): void {
  const w = rounded(WINDOW, 0.022);
  flat(s, 'dark', grown(w, 0.014), -0.002, 0.0075, [], 0);
  flat(s, 'glass', w, 0, 0.009, [], 0);
  flat(s, 'steel', grown(w, 0.012), 0, 0.0115, [grown(w, 0.002)]);
}
function leafOf(s: Shop, out: [number, number][], hinge: number, latch: [z: number, y: number], dir: 1 | -1): void {
  flat(s, 'dark', grown(out, 0.007), 0, 0.002, [], 0);
  flat(s, 'ply', out, 0, 0.005);
  for (const y of [1.24, 0.66]) mount(s, hinge, y, () => { s.slab('tin', [0.007, 0, 0], [0.008, 0.038, 0.062], 0.002).rod('steel', [0.012, -0.021, 0], [0.012, 0.021, 0], 0.0065, 8); });
  mount(s, latch[0], latch[1], () => { s.rod('steel', [0, 0, 0], [0.03, 0, 0], 0.009, 8).rod('steel', [0.03, 0, -0.008 * dir], [0.032, -0.012, 0.085 * dir], 0.0085, 8, 0.0065); });
}
function doors(s: Shop): void {
  leafOf(s, rounded([[0.46, 0.585], [0.46, 1.365], [-0.045, 1.365], [-0.045, 0.585]], 0.06), 0.462, [-0.02, 0.975], 1);
  for (let i = 0; i < 9; i++) for (const y of [1.305, 0.64]) s.stud(plus(board(y, 0.42 - i * 0.052), OUT, 0.006), OUT, 0.0068, 0.004, 'ply');
  pane(s);
  s.under(new THREE.Matrix4().makeScale(-1, 1, 1), () => {
    leafOf(s, rounded([[1.41, 0.56], [1.4, 0.7], [1.31, 1.195], [1.06, 1.375], [0.84, 1.375], [0.775, 1.31], [0.775, 0.56]], 0.05), 0.772, [1.3, 1.01], -1);
    pane(s);
    for (let i = 0; i < 9; i++) for (const y of [1.06, 0.62]) s.stud(plus(board(y, 0.82 + i * 0.06), OUT, 0.006), OUT, 0.0068, 0.004, 'ply');
  });
}
function mirror(s: Shop): void {
  const root = board(1.285, 1.24), end: V3 = [0.555, 1.268, 1.125];
  s.slab('dark', [root[0] + 0.012, root[1], root[2]], [0.03, 0.046, 0.034], 0.004).rod('tin', root, end, 0.0085, 9).slab('dark', end, [0.03, 0.034, 0.03], 0.005);
  s.at([end[0] + 0.012, end[1] - 0.004, end[2] + 0.008], () => {
    s.lathe('hull', 'tin', [[0.056, -0.004], [0.062, -0.002], [0.063, 0.006], [0.055, 0.021], [0.036, 0.031], [0, 0.034]], 28).lathe('hull', 'lens', [[0, -0.003], [0.057, -0.003]], 28);
  });
}
function lamps(s: Shop) {
  s.at([0.3, 1.128, 1.7], [-0.03, 0.06, 0], () => {
    s.lathe('hull', 'tin', [[0, -0.112], [0.03, -0.108], [0.062, -0.09], [0.086, -0.058], [0.095, -0.018], [0.097, 0.004], [0.103, 0.006], [0.105, 0.018], [0.1, 0.027], [0.091, 0.026], [0.089, 0.014]], 32);
    s.lathe('hull', 'bright', [[0.09, 0.0135], [0.064, 0.0165], [0.032, 0.0185], [0, 0.019]], 28);
    for (let i = -6; i <= 6; i++) { const x = i * 0.013, h = Math.sqrt(0.085 ** 2 - x * x); s.slab(i % 2 ? 'glass' : 'lens', [x, 0, 0.0125 + 0.009 * (1 - (x / 0.09) ** 2)], [0.0075, h * 2, 0.006], 0.0025); }
    s.slab('tin', [0, -0.104, -0.02], [0.04, 0.03, 0.05], 0.005);
  });
  s.slab('tin', [0.31, 1.012, 1.695], [0.11, 0.012, 0.08], 0.003).slab('dark', [0.325, 0.998, 1.672], [0.06, 0.04, 0.05], 0.005).path('black', [[0.33, 1.02, 1.63], [0.375, 1.035, 1.6], [0.395, 1.03, 1.55], [0.383, 1.02, 1.53]], 0.0055, 6, 0.4);
  s.at([0.315, 0.918, 1.875], [0.03, -0.02, 0], () => {
    s.lathe('hull', 'tin', [[0, -0.05], [0.03, -0.05], [0.055, -0.04], [0.064, -0.022], [0.066, 0.012], [0.06, 0.022], [0.021, 0.026], [0.019, 0.031], [0, 0.031]], 28);
    for (let i = 0; i < 8; i++) s.at([0, 0, 0.0245], [0, 0, (i / 8) * TAU], () => { s.slab('black', [0, 0.038, 0], [0.008, 0.022, 0.0035], 0.001); });
    s.lathe('hull', 'black', [[0.011, 0.0314], [0, 0.0314]], 14).slab('tin', [0.022, -0.05, -0.05], [0.04, 0.03, 0.05], [-0.6, 0, 0], 0.004);
  });
}

function hubPlate(s: Shop) {
  s.under(new THREE.Matrix4().makeScale(-1, 1, 1), () => { s.at([0.456, 0.635, -0.42], () => {
    s.spin('steel', [[0.092, -0.01], [0.092, 0.006], [0.088, 0.01], [0.046, 0.01], [0.044, 0.016], [0.034, 0.016], [0.032, 0.002]], 32).spin('black', [[0.033, 0.003], [0, 0.003]], 16);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; s.at([0.0103, Math.cos(a) * 0.068, Math.sin(a) * 0.068], () => { s.spin('black', [[0.0125, 0.0006], [0, 0.0006]], 10); }); }
  }); });
}
function skis(s: Shop): void {
  const side = (y: number, z: number, out: number): V3 => { const p = plus(board(y, z), OUT, out); return [-p[0], p[1], p[2]]; };
  for (const [y, z, out, len] of [[0.845, -0.22, 0.02, 1.95], [0.79, -0.3, 0.034, 1.95]] as const) {
    const rows: V3[][] = [];
    for (let i = 0; i <= 22; i++) {
      const t = i / 22, wide = 0.04 * (t > 0.88 ? Math.sqrt(Math.max(0.04, 1 - ((t - 0.88) / 0.12) ** 2)) : 1 - 0.18 * Math.sin(t * Math.PI)), curl = t > 0.8 ? 0.16 * ((t - 0.8) / 0.2) ** 2 : 0, at = z - len / 2 + len * t;
      rows.push([1, 0.4, -0.4, -1].map((u) => side(y + u * wide + curl * 0.5 - 0.05 * t + (t < 0.12 ? 0.05 * (1 - t / 0.12) ** 2 : 0), at, out + 0.012 * Math.sin(t * Math.PI))));
    }
    leaf(s, 'blond', rows, 0.011, true);
  }
  for (const [k, y] of [[1, 0.876], [-1, 0.9]] as const) {
    const a = side(y + 0.016 * k, -0.86, 0.062), b = side(y - 0.016 * k, 0.6, 0.062), [tip, grip] = k > 0 ? [b, a] : [a, b], dir = Math.sign(tip[2] - grip[2]);
    s.rod('blond', a, b, 0.0095, 8).rod('steel', tip, [tip[0], tip[1], tip[2] + dir * 0.06], 0.005, 6, 0.002).rod('wood', grip, [grip[0], grip[1], grip[2] + dir * 0.11], 0.0125, 8);
    s.at([tip[0], tip[1], tip[2] - dir * 0.05], [0, 0.35, 0], () => {
      s.add('hull', 'blond', new THREE.TorusGeometry(0.062, 0.006, 6, 24));
      for (let i = 0; i < 4; i++) s.at([0, 0, 0], [0, 0, (i * Math.PI) / 4], () => { s.slab('wood', [0, 0, 0], [0.12, 0.007, 0.004]); });
    });
  }
  for (const z of [-0.72, 0.42]) s.at(side(0.84, z, 0.045), [0, 0, 0.13], () => { s.slab('wood', [-0.028, 0.0, 0], [0.005, 0.17, 0.03], 0.0015).slab('wood', [0, 0.085, 0], [0.06, 0.005, 0.03], 0.0015).slab('wood', [0, -0.085, 0], [0.06, 0.005, 0.03], 0.0015).slab('steel', [-0.032, 0.03, 0], [0.005, 0.026, 0.04], 0.002); });
}
function tools(s: Shop) {
  const on = (z: number, y: number, f: () => void) => { const p = board(y, z); s.at([-p[0], y, z], [0, 0, -Math.asin(OUT[1])], f); };
  on(-0.84, 1.09, () => {
    s.rod('dark', [-0.022, -0.035, -0.3], [-0.022, -0.02, 0.06], 0.021, 10, 0.024).lathe('hull', 'dark', [[0, -0.03], [0.014, -0.024], [0.021, 0]], [-0.022, -0.035, -0.3], 10);
    const g = new THREE.ExtrudeGeometry(new THREE.Shape([[-0.03, -0.045], [0.21, -0.055], [0.215, 0.04], [0.19, 0.062], [-0.03, 0.05]].map(([z, y]) => new THREE.Vector2(-z, y))), { depth: 0.004, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 1 });
    s.add('hull', 'steel', g, new THREE.Matrix4().makeRotationY(HALF).setPosition(-0.014, 0, 0));
    s.rod('blond', [-0.03, -0.062, 0.02], [-0.03, -0.03, 0.4], 0.0165, 10, 0.0145).add('hull', 'blond', new THREE.SphereGeometry(0.0155, 10, 8), new THREE.Matrix4().makeTranslation(-0.03, -0.03, 0.4));
    for (const z of [-0.18, 0.06]) s.slab('wood', [-0.028, -0.03, z], [0.05, 0.075, 0.03], 0.004).slab('steel', [-0.055, -0.03, z], [0.004, 0.026, 0.038], 0.0015);
  });
}

function power(s: Shop) {
  s.at([0, AXIS42 - 1.66, -0.03], () => { radial(s); });
  const R = 0.25;
  s.lathe('hull', 'tin', [[0, -1.46], [0.17, -1.46], [0.232, -1.45], [R, -1.42], [R, -0.972], [0.246, -0.957], [0.236, -0.95]], [0, AXIS42, 0], 40).lathe('hull', 'tin', [[0.238, -0.951], [0.012, -0.694], [0, -0.69]], [0, AXIS42, 0], 40);
  s.lathe('hull', 'tin', [[R, -0.99], [R + 0.006, -0.986], [R + 0.006, -0.968], [R, -0.962]], [0, AXIS42, 0], 40);
  s.turn('pipe', [[0.036, 0.24], [0.036, 0.256], [0.027, 0.262], [0.027, 0.282], [0.05, 0.285], [0.05, 0.298], [0.044, 0.303], [0, 0.303]], 20, [0, AXIS42, -1.02]).rod('pipe', [-0.05, AXIS42 + 0.306, -1.02], [0.05, AXIS42 + 0.306, -1.02], 0.0055, 6);
  const ring = (r: number, deg: number, z: number): V3 => { const a = (deg * Math.PI) / 180; return [Math.sin(a) * r, AXIS42 + Math.cos(a) * r, z]; }, F0 = -1.06, B0 = -1.49, arc = Array.from({ length: 11 }, (_, i) => i * 9.6);
  const fall: [y: number, x: number, fore: number, aft: number][] = [[1.826, 0.2585, -1.064, -1.49], [1.756, 0.285, -1.075, -1.488], [1.63, 0.333, -1.185, -1.479], [1.506, 0.382, -1.293, -1.468]], tongue: typeof fall = [[1.512, 0.379, -1.35, -1.464], [1.3, 0.382, -1.4, -1.48], [1.1, 0.383, -1.45, -1.5], [0.955, 0.382, -1.485, -1.515]];
  s.both(() => {
    smooth(s, arc.map((d) => [F0, -1.2, -1.32, B0].map((z) => ring(R + 0.009, d, z))));
    for (const list of [fall, tongue]) smooth(s, list.map(([y, x, f, b]) => [f, (f + b) / 2, b].map((z): V3 => [x, y, z])), 0.004);
    const band = (z: number): void => { smooth(s, arc.map((d) => [z + 0.014, z - 0.014].map((q) => ring(R + 0.0145, d, q)))); s.add('hull', 'dark', sheet(arc.map((d) => [z + 0.0175, z - 0.0175].map((q) => ring(R + 0.0105, d, q))))); };
    band(F0 - 0.016); band(-1.255); band(B0 + 0.016);
    for (const [mat, grow, x] of [['dark', 0.004, 0.2635], ['tin', 0, 0.268]] as const) s.add('hull', mat, sheet([1.838 + grow, 1.812 - grow].map((y) => [F0, -1.255, B0].map((z): V3 => [x, y, z]))));
    for (const side of [0, 1, 2]) for (const [mat, grow, out] of [['dark', 0.0035, 0.002], ['tin', 0, 0.006]] as const) s.add('hull', mat, sheet(fall.map(([y, x, f, b]) => { const z = side === 0 ? f - 0.014 : side === 1 ? (f + b) / 2 : b + 0.014; return [z + 0.013 + grow, z - 0.013 - grow].map((q): V3 => [x + out, y, q]); })));
    smooth(s, [1.52, 1.494].map((y) => [-1.284, -1.466].map((z): V3 => [0.388, y, z])));
    for (const d of [8, 30, 52, 74]) for (const z of [F0 - 0.016, -1.255, B0 + 0.016]) { const p = ring(R + 0.0128, d, z); s.stud(p, [p[0], p[1] - AXIS42, 0], 0.0065, 0.004, 'steel'); }
    const tube = (a: V3, b: V3, r = 0.0125): void => { pipe(s, 'tin', a, b, r, 9); };
    tube([0.312, 1.63, -1.17], [0.395, 1.35, -0.89], 0.014); tube([0.33, 1.5, -1.465], [0.38, 0.97, -1.5], 0.0125); tube([0.3, 1.6, -1.45], [0.14, AXIS42 - 0.17, -1.6]); tube([0.3, 1.78, -1.45], [0.19, AXIS42 - 0.1, -1.615]);
    tube([0.31, 1.56, -1.44], [0.02, 1.42, -1.4], 0.011); s.bolt([0.33, 1.6, -1.17], [1, 0, 0], 0.013, 0.01, 'steel').slab('steel', [0.395, 1.352, -0.892], [0.03, 0.04, 0.03], 0.004);
    const tip: V3 = [1.5, 1.783, -1.863], up: V3 = [0.42, 1.285, -0.95], low: V3 = [0.36, 0.45, -1.775], eng: V3 = [0.275, AXIS42 - 0.01, -1.62];
    for (const p of [up, low, eng]) striped(s, p, tip, 0.0145);
    s.add('hull', 'signal', new THREE.SphereGeometry(0.0195, 9, 7), new THREE.Matrix4().makeTranslation(...tip));
    s.slab('steel', up, [0.05, 0.026, 0.026], [0, 0.5, 0.3], 0.004).slab('steel', low, [0.05, 0.05, 0.026], 0.004).slab('steel', eng, [0.036, 0.026, 0.026], 0.004);
  });
  pipe(s, 'tin', [-0.33, 1.42, -1.4], [0.33, 1.42, -1.4], 0.014, 9);
  s.path('dark', [[-0.1, AXIS42 - 0.23, -1.2], [-0.17, 1.55, -1.22], [-0.17, 1.38, -1.0], [-0.17, 1.24, -0.98]], 0.008, 6, 0.4);
  s.slab('steel', [-0.31, ROOF + 0.004, -0.1], [0.05, 0.02, 0.09], [0, 0.2, 0], 0.004).path('black', [[-0.31, ROOF + 0.012, -0.12], [-0.29, ROOF + 0.012, -0.2], [-0.22, 1.525, -0.36], [-0.1, 1.67, -0.54], [0, AXIS42, -0.69]], 0.011, 8, 0.5);
}

function hull(s: Shop, whole: boolean) {
  skin(s, body, [...NOSE_T, ...STATIONS.filter((t) => t >= 1)], 1);
  nose(s);
  const hx = halfWidth42(ROOF) - 0.012, zs = [1.12, -0.05], edge = (a: number, r: number | null, y: number): V3 => { const x = Math.sin(a), z = Math.cos(a), k = r ?? Math.min(hx / Math.max(1e-6, Math.abs(x)), Math.abs(zs[z > 0 ? 0 : 1] - RING_Z) / Math.max(1e-6, Math.abs(z))); return [x * k, y, RING_Z + z * k]; };
  const angles = [...Array.from({ length: 49 }, (_, i) => (i / 48) * TAU), Math.atan2(hx, zs[0] - RING_Z), TAU - Math.atan2(hx, zs[0] - RING_Z), Math.atan2(hx, zs[1] - RING_Z), TAU - Math.atan2(hx, zs[1]! - RING_Z)].sort((a, b) => a - b), deck = (r: number | null, y: number): V3[] => angles.map((a) => edge(a, r, y));
  s.add('hull', 'ply', sheet([deck(0.39, ROOF), deck(null, ROOF)])).add('hull', 'wood', sheet([deck(0.39, ROOF - 0.018), deck(null, ROOF - 0.018)], true));
  s.both((side) => {
    rib(s, 1.03, -0.56, 1.405); rib(s, 1.86, -1.83, 0.525, 0.0185);
    if (side > 0) { rib(s, 1.4, 0.474, 0.975); rib(s, -0.06, -1.435, 0.98); } else rib(s, 0.76, -1.42, 0.975);
    if (side > 0) for (const z of [0.68, 0.56]) for (const y of [1.08, 1.0, 0.92, 0.72, 0.62]) s.stud(board(y, z), OUT, 0.0075, 0.0042, 'ply');
    for (const z of side > 0 ? [-0.34] : [0.36, -0.02, -0.46]) for (let i = 0; i < (side > 0 ? 14 : 7); i++) s.stud(board(1.32 - i * (side > 0 ? 0.055 : 0.05), z), OUT, 0.0075, 0.0042, 'ply');
    mount(s, 1.475, 1.06, () => {
      s.add('hull', 'tin', new THREE.ExtrudeGeometry(shape([[0.045, 0.035], [0.0, 0.075], [-0.05, 0.06], [-0.07, -0.02], [-0.05, -0.08], [0.01, -0.085], [0.05, -0.045]]), { depth: 0.006, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 1 }), new THREE.Matrix4().makeRotationY(HALF));
      for (const [y, z] of [[-0.06, -0.035], [-0.06, 0.012], [0.035, -0.045], [0.045, 0.0]] as const) s.bolt([0.007, y, z], [1, 0, 0], 0.0085, 0.007, 'steel');
      for (const z of [0.036, -0.004]) s.slab('tin', [0.022, 0.034, z], [0.046, 0.07, 0.011], 0.003);
      s.rod('steel', [0.03, 0.036, 0.05], [0.03, 0.036, -0.018], 0.0085, 8);
    });
    moved(s, 0, 0, () => { fixings(s); });
    moved(s, 0.077, 0.012, () => { bracket(s); });
    moved(s, 0.17, -0.045, () => { foot(s); });
    mount(s, -1.637, 0.436, () => { s.spin('tin', [[0.062, 0], [0.062, 0.005], [0.057, 0.008], [0, 0.008]], 24); for (const k of [1, -1]) s.bolt([0.007, k * 0.045, k * 0.012], [1, 0, 0], 0.007, 0.006, 'steel'); });
    mount(s, -1.79, 0.45, () => { s.slab('tin', [0.003, 0, 0], [0.007, 0.1, 0.05], [0.12, 0, 0], 0.002).bolt([0.006, -0.03, 0.005], [1, 0, 0], 0.008, 0.006, 'steel'); });
  });
  doors(s);
  mirror(s);
  lamps(s);
  if (whole) { skis(s); tools(s); s.at([0.052, -0.13, -0.3], () => { spare(s); }); hubPlate(s); }
  s.turn('tin', [[0.452, ROOF - 0.02], [0.452, ROOF + 0.045], [0.446, ROOF + 0.052], [0.395, ROOF + 0.052], [0.389, ROOF + 0.045], [0.389, ROOF - 0.03]], 60, [0, 0, RING_Z]);
  for (let i = 0; i < 28; i++) { const a = ((i + 0.5) / 28) * TAU; s.stud([Math.sin(a) * 0.452, ROOF + 0.02, RING_Z + Math.cos(a) * 0.452], [Math.sin(a), 0, Math.cos(a)], 0.0095, 0.006, 'steel'); }
  if (whole) power(s); else wreckage(s, body);
}

const SLITS: [deg: number, half: number, lo: number, hi: number][] = [[-20, 2.9, 0.1, 0.345], [0, 3.8, 0.1, 0.385], [17, 3.4, 0.1, 0.285]], T = 0.005;
const DOME: [number, number][] = [[1, 0], [0.965, 0.075], [0.77, 0.42], [0.56, 0.75], [0.44, 0.88], [0.3, 0.955], [0.15, 0.99], [0, 1]];
function hood(s: Shop) {
  const steps = (a: number, b: number) => { const n = Math.max(1, Math.ceil((b - a) / 4.5)); return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n); };
  const band = (a: number, b: number, lo: (d: number) => number, hi: (d: number) => number) => { leaf(s, 'tin', steps(a, b).map((d) => [0, 0.05, 0.5, 0.95, 1].map((v) => hoodAt(d, lo(d) + (hi(d) - lo(d)) * v, HOOD_R + T / 2))), T); };
  const base = () => 0.055;
  let at = -HOOD_END;
  for (const [c, w, lo, hi] of SLITS) {
    band(at, c - w, base, hoodTop);
    band(c - w, c + w, base, () => lo);
    if (hi < 0.38) band(c - w, c + w, (d) => hi - 0.018 * ((d - c) / w) ** 2, hoodTop);
    at = c + w;
  }
  band(at, HOOD_END, base, hoodTop);

  const w0 = SLITS[1][1], on = (d: number, r: number, f: number): V3 => { const lo = hoodTop(d), p = hoodAt(d, 0, r * HOOD_R); return [p[0], lo + (HOOD_TOP - lo) * f, p[2]]; }, half = Array.from({ length: 20 }, (_, i) => w0 + (i * (90 - w0)) / 19);
  smooth(s, half.map((d) => DOME.map(([r, f]) => on(d, r, f)))); smooth(s, half.map((d) => DOME.map(([r, f]) => on(-d, r, f))).reverse());
  const gap = (f: number): number => w0 * Math.max(0, 1 - f / 0.62);
  for (const k of [1, -1]) leaf(s, 'tin', DOME.map(([r, f]) => [gap(f), (gap(f) + w0) / 2, w0].map((d) => on(k * d, r, f))), T, k > 0);

  for (const d of [-118, -70, 70, 118]) for (const y of [0.1, 0.3]) s.stud(hoodAt(d, y, HOOD_R + 0.003), hoodAt(Math.max(-90, Math.min(90, d)), 0, 1), 0.0085, 0.004, 'tin');
  s.at([0, 0, 0], [0, (36 * Math.PI) / 180, 0], () => {
    s.at([0, 0.262, HOOD_R - 0.016], () => {
      s.slab('tin', [0, -0.004, 0.012], [0.2, 0.112, 0.008], 0.002).slab('black', [0, 0.058, 0.012], [0.19, 0.012, 0.006]);
      for (const k of [1, -1]) s.slab('tin', [0, k * 0.074, 0.017], [0.238, 0.017, 0.02], 0.004).slab('tin', [k * 0.111, 0, 0.017], [0.017, 0.15, 0.02], 0.004).slab('tin', [k * 0.111, 0, -0.008], [0.01, 0.14, 0.05], 0.002);
    });
  });
  const inner = (d: number, y: number) => hoodAt(d, y, HOOD_R - 0.018);
  s.path('tin', [inner(HOOD_END - 2, 0.215), inner(128, 0.225), inner(118, 0.25), inner(104, 0.29), inner(90, 0.31), inner(60, 0.32)], 0.0095, 8, 0.4).rod('tin', inner(112, 0.055), inner(112, 0.262), 0.014, 9);
  for (const d of [62, 78, 96, 108, 122, 136, -62, -78, -96, -122]) s.slab('tin', inner(d, 0.064), [0.03, 0.03, 0.01], [0, (Math.min(90, Math.max(-90, d)) * Math.PI) / 180, 0], 0.003);
  s.both(() => { s.slab('tin', [0.418, 0.06, -0.06], [0.05, 0.01, 0.55], 0.003); });

  const [, gy, gz] = GUN42;
  s.slab('steel', [0, 0.062, gz], [0.15, 0.016, 0.07], 0.004).lathe('turret', 'steel', [[0.026, 0], [0.022, 0.03], [0.017, 0.045], [0.022, 0.05], [0.022, 0.062], [0, 0.064]], [0, 0.068, gz], [-HALF, 0, 0], 12);
  s.both(() => { s.slab('steel', [0.041, gy - 0.03, gz], [0.009, 0.09, 0.045], 0.003).slab('steel', [0.022, gy - 0.07, gz], [0.045, 0.012, 0.045], 0.003).slab('dark', [0.04, gy - 0.01, HOOD_R - 0.02], [0.012, 0.13, 0.05], 0.004); });
  s.rod('steel', [-0.05, gy, gz], [0.05, gy, gz], 0.009, 9).slab('dark', [0, 0.075, HOOD_R - 0.01], [0.092, 0.012, 0.06], 0.003);
}

function rails(s: Shop) {
  const [z0, z1] = RAIL_Z, mid = (z0 + z1) / 2, len = z1 - z0, core = (RAIL_Y[0] + RAIL_Y[1]) / 2;
  s.spin('steel', [[0.03, -0.034], [0.05, -0.032], [0.053, -0.026], [0.053, 0.026], [0.05, 0.032], [0.03, 0.034]], 26, [0, 0, 0.112]);
  s.both(() => {
    for (const [y, k] of [[RAIL_Y[0], 1], [RAIL_Y[1], -1]] as const) {
      s.slab('tin', [RAIL_X, y + k * 0.017, mid], [0.044, 0.006, len], 0.0015).slab('tin', [RAIL_X, y - k * 0.017, mid], [0.036, 0.006, len], 0.0015).slab('tin', [RAIL_X, y, mid], [0.008, 0.032, len], 0.001);
      for (const e of [1, -1]) s.slab('tin', [RAIL_X + e * 0.0145, y + k * 0.0225, mid], [0.009, 0.007, len], 0.001);
      for (let i = 0; i < 7; i++) s.slab('black', [RAIL_X, y + k * 0.0202, z0 + 0.09 + i * 0.135], [0.013, 0.001, 0.09]);
      s.slab('steel', [RAIL_X, y + k * 0.027, z0 + 0.012], [0.03, 0.014, 0.02], 0.003);
    }
    s.rod('tin', [RAIL_X, core, z0 + 0.16], [RAIL_X, core, z1 + 0.012], 0.0165, 14).lathe('gun', 'dark', [[0.012, 0], [0.011, -0.004], [0, -0.004]], [RAIL_X, core, z1 + 0.0135], 14).lathe('gun', 'steel', [[0.0165, -0.002], [0.019, 0], [0.019, 0.026], [0.0165, 0.028]], [RAIL_X, core, z1 - 0.13], 14);
    for (const [z, tall] of [[z1 - 0.075, 0.075], [z0 + 0.24, 0.1]] as const) {
      for (const e of [1, -1]) s.slab('steel', [RAIL_X + e * 0.024, core, z], [0.006, 0.12, 0.022], 0.002).bolt([RAIL_X + e * 0.026, core, z], [e, 0, 0], 0.01, 0.008, 'steel');
      s.slab('steel', [RAIL_X, core, z], [0.05, 0.03, 0.03], 0.005).rod(z > 0 ? 'tin' : 'dark', [RAIL_X + 0.032, core - 0.02, z], [RAIL_X + 0.032, core + tall, z], 0.0068, 8);
    }
    s.path('tin', [[0.27, -0.145, 0.02], [0.33, -0.147, 0.09], [0.41, -0.147, 0.16], [0.455, -0.13, 0.205], [0.468, -0.07, 0.235], [0.478, 0.0, 0.25], [0.5, 0.048, 0.235], [RAIL_X, core, 0.19]], 0.0155, 10, 0.5, 5);
    s.path('black', [[RAIL_X, RAIL_Y[0] + 0.02, z0 + 0.04], [RAIL_X - 0.03, 0.05, z0 - 0.012], [RAIL_X - 0.034, -0.01, z0 + 0.03], [RAIL_X - 0.012, core, z0 + 0.17]], 0.0032, 5, 0.5);
  });
}
function rocket(s: Shop) {
  const R = 0.041, L = ROCKET_LONG, tail = -L;
  const ogive: [number, number][] = Array.from({ length: 6 }, (_, i) => { const t = i / 5; return [R * Math.sqrt(1 - (1 - t) ** 1.9) * 0.985 + 0.0006, -0.028 - 0.148 * t]; });
  s.lathe('hull', 'steel', [[0.0128, -0.04], [0.0125, -0.036], [0.0085, -0.022], [0.004, -0.003], [0, 0]], 16);
  s.lathe('hull', 'drab', [[0.0126, -0.038], ...ogive.slice(1), [R + 0.0012, -0.177], [R + 0.0012, -0.19], [R, -0.192], [R, tail + 0.17], [R * 0.93, tail + 0.155], [R * 0.66, tail + 0.1], [R * 0.62, tail + 0.05], [R * 0.74, tail + 0.004], [R * 0.66, tail]].map(([r, z]) => [r, z] as [number, number]).reverse(), 22);
  s.lathe('hull', 'black', [[0, tail + 0.03], [R * 0.4, tail + 0.03], [R * 0.66, tail]], 16);
  for (let i = 0; i < 4; i++) s.at([0, 0, 0], [0, 0, (i + 0.5) * HALF], () => {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape([[0.02, tail + 0.165], [0.05, tail + 0.135], [0.093, tail + 0.108], [0.1, tail + 0.095], [0.1, tail + 0.03], [0.086, tail + 0.004], [0.05, tail - 0.004], [0.02, tail + 0.03]].map(([r, z]) => new THREE.Vector2(r, z))), { depth: 0.0036, bevelEnabled: false });
    s.add('hull', 'drab', g, new THREE.Matrix4().makeRotationX(HALF).setPosition(0, 0.0018, 0));
  });
  for (const a of [0.6, -0.7]) for (let i = 0; i < 4; i++) s.at([0, 0, 0], [0, 0, a], () => { s.slab('white', [0, R + 0.0002, -0.215 - i * 0.021], [i % 2 ? 0.013 : 0.019, 0.0006, 0.0045]); });
}

const GUNNER: V3 = [0, -0.44, -0.17];
const gunner = (snow: boolean): Seat => ({
  group: 'turret', tag: 'gunner', at: GUNNER, face: 'veit', outfit: snow ? 'sledgeWhite' : 'sledge',
  pose: { nod: 0.06, left: { at: [0.075, 0.59, 0.32], along: [-0.35, 0.1, 1], palm: [-1, -0.2, 0], around: 0.02 }, right: { at: [-0.035, 0.555, 0.25], along: [0.3, 0.1, 1], palm: [1, -0.2, 0], around: 0.018 }, feet: [[0.1, -0.76, 0.02], [-0.1, -0.76, 0]] },
  follow: onGun(GUNNER, [0, 0.19, 0.34]),
});
function remains(): VehicleModel {
  const s = new Lean();
  hull(s, false);
  return { groups: s.build() };
}
export function buildNKL42(def: GroundDef): VehicleModel {
  const s = new Lean(), snow = !!def.skis, left: { model?: VehicleModel } = {}, list = corners(def, { front: [0.408, 1.1, -0.008], rear: [0.352, 1.56, -0.02] }, Lean), screw = new Lean(), one = new Lean(), weapon = def.weapons.findIndex((w) => w.kind === 'rockets');
  hull(s, true);
  s.into('turret', () => { hood(s); });
  s.into('gun', () => { rails(s); });
  machineGun(s, def.gun.barrelLength);
  propeller(screw);
  rocket(one);
  const hub = { name: 'own', group: 'hull', pivot: [0, AXIS42, -2.08], gain: 0 } as const, prop: AnimatedNode = { ...hub, axis: [0, 0, 1], parts: screw.part() }, disc: AnimatedNode = { ...hub, axis: [0, 0, 1], parts: veil() }, shape = one.part();
  const rockets = [ROCKET_Y[0], ROCKET_Y[1]].flatMap((y) => [1, -1].map((k): AnimatedNode => ({ name: 'own', group: 'gun', pivot: [k * RAIL_X, y, ROCKET_NOSE], axis: [0, 0, 1], gain: 0, parts: shape })));
  const drive = moving(def, list, prop, disc);
  return {
    groups: s.build(),
    men: [gunner(snow)],
    nodes: [...list.flatMap((c) => [c.foot, c.arm, c.strut]), prop, disc, ...rockets],
    animate: (parts) => {
      const go = drive(parts), hanging = rockets.map((r) => parts.nodes.find((n) => n.def === r)!.obj);
      return (v, dt, first, height) => { go(v, dt, first, height); const st = v.weapons[weapon], there = st && hung(def.weapons[weapon]!, st); hanging.forEach((o, i) => { o.visible = v.alive && there?.[i] !== false; }); };
    },
    materials: (_, wreck) => ({ blur: wreck ? new THREE.MeshBasicMaterial({ visible: false }) : film() }),
    charred: () => (left.model ??= remains()),
    stains: [[0, 2.14, -1.02, -0.13], [0, 0.62, -1.79, -0.3]],
  };
}
