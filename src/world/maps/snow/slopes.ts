import { crags } from '../../design/crags.ts';
import { lerp, smooth, type Pt } from '../../terrain/grid.ts';
import { HIGHLAND } from '../../props/highland.ts';
import type { Placer } from './placer.ts';

const PI = Math.PI;

export function fences(place: Placer): void {
  const { s } = place, H = (x: number, z: number) => s.t.height(x, z);
  const groups: [number, number, number, readonly number[]][] = [[-1, -330, -90, [112, 134, 156, 178]], [-1, 60, 330, [112, 134, 156, 178, 200]], [-1, 470, 640, [96, 118, 140]], [-1, -660, -480, [96, 118, 140]], [1, 190, 420, [62, 82, 102, 122]], [1, -420, -190, [62, 82, 102, 122]]];
  for (const [side, z0, z1, levels] of groups) for (const [row, y] of levels.entries()) {
    let prev: Pt | null = null;
    for (let z = z0 + (row % 2) * 9; z < z1; z += 6.05) {
      let x = side * 960;
      for (let k = 0; k < 260 && H(x, z) < y; k++) x += side * 2;
      const p = { x, z };
      if (prev && Math.abs(x - prev.x) < 7 && Math.floor((z - z0) / 42) % 4 !== row % 4) {
        const mx = (x + prev.x) / 2, mz = (z + prev.z) / 2;
        if (!s.taken(mx, mz) && s.t.edge(mx, mz) > 3) { s.add({ kind: 'avfence', x: mx, z: mz, yaw: (-side * PI) / 2 + Math.atan((prev.x - x) / 6.05), half: [...HIGHLAND.avfence.half], crushT: 16, hp: 0.6, solid: false, variant: row & 1 }); s.mark(mx, mz, PI / 2, 3, 2); }
      }
      prev = p;
    }
  }
}

export function rocks(place: Placer) {
  const { s } = place, rng = s.rng;
  let made = 0;
  for (let k = 0; k < 60000 && made < 760; k++) {
    const x = rng.range(-1500, 1500), z = rng.range(-2000, 2000), az = Math.abs(z), sl = s.t.slope(x, z), moraine = (1 - smooth(60, 130, Math.abs(az - 950))) * 0.05;
    const p = smooth(0.25, 0.7, sl) * 0.45 + moraine + 0.006;
    if (rng.next() > p || !s.dry(x, z, 4) || s.plan.clearance(x, z) < 0.95 || s.t.edge(x, z) < 2.6 || s.taken(x, z)) continue;
    const q = 0.55 + rng.next() ** 2.6 * (moraine > 0.02 || sl > 0.4 ? 3.1 : 2), sx = q * rng.range(0.9, 1.4), sz = q * rng.range(0.8, 1.2);
    if (s.t.edge(x, z) < q + 1.4) continue;
    s.add({ kind: 'rock', x, z, yaw: rng.range(0, 6.28), half: [sx, q * rng.range(0.6, 0.95), sz], crushT: q < 0.75 ? 20 : Infinity, solid: q > 0.6, variant: rng.int(5), scale: q });
    s.mark(x, z, 0, sx, sz);
    made++;
  }
  crags(s, 150, (a, b) => ({ x: lerp(-1500, 1500, a), z: lerp(-2000, 2000, b) }));
}

export function meadows(place: Placer) {
  const { s } = place, rng = s.rng;
  for (let k = 0; k < 110; k++) {
    const x = rng.range(-930, 1050), z = rng.range(150, 1750) * (k & 1 ? 1 : -1), a = rng.range(0, 6.28), n = 4 + rng.int(6);
    if (s.g.woodAt(x, z) > 0.2 || s.plan.clearance(x, z) < 1.05 || !s.dry(x, z, 14)) continue;
    const pts = [{ x, z }];
    for (let i = 1; i <= n; i++) pts.push({ x: x + Math.cos(a + 0.08 * i) * i * 9, z: z - Math.sin(a + 0.08 * i) * i * 9 });
    place.boundary(pts, k % 5 < 2 ? 'wall' : 'fence', 0.82);
  }
  let left = 40;
  for (let k = 0; k < 3000 && left > 0; k++) {
    const x = rng.range(-930, 1050), z = rng.range(150, 1750) * (k & 1 ? 1 : -1);
    if (s.g.woodAt(x, z) > 0.15 || s.plan.clearance(x, z) < 1.05) continue;
    if (place.put(rng.pick(['haystack', 'woodpile', 'logstack', 'cart']), x, z, rng.range(0, 6.28), { shore: 12, gap: 3 })) left--;
  }
}
