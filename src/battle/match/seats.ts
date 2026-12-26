import type { PlayerState, WorldState } from '../../core/types/state.ts';
import type { Team } from '../../core/types/ids.ts';
import { heliMem } from '../air/heli.ts';
import { airMem } from '../air/state.ts';
import type { Core, VehRt } from './core.ts';
import { removeVehicle } from './wrecks.ts';

export const SIDE_WAIT_S = 10;

const OPEN_S = 120;
export const SIDES_LOCKED = 'Sides are locked after the first two minutes';
export const sidesOpenS = (w: Pick<WorldState, 'phase' | 'clock' | 'lastsS'>, p: Pick<PlayerState, 'fought'>): number =>
  !p.fought || w.phase === 'ended' ? Infinity : w.phase === 'warmup' ? w.clock + OPEN_S : Math.max(0, OPEN_S - w.lastsS + w.clock);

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
  if (!p || p.team === team) return null;
  if (sidesOpenS(w, p) <= 0) return SIDES_LOCKED;
  if (p.vehicleId !== null && w.vehicles.get(p.vehicleId)?.alive) return 'Leave your vehicle before you change sides';
  if (p.vehicleId !== null || p.deaths > 0) p.respawnAt = Math.max(p.respawnAt, w.time + SIDE_WAIT_S);
  p.vehicleId = null;
  p.team = team;
  return null;
}
