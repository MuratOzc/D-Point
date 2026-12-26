import * as THREE from 'three';
import type { V3 } from '../../../core/types/ids.ts';
import { RIM, rimOf, type MatKey } from '../kit.ts';
import type { Shop } from './shop.ts';

type P = [x: number, y: number];
type Quad = [P, P, P, P];
const box = (x: number, y: number, w: number, h: number): Quad => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const round = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n: number): P[] => Array.from({ length: n + 1 }, (_, i): P => { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
const GLYPH: P[][][] = [
  [round(0.3, 0.5, 0.21, 0.42, 90, 450, 14)],
  [[[0.12, 0.74], [0.32, 0.93], [0.32, 0.0]]],
  [[...round(0.3, 0.7, 0.21, 0.22, 170, -25, 7), [0.36, 0.34], [0.09, 0.08], [0.56, 0.08]]],
  [[...round(0.28, 0.71, 0.2, 0.21, 150, -80, 6)], [...round(0.28, 0.29, 0.22, 0.21, 85, -150, 7)]],
  [[[0.42, 0.0], [0.42, 0.95], [0.08, 0.3], [0.58, 0.3]]],
  [[[0.52, 0.92], [0.16, 0.92], [0.12, 0.54], ...round(0.29, 0.31, 0.22, 0.23, 100, -150, 8)]],
  [[[0.46, 0.92], [0.24, 0.74], [0.1, 0.46], ...round(0.3, 0.29, 0.2, 0.21, 170, 530, 11)]],
  [[[0.07, 0.92], [0.53, 0.92], [0.24, 0.0]]],
  [round(0.3, 0.71, 0.17, 0.2, 90, 450, 10), round(0.3, 0.29, 0.21, 0.21, 90, 450, 10)],
  [[[0.14, 0.08], [0.36, 0.26], [0.5, 0.54], ...round(0.3, 0.71, 0.2, 0.21, -10, 350, 11)]],
];
function stroke(path: P[], w: number, more = 0): Quad[] {
  const closed = Math.hypot(path[0][0] - path.at(-1)![0], path[0][1] - path.at(-1)![1]) < 0.01, n = path.length;
  const beyond = ([ax, ay]: P, [bx, by]: P): P => { const k = more / Math.hypot(ax - bx, ay - by); return [ax + (ax - bx) * k, ay + (ay - by) * k]; };
  const line = closed || !more ? path : [beyond(path[0], path[1]), ...path.slice(1, -1), beyond(path[n - 1], path[n - 2])];
  const dir = (i: number): P => { const a = line[i], b = line[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const side = line.map((p, i): [P, P] => {
    const a = i > 0 ? dir(i - 1) : closed ? dir(n - 2) : dir(0), b = i < n - 1 ? dir(i) : closed ? dir(0) : dir(n - 2), m: P = [-(a[1] + b[1]), a[0] + b[0]], l = Math.hypot(...m), k = Math.min(1.6, 1 / Math.max(0.3, (m[0] * -a[1] + m[1] * a[0]) / l)) * (w / 2);
    return [[p[0] + (m[0] / l) * k, p[1] + (m[1] / l) * k], [p[0] - (m[0] / l) * k, p[1] - (m[1] / l) * k]];
  });
  return side.slice(1).map((q, i): Quad => [side[i][1], q[1], q[0], side[i][0]]);
}
const rims = new WeakMap<Quad[], Quad[]>();
const rimmed = (draw: (more: number) => Quad[], big: boolean): Quad[] => { const quads = draw(0); if (big) rims.set(quads, draw(RIM)); return quads; };
export const digits = (text: string, h: number): Quad[] => {
  const step = 0.74 * h, x0 = -(text.length * step - 0.14 * h) / 2;
  return rimmed((more) => [...text].flatMap((ch, i) => GLYPH[Number(ch)]!.flatMap((l) => stroke(l, 0.145 + (2 * more) / h, more / h)).map((q) => q.map(([x, y]): P => [x0 + i * step + x * h, (y - 0.5) * h]) as Quad)), h > 0.1);
};
export const crossBars = (size: number): { black: Quad[]; white: Quad[] } => {
  const a = size / 2, b = size * 0.13, t = size * 0.055;
  return {
    black: [box(-b, -a, 2 * b, 2 * a), box(-a, -b, a - b, 2 * b), box(b, -b, a - b, 2 * b)],
    white: [1, -1].flatMap((p) => [1, -1].flatMap((q) => [box(p > 0 ? b : -b - t, q > 0 ? b : -a, t, a - b), box(p > 0 ? b + t : -a, q > 0 ? b : -b - t, a - b - t, t)])),
  };
};
export const star = (size: number): Quad[] => rimmed((more) => Array.from({ length: 5 }, (_, i): Quad => {
  const r = size + more / 0.309, at = (k: number, q: number): P => { const a = Math.PI / 2 + (k * Math.PI) / 5; return [Math.cos(a) * q, Math.sin(a) * q]; };
  return [[0, 0], at(i * 2 - 1, r * 0.382), at(i * 2, r), at(i * 2 + 1, r * 0.382)];
}), size > 0.1);
const ray = new THREE.Raycaster();
export function stamp(s: Shop, mat: MatKey, quads: Quad[], c: V3, n: V3, u: V3, on?: THREE.BufferGeometry, lift = 0.005): void {
  const flat = laid(quads, c, n, u, on, lift, 0.08), rim = rims.get(quads), under = rim && laid(rim, c, n, u, on, lift - 0.002, 0.12);
  if (flat) s.add(s.g, mat, flat);
  if (under) s.add(s.g, 'rim', rimOf(under, mat));
}
function laid(quads: Quad[], c: V3, n: V3, u: V3, on: THREE.BufferGeometry | undefined, lift: number, cell: number): THREE.BufferGeometry | null {
  const N = new THREE.Vector3(...n).normalize(), U = new THREE.Vector3(...u).normalize(), V = N.clone().cross(U).normalize(), C = new THREE.Vector3(...c);
  const mesh = on && new THREE.Mesh(on, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const pos: number[] = [], nor: number[] = [];
  const hit = (x: number, y: number) => {
    const o = C.clone().addScaledVector(U, x).addScaledVector(V, y);
    if (!mesh) return { p: o.addScaledVector(N, lift), n: N };
    ray.set(o.clone().addScaledVector(N, 0.6), N.clone().negate());
    const h = ray.intersectObject(mesh)[0];
    return h ? { p: h.point.addScaledVector(N, lift), n: h.face!.normal.clone() } : null;
  };
  for (const [a, b, c, d] of quads) {
    const l = (p: P, q: P) => Math.hypot(p[0] - q[0], p[1] - q[1]), nx = Math.ceil(Math.max(l(a, b), l(d, c)) / cell), ny = Math.ceil(Math.max(l(a, d), l(b, c)) / cell);
    const at = (u: number, v: number) => hit((a[0] * (1 - u) + b[0] * u) * (1 - v) + (d[0] * (1 - u) + c[0] * u) * v, (a[1] * (1 - u) + b[1] * u) * (1 - v) + (d[1] * (1 - u) + c[1] * u) * v);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const q = [at(i / nx, j / ny), at((i + 1) / nx, j / ny), at((i + 1) / nx, (j + 1) / ny), at(i / nx, (j + 1) / ny)];
      if (q.some((k) => !k)) continue;
      for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...q[k]!.p.toArray()); nor.push(...q[k]!.n.toArray()); }
    }
  }
  return pos.length ? new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)) : null;
}
