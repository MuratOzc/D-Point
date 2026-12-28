import type { V3 } from '../../../core/types/ids.ts';
import type { Wall } from '../../../world/structures/types.ts';
import { onWall, outward } from './face.ts';
import type { Shell } from './shell.ts';
import type { Surf, WallLook } from './surfaces.ts';
import { dice, type P2 } from './torn.ts';

const SINK = 0.012, UP: V3 = [0, 1, 0];

/** What still stands above a broken wall. Only drawn, so it stays low: shells fly through it. */
export function crest(k: Shell, w: Wall, look: WallLook, inside: Surf, s0: number, s1: number, y: number, floor: number, u0: number, step: number, deep: number) {
  const len = s1 - s0, rnd = dice(w.o[0], w.o[1], s0, y, 31), course = look.tooth[0] * 0.6 * Math.max(1, step * 0.7), T = w.thick - SINK, u: V3 = [w.u[0], 0, w.u[1]], yaw = Math.atan2(-w.u[1], w.u[0]);
  if (len < 0.7 || w.bend || w.lean) return;
  for (let i = 0, humps = Math.max(1, Math.round(len / 2.4)); i < humps; i++) {
    const slot = len / humps, mid = s0 + (i + 0.2 + 0.6 * rnd()) * slot, high = 0.15 + 0.6 * rnd() ** 1.4, rows = Math.ceil((high + deep) / course), wide = [0.3 + 0.55 * slot * rnd(), 0.3 + 0.55 * slot * rnd()];
    if (rnd() < 0.2) continue;
    let low = Math.max(s0, mid - wide[0]), top = Math.min(s1, mid + wide[1]);
    for (let j = 0; j < rows && top - low > 0.14; j++) {
      const y0 = y - deep + j * course, y1 = y0 + course, thin = j > rows * 0.6 && rnd() < 0.6 ? T * (0.45 + 0.3 * rnd()) : T, d1 = Math.max(SINK * 2, thin), P = (s: number, h: number, d: number): V3 => onWall(w, s, h, d);
      const side = (d: number, z: 1 | -1, sf: Surf) => { const q: P2[] = z > 0 ? [[low, y0], [top, y0], [top, y1], [low, y1]] : [[top, y0], [low, y0], [low, y1], [top, y1]]; k.poly(q.map(([s, h]) => P(s, h, d)), sf, { face: outward(w, 0, z), uv: q.map(([s, h]) => [z * (u0 + s), z > 0 ? h : h - floor]), spall: [1, 1, 1, 1], ao: z > 0 ? 1 : 0.72 }); };
      side(SINK, 1, look.out); side(d1, -1, d1 < T ? look.core : inside);
      k.poly([P(low, y1, SINK), P(top, y1, SINK), P(top, y1, d1), P(low, y1, d1)], look.core, { face: UP, ao: 0.95 });
      for (const [s, z] of [[low, -1], [top, 1]] as const) k.poly([P(s, y0, SINK), P(s, y0, d1), P(s, y1, d1), P(s, y1, SINK)], look.core, { face: [u[0] * z, 0, u[2] * z], ao: 0.85 });
      if (j > deep / course) { low += rnd() * rnd() * 0.45 * (top - low); top -= rnd() * rnd() * 0.45 * (top - low); }
    }
    for (let j = 0; j < 2; j++) { const at = onWall(w, s0 + len * rnd(), y - 0.02, T * (0.25 + 0.5 * rnd())), b = course * 0.8; k.box(at[0], at[1], at[2], b * 1.5, b * 0.55, b * 0.75, yaw + (rnd() - 0.5) * 2, look.core, { ao: 0.95 }); }
  }
}
