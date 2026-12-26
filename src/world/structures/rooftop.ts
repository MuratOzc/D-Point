import type { V3 } from '../../core/types/ids.ts';
import { lerp } from '../../core/math.ts';
import type { Draft, Rect } from './draft.ts';
import { WALLS } from './materials.ts';
import type { RoofSpec, WingSpec } from './types.ts';

export function dressRoof(d: Draft, wing: number, w: WingSpec, spec: RoofSpec, planes: readonly number[], grids: readonly number[][][], r: Rect, eave: number, rise: number, axis: 'x' | 'z') {
  const rng = d.rng;
  planes.forEach((pi, j) => {
    const p = d.planes[pi], mansard = spec.type === 'mansard', n = spec.dormers ?? (mansard ? Math.max(1, Math.floor((p?.length ?? 0) / 2.9)) : 0);
    if (!p || n < 1) return;
    const width = 1.25, h = mansard ? Math.min(1.9, p.rise - 0.7) : 1.35, q = mansard ? 0.12 : Math.min(0.3, 0.7 / Math.max(p.rise, 0.7)), depth = Math.min(p.run * (1 - q), (h * p.run) / p.rise), grid = grids[j];
    for (let i = 0; i < n; i++) {
      const s = lerp(p.in0 * q, p.length - p.in1 * q, (i + 0.5) / n), back = p.run * q + depth / 2, c: V3 = [p.o[0] + p.u[0] * s - p.n[0] * back, p.o[1] + p.rise * q + h / 2, p.o[2] + p.u[1] * s - p.n[1] * back], row = grid[Math.min(grid.length - 1, Math.floor(q * grid.length))]!, on = row[Math.min(row.length - 1, Math.floor((s / p.length) * row.length))]!;
      if (on >= 0) d.add(`dm${pi}.${i}`, 'roof', 'timber', c, [width / 2, h / 2, Math.max(0.2, depth / 2)], [[on, 1]], { t: 'dormer', plane: pi, s, w: width, h, q }, { yaw: p.yaw, hp: 0.8, massT: 0.5 });
    }
  });
  const n = spec.chimneys ?? (w.wall === 'sheet' || spec.cover === 'sheet' || spec.cover === 'sheet_rust' ? 0 : 1), L = axis === 'x' ? r.x1 - r.x0 : r.z1 - r.z0, S = axis === 'x' ? r.z1 - r.z0 : r.x1 - r.x0;
  for (let i = 0; i < n; i++) {
    const a = (n === 1 ? (rng.chance(0.5) ? 0.12 : 0.86) : lerp(0.12, 0.88, i / (n - 1))) * L, b = S / 2 + rng.range(0.35, 0.9) * (rng.chance(0.5) ? 1 : -1), x = axis === 'x' ? r.x0 + a : r.x0 + b, z = axis === 'x' ? r.z0 + b : r.z0 + a, hw = rng.range(0.36, 0.5), hd = 0.3, top = eave + rise + rng.range(0.55, 1), mid = eave + rise * 0.72, look = w.wall === 'fieldstone' || w.wall === 'stone' ? 'fieldstone' : 'brick';
    const sup = d.carriers([x, eave, z], [hw + 0.4, 0.2, hd + 0.4], 0, eave, 0.6);
    if (!sup.length) continue;
    const low = d.add(`ch${wing}_${i}.0`, 'chimney', WALLS[look].mat, [x, (eave + mid) / 2, z], [hw, (mid - eave) / 2, hd], sup, { t: 'chimney', w: hw * 2, d: hd * 2, y0: eave, y1: mid, top: false, look });
    d.add(`ch${wing}_${i}.1`, 'chimney', WALLS[look].mat, [x, (mid + top) / 2, z], [hw, (top - mid) / 2, hd], [[low, 1]], { t: 'chimney', w: hw * 2, d: hd * 2, y0: mid, y1: top, top: true, look });
  }
}
