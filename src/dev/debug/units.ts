import type { VehicleId } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { getDef, startsForward } from '../../content/index.ts';
import type { VehicleLook } from '../../core/types/state.ts';
import { cleanLook } from '../../content/looks.ts';
import { removeVehicle } from '../../battle/match/wrecks.ts';
import { type Opts, type Orders, xyz, need, num } from './args.ts';
import type { Held } from './held.ts';
import type { Places } from './places.ts';
import type { Camera } from './camera.ts';

export function lookOf(o: Opts, def: VehicleDef): VehicleLook {
  const look = cleanLook({ foliage: o.foliage, decal: o.decal, paint: o.paint }, def);
  for (const k of ['paint', 'decal'] as const) if (o[k] && look[k] !== o[k]) throw new Error(`no ${k} "${o[k]}": names ${k}s shows them`);
  return look;
}
export class Units {
  private readonly held: Held;
  private readonly places: Places;
  private readonly camera: Camera;

  constructor(held: Held, places: Places, camera: Camera) { this.held = held; this.places = places; this.camera = camera; }

  veh(id: string, o: Opts): object {
    const s = this.held.solo, p = s.world.players.get(s.localPlayerId)!, def = getDef(id as VehicleId), { game } = this.held;
    this.held.model(def.id);
    if (p.vehicleId !== null) removeVehicle(this.held.core, p.vehicleId);
    Object.assign(p, { sp: 1e6, respawnAt: 0 });
    const err = game.spawn(def.id, { point: startsForward(def) ? num(o.point, 1) : 'air', look: lookOf(o, def) });
    if (err) throw new Error(err);
    p.sp = 3000;
    this.held.dark = true;
    this.held.step();
    this.held.dark = false;
    const v = this.held.mine;
    v.invulnerableUntil = 0;
    if (o.at) this.places.put(v, o.at, o);
    if (o.view) this.camera.view(o.view);
    return { id: v.id, pos: xyz(v.pos) };
  }
  join(id: string, side: 'foe' | 'friend', o: Opts): object {
    const s = this.held.solo, def = getDef(id as VehicleId), own = s.world.players.get(s.localPlayerId)!.team, team = side === 'friend' ? own : own === 'blue' ? 'red' : 'blue', name = o.as ?? `${id}-${this.places.names.size + 1}`;
    if (this.places.names.has(name)) throw new Error(`there is a ${name} already`);
    this.held.model(def.id);
    Object.assign(s.sim.addPlayer(name, name, true, team), { sp: 1e6 });
    const { blocs } = s.world;
    s.world.blocs = undefined;
    const err = s.sim.spawn(name, def.id, { point: startsForward(def) ? 1 : 'air', look: lookOf(o, def) });
    s.world.blocs = blocs;
    if (err) throw new Error(err);
    const v = s.world.vehicles.get(s.world.players.get(name)!.vehicleId!)!;
    v.invulnerableUntil = 0;
    this.places.names.set(name, v.id);
    if (o.at) this.places.put(v, o.at, o);
    return { as: name, id: v.id, pos: xyz(v.pos) };
  }

  readonly orders: Orders = {
    veh: { opts: 'at dist dir up kmh view point foliage decal paint', run: ([id = ''], o) => this.veh(id, o) },
    foe: { opts: 'as at dist dir up kmh foliage decal paint', run: ([id = ''], o) => this.join(id, 'foe', o) },
    friend: { opts: 'as at dist dir up kmh foliage decal paint', run: ([id = ''], o) => this.join(id, 'friend', o) },
    put: { opts: 'dist dir up kmh', run: ([who = 'me', where], o) => this.places.put(need(this.places.vehicle(who), `no vehicle "${who}"`), need(where, 'put <who> <place>'), o) },
  };
}
