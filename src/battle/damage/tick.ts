import { clamp, type Rng } from '../../core/math.ts';
import type { CrewRole, ModuleType } from '../../core/types/armour.ts';
import type { DeathCause, VehicleState } from '../../core/types/state.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { airframeLost, crewLost, crewUp, loseRounds, rackRounds, roleHp, runtime, type Swap } from './state.ts';

export const SWAP_S: Partial<Record<CrewRole, number>> = { gunner: 6, driver: 7, loader: 9 };
const STAND_INS: Partial<Record<CrewRole, CrewRole[]>> = {
  gunner: ['commander', 'loader', 'radio', 'driver'], driver: ['radio', 'loader', 'commander'], loader: ['radio'],
};
export const COOK_OFF = { fromS: 12, byS: 25, perS: 0.13 };
export const BURN_OUT_S = 38;
export const REPAIRED = 0.85;
export const DAMAGED = 0.6;

export function tickDamage(v: VehicleState, def: VehicleDef, dt: number, rng: Rng): DeathCause | null {
  if (!v.alive) return null;
  const burnt = v.fire > 0 ? burn(v, def, dt, rng) : null;
  if (burnt) return burnt;
  swapCrew(v, def, dt);
  const r = v.repair;
  if (r.kind !== 'none' && r.kind !== 'crew') {
    r.left -= dt;
    if (r.left <= 0) {
      if (r.kind === 'extinguish') v.fire = 0;
      else repairModules(v, def);
      idle(v);
    }
  }
  if (airframeLost(v, def)) return 'breakup';
  return crewLost(v, def) ? (v.fire > 0 ? 'fire' : 'crew') : null;
}
function idle(v: VehicleState) {
  v.repair.kind = 'none';
  v.repair.left = 0;
  v.repair.total = 0;
}

export function repairModules(v: VehicleState, def: VehicleDef): void {
  for (let i = 0; i < def.modules.length; i++) {
    const m = v.modules[i], t = def.modules[i].type, rack = (t === 'ammo' || t === 'autoloader') && m.hp <= 0 && (def.modules[i].rounds ?? 0) > 0;
    if (!rack) m.hp = Math.max(m.hp, m.max * REPAIRED);
  }
}

function burn(v: VehicleState, def: VehicleDef, dt: number, rng: Rng): DeathCause | null {
  v.fire += dt;
  const t = v.fire, air = def.kind === 'air';
  if (air && t > 4 && rng.chance(0.05 * dt)) { v.fire = 0; return null; }
  if (t > 3) {
    for (let i = 0; i < def.modules.length; i++) {
      const type = def.modules[i].type, m = v.modules[i];
      const rate = air ? (type === 'wing_l' || type === 'wing_r' || type === 'tail' ? 0.028 : type === 'engine' || type === 'fuel' ? 0.05 : 0.02)
        : type === 'engine' || type === 'fuel' ? 0.045 : type === 'transmission' || type === 'radiator' ? 0.03 : type === 'ammo' || type === 'autoloader' || type.startsWith('track') ? 0 : 0.012;
      m.hp = Math.max(0, m.hp - m.max * rate * dt);
    }
  }
  if (t > 8) for (const c of v.crew) if (c.hp > 0) c.hp = Math.max(0, c.hp - (air ? 0.045 : 0.022) * dt * rng.range(0.4, 1.6));
  if (t > COOK_OFF.fromS && (t > COOK_OFF.byS || rng.chance(COOK_OFF.perS * dt))) {
    for (let i = 0; i < def.modules.length; i++) {
      if (rackRounds(v, def, i) < 0.5) continue;
      if (!def.modules[i].blowout) { v.modules[i].hp = 0; return 'ammo'; }
      loseRounds(v, def, i);
      v.modules[i].hp = 0;
    }
  }
  return t > BURN_OUT_S ? 'fire' : null;
}

function findSwap(v: VehicleState, def: VehicleDef): Swap | null {
  const pair = def.crew.length === 2;
  for (const role of pair ? (['driver'] as const) : (['gunner', 'driver', 'loader'] as const)) {
    if (roleHp(v, def, role) > 0) continue;
    const to = def.crew.findIndex((c) => c.role === role);
    if (to < 0) continue;
    for (const from of pair ? (['gunner', 'commander'] as const) : STAND_INS[role]!) {
      let best = -1;
      def.crew.forEach((c, i) => { if (c.role === from && crewUp(v, i) && (best < 0 || v.crew[i].hp > v.crew[best].hp)) best = i; });
      if (best >= 0) return { from: best, to, left: SWAP_S[role]!, total: SWAP_S[role]! };
    }
  }
  return null;
}
function swapCrew(v: VehicleState, def: VehicleDef, dt: number) {
  const rt = runtime(v), r = v.repair;
  if (rt.swap && (!crewUp(v, rt.swap.from) || crewUp(v, rt.swap.to))) rt.swap = null;
  if (!rt.swap) rt.swap = findSwap(v, def);
  const s = rt.swap;
  if (!s) {
    if (r.kind === 'crew') idle(v);
    return;
  }
  s.left -= dt;
  if (r.kind === 'none') r.kind = 'crew';
  if (r.kind === 'crew') {
    r.left = Math.max(0, s.left);
    r.total = s.total;
  }
  if (s.left > 0) return;
  v.crew[s.to].hp = v.crew[s.from].hp;
  v.crew[s.from].hp = 0;
  rt.swap = null;
  if (r.kind === 'crew') idle(v);
}

export interface Fitness { drive: number; steer: number; traverse: number; elevate: number; reload: number; aim: number; canFire: boolean; canMove: boolean; canSee: boolean; }

export function moduleHealth(v: VehicleState, def: VehicleDef, type: ModuleType): number {
  let n = 0, sum = 0;
  for (let i = 0; i < def.modules.length; i++) if (def.modules[i].type === type) { n++; sum += v.modules[i].hp / v.modules[i].max; }
  return n ? sum / n : 1;
}
const grade = (h: number, broken: number, hurt: number) => (h <= 0 ? broken : h < DAMAGED ? hurt : 1);

export function fitness(v: VehicleState, def: VehicleDef): Fitness {
  const of = (t: ModuleType) => moduleHealth(v, def, t);
  const has = (r: CrewRole) => def.crew.some((c) => c.role === r);
  const engine = of('engine'), optics = of('optics');
  if (def.kind === 'air') {
    const pilot = roleHp(v, def, 'pilot'), wings = Math.min(of('wing_l'), of('wing_r')), controls = Math.min(of('controls'), of('tail'));
    const drive = engine <= 0 ? 0 : engine < DAMAGED ? 0.35 + engine * 0.6 : 1;
    return {
      drive, steer: pilot > 0 ? clamp(0.25 + 0.75 * controls, 0, 1) * (0.5 + 0.5 * wings) * (0.6 + 0.4 * pilot) : 0, traverse: 1, elevate: 1, reload: 1,
      aim: pilot > 0 ? (0.6 + 0.4 * pilot) * grade(optics, 0.6, 0.8) : 0, canFire: pilot > 0, canMove: drive > 0, canSee: pilot > 0,
    };
  }
  const seat = (r: CrewRole, spare: CrewRole) => (has(r) ? roleHp(v, def, r) : has(spare) ? roleHp(v, def, spare) : 1);
  const driver = seat('driver', 'commander'), gunner = seat('gunner', 'commander');
  const l = of('track_l'), r = of('track_r'), worst = Math.min(l, r), wheels = !!def.wheeled || !!def.skis, blown = !!def.airscrew;
  const running = worst > 0 ? (worst < 0.4 ? 0.7 : 1) : wheels && Math.max(l, r) > 0 ? 0.4 : 0;
  const power = grade(engine, 0, 0.5) * grade(of('transmission'), 0, 0.5) * grade(of('radiator'), 0.7, 0.85) * grade(of('fuel'), 0.6, 1);
  const drive = driver > 0 ? power * running * (0.7 + 0.3 * driver) : 0;
  const steer = driver > 0 && (power > 0 || blown) ? running * (0.7 + 0.3 * driver) * (power < 0.6 && !blown ? 0.7 : 1) : 0;
  let loaders = 0, loading = 0;
  def.crew.forEach((c, i) => { if (c.role === 'loader') { loaders++; loading += v.crew[i].hp; } });
  const hands = gunner > 0 ? 0.6 + 0.4 * gunner : 0;
  return {
    drive, steer,
    traverse: hands * grade(of('traverse'), 0.15, 0.5), elevate: hands * grade(of('elevation'), 0.15, 0.5),
    reload: (loaders ? 0.5 + 0.5 * (loading / loaders) : 1) * grade(of('autoloader'), 0.25, 0.6) * grade(of('breech'), 1, 0.7),
    aim: hands * grade(optics, 0.35, 0.7) * grade(of('barrel'), 0.3, 0.55),
    canFire: gunner > 0 && of('breech') > 0 && of('barrel') > 0,
    canMove: drive > 0, canSee: optics > 0 && gunner > 0,
  };
}
