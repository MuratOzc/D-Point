import { ranked, smooth } from '../../terrain/grid.ts';
import { hash2 } from '../../terrain/noise.ts';
import { TREE, type Placer } from './placer.ts';

const TREES = 7600, BUSHES = 360;

export function trees(place: Placer) {
  const { s } = place, rng = s.rng, seed = s.plan.seed, half = s.plan.size.ground + 50, step = 6.2, n = Math.floor((2 * half) / step), cand: { x: number; z: number; f: number; k: number }[] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = -half + (i + 0.12 + 0.76 * hash2(i, j, seed)) * step, z = -half + (j + 0.12 + 0.76 * hash2(i, j, seed + 1)) * step, f = s.g.woodAt(x, z);
    if (f < 0.05 || Math.abs(x) > 1480) continue;
    const seen = 1 - 0.72 * smooth(1080, 1250, Math.abs(x)), w = f * (f < 0.75 ? 1.5 : 1) * seen * (1 - 0.6 * smooth(1500, 1850, Math.abs(z)));
    cand.push({ x, z, f, k: hash2(i, j, seed + 2) / Math.max(w, 1e-3) });
  }
  for (let k = 0; k < 2600; k++) {
    const x = rng.range(-980, 1080), z = rng.range(-1850, 1850), f = s.g.woodAt(x, z), sh = place.L.lake.shore(x, z), clump = Math.sin(x / 37) * Math.sin(z / 43) + 0.6 * Math.sin(x / 17 + z / 23);
    if (f > 0.3 || sh < 5 || s.plan.clearance(x, z) < 1 || rng.next() > (sh < 34 ? 0.6 : clump > 0.75 ? 0.75 : 0.1)) continue;
    place.tree(x, z, rng.chance(0.55) ? 'baretree' : 'spruce', rng.range(0.45, 0.9), 3);
  }
  let left = TREES - s.count(...TREE);
  for (const c of ranked(cand)) {
    if (left <= 0) break;
    if (s.t.slope(c.x, c.z) > 0.95) continue;
    const y = s.t.at(c.x, c.z), r = hash2(Math.round(c.x * 8), Math.round(c.z * 8), 3), e = 0.62 + 0.62 * hash2(Math.round(c.z * 8), Math.round(c.x * 8), 5), pine = 0.5 + 0.5 * Math.sin(c.x / 190 + 2 * Math.sin(c.z / 240)), high = smooth(150, 320, y);
    if (place.tree(c.x, c.z, r < 0.05 ? 'deadtree' : r > 0.94 - 0.1 * (1 - c.f) + 0.06 * high ? 'baretree' : r > 0.9 - 0.42 * pine ? 'pine' : 'spruce', e * (c.f < 0.55 ? 0.78 : 1) * (1 - 0.35 * high))) left--;
  }
}

export function shrubs(place: Placer) {
  const { s } = place, rng = s.rng;
  let left = BUSHES;
  for (let k = 0; k < 60000 && left > 0; k++) {
    const x = rng.range(-1250, 1250), z = rng.range(-1900, 1900), f = s.g.woodAt(x, z), sh = place.L.lake.shore(x, z);
    if (rng.next() > smooth(0.06, 0.3, f) * (1 - smooth(0.6, 0.95, f)) * 0.7 + (sh > 5 && sh < 22 ? 0.4 : 0) + 0.02 || !s.dry(x, z, 5) || s.t.edge(x, z) < 2 || s.taken(x, z) || s.plan.clearance(x, z) < 0.6) continue;
    const r = rng.next();
    if (r < 0.12) s.plant('stump', x, z);
    else if (r < 0.2) place.log(x, z, rng.range(0, 6.28));
    else s.plant(rng.chance(0.8) ? 'spruce' : 'baretree', x, z, { scale: rng.range(0.13, 0.34) });
    s.mark(x, z, 0, 1, 1);
    left--;
  }
}
