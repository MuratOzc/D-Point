import type { PlayerState, WorldState } from '../../core/types/state.ts';
import type { Team } from '../../core/types/ids.ts';
import { BLOC } from '../../content/blocs.ts';
import { getDef } from '../../content/index.ts';
import { heliMem } from '../air/heli.ts';
import { airMem } from '../air/state.ts';
import type { Core, VehRt } from './core.ts';
import { removeVehicle } from './wrecks.ts';

export const SIDE_WAIT_S = 10;

export const SIDES_S = 60;
export const SIDES_LOCKED = 'Sides can no longer be changed';
export const sidesOpenS = (w: Pick<WorldState, 'phase' | 'time' | 'sidesUntil'>, p: Pick<PlayerState, 'choosing'>): number =>
  p.choosing || w.phase === 'ended' ? Infinity : Math.max(0, w.sidesUntil - w.time);
/** Without countries `own` is the side that is drawn blue. */
export const sideName = (w: Pick<WorldState, 'blocs'>, team: Team, own: Team = 'blue'): string => (w.blocs ? BLOC[w.blocs[team]].name : team === own ? 'Blue' : 'Red');
export const peopleOn = (w: Pick<WorldState, 'players'>, team: Team): PlayerState[] => [...w.players.values()].filter((p) => !p.bot && !p.choosing && p.team === team);
/** Why this player cannot fight for that side now. Must stay pure: clients call it on replicated state. */
export function sideShut(w: WorldState, p: PlayerState, team: Team): string | null {
  if (!p.choosing && p.team === team) return null;
  if (sidesOpenS(w, p) <= 0) return SIDES_LOCKED;
  if (w.places !== undefined && peopleOn(w, team).filter((o) => o !== p).length >= w.places) return `${sideName(w, team)} is full`;
  return w.phase === 'battle' && p.vehicleId !== null && w.vehicles.get(p.vehicleId)?.alive ? 'Leave your vehicle before you change sides' : null;
}

export function withdraw(c: Core, id: string): void {
  const p = c.world.players.get(id), v = p?.vehicleId == null ? undefined : c.world.vehicles.get(p.vehicleId);
  if (v?.alive) removeVehicle(c, v.id);
  c.world.players.delete(id);
  c.inputs.delete(id);
  c.players.delete(id);
}
export function takeOver(c: Core, from: string, to: string): VehRt | null {
  const a = c.world.players.get(from), b = c.world.players.get(to), v = a?.vehicleId == null ? undefined : c.world.vehicles.get(a.vehicleId);
  if (!a || !b || !v?.alive || a.team !== b.team) return null;
  a.vehicleId = null;
  b.vehicleId = v.id;
  b.fought = true;
  Object.assign(v, { playerId: b.id, name: b.name, bot: b.bot });
  const rt = c.vehs.get(v.id)!, last = c.inputs.get(from);
  Object.assign(rt, { poseAt: 0, poseOf: 0, recent: [], unshown: 0 });
  delete rt.fired;
  delete rt.stood;
  delete rt.fateRefused;
  if (b.bot) { airMem.delete(v); heliMem.delete(v); }
  if (last) c.inputs.set(to, { ...last, aim: last.aim.clone(), fire: false, fireSecondary: false });
  return rt;
}
export function changeSide(c: Core, id: string, team: Team): string | null {
  const w = c.world, p = w.players.get(id);
  if (!p) return null;
  const why = sideShut(w, p, team);
  if (why) return why;
  p.choosing = false;
  if (p.team === team) return null;
  const v = p.vehicleId === null ? undefined : w.vehicles.get(p.vehicleId);
  if (v?.alive) { removeVehicle(c, v.id); p.sp += getDef(v.defId).cost; }
  if (w.phase !== 'warmup' && (p.vehicleId !== null || p.deaths > 0)) p.respawnAt = Math.max(p.respawnAt, w.time + SIDE_WAIT_S);
  p.vehicleId = null;
  p.team = team;
  return null;
}
