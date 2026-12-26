import assert from 'node:assert/strict';
import type { ControlInput } from '../../src/core/types/input.ts';
import type { GroundDef } from '../../src/core/types/vehicles.ts';
import type { MapProp } from '../../src/world/types.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { DEG } from '../../src/core/math.ts';
import { GROUND_IDS, getGround } from '../../src/content/index.ts';
import { stepGround } from '../../src/battle/ground/index.ts';
import { neutralInput } from '../../src/battle/match/index.ts';
import { FIT, finite, headingOf, makeVehicle, testMap, tiltOf } from './dynamics.ts';

export const DEFS = [...GROUND_IDS.ww2, ...GROUND_IDS.modern].map(getGround);
export const NONE: ReadonlySet<number> = new Set<number>();
export const RATES = [60, 30];
type Step = ReturnType<typeof stepGround>;

export function run(v: VehicleState, def: GroundDef, i: ControlInput, map: ReturnType<typeof testMap>, seconds: number, hz = 60, each?: (r: Step, t: number) => boolean | void, others: VehicleState[] = [], destroyed = NONE) {
  const n = Math.round(seconds * hz);
  for (let k = 1; k <= n; k++) {
    const r = stepGround(v, def, i, FIT, map, destroyed, others, 0, 1 / hz);
    assert.ok(finite(v), `${def.id}: state is not finite`);
    if (each?.(r, k / hz)) return k / hz;
  }
  return Infinity;
}
export const drive = (throttle: number, steer = 0): ControlInput => Object.assign(neutralInput(), { throttle, steer });
export const prop = (id: number, x: number, z: number, hx: number, hz: number, o: Partial<MapProp> = {}): MapProp =>
  ({ id, kind: 'wall', x, y: 0, z, yaw: 0, scale: 1, half: [hx, 1.5, hz], crushT: Infinity, hp: Infinity, solid: true, variant: 0, ...o });

export function standsStill(hz: number, seconds: number, yaws: readonly number[]): void {
  for (const d of DEFS) for (const deg of [0, 12, 25]) for (const yaw of yaws) {
    const k = Math.tan(deg * DEG), map = testMap({ height: (_x, z) => z * k }), v = makeVehicle(d, { yaw });
    run(v, d, neutralInput(), map, 6, hz);
    const p = v.pos.clone(), q = v.quat.clone();
    let shake = 0;
    run(v, d, neutralInput(), map, seconds, hz, () => { shake = Math.max(shake, v.quat.angleTo(q)); });
    assert.ok(v.pos.distanceTo(p) < (0.02 * seconds) / 60, `${d.id} creeps ${v.pos.distanceTo(p).toFixed(3)} m on ${deg} deg`);
    assert.ok(shake < 0.0015, `${d.id} shakes ${(shake * 1000).toFixed(2)} mrad on ${deg} deg at ${hz} Hz`);
    assert.ok(Math.abs(tiltOf(v) / DEG - deg) < 5.5, `${d.id} sits at ${(tiltOf(v) / DEG).toFixed(1)} on ${deg} deg`);
  }
}

export function meetsWall(hz: number, yaws: readonly number[]): void {
  for (const d of DEFS) for (const yaw of yaws) {
    const wall = prop(1, 0, 130, 3000, 0.12), v = makeVehicle(d, { yaw, speed: d.topKmh / 3.6 }), i = drive(1);
    let depth = -9;
    run(v, d, i, testMap({ surface: 'road', props: [wall] }), 45, hz, () => {
      const c = Math.cos(headingOf(v)), s = Math.sin(headingOf(v));
      const reach = Math.abs(c) * (d.dims[2] / 2) + Math.abs(s) * (d.dims[0] / 2);
      depth = Math.max(depth, v.pos.z + Math.min(reach, d.dims[0] / 2) - (130 - 0.12));
    });
    assert.ok(depth < 0.35, `${d.id} is ${depth.toFixed(2)} m into the wall at yaw ${yaw}, ${hz} Hz`);
    if (yaw === 0.9) assert.ok(v.pos.x > 150, `${d.id} sticks to the wall instead of sliding along it`);
  }
}
