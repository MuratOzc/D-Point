import type { Pt } from '../../terrain/grid.ts';
import { trackFrom, type Plot } from '../../design/graveyard.ts';
import { HIGHLAND } from '../../props/highland.ts';
import { FARM, HOUSES, TOWN, WORKS, wearing } from './buildings.ts';
import type { Placer } from './placer.ts';
import { back } from './homes.ts';

const PI = Math.PI;

const YARD: Plot = { x: -97, z: 48, yaw: Math.PI, hx: 25, hz: 22 };

export function village(place: Placer) {
  const { s } = place, rng = s.rng, T = TOWN;
  place.firm(T.church, -97, 50, PI, { margin: 3 });
  churchyard(place);
  place.firm(T.station, 24, 0, -PI / 2, { margin: 2 });
  place.firm(T.inn, -76, -15.5, 0, { home: true, margin: 2 });
  place.firm(T.shop, -114, -14.5, 0, { home: true });
  place.firm(T.school, -196, 122, 0, { margin: 2 });
  place.firm(T.villa, -196, -124, PI, { home: true, margin: 2 });
  place.firm(WORKS.engineshed, 104, 42, PI, { margin: 2 });
  place.firm(WORKS.watertower, 78, 30, 0);
  place.firm(FARM.smithy, -14, 124, -PI / 2, { home: true });
  place.firm(T.shop, -18, -86, -PI / 2, { home: true, skin: wearing('plank', 5) });
  const big = [HOUSES.street, HOUSES.courtyard, HOUSES.loghouse, HOUSES.red, HOUSES.loft], low = [HOUSES.red, HOUSES.loghouse, HOUSES.low, HOUSES.loft, HOUSES.porch, HOUSES.courtyard, HOUSES.low], edge = [HOUSES.cabin, HOUSES.porch, HOUSES.low, HOUSES.loghouse, HOUSES.cabin];
  let k = 0;
  const line = (a: Pt, b: Pt, width: number, from = 6, sides: readonly number[] = [1, -1]) => {
    const len = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / len, dz = (b.z - a.z) / len;
    for (const side of sides) {
      const nx = -dz * side, nz = dx * side;
      let t = from + rng.range(0, 4);
      while (t < len - 6) {
        const cx = a.x + dx * t, cz = a.z + dz * t, d = Math.hypot(cx + 92, cz), list = d < 95 ? big : d < 175 ? low : edge, shape = list[(k * 3 + rng.int(2)) % list.length], w = shape.half[0], dep = shape.half[2], set = width / 2 + rng.range(1.5, 4.2) + dep;
        k++;
        const x = a.x + dx * (t + w) + nx * set, z = a.z + dz * (t + w) + nz * set, yaw = Math.atan2(-nx, -nz) + rng.range(-0.035, 0.035), log = shape === HOUSES.cabin || shape === HOUSES.porch || shape === HOUSES.loghouse || shape === HOUSES.loft;
        if (rng.next() > (d < 80 ? 0.14 : d < 150 ? 0.62 : 0.84) && place.house(shape, x, z, yaw, { skin: wearing(log ? 'log' : 'plank', k), home: true, farm: d > 150 && rng.chance(0.09) })) t += 2 * w + (d < 80 ? rng.range(2, 6) : rng.range(6, 13) + (rng.chance(0.45) ? rng.range(8, 18) : 0));
        else t += d < 80 ? 7 : 15;
      }
    }
  };
  const at = (x: number, z: number): Pt => ({ x, z });
  line(at(-40, 14), at(-40, 330), 8);
  line(at(-40, -14), at(-40, -330), 8);
  line(at(-150, 10), at(-150, 210), 7);
  line(at(-150, -10), at(-150, -210), 7);
  line(at(-236, 0), at(-156, 0), 7);
  for (const e of [1, -1]) {
    line(at(-236, 106 * e), at(-46, 106 * e), 7);
    line(at(-160, 212 * e), at(-46, 212 * e), 7, 6, [e > 0 ? -1 : 1]);
    line(at(-240, 8 * e), at(-240, 150 * e), 7, 10, [e > 0 ? -1 : 1]);
    line(at(-34, 106 * e), at(40, 106 * e), 7);
    line(at(40, 106 * e), at(112, 73 * e), 7, 2, [e]);
  }
  place.firm(HOUSES.row, -196, 48, PI / 2, { home: true, skin: wearing('plank', 0), margin: 2 });
  place.firm(HOUSES.row, -196, -58, PI / 2, { home: true, skin: wearing('plank', 7), margin: 2 });
  for (const h of place.homes) back(place, h);
}

function churchyard(place: Placer) {
  const { s } = place, rng = s.rng;
  const x0 = YARD.x - YARD.hx, x1 = YARD.x + YARD.hx, z0 = YARD.z - YARD.hz, z1 = YARD.z + YARD.hz;
  for (const e of [1, -1]) for (let i = 0; i < 6; i++) for (let j = 0; j < 12; j++) if (rng.chance(0.62)) place.put('grave', YARD.x + e * (9.6 + i * 2.6) + rng.range(-0.15, 0.15), z0 + 3.4 + j * 3.3, rng.range(-0.05, 0.05), { margin: 0.2, gap: 2, lift: -0.07 });
  const wall = (pts: Pt[]) => { place.boundary(pts, 'wall', 1); };
  wall([{ x: YARD.x - 2.5, z: z0 }, { x: x0, z: z0 }, { x: x0, z: z1 }, { x: x1, z: z1 }]); wall([{ x: YARD.x + 2.5, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }]);
  for (let k = 0; k < 7; k++) place.tree(rng.range(x0 + 2, x1 - 2), rng.range(z0 + 2, z1 - 2), 'baretree', rng.range(0.85, 1.15), 2.4);
  s.mark(YARD.x, YARD.z, 0, YARD.hx, YARD.hz);
  trackFrom(s, YARD);
}

export function squares(place: Placer) {
  const { s } = place, rng = s.rng, P = place.put.bind(place);
  for (const [x, z, y] of [[-118, 18, 0], [-70, 20, 0], [-60, -5.5, 0], [-126, -5.5, 0], [-4, 16, PI / 2], [-4, -16, PI / 2], [6, 0, PI / 2]] as const) P('lamp', x, z, y, { gap: 0.3 });
  P('well', -70, 9, 0.2, { gap: 0.6 });
  for (const r of [place.L.main, ...place.L.streets]) s.beside(r, { off: 1.3, gap: 34, put: (x, z, yaw, side) => (side > 0 === (Math.round((x + z) / 34) & 1) > 0 && Math.abs(z) < 230 && Math.abs(x + 90) < 170 ? P('lamp', x, z, yaw, { gap: 0.3, variant: 0 }) !== null : false) });
  for (const [x, z] of [[-90, 7], [-80, 6.5], [-104, 6.6]] as const) P('stall', x, z, rng.range(-0.1, 0.1) + PI, { gap: 0.4 });
  for (let k = 0; k < 9; k++) P('cart', rng.range(-130, -10), rng.range(-9, 14), rng.range(0, 6.28), { gap: 0.2 });
  for (let k = 0; k < 10; k++) P('sledge', rng.range(-140, 10), rng.range(-24, 28), rng.range(0, 6.28), { gap: 0.2 });
  P('car', -20, 8, 0.4, { variant: 1 });
  P('car', -22, -9, -0.5, { variant: 4 });
  P('lorry', 0, -20, 0.2, { variant: 0 });
  P('lorry', -8, 24, 1.4, { variant: 2 });
  P('barricade', -44, 26, 0, { gap: -4 });
  P('barricade', -36.5, -28, 0, { gap: -4 });
  for (const e of [1, -1]) for (const [x, z] of [[-153, 60], [-146.6, 154], [-243, 150]] as const) P('barricade', x, z * e, 0, { gap: -4 });
  let v = 0;
  for (const z of [-13, 13]) for (let x = 80; x < 150; x += 9.4) if (rng.chance(0.62)) { s.add({ kind: 'wagon', x, z, yaw: 0, half: [4.2, 1.75, 1.4], hp: 4, variant: v++ % 3 }); s.mark(x, z, 0, 4.5, 1.8); }
  s.add({ kind: 'loco', x: 66, z: -13, yaw: 0, half: [...HIGHLAND.loco.half], hp: 7 });
  s.mark(66, -13, 0, 5, 2);
  for (let k = 0; k < 26; k++) place.crate(rng.range(40, 150), rng.range(-34, 34), rng.range(0, 3));
  for (const [x, z] of [[60, 24], [92, -26], [130, 24], [140, -26], [48, -22]] as const) P('boards', x, z, 0, {});
  for (const [x, z] of [[58, 8], [112, -21], [120, 20]] as const) P('spoil', x, z, rng.range(0, 6), {});
}
