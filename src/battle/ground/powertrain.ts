import { clamp, damp, approach } from '../../core/math.ts';
import type { GroundSpec } from './spec.ts';
import type { GroundMem } from './state.ts';

const IDLE = 0.2, STALL = 0.42, SHIFT_LOSS = 0.12;
const pull = (spec: GroundSpec, gears: number[], g: number, speed: number) => {
  const top = gears[g], x = speed / top, e = Math.max(x, STALL);
  return (spec.power * (1 + 0.45 * (1 - e)) * clamp((1.015 - x) / 0.03, 0, 1)) / top;
};

/** Uphill the crew shifts faster: a tank that lost more speed than this would fall back to the lower gear. */
const quickShift = (spec: GroundSpec, speed: number, load: number) => (SHIFT_LOSS * speed) / Math.max(load * (1 - spec.shiftTorque), 0.01);

export const LUG = 0.3;
export function driveForce(m: GroundMem, spec: GroundSpec, speed: number, demand: number, load: number, idle: number, h: number): number {
  const gears = m.dir > 0 ? spec.fwd : spec.rev, last = gears.length - 1;
  m.gear = Math.min(m.gear, last);
  const works = m.shove > 0 || m.lug > LUG;
  m.pedal = damp(m.pedal, demand, demand > m.pedal ? 3.2 : 9, h);
  m.hold = Math.max(0, m.hold - h);
  const x = speed / gears[m.gear];
  if (speed < 0.4 && m.shift <= 0 && demand > 0.05 && m.pedal < 0.1) {
    m.gear = 0;
    for (let g = last; g > 0; g--) if (gears[g] < 5 && pull(spec, gears, g, speed) > load * 1.25 + spec.launch * clamp(1 - load / 3, 0.2, 1)) { m.gear = g; break; }
  }
  if (m.shift > 0) m.shift = Math.max(0, m.shift - h);
  else {
    let next = m.gear;
    if (x > 0.94 && m.gear < last && m.hold <= 0 && demand > 0.05) {
      for (let g = Math.min(last, m.gear + 2); g > m.gear; g--) {
        if (pull(spec, gears, g, speed) > load * 1.03 && (g === m.gear + 1 || speed / gears[g] > 0.52)) { next = g; break; }
      }
    } else if (m.gear > 0) {
      const weak = (g: number) => {
        const lower = speed / gears[g - 1], spare = pull(spec, gears, g, speed) - load;
        return demand > 0.5 ? (lower < 0.9 && spare < load * 0.02) || (speed > 0.6 && lower < 0.72 && spare < spec.launch * 0.3) : speed > 0.6 && lower < 0.5;
      };
      if ((m.hold <= 0 || (works && pull(spec, gears, m.gear, speed) < load * 0.9)) && weak(m.gear)) do next--; while (works && next > 0 && weak(next));
    }
    if (next !== m.gear) {
      const usual = spec.shiftS * (works ? 0.4 : 1);
      m.shift = next > m.gear ? Math.min(usual, quickShift(spec, speed, load)) : usual;
      m.gear = next;
      m.hold = spec.shiftS + 0.9;
    }
  }
  const e = clamp(speed / gears[m.gear], 0, 1.12);
  const revs = m.shift > 0 ? Math.max(IDLE, e * 0.8) : Math.max(e, idle, IDLE + (STALL + 0.12 - IDLE) * m.pedal);
  m.engine = damp(m.engine, revs, revs > m.engine ? 7 : 4.5, h);
  return pull(spec, gears, m.gear, speed) * m.pedal * (m.shift > 0 ? spec.shiftTorque : 1);
}

const EASY = 0.5;
export function driver(m: GroundMem, spec: GroundSpec, u: number, throttle: number, brake: boolean, h: number): { demand: number; brake: number } {
  let demand = 0, b = 0;
  const speed = Math.abs(u);
  if (brake) b = spec.brake;
  else if (throttle !== 0) {
    const dir = throttle > 0 ? 1 : -1;
    const rollback = u * dir < -0.02;
    if (rollback) b = spec.brake * 0.85;
    if (u * dir > -1.2) {
      if (m.dir !== dir) { m.dir = dir; m.gear = 0; m.shift = spec.shiftS; m.hold = 0; }
      const want = Math.abs(throttle) * (dir > 0 ? spec.fwd[spec.fwd.length - 1] : spec.rev[spec.rev.length - 1]);
      demand = Math.abs(throttle) > 0.98 ? 1 : clamp((want * 1.03 - speed) / Math.max(0.07, want * 0.08), 0, 1);
      if (!rollback && speed > want * 1.08 + 0.6) b = Math.min(1.2, speed - want);
    }
  } else if (m.led > 0) b = m.taut > 0 ? 0 : Math.max(m.check, speed < 0.4 ? spec.brake : 0);
  else if (m.nudged > 0) b = spec.brake * EASY;
  else if (speed < 1.1) b = spec.brake;
  m.brake = approach(m.brake, b, spec.brake * (b > m.brake ? 4 : 8) * h);
  return { demand, brake: m.brake };
}
