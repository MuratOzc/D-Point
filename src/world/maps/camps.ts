import { Rng } from '../../core/math.ts';
import type { Scatter } from '../design/scatter.ts';
import type { Pt } from '../terrain/grid.ts';
import { CLUTTER, type ClutterKind } from '../props/clutter.ts';

type Item = readonly [kind: ClutterKind, u: number, v: number, turn: number, variant?: number];
interface Scene { half: readonly [number, number]; items: readonly Item[]; }
const HALF = Math.PI / 2;
const POST: Scene = { half: [7.5, 7], items: [
  ['mgnest', 0, 0, 0], ['trench', -4.2, -0.2, 0.12, 0], ['trench', 4.2, -0.2, -0.12, 1], ['trench', -8.2, -1, 0.26, 1], ['wire', -4.3, 6.4, 0.06], ['wire', 0, 6.8, 0], ['wire', 4.3, 6.4, -0.06],
  ['ammo', 2.6, -3.6, 0.3, 0], ['radio', -3.2, -4, 2.9], ['clods', 8.6, 6, 0, 0], ['clods', -9.5, 5.2, 1, 1],
] };
const PICKET: Scene = { half: [5, 3], items: [['trench', 0, 0, 0, 1], ['trench', 4.1, -0.4, -0.2, 0], ['wire', -1, 5.4, 0.05], ['wire', 3.2, 5.2, -0.05], ['ammo', -3.4, -2.4, 0.5, 1], ['clods', 7.4, 4.6, 2, 0]] };
const DEPOT: Scene = { half: [8, 5], items: [['camonet', 0, 0, 0], ['fuel', 6.2, 1.4, 0.1, 0], ['fuel', 6.4, -1.4, -0.2, 1], ['ammo', -6.3, 1.6, HALF, 0], ['ammo', -6.4, -1.6, HALF, 1]] };
const HOSPITAL: Scene = { half: [8, 4], items: [['tent', 0, 0, HALF, 1], ['tent', 6.4, 0, HALF, 1], ['fieldsign', -2.7, 3.6, 0], ['kitchen', -6, -1.2, 0.2], ['radio', 10.6, 1, -0.4]] };

export function camps(s: Scatter): void {
  const { zones, spawns, seed } = s.plan, rng = new Rng(seed * 31 + 9), mid = { x: zones.reduce((a, z) => a + z.x, 0) / zones.length, z: zones.reduce((a, z) => a + z.z, 0) / zones.length };
  const set = (c: Scene, at: Pt, ux: number, uz: number, spots: readonly (readonly [side: number, on: number])[]) => {
    const yaw = Math.atan2(ux, uz);
    for (const [side, on] of spots) {
      const x = at.x + ux * on + uz * side, z = at.z + uz * on - ux * side;
      if (!s.free(x, z, yaw, c.half[0], c.half[1], 1.5) || s.t.slope(x, z) > 0.22 || !s.dry(x, z, 8)) continue;
      const f = s.frame(x, z, yaw);
      for (const [kind, u, v, turn, variant = 0] of c.items) {
        const t = turn + rng.range(-0.05, 0.05), i = CLUTTER[kind];
        if (Math.abs(u) > c.half[0] || Math.abs(v) > c.half[1]) { f.thing(kind, u, v, t, { variant, gap: 1.5, slope: 0.3 }); continue; }
        s.add({ kind, ...f.at(u, v), yaw: yaw + t, half: [...i.half], crushT: i.crushT, hp: i.hp, solid: i.solid, variant });
        if (kind === 'camonet') s.add({ kind: 'lorry', ...f.at(u, v), yaw: yaw + t + rng.range(-0.06, 0.06), half: [...CLUTTER.lorry.half], crushT: CLUTTER.lorry.crushT, hp: CLUTTER.lorry.hp, variant: rng.int(2) });
      }
      s.claim(x, z, yaw, c.half[0], c.half[1], { force: true, margin: 0 });
      return true;
    }
    return false;
  };
  for (const team of ['blue', 'red'] as const) {
    for (const g of spawns[team].ground) {
      const l = Math.hypot(g.x - mid.x, g.z - mid.z) || 1, ux = (mid.x - g.x) / l, uz = (mid.z - g.z) / l;
      set(DEPOT, g, ux, uz, [[-14, -50], [18, -50], [-14, -64], [18, -64], [-34, -58], [36, -58], [-52, 0], [52, 0], [-52, -22], [52, -22]]);
      set(HOSPITAL, g, ux, uz, [[14, -52], [-20, -52], [14, -66], [-20, -66], [38, -52], [-38, -52], [54, -10], [-54, -10], [54, 14], [-54, 14]]);
    }
    const home = spawns[team].ground[0];
    for (const zone of zones) {
      const l = Math.hypot(home.x - zone.x, home.z - zone.z) || 1, ux = (home.x - zone.x) / l, uz = (home.z - zone.z) / l;
      const ring = (from: number): (readonly [number, number])[] => [0, 8, 16, 26].flatMap((d) => [-18, 18, -30, 30, 0, -44, 44].map((q) => [q, from + d] as const));
      set(POST, zone, ux, uz, ring(30));
      set(PICKET, zone, ux, uz, ring(46));
    }
  }
}
