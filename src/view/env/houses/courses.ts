import type { V3 } from '../../../core/types/ids.ts';
import type { CoverId } from '../../../world/structures/types.ts';
import { unit, type Shell } from './shell.ts';
import type { Surf } from './surfaces.ts';
import { dice, type P2 } from './torn.ts';

const BARRELS: Partial<Record<CoverId, readonly [wide: number, high: number]>> = { tile: [0.18, 0.042], tile_dark: [0.225, 0.034], slate: [0.25, 0], shingle: [0.17, 0] };
const CAP_M = 0.4;
const sum = (...v: readonly (readonly [V3, number])[]): V3 => [0, 1, 2].map((i) => v.reduce((a, [q, k]) => a + q[i]! * k, 0)) as unknown as V3;

export interface Slope { pos: (q: P2, up: number) => V3; N: V3; along: V3; slope: V3; }

export function eaveTiles(k: Shell, cover: CoverId, { pos, N, along, slope }: Slope, s0: number, s1: number, v: number, T: number, top: Surf, edge: Surf) {
  const size = BARRELS[cover];
  if (!size) return;
  const [, high] = size, n = Math.max(1, Math.round((s1 - s0) / size[0])), wide = (s1 - s0) / n, arc = high ? 4 : 1, down: V3 = [-slope[0], -slope[1], -slope[2]];
  for (let i = 0; i < n; i++) {
    const rnd = dice(s0 + i, v, T), foot = v - 0.03 - 0.035 * rnd(), head = v + 0.3, lift = 0.018 + 0.014 * rnd(), skew = (rnd() - 0.5) * 0.012, gapped = high ? 0 : 0.006;
    const at = (j: number, low: boolean) => {
      const x = j / arc, s = s0 + (i + x) * wide + (x < 0.5 ? gapped : -gapped) + (low ? skew : 0), up = T + (low ? lift : 0.004) + high * Math.sin(Math.PI * x), q: P2 = [s, low ? foot : head];
      return { p: pos(q, up), n: unit(sum([N, 1], [along, -(Math.PI * high * Math.cos(Math.PI * x)) / wide])), uv: q };
    };
    const low = Array.from({ length: arc + 1 }, (_, j) => at(j, true)), hi = low.map((_, j) => at(j, false)), all = [...low, ...hi];
    k.band(low.map((q) => q.p), hi.map((q) => q.p), top, { uv: all.map((q) => q.uv), n: all.map((q) => q.n), face: N });
    const lip = low.map(({ uv: [s, q] }): V3 => pos([s, q], T - 0.012));
    k.band(low.map((q) => q.p), lip, edge, { uv: [...low.map(({ uv }): P2 => [uv[0], 0.1]), ...low.map(({ uv }): P2 => [uv[0], 0.05])], face: down, ao: 0.85 });
  }
}

export function ridgeCaps(k: Shell, at: (s: number, out: number, y: number) => V3, n: V3, along: V3, s0: number, s1: number, crest: number, pitch: number, s: Surf) {
  const from = Math.ceil(s0 / CAP_M - 0.3) * CAP_M, cuts = [s0, ...Array.from({ length: Math.max(0, Math.ceil((s1 - from) / CAP_M)) }, (_, i) => from + i * CAP_M).filter((x) => x > s0 + 0.06 && x < s1 - 0.06), s1];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const rnd = dice(Math.round(cuts[i]! / CAP_M), crest), tilt = 0.012 * rnd(), rail = (e: number) => [0, 0.3, 0.65, 1].map((g) => {
      const r = e ? 0.13 : 0.15, top = e ? 0.045 : 0.065, fall = top + 0.012 + pitch * r;
      return { p: at(cuts[i + e]!, r * g, crest + top + tilt * e - fall * g ** 1.7), n: unit([n[0] * fall * 1.7 * g ** 0.7, r, n[2] * fall * 1.7 * g ** 0.7]), uv: [cuts[i + e]!, g * 0.2] as P2 };
    });
    const a = rail(0), b = rail(1), all = [...a, ...b];
    k.band(a.map((q) => q.p), b.map((q) => q.p), s, { uv: all.map((q) => q.uv), n: all.map((q) => q.n), face: unit([n[0], 1, n[2]]) });
    k.poly([...a.map((q) => q.p), at(cuts[i]!, 0, crest - 0.12)], s, { face: [-along[0], 0, -along[2]], ao: 0.6 });
  }
}
