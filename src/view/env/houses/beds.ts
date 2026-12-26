import * as THREE from 'three';
import type { Stone } from './surfaces.ts';
import { layerOf } from './surfaces.ts';

const AROUND = 18, RINGS = [0.3, 0.58, 0.82, 1] as const, VERTS = 1 + AROUND * RINGS.length;
export interface Bed { x: number; z: number; rim: readonly number[]; stone: Stone; level(x: number, z: number): number; }
export const rimOf = (f: (cos: number, sin: number, i: number) => number): number[] => Array.from({ length: AROUND }, (_, i) => { const a = (i / AROUND) * Math.PI * 2; return f(Math.cos(a), Math.sin(a), i); });
export const reach = (rim: readonly number[], a: number): number => { const g = (((a / (Math.PI * 2)) % 1) + 1) % 1 * AROUND, i = Math.floor(g) % AROUND, t = g - Math.floor(g); return rim[i] * (1 - t) + rim[(i + 1) % AROUND] * t; };

export class Beds {
  readonly mesh: THREE.Mesh;
  private readonly most: number;
  private n = 0;
  private readonly spare: number[] = [];
  private fresh = false;
  constructor(most: number, material: THREE.Material) {
    const g = new THREE.BufferGeometry(), idx: number[] = [];
    this.most = most;
    for (const [name, size] of [['position', 3], ['normal', 3], ['aBed', 4], ['aLay', 2]] as const) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(most * VERTS * size), size).setUsage(THREE.DynamicDrawUsage));
    for (let k = 0; k < most; k++) for (let i = 0; i < AROUND; i++) {
      const o = k * VERTS, at = (r: number, j: number) => o + 1 + r * AROUND + (j % AROUND);
      idx.push(o, at(0, i + 1), at(0, i));
      for (let r = 1; r < RINGS.length; r++) idx.push(at(r - 1, i), at(r - 1, i + 1), at(r, i), at(r, i), at(r - 1, i + 1), at(r, i + 1));
    }
    g.setIndex(idx);
    g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, material);
    Object.assign(this.mesh, { receiveShadow: true, frustumCulled: false, visible: false });
  }
  free(at: number) { if (at < 0) return; (this.mesh.geometry.getAttribute('position').array as Float32Array).fill(0, at * VERTS * 3, (at + 1) * VERTS * 3); this.spare.push(at); this.fresh = true; }
  add({ x, z, rim, stone, level }: Bed) {
    const at = this.spare.pop() ?? (this.n < this.most ? this.n++ : -1);
    if (at < 0) return at;
    const g = this.mesh.geometry, [pos, bed, lay] = ['position', 'aBed', 'aLay'].map((a) => g.getAttribute(a) as THREE.BufferAttribute) as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute], [r, gr, b] = stone.grit.c, grit = layerOf(stone.grit.layer), dust = layerOf(stone.dust);
    let o = at * VERTS;
    const put = (px: number, pz: number, q: number, up: number) => { pos.setXYZ(o, px, level(px, pz) + up, pz); bed.setXYZW(o, r, gr, b, q); lay.setXY(o++, grit, dust); };
    put(x, z, 0, 0.2);
    RINGS.forEach((q, j) => rim.forEach((e, i) => { const a = (i / AROUND) * Math.PI * 2, bump = 0.5 + 0.5 * Math.sin(i * 5.7 + j * 9.1 + x * 3.3 + z * 1.7); put(x + Math.cos(a) * e * q, z + Math.sin(a) * e * q, q, (0.06 + 0.14 * bump) * (1 - q * q) + 0.015); }));
    this.slopes(at);
    this.fresh = true;
    return at;
  }
  private slopes(from: number) {
    const g = this.mesh.geometry, [p, n] = ['position', 'normal'].map((k) => g.getAttribute(k).array) as [Float32Array, Float32Array], idx = g.index!.array, size = g.index!.count / this.most, end = (from + 1) * size;
    n.fill(0, from * VERTS * 3, (from + 1) * VERTS * 3);
    for (let i = from * size; i < end; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3, ax = p[a], ay = p[a + 1], az = p[a + 2], ux = p[b] - ax, uy = p[b + 1] - ay, uz = p[b + 2] - az, vx = p[c] - ax, vy = p[c + 1] - ay, vz = p[c + 2] - az, x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      n[a] += x; n[a + 1] += y; n[a + 2] += z; n[b] += x; n[b + 1] += y; n[b + 2] += z; n[c] += x; n[c + 1] += y; n[c + 2] += z;
    }
    for (let i = from * VERTS * 3, last = i + VERTS * 3; i < last; i += 3) { const l = 1 / (Math.hypot(n[i], n[i + 1], n[i + 2]) || 1); n[i] *= l; n[i + 1] *= l; n[i + 2] *= l; }
  }
  done() {
    if (!this.fresh) return;
    this.fresh = false;
    const g = this.mesh.geometry;
    this.mesh.visible = this.n > 0;
    for (const name of ['position', 'normal', 'aBed', 'aLay']) g.getAttribute(name).needsUpdate = true;
    g.setDrawRange(0, (g.index!.count / this.most) * this.n);
  }
  dispose() { this.mesh.geometry.dispose(); }
}
