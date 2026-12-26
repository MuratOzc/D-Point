import { local } from '../../terrain/grid.ts';
import type { Claim } from '../../design/scatter.ts';
import type { Placer, Stuff, Tree } from './placer.ts';

export function scene(place: Placer, k: number, x: number, z: number, yaw: number) {
  const { rng } = place.s, P = (u: number, v: number) => local(x, z, yaw, u, v);
  const put = (kind: Stuff, u: number, v: number, turn = 0, o: Claim & { variant?: number; scale?: number } = {}) => { const q = P(u, v); return place.put(kind, q.x, q.z, yaw + turn, { gap: 1, ...o }) !== null; };
  const tree = (u: number, v: number, kind: Tree, a: number, b: number) => { const q = P(u, v); return place.tree(q.x, q.z, kind, rng.range(a, b), 2.2); };
  const low = (u: number, v: number) => { const q = P(u, v); if (place.s.dry(q.x, q.z, 4) && place.s.t.edge(q.x, q.z) > 1.8 && !place.s.taken(q.x, q.z)) { if (rng.chance(0.45)) place.s.plant('stump', q.x, q.z); else place.s.plant('spruce', q.x, q.z, { scale: rng.range(0.14, 0.3) }); place.s.mark(q.x, q.z, 0, 0.8, 0.8); } };
  const stone = (u: number, v: number, q: number) => {
    const c = P(u, v);
    if (!place.s.dry(c.x, c.z, 4) || place.s.t.edge(c.x, c.z) < q + 1 || !place.s.free(c.x, c.z, yaw, q, q, 0.3)) return false;
    place.s.add({ kind: 'rock', x: c.x, z: c.z, yaw: rng.range(0, 6.28), half: [q * 1.15, q * 0.78, q], crushT: q < 0.75 ? 20 : Infinity, solid: q > 0.6, variant: rng.int(5), scale: q });
    place.s.mark(c.x, c.z, 0, q, q);
    return true;
  };
  let ok = false;
  switch (k % 9) {
    case 0: ok = put('logstack', 0, 0, rng.range(-0.1, 0.1)); put('logstack', 0.6, -3.4, 0.05); for (let i = 0; i < 4; i++) low(rng.range(-9, 9), rng.range(-9, 5)); put('sledge', 6.4, 1.5, rng.range(-0.6, 0.6)); place.log(P(-6, 2).x, P(-6, 2).z, yaw + rng.range(-1, 1)); break;
    case 1: ok = stone(0, 0, rng.range(1.3, 2.2)); stone(3.4, -1.6, rng.range(0.7, 1.2)); stone(-2.8, -2.2, rng.range(0.5, 0.9)); tree(-4.6, -4, 'spruce', 0.7, 1); tree(2.2, -5.5, 'spruce', 0.5, 0.8); low(4.8, 2.4); low(-4.4, 1.8); break;
    case 2: ok = place.boundary([P(-8, -7), P(-8, 1), P(5.5, 1), P(5.5, -9)], 'wall', 0.86) > 1; put('haystack', -2, -4.5); tree(-10.5, -5, 'baretree', 0.7, 0.95); low(8, -2); break;
    case 3: ok = tree(0, 0, 'spruce', 0.9, 1.2); tree(3.6, -2.2, 'spruce', 0.7, 1); tree(-3.4, -3, 'spruce', 0.75, 1.1); tree(0.6, -5.6, 'deadtree', 0.7, 1); tree(5.6, -6, 'spruce', 0.5, 0.8); low(-5.8, 1.2); low(2.4, 3.2); stone(-1.6, 3, 0.7); break;
    case 4: ok = put('hulk', 0, 0, rng.range(-0.5, 0.5)); put('barrel', 5, 1.4); for (let i = 0; i < 3; i++) { const q = P(rng.range(-6, 6), rng.range(-6, -3.5)); place.crate(q.x, q.z, rng.range(0, 3)); } put('sandbags', -5.4, 1, 0.4); low(6, -4); break;
    case 5: ok = put('woodpile', -1.8, 0); put('woodpile', 1.9, 0.2, 0.04); put('cart', 5.8, -1.4, rng.range(-0.4, 0.4)); low(-6, -1.5); low(-4, -4); tree(1, -5, 'spruce', 0.7, 1.05); break;
    case 6: ok = k % 27 === 6 ? put('shrine', 0, 0) : stone(0, -0.4, 0.9); place.boundary([P(-2.4, -1), P(-14.4, -1.4)], 'fence', 0.95); place.boundary([P(2.4, -1), P(14.4, -0.8)], 'fence', 0.9); tree(3.6, -4, 'baretree', 0.8, 1.05); tree(-4, -4.4, 'spruce', 0.8, 1.1); low(1.6, -3.4); break;
    case 7: for (let i = -2; i < 3; i++) ok = put('sandbags', i * 3.2, 1.6 * Math.cos(i * 0.6), -i * 0.14, { margin: 0 }) || ok; put(rng.chance(0.5) ? 'fieldgun' : 'tent', 0, -4.4); put('barrel', 5, -3); low(-7, -4); break;
    default: ok = put('boards', 0, 0); put('boards', 0.4, -3.4, 0.05); put('spoil', -6, -1, 0, { scale: 0.7 }); stone(6, -2, 0.8); low(5, 1.5); tree(-3, -6, 'spruce', 0.6, 0.95);
  }
  return ok;
}

export function islands(place: Placer) {
  const { s } = place, rng = s.rng, C = 25, X0 = -950, Z0 = -1475, n = 82, m = 118, near = new Uint8Array(n * m), cover = new Set<string>(['wall', 'rock', 'hulk', 'sandbags', 'woodpile', 'haystack', 'spoil', 'lorry', 'shrine', 'snowbank', 'logstack', 'boards', 'iceblock']);
  const fill = (x: number, z: number, r: number) => {
    for (let j = Math.max(0, Math.floor((z - r - Z0) / C)); j < Math.min(m, (z + r - Z0) / C); j++) for (let i = Math.max(0, Math.floor((x - r - X0) / C)); i < Math.min(n, (x + r - X0) / C); i++) if (Math.hypot(X0 + (i + 0.5) * C - x, Z0 + (j + 0.5) * C - z) < r) near[j * n + i] = 1;
  };
  for (const p of s.props) if (p.part || cover.has(p.kind)) fill(p.x, p.z, 46);
  let k = rng.int(9);
  for (let q = 0; q < n * m; q++) {
    const o = (q * 3571) % (n * m), x = X0 + ((o % n) + rng.range(0.2, 0.8)) * C, z = Z0 + (Math.floor(o / n) + rng.range(0.2, 0.8)) * C;
    if (near[o] || s.g.woodAt(x, z) > 0.5 || s.plan.clearance(x, z) < 0.9 || !s.dry(x, z, 10) || s.t.slope(x, z, 6) > 0.5) continue;
    const war = k % 9 === 4 || k % 9 === 7;
    if (scene(place, war && rng.chance(0.7) ? 1 + 2 * rng.int(2) : k, x, z, rng.range(0, 6.28))) { fill(x, z, 62); k++; }
  }
}
