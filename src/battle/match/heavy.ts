import type { Crater } from '../../core/types/state.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { MapProp } from '../../world/types.ts';
import { heftOf, keptBy, record } from '../../world/props/heft.ts';
import { closingOn, givesWay } from '../ground/collide.ts';
import { at, heave, shifted, toss, type Heaved } from '../ground/heave.ts';
import { shove } from './structures.ts';
import { destroyProp } from './blast.ts';
import { along } from './contact.ts';
import { emit, isAir, type Core, type VehRt } from './core.ts';

const PRESSED = 10, REROUTE_S = 1.5;

const free = (c: Core, own: number) => (p: MapProp) => {
  const r = Math.hypot(p.half[0], p.half[2]) + 6;
  for (const { v, def } of c.vehs.values()) if (v.id !== own && !isAir(def) && Math.hypot(v.pos.x - p.x, v.pos.z - p.z) < r && closingOn(v, def, p, 0) !== null) return false;
  return true;
};
function tell(c: Core, crater: Crater) {
  const p = c.map.props[crater.shift!.id];
  if (!c.ruins.shoved.has(p.id)) c.ruins.shoved.set(p.id, { x: p.x, z: p.z, at: c.world.time + REROUTE_S });
  record(c.world.craters, crater);
  c.map.applyCrater(crater);
  emit(c, { t: 'crater', crater });
}
function carry(c: Core, h: Heaved, dir: [number, number, number]) {
  for (const m of h.moves) tell(c, m);
  for (const id of h.broken) destroyProp(c, id, dir);
}
export function overrun(c: Core, rt: VehRt, id: number): void {
  const p = c.map.props[id], { v } = rt, def = rt.def as GroundDef, gone = c.world.destroyed;
  if (!p || gone.has(id)) return;
  const heft = heftOf(p), dir = along(rt);
  if (!heft) { destroyProp(c, id, p.part ? shove(v) : dir); return; }
  const h = heave(v, def, c.map, gone, p, free(c, v.id));
  if (h) { rt.stuck = undefined; carry(c, h, dir); return; }
  const s = (rt.stuck = rt.stuck?.id === id ? { id, n: rt.stuck.n + 1 } : { id, n: 1 });
  if (s.n >= PRESSED || givesWay(p, def.massT, Math.hypot(v.vel.x, v.vel.z) / keptBy(def.massT, heft))) destroyProp(c, id, dir); else emit(c, { t: 'crater', crater: shifted(p) });
}
export function tossed(c: Core, p: MapProp, dose: number, dx: number, dz: number): void {
  if (!heftOf(p) || c.world.destroyed.has(p.id)) return;
  const h = toss(c.map, c.world.destroyed, p, dose, dx, dz, free(c, -1));
  if (h) carry(c, h, [dx, 0.2, dz]);
}
export function drop(c: Core, p: MapProp): boolean {
  if (!heftOf(p) || c.world.destroyed.has(p.id)) return false;
  const y = c.map.height(p.x, p.z, p.y - 0.3);
  if (y < p.y - 0.05) tell(c, shifted(at(c.map, p, p.x, y, p.z, p.yaw, p.tip ?? 0)));
  return true;
}
export function stepShoved(c: Core): void {
  for (const [id, s] of c.ruins.shoved) {
    if (c.world.time < s.at) continue;
    const p = c.map.props[id], r = Math.hypot(p.half[0], p.half[2]) + 2;
    c.map.reopen?.((s.x + p.x) / 2, (s.z + p.z) / 2, r + Math.hypot(s.x - p.x, s.z - p.z) / 2, c.world.destroyed);
    c.ruins.shoved.delete(id);
  }
}
