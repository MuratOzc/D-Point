import * as THREE from 'three';

const BLOCK = 32, GROUP = 32;
interface Blocks { box: Float32Array; top: Float32Array; tris: number; }
const made = new WeakMap<THREE.BufferGeometry, Blocks>();

function enclose(from: Float32Array, a: number, b: number, to: Float32Array, at: number) {
  for (let k = 0; k < 3; k++) { to[at + k] = Infinity; to[at + 3 + k] = -Infinity; }
  for (let i = a; i < b; i++) for (let k = 0; k < 3; k++) {
    to[at + k] = Math.min(to[at + k], from[i * 6 + k]);
    to[at + 3 + k] = Math.max(to[at + 3 + k], from[i * 6 + 3 + k]);
  }
}
export function blocksOf(g: THREE.BufferGeometry): Blocks {
  let b = made.get(g);
  if (b) return b;
  const p = g.getAttribute('position').array, ix = g.index?.array, tris = (ix ? ix.length : p.length / 3) / 3, n = Math.ceil(tris / BLOCK), box = new Float32Array(n * 6), m = Math.ceil(n / GROUP), top = new Float32Array(m * 6);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) { box[i * 6 + k] = Infinity; box[i * 6 + 3 + k] = -Infinity; }
    for (let v = i * BLOCK * 3; v < Math.min(tris, (i + 1) * BLOCK) * 3; v++) {
      const o = (ix ? ix[v] : v) * 3;
      for (let k = 0; k < 3; k++) { const x = p[o + k]; box[i * 6 + k] = Math.min(box[i * 6 + k], x); box[i * 6 + 3 + k] = Math.max(box[i * 6 + 3 + k], x); }
    }
  }
  for (let i = 0; i < m; i++) enclose(box, i * GROUP, Math.min(n, (i + 1) * GROUP), top, i * 6);
  made.set(g, b = { box, top, tris });
  return b;
}

const NIL = 1e-12;
const slab = (b: Float32Array, i: number, o: THREE.Vector3, x: number, y: number, z: number, t0: number, t1: number) => {
  const ax = (b[i] - o.x) * x, bx = (b[i + 3] - o.x) * x, ay = (b[i + 1] - o.y) * y, by = (b[i + 4] - o.y) * y, az = (b[i + 2] - o.z) * z, bz = (b[i + 5] - o.z) * z;
  return Math.max(t0, Math.min(ax, bx), Math.min(ay, by), Math.min(az, bz)) <= Math.min(t1, Math.max(ax, bx), Math.max(ay, by), Math.max(az, bz));
};
export interface Meet { t: number; a: number; b: number; c: number; u: number; v: number; nor: THREE.Vector3; }
export const nothing = (): Meet => ({ t: Infinity, a: 0, b: 0, c: 0, u: 0, v: 0, nor: new THREE.Vector3() });

export function meet(g: THREE.BufferGeometry, o: THREE.Vector3, d: THREE.Vector3, t0: number, out: Meet, both = false, gone?: (surf: number) => boolean): boolean {
  const { box, top, tris } = blocksOf(g), p = g.getAttribute('position').array, ix = g.index?.array, surf = gone ? g.getAttribute('surf')?.array : undefined;
  const x = 1 / (d.x || NIL), y = 1 / (d.y || NIL), z = 1 / (d.z || NIL), n = box.length / 6;
  let found = false;
  for (let j = 0; j < top.length / 6; j++) {
    if (!slab(top, j * 6, o, x, y, z, t0, out.t)) continue;
    for (let i = j * GROUP; i < Math.min(n, (j + 1) * GROUP); i++) {
      if (!slab(box, i * 6, o, x, y, z, t0, out.t)) continue;
      for (let t = i * BLOCK; t < Math.min(tris, (i + 1) * BLOCK); t++) {
        const a = ix ? ix[t * 3] : t * 3, b = ix ? ix[t * 3 + 1] : t * 3 + 1, c = ix ? ix[t * 3 + 2] : t * 3 + 2;
        const ax = p[a * 3], ay = p[a * 3 + 1], az = p[a * 3 + 2], ex = p[b * 3] - ax, ey = p[b * 3 + 1] - ay, ez = p[b * 3 + 2] - az, fx = p[c * 3] - ax, fy = p[c * 3 + 1] - ay, fz = p[c * 3 + 2] - az;
        const nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx, w = -(nx * d.x + ny * d.y + nz * d.z);
        if (both ? Math.abs(w) < NIL : w < NIL) continue;
        const sx = o.x - ax, sy = o.y - ay, sz = o.z - az, at = (nx * sx + ny * sy + nz * sz) / w;
        if (at < t0 || at >= out.t) continue;
        const qx = sy * d.z - sz * d.y, qy = sz * d.x - sx * d.z, qz = sx * d.y - sy * d.x, u = (qx * fx + qy * fy + qz * fz) / w, v = -(qx * ex + qy * ey + qz * ez) / w;
        if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
        if (surf && gone!(surf[a])) continue;
        found = true;
        out.t = at; out.a = a; out.b = b; out.c = c; out.u = u; out.v = v;
        out.nor.set(nx, ny, nz).multiplyScalar(w < 0 ? -1 : 1);
      }
    }
  }
  if (found) out.nor.normalize();
  return found;
}
