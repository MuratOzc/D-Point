import { FAR, clamp, grid, len, smooth, type Grid } from './grid.ts';
import { Noise } from './noise.ts';
import type { MapDesign } from '../design/recipe.ts';
import type { Terrain } from './relief.ts';

export const SPLAT_LAYERS = 5;
export const CROPS = ['none', 'wheat', 'stubble', 'beet', 'maize', 'sunflower', 'barley', 'lavender', 'reeds'] as const;
export const CROP_STEP = 28;
const BLADES = 2.4;
export interface Splat { n: number; cell: number; data: Uint8Array; }

export interface Cover {
  x: number; z: number; h: number;
  slope: number;
  edge: number; cls: number;
  tag: number;
  wood: number;
  shore: number;
  n1: number; n2: number; n3: number;

  dry: number; dirt: number; litter: number; mud: number;
  gravel: number; plough: number; crop: number; rock: number;
  sand: number; pave: number; ice: number;
  kind: number;
  tint: number;
  wet: number;
  grass: number;
}
export interface FarCover { x: number; z: number; h: number; slope: number; wood: number; tint: number; dry: number; rock: number; }

export class Ground {
  readonly splat: Splat;
  readonly noise: Noise;
  private readonly D: MapDesign;
  private readonly T: Terrain;
  private readonly fg: Grid;
  private readonly wood: Float32Array;
  constructor(T: Terrain, D: MapDesign) {
    this.T = T;
    this.D = D;
    const cell = T.plan.size.cover, n = (2 * T.g.half) / cell + 1;
    this.splat = { n, cell, data: new Uint8Array(n * n * 4 * SPLAT_LAYERS) };
    this.noise = new Noise(T.plan.seed * 53 + 29);
    this.fg = grid(T.g.half, 8);
    this.wood = new Float32Array(this.fg.n * this.fg.n);
    if (D.wood) for (let j = 0; j < this.fg.n; j++) for (let i = 0; i < this.fg.n; i++) this.wood[j * this.fg.n + i] = D.wood(i * 8 - T.g.half, j * 8 - T.g.half, T);
  }
  woodAt(x: number, z: number) {
    const { n, half } = this.fg, fx = clamp((x + half) / 8, 0, n - 1.001), fz = clamp((z + half) / 8, 0, n - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = j * n + i, g = this.wood;
    return (g[o] * (1 - u) + g[o + 1] * u) * (1 - v) + (g[o + n] * (1 - u) + g[o + n + 1] * u) * v;
  }
  woodFar(x: number, z: number, y: number, slope: number) { return this.D.woodFar?.(x, z, y, slope) ?? 0; }
  build() {
    const { D, T, noise: no } = this, { n, cell, data: d } = this.splat, G = T.g, N2 = n * n * 4, k = cell / G.cell, road = T.roadMap, core = T.core;
    const c: Cover = { x: 0, z: 0, h: 0, slope: 0, edge: 0, cls: 0, tag: 0, wood: 0, shore: 0, n1: 0, n2: 0, n3: 0, dry: 0, dirt: 0, litter: 0, mud: 0, gravel: 0, plough: 0, crop: 0, rock: 0, sand: 0, pave: 0, ice: 0, kind: 0, tint: 0, wet: 0, grass: -1 };
    const roofed = this.roofed(), rows = (m: ReadonlyMap<number, number>): Uint8Array => { const on = new Uint8Array(G.n); for (const o of m.keys()) on[Math.floor(o / G.n)] = 1; return on; }, trodden = rows(T.trod), under = rows(roofed);
    const put = (o: number, v: number) => { d[o] = v <= 0 ? 0 : v >= 1 ? 255 : v * 255; };
    for (let j = 0; j < n; j++) {
      const z = j * cell - G.half;
      for (let i = 0; i < n; i++) {
        const x = i * cell - G.half, o = (j * n + i) * 4, q = j * k * G.n + i * k;
        const x0 = i > 0 ? q - 1 : q, x1 = i < n - 1 ? q + 1 : q, z0 = j > 0 ? q - G.n : q, z1 = j < n - 1 ? q + G.n : q;
        c.x = x; c.z = z; c.h = core[q];
        c.slope = len(core[x1] - core[x0], core[z1] - core[z0]) / (2 * G.cell);
        c.edge = road[q * 4 + 1] / 16 - 4;
        c.cls = road[q * 4 + 2];
        c.tag = T.tag[q];
        c.wood = this.woodAt(x, z);
        c.shore = D.shore ? D.shore(x, z) : 1e4;
        c.n1 = no.n(x / 37, z / 37); c.n2 = no.n(x / 150 + 9, z / 150); c.n3 = no.n(x / 13, z / 13 + 70);
        c.wet = 1 - smooth(6, 90, c.shore);
        c.dry = clamp(0.32 + 0.5 * c.n2 + 0.3 * c.n1 + smooth(14, 44, c.h) * 0.45 - c.wet * 0.7, 0, 1);
        c.dirt = smooth(0.3, 0.55, c.slope + 0.1 * c.n3) * 0.75;
        if (c.cls && c.edge < 7) c.dirt = Math.max(c.dirt, (1 - smooth(0, c.cls >= 128 ? 3.2 : 1.8, c.edge + 1.4 * c.n3)) * 0.85);
        c.litter = smooth(0.12, 0.55, c.wood + 0.22 * c.n1);
        c.rock = smooth(0.66, 0.98, c.slope + 0.12 * c.n1 - c.wet * 0.5);
        c.mud = c.shore < 26 ? (1 - smooth(0.5, 1.9, c.h - T.water + 0.7 * c.n3)) * (1 - smooth(6, 16, c.shore)) : 0;
        c.gravel = c.plough = c.crop = c.sand = c.pave = c.ice = c.kind = 0;
        c.tint = 0.5 + 0.35 * c.n2;
        c.grass = -1;
        D.cover?.(c);
        const trod = trodden[j * k] ? T.trod.get(q) : undefined;
        if (trod) { c.dirt = Math.max(c.dirt, trod); c.crop = c.plough = 0; c.litter *= 1 - trod; c.sand *= 1 - trod; c.grass = Math.min(c.grass < 0 ? 1 : c.grass, 1 - trod); }
        if (c.cls) { const off = smooth(2.5, 4.5, c.edge); c.crop *= off; c.plough *= off; }
        const deck = under[j * k] ? roofed.get(q) : undefined;
        if (deck !== undefined && deck - Math.max(c.h, core[x0], core[x1], core[z0], core[z1]) < BLADES) { c.grass = c.crop = 0; c.dirt = Math.max(c.dirt, 0.9); }
        const bare = Math.max(c.dirt, c.gravel, c.plough, c.crop, c.rock, c.mud, c.sand, c.pave, c.ice, c.litter * 0.8);
        put(o, c.dry); put(o + 1, c.dirt); put(o + 2, c.litter); put(o + 3, c.mud);
        put(N2 + o, c.gravel); put(N2 + o + 1, c.plough); put(N2 + o + 2, c.crop); put(N2 + o + 3, c.rock);
        put(2 * N2 + o, c.tint); put(2 * N2 + o + 1, c.wet + 0.25 * c.n2); put(2 * N2 + o + 2, c.wood);
        put(2 * N2 + o + 3, c.h < T.water + 0.4 || (c.cls > 0 && c.edge < 0) ? 0 : c.grass >= 0 ? c.grass : 1 - bare * 1.25);
        put(4 * N2 + o, c.sand); put(4 * N2 + o + 1, c.pave); put(4 * N2 + o + 2, c.ice);
        d[4 * N2 + o + 3] = c.crop > 0 ? c.kind * CROP_STEP : 0;
      }
    }
    this.buildFar();
  }
  private roofed() {
    const { n, cell } = this.splat, G = this.T.g, k = cell / G.cell, out = new Map<number, number>();
    for (const s of this.T.plan.spans) {
      const cos = Math.cos(s.yaw), sin = Math.sin(s.yaw), l = s.length / 2 + cell, w = s.width / 2 + cell, rx = Math.abs(cos) * l + Math.abs(sin) * w, rz = Math.abs(sin) * l + Math.abs(cos) * w;
      for (let j = Math.max(0, Math.ceil((s.z - rz + G.half) / cell)); j <= Math.min(n - 1, (s.z + rz + G.half) / cell); j++) for (let i = Math.max(0, Math.ceil((s.x - rx + G.half) / cell)); i <= Math.min(n - 1, (s.x + rx + G.half) / cell); i++) {
        const x = i * cell - G.half - s.x, z = j * cell - G.half - s.z, q = j * k * G.n + i * k;
        if (Math.abs(x * cos - z * sin) < l && Math.abs(x * sin + z * cos) < w) out.set(q, Math.min(out.get(q) ?? Infinity, s.deckY));
      }
    }
    return out;
  }
  private buildFar() {
    const { D, T, noise: no } = this, { n, data: d } = this.splat, base = 3 * n * n * 4, s = (FAR.n - 1) / (n - 1), h = T.coarse;
    const c: FarCover = { x: 0, z: 0, h: 0, slope: 0, wood: 0, tint: 0, dry: 0, rock: 0 };
    for (let j = 0; j < n; j++) {
      const cj = clamp(Math.round(j * s), 1, FAR.n - 2);
      for (let i = 0; i < n; i++) {
        const ci = clamp(Math.round(i * s), 1, FAR.n - 2), q = cj * FAR.n + ci, o = base + (j * n + i) * 4;
        c.x = i * s * FAR.cell - FAR.half;
        c.z = j * s * FAR.cell - FAR.half;
        c.h = h[q];
        c.slope = len(h[q + 1] - h[q - 1], h[q + FAR.n] - h[q - FAR.n]) / (2 * FAR.cell);
        c.wood = Math.abs(c.x) < T.g.half && Math.abs(c.z) < T.g.half ? this.woodAt(c.x, c.z) : this.woodFar(c.x, c.z, c.h, c.slope);
        c.tint = 0.5;
        c.dry = clamp(0.4 + 0.45 * no.n(c.x / 700, c.z / 700) + smooth(300, 700, c.h) * 0.6, 0, 1);
        c.rock = smooth(0.62, 0.95, c.slope + smooth(620, 1000, c.h) * 0.35);
        D.coverFar?.(c);
        d[o] = clamp(c.wood, 0, 1) * 255;
        d[o + 1] = clamp(c.tint, 0, 1) * 255;
        d[o + 2] = clamp(c.dry, 0, 1) * 255;
        d[o + 3] = clamp(c.rock, 0, 1) * 255;
      }
    }
  }
}
