import * as THREE from 'three';
import type { V3 } from '../../../../core/types/ids.ts';
import { CABIN, HULL_Z, hullAt } from '../../../../content/ww2/germany/hs129hull.ts';
import { body } from '../../../../content/air/lines.ts';
import { add, type AirBuilder, cross, norm, sub, type Style, type Surf } from '../../air/build.ts';
import { c } from '../../air/details.ts';

const { back, top, foot } = CABIN;
const range = (a: number, b: number, n: number): number[] => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
const GROOVES = [{ y: 0.03, h: 0.115, from: 1.06, to: 1.95, deep: 0.1 }, { y: -0.265, h: 0.125, from: 1.19, to: 2.14, deep: 0.115 }];
const carved = (y: number, z: number) => GROOVES.reduce((s, g) => {
  const u = (y - g.y) / g.h, v = (z - g.from) / (g.to - g.from);
  return Math.abs(u) < 1 && v > 0 && v < 1 ? s + g.deep * (1 - u * u) ** 1.5 * (1 - v ** 1.6) : s;
}, 0);
const SILL: [number, number][] = [[back, 0.15], [1.08, 0.15], [foot, 0.3]];
const sill = (z: number): number => { const [a, b, d] = SILL; return z < b[0] ? a[1] : b[1] + ((d[1] - b[1]) * (z - b[0])) / (d[0] - b[0]); };

type Outline = (z: number) => V3[];
const low = (z: number, from: number, n: number, k: number): V3[] => {
  const h = hullAt(z);
  return [...range(from, h.side, n).map((y): V3 => [h.wall(y) - carved(y, z), y, z]), ...range(0, Math.PI / 2, k).slice(1).map((a): V3 => [...h.chine(a), z])];
};
const whole = (n: number, k: number): Outline => (z) => {
  const h = hullAt(z), edge = h.corner(0);
  return [[0, h.top, z], [edge[0] / 2, h.top, z], ...range(0, 1, 5).map((u): V3 => [...h.corner(u), z]), ...low(z, h.shoulder, n, k).slice(1)];
};

function skin(b: AirBuilder, zs: number[], at: Outline): void {
  const rows = zs.map(at), m = rows[0].length, pos: number[] = [], nor: number[] = [], idx: number[] = [];
  zs.forEach((z, i) => {
    const e = 0.006, f = at(Math.min(2.5, z + e)), r = at(Math.max(-7.25, z - e));
    rows[i].forEach((p, j) => {
      const mirrored = (q: V3): V3 => [-q[0], q[1], q[2]], on = j ? rows[i][j - 1] : mirrored(rows[i][1]), next = j < m - 1 ? rows[i][j + 1] : mirrored(rows[i][m - 2]);
      const open = j === 0 && p[0] > 0.01 ? p : on;
      pos.push(...p);
      nor.push(...norm(cross(sub(f[j], r[j]), sub(next, open))));
    });
  });
  for (let i = 0; i < zs.length - 1; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, d = a + m; idx.push(a, d, a + 1, a + 1, d, d + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  b.both(() => b.prim(g, {}));
}
const between = (a: number, z: number, step: number, more: number[] = []): number[] => {
  const keys = [a, ...HULL_Z, ...more, z].filter((q) => q >= a - 1e-6 && q <= z + 1e-6).sort((p, q) => p - q).filter((q, i, l) => !i || q - l[i - 1] > 1e-4);
  return keys.flatMap((q, i) => (i ? range(keys[i - 1], q, Math.max(1, Math.ceil((q - keys[i - 1]) / step - 1e-6))).slice(1) : [q]));
};

export function hull(b: AirBuilder): void {
  b.on('fuselage', 'body', () => {
    skin(b, between(foot, 2.5, 0.07), whole(24, 9));
    skin(b, between(back, foot, 0.1, GROOVES.flatMap((g) => [g.from - 0.004, g.from + 0.004])), (z) => low(z, sill(z), 24, 9));
    skin(b, between(-7.25, back, 0.28), whole(7, 9));
    const tip = whole(2, 5)(2.5);
    b.poly([...tip, ...tip.slice(1, -1).reverse().map((p): V3 => [-p[0], p[1], p[2]])], [0, -0.385, 9], {});
  });
}

const WALL = hullAt(top), TOP = WALL.top, EDGE = 0.645, LID = 0.145;
const at = (z: number, y: number): V3 => [WALL.wall(y), y, z];
const into = (p: V3, d: number): V3 => add(p, norm([1, 0.33, 0]), -d);
const AFT: [number, number][] = [[0.68, 0.15], [back, 0.15], [back, EDGE], [0.6, EDGE]];
const PANELS: [number, number][][] = [
  [[1.332, EDGE], [0.6, EDGE], [0.606, 0.61], [1.29, 0.61]], [[foot, 0.3], [1.335, EDGE], [1.285, EDGE], [1.395, 0.345]], [[foot, 0.3], [1.08, 0.15], [1.08, 0.2], [1.395, 0.345]], [[1.08, 0.15], [0.68, 0.15], [0.674, 0.2], [1.08, 0.2]],
];
const PANE: [number, number][] = [[1.395, 0.345], [1.295, 0.61], [0.606, 0.61], [0.674, 0.2], [1.08, 0.2]];

export function hood(b: AirBuilder): void {
  const mid: V3 = [0, 0.3, 0.9], clear: Style = { mat: 'clear' }, grey = c(0x4b5250);
  const away = (pts: V3[]): V3 => add(mid, sub(pts[0], mid), 9), pane = (pts: V3[]): void => { b.poly(pts, away(pts), clear); };
  const sheet = (pts: V3[]): void => { b.poly(pts, away(pts), {}); b.poly(pts.map((p) => add(p, norm(sub(mid, p)), 0.012)), mid, grey); };
  b.on('fuselage', 'body', () => {
    b.both(() => {
      for (const q of [AFT, ...PANELS]) sheet(q.map(([z, y]) => at(z, y)));
      sheet([at(1.332, EDGE), at(back, EDGE), [LID, TOP, back], [LID, TOP, top]]);
      sheet([[LID, TOP, top], [LID, TOP, back], [0.11, TOP, back], [0.11, TOP, top]]);
      pane(PANE.map(([z, y]) => into(at(z, y), 0.006)));
    });
    for (const [a, z] of [[top, 1.2], [0.66, back]]) sheet([[0.11, TOP, a], [0.11, TOP, z], [-0.11, TOP, z], [-0.11, TOP, a]]);
  });
  pane([[0.11, TOP - 0.006, 1.2], [0.11, TOP - 0.006, 0.66], [-0.11, TOP - 0.006, 0.66], [-0.11, TOP - 0.006, 1.2]]);
  const seam: Style = { color: 0x39413a };
  b.both(() => {
    for (const [p, q, w] of [[[0.6, EDGE], [0.674, 0.16], 0.035], [[0.22, EDGE], [0.5, 0.15], 0.03]] as [[number, number], [number, number], number][]) b.slab([at(p[0] + w, p[1]), at(p[0], p[1]), at(q[0], q[1]), at(q[0] + w, q[1])].map((v) => into(v, -0.003)), 0.01, seam);
  });
  const A: V3 = [0.27, 0.318, foot + 0.004], B: V3 = [0.163, TOP, top + 0.004], out = norm([0, foot - top, TOP - 0.318]), lift = (x: number, t: number): V3 => add([x, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t], out, 0.002);
  const x = (t: number, k: number) => (A[0] + (B[0] - A[0]) * t) * k, post = 0.86, frame: Style = { color: 0x414a40 };
  b.both(() => b.slab([lift(x(0, 1), 0), lift(x(1, 1), 1), lift(x(1, post - 0.04), 1), lift(x(0, post), 0)], 0.03, frame));
  for (const [t0, t1] of [[0, 0.1], [0.9, 1]]) b.slab([lift(x(t0, 1), t0), lift(x(t1, 1), t1), lift(x(t1, -1), t1), lift(x(t0, -1), t0)], 0.03, frame);
  pane([lift(x(0.1, 0.9), 0.1), lift(x(0.9, 0.86), 0.9), lift(x(0.9, -0.86), 0.9), lift(x(0.1, -0.9), 0.1)]);
}

export function inside(b: AirBuilder, grey: number): void {
  b.loft(body([[1.62, 0.1, 0.29, 0.1, 0.55, 2, 6], [1.3, 0.13, 0.315, 0.1, 0.6, 2, 6], [0.56, 0.13, 0.32, 0.1, 0.6, 2, 6]]), { ...c(grey), inside: true, range: [2, 4], seg: 8, step: 0.4 });
  b.poly([[0.3, 0.2, 0.56], [0.17, 0.655, 0.56], [-0.17, 0.655, 0.56], [-0.3, 0.2, 0.56], [-0.36, -0.45, 0.56], [0.36, -0.45, 0.56]], [0, 0, 4], c(grey));
  b.poly([[0.27, 0.2, 1.6], [-0.27, 0.2, 1.6], [-0.33, -0.45, 1.6], [0.33, -0.45, 1.6]], [0, 0, -2], c(0x2a2e2d));
}

const sideX = (z: number, y: number): number => {
  const h = hullAt(z);
  if (y <= h.shoulder && y >= h.side) return h.wall(y);
  const pts = y > h.shoulder ? range(1, 0, 8).map((u) => h.corner(u)) : range(0, Math.PI / 2, 12).map((a) => h.chine(a));
  for (let i = 1; i < pts.length; i++) { const [p, q] = [pts[i - 1], pts[i]]; if ((y - p[1]) * (y - q[1]) <= 0) return p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1] || 1); }
  return 0;
};
export const hullSide = (z: number, y: number, side: 1 | -1): Surf => (u, v) => {
  const e = 0.01, zz = z - side * u, yy = y + v * 0.95, x = sideX(zz, yy), n = norm([1, (sideX(zz, yy - e) - sideX(zz, yy + e)) / (2 * e), (sideX(zz - e, yy) - sideX(zz + e, yy)) / (2 * e)]);
  return { p: [side * x, yy, zz], n: [side * n[0], n[1], n[2]] };
};
