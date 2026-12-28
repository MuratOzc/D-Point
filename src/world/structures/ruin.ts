import type { Draft } from './draft.ts';
import { lerp } from '../../core/math.ts';
import { loosened, near, type Loose } from './rules.ts';
import type { BuildingShape, Cell } from './types.ts';

const STEEP = 2, HELD = 0.35, SPOTS = 6;
/** The slopes of a roof lean on each other: one that lost its other half and its gable has nothing to hold it up. */
function hanging({ cells, planes }: Draft, alive: Uint8Array): number[] {
  const props = cells.flatMap((c, i) => (alive[i] && (c.form.t === 'roof' || c.form.t === 'panel') ? [i] : [])), ribbed = new Set(cells.flatMap((c) => (c.form.t === 'rib' ? [c.form.plane] : [])));
  return cells.flatMap(({ form: f }, i) => {
    if (!alive[i] || f.t !== 'roof' || f.q1 < 1 - 1e-6 || ribbed.has(f.plane)) return [];
    const p = planes[f.plane];
    if (p.rise > STEEP * p.run) return [];
    const by = props.filter((j) => { const q = cells[j].form; return q.t !== 'roof' || q.plane !== f.plane; });
    let held = 0;
    for (let k = 0; k < SPOTS; k++) {
      const s = lerp(p.in0, p.length - p.in1, lerp(f.f0, f.f1, (k + 0.5) / SPOTS)), at = [p.o[0] + p.u[0] * s - p.n[0] * p.run, p.o[1] + p.rise, p.o[2] + p.u[1] * s - p.n[1] * p.run];
      if (by.some((j) => near(cells[j], at))) held++;
    }
    return held < HELD * SPOTS ? [i] : [];
  });
}

export function ruin(d: Draft, share: number): Cell[] {
  const n = d.cells.length, alive = new Uint8Array(n).fill(1), rng = d.rng, hx = Math.max(...d.cells.map((c) => Math.abs(c.c[0]) + c.h[0])), hz = Math.max(...d.cells.map((c) => Math.abs(c.c[2]) + c.h[2])), top = Math.max(...d.cells.map((c) => c.c[1] + c.h[1])), aim = share * 0.8 * n, shape = { cells: d.cells, topples: [] } as unknown as BuildingShape, out: Loose[] = [];
  let left = n;
  for (let tries = 0; tries < 60 && n - left < aim; tries++) {
    const side = rng.int(4), t = rng.range(-1, 1), x = side % 2 ? (side === 1 ? hx : -hx) : t * hx, z = side % 2 ? t * hz : side ? -hz : hz, y = top * Math.sqrt(rng.next()), r = rng.range(1.4, 2.4) + share * Math.min(3, top * 0.18);
    d.cells.forEach((c, i) => { if (alive[i] && Math.hypot(Math.max(0, Math.abs(x - c.c[0]) - c.h[0] * 0.5), Math.max(0, Math.abs(y - c.c[1]) - c.h[1] * 0.6) * 0.8, Math.max(0, Math.abs(z - c.c[2]) - c.h[2] * 0.5)) < r) alive[i] = 0; });
    while (loosened(shape, alive, [0, 0], out).length) for (const q of out) alive[q.cell] = 0;
    left = alive.reduce((a, v) => a + v, 0);
  }
  for (let fall = hanging(d, alive); fall.length; fall = hanging(d, alive)) {
    for (const i of fall) alive[i] = 0;
    while (loosened(shape, alive, [0, 0], out).length) for (const q of out) alive[q.cell] = 0;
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
