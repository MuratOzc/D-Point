import { clamp, smooth } from '../../terrain/grid.ts';
import { HIGHLAND } from '../../props/highland.ts';
import type { Road } from '../../design/plan.ts';
import type { Placer } from './placer.ts';
import { scene } from './scenes.ts';

const PI = Math.PI;

export function roadsides(place: Placer) {
  const { s, L } = place, rng = s.rng;
  const poles = (r: Road, off: number, gap: number) => s.beside(r, { off, gap, put: (x, z) => {
    if (s.t.edge(x, z) < off - 0.35 || s.taken(x, z)) return false;
    s.add({ kind: 'snowpole', x, z, half: [...HIGHLAND.snowpole.half], crushT: 1, hp: 0.05, solid: false, variant: rng.int(2) });
  } });
  poles(L.main, 1.15, 34);
  poles(L.mineRoad, 1.0, 38);
  poles(L.climb, 1.0, 30);
  poles(L.shoreRoad, 1.0, 40);
  const banks = (r: Road, keep: number) => s.beside(r, { off: 1.9, gap: 6.1, put: (x, z, yaw) => {
    const deep = Math.sin(x / 61 + z / 47) + 0.5 * Math.sin(z / 23) + 0.9 * smooth(30, 46, s.t.at(x, z));
    if (deep < 0.35 || rng.next() > keep || !s.free(x, z, yaw, 3.4, 1.45, 0)) return false;
    const k = 0.75 + 0.35 * clamp(deep - 0.35, 0, 1.2);
    s.add({ kind: 'snowbank', x, z, yaw, half: [3, 0.7 * k, 1], crushT: 9, hp: 0.7, variant: rng.int(3), scale: 1 });
    s.mark(x, z, yaw, 2.8, 0.8);
  } });
  banks(L.main, 0.9);
  banks(L.climb, 0.85);
  banks(L.mineRoad, 0.6);
  banks(L.shoreRoad, 0.55);
  for (const r of L.streets) banks(r, 0.35);
  for (const [r, side] of [[L.main, 1], [L.climb, -1]] as const) s.beside(r, { off: 4.2, gap: 44, sides: [side], put: (x, z, yaw) => {
    if (s.t.edge(x, z) < 2.4 || s.taken(x, z) || !s.dry(x, z, 6)) return false;
    s.add({ kind: 'pole', x, z, yaw: yaw + PI / 2, half: [0.16, 4, 0.16], crushT: 6, hp: 0.4 });
    s.mark(x, z, 0, 0.5, 0.5);
  } });
  for (const e of [1, -1]) for (const [x, z] of [[-32, 350], [-756, 404], [-640, 1200], [28, 1210], [-46, 930], [980, 230], [-160, 224]] as const) s.around(x, z * e, 14, 8, (px, pz, yaw) => { if (rng.chance(0.3)) place.put('sign', px, pz, yaw, { gap: 0.6 }); }, 4);
  for (const r of [L.main, L.mineRoad, L.shoreRoad]) s.beside(r, { off: 5, gap: 330, put: (x, z, yaw, side) => (side > 0 === rng.chance(0.5) ? place.put(rng.pick(['cart', 'lorry', 'hulk', 'sledge', 'shrine']), x, z, yaw + rng.range(-0.5, 0.5), {}) !== null : false) });
}

export function landings(place: Placer) {
  const { s } = place, rng = s.rng;
  let k = 0;
  for (const r of s.plan.roads) {
    if (r.kind === 'rail' || r.kind === 'street') continue;
    s.beside(r, { off: 7.2, gap: 62, put: (x, z, yaw, side) => {
      if (side > 0 === (Math.round((x - z) / 62) & 1) > 0 || s.g.woodAt(x, z) > 0.55 || s.plan.clearance(x, z) < 0.8 || !s.free(x, z, yaw, 4, 3, 0.6)) return false;
      return scene(place, k++ * 4 + rng.int(3), x, z, side > 0 ? yaw + PI : yaw);
    } });
  }
}
