import type { Vector3 } from 'three';
import type { PlayerState, VehicleState, WorldState } from '../core/types/state.ts';
import type { Team } from '../core/types/ids.ts';
import { getDef } from '../content/index.ts';
import type { Battle } from './session/battle.ts';
import type { Station } from './station.ts';

export const LINGER_S = 2.5;
export interface RideWords { id: number; name: string; team: Team; vehicle: string; backS: number | null; }
type Field = Pick<WorldState, 'players' | 'vehicles'>;
type Me = Pick<PlayerState, 'id' | 'team'>;

const rank = (w: Field, v: VehicleState) => (w.players.get(v.playerId)?.bot === false ? 0 : 1);
const order = (w: Field, a: VehicleState, b: VehicleState) => rank(w, a) - rank(w, b) || a.id - b.id;
export const matesOf = (w: Field, me: Me): VehicleState[] => [...w.vehicles.values()].filter((v) => v.alive && v.team === me.team && v.playerId !== me.id).sort((a, b) => order(w, a, b));
export function firstMate(w: Field, me: Me, from: Vector3 | null): VehicleState | null {
  const all = matesOf(w, me), far = (v: VehicleState) => (from ? v.pos.distanceToSquared(from) : 0);
  return all.sort((a, b) => rank(w, a) - rank(w, b) || far(a) - far(b))[0] ?? null;
}
export function nextMate(w: Field, me: Me, from: VehicleState, way: 1 | -1): VehicleState | null {
  const all = matesOf(w, me).filter((v) => v.id !== from.id);
  if (way < 0) all.reverse();
  return all.find((v) => order(w, v, from) * way > 0) ?? all[0] ?? null;
}

export class Ride {
  private readonly battle: Battle;
  private readonly station: Station;

  constructor(battle: Battle, station: Station) { this.battle = battle; this.station = station; }

  get on(): boolean { return this.battle.watched !== null; }
  get possible(): boolean { const { session, me } = this.battle; return !!session && !!me && matesOf(session.world, me).length > 0; }

  start(from: Vector3 | null): boolean {
    const { session, me } = this.battle, v = session && me && firstMate(session.world, me, from);
    if (v) this.join(v);
    return !!v;
  }
  turn(way: 1 | -1) {
    const { session, me, watched } = this.battle, v = session && me && watched && nextMate(session.world, me, watched, way);
    if (v) this.join(v);
  }
  update(): boolean {
    const { session, me, watched } = this.battle;
    if (!session || !me || !watched) return false;
    const w = session.world, there = w.vehicles.get(watched.id), v = there ?? watched;
    if (v.team === me.team && (v.alive ? there : w.time - v.diedAt < LINGER_S)) { this.battle.watched = v; return true; }
    const next = nextMate(w, me, watched, 1);
    if (next) this.join(next);
    return next !== null || w.phase === 'ended';
  }
  stop() {
    if (!this.on) return;
    this.battle.watched = null;
    this.battle.session?.watch?.(null);
    if (this.station.view === 'ride') this.station.view = 'spectate';
  }
  private join(v: VehicleState) {
    this.battle.watched = v;
    this.battle.session!.watch?.(v.id);
    this.station.ride(v);
  }

  get words(): RideWords | null {
    const { session, me, watched: v } = this.battle;
    if (!session || !me || !v) return null;
    const w = session.world;
    return { id: v.id, name: v.name, team: v.team, vehicle: getDef(v.defId).name, backS: w.phase === 'ended' ? null : Math.max(0, Math.ceil(me.respawnAt - w.time)) };
  }
}
