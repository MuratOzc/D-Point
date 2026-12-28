import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate, type PlateSpec } from '../../blueprint.ts';
import { crew, mod, tracks, turretRing } from '../build.ts';
import { coax, roofMg, rusTracer, SHELLS } from '../rounds.ts';
import { castTurret, fan, glacis72, hull72, mantlet72, skirts72, type Box, type CastPlan } from './t72.ts';

const steel = (mm: number): PlateSpec => ({ mm });
export const T72_CAST: CastPlan = {
  brow: [0.36, 1.18], ear: [1.42, 0.14], hip: [1.3, -0.78], tail: [0.8, -1.34], browY: 0.58, roofY: 0.78, tailY: 0.68, ring: 1.05,
  front: { mm: 300, mat: 'composite', ke: 0.85, ce: 1.2 }, cheek: { mm: 455, mat: 'composite', ke: 0.98, ce: 1.25 },
  side: steel(90), quarter: steel(65), rear: steel(60), slope: steel(55), roof: steel(40),
};
const kontakt: PlateSpec = { mm: 24, mat: 'era', ke: 3, ce: 13 }, box: PlateSpec = { mm: 24, mat: 'era', ke: 2, ce: 12, hidden: true }, inside: V3 = [0.4, 0.4, 0.2];
const BOXES: Box[] = [
  { to: [1.77, 0.46, 0.25], ti: [1.6, 0.43, 0.77], po: [1.52, 0.68, 0.28], pi: [1.34, 0.68, 0.48] },
  { to: [1.56, 0.45, 0.88], ti: [1.32, 0.42, 1.2], po: [1.27, 0.68, 0.55], pi: [1.08, 0.68, 0.76] },
  { to: [1.28, 0.44, 1.26], ti: [1.0, 0.42, 1.48], po: [1.02, 0.67, 0.8], pi: [0.8, 0.67, 0.95] },
  { to: [0.96, 0.43, 1.56], ti: [0.71, 0.42, 1.66], po: [0.71, 0.66, 0.84], pi: [0.53, 0.66, 1.02] },
];
export const T72_ROW = { l: [[1.56, -0.66], [1.42, -1.02], [1.24, -1.38], [1.0, -1.7]], r: [[-1.66, -0.24], [-1.56, -0.62], [-1.42, -1.0], [-1.24, -1.36], [-1.0, -1.7]] } as const;
const row = (['l', 'r'] as const).flatMap((s) => T72_ROW[s].slice(1).map(([x, z], i) => {
  const [a, c] = T72_ROW[s][i]!;
  return plate(`era_side_${i}_${s}`, 'turret', [[a, 0.25, c], [a, 0.72, c], [x, 0.72, z], [x, 0.25, z]], { ...box, name: `${s === 'l' ? 'Left' : 'Right'} side reactive armour` }, [0, 0.4, -0.5]);
}));
export const T72_CAGE: V3[] = [[1.12, 0.29, -1.74], [0.74, 0.29, -2.36], [-1.02, 0.29, -2.36], [-1.16, 0.29, -1.74]];
const cage = T72_CAGE.slice(1).map((b, i) => { const a = T72_CAGE[i]!; return plate(`slat_turret_${i}`, 'turret', [a, [a[0], 0.74, a[2]], [b[0], 0.74, b[2]], b], { mm: 5, mat: 'spaced', ke: 0.3, ce: 40, hidden: true, name: 'Turret slat screen' }, [0, 0.5, -1.5]); });

export const t72b3m: GroundDef = {
  kind: 'ground', id: 't72b3m', era: 'modern', name: 'T-72B3M', short: 'T-72B3M', nation: 'Russia', cls: 'mbt', cost: 195,
  blurb: 'Modernised T-72 with a new engine, a thermal sight and the gun of the T-90M. Tough from the front, fragile once something gets inside.',
  tips: [
    'Reverse is walking pace. Fire from a spot you can leave by driving forward.',
    "Gaps between the turret wedges and the driver's notch are the weak spots. Keep moving a little while you reload.",
    'Half of the 45 rounds lie outside the carousel. Take fewer along and a hit is less likely to set them off.',
  ],
  dims: [3.78, 2.23, 6.86], paint: { base: 0x434c39, camo: [0x38422f, 0x4e5740], roughness: 0.8, metal: 0.06 },
  crew: [
    crew('driver', 'Driver', 'hull', [0, 0.8, 1.54], [0.55, 0.62, 0.95]),
    crew('gunner', 'Gunner', 'turret', [0.6, -0.12, 0.02], [0.48, 1.0, 0.62]),
    crew('commander', 'Commander', 'turret', [-0.6, -0.06, -0.12], [0.48, 1.1, 0.6]),
  ],
  modules: [
    mod('engine', 'engine', 'V-92S2F diesel', 'hull', [0, 0.9, -1.95], [1.7, 0.72, 1.05], 110),
    mod('trans', 'transmission', 'Transmission', 'hull', [0, 0.82, -2.82], [1.8, 0.5, 0.45], 90),
    mod('radiator', 'radiator', 'Radiator', 'hull', [0, 1.2, -2.75], [1.7, 0.16, 0.7], 45),
    mod('fuel_front', 'fuel', 'Front fuel cell', 'hull', [-0.72, 0.8, 1.62], [0.55, 0.54, 0.9], 55),
    mod('carousel', 'autoloader', 'Autoloader carousel', 'hull', [0, 0.56, 0.18], [1.9, 0.12, 1.9], 70, { shape: 'cylY' }),
    mod('ammo_carousel', 'ammo', 'Carousel ammunition', 'hull', [0, 0.78, 0.18], [1.8, 0.3, 1.8], 45, { rounds: 22, order: 0, shape: 'cylY' }),
    mod('ammo_front', 'ammo', 'Front hull rack', 'hull', [0.72, 0.8, 1.62], [0.55, 0.54, 0.9], 45, { rounds: 12, order: 1 }),
    mod('ammo_rear', 'ammo', 'Rear hull rack', 'hull', [0, 0.88, -0.98], [1.7, 0.6, 0.24], 45, { rounds: 11, order: 2 }),
    mod('breech', 'breech', '125 mm breech', 'gun', [0, 0, -0.45], [0.42, 0.42, 1.1], 80),
    mod('barrel', 'barrel', '2A46M-5 barrel', 'gun', [0, 0, 3.0], [0.24, 0.24, 4.0], 60, { shape: 'cylZ' }),
    mod('traverse', 'traverse', 'Turret drive', 'turret', [0.9, 0.2, -0.1], [0.24, 0.26, 0.3], 45),
    mod('elevation', 'elevation', 'Elevation drive', 'turret', [0.3, 0.18, 0.62], [0.16, 0.24, 0.3], 45),
    mod('optics', 'optics', "Gunner's Sosna-U sight", 'turret', [0.82, 0.9, -0.5], [0.34, 0.3, 0.4], 30),
    mod('optics_cmd', 'optics', "Commander's sight", 'turret', [-0.6, 0.94, -0.36], [0.24, 0.2, 0.2], 30),
    mod('radio', 'radio', 'Radio set', 'turret', [-0.92, 0.34, -0.7], [0.28, 0.32, 0.32], 30),
    ...tracks(2.79, 0.58, 1.05, 6.3),
  ],
  plates: [
    ...hull72, ...castTurret(T72_CAST), ...fan(BOXES.slice(0, 3), 0.27, kontakt, 1, inside), ...fan(BOXES, 0.27, kontakt, -1, inside), ...row, ...cage,
    ...glacis72([[[0.31, 0.98], [0.05, 0.55]], [[-0.29, 0.29], [0.05, 0.55]], [[-0.98, -0.31], [0.05, 0.55]], [[0.01, 0.92], [0.58, 0.96]], [[-0.92, -0.01], [0.58, 0.96]]], 0.06),
    ...mantlet72, ...turretRing(1.05, -0.02, 0.04, 70), ...skirts72,
    plate('slat_rear', 'hull', [[1.37, 0.69, -3.9], [1.37, 1.42, -3.9], [-1.37, 1.42, -3.9], [-1.37, 0.69, -3.9]], { mm: 5, mat: 'spaced', ke: 0.3, ce: 40, hidden: true, name: 'Rear slat screen' }),
  ],
  weapons: [
    { id: 'main', name: '125 mm 2A46M-5', kind: 'cannon', mount: 'gun', muzzles: [[0, 0, 5.1]], ammo: [{ shell: SHELLS.bm60, count: 22 }, { shell: SHELLS.bk29, count: 9 }, { shell: SHELLS.of26, count: 14 }], reloadS: 7, dispersionMrad: 0.24 },
    coax('7.62 mm PKTM', [-0.24, 0.02, 0.9], 2000, 750, rusTracer(SHELLS.mg762)),
    roofMg('12.7 mm NSVT', [-0.62, 1.2, 0.35], 300, rusTracer(SHELLS.mg127)),
  ],
  massT: 46.5, powerHp: 1130, topKmh: 60, reverseKmh: 4, hullTraverseDegS: 32, neutralSteer: false,
  running: { gauge: 2.79, contactLength: 4.28, trackWidth: 0.58, wheelRadius: 0.375, wheelCount: 6, clearance: 0.47 },
  turret: { pivot: [0, 1.34, 0.18], traverseDegS: 24 },
  gun: { pivot: [0, 0.34, 0.72], elevMin: -5, elevMax: 14, elevDegS: 14, barrelLength: 5.1, barrelRadius: 0.08, stabilizer: 'full' },
  optics: { zooms: [4, 12], lrf: true, thermal: 2, commander: false }, smokeSalvos: 2, fpe: 2,
};
