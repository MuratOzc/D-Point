import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { DEG, clamp } from '../../src/core/math.ts';
import type { AirDef } from '../../src/core/types/vehicles.ts';
import type { BattleMap } from '../../src/world/types.ts';
import type { ControlInput } from '../../src/core/types/input.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { AIR_IDS, getAir } from '../../src/content/index.ts';
import { stepAir, type AirStep } from '../../src/battle/air/index.ts';
import type { Fitness } from '../../src/battle/damage/index.ts';
import { neutralInput } from '../../src/battle/match/index.ts';
import { FIT, finite, testMap } from './dynamics.ts';

export const DEFS = [...AIR_IDS.ww2, ...AIR_IDS.modern].map(getAir).filter((d) => !d.rotor);
export const AGILE = DEFS.filter((d) => d.cls !== 'bomber'), BOMBERS = DEFS.filter((d) => d.cls === 'bomber'), FIGHTERS = DEFS.filter((d) => d.cls === 'fighter');
export const RATES = [60, 30];
export const SKY = testMap({ height: () => -30000 });

export function fly(v: VehicleState, d: AirDef, i: ControlInput, seconds: number, each?: (r: AirStep, t: number) => boolean | void, o: { hz?: number; map?: BattleMap; fit?: () => Fitness; destroyed?: Set<number> } = {}) {
  const hz = o.hz ?? 60, n = Math.round(seconds * hz);
  for (let k = 1; k <= n; k++) {
    const r = stepAir(v, d, i, o.fit?.() ?? FIT, o.map ?? SKY, 1 / hz, o.destroyed);
    assert.ok(finite(v), `${d.id}: state is not finite`);
    if (each?.(r, k / hz)) return k / hz;
  }
  return Infinity;
}
export const safe = (d: AirDef) => (r: AirStep) => { assert.ok(!r.breakup && !r.crashed, `${d.id} ${r.breakup ? 'breaks up' : 'crashes'}`); };
export const input = (throttle: number, o: Partial<ControlInput> = {}): ControlInput => Object.assign(neutralInput(), { throttle }, o);
export const bankOf = (v: VehicleState) => Math.abs(Math.asin(clamp(new Vector3(1, 0, 0).applyQuaternion(v.quat).y, -1, 1))) / DEG;
export const upOf = (v: VehicleState) => new Vector3(0, 1, 0).applyQuaternion(v.quat).y;
export const within = (x: number, lo: number, hi: number, what: string) => assert.ok(x >= lo && x <= hi, `${what}: ${x.toFixed(2)} not in ${lo}..${hi}`);
export const glide = (v: VehicleState, i: ControlInput, d: AirDef, clear: number, wheels: boolean) => {
  const deg = clear > 12 ? (wheels ? -3 : -2.5) : clear > 4 ? -1.5 : wheels ? -0.6 : -0.4;
  i.aim.set(0, Math.sin(deg * DEG), Math.cos(deg * DEG));
  i.throttle = v.grounded ? 0 : clamp(0.35 + (d.stallMs * 1.25 - v.vel.length()) * 0.08, 0, 1);
};
