import { Quaternion, Vector3 } from 'three';
import { DEG } from '../../core/math.ts';
import type { BattleMap, MapProp } from '../../world/types.ts';
import type { PlayerState, VehicleState, WorldState } from '../../core/types/state.ts';
import type { SpawnOptions } from '../../core/types/input.ts';
import type { Team, VehicleId } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { BLOC } from '../../content/blocs.ts';
import { NUKE_KILLS, enlisted, fielded, getDef, isSled, mayField, nukeCarrier, startsForward } from '../../content/index.ts';
import { cleanLook } from '../../content/looks.ts';
import { readyFlaps } from '../air/flaps.ts';
import { fitness, freshParts } from '../damage/index.ts';
import { SORTIE_RISE, SP, SPAWN_PROTECT_S } from './consts.ts';
import { emit, isAir, notice, type Core, type VehRt } from './core.ts';
import { isSecondary, isStore } from './fire.ts';
import { loadout, mixError, needsStores } from './loadout.ts';
import { facing } from './movement.ts';
import { freeRoam } from './size.ts';

export function spawnCost(def: VehicleDef, opts: Pick<SpawnOptions, 'point' | 'nuke' | 'stores'>, player: Pick<PlayerState, 'sorties'>): number {
  if (opts.nuke) return 0;
  if (def.kind === 'ground') return def.cost;
  const base = def.cost + (opts.stores === 'guns' ? 0 : def.storesCost ?? 0);
  return Math.round((base * (opts.point === 'runway' ? SP.runwayDiscount : 1) * (1 + SORTIE_RISE * player.sorties)) / 5) * 5;
}
export const cheapestGround = ({ era, blocs }: Pick<WorldState, 'era' | 'blocs'>, team: Team): number => Math.min(...enlisted({ era, blocs }, team).filter((d) => d.kind === 'ground' && !isSled(d)).map((d) => d.cost));

/** Must stay pure: clients call it on replicated state. */
export function spawnError(world: WorldState, map: BattleMap, playerId: string, defId: VehicleId, opts: SpawnOptions): string | null {
  const p = world.players.get(playerId);
  if (!p) return 'Unknown player';
  let def: VehicleDef;
  try { def = getDef(defId); } catch { return 'Unknown vehicle'; }
  if (world.phase === 'ended') return 'The battle is over';
  if (p.vehicleId !== null && world.vehicles.get(p.vehicleId)?.alive) return 'You are already in the field';
  if (p.respawnAt > world.time) return `Redeploying in ${Math.ceil(p.respawnAt - world.time)} s`;
  if (def.era !== world.era) return `${def.name} does not serve in this battle`;
  if (!opts?.nuke && !mayField(world, p.team, def)) return world.sleds ? 'Only sleds in this battle' : `The ${def.name} does not fight for ${BLOC[world.blocs![p.team]].the}`;
  const point: unknown = opts?.point;
  if (!startsForward(def)) { if (point !== 'air' && point !== 'runway') return 'Choose an airspawn or the runway'; }
  else if (typeof point !== 'number' || !map.spawns[p.team].ground[point]) return 'Choose a ground spawn point';
  if (opts.nuke) {
    const carrier = nukeCarrier(world, p.team);
    if (defId !== carrier) return `Only the ${getDef(carrier).name} carries the strike`;
    if (p.nukeUsed) return 'The nuclear strike has already been used';
    if (!p.nukeReady) return `The nuclear strike unlocks at ${NUKE_KILLS} kills`;
    if (world.phase !== 'battle') return 'The battle has not started';
  }
  const mix = mixError(def, opts.ammo);
  if (mix) return mix;
  if (def.kind === 'air' && opts.stores === 'guns' && !opts.nuke && needsStores(def)) return `The ${def.name} does not fly without its bombs`;
  const cost = spawnCost(def, opts, p);
  if (p.sp < cost) return `Not enough spawn points: ${cost} needed, ${Math.floor(p.sp)} available`;
  return null;
}

const near: MapProp[] = [], n = new Vector3(), FLAT = Math.cos(9 * DEG);
function clearGround(c: Core, x: number, z: number, r: number, level = 0.86) {
  if (Math.abs(x) > c.map.groundHalf - 5 || Math.abs(z) > c.map.groundHalf - 5) return false;
  if (c.map.height(x, z) < c.map.waterLevel + 0.4 || c.map.normal(x, z, n).y < level) return false;
  for (const o of c.vehs.values()) if ((!isAir(o.def) || o.def.rotor) && Math.hypot(o.v.pos.x - x, o.v.pos.z - z) < r + Math.hypot(o.def.dims[0], o.def.dims[2]) / 2 + 1) return false;
  return !c.map.queryProps(x, z, r + 1, near).some((p) => p.solid && !c.world.destroyed.has(p.id));
}
function placeGround(c: Core, team: Team, index: number, def: VehicleDef): { x: number; z: number; yaw: number } | null {
  const s = c.map.spawns[team].ground[index], disc = def.kind === 'air' ? def.rotor!.radius : 0, r = disc ? disc + 2.5 : Math.hypot(def.dims[0], def.dims[2]) / 2, side = c.rng.chance(0.5) ? 1 : -1;
  const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
  for (const tight of disc ? [r, disc + 0.5] : [r, r * 0.6]) for (let row = 0; row < 7; row++) for (let k = 0; k < 11; k++) {
    const lat = Math.ceil(k / 2) * (k % 2 ? 1 : -1) * side * 10, back = (row % 2 ? -Math.ceil(row / 2) : row / 2) * 13;
    const x = s.x - fx * back + fz * lat, z = s.z - fz * back - fx * lat;
    if (clearGround(c, x, z, tight, disc ? FLAT : undefined)) return { x, z, yaw: s.yaw };
  }
  return null;
}

export function deploy(c: Core, playerId: string, defId: VehicleId, opts: SpawnOptions): string | null {
  const err = spawnError(c.world, c.map, playerId, defId, opts);
  if (err) return err;
  const p = c.world.players.get(playerId)!, map = c.map, id0 = fielded(defId, map.climate), def = getDef(id0), w = c.world, now = w.time;
  const pos = new Vector3(), quat = new Quaternion(), vel = new Vector3(), runway = opts.point === 'runway' && !opts.nuke;
  if (startsForward(def)) {
    const at = placeGround(c, p.team, opts.point as number, def);
    if (!at) return 'No room left at that spawn point';
    pos.set(at.x, map.height(at.x, at.z) + (def.kind === 'air' ? def.gearHeight : 0), at.z);
    facing(at.yaw, map.normal(at.x, at.z, n), quat);
  } else if (def.kind === 'air' && runway) {
    const f = map.spawns[p.team].airfield, fx = Math.sin(f.yaw), fz = Math.cos(f.yaw);
    const slot = Array.from({ length: 10 }, (_, i) => i).find((i) => {
      const back = f.length / 2 - 50 - i * 45;
      pos.set(f.x - fx * back, 0, f.z - fz * back);
      for (const { v: o } of c.vehs.values()) {
        const dx = o.pos.x - pos.x, dz = o.pos.z - pos.z, rolling = o.vel.x * fx + o.vel.z * fz > 2;
        if (o.pos.y > map.height(pos.x, pos.z) + 40) continue;
        if (Math.hypot(dx, dz) < 38 || (rolling && dx * fx + dz * fz < 0 && Math.abs(dx * fz - dz * fx) < 38)) return false;
      }
      return true;
    });
    if (slot === undefined) return 'The runway is occupied';
    pos.y = map.height(pos.x, pos.z) + def.gearHeight;
    facing(f.yaw, null, quat);
  } else if (def.kind === 'air') {
    const s = map.spawns[p.team].air, fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
    for (let i = 0; i < 24; i++) {
      const lat = Math.ceil(i / 2) * (i % 2 ? 1 : -1) * 90;
      pos.set(s.x + fz * lat - fx * Math.abs(lat) * 0.5, s.alt + (i % 3) * 40, s.z - fx * lat - fz * Math.abs(lat) * 0.5);
      let ok = true;
      for (const o of c.vehs.values()) if (isAir(o.def) && o.v.pos.distanceToSquared(pos) < 75 * 75) { ok = false; break; }
      if (ok) break;
    }
    pos.y = Math.max(pos.y, map.height(pos.x, pos.z) + 400);
    facing(s.yaw, null, quat);
    vel.set(0, 0, Math.min(def.cornerMs, def.vne * 0.75)).applyQuaternion(quat);
  }

  const air = isAir(def), parked = runway || startsForward(def), id = c.nextId++, bomb = def.weapons.findIndex((k) => k.kind === 'nuke');
  const ammoCap = loadout(def, opts), first = ammoCap.map((q) => Math.max(0, q.findIndex((k) => k > 0)));
  const stores = def.weapons.findIndex((k, i) => isStore(k) && ammoCap[i].some((q) => q > 0));
  const v: VehicleState = {
    id, defId: id0, look: cleanLook(opts.look, def.kind), playerId, name: p.name, bot: p.bot, team: p.team, alive: true, bornAt: now, diedAt: 0, deathCause: null,
    pos, quat, vel, angVel: new Vector3(), turretYaw: 0, gunPitch: 0, trackL: 0, trackR: 0, rpm: air && def.rotor ? 0 : 0.2, gear: 1, grounded: parked, spread: 0.5,
    throttle: parked ? 0 : 0.9, afterburner: false, gLoad: 1, aoa: 0, stick: new Vector3(), gearDown: air && parked, gEffect: 0, flares: air ? def.flares : 0, ...(air ? { fuel: 1 } : {}), ...(!air || !def.flaps ? {} : runway ? readyFlaps(def) : { flaps: 0, flapsSet: 0 as const }),
    weapons: def.weapons.map((k, i) => ({
      ammo: [...ammoCap[i]], loaded: first[i], next: first[i], reload: 0, reloadTotal: k.reloadS, magazine: k.magazine ? Math.min(k.magazine, ammoCap[i][first[i]] ?? 0) : 1, muzzle: 0,
    })),
    activeWeapon: air ? (opts.nuke && bomb >= 0 ? bomb : Math.max(0, stores)) : Math.max(0, def.weapons.findIndex((k) => !isSecondary(def, k))),
    ...freshParts(def), fire: 0, repair: { kind: 'none', left: 0, total: 0 }, fpe: air ? 0 : def.fpe, smoke: air ? 0 : def.smokeSalvos,
    rangeM: null, lock: null, spottedUntil: 0, invulnerableUntil: now + SPAWN_PROTECT_S,
  };
  const rt: VehRt = {
    v, def, fit: fitness(v, def), radius: Math.hypot(...def.dims) / 2 + (def.kind === 'ground' ? def.gun.barrelLength * 0.7 : 1), dead: false, nuke: !!opts.nuke,
    trigger: def.weapons.map(() => false), cool: def.weapons.map(() => 0), burst: def.weapons.map(() => null), ammoCap, owed: [], smokeSupply: 0, fpeSupply: 0, ranging: 0,
    damage: new Map(), lastHitBy: null, fireBy: null, rewardAt: new Map(), scout: null, markAgainAt: 0, outS: 0, lockLos: false, lockCheck: 0, flaredAt: -99, turrets: [],
    history: null, poseAt: now, poseOf: now, poseBudget: 3,
  };
  if (bomb >= 0) ammoCap[bomb] = ammoCap[bomb]!.map(() => 0);
  w.vehicles.set(id, v);
  c.vehs.set(id, rt);
  p.sp -= spawnCost(def, opts, p);
  if (air && !opts.nuke && !freeRoam(w)) p.sorties++;
  p.vehicleId = id;
  p.fought = true;
  emit(c, { t: 'spawn', vehicleId: id });
  if (opts.nuke) {
    p.nukeReady = false;
    p.nukeUsed = true;
    emit(c, { t: 'nuke', stage: 'inbound', team: p.team, by: p.name, vehicleId: id, pos: [pos.x, pos.y, pos.z] });
    for (const o of w.players.values()) notice(c, o.id, o.team === p.team ? `${p.name} is flying the nuclear strike. Protect the ${def.name}` : `Nuclear strike inbound. Shoot down the ${def.name}`, o.team === p.team ? 'good' : 'bad');
  }
  return null;
}
