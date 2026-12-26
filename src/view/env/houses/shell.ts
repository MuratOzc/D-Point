import { clamp } from '../../../core/math.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { SLOTS, layerOf, metalOf, type Surf } from './surfaces.ts';

export const NONE = 0xffff, LOST = 0xfffe;
export const SOLID = 0, CUT = 1, GHOST = 2, WHOLE = 3, INDOORS = 4;

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const unit = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export interface Packed { position: Float32Array; normal: Int8Array; uv: Float32Array; aDat: Uint8Array; aTint: Uint8Array; aCell: Uint16Array; index: Uint32Array; }

const BULKY_M = 0.1;
const LID = 0.95;
export function layered(p: Packed): { veil: number; bulk: number; outer: number; sound: number } {
  const { index, position: at, normal, aCell } = p, out: [number[], number[], number[], number[], number[]] = [[], [], [], [], []];
  for (let i = 0; i < index.length; i += 3) {
    const v0 = index[i], [a, b, c] = [v0 * 3, index[i + 1] * 3, index[i + 2] * 3] as const, mode = aCell[v0 * 4 + 2], side = (v: number, w: number): V3 => [at[w]! - at[v]!, at[w + 1]! - at[v + 1]!, at[w + 2]! - at[v + 2]!];
    const u = side(a, b), v = side(a, c), across = Math.hypot(...cross(u, v)) / Math.max(1e-6, Math.hypot(...u), Math.hypot(...v), Math.hypot(...side(b, c)));
    const [nx, ny, nz] = [normal[v0 * 4]! / 127, normal[v0 * 4 + 1]! / 127, normal[v0 * 4 + 2] / 127], away = Math.abs(ny) > 0.35 ? ny < 0 : at[a]! * nx + at[a + 2]! * nz > 0;
    const bkt = mode === CUT || mode === GHOST ? 4 : mode === INDOORS || across < BULKY_M ? 3 : ny > LID ? 2 : away ? 0 : 1;
    out[bkt].push(v0, index[i + 1]!, index[i + 2]!);
  }
  let n = 0;
  const [veil, bulk, outer, sound] = out.map((l) => { index.set(l, n); return n += l.length; }) as [number, number, number, number, number];
  return { veil, bulk, outer, sound };
}

export function distantClean(p: Packed): number {
  const { index, position: at } = p, keep: number[] = [], drop: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const v0 = index[i]!, v1 = index[i + 1]!, v2 = index[i + 2]!;
    const a = v0 * 3, b = v1 * 3, c = v2 * 3;
    const ux = at[b]! - at[a]!, uy = at[b + 1]! - at[a + 1]!, uz = at[b + 2]! - at[a + 2]!;
    const vx = at[c]! - at[a]!, vy = at[c + 1]! - at[a + 1]!, vz = at[c + 2]! - at[a + 2]!;
    const wx = at[c]! - at[b]!, wy = at[c + 1]! - at[b + 1]!, wz = at[c + 2]! - at[b + 2]!;
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    const across = Math.hypot(cx, cy, cz) / Math.max(1e-6, Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(wx, wy, wz));
    if (across < 0.14) drop.push(v0, v1, v2); else keep.push(v0, v1, v2);
  }
  index.set(keep, 0);
  index.set(drop, keep.length);
  return keep.length;
}

export interface PolyOpts {
  uv?: readonly (readonly [number, number])[];
  face?: V3;
  n?: readonly V3[];
  spall?: readonly number[];
  ao?: number;
  along?: V3;
  room?: readonly (readonly [number, number])[];
}

export class Shell {
  private readonly pos: number[] = [];
  private readonly nrm: number[] = [];
  private readonly uvs: number[] = [];
  private readonly dat: number[] = [];
  private readonly tint: number[] = [];
  private readonly cell: number[] = [];
  private readonly idx: number[] = [];
  own = NONE;
  nbr = NONE;
  mode = SOLID;
  private low = NONE;
  get verts(): number { return this.pos.length / 3; }
  get tris(): number { return this.idx.length / 3; }
  pen(own: number, mode = SOLID, nbr = NONE, low = NONE) { this.own = own; this.mode = mode; this.nbr = nbr; this.low = low; return this; }
  vert(p: V3, n: V3, u: number, v: number, s: Surf, ao: number, spall: number, room: readonly [number, number] = [0, 1.5]) {
    const i = this.pos.length / 3;
    this.pos.push(p[0], p[1], p[2]);
    this.nrm.push(Math.round(n[0] * 127), Math.round(n[1] * 127), Math.round(n[2] * 127), 0);
    this.uvs.push(u, v);
    this.dat.push(layerOf(s.layer), Math.round(Math.max(0, Math.min(1, ao)) * 255), s.glass ? 210 : s.kit ? (s.kit === 'on' ? 220 : 225) : s.tri ? 255 : Math.round(metalOf(s.layer) * 200), layerOf(s.core));
    if (s.kit) this.tint.push(Math.round((clamp(room[0], -4, 4) + 4) * 31.875), Math.round(clamp(room[1], 0, 4) * 63.75), 0); else for (const c of s.c) this.tint.push(Math.round(Math.sqrt(Math.min(4, c)) * 127.5));
    this.tint.push(SLOTS.indexOf(s.slot));
    this.cell.push(this.own, this.nbr, this.mode, this.mode === INDOORS ? this.low : Math.round(spall * 1000));
    return i;
  }
  tri(a: number, b: number, c: number) { this.idx.push(a, b, c); }
  poly(pts: readonly V3[], s: Surf, o: PolyOpts = {}): void {
    let nx = 0, ny = 0, nz = 0;
    for (let i = 1; i < pts.length - 1; i++) { const c = cross(sub(pts[i], pts[0]), sub(pts[i + 1], pts[0])); nx += c[0]; ny += c[1]; nz += c[2]; }
    if (nx * nx + ny * ny + nz * nz < 1e-12) return;
    let n = unit([nx, ny, nz]);
    const back = o.face !== undefined && dot(n, o.face) < 0;
    if (back) n = [-n[0], -n[1], -n[2]];
    const first = this.verts, ao = o.ao ?? 1;
    let up = o.along ?? (Math.abs(n[1]) > 0.94 ? [0, 0, -1] : [0, 1, 0]);
    const k = dot(up, n);
    up = unit([up[0] - n[0] * k, up[1] - n[1] * k, up[2] - n[2] * k]);
    const side = cross(up, n);
    pts.forEach((p, i) => { const t = o.uv?.[i]; this.vert(p, o.n?.[i] ?? n, t ? t[0] : dot(p, side), t ? t[1] : dot(p, up), s, ao, o.spall?.[i] ?? 0, o.room?.[i]); });
    for (let i = 1; i < pts.length - 1; i++) if (back) this.idx.push(first, first + i + 1, first + i); else this.idx.push(first, first + i, first + i + 1);
  }
  band(a: readonly V3[], b: readonly V3[], s: Surf, o: { uv: readonly (readonly [number, number])[]; face: V3; n?: readonly V3[]; spall?: boolean; ao?: number }): void {
    const first = this.verts, c = a.length, all = [...a, ...b], f = unit(o.face);
    all.forEach((p, i) => { this.vert(p, o.n?.[i] ?? f, o.uv[i][0], o.uv[i][1], s, o.ao ?? 1, o.spall && i < c ? 1 : 0); });
    const put = (i: number, j: number, k: number): void => { const d = dot(cross(sub(all[j], all[i]), sub(all[k], all[i])), f); if (Math.abs(d) > 1e-6) this.idx.push(first + i, first + (d > 0 ? j : k), first + (d > 0 ? k : j)); };
    for (let i = 0; i < c - 1; i++) { put(i, i + 1, c + i + 1); put(i, c + i + 1, c + i); }
  }
  beam(a: V3, b: V3, w: number, h: number, up: V3, s: Surf, o: { ao?: number; caps?: boolean; open?: 'top' | 'bottom' } = {}): void {
    const x = unit(sub(b, a)), z = unit(cross(x, up)), y = cross(z, x), q = (p: V3, i: number, j: number): V3 => [p[0] + (y[0] * h * j + z[0] * w * i) / 2, p[1] + (y[1] * h * j + z[1] * w * i) / 2, p[2] + (y[2] * h * j + z[2] * w * i) / 2], ao = o.ao ?? 1, n = (v: V3, k: number): V3 => [v[0] * k, v[1] * k, v[2] * k];
    this.poly([q(a, 1, -1), q(b, 1, -1), q(b, 1, 1), q(a, 1, 1)], s, { face: z, along: x, ao });
    this.poly([q(a, -1, -1), q(b, -1, -1), q(b, -1, 1), q(a, -1, 1)], s, { face: n(z, -1), along: x, ao });
    if (o.open !== 'top') this.poly([q(a, -1, 1), q(b, -1, 1), q(b, 1, 1), q(a, 1, 1)], s, { face: y, along: x, ao });
    if (o.open !== 'bottom') this.poly([q(a, -1, -1), q(b, -1, -1), q(b, 1, -1), q(a, 1, -1)], s, { face: n(y, -1), along: x, ao: ao * 0.7 });
    if (o.caps === false) return;
    this.poly([q(a, -1, -1), q(a, 1, -1), q(a, 1, 1), q(a, -1, 1)], s, { face: n(x, -1), ao });
    this.poly([q(b, -1, -1), q(b, 1, -1), q(b, 1, 1), q(b, -1, 1)], s, { face: x, ao });
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, yaw: number, s: Surf, o: { ao?: number; foot?: boolean; taper?: number } = {}) {
    const c = Math.cos(yaw), e = Math.sin(yaw), t = 1 - (o.taper ?? 0), p = (i: number, j: number, k: number): V3 => { const m = j ? t : 1, lx = (i * w * m) / 2, lz = (k * d * m) / 2; return [x + lx * c + lz * e, y + j * h, z - lx * e + lz * c]; }, ao = o.ao ?? 1;
    for (const [i, k] of [[0, 1], [1, 0], [0, -1], [-1, 0]] as const) {
      const a = p(i || -k, 0, k || i), b = p(i || k, 0, k || -i), t0 = p(i || k, 1, k || -i), t1 = p(i || -k, 1, k || i);
      this.poly([a, b, t0, t1], s, { face: [i * c + k * e, 0, -i * e + k * c], ao });
    }
    this.poly([p(-1, 1, -1), p(1, 1, -1), p(1, 1, 1), p(-1, 1, 1)], s, { face: [0, 1, 0], along: [-e, 0, -c], ao });
    if (o.foot) this.poly([p(-1, 0, -1), p(1, 0, -1), p(1, 0, 1), p(-1, 0, 1)], s, { face: [0, -1, 0], ao: ao * 0.6 });
  }
  lathe(x: number, z: number, rings: readonly (readonly [number, number])[], sides: number, s: Surf, o: { ao?: number; lid?: boolean } = {}) {
    const first = this.verts, ao = o.ao ?? 1;
    let v = 0;
    rings.forEach(([y, r], j) => {
      const a = rings[Math.max(0, j - 1)], b = rings[Math.min(rings.length - 1, j + 1)], dl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, up = (a[1] - b[1]) / dl, out = (b[0] - a[0]) / dl;
      if (j) v += Math.hypot(y - rings[j - 1][0], r - rings[j - 1][1]);
      for (let i = 0; i <= sides; i++) { const g = (i / sides) * Math.PI * 2, c = Math.sin(g), d = Math.cos(g); this.vert([x + c * r, y, z + d * r], unit([c * out, up, d * out]), g * rings[0][1], v, s, ao, 0); }
    });
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < sides; i++) { const a = first + j * (sides + 1) + i, b = a + sides + 1; this.idx.push(a, a + 1, b + 1, a, b + 1, b); }
    const [y, r] = rings[rings.length - 1];
    if (o.lid !== false && r > 0.02) this.poly(Array.from({ length: sides }, (_, i) => { const g = (i / sides) * Math.PI * 2; return [x + Math.sin(g) * r, y, z + Math.cos(g) * r] as V3; }), s, { face: [0, 1, 0], ao });
  }
  pack(): Packed { return { position: new Float32Array(this.pos), normal: new Int8Array(this.nrm), uv: new Float32Array(this.uvs), aDat: new Uint8Array(this.dat), aTint: new Uint8Array(this.tint), aCell: new Uint16Array(this.cell), index: new Uint32Array(this.idx) }; }
}
