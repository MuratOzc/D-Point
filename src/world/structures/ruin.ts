import type { Draft } from './draft.ts';
import { loosened, type Loose } from './rules.ts';
import type { BuildingShape, Cell } from './types.ts';

export function ruin(d: Draft, share: number): Cell[] {
  const n = d.cells.length, alive = new Uint8Array(n).fill(1), rng = d.rng, hx = Math.max(...d.cells.map((c) => Math.abs(c.c[0]) + c.h[0])), hz = Math.max(...d.cells.map((c) => Math.abs(c.c[2]) + c.h[2])), top = Math.max(...d.cells.map((c) => c.c[1] + c.h[1])), aim = share * 0.8 * n, shape = { cells: d.cells, topples: [] } as unknown as BuildingShape, out: Loose[] = [];
  let left = n;
  for (let tries = 0; tries < 60 && n - left < aim; tries++) {
    const side = rng.int(4), t = rng.range(-1, 1), x = side % 2 ? (side === 1 ? hx : -hx) : t * hx, z = side % 2 ? t * hz : side ? -hz : hz, y = top * Math.sqrt(rng.next()), r = rng.range(1.4, 2.4) + share * Math.min(3, top * 0.18);
    d.cells.forEach((c, i) => { if (alive[i] && Math.hypot(Math.max(0, Math.abs(x - c.c[0]) - c.h[0] * 0.5), Math.max(0, Math.abs(y - c.c[1]) - c.h[1] * 0.6) * 0.8, Math.max(0, Math.abs(z - c.c[2]) - c.h[2] * 0.5)) < r) alive[i] = 0; });
    while (loosened(shape, alive, [0, 0], out).length) for (const q of out) alive[q.cell] = 0;
    left = alive.reduce((a, v) => a + v, 0);
  }
  d.cells.forEach((c, i) => { if (alive[i] && c.mat === 'glass' && rng.next() < (c.part === 'roof' ? 0.14 : 0.5) + share) alive[i] = 0; });
  const at = new Int32Array(n).fill(-1), lost: Cell[] = [], keep: Cell[] = [];
  d.cells.forEach((c, i) => { if (alive[i]) { at[i] = keep.length; keep.push(c); } else lost.push(c); });
  for (const c of keep) { const s = c.sup.filter(([i]) => at[i]! >= 0), sum = s.reduce((a, [, w]) => a + w, 0); c.sup = s.map(([i, w]) => [at[i]!, w / sum] as const); }
  for (const c of lost) c.sup = [];
  d.cells.splice(0, n, ...keep);
  const topples = d.topples.map((t) => ({ ...t, base: t.base.filter((i) => alive[i]).map((i) => at[i]!), load: t.load.filter((i) => alive[i]).map((i) => at[i]!) })).filter((t) => t.base.length > 2 && t.load.length);
  d.topples.splice(0, d.topples.length, ...topples);
  return lost;
}
