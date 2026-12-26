import type { V3 } from '../../../core/types/ids.ts';
import type { Cell } from '../../../world/structures/types.ts';
import { onWall } from './face.ts';
import { SIDES, mound, spill } from './mound.ts';
import { GHOST, LOST, NONE, SOLID } from './shell.ts';
import type { Site } from './site.ts';
import { WALL_LOOK, surf, type Surf } from './surfaces.ts';
import { dice, mix, type P2 } from './torn.ts';

export function drawHeap(site: Site, cell: Cell, id: number): void {
  const at = spill(site.shape, cell);
  if (!at?.stone) return;
  site.k.pen(id === LOST ? NONE : id, id === LOST ? SOLID : GHOST);
  const { foot, a, b, top } = mound(at, id), spoil: Surf = { ...at.stone.grit, tri: true };
  for (let i = 0; i < SIDES; i++) { const j = (i + 1) % SIDES, g = (i / SIDES) * Math.PI * 2, f: V3 = [Math.cos(g), 1, Math.sin(g)]; site.k.poly([foot[i]!, foot[j]!, a[j]!, a[i]!], spoil, { face: f, ao: 0.8 }); site.k.poly([a[i]!, a[j]!, b[j]!, b[i]!], spoil, { face: f, ao: 0.8 }); site.k.poly([b[i]!, b[j]!, top], spoil, { face: [0, 1, 0], ao: 0.9 }); }
}
export function drawGround(site: Site): void {
  const k = site.k.pen(NONE);
  for (const g of site.shape.grounds) {
    const pts: P2[] = g.round ? Array.from({ length: g.round }, (_, i) => { const a = ((i + 0.5) / g.round) * Math.PI * 2; return [g.x + (Math.sin(a) * g.w) / 2, g.z + (Math.cos(a) * g.w) / 2] as P2; }) : [[g.x - g.w / 2, g.z - g.d / 2], [g.x + g.w / 2, g.z - g.d / 2], [g.x + g.w / 2, g.z + g.d / 2], [g.x - g.w / 2, g.z + g.d / 2]];
    const slab = (q: readonly P2[]) => { site.indoors(NONE, [q.reduce((s, c) => s + c[0], 0) / q.length, 0, q.reduce((s, c) => s + c[1], 0) / q.length]).poly(q.map(([x, z]) => [x, 0.03, z]), surf('floor', { k: 2.6 }), { face: [0, 1, 0], ao: 0.6 }); };
    const nx = site.lean ? 1 : Math.ceil(g.w / 3), nz = site.lean ? 1 : Math.ceil(g.d / 3), at = (i: number, j: number): P2 => [g.x + (i / nx - 0.5) * g.w * 0.985, g.z + (j / nz - 0.5) * g.d * 0.985];
    if (!site.closed) {
      if (g.round) pts.forEach((c, i) => slab([[g.x, g.z], c, pts[(i + 1) % pts.length]!].map(([x, z]) => [g.x + (x! - g.x) * 0.985, g.z + (z! - g.z) * 0.985])));
      else for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) slab([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
    }
    k.pen(NONE);
    pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]!, m = mix(a, b, 0.5); k.poly([[a[0], -4, a[1]], [b[0], -4, b[1]], [b[0], 0.03, b[1]], [a[0], 0.03, a[1]]], site.shape.style.plinth > 0 ? surf('trim', { slot: 'trim', k: 0.6 }) : WALL_LOOK[g.look].out, { face: [m[0] - g.x, 0, m[1] - g.z], ao: 0.8 }); });
  }
  if (!site.fine) return;
  for (const w of site.shape.walls) {
    if (w.inner || w.levels[0] > 0.05) continue;
    const look = WALL_LOOK[w.look];
    if (look.tear === 'splinter' || look.core.layer === 'zinc') continue;
    const cut = w.bend ? 0 : w.trim, L = w.length - 2 * cut, n = Math.max(2, Math.round(L / 0.45)), T = w.thick - 0.04, rnd = dice(w.o[0], w.o[1], w.length), hs = Array.from({ length: n }, () => 0.08 + rnd() * rnd() * 0.42);
    for (let i = 0; i < n; i++) {
      const a = cut + (L * i) / n, b = cut + (L * (i + 1)) / n, m = (a + b) / 2, h = hs[i];
      if (w.openings.some((q) => q.y0 < 0.3 && m > q.s0 - 0.2 && m < q.s1 + 0.2)) continue;
      const f = (p: readonly (readonly [number, number, number])[], face: V3): void => k.poly(p.map(([s, y, d]) => onWall(w, s, y, d)), look.core, { face, ao: 0.8 });
      f([[a, 0, 0.02], [b, 0, 0.02], [b, h, 0.02], [a, h, 0.02]], [w.n[0], 0, w.n[1]]); f([[a, 0, T], [b, 0, T], [b, h, T], [a, h, T]], [-w.n[0], 0, -w.n[1]]); f([[a, h, 0.02], [b, h, 0.02], [b, h, T], [a, h, T]], [0, 1, 0]);
      for (const [s, o, e] of [[a, hs[i - 1] ?? 0, -1], [b, hs[i + 1] ?? 0, 1]] as const) if (o < h) f([[s, o, 0.02], [s, h, 0.02], [s, h, T], [s, o, T]], [w.u[0] * e, 0, w.u[1] * e]);
    }
  }
}
