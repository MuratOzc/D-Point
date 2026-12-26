import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import { DEG, Rng } from '../../src/core/math.ts';
import type { AirDef, GroundDef, VehicleDef } from '../../src/core/types/vehicles.ts';
import type { HitReport } from '../../src/core/types/hits.ts';
import type { ShellDef } from '../../src/core/types/weapons.ts';
import type { V3 } from '../../src/core/types/ids.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { boxPlates, plate, prismShell, profileShell, ringPlates } from '../../src/content/blueprint.ts';
import { punch } from '../../src/content/modern/build.ts';
import { placeholderAir, placeholderGround } from './placeholder.ts';
import { freshParts, resolveHit, sweepVehicle } from '../../src/battle/damage/index.ts';

const base = placeholderGround('t34_85', 'ww2');

export const APHE88: ShellDef = {
  id: 'aphe88', name: '88 mm APHE', type: 'APHE', caliberMm: 88, massKg: 10.2, velocity: 773, drag: 0.00011,
  pen: [[10, 165], [500, 151], [1000, 138], [2000, 116]], tntKg: 0.1, fuseMm: 14, fuseDelayM: 1.2, ricochet: [47, 60, 65], tracer: true,
};
export const AP75: ShellDef = { ...APHE88, id: 'ap75', name: '75 mm AP', type: 'AP', caliberMm: 75, massKg: 6.8, pen: [[10, 138], [1000, 111]], tntKg: 0, fuseMm: undefined, fuseDelayM: undefined };
export const ROD120: ShellDef = {
  id: 'rod120', name: '120 mm APFSDS', type: 'APFSDS', caliberMm: 120, massKg: 4.6, velocity: 1575, drag: 0.00004,
  pen: [[10, 640], [1000, 610], [2000, 580]], tntKg: 0, ricochet: [78, 82, 85], tracer: true,
};
export const HEAT105: ShellDef = { ...APHE88, id: 'heat105', name: '105 mm HEAT', type: 'HEAT', caliberMm: 105, velocity: 1170, drag: 0.0003, pen: [[0, 400]], tntKg: 1.3, fuseMm: undefined, fuseDelayM: undefined, ricochet: [65, 72, 77] };
export const HESH120: ShellDef = { ...HEAT105, id: 'hesh120', name: '120 mm HESH', type: 'HESH', caliberMm: 120, velocity: 670, pen: [[0, 152]], tntKg: 5, ricochet: [73, 77, 80] };
export const HE152: ShellDef = { ...HEAT105, id: 'he152', name: '152 mm HE', type: 'HE', caliberMm: 152, massKg: 40, velocity: 430, drag: 0.00012, pen: [[0, 48]], tntKg: 5.9, ricochet: [79, 80, 81] };
export const HE88: ShellDef = { ...HE152, id: 'he88', name: '88 mm HE', caliberMm: 88, velocity: 820, pen: [[0, 20]], tntKg: 0.93 };
export const AUTO30: ShellDef = { ...ROD120, id: 'auto30', name: '30 mm APDS', type: 'APDS', caliberMm: 30, massKg: 0.3, velocity: 1120, drag: 0.00025, pen: [[10, 90], [1000, 66]], ricochet: [60, 66, 72] };
export const HE20: ShellDef = { ...HE152, id: 'he20', name: '20 mm HE', caliberMm: 20, massKg: 0.115, velocity: 900, drag: 0.0012, pen: [[0, 3]], tntKg: 0.011, ricochet: [79, 80, 81] };
export const MG50: ShellDef = { ...AP75, id: 'mg50', name: '.50 AP', type: 'MG', caliberMm: 12.7, massKg: 0.045, velocity: 880, drag: 0.0008, pen: [[10, 27], [500, 14]] };

const turretBottom: [number, number][] = [[0.75, 1.25], [-0.75, 1.25], [-1.05, 0.3], [-0.9, -1.2], [0.9, -1.2], [1.05, 0.3]];
const turretTop: [number, number][] = turretBottom.map(([x, z]) => [x * 0.82, z * 0.9]);

export const medium: GroundDef = {
  ...base, dims: [3, 2.7, 6],
  crew: [
    { id: 'driver', role: 'driver', name: 'Driver', group: 'hull', center: [0.55, 1.05, 1.55], size: [0.5, 1, 0.6] },
    { id: 'radio', role: 'radio', name: 'Radio operator', group: 'hull', center: [-0.55, 1.05, 1.55], size: [0.5, 1, 0.6] },
    { id: 'gunner', role: 'gunner', name: 'Gunner', group: 'turret', center: [0.45, 0, 0.35], size: [0.45, 1, 0.5] },
    { id: 'commander', role: 'commander', name: 'Commander', group: 'turret', center: [0.45, 0.1, -0.5], size: [0.45, 1.1, 0.5] },
    { id: 'loader', role: 'loader', name: 'Loader', group: 'turret', center: [-0.5, 0, -0.1], size: [0.5, 1.1, 0.5] },
  ],
  modules: [
    { id: 'engine', type: 'engine', name: 'Engine', group: 'hull', center: [0, 0.95, -1.9], size: [1.2, 0.8, 1.3], hp: 100 },
    { id: 'transmission', type: 'transmission', name: 'Transmission', group: 'hull', center: [0, 0.75, -2.7], size: [1.4, 0.5, 0.3], hp: 100 },
    { id: 'fuel', type: 'fuel', name: 'Fuel tank', group: 'hull', center: [0, 0.7, -1], size: [1.6, 0.4, 0.4], hp: 60 },
    { id: 'ammo_l', type: 'ammo', name: 'Left sponson rack', group: 'hull', center: [1, 1.25, 0.3], size: [0.35, 0.45, 1.5], hp: 60, rounds: 25, order: 1 },
    { id: 'ammo_r', type: 'ammo', name: 'Right sponson rack', group: 'hull', center: [-1, 1.25, 0.3], size: [0.35, 0.45, 1.5], hp: 60, rounds: 25, order: 0 },
    { id: 'ready', type: 'ammo', name: 'Ready rack', group: 'turret', center: [-0.3, 0.3, -0.95], size: [0.8, 0.35, 0.25], hp: 40, rounds: 10, order: 2 },
    { id: 'breech', type: 'breech', name: 'Gun breech', group: 'gun', center: [0, 0, -0.35], size: [0.32, 0.36, 0.9], hp: 80 },
    { id: 'barrel', type: 'barrel', name: 'Gun barrel', group: 'gun', center: [0, 0, 2.4], size: [0.18, 0.18, 4], hp: 60, shape: 'cylZ' },
    { id: 'traverse', type: 'traverse', name: 'Turret drive', group: 'turret', center: [0.7, 0, 0.8], size: [0.25, 0.25, 0.25], hp: 40 },
    { id: 'optics', type: 'optics', name: 'Gun sight', group: 'turret', center: [0.35, 0.45, 1], size: [0.12, 0.12, 0.35], hp: 20 },
    { id: 'track_l', type: 'track_l', name: 'Left track', group: 'hull', center: [1.45, 0.45, 0], size: [0.4, 0.9, 5.6], hp: 70 },
    { id: 'track_r', type: 'track_r', name: 'Right track', group: 'hull', center: [-1.45, 0.45, 0], size: [0.4, 0.9, 5.6], hp: 70 },
  ],
  plates: [
    ...punch(profileShell('hull', 'hull', [
      { z: 2.5, y: 0.45, halfW: 1.25 }, { z: 2.9, y: 0.8, halfW: 1.25 }, { z: 1.95, y: 1.6, halfW: 1.25 }, { z: -2.6, y: 1.6, halfW: 1.25 }, { z: -2.95, y: 0.6, halfW: 1.25 },
    ], [{ mm: 51, name: 'Lower front' }, { mm: 63, name: 'Glacis' }, { mm: 20, name: 'Hull roof' }, { mm: 38, name: 'Hull rear' }, { mm: 20, name: 'Belly' }], { mm: 45 }), 'hull_e2', 0, 0.35, 0.89),
    ...prismShell('turret', 'turret', turretBottom, 0, turretTop, 0.8, [{ mm: 76, name: 'Turret front', mat: 'cast' }, { mm: 60 }, { mm: 60 }, { mm: 60 }, { mm: 60 }, { mm: 60 }], { mm: 25 }),
    ...ringPlates('mantlet', 'gun', [-0.45, 0, 0.12], 0.36, 0.36, 0.9, 14, { mm: 89, name: 'Mantlet', mat: 'cast' }, 'z').map((p) => ({ ...p, verts: p.verts.map((v): V3 => [v[2] - 0.57, v[1], 0.36 + (v[0] + 0.45)]) })),
  ],
  weapons: [{ ...base.weapons[0], ammo: [{ shell: APHE88, count: 60 }] }],
  turret: { pivot: [0, 1.6, 0.35], traverseDegS: 24 },
  gun: { ...base.gun, pivot: [0, 0.4, 1.05] },
};

export const mbt: GroundDef = {
  ...base, id: 'm1a2', era: 'modern', cls: 'mbt', dims: [3.6, 2.4, 7.8], massT: 62,
  crew: [
    { id: 'driver', role: 'driver', name: 'Driver', group: 'hull', center: [0, 0.95, 2.6], size: [0.6, 0.8, 1.2] },
    { id: 'gunner', role: 'gunner', name: 'Gunner', group: 'turret', center: [-0.55, 0, 0.3], size: [0.5, 1.1, 0.6] },
    { id: 'commander', role: 'commander', name: 'Commander', group: 'turret', center: [-0.6, 0.15, -0.5], size: [0.5, 1.2, 0.6] },
    { id: 'loader', role: 'loader', name: 'Loader', group: 'turret', center: [0.55, 0, -0.2], size: [0.55, 1.3, 0.55] },
  ],
  modules: [
    { id: 'engine', type: 'engine', name: 'Engine', group: 'hull', center: [0, 0.95, -2.7], size: [1.6, 0.9, 1.5], hp: 120 },
    { id: 'transmission', type: 'transmission', name: 'Transmission', group: 'hull', center: [0, 0.9, -3.6], size: [1.8, 0.7, 0.3], hp: 120 },
    { id: 'fuel_l', type: 'fuel', name: 'Left fuel tank', group: 'hull', center: [0.95, 0.95, 2.6], size: [0.6, 0.6, 1.2], hp: 80 },
    { id: 'fuel_r', type: 'fuel', name: 'Right fuel tank', group: 'hull', center: [-0.95, 0.95, 2.6], size: [0.6, 0.6, 1.2], hp: 80 },
    { id: 'hull_ammo', type: 'ammo', name: 'Hull rack', group: 'hull', center: [0.7, 0.95, -1.5], size: [0.6, 0.6, 0.5], hp: 70, rounds: 6, order: 0 },
    { id: 'bustle', type: 'ammo', name: 'Bustle ammo', group: 'turret', center: [0, 0.4, -1.75], size: [1.9, 0.5, 0.7], hp: 80, rounds: 34, order: 1, blowout: true },
    { id: 'breech', type: 'breech', name: 'Gun breech', group: 'gun', center: [0, 0, -0.4], size: [0.4, 0.4, 1.2], hp: 100 },
    { id: 'barrel', type: 'barrel', name: 'Gun barrel', group: 'gun', center: [0, 0, 3], size: [0.2, 0.2, 5], hp: 80, shape: 'cylZ' },
    { id: 'track_l', type: 'track_l', name: 'Left track', group: 'hull', center: [1.45, 0.5, 0], size: [0.6, 1, 7], hp: 100 },
    { id: 'track_r', type: 'track_r', name: 'Right track', group: 'hull', center: [-1.45, 0.5, 0], size: [0.6, 1, 7], hp: 100 },
  ],
  plates: [
    ...punch(boxPlates('hull', 'hull', [0, 0.95, 0], [2.6, 1.1, 7.6], [{ mm: 620, mat: 'composite' }, { mm: 40 }, { mm: 50, name: 'Hull side' }, { mm: 50, name: 'Hull side' }, { mm: 38 }, { mm: 30 }]), 'hull_top', 0, 0.3, 1.06),
    ...[-1, 1].map((s) => plate(`skirt_${s}`, 'hull', [[1.78 * s, 0.6, -3.5], [1.78 * s, 1.4, -3.5], [1.78 * s, 1.4, 3.5], [1.78 * s, 0.6, 3.5]], { mm: 8, mat: 'spaced', name: 'Side skirt' })),
    plate('era_l', 'hull', [[1.85, 0.6, 0], [1.85, 1.4, 0], [1.85, 1.4, 0.8], [1.85, 0.6, 0.8]], { mm: 20, mat: 'era', name: 'ERA block', ke: 1, ce: 20 }),
    ...boxPlates('turret', 'turret', [0, 0.4, -0.4], [2.9, 0.8, 3.6], [{ mm: 700, mat: 'composite' }, { mm: 40 }, { mm: 220, mat: 'composite' }, { mm: 220, mat: 'composite' }, { mm: 40 }, null]),
    plate('bulkhead', 'turret', [[1.4, 0, -1.3], [1.4, 0.8, -1.3], [-1.4, 0.8, -1.3], [-1.4, 0, -1.3]], { mm: 25, mat: 'spaced', name: 'Blast door' }),
  ],
  weapons: [{ ...base.weapons[0], ammo: [{ shell: ROD120, count: 40 }] }],
  turret: { pivot: [0, 1.5, 0.3], traverseDegS: 42 },
  gun: { ...base.gun, pivot: [0, 0.4, 1.2] },
};

export const light: GroundDef = {
  ...medium, id: 'm18', plates: medium.plates.filter((p) => p.id !== 'turret_roof').map((p) => ({ ...p, thicknessMm: Math.min(p.thicknessMm, 13) })),
};
export const fighter: AirDef = placeholderAir('p51d', 'ww2');

export function make(def: VehicleDef, ammoLoad = 1): VehicleState {
  return {
    id: 2, defId: def.id, playerId: 'v', name: 'Victim', bot: true, team: 'red', alive: true, bornAt: 0, diedAt: 0, deathCause: null,
    pos: new Vector3(), quat: new Quaternion(), vel: new Vector3(), angVel: new Vector3(), turretYaw: 0, gunPitch: 0, trackL: 0, trackR: 0, rpm: 0, gear: 1,
    grounded: true, spread: 0, throttle: 0, afterburner: false, gLoad: 1, aoa: 0, stick: new Vector3(), gearDown: false, gEffect: 0, flares: 0,
    weapons: def.weapons.map((w) => ({ ammo: w.ammo.map((a) => Math.round(a.count * ammoLoad)), loaded: 0, next: 0, reload: 0, reloadTotal: 1, magazine: 1, muzzle: 0 })),
    activeWeapon: 0, ...freshParts(def), fire: 0, repair: { kind: 'none', left: 0, total: 0 }, fpe: 2, smoke: 1, rangeM: null, lock: null, spottedUntil: 0, invulnerableUntil: 0,
  };
}
export const ctx = (rng: Rng, dist = 500) => ({ reportId: 1, time: 10, shooter: null, dist, rng });

export function shoot(v: VehicleState, def: VehicleDef, shell: ShellDef, from: V3, aim: V3, rng: Rng, dist = 500): HitReport | null {
  const p = new Vector3(...from), d = new Vector3(...aim).sub(p).normalize().multiplyScalar(shell.velocity);
  return resolveHit(v, def, shell, p, d, ctx(rng, dist));
}
export interface Rates { shots: number; pens: number; kills: number; causes: Record<string, number>; perPen: number; }
export function volley(def: VehicleDef, shell: ShellDef, azDeg: number, box: { x: [number, number]; y: [number, number] }, n = 600, seed = 1, ammoLoad = 1): Rates {
  const rng = new Rng(seed), s = Math.sin(azDeg * DEG), c = Math.cos(azDeg * DEG), out: Rates = { shots: 0, pens: 0, kills: 0, causes: {}, perPen: 0 };
  for (let i = 0; i < n; i++) {
    const x = rng.range(...box.x), y = rng.range(...box.y), v = make(def, ammoLoad);
    const aim: V3 = [x * c, y, -x * s], from: V3 = [aim[0] + s * 20, y + 0.3, aim[2] + c * 20];
    const r = shoot(v, def, shell, from, aim, rng);
    if (!r) continue;
    out.shots++;
    if (r.outcome === 'pen' || r.outcome === 'kill') out.pens++;
    if (r.outcome === 'kill') { out.kills++; out.causes[r.deathCause!] = (out.causes[r.deathCause!] ?? 0) + 1; }
  }
  out.perPen = out.kills / Math.max(1, out.pens);
  return out;
}

export interface Hail { hits: number; kills: number; atKill: number; worn: Map<string, number>; }
export function hail(def: VehicleDef, shell: ShellDef, yawDeg: number, elevDeg: number, hits: number, trials = 4, seed = 9): Hail {
  const rng = new Rng(seed), out: Hail = { hits: 0, kills: 0, atKill: 0, worn: new Map() }, half = def.dims[2] / 2;
  const a = yawDeg * DEG, el = elevDeg * DEG, d = new Vector3(-Math.sin(a) * Math.cos(el), -Math.sin(el), -Math.cos(a) * Math.cos(el)), vel = d.clone().multiplyScalar(shell.velocity * 0.9);
  for (let k = 0; k < trials; k++) {
    const v = make(def);
    let n = 0;
    for (let tries = 0; n < hits && tries < hits * 20; tries++) {
      const aim = new Vector3(rng.range(-half, half), rng.range(0.1, def.dims[1]), rng.range(-half, half)), from = aim.clone().addScaledVector(d, -14);
      const t = sweepVehicle(v, def, from, aim.addScaledVector(d, 14));
      if (t < 0) continue;
      const r = resolveHit(v, def, shell, from.addScaledVector(d, t), vel, ctx(rng, 200));
      if (!r) continue;
      n++;
      if (r.deathCause) { out.kills++; out.atKill += n; break; }
    }
    out.hits += n;
    def.modules.forEach((m, i) => out.worn.set(m.type, Math.max(out.worn.get(m.type) ?? 0, 1 - v.modules[i].hp / v.modules[i].max)));
    v.crew.forEach((c) => out.worn.set('crew', Math.max(out.worn.get('crew') ?? 0, 1 - c.hp / c.max)));
  }
  out.atKill /= Math.max(1, out.kills);
  return out;
}

export const between = (v: number, lo: number, hi: number, what: string) => assert.ok(v >= lo && v <= hi, `${what}: ${v.toFixed(3)} not in ${lo}..${hi}`);
export const ix = (def: VehicleDef, id: string) => def.modules.findIndex((m) => m.id === id);
export const crewIx = (def: VehicleDef, id: string) => def.crew.findIndex((m) => m.id === id);
export const share = (n: number, f: (rng: Rng) => boolean, seed = 5) => {
  const rng = new Rng(seed);
  let k = 0;
  for (let i = 0; i < n; i++) if (f(rng)) k++;
  return k / n;
};
