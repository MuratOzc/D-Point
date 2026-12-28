import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate, type PlateSpec } from '../../blueprint.ts';
import { bothSides, carve, crew, hullShell, mod, pair, punch, shift, sidePanel, tracks, turretRing } from '../build.ts';
import { coax, roofMg, rusTracer, SHELLS } from '../rounds.ts';
import { castTurret, mantlet72, skirtRow, wedges, type CastPlan, type Edge } from './t72.ts';

const steel = (mm: number, name?: string): PlateSpec => ({ mm, name });
const NOSE = { y: 0.88, z: 3.2 }, TOP = { y: 1.36, z: 2.06 };
const hull = (() => {
  let p = hullShell({
    yb: 0.46, ys: NOSE.y, yd: TOP.y, wt: 1.08, ws: 1.09, wd: 1.09,
    belly: [2.62, -3.0], nose: NOSE.z, glacis: TOP.z, rear: [-3.34, -3.36],
    ufp: { mm: 205, mat: 'composite', ke: 0.98, ce: 1.4 }, lfp: steel(85), bellyMm: steel(20), floor: steel(80), rearUp: steel(45), rearLow: steel(40),
    stops: [1.45, -1.15],
    side: [steel(80, 'Left side, driver'), steel(80, 'Left side, fighting compartment'), steel(70, 'Left side, engine')],
    lower: [steel(70), steel(60), steel(50)],
    deck: [steel(40), steel(40), steel(20, 'Engine deck')],
  });
  p = punch(p, 'hull_deck', 0, 0.22, 1.05);
  p = carve(p, 'hull_deck_0', 'hatch_driver', steel(22, "Driver's hatch"), { x: [-0.32, 0.32], z: [1.46, 1.98] });
  return carve(p, 'hull_ufp', 'vision_notch', { mm: 130, mat: 'composite', ke: 0.9, ce: 1.2, name: "Driver's vision notch" }, { x: [-0.28, 0.28], z: [2.07, 2.28] });
})();
const eraGlacis = ([[[0.302, 0.9], [0.04, 0.58]], [[-0.298, 0.298], [0.04, 0.58]], [[-0.9, -0.302], [0.04, 0.58]], [[0.58, 0.95], [0.6, 0.98]], [[-0.95, -0.58], [0.6, 0.98]]] as [[number, number], [number, number]][])
  .map(([x, t], i): ArmorPlate => {
    const p = (px: number, k: number): V3 => [px, NOSE.y + (TOP.y - NOSE.y) * k, NOSE.z + (TOP.z - NOSE.z) * k];
    const flat = plate(`era_glacis_${i}`, 'hull', [p(x[1], t[0]), p(x[1], t[1]), p(x[0], t[1]), p(x[0], t[0])], { mm: 20, mat: 'era', ke: 3, ce: 11, hidden: true, name: 'Glacis reactive armour' }, [0, 0.6, 1.5]);
    return { ...flat, verts: shift(flat.verts, 0.08) };
  });
export const T80_CAST: CastPlan = {
  brow: [0.36, 1.14], ear: [1.34, 0.22], hip: [1.28, -0.66], tail: [0.82, -1.26], browY: 0.56, roofY: 0.74, tailY: 0.66, ring: 1.05,
  front: { mm: 300, mat: 'composite', ke: 0.85, ce: 1.2 }, cheek: { mm: 440, mat: 'composite', ke: 0.98, ce: 1.25 },
  side: steel(100), quarter: steel(65), rear: steel(60), slope: steel(55), roof: steel(40),
};
const relikt: PlateSpec = { mm: 24, mat: 'era', ke: 4.2, ce: 16 }, box: PlateSpec = { ...relikt, ke: 2, ce: 12, hidden: true, name: 'Left side reactive armour' }, mid: V3 = [0, 0.4, -0.3];
export const T80_LIP: Edge = [[0.66, 0.46, 1.42], [1.8, 0.46, 0.27]];
export const T80_ROW: Edge[] = [[[1.75, 0.27, -0.05], [1.53, 0.27, -0.64]], [[1.47, 0.27, -0.71], [1.39, 0.27, -1.0]], [[1.39, 0.27, -1.0], [1.29, 0.27, -1.27]], [[1.29, 0.27, -1.27], [1.16, 0.27, -1.53]], [[1.16, 0.27, -1.53], [0.92, 0.27, -1.73]]];
export const T80_CAGE: V3[] = [[1.06, 0.33, -1.84], [0.58, 0.33, -2.88], [-0.98, 0.33, -2.88], [-1.14, 0.33, -1.84]], T80_SKIRT = [2.58, 1.72, 1.03, 0.36, -0.33, -1.27];
const slat = { mm: 5, ke: 0.3, ce: 40, name: 'Left slat screen' }, net: PlateSpec = { mm: 5, mat: 'spaced', ke: 0.3, ce: 40, hidden: true, name: 'Turret slat screen' };
const eraTurret = [
  ...wedges(T80_LIP, [[0.55, 0.67, 0.95], [1.5, 0.68, 0]], [[0.58, 0.14, 1.05], [1.36, 0.15, 0.12]], 4, relikt, [0.6, 0.35, 0.3]),
  ...T80_ROW.flatMap(([a, b], i) => bothSides(`era_side_${i}`, 'turret', [a, [a[0], 0.74, a[2]], [b[0], 0.74, b[2]], b], box, mid)),
  ...T80_CAGE.slice(1).map((b, i) => { const a = T80_CAGE[i]!; return plate(`slat_turret_${i}`, 'turret', [a, [a[0], 0.83, a[2]], [b[0], 0.83, b[2]], b], net, [0, 0.5, -1.5]); }),
];

export const t80bvm: GroundDef = {
  kind: 'ground', id: 't80bvm', era: 'modern', name: 'T-80BVM', short: 'T-80BVM', nation: 'Russia', cls: 'mbt', cost: 195,
  blurb: 'Gas turbine main battle tank with heavy reactive armour. The fastest of the Russian tanks, with 28 rounds around the crew.',
  tips: [
    'The turbine gets you to the next cover first. Use the speed to choose the fight, not to charge.',
    'It backs up twice as fast as a T-90M, but still slowly. Stop with cover close behind you.',
    'The carousel sits low in the hull. Hide the hull and only the thick turret front is left to shoot at.',
  ],
  dims: [3.78, 2.2, 7.0], paint: { base: 0x454f3a, camo: [0x3a4431, 0x525b43], roughness: 0.8, metal: 0.06 },
  crew: [
    crew('driver', 'Driver', 'hull', [0, 0.85, 1.7], [0.55, 0.64, 0.95]),
    crew('gunner', 'Gunner', 'turret', [0.58, -0.12, 0.02], [0.48, 1.0, 0.6]),
    crew('commander', 'Commander', 'turret', [-0.58, -0.08, -0.12], [0.48, 1.08, 0.6]),
  ],
  modules: [
    mod('engine', 'engine', 'GTD-1250 gas turbine', 'hull', [0, 0.92, -1.95], [1.2, 0.7, 1.4], 110),
    ...pair('gearbox', 'transmission', 'gearbox', 'hull', [0.78, 0.84, -2.87], [0.42, 0.42, 0.42], 60),
    mod('radiator', 'radiator', 'Oil coolers', 'hull', [0, 1.22, -2.85], [1.7, 0.16, 0.6], 45),
    mod('fuel_front', 'fuel', 'Front fuel cell', 'hull', [-0.72, 0.83, 1.72], [0.55, 0.58, 0.9], 55),
    mod('carousel', 'autoloader', 'Autoloader carousel', 'hull', [0, 0.55, 0.22], [1.9, 0.12, 1.9], 70, { shape: 'cylY' }),
    mod('ammo_carousel', 'ammo', 'Carousel ammunition', 'hull', [0, 0.82, 0.22], [1.86, 0.4, 1.86], 45, { rounds: 28, order: 0, shape: 'cylY' }),
    mod('ammo_front', 'ammo', 'Front hull rack', 'hull', [0.72, 0.83, 1.72], [0.55, 0.58, 0.9], 45, { rounds: 10, order: 1 }),
    mod('breech', 'breech', '125 mm breech', 'gun', [0, 0, -0.45], [0.42, 0.42, 1.1], 80),
    mod('barrel', 'barrel', '2A46M-4 barrel', 'gun', [0, 0, 3.0], [0.24, 0.24, 4.0], 60, { shape: 'cylZ' }),
    mod('traverse', 'traverse', 'Turret drive', 'turret', [0.88, 0.2, -0.1], [0.22, 0.26, 0.3], 45),
    mod('elevation', 'elevation', 'Elevation drive', 'turret', [0.3, 0.18, 0.6], [0.16, 0.24, 0.3], 45),
    mod('optics', 'optics', "Gunner's Sosna-U sight", 'turret', [0.65, 0.88, -0.24], [0.34, 0.3, 0.4], 30),
    mod('optics_cmd', 'optics', "Commander's sight", 'turret', [-0.58, 0.9, -0.2], [0.24, 0.2, 0.2], 30),
    mod('radio', 'radio', 'Radio set', 'turret', [-0.88, 0.34, -0.62], [0.26, 0.32, 0.32], 30),
    ...tracks(2.79, 0.58, 1.05, 6.4),
  ],
  plates: [
    ...hull, ...castTurret(T80_CAST), ...eraTurret, ...eraGlacis, ...mantlet72,
    ...turretRing(1.05, -0.02, 0.04, 70),
    ...skirtRow(T80_SKIRT, 1.78, 0.72, 1.48, 1.26, { mm: 20, ke: 2.5, ce: 14 }),
    ...sidePanel('skirt_front', 1.78, [[3.08, 1.06], [3.12, 0.62], [2.58, 0.5], [2.58, 1.26]], { mm: 6, name: 'Left skirt' }),
    ...sidePanel('skirt', 1.78, [[-1.27, 1.5], [-1.27, 0.56], [-1.6, 0.56], [-3.24, 1.02], [-3.24, 1.5]], { mm: 6, name: 'Left skirt' }),
    ...sidePanel('slat_hull', 1.87, [[-1.3, 1.5], [-1.3, 0.65], [-1.46, 0.65], [-2.17, 0.93], [-2.17, 1.5]], slat),
    ...sidePanel('slat_low', 1.87, [[-2.17, 1.42], [-2.17, 1.02], [-3.18, 1.07], [-3.18, 1.38]], slat),
    plate('slat_rear', 'hull', [[1.43, 0.8, -3.95], [1.43, 1.5, -3.95], [-1.43, 1.5, -3.95], [-1.43, 0.8, -3.95]], { mm: 5, mat: 'spaced', ke: 0.3, ce: 40, hidden: true, name: 'Rear slat screen' }),
    ...sidePanel('fender', 1.7, [[2.6, 1.36], [2.6, 1.08], [-3.2, 1.08], [-3.2, 1.46]], { mm: 3, mat: 'structural', name: 'Left fender tanks' }),
  ],
  weapons: [
    { id: 'main', name: '125 mm 2A46M-4', kind: 'cannon', mount: 'gun', muzzles: [[0, 0, 5.1]], ammo: [{ shell: SHELLS.bm60, count: 18 }, { shell: SHELLS.bk29, count: 8 }, { shell: SHELLS.of26, count: 12 }], reloadS: 6.5, dispersionMrad: 0.24 },
    coax('7.62 mm PKT', [-0.24, 0.02, 0.9], 1250, 750, rusTracer(SHELLS.mg762)),
    roofMg('12.7 mm NSVT', [-0.58, 1.18, 0.55], 450, rusTracer(SHELLS.mg127)),
  ],
  massT: 46, powerHp: 1250, topKmh: 70, reverseKmh: 11, hullTraverseDegS: 36, neutralSteer: false,
  running: { gauge: 2.79, contactLength: 4.28, trackWidth: 0.58, wheelRadius: 0.335, wheelCount: 6, clearance: 0.46 },
  turret: { pivot: [0, 1.38, 0.22], traverseDegS: 30 },
  gun: { pivot: [0, 0.33, 0.72], elevMin: -5, elevMax: 14, elevDegS: 14, barrelLength: 5.1, barrelRadius: 0.08, stabilizer: 'full' },
  optics: { zooms: [4, 12], lrf: true, thermal: 2, commander: false }, smokeSalvos: 2, fpe: 2,
};
