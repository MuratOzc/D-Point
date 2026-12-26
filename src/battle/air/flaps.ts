import { approach, clamp, lerp } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { FlapSetting, VehicleState } from '../../core/types/state.ts';
import { RHO0, density } from './spec.ts';
import type { AirMem } from './state.ts';

type Flaps = NonNullable<AirDef['flaps']>;
const TOUGH = 1.06, GIVE = 9;

export const indicated = (v: VehicleState): number => v.vel.length() * Math.sqrt(density(v.pos.y) / RHO0);
const full = (f: Flaps) => f.steps[f.steps.length - 1][1];
export function flapLimit(f: Flaps, part: number): number {
  const deg = part * full(f);
  let [d0, v0] = f.limits[0];
  if (deg <= d0) return v0;
  for (const [d1, v1] of f.limits) {
    if (deg <= d1) return d1 > d0 ? lerp(v0, v1, (deg - d0) / (d1 - d0)) : v1;
    d0 = d1;
    v0 = v1;
  }
  return v0;
}
function room(f: Flaps, ias: number) {
  let part = 1;
  while (part > 0 && flapLimit(f, part) < ias) part -= 0.02;
  return Math.max(0, part);
}
export const partOf = (f: Flaps, set: FlapSetting): number => (f.steps.find(([s]) => s === set)?.[1] ?? 0) / full(f);
export const flapStep = (f: Flaps, most: FlapSetting): FlapSetting => f.steps.reduce<FlapSetting>((best, [s]) => (s <= most ? s : best), 0);

export const flapStrain = (v: VehicleState, def: AirDef): number => (def.flaps && !def.flaps.auto && !def.flaps.yields && (v.flaps ?? 0) > 0.02 ? indicated(v) / flapLimit(def.flaps, v.flaps!) : 0);
export const readyFlaps = (def: AirDef): Pick<VehicleState, 'flaps' | 'flapsSet'> => {
  const f = def.flaps;
  if (!f) return {};
  const set = f.auto ? 3 : flapStep(f, 2);
  return { flaps: partOf(f, set), flapsSet: set };
};

export const flapLift = (def: AirDef, part: number): number => (def.flaps ? def.flaps.lift * (1 - (1 - clamp(part, 0, 1)) ** 1.8) : 0);
export const flapDrag = (def: AirDef, part: number): number => (def.flaps ? def.flaps.drag * clamp(part, 0, 1) ** 1.5 : 0);

export function flapNext(v: VehicleState, def: AirDef): { set: FlapSetting; ms: number } | null {
  const f = def.flaps, next = !f || f.auto || v.flaps === undefined ? undefined : f.steps.find(([s]) => s > (v.flapsSet ?? 0));
  return next ? { set: next[0], ms: flapLimit(f!, next[1] / full(f!)) } : null;
}
export function pressFlaps(v: VehicleState, def: AirDef, ias: number): string | null {
  const f = def.flaps, set = v.flapsSet ?? 0;
  if (!f) return 'This aircraft has no flaps';
  if (v.flaps === undefined) return 'The flaps are gone';
  if (f.auto) return 'The flaps follow the landing gear by themselves';
  const next = f.steps.find(([s]) => s > set);
  if (next && ias <= flapLimit(f, next[1] / full(f))) v.flapsSet = next[0];
  else if (set) v.flapsSet = 0;
  else return 'Too fast to lower the flaps';
  return null;
}
export function runFlaps(v: VehicleState, def: AirDef, m: AirMem, ias: number, dt: number): void {
  const f = def.flaps;
  if (!f || v.flaps === undefined) return;
  if (f.auto) v.flapsSet = v.gearDown || m.onGround ? 3 : 0;
  let want = partOf(f, v.flapsSet ?? 0);
  if (f.auto || f.yields) want = Math.min(want, room(f, ias));
  v.flaps = approach(v.flaps, want, dt / f.runS);
  const over = f.auto || f.yields || v.flaps < 0.02 ? 0 : ias / flapLimit(f, v.flaps) - TOUGH;
  m.flutter = Math.max(0, m.flutter + (over > 0 ? over * GIVE + 0.3 : -0.5) * dt);
  if (m.flutter < 1) return;
  m.flutter = 0;
  v.flaps = undefined;
  v.flapsSet = 0;
}
