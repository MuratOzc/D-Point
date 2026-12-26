import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate, type PlateSpec } from '../../blueprint.ts';
import { bothSides, carve, crew, hullShell, mod, pair, punch, shift, sidePanel, tracks, turretRing } from '../build.ts';
import { coax, roofMg, rusTracer, SHELLS } from '../rounds.ts';
import { castTurret, mantlet72, skirtPanels, wedges, type CastPlan, type Edge } from './t72.ts';

const steel = (mm: number, name?: string): PlateSpec => ({ mm, name });
const NOSE = { y: 0.9, z: 3.34 }, TOP = { y: 1.36, z: 2.2 };
const hull = (() => {
  let p = hullShell({
    yb: 0.46, ys: NOSE.y, yd: TOP.y, wt: 1.08, ws: 1.09, wd: 1.09,
    belly: [2.72, -3.0], nose: NOSE.z, glacis: TOP.z, rear: [-3.34, -3.36],
    ufp: { mm: 205, mat: 'composite', ke: 0.98, ce: 1.4 }, lfp: steel(85), bellyMm: steel(20), floor: steel(80), rearUp: steel(45), rearLow: steel(40),
    stops: [1.45, -1.15],
    side: [steel(80, 'Left side, driver'), steel(80, 'Left side, fighting compartment'), steel(70, 'Left side, engine')],
    lower: [steel(70), steel(60), steel(50)],
    deck: [steel(40), steel(40), steel(20, 'Engine deck')],
  });
  p = punch(p, 'hull_deck', 0, 0.22, 1.05);
  p = carve(p, 'hull_deck_0', 'hatch_driver', steel(22, "Driver's hatch"), { x: [-0.32, 0.32], z: [1.54, 2.08] });
  return carve(p, 'hull_ufp', 'vision_notch', { mm: 130, mat: 'composite', ke: 0.9, ce: 1.2, name: "Driver's vision notch" }, { x: [-0.28, 0.28], z: [2.2, 2.4] });
})();
const eraGlacis = ([[[0.34, 1.02], [0.03, 0.58]], [[-0.33, 0.33], [0.03, 0.58]], [[-1.02, -0.34], [0.03, 0.58]], [[0.01, 0.62], [0.6, 0.82]], [[-0.62, -0.01], [0.6, 0.82]]] as [[number, number], [number, number]][])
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
const relikt: PlateSpec = { mm: 24, mat: 'era', ke: 4.2, ce: 16 }, box: PlateSpec = { ...relikt, ke: 2, ce: 12, hidden: true, name: 'Left side reactive armour' }, mid: V3 = [0, 0.4, 0];
const tip: Edge = [[0.52, 0.36, 1.6], [1.66, 0.38, 0.44]], top: Edge = [[0.5, 0.6, 1.04], [1.32, 0.68, 0.2]], low: Edge = [[0.5, 0.06, 1.18], [1.42, 0.06, 0.3]];
const eraTurret = [
  ...wedges(tip, top, low, 3, relikt, [0.6, 0.35, 0.3], 0.006),
  ...bothSides('era_box', 'turret', [[1.74, 0.1, 0.3], [1.74, 0.64, 0.3], [1.74, 0.64, -0.26], [1.74, 0.1, -0.26]], box, mid),
  ...bothSides('era_side_a', 'turret', [[1.56, 0.12, -0.32], [1.54, 0.66, -0.32], [1.48, 0.66, -0.82], [1.5, 0.12, -0.82]], box, mid),
  ...bothSides('era_side_b', 'turret', [[1.5, 0.12, -0.82], [1.48, 0.66, -0.82], [1.42, 0.66, -1.32], [1.44, 0.12, -1.32]], box, mid),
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
    crew('driver', 'Driver', 'hull', [0, 0.88, 1.82], [0.55, 0.68, 0.95]),
    crew('gunner', 'Gunner', 'turret', [0.58, -0.12, 0.02], [0.48, 1.0, 0.6]),
    crew('commander', 'Commander', 'turret', [-0.58, -0.08, -0.12], [0.48, 1.08, 0.6]),
  ],
  modules: [
    mod('engine', 'engine', 'GTD-1250 gas turbine', 'hull', [0, 0.92, -1.95], [1.2, 0.7, 1.4], 110),
    ...pair('gearbox', 'transmission', 'gearbox', 'hull', [0.78, 0.84, -2.87], [0.42, 0.42, 0.42], 60),
    mod('radiator', 'radiator', 'Oil coolers', 'hull', [0, 1.22, -2.85], [1.7, 0.16, 0.6], 45),
    mod('fuel_front', 'fuel', 'Front fuel cell', 'hull', [-0.72, 0.86, 1.84], [0.55, 0.62, 0.9], 55),
    mod('carousel', 'autoloader', 'Autoloader carousel', 'hull', [0, 0.55, 0.22], [1.9, 0.12, 1.9], 70, { shape: 'cylY' }),
    mod('ammo_carousel', 'ammo', 'Carousel ammunition', 'hull', [0, 0.82, 0.22], [1.86, 0.4, 1.86], 45, { rounds: 28, order: 0, shape: 'cylY' }),
    mod('ammo_front', 'ammo', 'Front hull rack', 'hull', [0.72, 0.86, 1.84], [0.55, 0.62, 0.9], 45, { rounds: 10, order: 1 }),
    mod('breech', 'breech', '125 mm breech', 'gun', [0, 0, -0.45], [0.42, 0.42, 1.1], 80),
    mod('barrel', 'barrel', '2A46M-4 barrel', 'gun', [0, 0, 3.0], [0.24, 0.24, 4.0], 60, { shape: 'cylZ' }),
    mod('traverse', 'traverse', 'Turret drive', 'turret', [0.88, 0.2, -0.1], [0.22, 0.26, 0.3], 45),
    mod('elevation', 'elevation', 'Elevation drive', 'turret', [0.3, 0.18, 0.6], [0.16, 0.24, 0.3], 45),
    mod('optics', 'optics', "Gunner's Sosna-U sight", 'turret', [0.56, 0.86, 0.42], [0.36, 0.3, 0.4], 30),
    mod('optics_cmd', 'optics', "Commander's sight", 'turret', [-0.58, 0.9, 0.02], [0.24, 0.2, 0.2], 30),
    mod('radio', 'radio', 'Radio set', 'turret', [-0.88, 0.34, -0.62], [0.26, 0.32, 0.32], 30),
    ...tracks(2.79, 0.58, 1.05, 6.4),
  ],
  plates: [
    ...hull, ...castTurret(T80_CAST), ...eraTurret, ...eraGlacis, ...mantlet72,
    ...turretRing(1.05, -0.02, 0.04, 70),
    ...skirtPanels(2.95, 0.77, 5, 1.8, 0.8, 1.38, 1.24, { mm: 20, ke: 2.5, ce: 14 }),
    ...sidePanel('skirt_low', 1.78, [[2.95, 0.79], [2.95, 0.54], [-0.9, 0.54], [-0.9, 0.79]], { mm: 6, name: 'Left lower skirt' }),
    ...sidePanel('skirt', 1.76, [[-0.92, 1.38], [-0.92, 0.62], [-3.0, 0.86], [-3.0, 1.38]], { mm: 6, name: 'Left skirt' }),
    ...sidePanel('slat_hull', 1.88, [[-0.95, 1.4], [-0.95, 0.68], [-3.0, 0.86], [-3.0, 1.4]], { mm: 5, ke: 0.3, ce: 40, name: 'Left slat screen' }),
    plate('slat_rear', 'hull', [[1.55, 0.72, -3.84], [1.55, 1.32, -3.84], [-1.55, 1.32, -3.84], [-1.55, 0.72, -3.84]], { mm: 5, mat: 'spaced', ke: 0.3, ce: 40, hidden: true, name: 'Rear slat screen' }),
    ...sidePanel('fender', 1.7, [[2.9, 1.38], [2.9, 1.08], [-3.2, 1.08], [-3.2, 1.38]], { mm: 3, mat: 'structural', name: 'Left fender tanks' }),
  ],
  weapons: [
    { id: 'main', name: '125 mm 2A46M-4', kind: 'cannon', mount: 'gun', muzzles: [[0, 0, 5.1]], ammo: [{ shell: SHELLS.bm60, count: 18 }, { shell: SHELLS.bk29, count: 8 }, { shell: SHELLS.of26, count: 12 }], reloadS: 6.5, dispersionMrad: 0.24 },
    coax('7.62 mm PKT', [-0.24, 0.02, 0.9], 1250, 750, rusTracer(SHELLS.mg762)),
    roofMg('12.7 mm NSVT', [-0.58, 1.18, 0.5], 450, rusTracer(SHELLS.mg127)),
  ],
  massT: 46, powerHp: 1250, topKmh: 70, reverseKmh: 11, hullTraverseDegS: 36, neutralSteer: false,
  running: { gauge: 2.79, contactLength: 4.28, trackWidth: 0.58, wheelRadius: 0.335, wheelCount: 6, clearance: 0.46 },
  turret: { pivot: [0, 1.38, 0.22], traverseDegS: 30 },
  gun: { pivot: [0, 0.33, 0.72], elevMin: -5, elevMax: 14, elevDegS: 14, barrelLength: 5.1, barrelRadius: 0.08, stabilizer: 'full' },
  optics: { zooms: [4, 12], lrf: true, thermal: 2, commander: false }, smokeSalvos: 2, fpe: 2,
};
