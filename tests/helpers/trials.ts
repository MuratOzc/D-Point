import type { AirDef, GroundDef } from '../../src/core/types/vehicles.ts';
import type { SurfaceKind } from '../../src/core/types/events.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { DEG, G, clamp, wrapPi } from '../../src/core/math.ts';
import { stepAir } from '../../src/battle/air/index.ts';
import { stepGround } from '../../src/battle/ground/index.ts';
import { neutralInput } from '../../src/battle/match/index.ts';
import { FIT, headingOf, makeVehicle, noseOf, testMap } from './dynamics.ts';

const NONE = new Set<number>();
export const kmh = (v: VehicleState): number => v.vel.length() * 3.6;

export interface GroundTrial { top: number; to20: number; to32: number; to40: number; brakeM: number; turnTop: number; turnKmh: number; pivot: number; rollDeg: number; }
export function driveTrial(def: GroundDef, surface: SurfaceKind, dt = 1 / 60): GroundTrial {
  const map = testMap({ surface }), v = makeVehicle(def), i = neutralInput();
  const go = (s: number, each?: (t: number) => boolean | void) => {
    for (let t = dt; t <= s; t += dt) { stepGround(v, def, i, FIT, map, NONE, [], 0, dt); if (each?.(t)) return t; }
    return Infinity;
  };
  const r: GroundTrial = { top: 0, to20: Infinity, to32: Infinity, to40: Infinity, brakeM: 0, turnTop: 0, turnKmh: 0, pivot: 0, rollDeg: 0 };
  const mark = (t: number) => {
    const k = kmh(v);
    if (k >= 20 && t < r.to20) r.to20 = t;
    if (k >= 32 && t < r.to32) r.to32 = t;
    if (k >= 39.5 && t < r.to40) r.to40 = t;
  };
  i.throttle = 1;
  go(120, mark);
  r.top = kmh(v);
  const circle = (max: number) => {
    let turned = 0, prev = headingOf(v);
    return go(max, () => {
      const h = headingOf(v);
      turned += wrapPi(h - prev);
      prev = h;
      r.rollDeg = Math.max(r.rollDeg, Math.abs(Math.asin(clamp(noseSide(v), -1, 1))) / DEG);
      return Math.abs(turned) >= 2 * Math.PI;
    });
  };
  i.steer = 1;
  r.turnTop = circle(150);
  r.turnKmh = kmh(v);
  i.steer = 0;
  go(60);
  const at = v.pos.clone();
  i.throttle = 0;
  i.brake = true;
  go(30, () => v.vel.length() < 0.02);
  r.brakeM = v.pos.distanceTo(at);
  i.brake = false;
  i.throttle = def.wheeled ? 0.25 : 0;
  i.steer = 1;
  r.pivot = circle(150);
  return r;
}
const noseSide = (v: VehicleState) => { const q = v.quat; return 2 * (q.x * q.y + q.z * q.w); };

export function turnAim(v: VehicleState, alt: number, lead: number, out: { set(x: number, y: number, z: number): unknown }): void {
  const h = headingOf(v) + lead, e = clamp((alt - v.pos.y) * 0.004 - v.vel.y * 0.01, -0.3, 0.3);
  out.set(Math.sin(h) * Math.cos(e), Math.sin(e), Math.cos(h) * Math.cos(e));
}
export interface AirTrial { top: number; dry: number; altDrift: number; turnFirst: number; turnSustained: number; turnG: number; turnKmh: number; peakG: number; climb: number; climbDeg: number; rollDegS: number; }
export function flightTrial(def: AirDef, dt = 1 / 60): AirTrial {
  const map = testMap(), r: AirTrial = { top: 0, dry: 0, altDrift: 0, turnFirst: 0, turnSustained: 0, turnG: 0, turnKmh: 0, peakG: 0, climb: 0, climbDeg: 0, rollDegS: 0 };
  const start = (y: number, speed: number) => ({ v: makeVehicle(def, { y, speed }), i: neutralInput() });
  {
    const { v, i } = start(300, def.cornerMs);
    i.throttle = 1.1;
    for (let t = 0; t < 240; t += dt) { stepAir(v, def, i, FIT, map, dt); r.altDrift = Math.max(r.altDrift, Math.abs(v.pos.y - 300)); }
    r.top = kmh(v);
    i.throttle = 1;
    for (let t = 0; t < 120; t += dt) stepAir(v, def, i, FIT, map, dt);
    r.dry = kmh(v);
  }
  {
    const { v, i } = start(1000, def.cornerMs);
    i.throttle = 1.1;
    let turned = 0, late = 0, prev = headingOf(v), n = 0;
    for (let t = 0; t < 110; t += dt) {
      turnAim(v, 1000, 1.4, i.aim);
      stepAir(v, def, i, FIT, map, dt);
      const h = headingOf(v), d = wrapPi(h - prev);
      prev = h;
      turned += d;
      if (!r.turnFirst && turned > 2 * Math.PI) r.turnFirst = t;
      r.peakG = Math.max(r.peakG, v.gLoad);
      if (t > 70) { late += d; r.turnG += v.gLoad; r.turnKmh += kmh(v); n++; }
    }
    r.turnSustained = (2 * Math.PI * 40) / late;
    r.turnG /= n;
    r.turnKmh /= n;
  }
  for (const deg of [2, 4, 7, 11, 16, 24, 35, 50, 70]) {
    const { v, i } = start(300, def.cornerMs);
    i.throttle = 1.1;
    i.aim.set(0, Math.sin(deg * DEG), Math.cos(deg * DEG));
    for (let t = 0; t < 20; t += dt) stepAir(v, def, i, FIT, map, dt);
    const e = v.pos.y + v.vel.lengthSq() / 2 / G;
    for (let t = 0; t < 5; t += dt) stepAir(v, def, i, FIT, map, dt);
    const ps = (v.pos.y + v.vel.lengthSq() / 2 / G - e) / 5;
    if (ps > r.climb) { r.climb = ps; r.climbDeg = deg; }
  }
  {
    const { v, i } = start(1500, def.cornerMs);
    i.throttle = i.roll = 1;
    for (let t = 0; t < 3; t += dt) { stepAir(v, def, i, FIT, map, dt); r.rollDegS = Math.max(r.rollDegS, v.angVel.z / DEG); }
  }
  return r;
}
export { noseOf };
