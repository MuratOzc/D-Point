import type { V3 } from '../../../core/types/ids.ts';
import type { Body, Foil } from '../../../content/air/lines.ts';
import { type AirBuilder, bodyRim, foilRim, type LoftOpts, type WingOpts } from './build.ts';
import { c, darken } from './details.ts';
import { drop, swing } from './live.ts';

type Span = readonly [number, number];
export interface Bay {
  at: Span; over: Span;
  open: number;
  from?: number; to?: number; shut?: Span;
  depth?: number;
  bombs?: boolean;
  carried?: { pivot: V3; axis: V3 };
}
const inside = (v: number, r: Span) => v > r[0] && v < r[1];
const poseOf = (q: Bay) => (q.bombs ? drop(q.open) : swing(q.open, q.from ?? 0, q.to ?? 0.3, ...(q.shut ?? []))), driveOf = (q: Bay) => (q.bombs ? 'bay' : 'gear');

export function bodyBays(b: AirBuilder, body: Body, bays: readonly Bay[], color: number): { skin: Pick<LoftOpts, 'cuts' | 'sCuts' | 'cell'>; close: () => void } {
  const doors = bays.map((q) => { const e = q.over[q.open > 0 ? 1 : 0]; return b.door(poseOf(q), q.carried?.pivot ?? bodyRim(body, q.at[0], q.at[1], e, e + 0.01)[0], q.carried?.axis ?? [0, 0, 1], driveOf(q)); });
  return {
    skin: { cuts: bays.flatMap((q) => [...q.at]), sCuts: bays.flatMap((q) => [...q.over]), cell: (z, s) => { const i = bays.findIndex((q) => inside(z, q.at) && inside(s, q.over)); return i < 0 ? null : doors[i]; } },
    close: () => bays.forEach((q, i) => { b.lining(doors[i], 0.014, color); if (q.depth) b.well(bodyRim(body, ...q.at, ...q.over), [0, q.depth, 0], c(color), c(darken(color, 0.82))); }),
  };
}
export function wingBays(b: AirBuilder, w: Foil[], bays: readonly Bay[], color: number): { skin: Pick<WingOpts, 'cuts' | 'chordCuts' | 'cell'>; close: () => void } {
  const doors = bays.map((q) => b.door(poseOf(q), q.carried?.pivot ?? foilRim(w, ...q.at, ...q.over, -1)[q.open > 0 ? 6 : 0], q.carried?.axis ?? [0, 0, 1], driveOf(q)));
  return {
    skin: { cuts: bays.flatMap((q) => [...q.at]), chordCuts: bays.flatMap((q) => [...q.over]), cell: (p, upper, ch) => { const i = upper ? -1 : bays.findIndex((q) => inside(p[0], q.at) && inside(ch, q.over)); return i < 0 ? null : doors[i]; } },
    close: () => bays.forEach((q, i) => { b.lining(doors[i], 0.012, color); if (q.depth) b.well(foilRim(w, ...q.at, ...q.over, -1), [0, q.depth, 0], c(color), c(darken(color, 0.82))); }),
  };
}
