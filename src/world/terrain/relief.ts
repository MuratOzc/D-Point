import { Rng } from '../../core/math.ts';
import { erode, slump } from './erosion.ts';
import { FAR, bspline, clamp, grid, len, lerp, smooth, type Grid, type Pt } from './grid.ts';
import { Noise, NoiseTile } from './noise.ts';
import { PAVEMENT, ROADS, ROAD_KERB, ROAD_LINES, ROAD_RAILS, type Plan, type Road, type Span } from '../design/plan.ts';
import type { MapDesign } from '../design/recipe.ts';

type Tick = () => Promise<void>;
const MID = 8;
const chord = (a: Pt, b: Pt, z: number, r: number) => { const d = Math.max(0, z - Math.max(a.z, b.z), Math.min(a.z, b.z) - z); return Math.sqrt(Math.max(0, r * r - d * d)) + 1e-3; };

export class Terrain {
  readonly plan: Plan;
  readonly water: number;
  readonly g: Grid;
  readonly core: Float32Array;
  readonly coarse = new Float32Array(FAR.n * FAR.n);
  readonly roadMap: Uint8Array;
  readonly tag: Uint8Array;
  readonly trod = new Map<number, number>();
  private readonly D: MapDesign;
  private readonly rng: Rng;
  private readonly bumps: Noise;
  constructor(plan: Plan, design: MapDesign, water: number) {
    this.plan = plan;
    this.D = design;
    this.water = water;
    this.g = grid(plan.size.core, plan.size.cell);
    this.core = new Float32Array(this.g.n * this.g.n);
    this.roadMap = new Uint8Array(this.g.n * this.g.n * 4);
    this.tag = new Uint8Array(this.g.n * this.g.n);
    this.rng = new Rng(plan.seed * 31 + 5);
    this.bumps = new Noise(plan.seed * 29 + 11);
  }
  async build(tick: Tick, progress: (f: number) => void) {
    await this.buildCoarse(tick);
    progress(0.42);
    await tick();
    const mid = this.buildMid();
    progress(0.55);
    await tick();
    this.buildCore(mid);
    this.D.sculpt?.(this);
    progress(0.64);
    await tick();
    for (const order of [0, 1, 2]) this.carve(this.plan.roads.filter((q) => ROADS[q.kind].order === order));
    this.stampRoads();
    this.D.finish?.(this);
    progress(0.7);
    await tick();
  }
  private async buildCoarse(tick: Tick) {
    const { n, cell, half } = FAR, h = this.coarse, E = this.D.erosion ?? {}, far = this.D.far;
    const c = n >> 1, inner = Math.floor((this.g.half + 384) / cell), near = 258;
    for (let j = 0; j < n; j++) {
      const z = j * cell - half, row = Math.abs(j - c) > near;
      for (let i = 0; i < n; i++) if ((!(i & 1) && !(j & 1)) || !(row || Math.abs(i - c) > near)) h[j * n + i] = this.D.relief(i * cell - half, z);
      if (j % 256 === 255) await tick();
    }
    for (let j = 0; j < n; j += 2) for (let i = 1, row = Math.abs(j - c) > near; i < n; i += 2) if (row || Math.abs(i - c) > near) h[j * n + i] = (h[j * n + i - 1] + h[j * n + i + 1]) / 2;
    for (let j = 1; j < n; j += 2) for (let i = 0, row = Math.abs(j - c) > near; i < n; i++) if (row || Math.abs(i - c) > near) h[j * n + i] = (h[(j - 1) * n + i] + h[(j + 1) * n + i]) / 2;
    const low = Math.max(this.water, 0) + 30;
    erode(h, n, cell, E.far ?? 130000, this.rng, (i, j) => (Math.abs(i - c) < inner && Math.abs(j - c) < inner ? 0 : h[j * n + i] < low ? 0.25 : 1), (E.strength ?? 1) * 0.85);
    slump(h, n, cell, E.talusFar ?? 0.95, 3);
    if (far) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = far(i * cell - half, j * cell - half, h[j * n + i]);
  }
  private buildMid(): { h: Float32Array; g: Grid } {
    const g = grid(this.g.half + 32, MID), n = g.n, h = new Float32Array(n * n), E = this.D.erosion ?? {}, rough = this.D.rough ?? 1, no = this.bumps;
    for (let j = 0; j < n; j++) {
      const z = j * MID - g.half;
      for (let i = 0; i < n; i++) {
        const x = i * MID - g.half;
        h[j * n + i] = this.D.relief(x, z) + (rough ? rough * (1.5 * no.n(x / 74, z / 74) + 0.8 * no.n(x / 39 + 80, z / 39)) : 0);
      }
    }
    erode(h, n, MID, E.near ?? Math.round((n * n) / 3.4), this.rng, () => 1, (E.strength ?? 1) * 0.5);
    slump(h, n, MID, E.talusNear ?? 0.62, 3);
    const e0 = this.g.half - 226, e1 = this.g.half - 8;
    for (let j = 0; j < n; j++) {
      const z = j * MID - g.half;
      for (let i = 0; i < n; i++) {
        const x = i * MID - g.half, k = smooth(e0, e1, Math.max(Math.abs(x), Math.abs(z)));
        if (k > 0) h[j * n + i] = lerp(h[j * n + i], bspline(this.coarse, FAR, x, z), k);
      }
    }
    return { h, g };
  }
  private buildCore(mid: { h: Float32Array; g: Grid }) {
    const { n, cell, half } = this.g, h = this.core, m = mid.h, mn = mid.g.n, r = MID / cell, off = 32 / cell, w: number[][] = [];
    for (let k = 0; k < r; k++) {
      const t = k / r, t2 = t * t, t3 = t2 * t;
      w.push([-0.5 * t3 + t2 - 0.5 * t, 1.5 * t3 - 2.5 * t2 + 1, -1.5 * t3 + 2 * t2 + 0.5 * t, 0.5 * t3 - 0.5 * t2]);
    }
    const rows = new Float32Array(n * mn);
    for (let j = 0; j < mn; j++) {
      for (let i = 0; i < n; i++) {
        const g = i + off, c = (g / r) | 0, k = w[g % r], o = j * mn + c;
        rows[j * n + i] = k[0] * m[o - 1] + k[1] * m[o] + k[2] * m[o + 1] + k[3] * m[o + 2];
      }
    }
    const tile = new NoiseTile(this.bumps, 16 * cell, 4, 0.52), rough = this.D.rough ?? 1, near = this.D.near, e0 = half - 116, e1 = half - 4;
    for (let j = 0; j < n; j++) {
      const g = j + off, c = (g / r) | 0, k = w[g % r], a = (c - 1) * n, b = c * n, d = b + n, e = d + n, z = j * cell - half, kz = 1 - smooth(e0, e1, Math.abs(z));
      for (let i = 0; i < n; i++) {
        const x = i * cell - half, fade = kz * (1 - smooth(e0, e1, Math.abs(x)));
        let y = k[0] * rows[a + i] + k[1] * rows[b + i] + k[2] * rows[d + i] + k[3] * rows[e + i];
        if (rough) y += rough * fade * (0.26 * tile.at(i, j) + 0.2 * tile.at((j * 3 + 91) >> 1, (i * 3 + 17) >> 1));
        h[j * n + i] = near ? near(x, z, y, fade, tile.at(i * 2, j * 2)) : y;
      }
    }
  }
  at(x: number, z: number) {
    const { n, cell, half } = this.g, fx = clamp((x + half) / cell, 0, n - 1.001), fz = clamp((z + half) / cell, 0, n - 1.001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = j * n + i, d = this.core;
    return (d[o] * (1 - u) + d[o + 1] * u) * (1 - v) + (d[o + n] * (1 - u) + d[o + n + 1] * u) * v;
  }
  height(x: number, z: number) { return Math.abs(x) < this.g.half && Math.abs(z) < this.g.half ? this.at(x, z) : bspline(this.coarse, FAR, x, z); }
  slope(x: number, z: number, e = 2) { return len(this.at(x + e, z) - this.at(x - e, z), this.at(x, z + e) - this.at(x, z - e)) / (2 * e); }
  cell(x: number, z: number) {
    const { n, cell, half } = this.g, i = Math.round((x + half) / cell), j = Math.round((z + half) / cell);
    return i < 0 || j < 0 || i >= n || j >= n ? -1 : j * n + i;
  }
  edge(x: number, z: number) {
    const c = this.cell(x, z);
    return c < 0 ? 12 : this.roadMap[c * 4 + 1] / 16 - 4;
  }
  box(x0: number, z0: number, x1: number, z1: number, f: (x: number, z: number, y: number, o: number) => number) {
    const { n, cell, half } = this.g, i0 = Math.max(0, Math.ceil((x0 + half) / cell)), i1 = Math.min(n - 1, Math.floor((x1 + half) / cell)), j0 = Math.max(0, Math.ceil((z0 + half) / cell)), j1 = Math.min(n - 1, Math.floor((z1 + half) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const o = j * n + i; this.core[o] = f(i * cell - half, j * cell - half, this.core[o], o); }
  }
  disc(x: number, z: number, r: number, f: (y: number, d: number, px: number, pz: number, o: number) => number) {
    this.box(x - r, z - r, x + r, z + r, (px, pz, y, o) => {
      const d = len(px - x, pz - z);
      return d <= r ? f(y, d, px, pz, o) : y;
    });
  }
  rect(x: number, z: number, yaw: number, hx: number, hz: number, soft: number, f: (y: number, out: number, u: number, v: number, o: number) => number) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    this.disc(x, z, len(hx, hz) + soft, (y, _d, px, pz, o) => {
      const dx = px - x, dz = pz - z, u = dx * c - dz * s, v = dx * s + dz * c, out = len(Math.max(0, Math.abs(u) - hx), Math.max(0, Math.abs(v) - hz));
      return out <= soft ? f(y, out, u, v, o) : y;
    });
  }
  along(pts: readonly Pt[], r: number, f: (y: number, d: number, side: number, s: number, o: number) => number) {
    const best = new Map<number, [number, number, number]>();
    let run = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], ex = b.x - a.x, ez = b.z - a.z, l = len(ex, ez);
      if (l < 1e-6) continue;
      this.box(Math.min(a.x, b.x) - r, Math.min(a.z, b.z) - r, Math.max(a.x, b.x) + r, Math.max(a.z, b.z) + r, (x, z, y, o) => {
        const t = clamp(((x - a.x) * ex + (z - a.z) * ez) / (l * l), 0, 1), qx = x - a.x - ex * t, qz = z - a.z - ez * t, d = len(qx, qz), e = best.get(o);
        if (d <= r && (!e || d < e[0])) best.set(o, [d, qz * ex - qx * ez >= 0 ? 1 : -1, run + l * t]);
        return y;
      });
      run += l;
    }
    for (const [o, [d, side, s]] of best) this.core[o] = f(this.core[o], d, side, s, o);
  }
  level(x: number, z: number, r0: number, r1: number, k: number) {
    let s = 0, n = 0, sx = 0, sz = 0, xx = 0;
    this.disc(x, z, r0 * 1.2, (h, _d, px, pz) => {
      const dx = px - x, dz = pz - z;
      s += h; n++; sx += h * dx; sz += h * dz; xx += dx * dx;
      return h;
    });
    const mean = Math.max(s / n, this.water + 3.4), gx = clamp(sx / xx, -0.025, 0.025), gz = clamp(sz / xx, -0.025, 0.025), shore = this.D.shore;
    this.disc(x, z, r1, (h, d, px, pz) => lerp(h, mean + gx * (px - x) + gz * (pz - z), k * (1 - smooth(r0, r1, d)) * (shore ? smooth(10, 40, shore(px, pz)) : 1)));
  }
  pad(x: number, z: number, yaw: number, hx: number, hz: number, soft: number, y = this.at(x, z)) {
    this.rect(x, z, yaw, hx, hz, soft, (h, out, _u, _v, o) => lerp(h, y, (1 - smooth(0.6, soft, out)) * smooth(0, 3, this.roadMap[o * 4 + 1] / 16 - 4)));
  }
  trench(pts: readonly Pt[], width: number, depth: number, berm = 0.6) {
    const w = Math.max(width / 2, this.g.cell * 0.6), wall = Math.max(0.9, this.g.cell * 0.9);
    this.along(pts, w + wall + 4, (y, d, _side, _s, o) => {
      const k = smooth(0.6, 3, this.roadMap[o * 4 + 1] / 16 - 4);
      return y + k * (-depth * (1 - smooth(w, w + wall, d)) + berm * smooth(w + wall * 0.7, w + wall + 0.8, d) * (1 - smooth(w + wall + 1.2, w + wall + 4, d)));
    });
  }
  pit(x: number, z: number, yaw: number, hx: number, hz: number, depth: number, bank = 0.9) {
    const base = this.at(x, z), back = hx + depth * 6, rise = depth + this.at(x - Math.cos(yaw) * back, z + Math.sin(yaw) * back) - base, run = Math.max(6, depth * 6, rise * 5);
    this.rect(x, z, yaw, hx + run, hz + 5, 1, (y, _out, u, v) => {
      const back = u < -hx ? (-hx - u) / run : 0, side = Math.max(0, Math.abs(v) - hz), front = Math.max(0, u - hx), out = len(side, front);
      const floor = lerp(base - depth, y, smooth(0, 1, back)), inside = 1 - smooth(0, 1.8, out);
      const rim = bank * smooth(0.8, 2.4, out) * (1 - smooth(3, 5, out)) * (1 - smooth(0, 0.5, back));
      return lerp(y, Math.min(floor, y), inside) + rim;
    });
  }
  private inSpan(s: Span, x: number, z: number) { return Math.abs((x - s.x) * Math.cos(s.yaw) - (z - s.z) * Math.sin(s.yaw)) - s.length / 2; }
  private sheets: readonly [Float32Array, Float32Array, Float32Array] | null = null;
  scratch() {
    const n = this.g.n ** 2;
    return (this.sheets ??= [new Float32Array(n), new Float32Array(n), new Float32Array(n)]);
  }
  release() { this.sheets = null; }
  private carve(roads: Road[]) {
    if (!roads.length) return;
    const { n, cell, half } = this.g, [num, den, max] = this.scratch(), from = new Int32Array(n).fill(n), to = new Int32Array(n).fill(-1);
    num.fill(0); den.fill(0); max.fill(0);
    const hit = (v: number) => (v + half) / cell;
    for (const r of roads) {
      const pts = r.pts, count = pts.length, hs = new Float64Array(count), pin = new Uint8Array(count), spec = ROADS[r.kind];
      for (let i = 0; i < count; i++) {
        const p = pts[i], o = this.cell(p.x, p.z);
        hs[i] = this.height(p.x, p.z);
        if (o >= 0 && this.roadMap[o * 4 + 2] > 0) pin[i] = 1;
        if (r.ford !== undefined) hs[i] = Math.max(hs[i], this.water - r.ford);
        for (const s of r.over ?? []) if (this.inSpan(s, p.x, p.z) < 3 && len(p.x - s.x, p.z - s.z) < s.length / 2 + 4) { hs[i] = s.deckY; pin[i] = 1; }
      }
      const tmp = new Float64Array(count), passes = r.ford !== undefined ? 6 : spec.smooth;
      for (let k = 0; k < passes; k++) {
        for (let i = 0; i < count; i++) tmp[i] = pin[i] || i === 0 || i === count - 1 ? hs[i] : (hs[i - 1] + 2 * hs[i] + hs[i + 1]) / 4;
        hs.set(tmp);
      }
      for (let k = 0; k < 90; k++) {
        let bad = false;
        for (let i = 0; i < count - 1; i++) {
          const g = spec.grade * len(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z), d = hs[i + 1] - hs[i];
          if (Math.abs(d) <= g + 0.02) continue;
          bad = true;
          const e = (Math.abs(d) - g) * 0.5 * Math.sign(d);
          if (!pin[i]) hs[i] += pin[i + 1] ? 2 * e : e;
          if (!pin[i + 1]) hs[i + 1] -= pin[i] ? 2 * e : e;
        }
        if (!bad) break;
      }
      const inner = r.width / 2 + 0.8 + (r.kerb ? PAVEMENT : 0), R = inner + spec.soft;
      for (let i = 0; i < count - 1; i++) {
        const a = pts[i], b = pts[i + 1], ex = b.x - a.x, ez = b.z - a.z, ll = ex * ex + ez * ez;
        if (ll < 1e-6) continue;
        const sink = r.sink ? r.sink((i + 0.5) / count) : 0;
        const j0 = Math.max(0, Math.ceil(hit(Math.min(a.z, b.z) - R))), j1 = Math.min(n - 1, Math.floor(hit(Math.max(a.z, b.z) + R)));
        for (let j = j0; j <= j1; j++) {
          const z = j * cell - half, w = chord(a, b, z, R), i0 = Math.max(0, Math.ceil(hit(Math.min(a.x, b.x) - w))), i1 = Math.min(n - 1, Math.floor(hit(Math.max(a.x, b.x) + w)));
          if (i0 < from[j]) from[j] = i0;
          if (i1 > to[j]) to[j] = i1;
          for (let q = i0; q <= i1; q++) {
            const x = q * cell - half, t = clamp(((x - a.x) * ex + (z - a.z) * ez) / ll, 0, 1);
            const d = len(x - a.x - ex * t, z - a.z - ez * t);
            if (d > R || r.over?.some((s) => this.inSpan(s, x, z) < -7)) continue;
            const w = 1 - smooth(inner, R, d), o = j * n + q, k = w * w * w * w + 1e-5;
            num[o] += k * (hs[i] + (hs[i + 1] - hs[i]) * t - sink);
            den[o] += k;
            if (w > max[o]) max[o] = w;
          }
        }
      }
    }
    for (let j = 0; j < n; j++) for (let o = j * n + from[j]; o <= j * n + to[j]; o++) if (max[o] > 0) this.core[o] = lerp(this.core[o], num[o] / den[o], max[o]);
    for (const r of roads) for (const p of r.pts) { const o = this.cell(p.x, p.z); if (o >= 0) this.roadMap[o * 4 + 2] = 1; }
  }
  private stampRoads() {
    const { n, cell, half } = this.g, m = this.roadMap, [edge] = this.scratch();
    edge.fill(1e6);
    new Uint32Array(m.buffer, m.byteOffset, n * n).fill(new Uint32Array(Uint8Array.of(128, 255, 0, 0).buffer)[0]);
    for (const r of this.plan.roads) {
      const R = r.width / 2 + 12, cls = (ROADS[r.kind].id << 4) | (r.kerb ? ROAD_KERB : 0) | (r.rails ? ROAD_RAILS : 0) | (r.lines ? ROAD_LINES : 0);
      for (let i = 0; i < r.pts.length - 1; i++) {
        const a = r.pts[i], b = r.pts[i + 1], ex = b.x - a.x, ez = b.z - a.z, ll = ex * ex + ez * ez;
        if (ll < 1e-6) continue;
        const j0 = Math.max(0, Math.ceil((Math.min(a.z, b.z) - R + half) / cell)), j1 = Math.min(n - 1, Math.floor((Math.max(a.z, b.z) + R + half) / cell));
        for (let j = j0; j <= j1; j++) {
          const z = j * cell - half, w = chord(a, b, z, R), i0 = Math.max(0, Math.ceil((Math.min(a.x, b.x) - w + half) / cell)), i1 = Math.min(n - 1, Math.floor((Math.max(a.x, b.x) + w + half) / cell));
          for (let q = i0; q <= i1; q++) {
            const x = q * cell - half, t = clamp(((x - a.x) * ex + (z - a.z) * ez) / ll, 0, 1);
            const d = len(x - a.x - ex * t, z - a.z - ez * t), e = d - r.width / 2, o = j * n + q;
            if (e > 12 || e >= edge[o] || r.over?.some((s) => this.inSpan(s, x, z) < -1)) continue;
            edge[o] = e;
            const side = (x - a.x) * ez - (z - a.z) * ex, lat = side >= 0 ? d : -d;
            m[o * 4] = clamp(Math.round(128 + lat * 15.9), 0, 255);
            m[o * 4 + 1] = clamp(Math.round((e + 4) * 16), 0, 255);
            m[o * 4 + 2] = cls;
          }
        }
      }
    }
    for (let o = 0; o < n * n; o++) if (m[o * 4 + 2] & ROAD_KERB && edge[o] > 0) this.core[o] += 0.12 * smooth(0, cell, edge[o]) * (1 - smooth(PAVEMENT, PAVEMENT + 2, edge[o]));
  }
}
