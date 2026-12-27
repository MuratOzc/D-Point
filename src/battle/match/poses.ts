import { Quaternion, Vector3 } from 'three';
import { DEG, clamp, damp } from '../../core/math.ts';
import { pitchLimit } from '../../core/mount.ts';
import type { BattleMap } from '../../world/types.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { bloomOf, settleSpread } from '../ground/turret.ts';
import { HISTORY_S, TICK } from './consts.ts';
import { isAir, type Core, type VehRt } from './core.ts';

export interface PastPose { pos: Vector3; quat: Quaternion; turretYaw: number; gunPitch: number; }
const SLOTS = Math.ceil(HISTORY_S / TICK) + 2;
const W = 9;

/** Must match what other screens show at this tick, so a late pose is carried forward by `ago`. */
export function recordPose(c: Core, rt: VehRt, ago: number): void {
  const v = rt.v, i = (c.tick % SLOTS) * W;
  if (!rt.history) {
    rt.history = new Float64Array(SLOTS * W);
    for (let k = 0; k < SLOTS; k++) write(rt.history, k * W, v);
  }
  write(rt.history, i, v);
  for (const [k, u] of [v.vel.x, v.vel.y, v.vel.z].entries()) rt.history[i + k] += u * ago;
}
function write(h: Float64Array, i: number, v: VehicleState) {
  h[i] = v.pos.x; h[i + 1] = v.pos.y; h[i + 2] = v.pos.z;
  h[i + 3] = v.quat.x; h[i + 4] = v.quat.y; h[i + 5] = v.quat.z; h[i + 6] = v.quat.w;
  h[i + 7] = v.turretYaw; h[i + 8] = v.gunPitch;
}
export function posePast(c: Core, rt: VehRt, ago: number, out: PastPose): boolean {
  const h = rt.history;
  if (!h) return false;
  const back = Math.min(SLOTS - 1, Math.round(ago / TICK)), i = (((c.tick - back) % SLOTS) + SLOTS) % SLOTS * W;
  out.pos.set(h[i], h[i + 1], h[i + 2]);
  out.quat.set(h[i + 3], h[i + 4], h[i + 5], h[i + 6]);
  out.turretYaw = h[i + 7];
  out.gunPitch = h[i + 8];
  return true;
}

type Optional = 'angVel' | 'turretYaw' | 'gunPitch' | 'trackL' | 'trackR' | 'rpm' | 'gear' | 'grounded' | 'spread' | 'throttle' | 'afterburner' | 'gLoad' | 'aoa' | 'stick' | 'gearDown' | 'flaps' | 'flapsSet' | 'gEffect';
export type ClientPose = Pick<VehicleState, 'pos' | 'quat' | 'vel'> & Partial<Pick<VehicleState, Optional>> & {
  fate?: 'crash' | 'breakup' | 'drowned' | null;
  shot?: boolean;
};

export const topSpeed = (def: VehicleDef): number => (isAir(def) ? def.vne * 1.2 : (def.topKmh / 3.6) * 1.25 + 4);
const TRUST_SPREAD = 0.5;
const BUDGET_S = 0.6, SILENCE_S = 2, RECENT_S = 0.4;
const num = (x: number | undefined, lo: number, hi: number, was: number) => (x !== undefined && Number.isFinite(x) ? clamp(x, lo, hi) : was);
const finite = (...n: number[]) => n.every(Number.isFinite);
const step = new Vector3();

export function refillBudget(rt: VehRt, dt: number, now: number): void {
  const top = topSpeed(rt.def), quiet = clamp(now - rt.poseAt - 0.1, 0, SILENCE_S), cap = top * (BUDGET_S + 1.5 * quiet) + 3;
  rt.poseBudget = rt.poseBudget > cap ? Math.max(cap, rt.poseBudget - top * 2 * dt) : Math.min(cap, rt.poseBudget + top * (quiet > 0 ? 2.6 : 1.08) * dt);
}
export function stepBloom(rt: VehRt, dt: number): void {
  const { v, def } = rt;
  if (def.kind !== 'ground') return;
  const at = (rt.stood ??= v.pos.clone());
  rt.pace = damp(rt.pace ?? 0, at.distanceTo(v.pos) / dt, 8, dt);
  at.copy(v.pos);
  rt.bloom = settleSpread(def, rt.bloom ?? 0, bloomOf(def, rt.fit, rt.pace, 0, 0, 0), dt);
}
function remember(rt: VehRt, now: number) {
  const r = (rt.recent ??= []);
  while (r.length && r[0].at < now - RECENT_S) r.shift();
  r.push({ at: now, vel: rt.v.vel.clone(), grounded: rt.v.grounded });
}
export function acceptPose(rt: VehRt, map: BattleMap, p: ClientPose, now: number): boolean {
  const { v, def } = rt, top = topSpeed(def);
  if (!finite(p.pos.x, p.pos.y, p.pos.z, p.quat.x, p.quat.y, p.quat.z, p.quat.w, p.vel.x, p.vel.y, p.vel.z)) return false;
  const moved = step.copy(p.pos).sub(v.pos).length();
  if (moved > rt.poseBudget || p.vel.length() > top * 1.15) return false;
  const h = map.height(p.pos.x, p.pos.z, p.pos.y);
  if (p.pos.y < h - (isAir(def) ? 4 : 2.5) || (!isAir(def) && p.pos.y > Math.max(h, map.waterLevel) + 14)) return false;
  rt.poseBudget -= moved;
  rt.poseAt = now;
  remember(rt, now);
  v.pos.copy(p.pos);
  v.quat.copy(p.quat).normalize();
  v.vel.copy(p.vel);
  if (p.angVel && finite(p.angVel.x, p.angVel.y, p.angVel.z)) v.angVel.copy(p.angVel).clampLength(0, 12);
  if (p.stick && finite(p.stick.x, p.stick.y, p.stick.z)) v.stick.copy(p.stick).clampScalar(-1, 1);
  v.trackL = num(p.trackL, -top, top, v.trackL);
  v.trackR = num(p.trackR, -top, top, v.trackR);
  v.rpm = num(p.rpm, 0, 1.2, v.rpm);
  v.gear = num(p.gear, -2, 12, v.gear);
  v.spread = Math.max(num(p.spread, 0.05, 60, v.spread), (rt.bloom ?? 0) * TRUST_SPREAD);
  v.throttle = num(p.throttle, -1, 1.1, v.throttle);
  v.gLoad = num(p.gLoad, -12, 14, v.gLoad);
  v.aoa = num(p.aoa, -4, 4, v.aoa);
  v.gEffect = num(p.gEffect, -1, 1, v.gEffect);
  if (p.grounded !== undefined) v.grounded = !!p.grounded;
  if (p.afterburner !== undefined) v.afterburner = !!p.afterburner;
  if (p.gearDown !== undefined) v.gearDown = !!p.gearDown;
  if (isAir(def) && def.flaps && 'flaps' in p) { v.flaps = p.flaps === undefined ? undefined : num(p.flaps, 0, 1, v.flaps ?? 0); v.flapsSet = p.flapsSet ?? 0; }
  if (def.kind === 'ground') {
    const lim = def.turret.yawLimit;
    v.turretYaw = num(p.turretYaw, lim ? lim[0] * DEG : -7, lim ? lim[1] * DEG : 7, v.turretYaw);
    v.gunPitch = num(p.gunPitch, def.gun.elevMin * DEG, pitchLimit(def), v.gunPitch);
  }
  return true;
}
