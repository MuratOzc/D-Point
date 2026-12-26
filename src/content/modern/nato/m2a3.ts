import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { ShellDef } from '../../../core/types/weapons.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { boxPlates, plate, type PlateSpec } from '../../blueprint.ts';
import { at, bothSides, carve, clip, crew, hullShell, mod, punch, sidePanel, solid, tracks, turretRing } from '../build.ts';
import { coax } from '../rounds.ts';

const steel = (mm: number, name?: string): PlateSpec => ({ mm, name });
const RING: V3 = [-0.27, 1.98, -0.42];
export const SHOULDER = { low: [1.54, 1.78], high: [1.22, 1.98] } as const;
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
  p = carve(p, 'hull_ufp', 'engine_cover', steel(30, 'Engine access door'), { x: [-1.2, 0.1], z: [1.78, 2.78] });
  p = carve(p, 'hull_deck_0', 'engine_grille', steel(8, 'Radiator grille'), { x: [-0.72, 0.24], z: [0.82, 1.5] });
  p = carve(p, 'hull_deck_0', 'hatch_driver', steel(12, "Driver's hatch"), { x: [0.38, 0.96], z: [0.92, 1.5] });
  return carve(p, 'hull_deck_2', 'hatch_cargo', steel(12, 'Cargo hatch'), { x: [-0.58, 0.68], z: [-2.62, -1.88] });
})();
const turret = (() => {
  let p = solid('turret', 'turret', [0, 0.4, 0], [
    { id: 'front', at: [[0, 0.15, 1.06], [1, 0.15, 1.06], [0, 0.66, 0.72]], mm: 45, name: 'Turret front' },
    { id: 'cheek', sym: true, at: [[0.46, 0.15, 1.06], [1.08, 0.15, 0.46], [0.46, 0.66, 0.72]], mm: 45, name: 'Left turret cheek' },
    { id: 'side', sym: true, at: [[1.1, 0.27, 0.4], [1.1, 0.27, -0.55], [0.97, 0.66, 0.4]], mm: 40, name: 'Left turret side' },
    { id: 'quarter', sym: true, at: [[1.1, 0.27, -0.55], [0.62, 0.27, -1.04], [0.97, 0.66, -0.5]], mm: 25, name: 'Left turret rear quarter' },
    { id: 'rear', at: [[0, 0.27, -1.04], [1, 0.27, -1.04], [0, 0.66, -0.92]], mm: 25, name: 'Turret rear' },
    { id: 'chin', sym: true, at: [[0.91, 0.1, 0], [0.91, 0.1, 1], [1.1, 0.27, 0]], mm: 25, name: 'Left turret side, lower edge' },
    { id: 'roof', at: at(1, 0.68), mm: 16, name: 'Turret roof' },
    { id: 'floor', at: at(1, 0.1), mm: 12, name: 'Turret underside' },
  ]);
  p = punch(p, 'turret_floor', 0, 0, 0.78);
  p = carve(p, 'turret_roof', 'hatch_gunner', steel(12, "Gunner's hatch"), { x: [0.2, 0.74], z: [-0.62, -0.08] });
  return carve(p, 'turret_roof', 'hatch_commander', steel(12, "Commander's hatch"), { x: [-0.62, -0.06], z: [-0.62, -0.06] });
})();
const box: PlateSpec = { mm: 8, mat: 'structural', name: 'TOW launcher', hidden: true };
const shield: PlateSpec = { mm: 8, mat: 'spaced', name: 'Bustle stowage shield', hidden: true };
export const TOW_BOX: readonly [V3, V3] = [[1.31, 0.42, 0], [0.4, 0.53, 1.3]];
export const SHIELD: readonly (readonly [x: number, z: number])[] = [[1.08, -0.62], [0.98, -0.96], [0.66, -1.26], [0.22, -1.4]];
const SHIELD_Y = [0.14, 0.66] as const;

const NATO = 0xff5a36;
const m919: ShellDef = {
  id: 'm919', name: 'M919 APFSDS', type: 'APFSDS', caliberMm: 25, massKg: 0.13, velocity: 1385, drag: 0.00012,
  pen: [[10, 100], [500, 93], [1000, 86], [2000, 73], [3000, 60]], tntKg: 0, ricochet: [76, 80, 85], tracer: true, tracerColor: NATO,
};
const m792: ShellDef = {
  id: 'm792', name: 'M792 HEI', type: 'HE', caliberMm: 25, massKg: 0.185, velocity: 1100, drag: 0.00046,
  pen: [[0, 4]], tntKg: 0.045, ricochet: [74, 79, 84], tracer: true, tracerColor: NATO,
};
const tow2a: ShellDef = {
  id: 'bgm71e', name: 'TOW 2A Tandem HEAT', type: 'ATGM', caliberMm: 152, massKg: 22.6, velocity: 67, drag: 0.00006,
  pen: [[0, 900]], tntKg: 4.2, tandem: true, ricochet: [80, 85, 89], tracer: true, tracerColor: 0xffd9a0,
  motor: { accel: 130, burnS: 18, topSpeed: 278 },
  guidance: { kind: 'laser', turnDegS: 18, maxG: 11, rangeM: 3750, lifeS: 18 },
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
    mod('barrel', 'barrel', 'M242 barrel', 'gun', [0, 0, 1.36], [0.11, 0.11, 1.9], 40, { shape: 'cylZ' }),
    mod('launcher_up', 'launcher', 'Upper TOW tube', 'turret', [1.31, 0.56, 0], [0.22, 0.22, 1.26], 25, { shape: 'cylZ' }),
    mod('launcher_low', 'launcher', 'Lower TOW tube', 'turret', [1.31, 0.28, 0], [0.22, 0.22, 1.26], 25, { shape: 'cylZ' }),
    mod('traverse', 'traverse', 'Turret drive', 'turret', [0.6, 0.3, 0.44], [0.2, 0.2, 0.24], 35),
    mod('elevation', 'elevation', 'Elevation drive', 'turret', [0.33, 0.28, 0.58], [0.16, 0.2, 0.24], 35),
    mod('optics', 'optics', "Gunner's sight", 'turret', [0.55, 0.85, 0.2], [0.5, 0.3, 0.42], 25),
    mod('optics_cmd', 'optics', 'Independent thermal viewer', 'turret', [-0.64, 0.98, -0.6], [0.3, 0.56, 0.3], 25, { shape: 'cylY' }),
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
    ...[1, -1].flatMap((s) => SHIELD.slice(1).map(([x, z], i) => {
      const [u, w] = SHIELD[i]!, [lo, hi] = SHIELD_Y;
      return plate(`shield_${i}_${s > 0 ? 'l' : 'r'}`, 'turret', [[u * s, lo, w], [x * s, lo, z], [x * s, hi, z], [u * s, hi, w]], shield, [0, 0.4, 0]);
    })),
    plate('shield_rear', 'turret', [[0.22, SHIELD_Y[0], -1.4], [-0.22, SHIELD_Y[0], -1.4], [-0.22, SHIELD_Y[1], -1.4], [0.22, SHIELD_Y[1], -1.4]], shield, [0, 0.4, 0]),
    ...sidePanel('skirt', 1.6, [[3.08, 1.14], [2.6, 0.69], [-2.68, 0.69], [-2.8, 1.14]], { mm: 10, name: 'Left laminate skirt' }),
  ],
  weapons: [
    { id: 'main', name: '25 mm M242', kind: 'autocannon', mount: 'gun', muzzles: [[0, 0, 2.36]], ammo: [{ shell: m919, count: 360 }, { shell: m792, count: 540 }], reloadS: 6, rpm: 200, magazine: 150, dispersionMrad: 0.5 },
    { id: 'atgm', name: 'TOW launcher', kind: 'atgm', mount: 'gun', muzzles: [[1.31, 0.16, 0], [1.31, -0.12, 0]], ammo: [{ shell: tow2a, count: 7 }], reloadS: 35, rpm: 8, magazine: 2, dispersionMrad: 0.4, maxFireKmh: 5 },
    coax('7.62 mm M240C', [-0.32, 0.02, 0.62], 2200),
  ],
  massT: 30.4, powerHp: 600, topKmh: 61, reverseKmh: 18, hullTraverseDegS: 44, neutralSteer: true,
  running: { gauge: 2.4, contactLength: 3.9, trackWidth: 0.533, wheelRadius: 0.305, wheelCount: 6, clearance: 0.42 },
  turret: { pivot: RING, traverseDegS: 60 },
  gun: { pivot: [0, 0.4, 0.72], elevMin: -9, elevMax: 57, elevDegS: 60, barrelLength: 2.36, barrelRadius: 0.03, stabilizer: 'full' },
  optics: { zooms: [4, 12], lrf: true, thermal: 2, commander: true }, smokeSalvos: 2, fpe: 2,
};
