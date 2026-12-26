import { local } from '../../terrain/grid.ts';
import { classic, type BuildingShape } from '../../structures/index.ts';
import { ARMY } from './buildings.ts';
import { TAG } from './land.ts';
import { RUNWAY } from './layout.ts';
import type { Placer } from './placer.ts';

const PI = Math.PI;

export function armyPosts(place: Placer) {
  const { s, L } = place, rng = s.rng;
  L.spawns.forEach((p, i) => {
    const e = Math.sign(p.z);
    place.house(ARMY.hut, p.x + 34, p.z + e * 58, e > 0 ? PI : 0, { margin: 2 });
    if (i % 3 === 0) place.house(ARMY.hut, p.x - 14, p.z + e * 66, e > 0 ? PI + 0.1 : 0.1, { margin: 2 });
    place.house(ARMY.lookout, p.x - 58, p.z - e * 34 + rng.range(-6, 6), 0);
    place.path({ x: p.x + 34, z: p.z + e * 52 }, p, 3, TAG.worn);
  });
  for (const e of [1, -1]) {
    place.house(ARMY.bunker, 196, 150 * e, e > 0 ? 1.9 : 1.2, { margin: 2 });
    place.house(ARMY.bunker, 176, 268 * e, e > 0 ? 1.8 : 1.3, { margin: 2 });
    place.house(ARMY.dugout, -262, 330 * e, e > 0 ? 0 : PI, { margin: 2 });
    place.house(ARMY.dugout, -690, 300 * e, e > 0 ? 0.2 : PI - 0.2, { margin: 2 });
    place.house(ARMY.dugout, 1012, 118 * e, e > 0 ? -0.4 : PI + 0.4, { margin: 2 });
    place.house(ARMY.dugout, 250, 742 * e, e > 0 ? 0.6 : PI - 0.6, { margin: 2 });
    place.house(ARMY.dugout, -330, 960 * e, e > 0 ? 0 : PI, { margin: 2 });
    const z0 = RUNWAY.z * e, yaw = -PI / 2;
    for (let k = 0; k < 4; k++) far(place, classic('hangar', k & 1, [17, 6.5, 14]), 148, z0 + (k - 1.5) * 62, yaw);
    far(place, classic('tower', 0, [4, 9, 4]), 118, z0 + 170 * e, yaw);
    far(place, ARMY.hut, 150, z0 + 205 * e, yaw);
    far(place, ARMY.hut, 176, z0 + 205 * e, yaw);
  }
}

function far(place: Placer, shape: BuildingShape, x: number, z: number, yaw: number) { place.s.building(shape, x, z, yaw, { gap: -99, soft: 0, shore: -Infinity }); }

export function positions(place: Placer) {
  const { s, L } = place, rng = s.rng, P = place.put.bind(place);
  for (const p of L.spawns) {
    const e = Math.sign(p.z);
    for (let k = 0; k < 14; k++) { const a = rng.range(-1.9, 1.9) + (e * PI) / 2, r = rng.range(46, 66); place.crate(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, rng.range(0, 3)); }
    for (let k = 0; k < 7; k++) { const a = rng.range(-1.6, 1.6) + (e * PI) / 2, r = rng.range(46, 72); P(rng.pick(['tent', 'barrel', 'lorry', 'sandbags', 'woodpile', 'sledge', 'fieldgun']), p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, rng.range(0, 6.28), {}); }
    for (let a = 0.35; a < PI - 0.3; a += 0.13) { const g = -e * a, r = 58; if (Math.abs(a - PI / 2) > 0.3) P('sandbags', p.x + Math.cos(g) * r, p.z + Math.sin(g) * r, PI / 2 - g, { margin: 0 }); }
  }
  for (const e of [1, -1]) {
    for (const [x, z, n] of [[-168, 286, 6], [22, 306, 6], [-905, 238, 5], [-700, 318, 6], [186, 138, 7], [540, 128, 6], [800, 200, 6], [-330, 740, 5], [100, 880, 6], [-560, 930, 5], [960, 700, 5], [-880, 640, 5], [560, 900, 5]] as const) {
      const c = { x: x + rng.range(-10, 10), z: z * e }, f = e > 0 ? 0 : PI;
      for (let k = 0; k < n; k++) { const q = local(c.x, c.z, f, (k - (n - 1) / 2) * 3.3, 2.5 * Math.cos((k - (n - 1) / 2) * 0.5)); P('sandbags', q.x, q.z, f + (k - (n - 1) / 2) * -0.13, { margin: 0, variant: rng.chance(0.2) ? 1 : 0 }); }
      const q = local(c.x, c.z, f, rng.range(-4, 4), -4);
      P(rng.pick(['fieldgun', 'tent', 'lorry']), q.x, q.z, f - PI / 2 + rng.range(-0.3, 0.3), {});
      for (let k = 0; k < 4; k++) place.crate(c.x + rng.range(-9, 9), c.z - Math.cos(f) * rng.range(3, 9), rng.range(0, 3));
    }
    for (const [x, z] of [[-40, 246], [-150, 236], [-240, 232], [118, 90]] as const) for (const d of [-9, 9, 13]) if (s.t.edge(x + d, z * e) > 1.4 && !s.taken(x + d, z * e)) { s.add({ kind: 'hedgehog', x: x + d, z: z * e, yaw: rng.range(0, 3), half: [0.85, 0.7, 0.85], crushT: 50, hp: 4, variant: rng.int(2) }); s.mark(x + d, z * e, 0, 1, 1); }
    for (const [x, z] of [[-620, 300], [120, 740], [-420, 520], [-880, 520], [980, 640], [-240, 900], [600, 830], [320, 880], [-60, 480], [-820, 180], [900, 180], [-520, 1080]] as const) P('hulk', x + rng.range(-24, 24), z * e + rng.range(-24, 24), rng.range(0, 6.28), {});
  }
}
