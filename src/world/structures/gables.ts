import { lerp } from '../../core/math.ts';
import { share, type Draft, type Grain } from './draft.ts';
import { WALLS } from './materials.ts';

export type Edge = (v: number) => number;

export function crown(d: Draft, grain: Grain, wi: number | null, rise: number, lo: Edge, hi: Edge, step = 1.9, bends: readonly number[] = [0, 1]) {
  if (wi === null || rise < 0.15) return;
  const w = d.walls[wi], L = w.length, eave = w.levels[w.levels.length - 1], mat = WALLS[w.upper].mat, patches = d.patches[wi];
  const rows = bends.slice(1).flatMap((to, i) => { const from = bends[i], n = Math.max(1, Math.round((rise * (to - from)) / (grain.coarse ? step * 1.6 : step))); return Array.from({ length: n }, (_, k) => [lerp(from, to, k / n), lerp(from, to, (k + 1) / n)] as const); });
  for (const [k, [v0, v1]] of rows.entries()) {
    const y0 = eave + rise * v0, y1 = eave + rise * v1, a = [lo(v0) * L, hi(v0) * L] as const, b = [lo(v1) * L, hi(v1) * L] as const, mean = (a[1] - a[0] + b[1] - b[0]) / 2, m = Math.max(1, Math.round(mean / (grain.wide * 0.95))), fresh: typeof patches = [];
    for (let j = 0; j < m; j++) {
      const s0 = lerp(a[0], a[1], j / m), s1 = lerp(a[0], a[1], (j + 1) / m), s2 = lerp(b[0], b[1], (j + 1) / m), s3 = lerp(b[0], b[1], j / m), p0 = (s0 + s3) / 2, p1 = (s1 + s2) / 2;
      if (p1 - p0 < 0.2) continue;
      const box = d.box(w, p0, p1, y0, y1);
      if (box.h[0] < 0.08) continue;
      fresh.push({ i: d.add(`w${wi}.g${k}.${j}`, 'gable', mat, box.c, box.h, share(patches, p0, p1, y0), { t: 'panel', wall: wi, quad: [s0, y0, s1, y0, s2, y1, s3, y1], outer: true, holes: [] }, { yaw: w.yaw }), s0: p0, s1: p1, y0, y1 });
    }
    patches.push(...fresh);
  }
}
export function tooth(d: Draft, wi: number, s0: number, s1: number, eave: number, up: number, falls: boolean): void {
  const w = d.walls[wi], m = (s0 + s1) / 2, box = d.box(w, falls ? s0 : m, falls ? m : s1, eave, eave + up * 0.75);
  d.add(`w${wi}.s${Math.round(s0 * 10)}`, 'gable', WALLS[w.upper].mat, box.c, box.h, share(d.patches[wi], s0, s1, eave), { t: 'panel', wall: wi, quad: falls ? [s0, eave, s1, eave, s0, eave + up, s0, eave + up] : [s0, eave, s1, eave, s1, eave + up, s1, eave + up], outer: true, holes: [] }, { yaw: w.yaw });
}

export function parapet(d: Draft, grain: Grain, wi: number, eave: number, h: number, teeth: boolean): void {
  const w = d.walls[wi], n = teeth ? Math.max(3, 2 * Math.round(w.length / 2.2) + 1) : Math.max(1, Math.round(w.length / (grain.wide * 1.2))), low = teeth ? h * 0.45 : h;
  const put = (s0: number, s1: number, y0: number, y1: number, name: string): void => {
    const b = d.box(w, s0, s1, y0, y1, 0, Math.min(w.thick, 0.3)), i = d.add(`w${wi}.${name}`, 'gable', WALLS[w.upper].mat, b.c, b.h, share(d.patches[wi], s0, s1, y0), { t: 'panel', wall: wi, quad: [s0, y0, s1, y0, s1, y1, s0, y1], outer: true, holes: [] }, { yaw: w.yaw, hp: 0.6, crushT: 12 });
    d.patches[wi].push({ i, s0, s1, y0, y1 });
  };
  if (!teeth) { for (let i = 0; i < n; i++) put((w.length * i) / n, (w.length * (i + 1)) / n, eave, eave + low, `a${i}`); return; }
  const m = Math.max(1, Math.round(w.length / (grain.wide * 1.2)));
  for (let i = 0; i < m; i++) put((w.length * i) / m, (w.length * (i + 1)) / m, eave, eave + low, `a${i}`);
  for (let i = 0; i < n; i += 2) put((w.length * i) / n, (w.length * (i + 1)) / n, eave + low, eave + h, `m${i}`);
}
