import { local, type Pt } from '../../terrain/grid.ts';
import type { Claim } from '../../design/scatter.ts';
import { FARM, HOUSES, TOWN, wearing } from './buildings.ts';
import type { Placer, Stuff, Home } from './placer.ts';

const PI = Math.PI;

export function back(place: Placer, h: Home) {
  const { s } = place, rng = s.rng, P = (u: number, v: number) => local(h.x, h.z, h.yaw, u, v);
  place.path(P(h.hx * 0.1, h.hz - 0.5), P(h.hx * 0.1, h.hz + 6));
  const list = h.farm ? [FARM.barn, FARM.store, FARM.hayshed, FARM.privy, FARM.woodshed] : [FARM.woodshed, FARM.privy, FARM.hayshed];
  let n = 0;
  for (const f of list) {
    if (n >= (h.farm ? 2 : 1) || rng.chance(f === FARM.barn ? 0.6 : h.farm ? 0.15 : 0.55)) continue;
    const q = P(rng.range(-h.hx, h.hx) * 1.1, -(h.hz + f.half[2] + rng.range(4, 14))), yaw = h.yaw + (rng.chance(0.65) ? 0 : (rng.chance(0.5) ? 1 : -1) * (PI / 2)) + rng.range(-0.1, 0.1);
    if (!place.house(f, q.x, q.z, yaw, { skin: wearing(f === FARM.privy ? 'plank' : f === FARM.barn ? 'stone' : 'log', rng.int(12)) })) continue;
    place.path(P(-h.hx * 0.3, -h.hz + 0.5), local(q.x, q.z, yaw, 0, f.half[2]));
    n++;
  }
}

export function yard(place: Placer, h: Home) {
  const { s } = place, rng = s.rng, P = (u: number, v: number) => local(h.x, h.z, h.yaw, u, v), put = (k: Stuff, u: number, v: number, yaw: number, o: Claim & { variant?: number } = {}) => { const q = P(u, v); place.put(k, q.x, q.z, h.yaw + yaw, o); };
  const e = rng.chance(0.5) ? 1 : -1;
  put('woodpile', e * (h.hx + 1.4), -h.hz * 0.4, PI / 2, { margin: 0.1 });
  if (rng.chance(0.6)) put('woodpile', -e * h.hx * 0.4, -h.hz - 1.4, 0, { margin: 0.1 });
  if (rng.chance(0.7)) put('sledge', rng.range(-1, 1) * h.hx, -h.hz - rng.range(3, 9), rng.range(0, 6.28));
  if (rng.chance(0.4)) put('barrel', -e * (h.hx + 0.9), h.hz - 0.8, 0);
  if (rng.chance(0.4)) put('cart', e * (h.hx + 3.4), rng.range(-6, 2), rng.range(0, 6.28));
  for (let k = 0; k < 3; k++) if (rng.chance(0.55)) { const q = P(rng.range(-1.2, 1.2) * h.hx, -h.hz - rng.range(2, 14)); place.crate(q.x, q.z, rng.range(0, 3), rng.range(0.4, 0.7)); }
  if (h.farm) { put('well', -e * (h.hx + 5), -4, 0); put('haystack', e * 7, -h.hz - 19, 0.4); if (rng.chance(0.6)) put('implement', -e * 9, -h.hz - 12, rng.range(0, 6)); }
  const back = -h.hz - rng.range(16, 22), w = h.hx + rng.range(2.5, 5), kind = rng.chance(0.68) ? 'fence' : 'wall';
  place.boundary([P(w, h.hz * 0.4), P(w, back), P(-w, back), P(-w, h.hz * 0.4)], kind, 0.84);
  for (let k = 0; k < 2; k++) if (rng.chance(0.5)) { const q = P(rng.range(-w + 2, w - 2), back + rng.range(2, 7)); place.tree(q.x, q.z, 'baretree', rng.range(0.55, 0.9), 2); }
}

export function hamlets(place: Placer) {
  const { s } = place, rng = s.rng;
  const spots: [number, number, number][] = [[-150, 770, 0], [80, 330, 1], [-440, 880, 2], [-520, 615, 0], [1080, 560, 1], [1068, 330, 2], [150, 500, 1], [-700, 420, 0], [-1035, 610, 2], [-350, 600, 1], [470, 1080, 0], [900, 860, 2], [-300, 1180, 1], [220, 1150, 2], [380, 1480, 0], [-640, 1500, 1], [-320, 1690, 2], [840, 1560, 1], [60, 900, 1], [-890, 900, 0]];
  const mains = [HOUSES.loghouse, HOUSES.porch, HOUSES.loft, HOUSES.red, HOUSES.cabin, HOUSES.low, HOUSES.courtyard];
  let k = 0;
  for (const [x0, z0, size] of spots) for (const e of [1, -1]) {
    k++;
    const shape = mains[(k * 3) % mains.length], log = k % 3 !== 0;
    for (let tryN = 0; tryN < 14; tryN++) {
      const x = x0 + rng.range(-12, 12) * (1 + tryN * 0.45), z = e * z0 + rng.range(-12, 12) * (1 + tryN * 0.45);
      if (s.t.slope(x, z, 8) > 0.24) continue;
      const road = nearest(place, x, z), yaw = road ? Math.atan2(road.x - x, road.z - z) + rng.range(-0.25, 0.25) : rng.range(0, 6.28);
      if (!place.house(shape, x, z, yaw, { skin: wearing(log ? 'log' : 'plank', k), home: true, farm: size > 0, gap: 4 })) continue;
      const h = place.homes[place.homes.length - 1];
      back(place, h);
      if (road && Math.hypot(road.x - x, road.z - z) < 90) place.path({ x, z }, road, 2.2);
      s.plan.clearings.push({ x, z, r: 34 });
      if (size === 2) { const q = local(x, z, yaw, rng.chance(0.5) ? 21 : -21, 3); place.house(HOUSES.cabin, q.x, q.z, yaw + rng.range(-0.5, 0.5), { skin: wearing('log', k + 3), home: true }); }
      break;
    }
  }
  for (const e of [1, -1]) {
    place.house(TOWN.chapel, 96 + 6 * e, 640 * e, e > 0 ? PI / 2 : PI / 2 + 0.4, { margin: 3 });
    for (const [x, z] of [[212, 470], [236, 520], [1010, 470], [1004, 250]] as const) for (let q = 0; q < 6; q++) if (place.house(FARM.boathouse, x + rng.range(-8, 8), (z + rng.range(-10, 10)) * e, x > 600 ? -PI / 2 : PI / 2, { skin: wearing('plank', rng.int(8)), margin: 0.6 })) break;
  }
}

function nearest(place: Placer, x: number, z: number) {
  let best: Pt | null = null, d = 130;
  for (const r of place.s.plan.roads) if (r.kind !== 'rail') for (const p of r.pts) { const e = Math.hypot(p.x - x, p.z - z); if (e < d) { d = e; best = p; } }
  return best;
}
