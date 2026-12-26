import { Vector3 } from 'three';
import { DEG, G, clamp, lerp, smooth, wrapPi } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { ControlInput } from '../../core/types/input.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { liftAngle, type AirSpec } from './spec.ts';
import type { AirMem } from './state.ts';

export interface Flight {
  F: Vector3;
  U: Vector3;
  L: Vector3;
  speed: number;
  nPerCl: number;
  alpha: number;
  incidence: number;
  beta: number;
  clMax: number;
  stall: number;
  stallMs: number;
  pathUp: number;
  pathLeft: number;
  agl: number;
  pitchW: number;
  maxP: number;
  maxQ: number;
}
export interface Command { liftMin: number; liftMax: number; pitchRate: number; rollRate: number; sideslip: number; }

const aim = new Vector3(), up = new Vector3();
const heading = (d: Vector3) => Math.atan2(d.x, d.z);
const toward = (az: number, el: number, out: Vector3) => out.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));

export const climbOut = (slow: number): number => 0.09 * smooth(1.25, 1.55, slow);
export const takingOff = (grounded: boolean, was: boolean, throttle: number, agl: number, def: AirDef): boolean => (grounded ? throttle > 0.7 : was && throttle > 0.3 && agl < def.gearHeight + 45);

export function instruct(v: VehicleState, def: AirDef, spec: AirSpec, m: AirMem, input: ControlInput, f: Flight, out: Command, h: number): Command {
  const bomber = def.cls === 'bomber', V = Math.max(f.speed, 15), slow = f.speed / f.stallMs;
  const ease = smooth(0.12, 0.45, v.gEffect), firm = bomber ? lerp(spec.gPull, def.gLimit[1] * 0.97, smooth(-0.1, -0.35, v.vel.y / V)) : spec.gPull;
  const gMax = lerp(firm, Math.min(spec.gPull, Math.max(2.5, spec.gOnset - 0.7)), ease);
  const nMax = Math.min(gMax, f.nPerCl * f.clMax * 0.97);

  aim.copy(input.aim);
  if (aim.lengthSq() < 1e-6) aim.copy(f.F);
  aim.normalize();
  m.still = aim.x * m.ax + aim.y * m.ay + aim.z * m.az > 0.9999995 ? Math.min(2, m.still + h) : Math.max(0, m.still - 6 * h);
  if (m.ax || m.ay || m.az) {
    const k = 1 - Math.exp(-6 * h);
    m.rx += ((aim.x - m.ax) / h - m.rx) * k;
    m.ry += ((aim.y - m.ay) / h - m.ry) * k;
    m.rz += ((aim.z - m.az) / h - m.rz) * k;
  }
  m.ax = aim.x;
  m.ay = aim.y;
  m.az = aim.z;

  const noseAz = heading(f.F), flat = Math.abs(f.F.y) < 0.94;
  m.departing = takingOff(m.onGround, m.departing, v.throttle, f.agl, def);
  if (m.departing && aim.y < climbOut(slow)) toward(aim.y < -0.97 ? noseAz : heading(aim), Math.asin(climbOut(slow)), aim);
  if (bomber && flat && aim.y > 0) toward(aim.y > 0.97 ? noseAz : heading(aim), Math.min(Math.asin(Math.min(1, aim.y)), lerp(5, 55, smooth(1.4, 2.5, slow)) * DEG), aim);
  const elev = Math.asin(clamp(aim.y, -1, 1)), off = Math.acos(clamp(aim.dot(f.F), -1, 1)), around = wrapPi(heading(aim) - noseAz);
  if (Math.abs(around) < 150 * DEG || m.side === 0) m.side = around < 0 ? -1 : 1;
  const radius = (V * V) / (Math.max(1.2, nMax) * G);
  const round = f.F.y < 0 ? 1 : Math.sqrt(1 - Math.min(1, f.F.y * f.F.y)) * Math.sign(f.U.y || 1), apex = slow * Math.sqrt(Math.max(0, 1 - (1.5 * (1 + round)) / Math.max(1.2, nMax)));
  const loops = !bomber && (apex > 1.15 || (f.U.y < 0.2 && f.F.y < 0.35 && aim.dot(f.U) > 0.3));
  const divesIn = aim.y < f.F.y - 0.2 || off > 150 * DEG, tight = divesIn && f.agl < radius * 2.3 + 60;
  if (flat && Math.abs(elev) < 62 * DEG && Math.abs(around) > 55 * DEG && (!loops || tight)) {
    toward(noseAz + m.side * 55 * DEG, clamp(elev, tight ? -4 * DEG : -30 * DEG, 35 * DEG), aim);
  }
  const sink = -v.vel.y;
  const dive = bomber && flat && elev > Math.asin(clamp(f.F.y, -1, 1)) ? smooth(0.22, 0.42, sink / V) : 0;
  if (dive > 0) { const free = lerp(Math.PI, 0.12, dive); toward(noseAz + clamp(wrapPi(heading(aim) - noseAz), -free, free), Math.asin(clamp(aim.y, -1, 1)), aim); }
  if (sink > 4 && off > 20 * DEG && flat) {
    const drop = radius * 1.35 * (1 - Math.sqrt(Math.max(0, 1 - (sink / V) ** 2))) + sink * 0.7;
    if (f.agl - 8 < drop) toward(noseAz + clamp(around, -0.3, 0.3), 14 * DEG, aim);
  }

  let x = aim.dot(f.L), y = aim.dot(f.U);
  const z = clamp(aim.dot(f.F), -1, 1), err = Math.acos(z);
  if (z < -0.4) y += 0.5 * smooth(-0.8, -1, z) + 0.06;
  const l = Math.hypot(x, y);
  if (l > 1e-5) { x /= l; y /= l; } else { x = 0; y = 1; }
  up.set(0, 1, 0);
  const ux = up.dot(f.L), uy = up.dot(f.U);

  const alphaFor = (n: number) => liftAngle(clamp(n / Math.max(1e-3, f.nPerCl * f.clMax), -0.95, 0.95)) * f.stall - f.incidence;
  const level1g = alphaFor(1), excess = clamp(f.alpha - alphaFor(uy), -0.45, 0.45);
  const approach = Math.max(m.gear, smooth(1.9, 1.6, slow) * smooth(250, 120, f.agl));
  const quiet = (1 - smooth(lerp(1.5, 9, approach) * DEG, lerp(4, 18, approach) * DEG, Math.abs(elev))) * (1 - smooth(3 * DEG, 8 * DEG, Math.hypot(err * x, err * y + m.hold))) * Math.max(m.gear, smooth(0.3, 1, m.still)) * smooth(0.6, 0.9, uy);
  const climb = Math.asin(clamp(v.vel.y / V, -1, 1));
  m.trim = quiet > 0.6 ? clamp(m.trim + (elev - climb) * 0.3 * h, -1.5 * DEG, 1.5 * DEG) : m.trim * (1 - h);
  m.hold += (quiet * (level1g + m.trim) - m.hold) * Math.min(1, (quiet > 0 ? 1.6 : 4) * h);

  const kRoll = clamp(1.1 / spec.rollT, 1.2, 3.4), kTurn = kRoll * 0.4, kNose = clamp(spec.pitchW * 0.52, 0.9, 2.5);
  const low = smooth(def.gearHeight + 1, def.gearHeight + 2 + def.wingSpan * 0.55, f.agl);
  const yaw = v.angVel.y;
  const pulling = smooth(0.05, 0.13, err) * smooth(0.35, 0.8, y) * smooth(0.1, -0.35, uy);
  const invert = Math.max(smooth(spec.rollIn[0], spec.rollIn[1], err), bomber ? 0 : pulling);
  const near = 1 - smooth(20 * DEG, 45 * DEG, err), lead = (1.15 / kRoll) * near;
  const aimEl = Math.asin(clamp(aim.y, -1, 1)), arc = flat ? smooth(30 * DEG, 60 * DEG, Math.abs(wrapPi(heading(aim) - noseAz))) * (1 - smooth(35 * DEG, 60 * DEG, Math.abs(aimEl))) : 0;
  const pace = Math.hypot(m.rx, m.ry, m.rz), chase = bomber ? 0 : near * smooth(0.03, 0.08, pace) * (1 - smooth(0.7, 1.4, pace)) * (1 - approach);
  const goLeft = (m.rx * f.L.x + m.ry * f.L.y + m.rz * f.L.z) * chase, goUp = (m.rx * f.U.x + m.ry * f.U.y + m.rz * f.U.z) * chase;
  const pulled = alphaFor(uy + (V * goUp) / G) - alphaFor(uy);
  const rise = clamp(aimEl - climb, -0.4, 0.4) * arc;
  const ex = err * x - clamp(f.beta, -0.25, 0.25) * near - lead * (f.pathLeft - goLeft) + goLeft / kTurn + rise * ux, ey = err * y + (excess - pulled) * near - lead * (f.pathUp - goUp) + goUp / kTurn + rise * uy, ahead = Math.hypot(ex, ey);
  const turn = Math.min(V * kTurn * ahead, G * Math.sqrt(Math.max(0.3, nMax * nMax - 1))) / Math.max(ahead, 1e-4);
  const spill = G * lerp(1, bomber ? 0.6 : 0.25, smooth(12 * DEG, 35 * DEG, err));
  const down = Math.max(0, spill - G - (ex * ux + ey * uy) * turn) * (1 - invert);
  const lx = turn * ex * low + (G + down) * ux, ly = turn * ey + (G + down) * uy, size = Math.hypot(lx, ly) / G;
  const bank = Math.atan2(-lx, ly), sure = smooth(0.22, 0.75, size);
  const stop = (f.maxP / spec.rollT) * 0.7;
  out.rollRate = Math.sign(bank) * Math.min(kRoll * Math.abs(bank), Math.sqrt(2 * stop * Math.abs(bank)), f.maxP * 0.85, 2.8) * sure;

  const lift = err * y, push = lift < 0 ? (1 - invert) * lerp(1, smooth(0.3, 0.8, uy), smooth(15 * DEG, 35 * DEG, err)) : 1 - 0.75 * smooth(7 * DEG, 18 * DEG, err) * smooth(0.8, 0.3, Math.cos(bank));
  const level = uy > 0.2 ? clamp((-yaw * ux) / uy, -0.5, 0.5) * smooth(0.2, 0.45, uy) * (1 - smooth(0.7, 0.9, Math.abs(f.F.y))) : 0;
  out.pitchRate = clamp(kNose * (lift * push + m.hold * clamp(uy, -1, 1)) + level + (goUp - level * chase), -f.maxQ * 0.7, f.maxQ);
  out.sideslip = clamp(-err * x * 0.9, -spec.maxB * 0.6, spec.maxB * 0.6) * (1 - smooth(5 * DEG, 16 * DEG, err));
  const nPeak = Math.max(1e-3, f.nPerCl * f.clMax);
  out.liftMax = Math.min(0.975, gMax / nPeak);
  out.liftMin = Math.max(-0.7, spec.gPush / nPeak);
  return out;
}
