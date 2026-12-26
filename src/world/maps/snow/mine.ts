import { alongX } from '../../terrain/grid.ts';
import { ARMY, FARM, HOUSES, WORKS, wearing } from './buildings.ts';
import { SLAG } from './land.ts';
import { MINE } from './layout.ts';
import type { Placer } from './placer.ts';

export const ROPE = { from: { x: -734, z: -60 }, to: { x: 66, z: -52 }, lift: 7.4 };
const PI = Math.PI;

export function mine(place: Placer) {
  const { s } = place, { x: X, z: Z } = MINE, W = WORKS;
  place.firm(W.headframe, X - 50, Z - 34, 0, { margin: 1 });
  place.firm(W.winding, X - 8, Z - 40, 0, { margin: 1.5 });
  place.firm(W.mill, X - 66, Z + 40, PI / 2, { margin: 2 });
  const yaw = alongX(ROPE.to.x - ROPE.from.x, ROPE.to.z - ROPE.from.z);
  place.firm(W.ropeway, ROPE.from.x, ROPE.from.z, yaw, { margin: 0.5 });
  place.firm(W.ropeway, ROPE.to.x, ROPE.to.z, yaw, { margin: 0.5, gap: -2 });
  place.firm(W.office, X + 30, Z + 50, PI, { home: true });
  place.firm(FARM.smithy, X + 2, Z + 46, PI, { skin: wearing('stone', 0) });
  place.firm(HOUSES.row, X + 74, Z + 70, PI, { home: true, skin: wearing('plank', 3) });
  place.firm(W.magazine, X - 74, Z - 74, 0.4);
  place.firm(W.magazine, X - 22, Z + 82, PI + 0.2);
  place.firm(ARMY.hut, X + 40, Z - 86, 0.1, { home: true });
  place.firm(HOUSES.porch, X + 92, Z - 30, -PI / 2, { home: true, skin: wearing('log', 2) });
  place.firm(HOUSES.cabin, X + 104, Z + 40, PI + 0.4, { home: true, skin: wearing('log', 3) });
  place.firm(HOUSES.loft, X + 116, Z - 66, 0.3, { home: true, skin: wearing('log', 4) });
  for (const [x, z, r] of SLAG) s.plan.clearings.push({ x, z, r: r * 0.9 });
}

export function ropeway(place: Placer) {
  const a = ROPE.from, b = ROPE.to, len = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / len, dz = (b.z - a.z) / len, yaw = alongX(dx, dz);
  let last = 0;
  for (let d = 40; d < len - 30; d += 4) {
    if (d - last < 62) continue;
    const x = a.x + dx * d, z = a.z + dz * d;
    if (place.put('trestle', x, z, yaw, { margin: 0.3, gap: 0.6, stretch: [1, d - last > 90 ? 1.1 : 1, 1] })) last = d;
    else if (d - last > 100) { const q = place.put('trestle', x, z, yaw, { margin: 0, gap: 0.2 }); if (q) last = d; }
  }
}

export function sawmill(place: Placer) {
  const W = WORKS;
  place.firm(W.sawhall, 606, -36, 0, { margin: 2 });
  place.firm(W.boiler, 648, -62, 0, { margin: 1.5 });
  place.firm(W.drying, 704, -34, 0.06, { margin: 2 });
  place.firm(W.drying, 738, -52, 0.06, { margin: 2 });
  place.firm(W.drying, 590, 46, PI - 0.05, { margin: 2 });
  place.firm(W.drying, 566, 70, PI + 0.04, { margin: 2 });
  place.firm(W.office, 694, 62, PI + 0.5, { home: true, skin: wearing('plank', 8) });
  place.firm(HOUSES.row, 772, -88, 0.25, { home: true, skin: wearing('plank', 1) });
  place.firm(HOUSES.loghouse, 780, 40, -PI / 2 + 0.3, { home: true });
  place.firm(HOUSES.low, 806, 96, PI + 0.6, { home: true, skin: wearing('plank', 4) });
  place.firm(HOUSES.porch, 838, -62, -1.2, { home: true, skin: wearing('log', 5) });
  place.firm(FARM.boathouse, 520, 26, -PI / 2, { skin: wearing('plank', 0) });
  place.firm(FARM.boathouse, 516, -30, -PI / 2 + 0.2, { skin: wearing('plank', 6) });
}

export function works(place: Placer) {
  const { s } = place, rng = s.rng, { x: X, z: Z } = MINE, P = place.put.bind(place);
  s.around(X, Z, 100, 60, (x, z, yaw, k) => { P(k % 5 === 0 ? 'spoil' : k % 5 === 1 ? 'orecart' : k % 5 === 2 ? 'logstack' : k % 5 === 3 ? 'boards' : 'woodpile', x, z, k % 5 === 1 ? 0.1 : yaw, { margin: 0.8, scale: k % 5 === 2 ? 0.7 : 1 }); }, 14);
  s.around(X, Z, 92, 34, (x, z, yaw) => { place.crate(x, z, yaw); }, 10);
  s.around(X, Z, 90, 24, (x, z, yaw) => { P('barrel', x, z, yaw, {}); }, 10);
  for (let k = 0; k < 7; k++) P('orecart', X - 34 + k * 2.5, Z - 15, 0, { margin: 0.05, variant: k % 3 === 0 ? 0 : 1 });
  P('conveyor', X - 40, Z + 12, PI / 2 + 0.2, {});
  P('conveyor', X + 40, Z - 62, 0, {});
  P('shovel', X + 46, Z + 18, 2.2, {});
  P('lorry', X + 24, Z - 18, 0.7, { variant: 0 });
  P('lorry', X - 12, Z + 24, 2.6, { variant: 1 });
  for (const [x, z] of [[X + 12, Z - 22], [X - 24, Z + 6], [X + 38, Z + 30], [X + 62, Z - 16]] as const) P('lamp', x, z, rng.range(0, 6), {});
  for (const [x, z, r] of SLAG) s.around(x, z, r, 16, (px, pz, yaw) => { P('spoil', px, pz, yaw, { slope: 0.75, scale: rng.range(0.7, 1.2) }); }, r * 0.4);

  const lanes: [number, number, number, number, number][] = [[676, 742, -8, -20, 0], [664, 730, 14, 40, 0.04], [548, 580, -14, 32, 0.02], [752, 800, -30, 20, -0.1]];
  lanes.forEach(([x0, x1, z0, z1, yaw], i) => { for (let z = z0; z1 > z0 ? z < z1 : z > z1; z += Math.sign(z1 - z0) * 7) for (let x = x0; x < x1; x += 9.2) if (rng.chance(0.78)) P(i % 2 ? 'logstack' : rng.chance(0.55) ? 'boards' : 'logstack', x + rng.range(-0.8, 0.8), z + rng.range(-0.5, 0.5), yaw + (rng.chance(0.12) ? PI / 2 : 0), { margin: 0.6, scale: rng.range(0.85, 1.05) }); });
  for (let k = 0; k < 44; k++) P('boards', rng.range(664, 770), rng.range(-82, -24), 0.06 + (k % 4 === 0 ? PI / 2 : 0), { margin: 1.1 });
  for (let k = 0; k < 26; k++) place.log(rng.range(500, 600), rng.range(-60, 66), rng.range(0, 6.28));
  P('conveyor', 577, -36, 0, {});
  P('lorry', 662, -14, 0.1, { variant: 1 });
  P('tractor', 652, 22, 1.2, {});
  P('lorry', 716, 6, 2.9, { variant: 2 });
  for (let k = 0; k < 12; k++) P('sledge', rng.range(540, 760), rng.range(-70, 70), rng.range(0, 6.28), {});
  for (const [x, z] of [[628, -22], [676, 20], [600, 24], [724, -6]] as const) P('lamp', x, z, rng.range(0, 6), {});
  s.around(650, 0, 120, 30, (x, z, yaw) => { place.crate(x, z, yaw); }, 10);
  s.around(650, 0, 130, 26, (x, z, yaw) => { P('woodpile', x, z, yaw, {}); }, 20);
}
