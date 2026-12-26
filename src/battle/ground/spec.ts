import { DEG, G, clamp } from '../../core/math.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { SurfaceKind } from '../../core/types/events.ts';

export interface GroundSpec {
  mass: number;
  power: number;
  fwd: number[];
  rev: number[];
  shiftS: number;
  shiftTorque: number;
  launch: number;
  brake: number;
  lateral: number;
  turnLoss: number;
  minRadius: number;
  contacts: { x: number; y: number; z: number; main: boolean }[];
  sumZ2: number;
  sumX2: number;
  sag: number;
  jounce: number;
  k: number;
  c: number;
  cg: number;
  lean: number;
  ix: number;
  iz: number;
  halfW: number;
  halfL: number;
  deck: number;
}

const cache = new WeakMap<GroundDef, GroundSpec>();
export function groundSpec(def: GroundDef): GroundSpec {
  const hit = cache.get(def);
  if (hit) return hit;
  const modern = def.era === 'modern', r = def.running, mass = def.massT * 1000, hpT = def.powerHp / def.massT;
  const power = (def.powerHp * 745.7 * (def.wheeled ? 0.84 : modern ? 0.71 : 0.7)) / mass;
  const top = def.topKmh / 3.6, reverse = def.reverseKmh / 3.6;
  const first = clamp((power * 1.15) / (G * 0.62), top * 0.09, top * 0.24);
  const n = clamp(Math.round(1 + Math.log(top / first) / Math.log(1.55)), 5, 7);
  const fwd = Array.from({ length: n }, (_, i) => first * (top / first) ** (i / (n - 1)));
  const rev = reverse > top * 0.9 ? fwd.map((v) => (v * reverse) / top) : reverse > first * 1.7 ? [first, reverse] : [reverse];
  const contacts: GroundSpec['contacts'] = [];
  const half = r.contactLength / 2, nose = Math.max(half + 0.25, def.dims[2] / 2 - 0.3);
  for (const side of [1, -1]) {
    for (let i = 0; i < 5; i++) contacts.push({ x: (side * r.gauge) / 2, y: 0, z: half * (i / 2 - 1), main: true });
    for (const end of [1, -1]) contacts.push({ x: (side * r.gauge) / 2, y: Math.min(0.75, (nose - half) * 0.55 + 0.1), z: end * nose, main: false });
  }
  const main = contacts.filter((p) => p.main);
  const w = 2 * Math.PI * (def.wheeled ? 1.45 : modern ? 1.35 : 1.2), zeta = def.glides ? 0.75 : modern ? 0.42 : 0.3;
  const cg = clamp(def.dims[1] * 0.4, 0.8, 1.3), h2 = (def.dims[1] * 0.6) ** 2;
  const spec: GroundSpec = {
    mass, power, fwd, rev,
    shiftS: def.glides ? 0.06 : modern ? 0.28 : def.neutralSteer ? 0.45 : 0.65, shiftTorque: def.glides ? 0.95 : modern ? 0.45 : 0,
    launch: def.glides ? 8 : clamp(0.85 + hpT * 0.058, 1.1, 2.5), brake: def.glides ? 9 : def.skis ? 1.3 : def.airscrew ? 4 : def.wheeled ? 6.5 : modern ? 5.8 : 4.6,
    lateral: def.glides ? 8 : def.wheeled ? 4.6 : 3.9, turnLoss: def.glides ? 0.15 : def.neutralSteer || def.wheeled ? 1.2 : 1.55, minRadius: Math.max(7, r.contactLength * 2),
    contacts, sumZ2: main.reduce((s, p) => s + p.z * p.z, 0), sumX2: main.reduce((s, p) => s + p.x * p.x, 0),
    sag: G / (w * w), jounce: G / (w * w) + 0.2, k: (w * w) / main.length, c: (2 * zeta * w) / main.length,
    cg, lean: def.glides ? 0.3 : 1.15, ix: ((def.dims[2] * 0.85) ** 2 + h2) / 12 + cg * cg, iz: ((def.dims[0] * 0.95) ** 2 + h2) / 12 + cg * cg,
    halfW: def.dims[0] / 2, halfL: def.dims[2] / 2, deck: Math.max(0.9, def.turret.pivot[1]),
  };
  cache.set(def, spec);
  return spec;
}

export interface Surface { roll: number; rollV: number; grip: number; turn: number; }
const SURFACES: Record<SurfaceKind, Surface> = {
  road: { roll: 0.024, rollV: 0.0006, grip: 0.78, turn: 1 },
  concrete: { roll: 0.023, rollV: 0.0006, grip: 0.78, turn: 1 },
  metal: { roll: 0.03, rollV: 0.0006, grip: 0.7, turn: 1 },
  wood: { roll: 0.032, rollV: 0.0008, grip: 0.7, turn: 0.95 },
  rock: { roll: 0.045, rollV: 0.003, grip: 0.7, turn: 0.88 },
  dirt: { roll: 0.046, rollV: 0.0022, grip: 0.7, turn: 0.9 },
  grass: { roll: 0.054, rollV: 0.0024, grip: 0.69, turn: 0.85 },
  sand: { roll: 0.085, rollV: 0.004, grip: 0.58, turn: 0.72 },
  ice: { roll: 0.026, rollV: 0.0006, grip: 0.2, turn: 0.55 },
  snow: { roll: 0.075, rollV: 0.0034, grip: 0.46, turn: 0.76 },
  brick: { roll: 0.06, rollV: 0.004, grip: 0.62, turn: 0.82 },
  glass: { roll: 0.024, rollV: 0.0006, grip: 0.7, turn: 1 },
  water: { roll: 0.1, rollV: 0.008, grip: 0.52, turn: 0.65 },
};
const AFLOAT: Surface = { roll: 0.02, rollV: 0.0004, grip: 1.15, turn: 1 };
export const surfaceUnder = (def: GroundDef, kind: SurfaceKind): Surface => (def.glides ? AFLOAT : surfaceOf(kind));
export const surfaceOf = (kind: SurfaceKind): Surface => SURFACES[kind] ?? SURFACES.grass;
export const turnRate = (def: GroundDef): number => def.hullTraverseDegS * DEG;
