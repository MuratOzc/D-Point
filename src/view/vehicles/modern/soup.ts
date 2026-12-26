import * as THREE from 'three';
import type { V3 } from '../../../core/types/ids.ts';

export const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mid3 = (a: V3, b: V3, t = 0.5): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit3 = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const across = (p: V3, x: V3, i: number, y: V3, j: number): V3 => [p[0] + x[0] * i + y[0] * j, p[1] + x[1] * i + y[1] * j, p[2] + x[2] * i + y[2] * j];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export class Soup {
  readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly edge: number[] = [];

  tri(a: V3, b: V3, c: V3, na: V3, nb: V3, nc: V3, ea = 0, eb = 0, ec = 0) {
    const g = cross3(sub3(b, a), sub3(c, a)), l = Math.hypot(...g);
    if (l < 1e-9) return;
    const back = dot(g, na) + dot(g, nb) + dot(g, nc) < 0;
    for (const [p, n, e] of (back ? [[a, na, ea], [c, nc, ec], [b, nb, eb]] : [[a, na, ea], [b, nb, eb], [c, nc, ec]]) as [V3, V3, number][]) { this.pos.push(...p); this.nor.push(...n); this.edge.push(e); }
  }
  quad(a: V3, b: V3, c: V3, d: V3, n: V3 | [V3, V3, V3, V3], e: number | [number, number, number, number] = 0) {
    const [na, nb, nc, nd] = typeof n[0] === 'number' ? [n as V3, n as V3, n as V3, n as V3] : (n as [V3, V3, V3, V3]), [ea, eb, ec, ed] = typeof e === 'number' ? [e, e, e, e] : e;
    this.tri(a, b, c, na, nb, nc, ea, eb, ec);
    this.tri(a, c, d, na, nc, nd, ea, ec, ed);
  }
  hex(c: V3, r: number, h: number): void {
    const n = r > 0.015 ? 6 : 5, dir = (i: number): [number, number] => [Math.cos((i / n) * Math.PI * 2), -Math.sin((i / n) * Math.PI * 2)], up: V3 = [0, 1, 0];
    const p = (i: number, y: number): V3 => { const [x, z] = dir(i); return [c[0] + x * r, c[1] + y, c[2] + z * r]; };
    for (let i = 0; i < n; i++) { const [x, z] = dir(i + 0.5); this.quad(p(i, 0), p(i + 1, 0), p(i + 1, h), p(i, h), [x, 0, z]); }
    for (let i = 1; i < n - 1; i++) this.tri(p(0, h), p(i, h), p(i + 1, h), up, up, up, 0.5, 0.5, 0.5);
  }
  lathe(pts: readonly [number, number][], seg: number): void {
    const n = pts.length - 1, face = Array.from({ length: n }, (_, i): [number, number] => { const dr = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1], l = Math.hypot(dr, dz) || 1; return [dz / l, -dr / l]; });
    const blend = (i: number, j: number): [number, number] | null => { const a = face[i], b = face[j]; if (!a || !b || a[0] * b[0] + a[1] * b[1] < 0.8) return null; const l = Math.hypot(a[0] + b[0], a[1] + b[1]); return [(a[0] + b[0]) / l, (a[1] + b[1]) / l]; };
    const ring = Array.from({ length: seg + 1 }, (_, i): [number, number] => [Math.cos((i / seg) * Math.PI * 2), Math.sin((i / seg) * Math.PI * 2)]);
    for (let i = 0; i < n; i++) {
      const [r0, z0] = pts[i], [r1, z1] = pts[i + 1], s0 = blend(i - 1, i), s1 = blend(i, i + 1), n0 = s0 ?? face[i], n1 = s1 ?? face[i], short = Math.hypot(r1 - r0, z1 - z0) < 0.05, e0 = short && !s0 ? 0.75 : 0, e1 = short && !s1 ? 0.75 : 0;
      for (let k = 0; k < seg; k++) {
        const [a, b] = [ring[k], ring[k + 1]], p = (q: [number, number], r: number, z: number): V3 => [q[0] * r, q[1] * r, z], v = (q: [number, number], m: [number, number]): V3 => [q[0] * m[0], q[1] * m[0], m[1]];
        this.quad(p(a, r0, z0), p(b, r0, z0), p(b, r1, z1), p(a, r1, z1), [v(a, n0), v(b, n0), v(b, n1), v(a, n1)], [e0, e0, e1, e1]);
      }
    }
  }
  grid(rows: readonly (readonly V3[])[], out: V3, closed: boolean): void {
    const m = rows.length, n = rows[0]!.length, wide = closed ? n : n - 1, at = (i: number, j: number) => rows[i][j % n];
    const sum = rows.map((r) => r.map((): [number, number, number] => [0, 0, 0]));
    let turn = 0;
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < wide; j++) {
      const g = cross3(sub3(at(i + 1, j + 1), at(i, j)), sub3(at(i + 1, j), at(i, j + 1)));
      if (!turn && Math.hypot(...g) > 1e-9) turn = dot(g, out) < 0 ? -1 : 1;
      for (const [a, b] of [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]] as const) { const q = sum[a]![b % n]!; q[0] += g[0] * turn; q[1] += g[1] * turn; q[2] += g[2] * turn; }
    }
    const nor = sum.map((r) => r.map(unit3));
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < wide; j++) this.quad(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), [nor[i]![j]!, nor[i][(j + 1) % n], nor[i + 1][(j + 1) % n], nor[i + 1][j]]);
  }
  geometry() {
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)).setAttribute('edge', new THREE.Float32BufferAttribute(this.edge, 1));
  }
}
