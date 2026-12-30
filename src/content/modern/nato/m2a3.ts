import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { ShellDef } from '../../../core/types/weapons.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { boxPlates, plate, type PlateSpec } from '../../blueprint.ts';
import { loftPlates } from '../../ww2/shape.ts';
import { at, bothSides, carve, clip, crew, hullShell, mod, punch, sidePanel, solid, tracks, turretRing } from '../build.ts';
import { coax, SHELLS } from '../rounds.ts';

const steel = (mm: number, name?: string): PlateSpec => ({ mm, name });
const RING: V3 = [-0.17, 1.98, -0.42];
export const SHOULDER = { low: [1.54, 1.82], high: [1.22, 1.98] } as const;
const hull = (() => {
  let p = hullShell({
    yb: 0.42, ys: 1.12, yd: 1.98, wt: 0.9, ws: 1.54, wd: 1.54,
    belly: [2.62, -2.75], nose: 3.18, glacis: 1.62, rear: [-2.95, -2.84],
    ufp: steel(40), lfp: steel(45), bellyMm: steel(15), floor: steel(12), rearUp: steel(30, 'Rear ramp'), rearLow: steel(30, 'Rear ramp, lower part'),
    stops: [0.75, -1.45],
    side: [steel(45, 'Left side, driver'), steel(45, 'Left side, fighting compartment'), steel(45, 'Left side, troop bay')],
    lower: [steel(22), steel(22), steel(22)],
    deck: [steel(16), steel(16), steel(14, 'Troop bay roof')],
  });
  const { low: [x0, y0], high: [x1, y1] } = SHOULDER, ahead = (y: number) => 1.62 + ((1.98 - y) * 1.56) / 0.86, astern = (y: number) => -2.95 + ((1.98 - y) * 0.11) / 0.86;
  for (const s of [1, -1]) p = p.flatMap((q) => { const verts = clip(q.verts, { n: [(y1 - y0) * s, x0 - x1, 0], d: (y1 - y0) * x0 + (x0 - x1) * y0 }); return verts.length ? [{ ...q, verts }] : []; });
  p.push(...bothSides('hull_shoulder', 'hull', [[x0, y0, ahead(y0)], [x1, y1, ahead(y1)], [x1, y1, astern(y1)], [x0, y0, astern(y0)]], steel(30, 'Left shoulder plate'), [0, 1.2, 0]));
  p = punch(p, 'hull_deck', RING[0], RING[2], 0.78);
  p = carve(p, 'hull_ufp', 'engine_cover', steel(30, 'Engine access door'), { x: [-1.1, 0.45], z: [2.02, 3.02] });
  p = carve(p, 'hull_deck_1', 'engine_grille', steel(8, 'Radiator grille'), { x: [-1.18, -0.97], z: [-0.85, 0.7] });
  p = carve(p, 'hull_deck_0', 'hatch_driver', steel(12, "Driver's hatch"), { x: [0.38, 0.96], z: [0.92, 1.5] });
  return carve(p, 'hull_deck_2', 'hatch_cargo', steel(12, 'Cargo hatch'), { x: [-0.58, 0.68], z: [-2.62, -1.88] });
})();
type Plan = readonly (readonly [x: number, z: number])[];
export const LOW: Plan = [[0.3, 1], [0.74, 0.95], [0.84, 0.3], [0.84, -0.5], [0.8, -0.88], [0.45, -1.31], [-0.1, -1.41], [-0.68, -1.27], [-1, -0.84], [-0.98, -0.1], [-0.92, 0.5], [-0.82, 0.95], [-0.3, 1]];
export const RIDGE: Plan = [[0.3, 1.05], [0.84, 1], [0.94, 0.35], [0.92, -0.5], [0.82, -0.9], [0.46, -1.33], [-0.1, -1.42], [-0.7, -1.29], [-1.06, -0.86], [-1.12, -0.1], [-1.06, 0.6], [-0.95, 1], [-0.3, 1.05]];
export const ROOF: Plan = [[0.3, 0.76], [0.72, 0.73], [0.82, 0.2], [0.82, -0.5], [0.78, -0.9], [0.45, -1.31], [-0.1, -1.41], [-0.68, -1.27], [-1, -0.86], [-1.02, -0.1], [-0.95, 0.4], [-0.85, 0.73], [-0.3, 0.76]];
export const FLOOR_Y = 0.1, RIDGE_Y = 0.25, ROOF_Y = 0.66;
const WALLS: [mm: number, name: string][] = [[45, 'Left turret cheek'], [40, 'Left turret side'], [40, 'Left turret side'], [28, 'Left turret rear quarter'], [28, 'Turret rear'], [28, 'Turret rear'], [28, 'Turret rear'], [28, 'Right turret rear quarter'], [40, 'Right turret side'], [40, 'Right turret side'], [40, 'Right turret side'], [45, 'Right turret cheek'], [45, 'Turret front']];
const turret = (() => {
  const ring = (y: number, pts: Plan): V3[] => pts.map(([x, z]): V3 => [x, y, z]), rings = [ring(FLOOR_Y, LOW), ring(RIDGE_Y, RIDGE), ring(ROOF_Y, ROOF)], inside: V3 = [-0.1, 0.35, -0.2];
  let p = [
    ...loftPlates('turret', 'turret', rings, (i, level) => { const [mm, name] = WALLS[i]!; return { mm: level || i === 0 || i > 10 ? mm : 25, name }; }, inside),
    plate('turret_roof', 'turret', rings[2]!, steel(16, 'Turret roof'), inside), plate('turret_floor', 'turret', rings[0]!, steel(12, 'Turret underside'), inside),
  ];
  p = punch(p, 'turret_floor', 0, 0, 0.78);
  p = carve(p, 'turret_roof', 'hatch_gunner', steel(12, "Gunner's hatch"), { x: [0.2, 0.74], z: [-0.68, -0.14] });
  return carve(p, 'turret_roof', 'hatch_commander', steel(12, "Commander's hatch"), { x: [-0.66, -0.1], z: [-0.62, -0.06] });
})();
const box: PlateSpec = { mm: 8, mat: 'structural', name: 'TOW launcher', hidden: true };
const guard: PlateSpec = { mm: 10, mat: 'spaced', hidden: true };
export const TOW_BOX: readonly [V3, V3] = [[1.17, 0.385, 0.065], [0.44, 0.55, 1.41]];
export const SIDE_TOP = [1.78, 1.86] as const;
export const NOSE_LEFT: readonly (readonly [z: number, y: number])[] = [[1.78, 1.17], [1.78, 1.58], [2.8, 1.58], [3.1, 1.3], [3.1, 1.17]];
export const NOSE_RIGHT: readonly (readonly [z: number, y: number])[] = [[2.13, 1.17], [2.13, 1.74], [2.24, 1.74], [3.1, 1.3], [3.1, 1.17]];

const NATO = 0xff5a36;
const m919: ShellDef = {
  id: 'm919', name: 'M919 APFSDS', type: 'APFSDS', caliberMm: 25, massKg: 0.13, velocity: 1385, drag: 0.00012,
  pen: [[10, 100], [500, 93], [1000, 86], [2000, 73], [3000, 60]], tntKg: 0, ricochet: [76, 80, 85], tracer: true, tracerColor: NATO,
};
const m792: ShellDef = {
  id: 'm792', name: 'M792 HEI', type: 'HE', caliberMm: 25, massKg: 0.185, velocity: 1100, drag: 0.00046,
  pen: [[0, 4]], tntKg: 0.045, ricochet: [74, 79, 84], tracer: true, tracerColor: NATO,
};

export const m2a3: GroundDef = {
  kind: 'ground', id: 'm2a3', era: 'modern', name: 'M2A3 Bradley', short: 'Bradley', nation: 'USA', cls: 'ifv', cost: 140,
  blurb: 'Infantry carrier with a very accurate 25 mm cannon, two TOW missiles ready to fire and five more inside.',
  tips: [
    'Stand still to launch a TOW and hold your aim on the target until it hits.',
    'Two missiles are ready. After them the crew needs a long time to load the next pair, so pull back first.',
    'Your front stops most 30 mm fire from a distance. Your sides and any tank gun are another matter.',
  ],
  dims: [3.28, 2.98, 6.55], paint: { base: 0x5d6247, camo: [0x2b2c28, 0x5e4a35], roughness: 0.8, metal: 0.07 },
  crew: [
    crew('driver', 'Driver', 'hull', [0.63, 1.28, 1.16], [0.5, 1.05, 0.72]),
    crew('gunner', 'Gunner', 'turret', [0.4, -0.2, -0.16], [0.46, 1.2, 0.55]),
    crew('commander', 'Commander', 'turret', [-0.36, -0.18, -0.2], [0.46, 1.2, 0.55]),
  ],
  modules: [
    mod('engine', 'engine', 'V8 turbo diesel', 'hull', [-0.3, 1.16, 1.32], [1.14, 0.95, 1.1], 90),
    mod('trans', 'transmission', 'Transmission', 'hull', [0, 0.84, 2.42], [1.55, 0.6, 0.5], 70),
    mod('fuel_main', 'fuel', 'Floor fuel cell', 'hull', [-0.05, 0.6, -0.6], [1.4, 0.26, 1.1], 50),
    mod('fuel_side', 'fuel', 'Left fuel cell', 'hull', [1.24, 1.5, -0.35], [0.36, 0.6, 1.1], 40),
    mod('ammo_ready', 'ammo', '25 mm ready boxes', 'turret', [0, -0.52, 0.44], [0.8, 0.36, 0.32], 40, { rounds: 300, order: 1 }),
    mod('ammo_hull', 'ammo', '25 mm stowage', 'hull', [-0.35, 0.68, -1.95], [1.0, 0.36, 0.8], 40, { rounds: 600, order: 0 }),
    mod('breech', 'breech', '25 mm receiver', 'gun', [0, 0, -0.34], [0.24, 0.28, 0.85], 45),
    mod('barrel', 'barrel', 'M242 barrel', 'gun', [0, 0, 1.2], [0.11, 0.11, 1.4], 40, { shape: 'cylZ' }),
    mod('launcher_up', 'launcher', 'Upper TOW tube', 'turret', [1.13, 0.52, 0.03], [0.22, 0.22, 1.26], 25, { shape: 'cylZ' }),
    mod('launcher_low', 'launcher', 'Lower TOW tube', 'turret', [1.13, 0.25, 0.03], [0.22, 0.22, 1.26], 25, { shape: 'cylZ' }),
    mod('traverse', 'traverse', 'Turret drive', 'turret', [0.6, 0.35, 0.4], [0.2, 0.2, 0.24], 35),
    mod('elevation', 'elevation', 'Elevation drive', 'turret', [0.33, 0.28, 0.58], [0.16, 0.2, 0.24], 35),
    mod('optics', 'optics', "Gunner's sight", 'turret', [0.525, 0.82, 0.14], [0.42, 0.3, 0.42], 25),
    mod('optics_cmd', 'optics', 'Independent thermal viewer', 'turret', [-1.05, 0.92, -0.75], [0.44, 0.68, 0.44], 25, { shape: 'cylY' }),
    mod('radio', 'radio', 'Radio set', 'turret', [-0.76, 0.4, -0.3], [0.2, 0.28, 0.4], 25),
    ...tracks(2.4, 0.533, 1.0, 5.9, 0.12),
  ],
  plates: [
    ...hull, ...turret,
    ...turretRing(0.78, 0, 0.1, 25),
    ...solid('mantlet', 'gun', [0, 0, 0.1], [
      { id: 'front', at: [[0, -0.22, 0.42], [1, -0.22, 0.42], [0, 0.22, 0.26]], mm: 40, mat: 'cast', name: 'Gun shield' },
      { id: 'side', sym: true, at: at(0, 0.4), mm: 25, mat: 'cast', name: 'Left gun shield side' },
      { id: 'top', at: at(1, 0.22), mm: 16, mat: 'cast', name: 'Gun shield top' },
      { id: 'under', at: at(1, -0.22), mm: 16, mat: 'cast', name: 'Gun shield underside' },
      { id: 'back', at: at(2, 0.02), mm: 10, mat: 'cast', name: 'Gun rotor' },
    ]),
    ...boxPlates('tow', 'turret', TOW_BOX[0], TOW_BOX[1], [box, box, box, box, box, box]),
    plate('nose_guard_l', 'hull', NOSE_LEFT.map(([z, y]): V3 => [1.57, y, z]), { ...guard, name: 'Left nose side armour' }, [0, 1.2, 2]),
    plate('nose_guard_r', 'hull', NOSE_RIGHT.map(([z, y]): V3 => [-1.57, y, z]), { ...guard, name: 'Right nose side armour' }, [0, 1.2, 2]),
    ...sidePanel('skirt', 1.6, [[3.08, 1.14], [2.6, 0.65], [-2.78, 0.65], [-2.82, 1.14]], { mm: 10, name: 'Left laminate skirt' }),
  ],
  weapons: [
    { id: 'main', name: '25 mm M242', kind: 'autocannon', mount: 'gun', muzzles: [[0, 0, 1.9]], ammo: [{ shell: m919, count: 360 }, { shell: m792, count: 540 }], reloadS: 6, rpm: 200, magazine: 150, dispersionMrad: 0.5 },
    { id: 'atgm', name: 'TOW launcher', kind: 'atgm', mount: 'gun', muzzles: [[1.13, 0.19, 0], [1.13, -0.08, 0]], ammo: [{ shell: SHELLS.tow2a, count: 7 }], reloadS: 35, rpm: 8, magazine: 2, dispersionMrad: 0.4, maxFireKmh: 5 },
    coax('7.62 mm M240C', [-0.34, 0.1, 0.74], 2200),
  ],
  massT: 30.4, powerHp: 600, topKmh: 61, reverseKmh: 18, hullTraverseDegS: 44, neutralSteer: true,
  running: { gauge: 2.4, contactLength: 3.9, trackWidth: 0.533, wheelRadius: 0.305, wheelCount: 6, clearance: 0.42 },
  turret: { pivot: RING, traverseDegS: 60 },
  gun: { pivot: [0, 0.33, 0.72], elevMin: -9, elevMax: 57, elevDegS: 60, barrelLength: 1.9, barrelRadius: 0.03, stabilizer: 'full' },
  optics: { zooms: [4, 12], lrf: true, thermal: 2, commander: true }, smokeSalvos: 2, fpe: 2,
};
