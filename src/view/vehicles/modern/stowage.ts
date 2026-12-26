import type { V3 } from '../../../core/types/ids.ts';
import type { MatKey } from '../kit.ts';
import type { Detailer } from './detail.ts';
import { Soup } from './soup.ts';
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const wave = (x: number, y: number, z: number, s: number) => Math.sin(x * 9.1 + s) * Math.cos(y * 7.3 + s * 1.7) + 0.6 * Math.sin(z * 13.7 + s * 2.3 + x * 5) + 0.45 * Math.cos(x * 21 + y * 17 + s * 0.7);

export interface SoftShape { rot?: V3; lumps?: number; round?: number; n?: number; seed?: number; straps?: number[]; strap?: MatKey; sag?: number; }
export function sack(d: Detailer, mat: MatKey, c: V3, [w, h, l]: V3, o: SoftShape = {}): void {
  const n = o.n ?? 4, p = o.round ?? 3.4, seed = o.seed ?? c[0] * 7 + c[2] * 3 + w * 11, lumps = o.lumps ?? 0.05, straps = o.straps ?? [];
  const at = (x: number, y: number, z: number, lift = 0): V3 => {
    const k = (Math.abs(x) ** p + Math.abs(y) ** p + Math.abs(z) ** p) ** (-1 / p), [a, b, e] = [x * k, y * k, z * k];
    const pinch = straps.reduce((s, t) => s + 0.07 * Math.exp(-(((a / 2 - t) * w) ** 2) / 0.0016), 0), f = 1 + lumps * wave(a * w, b * h, e * l * 1.3, seed) * 0.6 - (lift ? 0.07 : pinch) + lift;
    return [(a * w * (1 + lumps * 0.3 * wave(b, e, a, seed))) / 2, Math.max(0, ((b * f + 1) * h) / 2 - (o.sag ?? 0) * h * Math.sin((a + 1) * 1.57) * (b > 0 ? 1 : 0)), (e * l * f) / 2];
  };
  d.place(c, o.rot ?? [0, 0, 0], () => {
    const pos: number[] = [], face = (f: (u: number, v: number) => V3) => { for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const q = (a: number, b: number) => f((a / n) * 2 - 1, (b / n) * 2 - 1); pos.push(...q(i, j), ...q(i + 1, j), ...q(i + 1, j + 1), ...q(i, j), ...q(i + 1, j + 1), ...q(i, j + 1)); } };
    face((u, v) => at(u, v, 1)); face((u, v) => at(-u, v, -1)); face((u, v) => at(1, v, -u)); face((u, v) => at(-1, v, u)); face((u, v) => at(u, 1, -v)); face((u, v) => at(u, -1, v));
    const g = mergeVertices(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)), 1e-4);
    g.computeVertexNormals();
    d.put(mat, g);
    const s = new Soup();
    for (const t of straps) { const ring = Array.from({ length: 12 }, (_, i): [number, number] => [Math.cos((i / 12) * Math.PI * 2), Math.sin((i / 12) * Math.PI * 2)]), x = t * 2, side = 0.018 / (w / 2); s.grid([x - side, x + side].map((q) => ring.map(([y, z]) => at(q, y, z, 0.045))), [0, 0, 1], true); }
    if (straps.length) d.put(o.strap ?? 'dark', s.geometry());
  });
}
export function bedroll(d: Detailer, mat: MatKey, c: V3, len: number, r: number, o: { rot?: V3; seed?: number; ties?: number[]; lumps?: number; seg?: number } = {}): void {
  const seg = o.seg ?? 12, m = 9, seed = o.seed ?? c[0] * 5 + len, ties = o.ties ?? [-0.3, 0.3], lumps = o.lumps ?? 0.09;
  d.place(c, o.rot ?? [0, 0, 0], () => {
    const rows = Array.from({ length: m + 1 }, (_, i) => { const t = i / m - 0.5, tie = ties.reduce((s, q) => s + 0.13 * Math.exp(-(((t - q) * len) ** 2) / 0.0022), 0), end = Math.abs(t) > 0.49 ? 0.93 : 1; return Array.from({ length: seg }, (_, k): V3 => { const a = (k / seg) * Math.PI * 2, q = r * end * (1 - tie + lumps * wave(t * len, Math.cos(a) * r * 2, Math.sin(a) * r * 2, seed)); return [t * len, r + Math.sin(a) * q * (Math.sin(a) < 0 ? 0.96 : 1), Math.cos(a) * q]; }); });
    d.skin(mat, rows, [0, 0, 1], { closed: true });
    d.soup(mat, (s) => { for (const [row, q] of [[rows[0]!, -1], [rows[m]!, 1]] as const) row.forEach((p, k) => { const n: V3 = [q, 0, 0]; s.tri([p[0] + q * 0.012, r, 0], p, row[(k + 1) % seg]!, n, n, n); }); });
    for (const q of [-1, 1]) for (const k of [0.35, 0.7]) d.place([(q * len) / 2 + q * 0.012 * (1.4 - k), r, 0], [0, q * Math.PI / 2, 0], () => { d.turned('dark', [[r * k + 0.006, 0], [r * k - 0.006, 0]], 10); });
    for (const t of ties) d.turned('dark', [[r * 0.9, -0.016], [r * 0.99, -0.016], [r * 0.99, 0.016], [r * 0.9, 0.016]], [t * len, r, 0], [0, Math.PI / 2, 0], 12).block('steel', [t * len, r * 1.96, 0.02], [0.028, 0.008, 0.034], { ch: 0.002 });
  });
}
export function rucksack(d: Detailer, c: V3, rot: V3 = [0, 0, 0], mat: MatKey = 'canvas', s = 1): void {
  d.place(c, rot, () => {
    sack(d, mat, [0, 0, 0], [0.37 * s, 0.48 * s, 0.22 * s], { lumps: 0.045, seed: c[2] * 9 + c[0], round: 5 });
    sack(d, mat, [0, 0.41 * s, 0.015 * s], [0.38 * s, 0.11 * s, 0.27 * s], { n: 3, lumps: 0.05, round: 5 });
    sack(d, mat, [0, 0.05 * s, 0.115 * s], [0.27 * s, 0.24 * s, 0.11 * s], { n: 3, lumps: 0.03, round: 6 });
    for (const x of [-1, 1]) sack(d, mat, [x * 0.2 * s, 0.05 * s, 0], [0.1 * s, 0.27 * s, 0.16 * s], { n: 3, lumps: 0.03, round: 5 });
    for (const x of [-0.08, 0.08]) d.bar('dark', [x * s, 0.24 * s, 0.176 * s], [x * s, 0.47 * s, 0.152 * s], 0.022, 0.006, [0, 0, 1], false).block('steel', [x * s, 0.3 * s, 0.168 * s], [0.03, 0.012, 0.012], { ch: 0 });
  });
}
export function fuelCan(d: Detailer, c: V3, rot: V3 = [0, 0, 0], mat: MatKey = 'base'): void {
  d.place(c, rot, () => {
    d.bb(mat, [0, 0.215, 0], [0.345, 0.43, 0.165], 0.022);
    for (const z of [-1, 1]) for (const a of [0.86, -0.86]) d.bar(mat, [-0.11, 0.21 - Math.sign(a) * 0.12, z * 0.084], [0.11, 0.21 + Math.sign(a) * 0.12, z * 0.084], 0.028, 0.008, [0, 0, 1], false);
    for (const z of [-0.045, 0, 0.045]) d.wire(mat, [[-0.13, 0.425, z], [-0.1, 0.465, z], [0.03, 0.465, z], [0.05, 0.425, z]], 0.008, 5);
    d.rod('dark', [0.11, 0.42, 0], [0.135, 0.47, 0], 0.03, 9).bx(mat, [0.12, 0.475, 0], [0.09, 0.012, 0.03], [0, 0, -0.5]);
  });
}
export function waterCan(d: Detailer, c: V3, rot: V3 = [0, 0, 0], mat: MatKey = 'canvas'): void {
  d.place(c, rot, () => {
    d.block(mat, [0, 0, 0], [0.33, 0.4, 0.17], { ch: 0.03 });
    for (const z of [-1, 1]) for (let i = 0; i < 3; i++) d.bx(mat, [0, 0.1 + i * 0.09, z * 0.086], [0.25, 0.03, 0.012]);
    d.wire(mat, [[-0.13, 0.39, 0], [-0.11, 0.455, 0], [0.02, 0.455, 0], [0.04, 0.39, 0]], 0.013, 6).post('dark', [0.11, 0.39, 0], 0.036, 0.05, 10, 0.032);
  });
}
export function ammoCan(d: Detailer, c: V3, rot: V3 = [0, 0, 0], s = 1, mat: MatKey = 'base'): void {
  d.place(c, rot, () => {
    d.block(mat, [0, 0, 0], [0.29 * s, 0.17 * s, 0.155 * s], { ch: 0.003 }).block(mat, [0, 0.165 * s, 0], [0.302 * s, 0.025 * s, 0.168 * s], { ch: 0.006 });
    d.wire('dark', [[-0.07 * s, 0.19 * s, 0], [-0.06 * s, 0.215 * s, 0], [0.06 * s, 0.215 * s, 0], [0.07 * s, 0.19 * s, 0]], 0.005, 4).bx('dark', [0.152 * s, 0.13 * s, 0], [0.012, 0.09 * s, 0.05 * s]);
    d.bx('dark', [0, 0.166 * s, 0], [0.293 * s, 0.006, 0.158 * s]).bx('white', [0, 0.1 * s, 0.079 * s], [0.13 * s, 0.018 * s, 0.002]).bx('white', [0, 0.066 * s, 0.079 * s], [0.09 * s, 0.014 * s, 0.002]);
  });
}
export function basket(d: Detailer, c: V3, w: number, h: number, depth: number, o: { mesh?: number; rails?: number[]; r?: number; floor?: boolean; posts?: number } = {}): void {
  const r = o.r ?? 0.016, x = w / 2, rails = o.rails ?? [0, 0.5, 1], mesh = o.mesh ?? 0.13, posts = o.posts ?? 4;
  d.place(c, () => {
    for (const t of rails) d.wire('paint', [[-x, h * t, 0], [-x, h * t, -depth + 0.05], [-x + 0.05, h * t, -depth], [x - 0.05, h * t, -depth], [x, h * t, -depth + 0.05], [x, h * t, 0]], t === 0 || t === 1 ? r : r * 0.7, 6, 1);
    for (let i = 0; i < posts; i++) { const px = -x + 0.05 + ((w - 0.1) * i) / (posts - 1); d.rod('paint', [px, 0, -depth], [px, h, -depth], r, 6).rod('paint', [px, 0, 0], [px, 0, -depth], r * 0.8, 5); }
    for (const s of [-1, 1]) d.rod('paint', [s * x, 0, -depth * 0.5], [s * x, h, -depth * 0.5], r, 6).bar('paint', [s * x, h, 0.01], [s * x, 0, -depth * 0.48], 0.012, 0.012);
    d.soup('paint', (q) => {
      const strip = (a: V3, b: V3, n: V3, t: V3) => { q.quad([a[0] - t[0], a[1] - t[1], a[2] - t[2]], [a[0] + t[0], a[1] + t[1], a[2] + t[2]], [b[0] + t[0], b[1] + t[1], b[2] + t[2]], [b[0] - t[0], b[1] - t[1], b[2] - t[2]], n); q.quad([a[0] - t[0], a[1] - t[1], a[2] - t[2]], [a[0] + t[0], a[1] + t[1], a[2] + t[2]], [b[0] + t[0], b[1] + t[1], b[2] + t[2]], [b[0] - t[0], b[1] - t[1], b[2] - t[2]], [-n[0], -n[1], -n[2]]); };
      const k = 0.004;
      for (let px = -x + mesh; px < x - mesh * 0.5; px += mesh) { strip([px, 0, -depth], [px, h, -depth], [0, 0, 1], [k, 0, 0]); if (o.floor ?? true) strip([px, 0, 0], [px, 0, -depth], [0, 1, 0], [k * 1.6, 0, 0]); }
      for (let y = mesh; y < h - mesh * 0.4; y += mesh) { strip([-x, y, -depth], [x, y, -depth], [0, 0, 1], [0, k, 0]); for (const s of [-1, 1]) strip([s * x, y, 0], [s * x, y, -depth], [1, 0, 0], [0, k, 0]); }
      for (let pz = -mesh; pz > -depth + mesh * 0.4; pz -= mesh) { for (const s of [-1, 1]) strip([s * x, 0, pz], [s * x, h, pz], [1, 0, 0], [0, 0, k]); if (o.floor ?? true) strip([-x, 0, pz], [x, 0, pz], [0, 1, 0], [0, 0, k * 1.6]); }
    });
  });
}
