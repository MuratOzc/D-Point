import { Vector3 } from 'three';
import { clamp, damp, v3 } from '../../core/math.ts';
import { DEFAULT_NUKE, NUKE, RESTART_S } from './consts.ts';
import { blameOf, emit, isAir, notice, playerOf, type Core, type ShellRt, type VehRt } from './core.ts';
import { endMatch, killVehicle, reward } from './kill.ts';
import { startWave } from './structures.ts';
import { drop, launch } from './shells.ts';

const _at = new Vector3(), _segA = new Vector3(), _segB = new Vector3(), _hit = new Vector3(), _nrm = new Vector3();
const BREAK_TNT_KG = 1.5;
const floorY = (c: Core, x: number, z: number) => Math.max(c.map.height(x, z), c.map.waterLevel);

export const nukeWeapon = (rt: VehRt): number => rt.def.weapons.findIndex((w) => w.kind === 'nuke');

export function releaseNuke(c: Core, rt: VehRt): boolean {
  const { v } = rt, half = c.map.groundHalf, agl = v.pos.y - floorY(c, v.pos.x, v.pos.z);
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
  if (s.pos.y - floorY(c, s.pos.x, s.pos.z) > NUKE.burstAglM && s.age < NUKE.fallS * 1.6) return;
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

export function hitNuke(c: Core, sh: ShellRt, from: Vector3, dir: Vector3, len: number, maxDist: number, dt: number, rewind: number): boolean {
  const s = sh.s, def = s.def;
  if (def.type === 'NUKE' || def.type === 'BOMB' || def.type === 'GBU') return false;
  let target: ShellRt | null = null, bestT = maxDist;
  const r = NUKE.hitRadiusM + (def.proximityM && s.dist >= 60 ? def.proximityM : 0), rSq = r * r;
  for (const nuke of c.shells.values()) {
    if (nuke.s.def.type !== 'NUKE' || nuke.s.team === s.team) continue;
    _at.copy(nuke.s.pos);
    if (rewind > 0) _at.addScaledVector(nuke.s.vel, -rewind);
    _segA.copy(from).addScaledVector(nuke.s.vel, dt);
    _segB.copy(s.pos).sub(_segA);
    const lenSq = _segB.lengthSq(), frac = lenSq > 1e-8 ? clamp(_hit.copy(_at).sub(_segA).dot(_segB) / lenSq, 0, 1) : 0;
    const dist = frac * len;
    if (dist > bestT || _hit.copy(_segA).addScaledVector(_segB, frac).distanceToSquared(_at) > rSq) continue;
    bestT = dist;
    target = nuke;
  }
  if (!target) return false;
  _hit.copy(from).addScaledVector(dir, bestT);
  _nrm.copy(_hit).sub(target.s.pos);
  if (_nrm.lengthSq() > 1e-8) _nrm.normalize(); else _nrm.copy(dir).negate();
  target.hp -= def.caliberMm * 2.8 + def.tntKg * 40;
  emit(c, { t: 'impact', pos: v3(_hit), normal: v3(_nrm), surface: 'metal', shell: def, dir: v3(dir) });
  if (def.tntKg >= 0.03 && target.hp > 0) emit(c, { t: 'explosion', pos: v3(_hit), tntKg: def.tntKg, surface: 'air' });
  drop(c, sh);
  if (target.hp > 0) return true;
  drop(c, target);
  if (c.world.phase !== 'battle') return true;
  emit(c, { t: 'explosion', pos: v3(target.s.pos), tntKg: BREAK_TNT_KG, surface: 'air' });
  emit(c, { t: 'nuke', stage: 'stopped', team: target.s.team, by: sh.by.name, vehicleId: sh.by.vehicleId, pos: v3(target.s.pos) });
  reward(c, sh.by.playerId, 'Strike stopped', 250, 400);
  return true;
}
