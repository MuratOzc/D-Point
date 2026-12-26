import { Quaternion, Vector3 } from 'three';
import { clamp, groupPose, v3, type GroupPose } from '../../core/math.ts';
import { RADIO_MSGS } from '../../core/types/input.ts';
import type { BattleMap } from '../../world/types.ts';
import type { ModuleType } from '../../core/types/armour.ts';
import type { PlayerAction, RadioMsg } from '../../core/types/input.ts';
import type { PlayerState, WorldState } from '../../core/types/state.ts';
import type { Team } from '../../core/types/ids.ts';
import { getDef } from '../../content/index.ts';
import { indicated, pressFlaps } from '../air/flaps.ts';
import { sweepVehicle } from '../damage/index.ts';
import { ARTY, REWARD, SP, SPOT_S } from './consts.ts';
import { blameOf, emit, inputOf, isAir, kmh, may, mountOf, notice, type Core, type VehRt } from './core.ts';
import { isSecondary, isStore, selectAmmo, selectSalvo } from './fire.ts';
import { aimLine, distract } from './guide.ts';
import { killVehicle, reward } from './kill.ts';
import { hasRadar, startLock } from './lock.ts';
import { BOT_REPORT_S, markFoe } from './marks.ts';
import { freeRoam } from './size.ts';
import { smokeBlocks } from './smoke.ts';
import { tow } from './tows.ts';

const pose: GroupPose = { pos: new Vector3(), quat: new Quaternion() };
const a = new Vector3(), b = new Vector3(), dir = new Vector3();
const RADIO = new Set<RadioMsg>(RADIO_MSGS);
const LASED_STEP = Math.PI / 12, LRF_S = 0.6, OPTICAL_S = 2.5, REPAIR_KMH = 5, SCOUT_M = 2600;
const DAMAGED = 0.6;

export function act(c: Core, id: string, x: PlayerAction): void {
  const w = c.world, p = w.players.get(id);
  if (!p || !x || typeof x !== 'object') return;
  if (x.type === 'chat') {
    const text = String(x.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 160);
    if (!text || !may(c, id, 'chat')) return;
    emit(c, { t: 'chat', text, by: p.name, team: p.team, teamOnly: !!x.teamOnly });
    return;
  }
  if (x.type === 'radio') {
    if (!RADIO.has(x.msg) || !may(c, id, 'radio')) return;
    emit(c, { t: 'radio', msg: x.msg, team: p.team, by: p.name });
    return;
  }
  if (x.type === 'ping') {
    if (!Number.isFinite(x.x) || !Number.isFinite(x.z) || !may(c, id, 'mark')) return;
    emit(c, { t: 'ping', x: clamp(x.x, -c.map.airHalf, c.map.airHalf), z: clamp(x.z, -c.map.airHalf, c.map.airHalf), team: p.team, by: p.name });
    return;
  }
  const rt = p.vehicleId === null ? undefined : c.vehs.get(p.vehicleId);
  if (!rt || rt.dead) return;
  const { v, def } = rt;
  switch (x.type) {
    case 'selectWeapon': {
      const k = def.weapons[x.weapon];
      if (!k || rt.burst[v.activeWeapon] || (isAir(def) ? !isStore(k) : isSecondary(def, k))) return;
      v.activeWeapon = x.weapon;
      return;
    }
    case 'salvo': selectSalvo(rt, x.weapon, x.count); return;
    case 'selectAmmo': selectAmmo(rt, x.weapon, x.ammo); return;
    case 'repair': startRepair(c, rt); return;
    case 'extinguish': extinguish(c, rt); return;
    case 'smoke': smoke(c, rt); return;
    case 'range':
      if (isAir(def)) return;
      if (rt.ranging <= 0) rt.ranging = def.optics.lrf ? LRF_S : OPTICAL_S;
      if (hasRadar(rt) && !v.lock) startLock(c, rt, true);
      return;
    case 'scout': scout(c, rt, x.targetId); return;
    case 'flares': flares(c, rt); return;
    case 'tow': tow(c, rt); return;
    case 'flaps': {
      if (!isAir(def) || (c.external && !v.bot)) return;
      const no = pressFlaps(v, def, indicated(v));
      if (no) notice(c, id, no, 'bad');
      return;
    }
    case 'gear': if (isAir(def) && !v.grounded) v.gearDown = !v.gearDown; return;
    case 'lock': startLock(c, rt); return;
    case 'artillery': artillery(c, rt, x.x, x.z); return;
    case 'bail': if (may(c, id, 'bail')) killVehicle(c, rt, 'bailout', null); return;
  }
}

const TRACK = new Set<ModuleType>(['track_l', 'track_r']);
export function repairSeconds(rt: Pick<VehRt, 'v' | 'def'>): number {
  let s = 0;
  rt.def.modules.forEach((m, i) => {
    const st = rt.v.modules[i], f = st.hp / st.max;
    if (f >= DAMAGED || (m.type === 'ammo' && f <= 0)) return;
    s += TRACK.has(m.type) ? 8 + 6 * (1 - f / DAMAGED) : 4 + 5 * (1 - f / DAMAGED);
  });
  return s > 0 ? clamp(s, 8, 45) : 0;
}
function startRepair(c: Core, rt: VehRt) {
  const { v } = rt;
  if (v.repair.kind === 'repair') return;
  if (isAir(rt.def)) { notice(c, v.playerId, `Land and stop ${rt.def.rotor ? 'where you started' : 'on your airfield'} for repairs`); return; }
  if (v.repair.kind === 'extinguish') return;
  if (v.fire > 0) { notice(c, v.playerId, 'Put the fire out first', 'bad'); return; }
  if (kmh(v) > REPAIR_KMH) { notice(c, v.playerId, 'Stop to repair', 'bad'); return; }
  const s = repairSeconds(rt);
  if (s <= 0) { notice(c, v.playerId, 'Nothing to repair'); return; }
  v.repair.kind = 'repair';
  v.repair.left = v.repair.total = s;
}
function extinguish(c: Core, rt: VehRt) {
  const { v } = rt;
  if (v.fire <= 0 || v.repair.kind === 'extinguish') return;
  if (v.fpe <= 0) { notice(c, v.playerId, 'No extinguishers left', 'bad'); return; }
  v.fpe--;
  v.repair.kind = 'extinguish';
  v.repair.left = v.repair.total = 2;
}
export function watchRepair(c: Core, rt: VehRt): void {
  const { v } = rt;
  if (v.repair.kind !== 'repair' || (kmh(v) <= REPAIR_KMH && v.fire <= 0)) return;
  v.repair.kind = 'none';
  v.repair.left = v.repair.total = 0;
  notice(c, v.playerId, 'Repair interrupted', 'bad');
}

function smoke(c: Core, rt: VehRt) {
  const { v, def } = rt, modern = def.era === 'modern';
  if (isAir(def) || v.smoke <= 0) { if (!isAir(def)) notice(c, v.playerId, 'No smoke left', 'bad'); return; }
  v.smoke--;
  groupPose(v, mountOf(def), 'turret', pose);
  dir.set(0, 0, 1).applyQuaternion(pose.quat);
  const yaw = Math.atan2(dir.x, dir.z), n = modern ? 6 : 4, reach = modern ? 34 : 27;
  for (let i = 0; i < n; i++) {
    const at = yaw + ((i / (n - 1)) * 2 - 1) * (modern ? 0.85 : 0.6), r = reach * c.rng.range(0.9, 1.1), px = v.pos.x + Math.sin(at) * r, pz = v.pos.z + Math.cos(at) * r;
    const cloud = { id: c.nextId++, pos: new Vector3(px, c.map.height(px, pz) + 3, pz), radius: c.rng.range(8, 9.5), bornAt: c.world.time, lifeS: modern ? 24 : 21 };
    c.world.smokes.push(cloud);
    emit(c, { t: 'smoke', cloud, vehicleId: v.id });
  }
}

export function stepRanging(c: Core, rt: VehRt, dt: number): void {
  if (rt.ranging <= 0) return;
  rt.ranging -= dt;
  if (rt.ranging > 0 || isAir(rt.def)) return;
  const { v, def } = rt, laser = def.optics.lrf, max = laser ? 5000 : 2500;
  if (!rt.fit.canSee) { notice(c, v.playerId, 'Optics out of action', 'bad'); return; }
  aimLine(rt, inputOf(c, v)!, a, dir);
  a.addScaledVector(dir, def.gun.barrelLength * 0.4);
  let t = c.map.raycastTerrain(a, dir, max);
  const prop = c.map.raycastProps(a, dir, t < 0 ? max : t, c.world.destroyed, true);
  if (prop) t = prop.dist;
  b.copy(a).addScaledVector(dir, t < 0 ? max : t);
  let seen: VehRt | null = null;
  for (const o of c.vehs.values()) {
    if (o === rt) continue;
    const k = sweepVehicle(o.v, o.def, a, b);
    if (k >= 0 && (t < 0 || k < t)) { t = k; seen = o; }
  }
  if (laser && seen && !seen.dead && !isAir(seen.def) && seen.def.era === 'modern' && seen.v.team !== v.team) {
    const yaw = Math.atan2(v.pos.x - seen.v.pos.x, v.pos.z - seen.v.pos.z);
    emit(c, { t: 'lased', victimId: seen.v.id, bearing: Math.round(yaw / LASED_STEP) * LASED_STEP });
  }
  if (t < 0) { v.rangeM = null; notice(c, v.playerId, 'No range return'); return; }
  const err = laser ? c.rng.range(-2, 2) : t * clamp(c.rng.gauss() * 0.025, -0.06, 0.06), step = laser ? 5 : 50;
  v.rangeM = Math.max(step, Math.round((t + err) / step) * step);
}

function scout(c: Core, rt: VehRt, targetId: number) {
  const { v, def } = rt, t = c.vehs.get(targetId), now = c.world.time;
  if (!t || t.dead || t.v.team === v.team) return;
  a.set(0, isAir(def) ? 1 : def.dims[1] + 0.3, 0).applyQuaternion(v.quat).add(v.pos);
  b.set(0, t.def.dims[1] * 0.85, 0).applyQuaternion(t.v.quat).add(t.v.pos);
  if (a.distanceTo(b) > SCOUT_M || !c.map.visible(a, b, c.world.destroyed) || smokeBlocks(c.world, a, b)) { notice(c, v.playerId, 'Target not in view', 'bad'); return; }
  if (!may(c, v.playerId, 'scout')) return;
  const paid = `scout ${v.playerId}`, fresh = (!t.scout || t.scout.until < now) && now - (t.rewardAt.get(paid) ?? -99) >= REWARD.scoutAgainS;
  t.scout = { by: v.playerId, until: now + SPOT_S };
  t.v.spottedUntil = Math.max(t.v.spottedUntil, now + SPOT_S);
  if (!v.bot || now >= c.reportAt[v.team]) {
    if (v.bot) c.reportAt[v.team] = now + BOT_REPORT_S;
    markFoe(c, t, 'spotted', v);
  }
  if (!fresh) return;
  t.rewardAt.set(paid, now);
  reward(c, v.playerId, 'Target scouted', REWARD.scout[0], REWARD.scout[1]);
}

function flares(c: Core, rt: VehRt) {
  const { v, def } = rt, now = c.world.time;
  if (!isAir(def) || v.flares <= 0 || now - rt.flaredAt < 0.25) return;
  rt.flaredAt = now;
  const n = Math.min(2, v.flares);
  v.flares -= n;
  for (let i = 0; i < n; i++) {
    const vel = new Vector3((i ? -1 : 1) * 22, -16, -12).applyQuaternion(v.quat).add(v.vel);
    const flare = { pos: new Vector3(i ? -0.8 : 0.8, -0.5, -def.dims[2] * 0.3).applyQuaternion(v.quat).add(v.pos), vel, bornAt: now };
    c.flares.push(flare);
    emit(c, { t: 'flare', vehicleId: v.id, pos: v3(flare.pos), vel: v3(vel) });
    if (i === 0) distract(c, rt, flare);
  }
}

export interface ArtilleryOffer { cost: number; readyInS: number; can: boolean; reason: string | null; }
export function artilleryOffer(w: WorldState, p: PlayerState): ArtilleryOffer {
  const v = p.vehicleId === null ? undefined : w.vehicles.get(p.vehicleId), readyInS = Math.max(0, p.artilleryAt - w.time), cost = readyInS > 0 ? SP.artillery : 0;
  const reason = w.phase !== 'battle' ? (w.phase === 'ended' ? 'The battle is over' : 'The battle has not begun')
    : !v?.alive ? 'No vehicle in the field'
    : isAir(getDef(v.defId)) ? 'Only ground commanders can call artillery'
    : p.sp < cost ? `Artillery ready in ${Math.ceil(readyInS)} s, or for ${cost} SP` : null;
  return { cost, readyInS, can: reason === null, reason };
}
export const artilleryRadius = (from: { x: number; z: number }, x: number, z: number): number =>
  ARTY.leastM + (ARTY.mostM - ARTY.leastM) * clamp((Math.hypot(x - from.x, z - from.z) - ARTY.nearM) / (ARTY.farM - ARTY.nearM), 0, 1);
export function artilleryRefusal(w: WorldState, map: BattleMap, team: Team, x: number, z: number): string | null {
  if (Math.abs(x) > map.groundHalf || Math.abs(z) > map.groundHalf) return 'Target is outside the battle area';
  return !freeRoam(w) && map.spawns[team === 'blue' ? 'red' : 'blue'].ground.some((s) => Math.hypot(s.x - x, s.z - z) < ARTY.spawnGuardM) ? 'Too close to the enemy deployment area' : null;
}
function artillery(c: Core, rt: VehRt, x: number, z: number) {
  const w = c.world, { v } = rt, p = w.players.get(v.playerId)!;
  if (!Number.isFinite(x) || !Number.isFinite(z)) return;
  const offer = artilleryOffer(w, p);
  if (offer.reason) { notice(c, p.id, offer.reason, 'bad'); return; }
  const refusal = artilleryRefusal(w, c.map, p.team, x, z);
  if (refusal) { notice(c, p.id, refusal, 'bad'); return; }
  p.sp -= offer.cost;
  p.artilleryAt = w.time + ARTY.cooldownS;
  const r = artilleryRadius(v.pos, x, z);
  c.barrages.push({ x, z, r, startAt: w.time + ARTY.delayS, left: ARTY.rounds, by: blameOf(v, 'Artillery') });
  emit(c, { t: 'artillery', x, z, r, team: p.team, by: p.name });
}
