import { Quaternion, Vector3 } from 'three';
import { DEG, G, approach, clamp, damp, smooth } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { BattleMap } from '../../world/types.ts';
import type { ControlInput } from '../../core/types/input.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { AirStep } from './index.ts';
import type { Fitness } from '../damage/index.ts';
import { trackChin } from './chin.ts';
import { IDLE, MIDDLE, NIMBLE, steer, terrain, type Orders, type Rig } from './helm.ts';
import { bladesMeet, bodyMeets, standOn } from './skid.ts';
import { disc, downwash, mostThrust, pitchFor, rotorSpec, thrustOn, type Air, type Disc, type RotorSpec } from './rotor.ts';
import { density, health } from './spec.ts';
import { stepFuel } from './fuel.ts';

/** Not networked: must stay rebuildable from VehicleState alone. */
export interface HeliMem {
  turns: number;
  pitch: number;
  inflow: number;
  thrust: number;
  tilt: number;
  turn: number;
  want: number;
  ease: number;
  level: number | null;
  hold: { x: number; z: number } | null;
  hover: boolean;
  torque: number;
  ring: number;
  spin: number;
  load: number;
  stress: number;
  g: number;
  rise: number;
  dead: boolean;
}
export const heliMem = new WeakMap<VehicleState, HeliMem>();

const F = new Vector3(), U = new Vector3(), L = new Vector3(), N = new Vector3(), acc = new Vector3(), spinAcc = new Vector3(), up = new Vector3(), dq = new Quaternion(), want = new Quaternion(), qz = new Quaternion(), qx = new Quaternion();
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const air: Air = { rho: 1.2, along: 0, through: 0, over: 10 }, now: Disc = { thrust: 0, power: 0, inflow: 0, ring: 0 };
const rig: Rig = { F, agl: 0, ahead: 0, right: 0, dead: false, torque: 0, rise: -Infinity, load: 0, can: NIMBLE.tailed };
const orders: Orders = { sink: 0, nose: 0, bank: 0, turn: 0, tilt: 0 };
const LIMIT = { pitch: 48 * DEG, bank: 75 * DEG }, FULL_PITCH = 0.3, MAST = 3.5 * DEG;

function memory(v: VehicleState, s: RotorSpec) {
  let m = heliMem.get(v);
  if (m) return m;
  const flying = !v.grounded;
  m = { turns: flying ? Math.max(0.95, v.rpm) : v.rpm, pitch: flying ? 0.17 : 0, inflow: flying ? 13 : 0, thrust: flying ? s.weight : 0, tilt: 0, turn: 0, want: 0, ease: -1, level: null, hold: null, hover: false, torque: 0, ring: 0, spin: 0, load: flying ? 0 : 1, stress: 0, g: 1, rise: -Infinity, dead: false };
  heliMem.set(v, m);
  return m;
}

export function power(v: VehicleState, s: RotorSpec, fit: Fitness) {
  if ((v.fuel ?? 1) <= 0 || fit.drive <= 0) return 0;
  let n = 0;
  for (const i of s.engines) { const hp = health(v, i); n += hp <= 0 ? 0 : hp < 0.5 ? 0.35 + 0.7 * hp : 1; }
  return n / s.engines.length;
}

function substep(v: VehicleState, def: AirDef, s: RotorSpec, m: HeliMem, input: ControlInput, fit: Fitness, map: BattleMap, h: number, step: AirStep) {
  const r = def.rotor!, w = v.angVel, mass = def.massKg;
  F.set(0, 0, 1).applyQuaternion(v.quat);
  U.set(0, 1, 0).applyQuaternion(v.quat);
  L.set(1, 0, 0).applyQuaternion(v.quat);
  const speed = v.vel.length(), floor = map.height(v.pos.x, v.pos.z, v.pos.y), flat = Math.hypot(F.x, F.z) || 1;
  let whole = 1;
  for (const i of s.rotors) { const hp = health(v, i); whole = Math.min(whole, hp <= 0 ? 0 : 0.55 + 0.45 * hp); }
  const mast = MAST * smooth(30, 65, speed);
  N.copy(U).addScaledVector(F, Math.tan(mast + m.tilt)).normalize();
  air.rho = density(v.pos.y);
  air.through = v.vel.dot(N);
  air.along = Math.sqrt(Math.max(0, speed * speed - air.through * air.through));
  air.over = v.pos.y + s.hub - floor;

  const eng = power(v, s, fit), few = eng < 0.95 ? eng * (s.engines.length > 1 ? 1.3 : 1) : eng, tailDraw = r.tail ? 1 + 0.075 * (1 - 0.6 * smooth(5, 50, air.along)) : 1.01, give = whole > 0 ? s.power * few * Math.min(1, air.rho / 1.1) : 0;
  rig.agl = v.pos.y - floor - def.gearHeight;
  rig.ahead = (v.vel.x * F.x + v.vel.z * F.z) / flat;
  rig.right = (v.vel.z * F.x - v.vel.x * F.z) / flat;
  rig.dead = m.dead = give < s.power * 0.3;
  rig.torque = m.torque;
  rig.rise = m.rise;
  rig.load = m.load;
  rig.can = r.coaxial ? NIMBLE.coaxial : NIMBLE.tailed;
  const faint = 1 - 0.8 * smooth(0.82, 1, Math.abs(v.gEffect)), hands = clamp(fit.steer, 0, 1) * faint;
  steer(v, m, input, rig, h, orders);

  const lift = (clamp(input.throttle, 0, 1) - MIDDLE) * 2, parked = m.load > 0.35 && lift <= IDLE * 1.5;
  let thrust: number;
  const most = mostThrust(s, air, m.turns, whole);
  if (parked) thrust = input.pitch ? s.weight * 0.45 : 0;
  else if (rig.dead) {
    const sink = -v.vel.y, need = (sink * sink - 1) / (2 * Math.max(0.4, rig.agl));
    thrust = sink > 1 && rig.agl < 24 && need > 3.4 ? mass * (G + need * 1.08) : rig.agl < 1.5 ? mass * (G + clamp((sink - 1) * 3, -2, 8)) : s.weight * clamp(1 + (m.turns - 1.02) * 5, 0.25, 1.5);
  } else {
    const a = clamp((orders.sink - v.vel.y) * 2.2, -6, 6);
    thrust = (mass * (G + a)) / clamp(N.y, 0.55, 1);
    thrust = Math.min(thrust, Math.max(thrustOn(s, air, (give / tailDraw) * 0.985, m.inflow), s.weight * 0.25)) * smooth(0.55, 0.96, m.turns);
  }
  thrust = Math.min(thrust, most) * (hands > 0.02 ? 1 : 0.6);
  const level = clamp(pitchFor(s, air, thrust, m.turns, m.inflow, whole, m.ring), -0.03, 0.36);
  m.pitch = approach(m.pitch, level, 0.55 * h);
  const wash = downwash(s, r.radius, air, m.thrust);
  m.inflow += (wash.inflow - m.inflow) * Math.min(1, h / 0.12);
  disc(s, air, m.pitch, m.turns, m.inflow, wash.ring, whole, now);
  m.thrust = now.thrust;
  m.ring = wash.ring;

  const start = m.load > 0.5 && m.turns < 0.97 ? s.power * 0.32 : give, draw = clamp(now.power * tailDraw + (1 - m.turns) * 9e6, 0, Math.min(give, start));
  m.torque = damp(m.torque, give > 0 ? draw / s.power : 0, 8, h);
  m.turns = clamp(m.turns + ((draw / tailDraw - now.power) / (s.spin * Math.max(0.25, m.turns))) * h, 0, 1.12);
  if (whole <= 0) m.turns = Math.max(0, m.turns - 0.3 * h);
  if (Math.abs(m.turns - 1) < 0.002 && give > 0) m.turns = 1;
  m.spin = (m.spin + m.turns * ((r.rpm * Math.PI) / 30) * h) % (Math.PI * 2);

  const q = 0.5 * air.rho;
  acc.copy(N).multiplyScalar(now.thrust / mass);
  const vf = v.vel.dot(F), vl = v.vel.dot(L), vu = v.vel.dot(U), bar = (k: number, x: number) => (-q * k * x * speed) / mass;
  acc.addScaledVector(F, bar(r.plate, vf)).addScaledVector(L, bar(r.plate * 3, vl)).addScaledVector(U, bar(r.plate * 2, vu));
  m.g = acc.dot(U) / G;
  acc.y -= G;

  const reel = r.tail && s.tail >= 0 && health(v, s.tail) <= 0 ? 1 - 0.7 * smooth(0.5, 2, Math.abs(w.y)) : 1, grip = hands * reel * smooth(0.35, 0.9, m.turns) * (whole > 0 ? 0.35 + 0.65 * whole : 0), foot = r.tail ? (s.tail >= 0 && health(v, s.tail) <= 0 ? 0 : grip * (s.tail >= 0 ? 0.5 + 0.5 * health(v, s.tail) : 1)) : grip;
  m.tilt = approach(m.tilt, orders.tilt * grip, 14 * DEG * h);
  const head = Math.atan2(F.x, F.z);
  want.setFromAxisAngle(Y, head).multiply(qx.setFromAxisAngle(X, -orders.nose)).multiply(qz.setFromAxisAngle(Z, orders.bank));
  dq.copy(v.quat).invert().multiply(want);
  if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w);
  up.set(0, 1, 0).applyQuaternion(qx.copy(v.quat).invert());
  const wx = clamp(dq.x * 2 * 2.7, -LIMIT.pitch, LIMIT.pitch) + up.x * orders.turn, wz = clamp(dq.z * 2 * 3, -LIMIT.bank, LIMIT.bank) + up.z * orders.turn, wy = up.y * orders.turn;
  const firm = 1 - 0.85 * m.load;
  w.x += ((wx - w.x) * 6 * grip * firm - w.x * 0.5) * h;
  w.z += ((wz - w.z) * 7.5 * grip * firm - w.z * 0.7) * h;
  w.y += ((wy - w.y) * 4.5 * foot * (1 - m.load) - w.y * 0.45) * h;
  if (r.tail) w.y -= ((draw / tailDraw / Math.max(6, (r.rpm * Math.PI * Math.max(0.3, m.turns)) / 30)) / r.yawInertia) * (1 - Math.min(1, foot * 2)) * (1 - m.load) * h;
  const beta = speed > 3 ? Math.atan2(vl, Math.abs(vf)) : 0;
  w.y += 0.0011 * speed * speed * clamp(beta, -0.6, 0.6) * h;

  v.vel.addScaledVector(acc, h);
  const falling = -v.vel.y, was = m.load > 0, contact = standOn(v, def, s, m, input, map, U, h, spinAcc);
  if (contact.crashed) step.crashed = true;
  if (!was && m.load > 0) step.touchdown = Math.max(step.touchdown, falling);
  v.pos.addScaledVector(v.vel, h);
  v.quat.multiply(dq.set((w.x * h) / 2, (w.y * h) / 2, (w.z * h) / 2, 1).normalize()).normalize();

  const over = (speed / def.vne - 1.03) * 9;
  m.stress = over > 0 ? m.stress + over * h : Math.max(0, m.stress - 0.6 * h);
  if (m.stress >= 1) step.breakup = true;
  if (m.ring > 0.35) step.stalled = true;
}

export function breakRotor(v: VehicleState, def: AirDef): void { for (const i of rotorSpec(def).rotors) v.modules[i].hp = 0; }
export const rotorGone = (v: VehicleState, def: AirDef): boolean => rotorSpec(def).rotors.some((i) => v.modules[i].hp <= 0);

export function stepHeli(v: VehicleState, def: AirDef, input: ControlInput, fit: Fitness, map: BattleMap, dt: number, destroyed?: ReadonlySet<number>): AirStep {
  const s = rotorSpec(def), m = memory(v, s), step: AirStep = { crashed: false, breakup: false, landed: false, stalled: false, touchdown: 0 };
  stepFuel(v, def, map, dt);
  v.gearDown = true;
  const agl = v.pos.y - map.height(v.pos.x, v.pos.z, v.pos.y) - def.gearHeight;
  m.rise = m.load > 0 ? -Infinity : terrain(v, map, agl);
  const steps = Math.max(1, Math.ceil(dt * 120 - 1e-6)), h = dt / steps;
  for (let i = 0; i < steps && !step.crashed; i++) substep(v, def, s, m, input, fit, map, h, step);
  if (!step.crashed && !rotorGone(v, def) && m.turns > 0.25 && bladesMeet(v, def, map, destroyed)) breakRotor(v, def);
  if (bodyMeets(v, def, map, destroyed, dt)) step.crashed = true;

  v.gLoad = damp(v.gLoad, m.load > 0.5 ? 1 : m.g, 12, dt);
  v.gEffect = approach(v.gEffect, 0, 0.3 * dt);
  v.throttle = clamp(m.pitch / FULL_PITCH, 0, 1);
  v.rpm = m.turns;
  v.aoa = 0;
  v.afterburner = false;
  v.grounded = m.load > 0;
  v.trackL = v.trackR = m.load > 0 ? v.vel.length() : 0;
  v.stick.set(clamp(-m.tilt / (5 * DEG) + v.angVel.x * -0.8, -1, 1), clamp(-m.turn / DEG / 45, -1, 1), clamp(v.angVel.z * 0.8 + orders.bank * 0.6, -1, 1));
  if (def.rotor!.chin) trackChin(v, def.rotor!.chin, input.aim, dt);
  step.landed = m.load > 0 && v.vel.length() < 1;
  return step;
}
export interface HeliReadout { torque: number; turns: number; ring: number; gliding: boolean; hover: boolean; }
export function heliReadout(v: VehicleState): HeliReadout {
  const m = heliMem.get(v);
  return { torque: m?.torque ?? 0, turns: m?.turns ?? v.rpm, ring: m?.ring ?? 0, gliding: !!m?.dead && !v.grounded, hover: !!m?.hover };
}
