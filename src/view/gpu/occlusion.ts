import * as THREE from 'three';

const W = 128, H = 72;
const L1W = 64, L1H = 36;
const L2W = 32, L2H = 18;
const L3W = 16, L3H = 9;
const L4W = 8, L4H = 5;
const INF = 1e9;

export interface OccluderBox {
  cx: number;
  cz: number;
  y0: number;
  y1: number;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  r: number;
  alive: boolean;
}

export interface OccluderWall {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  cx: number;
  cz: number;
  y0: number;
  y1: number;
  r: number;
  alive: boolean;
}

export interface TerrainGrid {
  coreData: Float32Array;
  coreN: number;
  coreHalf: number;
  coreInvCell: number;
  coarseData: Float32Array;
  coarseN: number;
  coarseHalf: number;
  coarseInvCell: number;
  bores: readonly { x: number; z: number; r2: number }[];
}

const _dist: number[] = [];
const _step: number[] = [];
for (let d = 8; d <= 2400;) {
  const s = Math.max(7, d * 0.08);
  _dist.push(d);
  _step.push(s);
  d += s;
}
const TERRAIN_STEPS = _dist.length;

export class Occluder {
  camera: THREE.PerspectiveCamera | null = null;
  active = false;
  culled = 0;
  revision = 0;

  private readonly l0 = new Float32Array(W * H);
  private readonly l1 = new Float32Array(L1W * L1H);
  private readonly l2 = new Float32Array(L2W * L2H);
  private readonly l3 = new Float32Array(L3W * L3H);
  private readonly l4 = new Float32Array(L4W * L4H);
  private readonly levels: readonly Float32Array[];
  private readonly ws = [W, L1W, L2W, L3W, L4W] as const;
  private readonly hs = [H, L1H, L2H, L3H, L4H] as const;

  private grid: TerrainGrid | null = null;
  private boxes: OccluderBox[] = [];
  private walls: OccluderWall[] = [];
  private readonly nearIdx = new Int32Array(96);
  private readonly nearD2 = new Float32Array(96);
  private readonly nearWallIdx = new Int32Array(192);
  private readonly nearWallD2 = new Float32Array(192);
  private version = 1;
  private builtVersion = 0;
  private lastCamX = NaN; private lastCamY = NaN; private lastCamZ = NaN;
  private lastFwdX = NaN; private lastFwdY = NaN; private lastFwdZ = NaN;
  private lastP00 = NaN; private lastP11 = NaN;

  private v0 = 0; private v1 = 0; private v2 = 0;
  private v4 = 0; private v5 = 0; private v6 = 0;
  private v8 = 0; private v9 = 0; private v10 = 0;
  private v12 = 0; private v13 = 0; private v14 = 0;
  private p00 = 1; private p11 = 1;
  private sp00 = 1; private sp11 = 1;

  constructor() {
    this.levels = [this.l0, this.l1, this.l2, this.l3, this.l4];
  }

  reset() {
    if (this.active) this.revision++;
    this.active = false;
    this.camera = null;
    this.grid = null;
    this.boxes = [];
    this.walls = [];
    this.version++;
  }

  dirty() { this.version++; }

  setTerrain(grid: TerrainGrid | null) {
    this.grid = grid;
    this.version++;
  }

  setBoxes(boxes: OccluderBox[]) {
    this.boxes = boxes;
    this.version++;
  }

  setWalls(walls: OccluderWall[]) {
    this.walls = walls;
    this.version++;
  }

  update(cam: THREE.PerspectiveCamera) {
    this.camera = cam;
    this.culled = 0;
    const mw = cam.matrixWorld.elements;
    if (Math.abs(mw[1]) > 0.16 || Math.abs(mw[9]) > 0.75) {
      if (this.active) { this.active = false; this.revision++; }
      return;
    }

    const pm = cam.projectionMatrix.elements;
    const cx = mw[12], cy = mw[13], cz = mw[14], fx = -mw[8], fy = -mw[9], fz = -mw[10];
    const p00 = pm[0], p11 = pm[5];
    if (
      this.active &&
      this.builtVersion === this.version &&
      Math.abs(cx - this.lastCamX) < 0.08 && Math.abs(cy - this.lastCamY) < 0.08 && Math.abs(cz - this.lastCamZ) < 0.08 &&
      Math.abs(fx - this.lastFwdX) < 0.0005 && Math.abs(fy - this.lastFwdY) < 0.0005 && Math.abs(fz - this.lastFwdZ) < 0.0005 &&
      Math.abs(p00 - this.lastP00) < 0.001 && Math.abs(p11 - this.lastP11) < 0.001
    ) {
      return;
    }

    this.lastCamX = cx; this.lastCamY = cy; this.lastCamZ = cz;
    this.lastFwdX = fx; this.lastFwdY = fy; this.lastFwdZ = fz;
    this.lastP00 = p00; this.lastP11 = p11;
    this.builtVersion = this.version;
    this.revision++;

    const vi = cam.matrixWorldInverse.elements;
    this.v0 = vi[0]; this.v1 = vi[1]; this.v2 = vi[2];
    this.v4 = vi[4]; this.v5 = vi[5]; this.v6 = vi[6];
    this.v8 = vi[8]; this.v9 = vi[9]; this.v10 = vi[10];
    this.v12 = vi[12]; this.v13 = vi[13]; this.v14 = vi[14];
    this.p00 = p00; this.p11 = p11;
    this.sp00 = p00 * 0.5 * W; this.sp11 = p11 * 0.5 * H;

    this.l0.fill(INF);
    this.rasterTerrain(cx, cz, mw[0], mw[2], fx, fz);
    this.rasterBuildings(cx, cy, cz, fx, fz);
    this.rasterWalls(cx, cy, cz, fx, fz);
    this.buildPyramid();
    this.active = true;
  }

  private rasterTerrain(cx: number, cz: number, rx: number, rz: number, fx: number, fz: number) {
    const g = this.grid;
    if (!g) return;
    const { coreData, coreN, coreHalf, coreInvCell, coarseData, coarseN, coarseHalf, coarseInvCell, bores } = g;
    const coreMax = coreN - 1, coarseMax = coarseN - 1, hasBores = bores.length > 0;
    const buf = this.l0, invP00 = 1 / this.p00, sp11 = this.sp11, halfH = H * 0.5;
    const v1 = this.v1, v5 = this.v5, v9 = this.v9, v13 = this.v13;
    const v2 = this.v2, v6 = this.v6, v10 = this.v10, v14 = this.v14;

    for (let c2 = 0; c2 < W; c2 += 2) {
      const nx = ((c2 + 1.0) / W) * 2 - 1;
      const sx = nx * invP00;
      let ux = fx + rx * sx, uz = fz + rz * sx;
      const ul = Math.hypot(ux, uz);
      if (ul < 1e-4) continue;
      ux /= ul; uz /= ul;

      let highestY = -1;
      for (let s = 0; s < TERRAIN_STEPS; s++) {
        const d = _dist[s];
        const wx = cx + ux * d, wz = cz + uz * d;
        let wy: number;
        if (hasBores) {
          let inBore = false;
          for (let b = 0; b < bores.length; b++) {
            const br = bores[b], bdx = wx - br.x, bdz = wz - br.z;
            if (bdx * bdx + bdz * bdz < br.r2) { inBore = true; break; }
          }
          if (inBore) continue;
        }
        if (wx >= -coreHalf && wx <= coreHalf && wz >= -coreHalf && wz <= coreHalf) {
          let gi = ((wx + coreHalf) * coreInvCell) | 0;
          let gj = ((wz + coreHalf) * coreInvCell) | 0;
          if (gi < 0) gi = 0; else if (gi > coreMax) gi = coreMax;
          if (gj < 0) gj = 0; else if (gj > coreMax) gj = coreMax;
          wy = coreData[gj * coreN + gi] - 1.0;
        } else {
          let gi = ((wx + coarseHalf) * coarseInvCell) | 0;
          let gj = ((wz + coarseHalf) * coarseInvCell) | 0;
          if (gi < 0) gi = 0; else if (gi > coarseMax) gi = coarseMax;
          if (gj < 0) gj = 0; else if (gj > coarseMax) gj = coarseMax;
          wy = coarseData[gj * coarseN + gi] - 2.0;
        }
        const vz = -(v2 * wx + v6 * wy + v10 * wz + v14);
        if (vz <= 1.5) continue;
        const vy = v1 * wx + v5 * wy + v9 * wz + v13;
        const py = Math.floor(vy * sp11 / vz + halfH - 0.5);
        if (py <= highestY) continue;
        const yEnd = py < H ? py : H - 1;
        const zFar = vz + _step[s] * 0.65 + 2.5;
        for (let y = highestY + 1 > 0 ? highestY + 1 : 0; y <= yEnd; y++) {
          const idx = y * W + c2;
          if (zFar < buf[idx]) buf[idx] = zFar;
          if (zFar < buf[idx + 1]) buf[idx + 1] = zFar;
        }
        highestY = yEnd;
        if (highestY >= H - 1) break;
      }
    }
  }

  private rasterBuildings(cx: number, cy: number, cz: number, fx: number, fz: number) {
    const boxes = this.boxes, n = boxes.length;
    if (!n) return;
    let count = 0;
    const maxN = this.nearIdx.length, idxArr = this.nearIdx, d2Arr = this.nearD2;
    const maxR2 = 420 * 420;

    for (let i = 0; i < n; i++) {
      const b = boxes[i];
      if (!b.alive) continue;
      const dx = b.cx - cx, dz = b.cz - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 > maxR2) continue;
      if (dx * fx + dz * fz < -b.r) continue;
      if (d2 < (b.r + 3.0) * (b.r + 3.0) && cy >= b.y0 - 1 && cy <= b.y1 + 2) continue;

      if (count < maxN) {
        idxArr[count] = i;
        d2Arr[count] = d2;
        count++;
      } else {
        let worst = 0;
        for (let k = 1; k < maxN; k++) if (d2Arr[k] > d2Arr[worst]) worst = k;
        if (d2 < d2Arr[worst]) { idxArr[worst] = i; d2Arr[worst] = d2; }
      }
    }

    for (let i = 0; i < count; i++) {
      const b = boxes[idxArr[i]];
      const x0 = b.cx - b.ax - b.bx, z0 = b.cz - b.az - b.bz;
      const x1 = b.cx + b.ax - b.bx, z1 = b.cz + b.az - b.bz;
      const x2 = b.cx + b.ax + b.bx, z2 = b.cz + b.az + b.bz;
      const x3 = b.cx - b.ax + b.bx, z3 = b.cz - b.az + b.bz;
      const dx = cx - b.cx, dz = cz - b.cz;
      const dotA = dx * b.ax + dz * b.az, aa = b.ax * b.ax + b.az * b.az;
      const dotB = dx * b.bx + dz * b.bz, bb = b.bx * b.bx + b.bz * b.bz;
      if (dotB < -bb) this.rasterWall(x0, z0, x1, z1, b.y0, b.y1);
      else if (dotB > bb) this.rasterWall(x2, z2, x3, z3, b.y0, b.y1);
      if (dotA > aa) this.rasterWall(x1, z1, x2, z2, b.y0, b.y1);
      else if (dotA < -aa) this.rasterWall(x3, z3, x0, z0, b.y0, b.y1);
    }
  }

  private rasterWalls(cx: number, cy: number, cz: number, fx: number, fz: number) {
    const walls = this.walls, n = walls.length;
    if (!n) return;
    let count = 0;
    const maxN = this.nearWallIdx.length, idxArr = this.nearWallIdx, d2Arr = this.nearWallD2;
    const maxR2 = 380 * 380;

    for (let i = 0; i < n; i++) {
      const w = walls[i];
      if (!w.alive) continue;
      const dx = w.cx - cx, dz = w.cz - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 > maxR2) continue;
      if (dx * fx + dz * fz < -w.r) continue;
      if (d2 < (w.r + 3.0) * (w.r + 3.0) && cy >= w.y0 - 1 && cy <= w.y1 + 2) {
        const vx = w.bx - w.ax, vz = w.bz - w.az, vl2 = vx * vx + vz * vz;
        const t = vl2 > 1e-6 ? Math.max(0, Math.min(1, ((cx - w.ax) * vx + (cz - w.az) * vz) / vl2)) : 0;
        const px = w.ax + vx * t - cx, pz = w.az + vz * t - cz;
        if (px * px + pz * pz < 6.25) continue;
      }

      if (count < maxN) {
        idxArr[count] = i;
        d2Arr[count] = d2;
        count++;
      } else {
        let worst = 0;
        for (let k = 1; k < maxN; k++) if (d2Arr[k] > d2Arr[worst]) worst = k;
        if (d2 < d2Arr[worst]) { idxArr[worst] = i; d2Arr[worst] = d2; }
      }
    }

    for (let i = 0; i < count; i++) {
      const w = walls[idxArr[i]];
      this.rasterWall(w.ax, w.az, w.bx, w.bz, w.y0, w.y1);
    }
  }

  private rasterWall(ax: number, az: number, bx: number, bz: number, y0: number, y1: number) {
    const v0 = this.v0, v1 = this.v1, v2 = this.v2;
    const v4 = this.v4, v5 = this.v5, v6 = this.v6;
    const v8 = this.v8, v9 = this.v9, v10 = this.v10;
    const v12 = this.v12, v13 = this.v13, v14 = this.v14;
    const sp00 = this.sp00, sp11 = this.sp11, halfW = W * 0.5, halfH = H * 0.5;

    const za0 = -(v2 * ax + v6 * y0 + v10 * az + v14);
    const za1 = -(v2 * ax + v6 * y1 + v10 * az + v14);
    const zb0 = -(v2 * bx + v6 * y0 + v10 * bz + v14);
    const zb1 = -(v2 * bx + v6 * y1 + v10 * bz + v14);
    if (za0 <= 2 || za1 <= 2 || zb0 <= 2 || zb1 <= 2) return;

    const xa0 = (v0 * ax + v4 * y0 + v8 * az + v12) * sp00 / za0 + halfW;
    const ya0 = (v1 * ax + v5 * y0 + v9 * az + v13) * sp11 / za0 + halfH;
    const xa1 = (v0 * ax + v4 * y1 + v8 * az + v12) * sp00 / za1 + halfW;
    const ya1 = (v1 * ax + v5 * y1 + v9 * az + v13) * sp11 / za1 + halfH;
    const xb0 = (v0 * bx + v4 * y0 + v8 * bz + v12) * sp00 / zb0 + halfW;
    const yb0 = (v1 * bx + v5 * y0 + v9 * bz + v13) * sp11 / zb0 + halfH;
    const xb1 = (v0 * bx + v4 * y1 + v8 * bz + v12) * sp00 / zb1 + halfW;
    const yb1 = (v1 * bx + v5 * y1 + v9 * bz + v13) * sp11 / zb1 + halfH;

    let lbx: number, lby: number, rbx: number, rby: number;
    let ltx: number, lty: number, rtx: number, rty: number;
    if (xa0 <= xb0) {
      lbx = xa0; lby = ya0; rbx = xb0; rby = yb0;
      ltx = xa1; lty = ya1; rtx = xb1; rty = yb1;
    } else {
      lbx = xb0; lby = yb0; rbx = xa0; rby = ya0;
      ltx = xb1; lty = yb1; rtx = xa1; rty = ya1;
    }
    const leftX = Math.max(lbx, ltx), rightX = Math.min(rbx, rtx);
    const ix0 = Math.max(0, Math.ceil(leftX + 0.25));
    const ix1 = Math.min(W - 1, Math.floor(rightX - 0.25));
    if (ix0 > ix1) return;

    const spanB = rbx - lbx, spanT = rtx - ltx;
    if (spanB < 1 || spanT < 1) return;
    const invB = 1 / spanB, invT = 1 / spanT;
    const zMax = Math.max(za0, za1, zb0, zb1) + 1.0;
    const buf = this.l0;

    for (let x = ix0; x <= ix1; x++) {
      const px = x + 0.5;
      const botY = lby + (rby - lby) * ((px - lbx) * invB);
      const topY = lty + (rty - lty) * ((px - ltx) * invT);
      const iy0 = Math.max(0, Math.ceil(botY + 0.25));
      const iy1 = Math.min(H - 1, Math.floor(topY - 0.25));
      for (let y = iy0; y <= iy1; y++) {
        const idx = y * W + x;
        if (zMax < buf[idx]) buf[idx] = zMax;
      }
    }
  }

  private buildPyramid() {
    this.down(this.l0, W, H, this.l1, L1W, L1H);
    this.down(this.l1, L1W, L1H, this.l2, L2W, L2H);
    this.down(this.l2, L2W, L2H, this.l3, L3W, L3H);
    this.down(this.l3, L3W, L3H, this.l4, L4W, L4H);
  }

  private down(src: Float32Array, sw: number, sh: number, dst: Float32Array, dw: number, dh: number) {
    for (let y = 0; y < dh; y++) {
      const sy0 = y * 2, sy1 = sy0 + 1 < sh ? sy0 + 1 : sh - 1;
      const r0 = sy0 * sw, r1 = sy1 * sw, dr = y * dw;
      for (let x = 0; x < dw; x++) {
        const sx0 = x * 2, sx1 = sx0 + 1 < sw ? sx0 + 1 : sw - 1;
        const a = src[r0 + sx0], b = src[r0 + sx1], c = src[r1 + sx0], d = src[r1 + sx1];
        const m1 = a > b ? a : b, m2 = c > d ? c : d;
        dst[dr + x] = m1 > m2 ? m1 : m2;
      }
    }
  }

  private testRect(x0: number, x1: number, y0: number, y1: number, zMin: number): boolean {
    if (x0 > x1 || y0 > y1) return false;
    const span = (x1 - x0) > (y1 - y0) ? (x1 - x0) : (y1 - y0);
    const lvl = span >= 16 ? 4 : span >= 8 ? 3 : span >= 4 ? 2 : span >= 2 ? 1 : 0;

    const buf = this.levels[lvl], lw = this.ws[lvl], lh = this.hs[lvl];
    const lx0 = x0 >> lvl, lx1 = Math.min(lw - 1, x1 >> lvl);
    const ly0 = y0 >> lvl, ly1 = Math.min(lh - 1, y1 >> lvl);
    let maxZ = 0;
    for (let ly = ly0; ly <= ly1; ly++) {
      const row = ly * lw;
      for (let lx = lx0; lx <= lx1; lx++) {
        const d = buf[row + lx];
        if (d > maxZ) maxZ = d;
      }
    }
    if (zMin > maxZ) {
      this.culled++;
      return true;
    }
    return false;
  }

  isHidden(x: number, y: number, z: number, r: number): boolean {
    if (!this.active) return false;
    const vz = -(this.v2 * x + this.v6 * y + this.v10 * z + this.v14);
    const zMin = vz - r;
    if (zMin <= 10) return false;

    const invZ = 1 / vz, invZMin = 1 / zMin;
    const scx = (this.v0 * x + this.v4 * y + this.v8 * z + this.v12) * this.sp00 * invZ + W * 0.5;
    const scy = (this.v1 * x + this.v5 * y + this.v9 * z + this.v13) * this.sp11 * invZ + H * 0.5;
    const radX = r * this.sp00 * invZMin + 1.0;
    const radY = r * this.sp11 * invZMin + 1.0;

    let x0 = Math.floor(scx - radX); if (x0 < 0) x0 = 0;
    let x1 = Math.floor(scx + radX); if (x1 >= W) x1 = W - 1;
    let y0 = Math.floor(scy - radY); if (y0 < 0) y0 = 0;
    let y1 = Math.floor(scy + radY); if (y1 >= H) y1 = H - 1;
    return this.testRect(x0, x1, y0, y1, zMin);
  }

  isBoxHidden(minX: number, minY: number, minZ: number, maxX: number, maxY: number, maxZ: number): boolean {
    if (!this.active) return false;
    const v0 = this.v0, v1 = this.v1, v2 = this.v2;
    const v4 = this.v4, v5 = this.v5, v6 = this.v6;
    const v8 = this.v8, v9 = this.v9, v10 = this.v10;
    const v12 = this.v12, v13 = this.v13, v14 = this.v14;
    const sp00 = this.sp00, sp11 = this.sp11, halfW = W * 0.5, halfH = H * 0.5;

    let zMin = INF, sx0 = W, sx1 = -1, sy0 = H, sy1 = -1;
    for (let c = 0; c < 8; c++) {
      const px = (c & 1) ? maxX : minX;
      const py = (c & 2) ? maxY : minY;
      const pz = (c & 4) ? maxZ : minZ;
      const vz = -(v2 * px + v6 * py + v10 * pz + v14);
      if (vz <= 6) return false;
      if (vz < zMin) zMin = vz;
      const invZ = 1 / vz;
      const sx = (v0 * px + v4 * py + v8 * pz + v12) * sp00 * invZ + halfW;
      const sy = (v1 * px + v5 * py + v9 * pz + v13) * sp11 * invZ + halfH;
      if (sx < sx0) sx0 = sx;
      if (sx > sx1) sx1 = sx;
      if (sy < sy0) sy0 = sy;
      if (sy > sy1) sy1 = sy;
    }
    const x0 = Math.max(0, Math.floor(sx0 - 1));
    const x1 = Math.min(W - 1, Math.floor(sx1 + 1));
    const y0 = Math.max(0, Math.floor(sy0 - 1));
    const y1 = Math.min(H - 1, Math.floor(sy1 + 1));
    return this.testRect(x0, x1, y0, y1, zMin);
  }
}

export const occlusion = new Occluder();
