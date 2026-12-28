import { lerp } from '../../../core/math.ts';
import type { V3 } from '../../../core/types/ids.ts';
import type { BuildingShape, Opening, Wall } from '../../../world/structures/types.ts';
import { KIT, type Piece } from './kit.ts';
import { unit, type Shell } from './shell.ts';
import { WALL_LOOK, linear, surf, type Slot, type Surf, type WallLook } from './surfaces.ts';
import { dice, type P2 } from './torn.ts';

export interface Pic { p: Piece; slot: Slot; cut?: boolean; flip?: boolean; part?: readonly [number, number, number, number]; run?: number; }
const REPEAT = 4.8;
const PAPERS = [0xb9c0a4, 0xd2a896, 0xa3b4c2, 0xdcc48c, 0xd8d0bc].map((c) => linear(c).map((v) => v * 1.75) as [number, number, number]);

export function onWall(w: Wall, s: number, y: number, d: number): V3 {
  const e = d + w.lean * y, m = w.length / 2, t = w.bend ? m + (s - m) * (1 - (2 * e * Math.tan(w.bend / 2)) / w.length) : s;
  return [w.o[0] + w.u[0] * t - w.n[0] * e, y, w.o[1] + w.u[1] * t - w.n[1] * e];
}
export function outward(w: Wall, s: number, k = 1): V3 {
  if (!w.bend) return [w.n[0] * k, 0, w.n[1] * k];
  const a = (s / w.length - 0.5) * w.bend * 0.999, c = Math.cos(a), e = Math.sin(a);
  return [(w.n[0] * c + w.u[0] * e) * k, 0, (w.n[1] * c + w.u[1] * e) * k];
}
export function depthOf(w: Wall): number { return Math.min(0.12, w.thick * 0.4); }
export function lookAt(w: Wall, q: Opening) { return WALL_LOOK[q.y0 > w.levels[1] - 0.1 ? w.upper : w.look]; }
export function roomOf(shape: BuildingShape, w: Wall, look: WallLook, y: number) {
  const floor = w.levels.reduce((a, l) => (l < y + 0.1 ? Math.max(a, l) : a), w.levels[0]);
  return { floor, inside: look.inside.layer === 'wallpaper' ? { ...look.inside, c: PAPERS[Math.floor(dice(shape.half[0], w.wing, floor)() * PAPERS.length)] } : look.inside };
}
export function picture(f: Pic): { sf: Surf; uv: (x: number, y: number) => P2 } {
  const [layer, , , u0, v0, u1, v1] = KIT[f.p], [a0, b0, a1, b1] = f.part ?? [0, 0, 1, 1];
  return { sf: surf(layer, { slot: f.slot, kit: f.cut ? 'cut' : 'on' }), uv: (x, y) => [f.run === undefined ? lerp(u0, u1, lerp(f.flip ? a1 : a0, f.flip ? a0 : a1, x)) : (f.run + x) / REPEAT, lerp(v0, v1, lerp(b0, b1, y))] };
}

export class Face {
  private readonly k: Shell;
  private readonly soft: boolean;
  constructor(k: Shell, soft = false) { this.k = k; this.soft = soft; }
  card(w: Wall, f: Pic, s0: number, s1: number, y0: number, y1: number, d: number, o: { ao?: number; back?: boolean; room?: P2 } = {}): void {
    const c: P2[] = [[s0, y0], [s1, y0], [s1, y1], [s0, y1]], q = o.back ? c.reverse() : c, z = o.back ? -1 : 1, { sf, uv } = picture(f);
    this.k.poly(q.map(([s, y]) => onWall(w, s, y, d)), sf, { face: outward(w, w.length / 2, z), n: w.bend ? q.map(([s]) => outward(w, s, z)) : undefined, ao: o.ao, uv: q.map(([s, y]) => uv(f.run === undefined ? (s - s0) / (s1 - s0) : s, (y - y0) / (y1 - y0))), room: o.room && q.map(([s, y]) => [s - o.room![0], y - o.room![1]]) });
  }
  private worn(w: Wall, s0: number, s1: number, y0: number, y1: number, proud: number, s: Surf, back: number, front: Pic | undefined, ends: number, flat: boolean) {
    const b = Math.min(0.022, proud * 0.6, (y1 - y0) * 0.25, (s1 - s0) * 0.25), b0 = ends & 1 ? b : 0, b1 = ends & 2 ? b : 0, by = flat ? 0 : b, n: V3 = [w.n[0], 0, w.n[1]], u: V3 = [w.u[0], 0, w.u[1]], pic = front && picture(front), sf = pic?.sf ?? s;
    const at = (x: number, y: number, d: number): V3 => onWall(w, x, y, d), uv = (x: number, y: number): P2 => (pic ? pic.uv(front!.run === undefined ? (x - s0) / (s1 - s0) : x, 0.04 + (0.92 * (y - y0)) / (y1 - y0)) : s1 - s0 > y1 - y0 ? [y, x] : [x, y]);
    const q: P2[] = [[s0 + b0, y0 + by], [s1 - b1, y0 + by], [s1 - b1, y1 - by], [s0 + b0, y1 - by]], r: P2[] = [[s0, y0], [s1, y0], [s1, y1], [s0, y1]], lip = b - proud;
    this.k.poly(q.map(([x, y]) => at(x, y, -proud)), sf, { face: n, uv: q.map(([x, y]) => uv(x, y)) });
    for (const [i, on] of [!flat, (ends & 2) > 0, !flat, (ends & 1) > 0].entries()) {
      if (!on) continue;
      const j = (i + 1) % 4, side: V3 = i % 2 ? [u[0] * (2 - i), 0, u[2] * (2 - i)] : [0, i - 1, 0], m = unit([n[0] + side[0], side[1], n[2] + side[2]]), ao = i ? 1 : 0.6;
      this.k.poly([at(...q[i]!, -proud), at(...q[j]!, -proud), at(...r[j]!, lip), at(...r[i]!, lip)], sf, { face: m, n: [n, n, m, m], uv: [uv(...q[i]!), uv(...q[j]!), uv(...r[j]!), uv(...r[i]!)], ao });
      this.k.poly([at(...r[i]!, lip), at(...r[j]!, lip), at(...r[j]!, back), at(...r[i]!, back)], s, { face: side, along: i % 2 ? undefined : u, ao });
    }
  }
  strip(w: Wall, s0: number, s1: number, y0: number, y1: number, proud: number, s: Surf, back = 0, o: { front?: Pic; ends?: number; flat?: boolean } = {}) {
    const a = (x: number, y: number, d: number): V3 => onWall(w, x, y, d), n: V3 = [w.n[0], 0, w.n[1]], u: V3 = [w.u[0], 0, w.u[1]], k = this.k, uv = (p: readonly (readonly [number, number])[]) => p, sn = w.bend ? [outward(w, s0), outward(w, s1), outward(w, s1), outward(w, s0)] : undefined, long = s1 - s0 > y1 - y0, ends = o.ends ?? 3;
    if (this.soft && !w.bend && proud > 0.015) { this.worn(w, s0, s1, y0, y1, proud, s, back, o.front, ends, o.flat ?? false); return; }
    if (o.front) this.card(w, o.front, s0, s1, y0, y1, -proud); else k.poly([a(s0, y0, -proud), a(s1, y0, -proud), a(s1, y1, -proud), a(s0, y1, -proud)], s, { face: n, n: sn, along: long ? u : undefined });
    if (!o.flat) {
      k.poly([a(s0, y1, -proud), a(s1, y1, -proud), a(s1, y1, back), a(s0, y1, back)], s, { face: [0, 1, 0], along: long ? u : undefined, uv: uv([[s0, 0], [s1, 0], [s1, proud], [s0, proud]]) });
      k.poly([a(s0, y0, -proud), a(s1, y0, -proud), a(s1, y0, back), a(s0, y0, back)], s, { face: [0, -1, 0], along: long ? u : undefined, ao: 0.6, uv: uv([[s0, 0], [s1, 0], [s1, proud], [s0, proud]]) });
    }
    if (ends & 1) k.poly([a(s0, y0, -proud), a(s0, y1, -proud), a(s0, y1, back), a(s0, y0, back)], s, { face: [-u[0], 0, -u[2]] });
    if (ends & 2) k.poly([a(s1, y0, -proud), a(s1, y1, -proud), a(s1, y1, back), a(s1, y0, back)], s, { face: u });
  }
  edge(w: Wall, a: P2, b: P2, T: number, s: Surf, ao: number, d0 = 0, spall?: readonly number[]): void {
    const dir = unit([(b[1] - a[1]) * w.u[0], -(b[0] - a[0]), (b[1] - a[1]) * w.u[1]]);
    this.k.poly([onWall(w, a[0], a[1], d0), onWall(w, b[0], b[1], d0), onWall(w, b[0], b[1], T), onWall(w, a[0], a[1], T)], s, { face: dir, ao, spall, uv: [[a[0] + a[1], d0], [b[0] + b[1], d0], [b[0] + b[1], T], [a[0] + a[1], T]] });
  }
}
