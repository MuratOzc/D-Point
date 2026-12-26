import { Matrix4, Vector3 } from 'three';
import type { MapProp, PropKind } from '../types.ts';
import type { V3 } from '../../core/types/ids.ts';
import { hyp } from '../terrain/grid.ts';
import { aboutFace, choose, fitRows, MODELS, standMatrix } from './models.ts';
import { boxPart, castSolid, part, solid, struck, type Part, type Solid } from './solid.ts';
import { solidsOf } from './solids.ts';

export interface Shape { solid: Solid; readonly to: Float64Array; from: Float64Array; box: Bounds; rounds?: Float64Array; }
export interface Bounds { x: number; z: number; hx: number; hz: number; y0: number; y1: number; }

const H = (p: MapProp) => 2 * p.half[1];
const SPANS: Partial<Record<PropKind, (p: MapProp) => Part[]>> = {
  viaduct(p) {
    const [hx, , hz] = p.half, h = H(p), out = [boxPart(-hx, h > 0.55 ? 0 : h - Math.min(0.42, h * 0.5), -hz, hx, h, hz)];
    for (const s of [1, -1]) {
      if (p.variant === 0) out.push(boxPart(-hx, h, s * (hz - 0.16) - 0.15, hx, h + 1.1, s * (hz - 0.16) + 0.15));
      if (p.variant === 1) for (const y of [0.55, 1.05]) out.push(boxPart(-hx, h + y - 0.03, s * (hz - 0.12) - 0.03, hx, h + y + 0.03, s * (hz - 0.12) + 0.03));
    }
    return out;
  },
  pillar(p) {
    const [hx, , hz] = p.half, h = H(p);
    if (p.variant !== 1) return [boxPart(-0.75 * hx, -1, -0.75 * hz, 0.75 * hx, h, 0.75 * hz), boxPart(-hx, h - 0.7, -hz, hx, h, hz), boxPart(-0.93 * hx, -0.2, -0.75 * hz - 0.2, 0.93 * hx, 0.6, 0.75 * hz + 0.2)];
    return [boxPart(-0.25, h - 0.6, -hz, 0.25, h, hz), ...[1, -1].flatMap((s) => [boxPart(-0.2, 0, s * (hz - 0.25) - 0.2, 0.2, h, s * (hz - 0.25) + 0.2), boxPart(-hx, -0.3, s * (hz - 0.25) - 0.5, hx, 0.9, s * (hz - 0.25) + 0.5)])];
  },
  pier(p) {
    const [hx, , hz] = p.half, h = H(p), r = p.variant === 1 ? 0.4 : 0.16, out = [boxPart(-hx, p.variant === 1 ? 0 : h - 0.12, -hz, hx, h, hz)];
    for (let x = -hx + 1; x < hx; x += 4) for (const s of [1, -1]) out.push(boxPart(x - r, -8, s * (hz - 0.3) - r, x + r, h, s * (hz - 0.3) + r));
    return out;
  },
  awning(p) {
    const [hx, , hz] = p.half, y = (t: number) => H(p) - 0.7 * (1 - t * t);
    return [-1, -0.5, 0, 0.5].map((t) => part(Float64Array.from([t, t + 0.5].flatMap((q) => [-0.03, 0.03].flatMap((d) => [-hz, hz].flatMap((z) => [q * (hx - 0.4), y(q) + d, z]))))));
  },
  sabat(p) { const [hx, , hz] = p.half; return [boxPart(-hx, -0.12, -hz, hx, H(p) + 0.3, hz)]; },
  gatearch(p) {
    const [hx, , hz] = p.half, h = H(p), open = hx - 0.95, spring = -1.7, crown = 1.5, n = 8, y = (t: number) => spring + (crown - spring) * Math.max(0, 1 - Math.abs(t) ** 2.3) ** 0.55, out: Part[] = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * 2 - 1, b = a + 2 / n; out.push(part(Float64Array.from([a, b].flatMap((t) => [y(t), h].flatMap((v) => [-hz, hz].flatMap((z) => [t * open, v, z])))))); }
    for (const s of [1, -1]) out.push(boxPart(Math.min(s * open, s * (hx + 0.05)), spring - 3.8, -hz, Math.max(s * open, s * (hx + 0.05)), h, hz), boxPart(-hx, h, s * (hz - 0.2) - 0.25, hx, h + 0.6, s * (hz - 0.2) + 0.25));
    return out;
  },
};
const spans = new Map<string, Solid>();
/** Corners of a drum: `raw`, `order` and `outline` below are sized for the slice of a prism with so many, and overflow without a word. */
const ROUND = 12, MID = 1.017;
function drum({ drum: lies, half: [hx, hy, hz] }: MapProp) {
  const up = lies === 'y', r = MID * (up ? Math.min(hx, hz) : hy);
  return [part(Float64Array.from(Array.from({ length: ROUND }, (_, i) => ((i + 0.5) / ROUND) * Math.PI * 2).flatMap((a) => [-1, 1].flatMap((e) => (up ? [Math.cos(a) * r, hy + e * hy, Math.sin(a) * r] : [e * hx, hy + Math.cos(a) * r, Math.sin(a) * r])))))];
}
function solidOf(p: MapProp): Solid | null {
  const make = p.drum ? drum : SPANS[p.kind];
  if (!make) return MODELS[p.kind] ? solidsOf(p.kind)[choose(p).v] ?? null : null;
  const key = `${p.kind},${p.half},${p.variant},${p.drum}`;
  let s = spans.get(key);
  if (!s) spans.set(key, (s = solid(make(p))));
  return s;
}

const m = new Matrix4(), back = new Matrix4(), size = new Vector3(), ONE: V3 = [1, 1, 1];
const rows = ({ elements: e }: Matrix4): Float64Array => Float64Array.of(e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]);
function around({ lo, hi }: Solid, f: Float64Array, yaw: number): Bounds {
  const c = Math.cos(yaw), k = Math.sin(yaw);
  let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < 8; i++) {
    const x = (i & 1 ? hi : lo)[0], y = (i & 2 ? hi : lo)[1], z = (i & 4 ? hi : lo)[2], wx = f[0] * x + f[1] * y + f[2] * z + f[3], wy = f[4] * x + f[5] * y + f[6] * z + f[7], wz = f[8] * x + f[9] * y + f[10] * z + f[11];
    const u = wx * c - wz * k, v = wx * k + wz * c;
    a0 = Math.min(a0, u); a1 = Math.max(a1, u); b0 = Math.min(b0, v); b1 = Math.max(b1, v); y0 = Math.min(y0, wy); y1 = Math.max(y1, wy);
  }
  const u = (a0 + a1) / 2, v = (b0 + b1) / 2;
  return { x: u * c + v * k, z: v * c - u * k, hx: (a1 - a0) / 2, hz: (b1 - b0) / 2, y0, y1 };
}
class Fitted implements Shape {
  readonly solid: Solid;
  readonly from: Float64Array;
  readonly box: Bounds;
  rounds?: Float64Array;
  private way: Float64Array | null = null;
  constructor(solid: Solid, from: Float64Array, box: Bounds) { this.solid = solid; this.from = from; this.box = box; }
  get to(): Float64Array {
    const f = this.from;
    return (this.way ??= rows(back.set(f[0], f[1], f[2], f[3], f[4], f[5], f[6], f[7], f[8], f[9], f[10], f[11], 0, 0, 0, 1).invert()));
  }
}
function placed(p: MapProp, row: Matrix4 | undefined): Shape | null {
  if (p.part && !p.drum) return null;
  const s = solidOf(p);
  if (!s) return null;
  if (!MODELS[p.kind]) standMatrix(p, ONE, 0, null, m);
  else {
    const { half, about } = choose(p), k: V3 = [p.half[0] / half[0], p.half[1] / half[1], p.half[2] / half[2]];
    if (row) { m.copy(row); if (about) m.multiply(back.makeRotationY(Math.PI)); m.scale(size.set(...k)); } else standMatrix(about ? aboutFace(p) : p, k, 0, null, m);
  }
  const from = rows(m);
  return new Fitted(s, from, around(s, from, p.yaw));
}
const known = new WeakMap<MapProp, Shape | null>();
export function fitShapes(props: readonly MapProp[]): void {
  const row = fitRows(props);
  for (const p of props) known.set(p, placed(p, row.get(p.id)));
}
export function shapeOf(p: MapProp): Shape | null {
  let s = known.get(p);
  if (s === undefined) known.set(p, (s = placed(p, undefined)));
  return s;
}

export function reshape(p: MapProp): void { known.delete(p); seen.delete(p); rails.delete(p); }
export function boundsOf(p: MapProp, out: Bounds): Bounds {
  const s = shapeOf(p);
  if (s) return Object.assign(out, s.box);
  const rise = Math.abs(p.slope ?? p.lean?.[1] ?? 0) * p.half[2] + Math.abs(p.lean?.[0] ?? 0) * p.half[0];
  out.x = p.x; out.z = p.z; out.hx = p.half[0]; out.hz = p.half[2]; out.y0 = p.y - rise; out.y1 = p.y + H(p) + rise;
  return out;
}

export const met = { nx: 0, ny: 0, nz: 0, out: 0 };
export function castShape(s: Shape, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number {
  const t = s.to;
  const d = castSolid(s.solid, t[0] * ox + t[1] * oy + t[2] * oz + t[3], t[4] * ox + t[5] * oy + t[6] * oz + t[7], t[8] * ox + t[9] * oy + t[10] * oz + t[11], t[0] * dx + t[1] * dy + t[2] * dz, t[4] * dx + t[5] * dy + t[6] * dz, t[8] * dx + t[9] * dy + t[10] * dz, max);
  if (d < 0) return -1;
  const f = s.solid.parts[struck.part].faces, a = f[struck.face], b = f[struck.face + 1], c = f[struck.face + 2], x = t[0] * a + t[4] * b + t[8] * c, y = t[1] * a + t[5] * b + t[9] * c, z = t[2] * a + t[6] * b + t[10] * c, l = 1 / Math.hypot(x, y, z);
  met.nx = x * l; met.ny = y * l; met.nz = z * l; met.out = struck.out;
  return d;
}

const _b: Bounds = { x: 0, z: 0, hx: 0, hz: 0, y0: 0, y1: 0 };
export function skinTo(p: MapProp, x: number, y: number, z: number): number {
  const s = shapeOf(p);
  if (!s) {
    const cs = Math.cos(p.yaw), sn = Math.sin(p.yaw), dx = x - p.x, dz = z - p.z, lx = dx * cs - dz * sn, lz = dx * sn + dz * cs, ly = y - p.y - p.half[1] - (p.slope ?? 0) * Math.min(p.half[2], Math.max(-p.half[2], lz));
    const a = Math.abs(lx) - p.half[0], b = Math.abs(ly) - p.half[1], c = Math.abs(lz) - p.half[2];
    return Math.max(a, b, c) < 0 ? Math.max(a, b, c) : Math.hypot(Math.max(0, a), Math.max(0, b), Math.max(0, c));
  }
  const t = s.to, f = s.from, kx = Math.hypot(f[0], f[4], f[8]), ky = Math.hypot(f[1], f[5], f[9]), kz = Math.hypot(f[2], f[6], f[10]);
  const a = t[0] * x + t[1] * y + t[2] * z + t[3], b = t[4] * x + t[5] * y + t[6] * z + t[7], c = t[8] * x + t[9] * y + t[10] * z + t[11];
  let best = Infinity;
  for (const { lo, hi, faces } of s.solid.parts) {
    let d = Math.hypot(kx * Math.max(lo[0] - a, 0, a - hi[0]), ky * Math.max(lo[1] - b, 0, b - hi[1]), kz * Math.max(lo[2] - c, 0, c - hi[2]));
    if (d === 0) { d = -Infinity; for (let i = 0; i < faces.length; i += 4) d = Math.max(d, (faces[i] * a + faces[i + 1] * b + faces[i + 2] * c - faces[i + 3]) / Math.hypot(faces[i] / kx, faces[i + 1] / ky, faces[i + 2] / kz)); }
    if (d < best) best = d;
  }
  return best;
}
export const gapTo = (p: MapProp, x: number, y: number, z: number): number => Math.max(0, skinTo(p, x, y, z));

export interface Outline { n: number; pts: Float64Array; }
const X = new Float64Array(2 * ROUND), Y = new Float64Array(2 * ROUND), Z = new Float64Array(2 * ROUND), raw = new Float64Array(4 * ROUND * (ROUND + 1)), order = new Int32Array(2 * ROUND * (ROUND + 1));
export const outline: Outline = { n: 0, pts: new Float64Array(4 * ROUND * (ROUND + 1)) };
export interface Band { px: number; py: number; pz: number; gx: number; gz: number; lo: number; hi: number; }
export function partNear(p: MapProp, index: number, x: number, z: number, r: number, y0: number, y1: number): boolean {
  const s = shapeOf(p);
  if (!s) return true;
  if (!s.rounds) {
    const f = s.from, out = (s.rounds = new Float64Array(s.solid.parts.length * 5));
    s.solid.parts.forEach(({ lo, hi }, i) => {
      const cx = (lo[0] + hi[0]) / 2, cy = (lo[1] + hi[1]) / 2, cz = (lo[2] + hi[2]) / 2, ex = (hi[0] - lo[0]) / 2, ey = (hi[1] - lo[1]) / 2, ez = (hi[2] - lo[2]) / 2, y = f[4] * cx + f[5] * cy + f[6] * cz + f[7], h = Math.abs(f[4]) * ex + Math.abs(f[5]) * ey + Math.abs(f[6]) * ez;
      const wide = (a: number) => Math.abs(f[a]) * ex + Math.abs(f[a + 1]) * ey + Math.abs(f[a + 2]) * ez;
      out.set([f[0] * cx + f[1] * cy + f[2] * cz + f[3], f[8] * cx + f[9] * cy + f[10] * cz + f[11], Math.hypot(wide(0), wide(8)), y - h, y + h], i * 5);
    });
  }
  const o = index * 5, q = s.rounds, reach = r + q[o + 2], dx = q[o] - x, dz = q[o + 1] - z;
  return dx * dx + dz * dz < reach * reach && q[o + 4] > y0 && q[o + 3] < y1;
}
export const partsOf = (p: MapProp): number => shapeOf(p)?.solid.parts.length ?? 1;
function boxSlice(p: MapProp, b: Band) {
  const c = Math.cos(p.yaw), k = Math.sin(p.yaw), rise = p.slope ?? p.lean?.[1] ?? 0, along = p.lean?.[0] ?? 0, o = outline.pts, tall = H(p);
  let over = 0, under = 0;
  for (let i = 0; i < 4; i++) {
    const u = i === 1 || i === 2 ? p.half[0] : -p.half[0], v = i > 1 ? p.half[2] : -p.half[2], x = p.x + u * c + v * k, z = p.z - u * k + v * c, y = p.y + rise * v + along * u - b.py - b.gx * (x - b.px) - b.gz * (z - b.pz);
    if (y >= b.hi) over++; else if (y + tall <= b.lo) under++;
    o[i * 2] = x; o[i * 2 + 1] = z;
  }
  outline.n = over || under ? 0 : 4;
  return over === 4 || under === 4 || over + under === 0;
}
export function sliceOf(p: MapProp, index: number, b: Band): boolean {
  const s = shapeOf(p);
  let n = 8;
  if (s) {
    const { pts } = s.solid.parts[index], f = s.from;
    n = pts.length / 3;
    for (let i = 0; i < n; i++) { const x = pts[i * 3], y = pts[i * 3 + 1], z = pts[i * 3 + 2]; X[i] = f[0] * x + f[1] * y + f[2] * z + f[3]; Y[i] = f[4] * x + f[5] * y + f[6] * z + f[7]; Z[i] = f[8] * x + f[9] * y + f[10] * z + f[11]; }
  } else {
    if (boxSlice(p, b)) return outline.n > 0;
    const c = Math.cos(p.yaw), k = Math.sin(p.yaw), rise = p.slope ?? p.lean?.[1] ?? 0, along = p.lean?.[0] ?? 0;
    for (let i = 0; i < 8; i++) { const u = i & 1 ? p.half[0] : -p.half[0], v = i & 4 ? p.half[2] : -p.half[2]; X[i] = p.x + u * c + v * k; Z[i] = p.z - u * k + v * c; Y[i] = p.y + (i & 2 ? H(p) : 0) + rise * v + along * u; }
  }
  let k = 0, low = Infinity, high = -Infinity;
  for (let i = 0; i < n; i++) { const h = (Y[i] = Y[i] - b.py - b.gx * (X[i] - b.px) - b.gz * (Z[i] - b.pz)); low = Math.min(low, h); high = Math.max(high, h); if (h >= b.lo && h <= b.hi) { raw[k++] = X[i]; raw[k++] = Z[i]; } }
  if (high <= b.lo || low >= b.hi) return false;
  for (const at of [b.lo, b.hi]) if (low < at && high > at) for (let i = 0; i < n; i++) if (Y[i] < at) for (let j = 0; j < n; j++) if (Y[j] > at) { const t = (at - Y[i]) / (Y[j] - Y[i]); raw[k++] = X[i] + (X[j] - X[i]) * t; raw[k++] = Z[i] + (Z[j] - Z[i]) * t; }
  return round(k / 2);
}
function round(n: number) {
  if (n < 3) return false;
  for (let i = 0; i < n; i++) {
    const x = raw[i * 2], z = raw[i * 2 + 1];
    let q = i;
    for (; q > 0; q--) { const o = order[q - 1], a = raw[o * 2]; if (a < x || (a === x && raw[o * 2 + 1] <= z)) break; order[q] = o; }
    order[q] = i;
  }
  const o = outline.pts;
  let k = 0;
  for (let pass = 0, from = 0; pass < 2; pass++, from = k) {
    for (let q = 0; q < n; q++) {
      const i = order[pass ? n - 1 - q : q], x = raw[i * 2], z = raw[i * 2 + 1];
      while (k >= from + 2 && (o[k * 2 - 2] - o[k * 2 - 4]) * (z - o[k * 2 - 3]) - (o[k * 2 - 1] - o[k * 2 - 3]) * (x - o[k * 2 - 4]) <= 1e-9) k--;
      o[k * 2] = x; o[k * 2 + 1] = z; k++;
    }
    k--;
  }
  outline.n = k;
  return k >= 3;
}
export interface Rail { e: Edges; x: number; z: number; r: number; }
const rails = new WeakMap<MapProp, Rail[]>();
export function railsOf(p: MapProp): readonly Rail[] {
  let out = rails.get(p);
  if (out) return out;
  rails.set(p, (out = []));
  const c = Math.cos(p.yaw), k = Math.sin(p.yaw), rise = p.slope ?? p.lean?.[1] ?? 0, along = p.lean?.[0] ?? 0;
  const b: Band = { px: p.x, py: p.y + 2 * p.half[1], pz: p.z, gx: rise * k + along * c, gz: rise * c - along * k, lo: 0.6, hi: 1.5 };
  for (let i = partsOf(p) - 1; i >= 0; i--) {
    if (!sliceOf(p, i, b)) continue;
    const { n, pts } = outline;
    let x = 0, z = 0, r = 0;
    for (let q = 0; q < n; q++) { x += pts[q * 2] / n; z += pts[q * 2 + 1] / n; }
    for (let q = 0; q < n; q++) r = Math.max(r, Math.hypot(pts[q * 2] - x, pts[q * 2 + 1] - z));
    out.push({ e: edges(), x, z, r });
  }
  return out;
}
export const topOf = (p: MapProp): number => boundsOf(p, _b).y1;

export type Edges = Float64Array;
const seen = new WeakMap<MapProp, readonly Edges[]>(), HULL_M: readonly [number, number] = [0.5, 3];
export function edgesOf(p: MapProp, ground: number): readonly Edges[] {
  let out = seen.get(p) as Edges[] | undefined;
  if (out) return out;
  seen.set(p, (out = []));
  const b: Band = { px: p.x, py: ground, pz: p.z, gx: 0, gz: 0, lo: p.part ? -1e4 : HULL_M[0], hi: p.part ? 1e4 : HULL_M[1] };
  for (let i = partsOf(p) - 1; i >= 0; i--) {
    if (!sliceOf(p, i, b)) continue;
    out.push(edges());
  }
  return out;
}
function edges(): Edges {
  const { n, pts } = outline;
  let c = 0;
  for (let k = 0; k < n; k++) {
    const j = ((k + 1) % n) * 2, x = pts[j] - pts[k * 2], z = pts[j + 1] - pts[k * 2 + 1], l = hyp(x, z);
    if (l > 1e-4) { raw[c++] = z / l; raw[c++] = -x / l; raw[c++] = (pts[j] * z - pts[j + 1] * x) / l; }
  }
  const out: number[] = [];
  for (let k = 0; k < c; k += 3) {
    const j = (k + 3) % c, ax = raw[k], az = raw[k + 1], dot = ax * raw[j] + az * raw[j + 1];
    out.push(ax, az, raw[k + 2]);
    if (dot > -0.01) continue;
    const half = Math.acos(Math.max(-1, dot)) / 2, x = ax * Math.cos(half) - az * Math.sin(half), z = ax * Math.sin(half) + az * Math.cos(half);
    let d = -Infinity;
    for (let q = 0; q < n; q++) d = Math.max(d, x * pts[q * 2] + z * pts[q * 2 + 1]);
    out.push(x, z, d);
  }
  return Float64Array.from(out);
}
