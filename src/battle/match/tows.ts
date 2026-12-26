import { Vector3 } from 'three';
import type { Tow, VehicleState } from '../../core/types/state.ts';
import { hookAt, hookOn, pull, SNAP_M, stretchOf, towOffer, towedBy } from '../ground/tow.ts';
import { isAir, may, notice, type Core, type VehRt } from './core.ts';

const SNAP_S = 0.1, ALOFT_S = 1;
interface Watch { alive: boolean; over: number; aloft: number; }
const watch = new WeakMap<Tow, Watch>();
const a = new Vector3(), b = new Vector3();

function letGo(c: Core, v: VehicleState, text: string, tone: 'info' | 'bad') {
  const o = c.world.vehicles.get(v.tow!.otherId);
  v.tow = null;
  for (const x of [v, o]) if (x) notice(c, x.playerId, text, tone);
}
export function tow(c: Core, rt: VehRt): void {
  const w = c.world, { v } = rt;
  if (isAir(rt.def)) return;
  const by = v.tow ? v : towedBy(w, v);
  if (by) { letGo(c, by, `${v.name} let go of the cable`, 'info'); return; }
  const { reason } = towOffer(w, v), on = hookOn(w, v);
  if (reason || !on) { notice(c, v.playerId, reason ?? 'Nobody near enough to hook on to', 'bad'); return; }
  const o = c.vehs.get(on.otherId)!;
  if (!c.map.visible(hookAt(v, on.mine, a), hookAt(o.v, on.theirs, b), w.destroyed)) { notice(c, v.playerId, 'Something is in the way of the cable', 'bad'); return; }
  if (!may(c, v.playerId, 'tow')) return;
  v.tow = on;
  watch.set(on, { alive: !o.dead, over: 0, aloft: 0 });
  notice(c, v.playerId, `Cable on ${o.v.name}`, 'good');
  if (!o.dead) notice(c, o.v.playerId, `${v.name} has you on a cable`, 'good');
}

export function stepTows(c: Core, dt: number, reports: (rt: VehRt) => boolean, age: (id: number) => number): void {
  for (const rt of c.vehs.values()) {
    const { v } = rt, t = v.tow;
    if (!t) continue;
    const o = c.vehs.get(t.otherId), s = watch.get(t) ?? { alive: !!o && !o.dead, over: 0, aloft: 0 };
    watch.set(t, s);
    if (!o || rt.dead || (o.dead && s.alive)) { letGo(c, v, 'The cable came off', 'info'); continue; }
    s.aloft = v.grounded && o.v.grounded ? 0 : s.aloft + dt;
    s.over = stretchOf(v, o.v, t, age(v.id), age(o.v.id)) > SNAP_M ? s.over + dt : 0;
    if (s.aloft > ALOFT_S || s.over > SNAP_S) { letGo(c, v, 'The cable snapped', 'bad'); continue; }
    pull(v, o.v, t, reports(rt), reports(o), dt);
  }
}
