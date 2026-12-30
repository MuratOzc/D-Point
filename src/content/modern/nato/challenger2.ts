import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { boxPlates, mirror, plate, type PlateSpec } from '../../blueprint.ts';
import { at, bands, bothSides, carve, crew, mod, pair, punch, sidePanel, solid, tracks, turretRing } from '../build.ts';
import { coax, roofMg, SHELLS } from '../rounds.ts';

const steel = (mm: number, name?: string): PlateSpec => ({ mm, name });
const front = (name: string): PlateSpec => ({ mm: 150, mat: 'composite', ke: 0.9, ce: 1.3, name });
const LOW = 1.02, WIDE = 1.7, FLOOR = 1.17, DECK = 1.56, STOPS = [1.2, -1.25];
const NOSE = 3.62, BROW = 3, BREAK = 1.5, TAIL = -4.02, TUCK = -3.86;
const hull = (() => {
  const low: V3 = [0, 0.8, 0], up: V3 = [0, 1.3, 0], flat = (w: number, y: number, z: number): V3[] => [[w, y, z], [-w, y, z]];
  const across = (id: string, w: number, a: [number, number], b: [number, number], spec: PlateSpec, inside: V3) => plate(id, 'hull', [...flat(w, ...a), ...flat(w, ...b).reverse()], spec, inside);
  const flank = (id: string, name: string, zy: [number, number][], x: number, specs: PlateSpec[], inside: V3) => bands(plate(id, 'hull', zy.map(([z, y]): V3 => [x, y, z]), { mm: 1, name }, inside), 2, STOPS, specs).flatMap((p) => [p, mirror(p)]);
  let p = [
    across('hull_ufp', WIDE, [1.21, NOSE], [1.44, BROW], front('Upper front plate'), up),
    across('hull_glacis', WIDE, [1.44, BROW], [DECK, BREAK], front('Glacis'), up),
    across('hull_nose', WIDE, [FLOOR, NOSE], [1.21, NOSE], front('Nose beam'), up),
    across('hull_lfp', LOW, [0.5, 3.2], [FLOOR, NOSE], { mm: 260, mat: 'composite', ke: 0.78, ce: 1.2, name: 'Lower front plate' }, low),
    across('hull_belly', LOW, [0.5, 3.2], [0.5, -3.56], steel(25, 'Belly'), low),
    across('hull_rear', WIDE, [FLOOR, TUCK], [DECK, TAIL], steel(35, 'Rear plate'), up),
    across('hull_rear_low', LOW, [0.5, -3.56], [FLOOR, TUCK], steel(35, 'Lower rear plate'), low),
    ...bands(across('hull_deck', WIDE, [DECK, BREAK], [DECK, TAIL], { mm: 1, name: 'Hull roof' }, up), 2, STOPS, [steel(40), steel(35), steel(20, 'Engine deck')]),
    ...flank('hull_lside_l', 'Left lower side', [[3.2, 0.5], [NOSE, FLOOR], [TUCK, FLOOR], [-3.56, 0.5]], LOW, [steel(60), steel(55), steel(40)], low),
    ...flank('hull_side_l', 'Left hull side', [[NOSE, FLOOR], [NOSE, 1.21], [BROW, 1.44], [BREAK, DECK], [TAIL, DECK], [TUCK, FLOOR]], WIDE, [steel(70, 'Left side, driver'), steel(65, 'Left side, fighting compartment'), steel(40, 'Left side, engine')], up),
    ...bothSides('hull_floor', 'hull', [[LOW, FLOOR, NOSE], [WIDE, FLOOR, NOSE], [WIDE, FLOOR, TUCK], [LOW, FLOOR, TUCK]], steel(20, 'Left sponson floor'), up),
  ];
  p = punch(p, 'hull_deck', 0, 0.3, 1.05);
  return carve(p, 'hull_glacis', 'hatch_driver', { mm: 28, mat: 'rha', name: "Driver's hatch" }, { x: [-0.36, 0.36], z: [2.2, 2.98] });
})();
const turret = (() => {
  let p = solid('turret', 'turret', [0, 0.5, 0], [
    { id: 'front', at: [[0, 0.28, 2.03], [1, 0.28, 2.03], [0, 0.76, 1.42]], mm: 90, name: 'Gun recess' },
    { id: 'cheek', sym: true, at: [[0.451, 0.281, 1.969], [1.437, 0.211, 1.559], [0.418, 0.76, 1.326]], mm: 545, mat: 'composite', ke: 1, ce: 1.75, name: 'Left turret cheek' },
    { id: 'side', sym: true, at: [[1.445, 0.21, 0.9], [1.445, 0.21, -0.8], [1.355, 0.92, -0.8]], mm: 210, mat: 'composite', ke: 1, ce: 1.7, name: 'Left turret side' },
    { id: 'quarter', sym: true, at: [[1.445, 0.21, -0.8], [1.355, 0.92, -0.8], [1.42, 0.21, -2.65]], mm: 70, name: 'Left bustle side' },
    { id: 'roof_front', sym: true, at: [[0.418, 0.76, 1.326], [1.362, 0.767, 0.829], [0.8, 1.05, -0.2]], mm: 45, name: 'Turret roof, front slope' },
    { id: 'roof', at: at(1, 1.05), mm: 35, name: 'Turret roof' },
    { id: 'roof_side', sym: true, at: [[0.8, 1.05, -0.2], [0.8, 1.05, -1], [1.355, 0.92, -0.5]], mm: 35, name: 'Turret roof, left slope' },
    { id: 'roof_rear', at: [[0, 1.05, -1.05], [1, 1.05, -1.05], [0, 0.855, -2.81]], mm: 35, name: 'Bustle roof' },
    { id: 'rear', at: [[0, 0.38, -2.65], [1, 0.38, -2.65], [0, 0.84, -2.81]], mm: 45, name: 'Bustle rear plate' },
    { id: 'floor', at: at(1, 0.21), mm: 18, name: 'Turret underside' },
    { id: 'floor_rear', at: [[0, 0.21, -1.1], [1, 0.21, -1.1], [0, 0.38, -2.65]], mm: 18, name: 'Bustle underside' },
  ]);
  p = punch(p, 'turret_floor', 0, 0, 1.05);
  p = carve(p, 'turret_front', 'gun_port', steel(60, 'Gun port'), { x: [-0.22, 0.22], y: [0.21, 0.8] });
  p = carve(p, 'turret_roof', 'hatch_commander', steel(25, "Commander's hatch"), { x: [-0.8, -0.2], z: [-1.0, -0.4] });
  return carve(p, 'turret_roof', 'hatch_loader', steel(22, "Loader's hatch"), { x: [0.28, 0.8], z: [-0.64, -0.06] });
})();
const togs = steel(18, 'Thermal imager box');

export const SKIRTS: [number, number][][] = [
  [[3.5, 1.3], [3.5, 1.06], [2.73, 0.91], [1.98, 1.0], [1.98, 1.36], [3.0, 1.36]],
  [[1.965, 1.35], [1.965, 1.0], [1.08, 0.9], [0.06, 0.97], [0.06, 1.34]],
  [[0.045, 1.34], [0.045, 0.97], [-0.85, 0.86], [-1.87, 0.935], [-1.87, 1.31]],
  [[-1.885, 1.31], [-1.885, 0.935], [-2.69, 0.81], [-3.62, 1.11], [-3.62, 1.27]],
];

export const challenger2: GroundDef = {
  kind: 'ground', id: 'challenger2', era: 'modern', name: 'Challenger 2', short: 'Chally 2', nation: 'United Kingdom', cls: 'mbt', cost: 275,
  blurb: 'Heavily protected main battle tank with a rifled gun. Slow to move, stubborn to kill, and its HESH stays deadly at any range.',
  tips: [
    'HESH does not care about distance. Use it on light vehicles, side armour and anything behind a wall.',
    'The lower front plate is the soft spot. A small rise in the ground is enough to hide it.',
    'All propellant sits low in the hull, so stay hull-down and the tank is very hard to detonate.',
  ],
  dims: [3.55, 2.55, 8.0], paint: { base: 0x4a5139, camo: [0x25272a, 0x434a35], roughness: 0.8, metal: 0.07 },
  crew: [
    crew('driver', 'Driver', 'hull', [0, 0.88, 2.3], [0.55, 0.6, 1.2]),
    crew('gunner', 'Gunner', 'turret', [-0.54, -0.18, 0.4], [0.5, 1.05, 0.6]),
    crew('commander', 'Commander', 'turret', [-0.6, 0.02, -0.4], [0.5, 1.3, 0.55]),
    crew('loader', 'Loader', 'turret', [0.58, -0.05, -0.1], [0.5, 1.4, 0.55]),
  ],
  modules: [
    mod('engine', 'engine', 'CV12 diesel', 'hull', [0, 0.98, -2.25], [1.5, 0.86, 1.7], 120),
    mod('trans', 'transmission', 'Transmission', 'hull', [0, 0.94, -3.32], [1.7, 0.6, 0.44], 100),
    mod('radiator', 'radiator', 'Radiators', 'hull', [0, 1.4, -3.3], [2.4, 0.16, 0.8], 50),
    ...pair('fuel', 'fuel', 'sponson fuel cell', 'hull', [1.37, 1.36, -2.3], [0.5, 0.3, 2.0], 60),
    mod('charges_l', 'ammo', 'Left charge bins', 'hull', [0.84, 0.76, 0.05], [0.3, 0.44, 1.5], 55, { rounds: 20, order: 1 }),
    mod('charges_r', 'ammo', 'Right charge bins', 'hull', [-0.84, 0.76, 0.05], [0.3, 0.44, 1.5], 55, { rounds: 20, order: 0 }),
    mod('charges_rear', 'ammo', 'Rear charge bin', 'hull', [0, 0.76, -1.08], [1.2, 0.44, 0.3], 55, { rounds: 9, order: 2 }),
    mod('breech', 'breech', '120 mm breech', 'gun', [0, 0.03, -0.38], [0.42, 0.44, 1.1], 80),
    mod('barrel', 'barrel', 'L30A1 barrel', 'gun', [0, 0, 3.72], [0.25, 0.25, 5.0], 60, { shape: 'cylZ' }),
    mod('traverse', 'traverse', 'Turret drive', 'turret', [0.84, 0.42, 0.65], [0.28, 0.28, 0.3], 50),
    mod('elevation', 'elevation', 'Elevation drive', 'turret', [0.33, 0.42, 0.9], [0.18, 0.26, 0.3], 50),
    mod('optics', 'optics', "Gunner's primary sight", 'turret', [-0.6, 1.0, 0.22], [0.4, 0.2, 0.4], 30),
    mod('optics_cmd', 'optics', 'Panoramic sight', 'turret', [-0.76, 1.28, -0.26], [0.3, 0.42, 0.3], 30),
    mod('optics_tis', 'optics', 'Thermal imager', 'gun', [0, 0.45, 0.88], [0.26, 0.2, 0.5], 30),
    mod('radio', 'radio', 'Radio set', 'turret', [0, 0.62, -2.0], [1.4, 0.42, 0.5], 35),
    ...tracks(2.71, 0.65, 1.05, 7.3),
  ],
  plates: [
    ...hull, ...turret,
    ...turretRing(1.05, 0.06, 0.21, 85),
    ...solid('mantlet', 'gun', [0, 0, 0.8], [
      { id: 'front', at: at(2, 1.19), mm: 330, mat: 'composite', ke: 0.95, ce: 1.4, name: 'Gun mantlet' },
      { id: 'side', sym: true, at: at(0, 0.19), mm: 110, mat: 'cast', name: 'Left mantlet side' },
      { id: 'top', at: at(1, 0.31), mm: 45, mat: 'cast', name: 'Mantlet top' },
      { id: 'under', at: at(1, -0.17), mm: 45, mat: 'cast', name: 'Mantlet underside' },
      { id: 'back', at: at(2, 0.35), mm: 30, mat: 'cast', name: 'Gun rotor' },
    ]),
    ...boxPlates('togs', 'gun', [0, 0.45, 0.89], [0.34, 0.28, 0.6], [steel(25, 'Thermal imager door'), togs, togs, togs, togs, togs]),
    ...SKIRTS.flatMap((zy, i) => sidePanel(`skirt_${i}`, 1.78, zy, i < 2 ? { mm: 60, ke: 0.7, ce: 3, name: 'Left armoured skirt' } : { mm: 10, name: 'Left skirt' })),
  ],
  weapons: [
    { id: 'main', name: '120 mm L30A1', kind: 'cannon', mount: 'gun', muzzles: [[0, 0, 6.28]], ammo: [{ shell: SHELLS.l27, count: 27 }, { shell: SHELLS.l31, count: 22 }], reloadS: 5, dispersionMrad: 0.2 },
    coax('7.62 mm chain gun', [0.3, 0.12, 1.0], 4200, 550),
    roofMg('7.62 mm roof MG', [0.72, 1.38, 1.12], 1200, SHELLS.mg762),
  ],
  massT: 64, powerHp: 1200, topKmh: 59, reverseKmh: 35, hullTraverseDegS: 36, neutralSteer: true,
  running: { gauge: 2.71, contactLength: 4.8, trackWidth: 0.65, wheelRadius: 0.4, wheelCount: 6, clearance: 0.5 },
  turret: { pivot: [0, 1.5, 0.3], traverseDegS: 34 },
  gun: { pivot: [0, 0.4, 0.92], elevMin: -10, elevMax: 20, elevDegS: 20, barrelLength: 6.28, barrelRadius: 0.085, stabilizer: 'full' },
  optics: { zooms: [3, 11.5], lrf: true, thermal: 1, commander: true }, smokeSalvos: 2, fpe: 2,
};
