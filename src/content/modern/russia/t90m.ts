import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import type { ArmorPlate } from '../../../core/types/armour.ts';
import { boxPlates, plate, type PlateSpec } from '../../blueprint.ts';
import { at, bothSides, carve, crew, mod, punch, sidePanel, solid, tracks, turretRing } from '../build.ts';
import { coax, roofMg, rusTracer, SHELLS } from '../rounds.ts';
import { glacis72, hull72, wedges, type Edge } from './t72.ts';

const steel = (mm: number, name?: string): PlateSpec => ({ mm, name });
const turret = (() => {
  let p = solid('turret', 'turret', [0, 0.4, 0], [
    { id: 'front', at: [[0, 0.04, 1.2], [1, 0.04, 1.2], [0, 0.6, 1.08]], mm: 300, mat: 'composite', ke: 0.85, ce: 1.2, name: 'Gun embrasure' },
    { id: 'cheek', sym: true, at: [[0.34, 0.04, 1.2], [1.46, 0.04, 0.16], [0.34, 0.6, 1.08]], mm: 470, mat: 'composite', ke: 0.98, ce: 1.25, name: 'Left turret cheek' },
    { id: 'side', sym: true, at: [[1.46, 0.04, 0.16], [1.3, 0.04, -1.0], [1.4, 0.7, 0.16]], mm: 90, name: 'Left turret side' },
    { id: 'quarter', sym: true, at: [[1.3, 0.04, -1.0], [0.86, 0.04, -1.5], [1.26, 0.7, -1.0]], mm: 65, name: 'Left turret rear quarter' },
    { id: 'roof_front', at: [[0, 0.6, 1.08], [1, 0.6, 1.08], [0, 0.83, 0.12]], mm: 55, name: 'Turret roof, front slope' },
    { id: 'roof', at: [[0, 0.83, 0.12], [1, 0.83, 0.12], [0, 0.8, -1.5]], mm: 40, name: 'Turret roof' },
    { id: 'rear', at: at(2, -1.5), mm: 60, name: 'Turret rear' },
    { id: 'floor', at: at(1, 0.04), mm: 20, name: 'Turret underside' },
  ]);
  p = punch(p, 'turret_floor', 0, 0, 1.05);
  p = carve(p, 'turret_roof', 'hatch_commander', steel(25, "Commander's hatch"), { x: [-0.95, -0.35], z: [-1.02, -0.44] });
  return carve(p, 'turret_roof', 'hatch_gunner', steel(25, "Gunner's hatch"), { x: [0.3, 0.86], z: [-1.2, -0.66] });
})();
export const BRIM: Edge = [[0.45, 0.47, 1.5], [1.83, 0.47, 0.3]], FOLD: Edge = [[0.5, 0.72, 0.82], [1.62, 0.72, -0.15]], CREST: Edge = [[0.5, 0.86, 0.22], [1.24, 0.86, -0.44]], FOOT: Edge = [[0.45, 0.06, 1.18], [1.42, 0.06, 0.02]];
export const LIP: Edge = [BRIM[1], [1.72, 0.49, -2.35]], WALL: Edge = [FOLD[1], [1.503, 0.77, -2.35]], SIDES = 3;
const spec: PlateSpec = { mm: 24, mat: 'era', ke: 4.2, ce: 16 }, inside: V3 = [0.6, 0.35, 0.3];
const mix = ([a, b]: Edge, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const eraTurret = [
  ...wedges(BRIM, FOLD, FOOT, 4, spec, inside),
  ...[0, 1].flatMap((i) => bothSides(`era_top_${i}`, 'turret', [mix(FOLD, i / 2), mix(FOLD, (i + 1) / 2), mix(CREST, (i + 1) / 2), mix(CREST, i / 2)], { ...spec, ke: 2, ce: 12, hidden: true, name: 'Left roof reactive armour' }, [0, 0, 0])),
  ...Array.from({ length: SIDES }, (_, i) => bothSides(`era_side_${i}`, 'turret', [mix(LIP, i / SIDES), mix(LIP, (i + 1) / SIDES), mix(WALL, (i + 1) / SIDES), mix(WALL, i / SIDES)], { ...spec, ke: 2, ce: 12, hidden: true, name: 'Left side reactive armour' }, [0, 0.4, 0])).flat(),
  ...bothSides('era_in', 'turret', [BRIM[0], FOLD[0], FOOT[0]], { mm: 8, mat: 'spaced', name: 'Left module end plate' }, inside),
  ...bothSides('under', 'turret', [LIP[0], LIP[1], [1.343, 0.1, -2.35], FOOT[1]], { mm: 8, mat: 'spaced', hidden: true, name: 'Left turret apron' }, [0, 0.7, -1]),
];
const shield = solid('mantlet', 'gun', [0, 0, 0.5], [
  { id: 'front', at: [[0, -0.24, 0.8], [1, -0.24, 0.8], [0, 0.26, 0.78]], mm: 180, mat: 'cast', name: 'Gun shield' },
  { id: 'side', sym: true, at: at(0, 0.4), mm: 90, mat: 'cast', name: 'Left gun shield side' },
  { id: 'top', at: [[0, 0.26, 0.78], [1, 0.26, 0.78], [0, 0.44, 0.1]], mm: 45, mat: 'cast', name: 'Gun shield top' },
  { id: 'under', at: at(1, -0.24), mm: 45, mat: 'cast', name: 'Gun shield underside' },
  { id: 'back', at: at(2, 0.35), mm: 30, mat: 'cast', name: 'Gun rotor' },
]);
const steelSide = { mm: 6, name: 'Left skirt' }, slat = { mm: 5, ke: 0.3, ce: 40, name: 'Left slat screen' };
export const SKIRT = { z: 2.66, step: 0.68, n: 5, x: 1.78 };
const screens = [
  ...sidePanel('skirt_front', SKIRT.x, [[3.22, 1.02], [3.2, 0.66], [2.66, 0.5], [2.66, 1.32]], steelSide),
  ...sidePanel('skirt', SKIRT.x, [[-0.74, 1.44], [-0.74, 0.69], [-1.38, 0.69], [-1.38, 1.44]], steelSide),
  ...sidePanel('skirt_rear', SKIRT.x, [[-1.38, 1.44], [-1.38, 0.59], [-3.3, 1.03], [-3.3, 1.44]], steelSide),
  ...sidePanel('slat_hull', 1.87, [[-1.38, 1.44], [-1.38, 0.59], [-1.55, 0.59], [-2.46, 0.94], [-2.46, 1.44]], slat),
  ...sidePanel('slat_low', 1.87, [[-2.46, 1.4], [-2.46, 1.0], [-3.45, 1.0], [-3.45, 1.4]], slat),
  sidePanel('apu', SKIRT.x, [[-3.3, 1.47], [-3.3, 1.03], [-4.12, 0.98], [-4.12, 1.47]], { mm: 6, name: 'Auxiliary power unit' })[0]!,
] satisfies ArmorPlate[];
export const CAGE: Edge = [[1.42, 0.5, -2.4], [0.98, 0.5, -3.36]];
const slat2: PlateSpec = { mm: 5, mat: 'spaced', ke: 0.3, ce: 40, hidden: true, name: 'Turret slat screen' };
const cagePlates = [
  ...bothSides('slat_side', 'turret', [CAGE[0], [CAGE[0][0], 0.87, CAGE[0][2]], [CAGE[1][0], 0.87, CAGE[1][2]], CAGE[1]], slat2, [0, 0.6, -2]),
  plate('slat_bustle', 'turret', [CAGE[1], [CAGE[1][0], 0.87, CAGE[1][2]], [-CAGE[1][0], 0.87, CAGE[1][2]], [-CAGE[1][0], CAGE[1][1], CAGE[1][2]]], slat2, [0, 0.6, -2]),
];
const bin = steel(18, 'Bustle box');

export const t90m: GroundDef = {
  kind: 'ground', id: 't90m', era: 'modern', name: 'T-90M', short: 'T-90M', nation: 'Russia', cls: 'mbt', cost: 220,
  blurb: 'Low, light main battle tank with heavy reactive armour and an autoloader. Three crew sit on top of the ammunition.',
  tips: [
    'Reverse is barely walking pace. Decide how you will leave before you peek.',
    'The gun only drops 5 degrees, so pick flat ground instead of ridge tops.',
    'Reactive tiles work once. After a hit, show the other cheek.',
  ],
  dims: [3.78, 2.23, 6.86], paint: { base: 0x47503a, camo: [0x3b4431, 0x515a42], roughness: 0.8, metal: 0.06 },
  crew: [
    crew('driver', 'Driver', 'hull', [0, 0.8, 1.54], [0.55, 0.62, 0.95]),
    crew('gunner', 'Gunner', 'turret', [0.6, -0.12, -0.16], [0.48, 1.0, 0.62]),
    crew('commander', 'Commander', 'turret', [-0.6, -0.05, -0.28], [0.48, 1.12, 0.6]),
  ],
  modules: [
    mod('engine', 'engine', 'V12 diesel', 'hull', [0, 0.9, -1.95], [1.7, 0.72, 1.05], 110),
    mod('trans', 'transmission', 'Transmission', 'hull', [0, 0.82, -2.82], [1.8, 0.5, 0.45], 90),
    mod('radiator', 'radiator', 'Radiator', 'hull', [0, 1.2, -2.75], [1.7, 0.16, 0.7], 45),
    mod('fuel_front', 'fuel', 'Front fuel cell', 'hull', [-0.72, 0.8, 1.62], [0.55, 0.54, 0.9], 55),
    mod('carousel', 'autoloader', 'Autoloader carousel', 'hull', [0, 0.56, 0.18], [1.9, 0.12, 1.9], 70, { shape: 'cylY' }),
    mod('ammo_carousel', 'ammo', 'Carousel ammunition', 'hull', [0, 0.78, 0.18], [1.8, 0.3, 1.8], 45, { rounds: 22, order: 0, shape: 'cylY' }),
    mod('ammo_front', 'ammo', 'Front hull rack', 'hull', [0.72, 0.8, 1.62], [0.55, 0.54, 0.9], 45, { rounds: 8, order: 2 }),
    mod('ammo_bustle', 'ammo', 'Bustle box', 'turret', [0, 0.4, -1.86], [1.42, 0.42, 0.5], 45, { rounds: 10, order: 1, blowout: true }),
    mod('breech', 'breech', '125 mm breech', 'gun', [0, 0, -0.45], [0.42, 0.42, 1.1], 80),
    mod('barrel', 'barrel', '2A46M-5 barrel', 'gun', [0, 0, 3.0], [0.24, 0.24, 4.0], 60, { shape: 'cylZ' }),
    mod('traverse', 'traverse', 'Turret drive', 'turret', [0.9, 0.2, -0.1], [0.24, 0.26, 0.3], 45),
    mod('elevation', 'elevation', 'Elevation drive', 'turret', [0.3, 0.18, 0.62], [0.16, 0.24, 0.3], 45),
    mod('optics', 'optics', "Gunner's multichannel sight", 'turret', [0.9, 1.0, -0.56], [0.34, 0.34, 0.34], 30),
    mod('optics_cmd', 'optics', "Commander's panoramic sight", 'turret', [-0.68, 1.34, -1.8], [0.54, 0.5, 0.54], 30, { shape: 'cylY' }),
    mod('radio', 'radio', 'Radio set', 'turret', [-0.95, 0.36, -0.75], [0.3, 0.35, 0.35], 30),
    ...tracks(2.79, 0.58, 1.05, 6.3),
  ],
  plates: [
    ...hull72, ...turret, ...eraTurret,
    ...glacis72([[[0.31, 0.88], [0.05, 0.56]], [[-0.29, 0.29], [0.05, 0.56]], [[-0.88, -0.31], [0.05, 0.56]], [[0.52, 0.88], [0.58, 0.98]], [[-0.88, -0.52], [0.58, 0.98]]]),
    ...turretRing(1.05, -0.02, 0.04, 70),
    ...boxPlates('bustle', 'turret', [0, 0.45, -2.1], [1.7, 0.62, 1.2], [bin, bin, bin, bin, steel(8, 'Blow-off panel'), steel(12, 'Bustle box')]),
    ...shield, ...screens,
    ...Array.from({ length: SKIRT.n }, (_, i) => { const z = SKIRT.z - i * SKIRT.step, e = z - SKIRT.step; return sidePanel(`era_skirt_${i}`, SKIRT.x, [[z, i ? 1.44 : 1.32], [z, 0.69], [e, 0.69], [e, 1.44]], { mm: 20, mat: 'era', ke: 2.5, ce: 14, name: 'Left skirt reactive armour' }); }).flat(),
    plate('slat_rear', 'hull', [[1.2, 0.61, -3.75], [1.2, 0.98, -3.75], [-1.2, 0.98, -3.75], [-1.2, 0.61, -3.75]], { mm: 5, mat: 'spaced', ke: 0.3, ce: 40, hidden: true, name: 'Rear slat screen' }),
    ...cagePlates,
    ...sidePanel('fender', 1.7, [[2.66, 1.32], [2.66, 1.08], [-3.2, 1.08], [-3.2, 1.42]], { mm: 3, mat: 'structural', name: 'Left fender bins' }),
  ],
  weapons: [
    { id: 'main', name: '125 mm 2A46M-5', kind: 'cannon', mount: 'gun', muzzles: [[0, 0, 5.1]], ammo: [{ shell: SHELLS.bm60, count: 20 }, { shell: SHELLS.bk29, count: 8 }, { shell: SHELLS.of26, count: 12 }], reloadS: 7, dispersionMrad: 0.24 },
    coax('7.62 mm PKTM', [-0.24, 0.02, 0.9], 2000, 750, rusTracer(SHELLS.mg762)),
    roofMg('12.7 mm remote MG', [-0.3, 1.66, -0.63], 300, rusTracer(SHELLS.mg127)),
  ],
  massT: 48, powerHp: 1130, topKmh: 60, reverseKmh: 5, hullTraverseDegS: 32, neutralSteer: false,
  running: { gauge: 2.79, contactLength: 4.28, trackWidth: 0.58, wheelRadius: 0.375, wheelCount: 6, clearance: 0.47 },
  turret: { pivot: [0, 1.34, 0.18], traverseDegS: 30 },
  gun: { pivot: [0, 0.34, 0.72], elevMin: -5, elevMax: 14, elevDegS: 14, barrelLength: 5.1, barrelRadius: 0.08, stabilizer: 'full' },
  optics: { zooms: [4, 12], lrf: true, thermal: 2, commander: true }, smokeSalvos: 2, fpe: 2,
};
