import { Quaternion, Vector3 } from 'three';
import { G, approach, clamp, damp, lerp, smooth, wrapPi } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { BattleMap } from '../../world/types.ts';
import type { ControlInput } from '../../core/types/input.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { groundContact, groundPitch, strikes } from './contact.ts';
import { flapDrag, flapLift, indicated, runFlaps } from './flaps.ts';
import { onOwnField, stepFuel } from './fuel.ts';
import { stepHeli } from './heli.ts';
import { instruct, takingOff, type Command, type Flight } from './instructor.ts';
import { RHO0, airSpec, density, health, jetRam, liftAngle, liftShape, soundSpeed, waveDrag, type AirSpec } from './spec.ts';
import { airMem, type AirMem } from './state.ts';
import type { Fitness } from '../damage/index.ts';

export interface AirStep {
  crashed: boolean;
  breakup: boolean;
  landed: boolean;
  stalled: boolean;
  touchdown: number;
}
const GEAR_DRAG = 0.045;
const F = new Vector3(), U = new Vector3(), L = new Vector3(), flow = new Vector3(), lift = new Vector3(), acc = new Vector3(), path = new Vector3();
const dq = new Quaternion(), tiltQ = new Quaternion(), X = new Vector3(1, 0, 0);
const flight: Flight = { F, U, L, speed: 0, nPerCl: 0, alpha: 0, incidence: 0, beta: 0, clMax: 1, stall: 0.3, stallMs: 50, pathUp: 0, pathLeft: 0, agl: 0, pitchW: 1, maxP: 1, maxQ: 1 };
const cmd: Command = { liftMin: -0.7, liftMax: 1, pitchRate: 0, rollRate: 0, sideslip: 0 };

function memory(v: VehicleState, def: AirDef, spec: AirSpec, map: BattleMap) {
  let m = airMem.get(v);
  if (m) return m;
  const parked = v.gearDown && v.vel.lengthSq() < 25 && v.pos.y - map.height(v.pos.x, v.pos.z) < def.gearHeight + 1.5;
  m = { thrust: v.throttle, gear: v.gearDown ? 1 : 0, onGround: parked, belly: false, stress: 0, hold: 0, trim: 0, still: 0, ax: 0, ay: 0, az: 0, rx: 0, ry: 0, rz: 0, side: 0, departing: takingOff(parked, v.gearDown && v.vel.y > 0, v.throttle, v.pos.y - map.height(v.pos.x, v.pos.z), def), pull: 0, g: 1, flutter: 0 };
  airMem.set(v, m);
  if (parked) {
    v.pos.y = map.height(v.pos.x, v.pos.z) + def.gearHeight;
    v.quat.multiply(tiltQ.setFromAxisAngle(X, -groundPitch(spec)));
  }
  return m;
}

function engines(v: VehicleState, def: AirDef, spec: AirSpec, m: AirMem, fit: Fitness, speed: number, mach: number, rho: number, q: number) {
  const t = def.thrust, sigma = rho / RHO0, power = clamp(m.thrust, 0, 1), boost = clamp((m.thrust - 1) / 0.08, 0, 1);
  let full = t.dry * power + (t.wet - t.dry) * (t.prop ? boost : boost > 0 ? 0.35 + 0.65 * boost : 0);
  if (t.prop) full *= Math.min(1, sigma / 0.6) / Math.sqrt(1 + (speed / spec.propV) ** 2);
  else full *= sigma ** 0.75 * (spec.supersonic ? jetRam(mach) : Math.max(0.2, 1 - spec.lapse * (speed / spec.top)));
  if (v.fuel! <= 0 || m.belly || fit.drive <= 0) return { thrust: 0, yaw: 0 };
  const hot = spec.parts.radiator.some((i) => health(v, i) <= 0) ? 0.65 : 1, each = (full * hot) / spec.engines.length;
  let sum = 0, moment = 0;
  for (const e of spec.engines) {
    const hp = health(v, e.module), out = hp <= 0 ? 0 : hp < 0.5 ? each * (0.35 + 0.7 * hp) : each;
    sum += out;
    moment += out * e.x;
  }
  return { thrust: sum, yaw: moment / (Math.max(q, 1500) * def.wingArea * def.wingSpan * 0.12) };
}

function substep(v: VehicleState, def: AirDef, spec: AirSpec, m: AirMem, input: ControlInput, fit: Fitness, map: BattleMap, h: number, step: AirStep) {
  F.set(0, 0, 1).applyQuaternion(v.quat);
  U.set(0, 1, 0).applyQuaternion(v.quat);
  L.set(1, 0, 0).applyQuaternion(v.quat);
  const speed = v.vel.length(), rho = density(v.pos.y), mach = speed / soundSpeed(v.pos.y), q = 0.5 * rho * speed * speed;
  const wl = health(v, spec.parts.wingL), wr = health(v, spec.parts.wingR), tail = health(v, spec.parts.tail), wings = (wl + wr) / 2;
  const f = flight, w = v.angVel, prop = def.thrust.prop;
  f.speed = speed;
  f.agl = v.pos.y - map.height(v.pos.x, v.pos.z);
  const flaps = v.flaps ?? 0, more = def.flaps ? flapLift(def, flaps) : 0.2 * def.aero.clMax * m.gear;
  f.clMax = (def.aero.clMax + more) * (0.62 + 0.38 * wings) * (prop ? 1 - 0.2 * smooth(def.aero.machCrit - 0.12, def.aero.machCrit + 0.06, mach) : 1);
  f.stall = f.clMax / def.aero.clAlpha;
  f.nPerCl = (q * def.wingArea) / spec.weight;
  f.stallMs = Math.sqrt((2 * spec.weight) / (rho * def.wingArea * f.clMax));
  const incidence = (f.incidence = spec.incidence + (1.15 * more) / def.aero.clAlpha);
  f.alpha = speed > 0.5 ? Math.atan2(-v.vel.dot(U), v.vel.dot(F)) : 0;
  f.beta = speed > 0.5 ? Math.asin(clamp(v.vel.dot(L) / speed, -1, 1)) : 0;
  const attack = wrapPi(f.alpha + incidence), x = attack / f.stall;

  const deep = smooth(1.2, 1.7, Math.abs(x)), low = x < 0 ? 0.8 : 1;
  const shape = Math.abs(x) < 0.8 * low ? x : liftShape(x / low) * low;
  const cl = lerp(f.clMax * shape, 0.95 * Math.sin(2 * attack), smooth(1.7, 2.8, Math.abs(x))) * Math.cos(f.beta);
  const holes = 1 + 0.7 * (1 - wings) + 0.25 * (1 - tail), airbrake = input.brake && !m.onGround ? (prop ? 0.025 : 0.05) : 0;
  const cd = def.aero.cd0 * holes + def.aero.k * cl * cl + waveDrag(def, spec.wave, mach) + 1.5 * deep * Math.sin(attack) ** 2 + 0.9 * Math.sin(f.beta) ** 2 + GEAR_DRAG * m.gear + flapDrag(def, flaps) + airbrake;
  const eng = engines(v, def, spec, m, fit, speed, mach, rho, q), mass = def.massKg, qs = q * def.wingArea;
  acc.copy(F).multiplyScalar(eng.thrust / mass);
  if (speed > 0.5) {
    flow.copy(v.vel).divideScalar(speed);
    lift.crossVectors(flow, L);
    const dump = m.onGround && v.throttle < 0.03 ? 0.4 : 1;
    if (lift.lengthSq() > 1e-6) acc.addScaledVector(lift.normalize(), (qs * cl * dump) / mass);
    acc.addScaledVector(flow, -(qs * cd) / mass).addScaledVector(L, (-0.9 * qs * Math.sin(f.beta)) / mass);
  }
  m.g = acc.dot(U) / G;
  acc.y -= G;
  path.crossVectors(v.vel, acc).divideScalar(Math.max(speed * speed, 400));
  f.pathUp = -path.dot(L);
  f.pathLeft = path.dot(U);

  const qr = clamp(speed / def.cornerMs, 0.02, 1.3) * Math.sqrt(rho / RHO0), faint = 1 - 0.8 * smooth(0.82, 1, Math.abs(v.gEffect));
  const hands = clamp(fit.steer, 0, 1) * faint, grip = 0.25 + 0.75 * tail;
  f.pitchW = spec.pitchW * qr * Math.sqrt(grip);
  f.maxQ = spec.maxQ * clamp(qr * 1.15, 0.05, 1.15) * grip * hands;
  const stiff = prop ? 1 - 0.5 * smooth(spec.top * 0.95, spec.vne, speed) : 1;
  f.maxP = spec.maxP * clamp((speed / def.cornerMs) * 1.35, 0.03, 1) * stiff * hands * (1 - 0.65 * smooth(0.55, 1.1, Math.abs(x)));

  const manual = input.pitch !== 0, piloted = hands > 0.02;
  const wire = def.era === 'modern' && def.cls === 'fighter';
  instruct(v, def, spec, m, input, f, cmd, h);
  const nose = -w.x, yawW = spec.yawW * qr * Math.sqrt(grip), nPeak = Math.max(1e-3, f.nPerCl * f.clMax);
  let alphaC: number;
  if (manual && piloted) {
    m.pull = approach(m.pull, clamp(input.pitch, -1, 1), 5 * h);
    const top = Math.min(wire ? 1.02 : 1.3, liftAngle(Math.min(1, (def.gLimit[1] * 1.04) / nPeak)) + (def.gLimit[1] * 1.04 > nPeak ? 0.3 : 0));
    const bottom = -Math.min(0.75, (Math.abs(def.gLimit[0]) * 0.95) / nPeak), level = clamp(1 / nPeak, 0, 0.95) * clamp(U.y, -0.6, 1);
    alphaC = lerp(level, m.pull > 0 ? top : bottom, Math.abs(m.pull)) * f.stall - incidence;
  } else {
    m.pull = 0;
    const damping = 1.8 * f.pitchW * (nose - f.pathUp), want = piloted ? cmd.pitchRate : 0;
    alphaC = f.alpha + ((want - nose) * 1.6 * f.pitchW + damping) / Math.max(0.02, f.pitchW * f.pitchW);
    alphaC = clamp(alphaC, (cmd.liftMin < -0.55 ? cmd.liftMin : liftAngle(cmd.liftMin)) * f.stall - incidence, liftAngle(cmd.liftMax) * f.stall - incidence);
  }
  const trim = clamp(0.6 / nPeak, 0, 0.8) * f.stall - incidence;
  alphaC = lerp(trim, alphaC, piloted ? 0.35 + 0.65 * grip * hands : 0);
  const pitchAcc = f.pitchW * f.pitchW * clamp(wrapPi(alphaC - f.alpha), -0.55, 0.55) - 1.8 * f.pitchW * (nose - f.pathUp);

  let rollC = manual && input.roll === 0 ? 0 : cmd.rollRate;
  if (input.roll !== 0) rollC = clamp(input.roll, -1, 1) * f.maxP;
  if (!piloted) rollC = 0;
  const kRate = Math.min(9, 3 / spec.rollT);
  const aileron = clamp(w.z + spec.rollT * kRate * (rollC - w.z), -f.maxP, f.maxP);
  const torque = spec.taildragger ? -0.05 * clamp(m.thrust, 0, 1.1) * (1 - smooth(20, spec.top * 0.9, speed)) : 0;
  const lame = (wr - wl) * -0.9 * spec.maxP * clamp(qr * 1.4, 0, 1), sick = piloted ? 0 : 0.12 * (v.id & 1 ? 1 : -1);
  w.z += ((aileron + torque + lame + sick + f.beta * 1.2 * Math.min(1, qr) - w.z) / spec.rollT) * h;
  const drop = smooth(1.12, 1.5, Math.abs(x)) * smooth(0.25, 0.6, speed / f.stallMs) * (v.id & 1 ? 1 : -1);
  w.z += drop * (wire ? 0.5 : 1.7) * h;

  let slip = cmd.sideslip;
  if (input.yaw !== 0) slip = clamp(input.yaw, -1, 1) * spec.maxB;
  if (!piloted) slip = 0;
  slip = slip * hands * grip + eng.yaw - (0.02 * aileron) / spec.maxP;
  w.y += (yawW * yawW * clamp(f.beta - slip, -0.5, 0.5) - 1.6 * yawW * (w.y - f.pathLeft + w.z * Math.sin(clamp(f.alpha, -0.5, 0.5)))) * h - drop * 0.35 * h;
  w.x -= pitchAcc * h;
  const loose = 1 - 0.25 * h;
  w.x = clamp(w.x * loose, -spec.maxQ * 1.6, spec.maxQ * 1.6);
  w.y = clamp(w.y * loose, -1.5, 1.5);

  const surface = m.pull !== 0 ? m.pull : clamp((wrapPi(alphaC - f.alpha) / f.stall) * 1.6 + cmd.pitchRate / Math.max(0.05, spec.maxQ) * 0.4, -1, 1);
  v.stick.set(damp(v.stick.x, surface * hands, 14, h), damp(v.stick.y, clamp(slip / spec.maxB, -1, 1), 12, h), damp(v.stick.z, clamp(aileron / Math.max(0.02, f.maxP), -1, 1) * hands, 14, h));

  v.vel.addScaledVector(acc, h);
  const falling = -v.vel.y, before = m.onGround, contact = groundContact(v, def, spec, m, input, map, f, hands, h);
  if (contact.crashed) step.crashed = true;
  if (!before && m.onGround) step.touchdown = Math.max(step.touchdown, falling);
  if (contact.load > 0) m.g = lerp(m.g, 1, contact.load);
  v.pos.addScaledVector(v.vel, h);
  v.quat.multiply(dq.set((w.x * h) / 2, (w.y * h) / 2, (w.z * h) / 2, 1).normalize()).normalize();

  const ias = speed * Math.sqrt(rho / RHO0), sound = 0.55 + 0.45 * Math.min(wl, wr), gPos = def.gLimit[1] * 1.45 * sound, gNeg = def.gLimit[0] * 1.7 * sound;
  const over = Math.max((ias / spec.vne - 1.01) * 9, m.g > gPos ? 3 + (m.g - gPos) * 3 : 0, m.g < gNeg ? 3 + (gNeg - m.g) * 3 : 0);
  m.stress = over > 0 ? m.stress + over * h : Math.max(0, m.stress - 0.6 * h);
  if (m.stress >= 1) step.breakup = true;
  if (Math.abs(x) > 1.18 && speed > 8 && !m.onGround) step.stalled = true;
}

function strainPilot(v: VehicleState, spec: AirSpec, dt: number) {
  const n = v.gLoad;
  let e = v.gEffect;
  if (n > spec.gOnset) e += (0.1 + 0.16 * (n - spec.gOnset)) * dt;
  else if (n < -2.5) e -= (0.12 + 0.3 * (-2.5 - n)) * dt;
  else e = approach(e, 0, (n < spec.gOnset - 1.5 ? 0.3 : 0.1) * dt);
  v.gEffect = clamp(e, -1, 1);
}

export function stepAir(v: VehicleState, def: AirDef, input: ControlInput, fit: Fitness, map: BattleMap, dt: number, destroyed?: ReadonlySet<number>): AirStep {
  if (def.rotor) return stepHeli(v, def, input, fit, map, dt, destroyed);
  const spec = airSpec(def), m = memory(v, def, spec, map);
  const step: AirStep = { crashed: false, breakup: false, landed: false, stalled: false, touchdown: 0 };
  v.throttle = approach(v.throttle, clamp(input.throttle, 0, 1.1), 1.6 * dt);
  m.thrust = damp(m.thrust, v.throttle, 1 / spec.spool, dt);
  if (Math.abs(m.thrust - v.throttle) < 0.004) m.thrust = v.throttle;
  m.gear = approach(m.gear, v.gearDown || m.onGround ? 1 : 0, dt / 4.5);
  if (m.belly) m.gear = 0;
  stepFuel(v, def, map, dt);
  if (v.flaps === undefined && def.flaps && m.onGround && v.vel.lengthSq() < 4 && onOwnField(v, map)) v.flaps = v.flapsSet = 0;
  runFlaps(v, def, m, indicated(v), dt);
  if (m.belly && onOwnField(v, map) && spec.parts.gear.every((i) => health(v, i) >= 1)) {
    m.belly = false;
    m.gear = 1;
    v.gearDown = true;
    v.pos.y = map.height(v.pos.x, v.pos.z) + def.gearHeight;
  }

  const steps = Math.max(1, Math.ceil(dt * 120 - 1e-6)), h = dt / steps;
  for (let i = 0; i < steps && !step.crashed; i++) substep(v, def, spec, m, input, fit, map, h, step);
  F.set(0, 0, 1).applyQuaternion(v.quat);
  L.set(1, 0, 0).applyQuaternion(v.quat);
  if (strikes(v, def, spec, m, map, flight, destroyed, dt)) step.crashed = true;

  v.gLoad = damp(v.gLoad, m.g, 14, dt);
  strainPilot(v, spec, dt);
  v.aoa = flight.alpha;
  v.afterburner = m.thrust > 1.005 && def.thrust.wet > def.thrust.dry && v.fuel! > 0 && !m.belly && fit.drive > 0;
  v.rpm = damp(v.rpm, v.fuel! <= 0 || m.belly || fit.drive <= 0 ? 0.05 : 0.25 + 0.75 * Math.min(1, m.thrust), 3, dt);
  v.grounded = m.onGround;
  v.trackL = v.trackR = m.onGround ? v.vel.length() : 0;
  step.landed = m.onGround && v.vel.length() < 5;
  return step;
}

export const stallNow = (v: VehicleState, def: AirDef): number => airSpec(def).stallMs * Math.sqrt(def.aero.clMax / (def.aero.clMax + flapLift(def, v.flaps ?? 0)));
