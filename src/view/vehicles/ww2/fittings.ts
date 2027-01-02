import type { V3 } from '../../../core/types/ids.ts';
import type { Foil } from '../../../content/air/lines.ts';
import { add, type AirBuilder, foilRim, type Style, type WingOpts } from '../air/build.ts';
import { c, darken } from '../air/details.ts';
import { leg } from '../air/live.ts';

/** A bar with a flat section that follows a line, its outer face turned away from the middle. */
export function strip(b: AirBuilder, line: V3[], middle: V3 | ((p: V3) => V3), width: number, depth: number, st: Style = {}): void {
  const n = line.length - 1, unit = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const x = (a: V3, c: V3): V3 => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];
  b.sweep(line.map((p, i) => {
    const q = line[Math.min(n, i + 1)], o = line[Math.max(0, i - 1)], t = unit([q[0] - o[0], q[1] - o[1], q[2] - o[2]]), mid = typeof middle === 'function' ? middle(p) : middle;
    const side = unit(x(t, [p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]])), up = unit(x(side, t)), s = Math.sign(up[0] * (p[0] - mid[0]) + up[1] * (p[1] - mid[1]) + up[2] * (p[2] - mid[2])) || 1;
    const at = (u: number, v: number): V3 => add(add(p, side, u * width * 0.5), up, v * s);
    return [at(-1, 0.007), at(1, 0.007), at(1, 0.007 - depth), at(-1, 0.007 - depth)];
  }), st);
}

type Span = readonly [number, number];
/** Wells in the wing whose skin is gone while the gear is out: the cover hangs on the leg, or there is none. */
export function openWells(b: AirBuilder, w: Foil[], wells: readonly { at: Span; over: Span; depth: number }[], color: number): { skin: Pick<WingOpts, 'cuts' | 'chordCuts' | 'cell'>; close: () => void } {
  const gone = b.door(leg(0, 9), [0, 0, 0], [0, 1, 0]), inside = (v: number, r: Span) => v > r[0] && v < r[1];
  return {
    skin: { cuts: wells.flatMap((q) => [...q.at]), chordCuts: wells.flatMap((q) => [...q.over]), cell: (p, upper, ch) => (!upper && wells.some((q) => inside(p[0], q.at) && inside(ch, q.over)) ? gone : null) },
    close: () => { for (const q of wells) b.well(foilRim(w, ...q.at, ...q.over, -1), [0, q.depth, 0], c(color), c(darken(color, 0.7))); },
  };
}
