import type { V3 } from '../../core/types/ids.ts';
import { lerp } from '../../core/math.ts';
import type { Draft, Rect, Grain } from './draft.ts';
import { COVERS } from './materials.ts';
import type { CoverId } from './types.ts';

export function layFloor(d: Draft, grain: Grain, wing: number, r: Rect, y: number, mat: 'timber' | 'concrete', cover: CoverId | null, round: number, o: { name?: string; stout?: number; hung?: boolean; rim?: readonly number[] } = {}) {
  const W = r.x1 - r.x0, D = r.z1 - r.z0, alongX = W >= D, L = alongX ? W : D, S = alongX ? D : W, n = Math.max(1, Math.round(L / (grain.coarse ? grain.step : 3))), m = S > (grain.step > 5 ? 10.5 : 5) ? 2 : 1, stout = o.stout ?? 1, th = mat === 'concrete' ? 0.24 * stout : 0.22, out: number[] = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const a0 = lerp(0, L, i / n), a1 = lerp(0, L, (i + 1) / n), b0 = lerp(0, S, j / m), b1 = lerp(0, S, (j + 1) / m), q = alongX ? { x0: r.x0 + a0, x1: r.x0 + a1, z0: r.z0 + b0, z1: r.z0 + b1 } : { x0: r.x0 + b0, x1: r.x0 + b1, z0: r.z0 + a0, z1: r.z0 + a1 };
    const cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2, ex = (q.x1 - q.x0) / 2, ez = (q.z1 - q.z0) / 2;
    if (round && Math.hypot(cx - (r.x0 + r.x1) / 2, cz - (r.z0 + r.z1) / 2) > W * 0.62) continue;
    const c: V3 = [cx, y - th / 2, cz], sup = d.carriers(c, [ex + 0.2, th / 2, ez + 0.2], 0, y - 0.25, th + 0.1);
    d.cells.forEach((p, k) => { if (p.part === 'frame' && Math.abs(p.c[0] - cx) < ex + 0.1 && Math.abs(p.c[2] - cz) < ez + 0.1 && Math.abs(p.c[1] + p.h[1] - y) < th + 0.1 && !sup.some(([q]) => q === k)) sup.push([k, 4]); });
    if (!sup.length) for (const k of o.rim ?? []) { const p = d.cells[k]!; if (Math.abs(p.c[0] - cx) < ex + 0.2 + p.h[2] && Math.abs(p.c[2] - cz) < ez + 0.2 + p.h[2]) sup.push([k, 1]); }
    if (!sup.length && !o.hung) continue;
    out.push(d.add(`${o.name ?? 'f'}${wing}_${Math.round(y * 10)}.${i}.${j}`, cover ? 'roof' : 'floor', cover ? COVERS[cover].mat : mat, c, [ex, th / 2, ez], sup, { t: 'floor', x0: q.x0, z0: q.z0, x1: q.x1, z1: q.z1, y, mat, wing, deck: !!cover, cover, joists: alongX ? 'z' : 'x' }, { need: 0.45, ...(cover ? { massT: ex * ez * 4 * (mat === 'concrete' ? 0.6 * stout : 0.12), hp: mat === 'concrete' ? 0.5 * stout ** 2 : 1 } : {}) }));
  }
  if (o.hung) for (const i of out) if (!d.cells[i].sup.length) for (const j of out) {
    const a = d.cells[i], b = d.cells[j];
    if (b.sup.length && i !== j && Math.abs(a.c[0] - b.c[0]) < a.h[0] + b.h[0] + 0.05 && Math.abs(a.c[2] - b.c[2]) < a.h[2] + b.h[2] + 0.05) { a.sup = [[j, 1]]; break; }
  }
  return out;
}
