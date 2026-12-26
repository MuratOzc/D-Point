import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { V3 } from '../../src/core/types/ids.ts';

Object.assign(globalThis, { self: globalThis });
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

export type Tris = Float64Array;
export async function meshesOf(kind: string): Promise<{ whole: Tris[]; left: (Tris | null)[] }> {
  const b = readFileSync(new URL(`../../public/assets/props/${kind}.glb`, import.meta.url)), { scene } = await loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer, '');
  scene.updateMatrixWorld(true);
  const get = (name: string): Tris | null => {
    const out: number[] = [], v = new THREE.Vector3(), node = scene.children.find((c) => c.name === name);
    node?.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const p = o.geometry.getAttribute('position'), ix = o.geometry.index!;
      for (let i = 0; i < ix.count; i++) { v.fromBufferAttribute(p, ix.getX(i)).applyMatrix4(o.matrixWorld); out.push(v.x, v.y, v.z); }
    });
    return out.length ? new Float64Array(out) : null;
  };
  const whole: Tris[] = [], left: (Tris | null)[] = [];
  for (let v = 0; ; v++) { const t = get(`v${v}_lod0`); if (!t) break; whole.push(t); left.push(get(`v${v}x_lod0`)); }
  return { whole, left };
}

export interface Box { lo: V3; hi: V3; }
export function boxOf(t: Tris): Box {
  const lo: [number, number, number] = [Infinity, Infinity, Infinity], hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < t.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k]!, t[i]!); hi[k] = Math.max(hi[k]!, t[i]!); }
  return { lo, hi };
}
export class Caster {
  private readonly t: Tris;
  private readonly cells: number[][] = [];
  private readonly lo: V3;
  private readonly n: [number, number];
  private readonly s: number;
  private readonly seen: Int32Array;
  private stamp = 0;
  constructor(t: Tris) {
    this.t = t;
    const { lo, hi } = boxOf(t);
    this.lo = lo;
    this.s = Math.max(0.05, Math.max(hi[0] - lo[0], hi[2] - lo[2]) / 48);
    this.n = [Math.floor((hi[0] - lo[0]) / this.s) + 1, Math.floor((hi[2] - lo[2]) / this.s) + 1];
    this.seen = new Int32Array(t.length / 9);
    for (let i = 0; i < this.n[0] * this.n[1]; i++) this.cells.push([]);
    for (let i = 0; i < t.length; i += 9) {
      const a = (k: number, f: (...v: number[]) => number) => Math.floor((f(t[i + k], t[i + 3 + k], t[i + 6 + k]) - lo[k]) / this.s);
      for (let x = a(0, Math.min); x <= a(0, Math.max); x++) for (let z = a(2, Math.min); z <= a(2, Math.max); z++) this.cells[z * this.n[0] + x].push(i);
    }
  }
  cast(o: V3, d: V3, max = Infinity) {
    const { t, s, lo, n, seen } = this, id = ++this.stamp;
    let best = max;
    const steps = Math.ceil(((Math.hypot(n[0], n[1]) + 2) * s) / (s * 0.45)), flat = Math.hypot(d[0], d[2]);
    const mid = flat > 1e-6 ? ((lo[0] + (n[0] * s) / 2 - o[0]) * d[0] + (lo[2] + (n[1] * s) / 2 - o[2]) * d[2]) / flat ** 2 : 0, half = ((Math.hypot(n[0], n[1]) / 2 + 1) * s) / Math.max(flat, 1e-6);
    const visit = (x: number, z: number) => {
      if (x < 0 || z < 0 || x >= n[0] || z >= n[1]) return;
      for (const i of this.cells[z * n[0] + x]) {
        if (seen[i / 9] === id) continue;
        seen[i / 9] = id;
        const ax = t[i], ay = t[i + 1], az = t[i + 2], e1x = t[i + 3] - ax, e1y = t[i + 4] - ay, e1z = t[i + 5] - az, e2x = t[i + 6] - ax, e2y = t[i + 7] - ay, e2z = t[i + 8] - az;
        const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz;
        if (Math.abs(det) < 1e-12) continue;
        const f = 1 / det, sx = o[0] - ax, sy = o[1] - ay, sz = o[2] - az, u = (sx * px + sy * py + sz * pz) * f;
        if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) * f;
        if (v < 0 || u + v > 1) continue;
        const w = (e2x * qx + e2y * qy + e2z * qz) * f;
        if (w > 1e-9 && w < best) best = w;
      }
    };
    if (flat < 1e-6) visit(Math.floor((o[0] - lo[0]) / s), Math.floor((o[2] - lo[2]) / s));
    else for (let k = 0, px = -9, pz = -9; k <= steps; k++) {
      const w = mid - half + (2 * half * k) / steps, x = Math.floor((o[0] + d[0] * w - lo[0]) / s), z = Math.floor((o[2] + d[2] * w - lo[2]) / s);
      if (x === px && z === pz) continue;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) visit(x + a, z + b);
      px = x; pz = z;
    }
    return best < max ? best : -1;
  }
}
