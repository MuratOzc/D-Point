import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { V3 } from '../../../../core/types/ids.ts';

export type At = (u: number, v: number) => V3;
interface Way { wrap?: boolean; flip?: boolean; both?: boolean; }
export function sheet(at: At, nu: number, nv: number, { wrap = false, flip = false, both = false }: Way = {}): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], cols = wrap ? nu : nu + 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i < cols; i++) pos.push(...at(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * cols + i, b = j * cols + ((i + 1) % cols), c = a + cols, d = b + cols;
    idx.push(...(flip ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setIndex(idx);
  smoothen(g);
  if (!both) return g.toNonIndexed();
  return mergeGeometries([g.toNonIndexed(), sheet(at, nu, nv, { wrap, flip: !flip })])!;
}
function smoothen(g: THREE.BufferGeometry) {
  g.computeVertexNormals();
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), sums = new Map<string, THREE.Vector3>(), key = (i: number) => `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { const k = key(i), s = sums.get(k) ?? new THREE.Vector3(); sums.set(k, s.add(v.fromBufferAttribute(n, i))); }
  for (let i = 0; i < p.count; i++) { v.copy(sums.get(key(i))!).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
}
export function spline(rows: readonly (readonly number[])[]): (t: number) => number[] {
  return (t) => {
    const x = Math.min(Math.max(t, 0), 1) * (rows.length - 1), i = Math.min(Math.floor(x), rows.length - 2), f = x - i, [a, b, c, d] = [rows[Math.max(i - 1, 0)], rows[i], rows[i + 1], rows[Math.min(i + 2, rows.length - 1)]] as const;
    return b.map((q, k) => q + 0.5 * f * (c[k] - a[k] + f * (2 * a[k] - 5 * q + 4 * c[k] - d[k] + f * (3 * (q - c[k]) + d[k] - a[k]))));
  };
}
export function ball(c: V3, r: V3, turn: V3 = [0, 0, 0], nu = 24, nv = 16, from = 0, to = Math.PI): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, nu, nv, 0, Math.PI * 2, from, to - from).scale(...(r as [number, number, number]));
  g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(turn[0], turn[1], turn[2], 'YXZ')));
  return g.translate(...(c as [number, number, number])).toNonIndexed();
}
const pow = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
export const block = (c: V3, r: V3, e = 0.35, nu = 16, nv = 10, taper = 0): THREE.BufferGeometry => sheet((u, v) => {
  const a = -u * Math.PI * 2, b = (v - 0.5) * Math.PI, w = pow(Math.cos(b), e), y = pow(Math.sin(b), e), k = 1 + taper * y;
  return [c[0] + r[0] * k * w * pow(Math.cos(a), e), c[1] + r[1] * y, c[2] + r[2] * k * w * pow(Math.sin(a), e)];
}, nu, nv, { wrap: true });
export function rope(path: (t: number) => V3, r: (t: number) => number, n: number, around = 10): THREE.BufferGeometry {
  const P = Array.from({ length: n + 1 }, (_, i) => new THREE.Vector3(...path(i / n))), rings: V3[][] = [], up = new THREE.Vector3(0.31, 0.9, 0.27).normalize(), side = new THREE.Vector3(), fwd = new THREE.Vector3();
  P.forEach((p, i) => {
    fwd.copy(P[Math.min(i + 1, n)]).sub(P[Math.max(i - 1, 0)]).normalize();
    side.crossVectors(up, fwd).normalize();
    up.crossVectors(fwd, side).normalize();
    rings.push(Array.from({ length: around }, (_, k): V3 => { const a = (k / around) * Math.PI * 2, q = r(i / n); return [p.x + (side.x * Math.cos(a) + up.x * Math.sin(a)) * q, p.y + (side.y * Math.cos(a) + up.y * Math.sin(a)) * q, p.z + (side.z * Math.cos(a) + up.z * Math.sin(a)) * q]; }));
  });
  return sheet((u, v) => rings[Math.round(v * n)][Math.round(u * around) % around], around, n, { wrap: true });
}
