import * as THREE from 'three';
import type { V3 } from '../../../../core/types/ids.ts';
import { plate } from '../../../../content/blueprint.ts';
import { ringOf } from '../../../../content/ww2/shape.ts';
import { BOFORS_BARRELS, M19_BOXES, M19_SILL, M19_WALL } from '../../../../content/ww2/usa/m19.ts';
import { nods } from '../../../men/seats.ts';
import type { Seat } from '../../../men/man.ts';
import { plateGeometry } from '../../kit.ts';
import { digits, stamp, star } from '../marks.ts';
import type { Shop } from '../shop.ts';

const HALF = Math.PI / 2, W = M19_WALL, FLOOR = -0.93, SHEET = 0.034;
const mix = (p: V3, q: V3, t: number): V3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
const round = (a: number, y: number, r = W.r): V3 => [Math.sin(a) * r, y, W.z + Math.cos(a) * r];
const rim = (a: number): number => { const z = W.z + Math.cos(a) * W.r, t = Math.max(0, (z - W.from) / (W.z + W.r * 0.962 - W.from)); return W.high - (W.high - W.low) * Math.min(1, t) ** 1.15; };

function grid(rows: V3[][], flip = false): THREE.BufferGeometry {
  const pos = rows.flat(2), idx: number[] = [], n = rows[0]!.length;
  for (let r = 0; r + 1 < rows.length; r++) for (let c = 0; c + 1 < n; c++) { const p = r * n + c, q = p + n; idx.push(...(flip ? [p, q + 1, p + 1, p, q, q + 1] : [p, p + 1, q + 1, p, q + 1, q])); }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const curve = (pts: V3[], t: number): V3 => new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))).getPoint(t).toArray() as V3;
const INNER: V3[] = [[0.265, 0.49, 1.168], [0.25, 0.67, 1.1], [0.25, 0.93, 0.93], [0.25, 1.22, 0.67], [0.29, 1.52, 0.34]];
const OUTER: V3[] = [[0.94, 0.79, 0.68], [0.76, 0.87, 0.67], [0.68, 1.02, 0.56], [0.65, 1.26, 0.42], [0.63, 1.485, 0.29]];

/** The tall shield beside the guns: it grows out of the round wall and leans back to a rounded top. */
function shield(back = 0): V3[][] {
  const nu = 9, nv = 12;
  return Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i): V3 => {
    const u = i / nu, v = j / nv, p = mix(curve(INNER, v), curve(OUTER, v), u), arch = 4 * u * (1 - u), out = arch * (0.065 - 0.05 * v) - back;
    const free: V3 = [p[0] + out * 0.62, p[1] + arch * 0.03 * v ** 6 + out * 0.3, p[2] + out * 0.72], a = 0.243 + (1.02 - 0.243) * u, t = Math.min(1, v / 0.3);
    return mix(round(a, rim(a) - 0.05, W.r + 0.012 - back), free, t * t * (3 - 2 * t));
  }));
}

function wall(s: Shop): THREE.BufferGeometry {
  const a0 = Math.asin(W.x / W.r), n = 46, at = (i: number) => a0 + ((Math.PI * 2 - a0 * 2) * i) / n, list = Array.from({ length: n + 1 }, (_, i) => at(i)), r1 = W.r - SHEET;
  const outer = grid([list.map((a) => round(a, 0.02)), list.map((a) => round(a, rim(a)))]);
  s.add('turret', 'paint', outer).add('turret', 'base', grid([list.map((a) => round(a, 0.02, r1)), list.map((a) => round(a, rim(a), r1))], true));
  s.add('turret', 'paint', grid([list.map((a) => round(a, rim(a))), list.map((a) => round(a, rim(a), r1))]));
  const sill = Array.from({ length: 9 }, (_, i) => -a0 + (a0 * i) / 4), top = (a: number) => M19_SILL + 0.09 * Math.max(0, (Math.abs(a) / a0 - 0.72) / 0.28) ** 2;
  s.add('turret', 'paint', grid([sill.map((a) => round(a, 0.02)), sill.map((a) => round(a, top(a)))])).add('turret', 'base', grid([sill.map((a) => round(a, 0.02, r1)), sill.map((a) => round(a, top(a), r1))], true)).add('turret', 'paint', grid([sill.map((a) => round(a, top(a))), sill.map((a) => round(a, top(a), r1))]));
  for (const a of [0.82, 1.75, 2.62]) for (const k of [1, -1]) {
    const y = rim(a), [x, , z] = round(a, 0, W.r + 0.003);
    s.at([k * x, 0, z], [0, k * a, 0], () => { s.slab('paint', [0, (y + 0.36) / 2, 0], [0.05, y - 0.36, 0.008], 0.002); for (const q of [-0.016, 0.016]) s.bolts([q, 0.42, 0.004], [q, y - 0.05, 0.004], 3, [0, 0, 1], 0.008, 0.007); });
  }
  const turn = Array.from({ length: 41 }, (_, i) => (i / 40) * Math.PI * 2);
  s.add('turret', 'base', grid([turn.map((a) => round(a, 0.024, r1)), turn.map((a): V3 => [Math.sin(a) * 0.95, 0.024, Math.cos(a) * 0.95])]));
  s.turn('dark', [[0.95, 0.024], [0.95, FLOOR], [0, FLOOR]], 28);
  return outer;
}

function boxes(s: Shop): void {
  const ring = ringOf(M19_BOXES[0]!), n = ring.length;
  const pull = (p: V3): V3 => { const x = p[0], z = p[2] - W.z, l = Math.hypot(x, z), r = W.r + 0.012; return [(x / l) * r, p[1], W.z + (z / l) * r]; };
  for (let i = 0; i < n - 1; i++) {
    const g = 0.035, P = mix(ring[i]!, ring[i + 1]!, g), Q = mix(ring[i]!, ring[i + 1]!, 1 - g), base = [P, Q, pull(Q), pull(P)], lift = (y: number, k = 0) => base.map((p, j): V3 => (j < 2 ? [p[0] * (1 + k), y, p[2] * (1 + k)] : [p[0], y, p[2]]));
    const inside: V3 = [(P[0] + Q[0]) * 0.45, 0.18, (P[2] + Q[2]) * 0.45], lo = lift(0.02), hi = lift(0.335), l0 = lift(0.335, 0.012), l1 = lift(0.36, 0.012);
    const solid = (a: V3[], b: V3[]) => [a, b, ...a.map((p, j) => [p, a[(j + 1) % 4]!, b[(j + 1) % 4]!, b[j]!])].map((vs) => plate('', 'turret', vs, { mm: 0 }, inside));
    s.add('turret', 'paint', plateGeometry(solid(lo, hi).slice(1), 0)).add('turret', 'paint', plateGeometry(solid(l0, l1), 0));
    const c = mix(P, Q, 0.5), out = Math.atan2(P[2] - Q[2], Q[0] - P[0]), l = Math.hypot(P[0] - Q[0], P[2] - Q[2]);
    s.at([c[0], 0, c[2]], [0, out, 0], () => {
      s.block('paint', [0, 0.39, -0.07], [0.13, 0.016, 0.016], 'XxYyZz', { Y: 0.5 }).block('paint', [-0.057, 0.37, -0.07], [0.016, 0.03, 0.016], 'XxZz').block('paint', [0.057, 0.37, -0.07], [0.016, 0.03, 0.016], 'XxZz');
      for (const x of [-0.3, 0.3]) s.block('paint', [x * l, 0.3, 0.018], [0.04, 0.1, 0.03], 'XxYyZ', { Z: 0.4 }).block('steel', [x * l, 0.26, 0.036], [0.055, 0.016, 0.016], 'XxYyZ');
      for (const y of [0.09, 0.21]) for (const x of [-0.24, 0.24]) s.block('paint', [x * l, y, 0.008], [0.09, 0.012, 0.016], 'YyZ', { Y: 0.6 });
    });
  }
}

function clip(s: Shop, c: V3) {
  s.at(c, [0, HALF, 0], () => {
    for (let i = 0; i < 4; i++) s.lathe('turret', i % 2 ? 'steel' : 'dark', [[0, 0], [0.029, 0], [0.029, 0.24], [0.02, 0.28], [0.02, 0.34], [0.006, 0.41]], [(i - 1.5) * 0.062, 0, 0], [-HALF, 0, 0], 6);
    s.block('dark', [0, 0.03, 0], [0.26, 0.035, 0.066], 'XxYyZz');
  });
}

const SEATED: Seat['pose']['feet'] = [[0.15, -0.4, 0.4], [-0.15, -0.4, 0.4]], STANDING: Seat['pose']['feet'] = [[0.12, -0.78, 0.0], [-0.13, -0.78, -0.04]];
const laying = (k: number): Seat['pose'] => ({ lean: 0.04, left: { at: [k * 0.02 + 0.11, 0.42, 0.4], along: [-0.3, 0.3, 1], palm: [-0.5, -1, 0.2], around: 0.016 }, right: { at: [k * 0.02 - 0.11, 0.42, 0.4], along: [0.3, 0.3, 1], palm: [0.5, -1, 0.2], around: 0.016 }, feet: SEATED });
export const M19_MEN: readonly Seat[] = [
  { group: 'turret', tag: 'gunner', at: [0.6, -0.06, 0.16], face: 'hale', outfit: 'american', pose: laying(1), follow: nods(0.55) },
  { group: 'turret', tag: 'commander', at: [-0.6, -0.06, 0.16], face: 'brandt', outfit: 'american', pose: { ...laying(-1), look: -0.3 }, follow: nods(0.55) },
  { group: 'turret', tag: 'loader', at: [0.54, -0.08, -0.45], yaw: -0.75, face: 'veit', outfit: 'american', pose: { nod: 0.2, left: { at: [0.13, 0.42, 0.34], along: [-0.4, 0.2, 1], palm: [-1, 0.2, 0], around: 0.03 }, right: { at: [-0.13, 0.36, 0.36], along: [0.4, 0.2, 1], palm: [1, 0.2, 0], around: 0.03 }, feet: STANDING } },
  { group: 'turret', tag: 'loader2', at: [-0.54, -0.08, -0.45], yaw: 0.75, face: 'hale', outfit: 'americanGoggles', pose: { nod: 0.1, look: 0.3, left: { at: [0.13, 0.36, 0.36], along: [-0.4, 0.2, 1], palm: [-1, 0.2, 0], around: 0.03 }, right: { at: [-0.13, 0.42, 0.34], along: [0.4, 0.2, 1], palm: [1, 0.2, 0], around: 0.03 }, feet: STANDING } },
];


export function m19Turret(s: Shop): void {
  const skin = wall(s), front = shield(), behind = shield(SHEET);
  boxes(s);
  s.both(() => {
    s.add('turret', 'paint', grid(front, true)).add('turret', 'base', grid(behind));
    const loop = (g: V3[][]) => [...g.map((r) => r[0]!), ...g.at(-1)!.slice(1), ...g.slice(0, -1).reverse().map((r) => r.at(-1)!)];
    s.add('turret', 'paint', grid([loop(front), loop(behind)], true));
    s.eye([0.46, 1.19, 0.625], [-0.75, 0.3, 0], 0.045, 0.012);
    s.rod('paint', [0.5, 1.2, 0.5], [0.82, 0.8, 0.1], 0.016, 6).eye([0.72, 0.85, -0.68], [0, 0.8, 0], 0.045, 0.014);
    s.slab('base', [0.33, 0.25, 0.32], [0.07, 0.72, 0.42], 0.02).spin('steel', [[0.1, 0], [0.1, 0.03], [0.05, 0.05], [0, 0.05]], 16, [0.365, 0.55, 0.35]);
    s.turn('canvas', [[0, -0.16], [0.17, -0.16], [0.18, -0.12], [0.16, -0.09], [0, -0.08]], 16, [0.6, 0, 0.18]).rod('dark', [0.6, FLOOR, 0.18], [0.6, -0.16, 0.18], 0.03, 7).slab('canvas', [0.6, 0.1, -0.06], [0.36, 0.26, 0.05], [-0.15, 0, 0], 0.02);
    s.slab('base', [0.66, 0.34, 0.66], [0.24, 0.22, 0.16], [0, 0.4, 0], 0.03).at([0.6, 0.38, 0.55], [0.3, 0, 0], () => { s.spin('dark', [[0.09, 0], [0.1, -0.01], [0.112, 0], [0.1, 0.01], [0.09, 0]], 18, [0.12, 0, 0]).rod('steel', [0, 0, 0], [0.13, 0, 0], 0.014, 6).rod('steel', [0.12, -0.1, 0], [0.12, 0.1, 0], 0.009, 5); });
    for (let i = 0; i < 2; i++) clip(s, [0.92, 0.15, -0.04 - i * 0.15]);
  });
  for (const k of [1, -1]) {
    stamp(s, 'white', star(0.19), [k * 1.08, 0.6, k > 0 ? 0.1 : -0.3], [k, 0, k > 0 ? 0 : -0.35], [k > 0 ? 0 : 0.35, 0, -k], skin, 0.006);
    stamp(s, 'white', digits('42', 0.2), [k * 1.02, 0.6, k > 0 ? -0.36 : 0.18], [k, 0, k > 0 ? -0.45 : 0.08], [k > 0 ? -0.45 : 0, 0, -k], skin, 0.006);
  }
}

export function bofors(s: Shop, group: 'hull' | 'barrel', z0: number, z1: number, c: V3 = [0, 0, 0], seg = 15) {
  s.lathe(group, 'paint', [[0, z0], [0.078, z0], [0.08, z0 + 0.12], [0.074, z0 + 0.14], [0.072, z0 + 0.34], [0.058, z0 + 0.36], [0.05, z0 + 0.38]], c, seg);
  s.lathe(group, 'paint', [[0.047, z0 + 0.36], [0.044, z0 + 0.8], [0.033, z1 - 0.36], [0.031, z1 - 0.27], [0.037, z1 - 0.265], [0.037, z1 - 0.24], [0.032, z1 - 0.23], [0.062, z1 - 0.01], [0.062, z1], [0.055, z1], [0.021, z1 - 0.2], [0, z1 - 0.2]], c, seg);
}

export function m19Gun(s: Shop, muzzle: number): void {
  s.into('gun', () => {
    const arc = Array.from({ length: 9 }, (_, i) => 0.17 + i * 0.142), row = (r: number) => arc.map((a) => [-0.235, 0.235].map((x): V3 => [x, Math.sin(a) * r, Math.cos(a) * r]));
    s.add('gun', 'paint', grid(row(0.66))).add('gun', 'base', grid(row(0.626), true));
    for (const x of [-0.235, 0.235]) s.add('gun', 'paint', grid([0.66, 0.626].map((r) => row(r).map((p): V3 => [x, p[0]![1], p[0]![2]])), x < 0));
    for (const a of [arc[0]!, arc.at(-1)!]) s.slab('paint', [0, Math.sin(a) * 0.643, Math.cos(a) * 0.643], [0.47, 0.012, 0.036], [-a, 0, 0], 0.003);
    s.both(() => { s.slab('base', [0.235, 0.0, -0.05], [0.03, 0.34, 0.86], 0.02).rod('steel', [0.235, 0, 0], [0.33, 0, 0], 0.05, 12).slab('base', [0.215, 0.12, 0.25], [0.03, 0.5, 0.2], [0.5, 0, 0], 0.01); });
    s.slab('base', [0, -0.16, 0.02], [0.47, 0.05, 0.7], 0.015).slab('base', [0, -0.02, 0.4], [0.47, 0.28, 0.05], 0.015);
    for (const [x] of BOFORS_BARRELS) {
      s.slab('dark', [x, 0, -0.24], [0.17, 0.24, 0.92], 0.02).slab('base', [x, -0.02, -0.72], [0.12, 0.16, 0.08], 0.02);
      const hopper: [number, number][] = [[0.08, 0.1], [0.08, 0.32], [-0.02, 0.45], [-0.2, 0.55], [-0.46, 0.6], [-0.5, 0.48], [-0.34, 0.42], [-0.3, 0.1]];
      s.extrude('gun', 'base', hopper.map(([z, y]) => [-z, y]), 0.19, [x - 0.095, 0, 0], [0, HALF, 0], 0.008);
      for (let i = 0; i < 3; i++) s.lathe('gun', i % 2 ? 'steel' : 'dark', [[0, -0.32], [0.028, -0.32], [0.028, -0.08], [0.02, -0.04], [0.02, 0.02], [0.006, 0.09]], [x, 0.5 + i * 0.05, -0.36], 8);
      s.lathe('gun', 'paint', [[0.05, 0.42], [0.05, 0.56], [0.036, 0.572], [0, 0.572]], [x * 0.95, -0.15, 0], 14);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; s.bolt([x * 0.95 + Math.cos(a) * 0.034, -0.15 + Math.sin(a) * 0.034, 0.57], [0, 0, 1], 0.008, 0.008); }
    }
    s.rod('paint', [-0.72, 0.38, 0.12], [0.72, 0.38, 0.12], 0.026, 9);
    s.both(() => {
      s.rod('paint', [0.25, 0.12, 0.12], [0.25, 0.38, 0.12], 0.022, 7);
      s.slab('dark', [0.66, 0.44, 0.1], [0.12, 0.13, 0.15], 0.02).slab('lens', [0.66, 0.53, 0.14], [0.09, 0.09, 0.006], [-0.5, 0, 0]);
    });
  });
  for (const c of BOFORS_BARRELS) {
    bofors(s, 'barrel', 0.44, muzzle, [c[0], c[1], 0]);
    s.lathe('barrel', 'paint', [[0.078, 0.6], [0.094, 0.605], [0.094, 0.64], [0.084, 0.645], [0.084, 0.68], [0.092, 0.685], [0.092, 0.71], [0.074, 0.715]], [c[0], c[1], 0], 14);
  }
}
