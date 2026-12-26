import * as THREE from 'three';
import type { GameMap } from '../../../world/map.ts';
import { occlusion } from '../../gpu/occlusion.ts';

export const PATCH = 32;
const HALF = 16384, MAX_NODES = 1600;

export class PatchTree {
  readonly nodes = new Float32Array(MAX_NODES * 4);
  readonly wet = new Float32Array(MAX_NODES * 4);
  visible = 0;
  total = 0;
  flooded = 0;
  readonly leaf: number;
  private readonly side: number;
  private readonly root: number;
  private readonly lo: Float32Array[] = [];
  private readonly hi: Float32Array[] = [];
  private readonly map: GameMap;
  private readonly frustum = new THREE.Frustum();
  private readonly box = new THREE.Box3();
  private readonly pm = new THREE.Matrix4();
  private readonly extra: number[] = [];
  private cx = 0;
  private cy = 0;
  private cz = 0;
  private range = 0;
  private occ = false;
  constructor(map: GameMap) {
    this.map = map;
    this.leaf = PATCH * map.core.cell;
    this.side = (2 * HALF) / this.leaf;
    this.root = Math.log2(this.side);
    const { leaf: LEAF, side: SIDE, root: ROOT_LEVEL } = this;
    for (let l = 0; l <= ROOT_LEVEL; l++) {
      const n = SIDE >> l;
      this.lo.push(new Float32Array(n * n));
      this.hi.push(new Float32Array(n * n));
    }
    const { n: cn, cell, data } = map.coarse, half = ((cn - 1) * cell) / 2, reach = LEAF / cell + 1;
    for (let j = 0; j < SIDE; j++) {
      for (let i = 0; i < SIDE; i++) {
        const a = Math.floor((i * LEAF - HALF + half) / cell), b = Math.floor((j * LEAF - HALF + half) / cell);
        let lo = Infinity, hi = -Infinity;
        for (let q = Math.max(0, b - 1); q <= Math.min(cn - 1, b + reach); q++) for (let p = Math.max(0, a - 1); p <= Math.min(cn - 1, a + reach); p++) {
          const v = data[q * cn + p];
          if (v < lo) lo = v;
          if (v > hi) hi = v;
        }
        this.lo[0][j * SIDE + i] = lo;
        this.hi[0][j * SIDE + i] = hi;
      }
    }
    const h = ((map.core.n - 1) * map.core.cell) / 2;
    this.refresh(-h, -h, h, h);
  }
  refresh(x0: number, z0: number, x1: number, z1: number) {
    const { leaf: LEAF, side: SIDE, root: ROOT_LEVEL } = this, { n, cell, data } = this.map.core, half = ((n - 1) * cell) / 2, k = PATCH;
    let i0 = Math.floor((Math.max(x0, -half) + HALF) / LEAF), i1 = Math.floor((Math.min(x1, half - 1) + HALF) / LEAF), j0 = Math.floor((Math.max(z0, -half) + HALF) / LEAF), j1 = Math.floor((Math.min(z1, half - 1) + HALF) / LEAF);
    const off = (HALF - half) / LEAF;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        let lo = Infinity, hi = -Infinity;
        const a = (i - off) * k, b = (j - off) * k;
        for (let q = b; q <= b + k; q++) for (let p = a; p <= a + k; p++) {
          const v = data[q * n + p];
          if (v < lo) lo = v;
          if (v > hi) hi = v;
        }
        this.lo[0][j * SIDE + i] = lo;
        this.hi[0][j * SIDE + i] = hi;
      }
    }
    const whole = x1 - x0 > 1000;
    for (let l = 1; l <= ROOT_LEVEL; l++) {
      const s = SIDE >> l, p = s * 2;
      if (whole) { i0 = j0 = 0; i1 = j1 = s - 1; } else { i0 >>= 1; i1 >>= 1; j0 >>= 1; j1 >>= 1; }
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const o = j * 2 * p + i * 2, L = this.lo[l - 1], U = this.hi[l - 1];
          this.lo[l][j * s + i] = Math.min(L[o], L[o + 1], L[o + p], L[o + p + 1]);
          this.hi[l][j * s + i] = Math.max(U[o], U[o + 1], U[o + p], U[o + p + 1]);
        }
      }
    }
  }
  select(camera: THREE.PerspectiveCamera, range: number, shadowReach: number) {
    this.cx = camera.position.x;
    this.cy = camera.position.y;
    this.cz = camera.position.z;
    this.range = range;
    this.occ = occlusion.active && occlusion.camera === camera;
    this.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.pm);
    this.visible = this.total = this.flooded = 0;
    this.extra.length = 0;
    this.visit(this.root, 0, 0, shadowReach);
    this.total = this.visible;
    for (let k = 0; k < this.extra.length && this.total < MAX_NODES; k += 4) this.nodes.set([this.extra[k], this.extra[k + 1], this.extra[k + 2], this.extra[k + 3]], this.total++ * 4);
  }
  casting(frustum: THREE.Frustum, out: Float32Array) {
    let n = 0;
    for (let k = 0; k < this.total * 4; k += 4) {
      const x = this.nodes[k], z = this.nodes[k + 1], size = this.nodes[k + 2], level = this.nodes[k + 3], o = Math.round((z + HALF) / size) * (this.side >> level) + Math.round((x + HALF) / size);
      this.box.min.set(x, this.lo[level][o] - 1, z);
      this.box.max.set(x + size, this.hi[level][o] + 1, z + size);
      if (!frustum.intersectsBox(this.box)) continue;
      for (let i = 0; i < 4; i++) out[n * 4 + i] = this.nodes[k + i];
      n++;
    }
    return n;
  }
  private visit(level: number, i: number, j: number, reach: number) {
    const size = this.leaf << level, x = i * size - HALF, z = j * size - HALF, o = j * (this.side >> level) + i, lo = this.lo[level][o], hi = this.hi[level][o];
    const dx = Math.max(x - this.cx, this.cx - x - size, 0), dy = Math.max(lo - this.cy, this.cy - hi, 0), dz = Math.max(z - this.cz, this.cz - z - size, 0), d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const top = (lo < this.map.waterLevel ? Math.max(hi, this.map.waterLevel) : hi) + 1;
    this.box.min.set(x, lo - 1, z);
    this.box.max.set(x + size, top, z + size);
    let seen = this.frustum.intersectsBox(this.box);
    if (seen && this.occ && occlusion.isBoxHidden(x, lo - 1, z, x + size, top, z + size)) seen = false;
    if (!seen && d > reach) return;
    if (level > 0 && d < this.range * (1 << (level - 1))) {
      const near = (this.cx > x + size / 2 ? 1 : 0) + (this.cz > z + size / 2 ? 2 : 0);
      for (const c of [near, near ^ 1, near ^ 2, near ^ 3]) this.visit(level - 1, i * 2 + (c & 1), j * 2 + (c >> 1), reach);
      return;
    }
    if (!seen) this.extra.push(x, z, size, level);
    else if (this.visible < MAX_NODES) {
      const q = this.visible++ * 4;
      this.nodes[q] = x;
      this.nodes[q + 1] = z;
      this.nodes[q + 2] = size;
      this.nodes[q + 3] = level;
      if (lo < this.map.waterLevel + 0.1) this.wet.set([x, z, size, level], this.flooded++ * 4);
    }
  }
  minHeightAt(x: number, z: number): number {
    const i = Math.floor((x + HALF) / this.leaf), j = Math.floor((z + HALF) / this.leaf);
    if (i < 0 || j < 0 || i >= this.side || j >= this.side) return -1e5;
    return this.lo[0][j * this.side + i];
  }
}
