import type { AirDef } from '../../../core/types/vehicles.ts';
import { boxPlates, plate } from '../../blueprint.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines, type Body } from '../../air/lines.ts';
import { armour, armourGlass, crew, mod, mods, wings } from '../../air/parts.ts';
import { FAB250, KH25ML, OFZ30_2, R60M, S8KO, drop, guns, lr } from '../../air/stores.ts';

export const SU25_LINES: AirLines & { nacelle: Body; belly: Body; tip: Body } = {
  fuselage: body([
    [6.93, -0.13, 0.245, 0.168, 0.15, 2.4, 2.6], [6.55, -0.16, 0.335, 0.363, 0.198, 2.1, 3], [6.03, -0.19, 0.43, 0.568, 0.252, 2.1, 3.6], [5.36, -0.08, 0.47, 0.653, 0.412, 2.3, 4.5], [4.92, 0, 0.49, 0.62, 0.502, 3.2, 5],
    [4.14, 0.13, 0.5, 0.86, 0.64, 4, 6], [3.6, 0.27, 0.5, 1.012, 0.785, 3, 6], [3.18, 0.33, 0.5, 0.952, 0.847, 3, 6], [2.41, 0.4, 0.5, 0.883, 0.918, 3, 6], [1.2, 0.5, 0.46, 0.784, 1.01, 2.8, 6], [-0.6, 0.6, 0.385, 0.685, 1.09, 2.6, 5],
    [-1.5, 0.63, 0.36, 0.655, 1.08, 2.5, 4], [-2.3, 0.66, 0.345, 0.625, 0.92, 2.4, 3.4], [-3.33, 0.7, 0.335, 0.585, 0.666, 2.4, 3], [-4.17, 0.78, 0.3, 0.505, 0.512, 2.4, 2.8], [-5.02, 0.88, 0.275, 0.405, 0.383, 2.5, 2.6], [-5.7, 0.95, 0.255, 0.335, 0.262, 2.6, 2.4],
    [-6.3, 1, 0.24, 0.28, 0.177, 2.6, 2.2], [-6.56, 1.01, 0.225, 0.255, 0.147, 2.4, 2.1], [-6.7, 1.01, 0.18, 0.2, 0.12], [-6.78, 1.01, 0.1, 0.11, 0.07], [-6.8, 1.01, 0.02, 0.02, 0.02],
  ]),
  nacelle: body([
    [2.44, 0.27, 0.335, 0.452, 0.456, 2.5, 2.4, 0.87], [2, 0.25, 0.345, 0.58, 0.634, 2.5, 2.5, 0.865], [1.45, 0.25, 0.35, 0.68, 0.726, 2.5, 2.6, 0.84], [0.5, 0.25, 0.35, 0.72, 0.73, 2.4, 2.7, 0.825], [-0.6, 0.25, 0.335, 0.72, 0.725, 2.3, 2.6, 0.82],
    [-1.3, 0.24, 0.315, 0.7, 0.68, 2.2, 2.4, 0.835], [-2.31, 0.2, 0.29, 0.5, 0.52, 2.1, 2.2, 0.85], [-3.32, 0.173, 0.285, 0.284, 0.284, 2, 2, 0.79],
  ]),
  belly: body([[1.3, 0.2, 0.42, 0.45, 0.62, 4, 6], [0.9, 0.2, 0.7, 0.75, 0.675, 4, 6], [-0.9, 0.2, 0.7, 0.72, 0.67, 4, 6], [-1.9, 0.2, 0.55, 0.55, 0.53, 4, 5], [-2.7, 0.25, 0.4, 0.4, 0.38, 3, 4], [-3.2, 0.3, 0.25, 0.25, 0.24, 3, 3]]),
  tip: body([[-0.13, 0.43, 0.03, 0.02, 0.02], [-0.18, 0.43, 0.11, 0.05, 0.05], [-0.32, 0.435, 0.19, 0.09, 0.09, 2.3], [-0.6, 0.44, 0.235, 0.118, 0.118, 2.6], [-1.6, 0.47, 0.235, 0.118, 0.118, 2.6], [-1.95, 0.5, 0.22, 0.09, 0.1, 2.6], [-2.27, 0.545, 0.2, 0.022, 0.022, 3]], 6.93),
  wing: wing([[0.5, 0.82, 1.42, 3.14, 0.105, 1, 0.012], [1.22, 0.78, 1.18, 2.9, 0.105, 1, 0.012], [3.63, 0.62, 0.32, 2.08, 0.105, 0, 0.012], [3.64, 0.62, 0.41, 2.17, 0.1, 0, 0.012], [6.72, 0.43, -0.76, 1.05, 0.1, -2, 0.01]]),
  tailplane: wing([[0.15, 1.05, -4.16, 1.92, 0.08, 0, 0], [2.1, 1.255, -4.97, 0.84, 0.07, 0, 0], [2.24, 1.27, -5.06, 0.7, 0.065, 0, 0], [2.3, 1.276, -5.2, 0.5, 0.05, 0, 0]]),
  fin: fin([[0, 1.2, -2.94, 2.93, 0.065], [0, 1.52, -3.17, 2.65, 0.065], [0, 3.3, -4.44, 1.11, 0.072], [0, 3.6, -4.65, 0.845, 0.075], [0, 3.69, -4.76, 0.725, 0.07], [0, 3.745, -4.9, 0.575, 0.05]]),
};
const TI = { ke: 0.72, ce: 0.8 };

export const su25: AirDef = {
  kind: 'air', id: 'su25', era: 'modern', cls: 'attacker', name: 'Su-25SM', short: 'Su-25', nation: 'Russia', cost: 600,
  blurb: 'Compact, armoured and happy on rough strips. It hauls laser-guided missiles, rockets and iron bombs in at low level and shrugs off small arms.',
  tips: [
    'S-8 rockets reach out to 2 km. Fire a long ripple across a whole column.',
    'Lase, launch the Kh-25 and keep your nose within reach of the target while it flies.',
    'The twin-barrel cannon empties in five seconds, so count your bursts.',
  ],
  dims: [14.36, 4.8, 15.53], paint: { base: 0x6f7552, camo: [0x4e5a3e, 0x8c7752] },
  crew: [crew('pilot', 'Pilot', [0, 0.4, 3.65], [0.55, 1, 0.75])],
  modules: [
    ...mods('engine', 'engine', 'R-195 engine', [0.83, 0.2, -1.2], [0.56, 0.75, 3], 80),
    mod('breech', 'breech', 'GSh-30-2', [0.27, -0.3, 5.2], [0.26, 0.2, 1.8], 50),
    mod('fuel_fwd', 'fuel', 'Forward tank', [0, 0.35, 1.9], [0.84, 1, 1.5], 60), mod('fuel_aft', 'fuel', 'Aft tank', [0, 0.35, -0.5], [0.7, 0.9, 1.6], 60),
    ...wings([4, 0.6, -0.65], [5.4, 0.28, 2], 240),
    mod('tail', 'tail', 'Tail', [0, 2.2, -5.1], [4.4, 2.6, 2], 200),
    mod('controls', 'controls', 'Control rods', [0, 0.9, -3.2], [0.25, 0.25, 3], 55),
    ...mods('gear', 'gear', 'main gear', [0.85, -0.2, 0.1], [0.4, 0.4, 1], 36),
  ],
  plates: [
    ...bodyShell('fus', SU25_LINES.fuselage, [6.93, 6.03, 4.92, 3.6, 1.2, -1.5, -3.33, -5.7, -6.7], { mm: 2.5, name: 'Fuselage skin' }, 8, { front: { mm: 3, name: 'Laser window' } }),
    ...pair(bodyShell('nac', SU25_LINES.nacelle, [2.44, 1.45, -0.6, -2.31, -3.32], { mm: 3, name: 'Left engine nacelle' }, 8, { front: { mm: 2, name: 'Left intake' }, rear: { mm: 2, name: 'Left nozzle' } })),
    ...pair(wingShell('wing', [SU25_LINES.wing[0], SU25_LINES.wing[1], SU25_LINES.wing[2], SU25_LINES.wing[4]], { mm: 3, name: 'Left wing skin' })),
    ...pair(wingShell('stab', [SU25_LINES.tailplane[0], SU25_LINES.tailplane[2]], { mm: 2, name: 'Left tailplane' })),
    ...wingShell('fin', [SU25_LINES.fin[0], SU25_LINES.fin[4]], { mm: 2, name: 'Fin' }),
    ...boxPlates('tub', 'hull', [0, 0.02, 3.75], [0.84, 0.9, 1.9], [
      armour('Titanium cockpit, front', 24, TI), armour('Titanium cockpit, rear', 20, TI), armour('Titanium cockpit, left', 17, TI), armour('Titanium cockpit, right', 17, TI), null, armour('Titanium cockpit, floor', 17, TI),
    ]),
    plate('headrest', 'hull', [[0.26, 0.5, 2.98], [-0.26, 0.5, 2.98], [-0.22, 1.2, 2.92], [0.22, 1.2, 2.92]], armour('Headrest armour', 15), [0, 0.4, 3.7]),
    plate('windscreen', 'hull', [[0.22, 0.6, 5.28], [-0.22, 0.6, 5.28], [-0.14, 1.17, 4.4], [0.14, 1.17, 4.4]], armourGlass('Armoured windscreen', 57), [0, 0.4, 3.6]),
  ],
  weapons: [
    guns('gsh302', '30 mm GSh-30-2', 'autocannon', [[0.325, -0.36, 6.12], [0.225, -0.385, 6.12]], OFZ30_2, 250, 3000, 2.2),
    drop('kh25', 'Kh-25ML missiles', 'atgm', lr([2.75, 0, 1.3]), KH25ML, 2, { reloadS: 2.5 }),
    drop('s8', 'S-8KO rockets', 'rockets', lr([3.52, -0.12, 1.5]), S8KO, 40, { reloadS: 0.45, salvo: 4, salvos: [2, 4, 10, 40], salvoGapS: 0.05, mrad: 7 }),
    drop('fab250', 'FAB-250 bombs', 'bombs', lr([1.99, 0.03, 0.3]), FAB250, 2, { reloadS: 0.5, salvos: [1, 2], mrad: 7 }),
    drop('r60m', 'R-60M missiles', 'aam', lr([5.03, -0.02, 0.4]), R60M, 2, { reloadS: 1.5 }),
  ],
  massKg: 14600, wingArea: 33.7, wingSpan: 14.36,
  aero: { clAlpha: 4.5, clMax: 1.55, cd0: 0.031, k: 0.066, machCrit: 0.78 },
  thrust: { dry: 88300, wet: 88300, prop: false }, rates: { rollDegS: 100, pitchDegS: 32, yawDegS: 10 },
  gLimit: [-3, 6.5], vne: 271, stallMs: 67, cornerMs: 171, engines: [[0.79, 0.173, -3.35], [-0.79, 0.173, -3.35]], cockpit: [0, 0.95, 3.88], gearHeight: 1.4, flares: 256,
  flaps: { steps: [[1, 10], [3, 40]], limits: [[10, 139], [40, 117]], lift: 0.55, drag: 0.055, runS: 7 },
};
