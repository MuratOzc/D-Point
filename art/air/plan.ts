import { foilAt, foilPoint, secAt, secPoint, type Body, type Foil } from '../../src/content/air/lines.ts';
import { bodyNormal, ringAngle } from '../../src/view/vehicles/air/build.ts';

export type Kind = 'seam' | 'bare' | 'rivets' | 'hatch' | 'gap';
export interface Line { surf: string; kind: Kind; one: boolean; pts: number[][]; }
type Opts = { kind?: Kind; one?: boolean };
const range = (a: number, b: number, n: number): number[] => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

export class Plan {
  readonly lines: Line[] = [];
  body(surf: string, b: Body) {
    const at = (z: number, s: number): number[] => { const q = secAt(b, z), p = secPoint(q, ringAngle(q, s < 0 ? s + 4 : s)); return [...p, ...bodyNormal(b, q, p)]; };
    const put = (pts: number[][], o: Opts = {}): void => { this.lines.push({ surf, kind: o.kind ?? 'seam', one: o.one ?? false, pts }); };
    const me = {
      ring: (z: number, s0 = -1, s1 = 1, o?: Opts) => { put(range(s0, s1, Math.max(3, Math.ceil(Math.abs(s1 - s0) * 14))).map((s) => at(z, s)), o); return me; },
      rings: (zs: number[], s0 = -1, s1 = 1, o?: Opts) => { for (const z of zs) me.ring(z, s0, s1, o); return me; },
      long: (s: number, z0: number, z1: number, o?: Opts) => { put(range(z0, z1, Math.max(3, Math.ceil(Math.abs(z1 - z0) / 0.18))).map((z) => at(z, s)), o); return me; },
      longs: (ss: number[], z0: number, z1: number, o?: Opts) => { for (const s of ss) me.long(s, z0, z1, o); return me; },
      path: (zs: [number, number][], o?: Opts) => { put(zs.slice(1).flatMap((q, i) => range(0, 1, 8).slice(i ? 1 : 0).map((k) => at(zs[i]![0] + (q[0] - zs[i]![0]) * k, zs[i]![1] + (q[1] - zs[i]![1]) * k))), o); return me; },
      hatch: (z0: number, z1: number, s0: number, s1: number, o: Opts = {}) => me.path([[z0, s0], [z0, s1], [z1, s1], [z1, s0], [z0, s0]], { kind: 'hatch', ...o }),
      round: (z: number, s: number, r: number, o: Opts = {}) => {
        const e = 0.01, p = at(z, s), q = at(z, s + e), k = e / Math.max(1e-4, Math.hypot(q[0]! - p[0]!, q[1]! - p[1]!));
        put(range(0, Math.PI * 2, 20).map((a) => at(z + Math.cos(a) * r, s + Math.sin(a) * r * k)), { kind: 'hatch', ...o });
        return me;
      },
    };
    return me;
  }
  foil(surf: string, w: Foil[], axis: 0 | 1 = 0) {
    const tOf = (v: number): number => {
      for (let i = 0; i < w.length - 1; i++) { const a = w[i]!.le[axis], b = w[i + 1]!.le[axis]; if (v <= b + 1e-6) return i + Math.max(0, Math.min(1, (v - a) / (b - a || 1))); }
      return w.length - 1;
    };
    const at = (v: number, c: number, side: 1 | -1): number[] => { const f = foilAt(w, tOf(v)); return [...foilPoint(f, c, side), side * f.up[0], side * f.up[1], 0]; };
    const put = (line: (side: 1 | -1) => number[][], side: number, o: Opts = {}): void => { for (const s of side ? [side as 1 | -1] : [1, -1] as const) this.lines.push({ surf, kind: o.kind ?? 'seam', one: o.one ?? false, pts: line(s) }); };
    const me = {
      rib: (v: number, c0 = 0, c1 = 1, side = 0, o?: Opts) => { put((s) => range(c0, c1, 12).map((c) => at(v, c, s)), side, o); return me; },
      ribs: (vs: number[], c0 = 0, c1 = 1, side = 0, o?: Opts) => { for (const v of vs) me.rib(v, c0, c1, side, o); return me; },
      spar: (c: number, v0: number, v1: number, side = 0, o?: Opts) => { put((s) => range(v0, v1, Math.max(4, Math.ceil(Math.abs(v1 - v0) / 0.25))).map((v) => at(v, c, s)), side, o); return me; },
      spars: (cs: number[], v0: number, v1: number, side = 0, o?: Opts) => { for (const c of cs) me.spar(c, v0, v1, side, o); return me; },
      path: (pts: [number, number][], side = 0, o?: Opts) => { put((s) => pts.slice(1).flatMap((q, i) => range(0, 1, 8).slice(i ? 1 : 0).map((k) => at(pts[i]![0] + (q[0] - pts[i]![0]) * k, pts[i]![1] + (q[1] - pts[i]![1]) * k, s))), side, o); return me; },
      hatch: (v0: number, v1: number, c0: number, c1: number, side = 1, o: Opts = {}) => me.path([[v0, c0], [v0, c1], [v1, c1], [v1, c0], [v0, c0]], side, { kind: 'hatch', ...o }),
      round: (v: number, c: number, r: number, side = 1, o: Opts = {}) => { const ch = foilAt(w, tOf(v)).c; put((s) => range(0, Math.PI * 2, 20).map((a) => at(v + Math.cos(a) * r, c + (Math.sin(a) * r) / ch, s)), side, { kind: 'hatch', ...o }); return me; },
      flap: (v0: number, v1: number, c: number, side = 0) => { me.spar(c, v0, v1, side, { kind: 'gap' }); me.ribs([v0, v1], c, 1, side, { kind: 'gap' }); return me; },
      grid: (vs: number[], cs: number[], side = 0, o?: Opts) => { me.ribs(vs, cs[0], cs[cs.length - 1], side, o); return me.spars(cs, vs[0]!, vs[vs.length - 1]!, side, o); },
    };
    return me;
  }
}
