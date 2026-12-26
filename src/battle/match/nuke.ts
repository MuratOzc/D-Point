import { Vector3 } from 'three';
import { damp, v3 } from '../../core/math.ts';
import { DEFAULT_NUKE, NUKE, RESTART_S } from './consts.ts';
import { blameOf, emit, isAir, notice, playerOf, type Core, type ShellRt, type VehRt } from './core.ts';
import { endMatch, killVehicle, reward } from './kill.ts';
import { startWave } from './structures.ts';
import { drop, launch } from './shells.ts';

export const nukeWeapon = (rt: VehRt): number => rt.def.weapons.findIndex((w) => w.kind === 'nuke');

export function releaseNuke(c: Core, rt: VehRt): boolean {
  const { v } = rt, half = c.map.groundHalf, agl = v.pos.y - c.map.height(v.pos.x, v.pos.z);
  if (!rt.nuke || c.world.phase !== 'battle') return false;
  if (Math.abs(v.pos.x) > half || Math.abs(v.pos.z) > half) { notice(c, v.playerId, 'Release only over the battle area', 'bad'); return false; }
  if (agl < NUKE.minAglM) { notice(c, v.playerId, 'Too low to release', 'bad'); return false; }
  const i = nukeWeapon(rt), shell = rt.def.weapons[i]?.ammo[0]?.shell ?? DEFAULT_NUKE;
  if (i >= 0) v.weapons[i].ammo[0] = 0;
  rt.nuke = false;
  const sh = launch(c, { shell, by: blameOf(v, shell.name), pos: new Vector3(0, -2, 0).applyQuaternion(v.quat).add(v.pos), vel: v.vel, advance: 0 });
  sh.sinkMs = Math.max(2, agl - NUKE.burstAglM) / NUKE.fallS;
  const p = playerOf(c, v);
  emit(c, { t: 'nuke', stage: 'released', team: v.team, by: p?.name ?? v.name, vehicleId: v.id, pos: v3(sh.s.pos) });
  return true;
}

export function stepNuke(c: Core, sh: ShellRt, dt: number): void {
  const s = sh.s;
  s.vel.x = damp(s.vel.x, 0, 0.55, dt);
  s.vel.z = damp(s.vel.z, 0, 0.55, dt);
  s.vel.y = damp(s.vel.y, -sh.sinkMs, 1.5, dt);
  s.pos.addScaledVector(s.vel, dt);
  s.dist += s.vel.length() * dt;
  if (s.pos.y - c.map.height(s.pos.x, s.pos.z) > NUKE.burstAglM && s.age < NUKE.fallS * 1.6) return;
  drop(c, sh);
  if (c.world.phase !== 'battle') return;
  emit(c, { t: 'nuke', stage: 'detonated', team: s.team, by: sh.by.name, vehicleId: s.ownerId, pos: v3(s.pos) });
  startWave(c, s.pos);
  const half = c.map.groundHalf * 1.05;
  for (const rt of [...c.vehs.values()]) {
    const p = rt.v.pos;
    if (rt.dead || rt.v.playerId === sh.by.playerId || Math.abs(p.x) > half || Math.abs(p.z) > half) continue;
    if (isAir(rt.def) && p.y - c.map.height(p.x, p.z) > 2500) continue;
    killVehicle(c, rt, 'nuke', sh.by);
  }
  reward(c, sh.by.playerId, 'Nuclear strike', 0, 1500);
  endMatch(c, s.team, 'nuke', NUKE.viewS + RESTART_S);
}
