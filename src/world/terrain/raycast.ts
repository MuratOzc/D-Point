import { FAR, bspline, type Grid } from './grid.ts';

const SPAN = [4, 16, 64, 256] as const;
const EPS = 1e-5;

export class TerrainRay {
  private readonly h: Float32Array;
  private readonly c: Float32Array;
  private readonly n: number;
  private readonly size: number;
  private readonly half: number;
  private readonly dim: number[];
  private readonly mip: Float32Array[];
  private readonly far = new Float32Array(128 * 128);
  constructor(core: Float32Array, g: Grid, coarse: Float32Array) {
    this.h = core;
    this.c = coarse;
    this.n = g.n;
    this.size = g.cell;
    this.half = g.half;
    this.dim = SPAN.map((s) => Math.ceil((g.n - 1) / s));
    this.mip = this.dim.map((d) => new Float32Array(d * d));
    this.refresh(0, 0, g.n - 1, g.n - 1);
    for (let j = 0; j < 128; j++) {
      for (let i = 0; i < 128; i++) {
        let m = -Infinity;
        for (let b = Math.max(0, j * 8 - 1); b <= Math.min(FAR.n - 1, j * 8 + 10); b++) for (let a = Math.max(0, i * 8 - 1); a <= Math.min(FAR.n - 1, i * 8 + 10); a++) m = Math.max(m, coarse[b * FAR.n + a]);
        this.far[j * 128 + i] = m;
      }
    }
  }
  refresh(i0: number, j0: number, i1: number, j1: number) {
    const h = this.h, n = this.n, dim = this.dim;
    for (let l = 0; l < SPAN.length; l++) {
      const s = SPAN[l], d = dim[l], m = this.mip[l], sub = l > 0 ? this.mip[l - 1] : null, sd = l > 0 ? dim[l - 1] : 0;
      for (let bj = Math.max(0, Math.floor((j0 - 1) / s)); bj <= Math.min(d - 1, Math.floor(j1 / s)); bj++) {
        for (let bi = Math.max(0, Math.floor((i0 - 1) / s)); bi <= Math.min(d - 1, Math.floor(i1 / s)); bi++) {
          let v = -Infinity;
          if (sub) {
            for (let q = bj * 4; q < Math.min(sd, bj * 4 + 4); q++) for (let p = bi * 4; p < Math.min(sd, bi * 4 + 4); p++) { const t = sub[q * sd + p]; if (t > v) v = t; }
          } else {
            for (let q = bj * s; q <= Math.min(n - 1, bj * s + s); q++) for (let p = bi * s; p <= Math.min(n - 1, bi * s + s); p++) { const t = h[q * n + p]; if (t > v) v = t; }
          }
          m[bj * d + bi] = v;
        }
      }
    }
  }
  cast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number) {
    // Along a line of the grid such a trace of slant is lost beside the coordinates, and the ray would creep from cell to cell.
    if (Math.abs(dx) < 1e-9) dx = 0;
    if (Math.abs(dz) < 1e-9) dz = 0;
    const half = this.half;
    let a = 0, b = max;
    if (dx !== 0) {
      const p = (-half - ox) / dx, q = (half - ox) / dx;
      a = Math.max(a, Math.min(p, q));
      b = Math.min(b, Math.max(p, q));
    } else if (Math.abs(ox) > half) b = -1;
    if (dz !== 0) {
      const p = (-half - oz) / dz, q = (half - oz) / dz;
      a = Math.max(a, Math.min(p, q));
      b = Math.min(b, Math.max(p, q));
    } else if (Math.abs(oz) > half) b = -1;
    if (a >= b) return this.outer(ox, oy, oz, dx, dy, dz, 0, max);
    if (a > 0) {
      const t = this.outer(ox, oy, oz, dx, dy, dz, 0, a);
      if (t >= 0) return t;
    }
    const t = this.inner(ox, oy, oz, dx, dy, dz, a, b);
    return t >= 0 || b >= max ? t : this.outer(ox, oy, oz, dx, dy, dz, b, max);
  }
  private inner(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, t: number, end: number) {
    const half = this.half, size = this.size, dim = this.dim;
    let level = 2;
    const ix = dx !== 0 ? 1 / dx : 0, iz = dz !== 0 ? 1 / dz : 0;
    while (t < end) {
      const s = SPAN[level] * size, d = dim[level], tt = t + EPS;
      let i = Math.floor((ox + dx * tt + half) / s), j = Math.floor((oz + dz * tt + half) / s);
      if (i < 0) i = 0; else if (i >= d) i = d - 1;
      if (j < 0) j = 0; else if (j >= d) j = d - 1;
      let e = end;
      if (dx > 0) e = Math.min(e, ((i + 1) * s - half - ox) * ix); else if (dx < 0) e = Math.min(e, (i * s - half - ox) * ix);
      if (dz > 0) e = Math.min(e, ((j + 1) * s - half - oz) * iz); else if (dz < 0) e = Math.min(e, (j * s - half - oz) * iz);
      if (e < tt) e = tt;
      const low = Math.min(oy + dy * t, oy + dy * e);
      if (low > this.mip[level][j * d + i]) {
        t = e;
        if (level < 3) level++;
      } else if (level > 0) level--;
      else {
        const hit = this.cells(ox, oy, oz, dx, dy, dz, ix, iz, t, e);
        if (hit >= 0) return hit;
        t = e;
        level = 1;
      }
    }
    return -1;
  }
  private cells(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, ix: number, iz: number, t: number, end: number) {
    const h = this.h, n = this.n, half = this.half, size = this.size, inv = 1 / size;
    while (t < end) {
      const tt = t + EPS;
      let i = Math.floor((ox + dx * tt + half) * inv), j = Math.floor((oz + dz * tt + half) * inv);
      if (i < 0) i = 0; else if (i > n - 2) i = n - 2;
      if (j < 0) j = 0; else if (j > n - 2) j = n - 2;
      let e = end;
      if (dx > 0) e = Math.min(e, ((i + 1) * size - half - ox) * ix); else if (dx < 0) e = Math.min(e, (i * size - half - ox) * ix);
      if (dz > 0) e = Math.min(e, ((j + 1) * size - half - oz) * iz); else if (dz < 0) e = Math.min(e, (j * size - half - oz) * iz);
      if (e < tt) e = tt;
      const o = j * n + i, a = h[o], bx = h[o + 1] - a, bz = h[o + n] - a, k = h[o + n + 1] - a - bx - bz;
      const u0 = (ox + dx * t + half) * inv - i, v0 = (oz + dz * t + half) * inv - j, L = e - t, du = dx * inv * L, dv = dz * inv * L;
      const C = oy + dy * t - (a + bx * u0 + bz * v0 + k * u0 * v0);
      if (C <= 0) return t;
      const B = dy * L - (bx * du + bz * dv + k * (u0 * dv + v0 * du)), A = -k * du * dv;
      if (A + B + C <= 0 || (A > 0 && B < 0 && B * B >= 4 * A * C && -B < 2 * A)) {
        const D = Math.sqrt(Math.max(0, B * B - 4 * A * C)), q = Math.abs(A) < 1e-9 ? -C / B : (2 * C) / (-B + D);
        return t + L * (q < 0 ? 0 : q > 1 ? 1 : q);
      }
      t = e;
    }
    return -1;
  }
  private outer(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, t: number, end: number) {
    const H = (d: number) => oy + dy * d - bspline(this.c, FAR, ox + dx * d, oz + dz * d);
    const S = 8 * FAR.cell, ix = dx !== 0 ? 1 / dx : 0, iz = dz !== 0 ? 1 / dz : 0;
    if (H(t) <= 0) return t;
    while (t < end) {
      const tt = t + 1e-3, i = Math.min(127, Math.max(0, Math.floor((ox + dx * tt + FAR.half) / S))), j = Math.min(127, Math.max(0, Math.floor((oz + dz * tt + FAR.half) / S)));
      let e = end;
      if (dx > 0) e = Math.min(e, ((i + 1) * S - FAR.half - ox) * ix); else if (dx < 0) e = Math.min(e, (i * S - FAR.half - ox) * ix);
      if (dz > 0) e = Math.min(e, ((j + 1) * S - FAR.half - oz) * iz); else if (dz < 0) e = Math.min(e, (j * S - FAR.half - oz) * iz);
      if (e < tt) e = Math.min(end, t + S);
      if (Math.min(oy + dy * t, oy + dy * e) <= this.far[j * 128 + i]) {
        let p = t;
        while (p < e) {
          const gap = H(p), q = Math.min(e, p + Math.max(3, Math.min(40, gap * 0.8)));
          if (H(q) <= 0) {
            let a = p, b = q;
            for (let k = 0; k < 14; k++) { const m = (a + b) / 2; if (H(m) <= 0) b = m; else a = m; }
            return b;
          }
          p = q;
        }
      }
      t = Math.max(e, t + 1e-3);
    }
    return -1;
  }
}
