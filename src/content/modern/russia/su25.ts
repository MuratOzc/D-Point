import type { AirDef } from '../../../core/types/vehicles.ts';
import { boxPlates, plate } from '../../blueprint.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines, type Body } from '../../air/lines.ts';
import { armour, armourGlass, crew, mod, mods, wings } from '../../air/parts.ts';
import { FAB250, KH25ML, OFZ30_2, R60M, S8KO, drop, guns, lr } from '../../air/stores.ts';

export const SU25_LINES: AirLines & { nacelle: Body; tip: Body } = {
  fuselage: body([
    [7, -0.3, 0.13, 0.08, 0.12, 3.2], [6.85, -0.27, 0.22, 0.15, 0.18, 3], [6.3, -0.18, 0.34, 0.31, 0.32, 2.8], [5.4, -0.07, 0.45, 0.48, 0.49, 2.7, 2.9], [4.4, 0, 0.52, 0.62, 0.6, 2.8, 3], [3.2, 0.02, 0.56, 0.72, 0.66, 2.7, 3], [1.6, 0.04, 0.59, 0.78, 0.68, 2.6, 3],
    [-0.4, 0.06, 0.6, 0.76, 0.66, 2.5, 3], [-2.4, 0.12, 0.52, 0.66, 0.54, 2.4, 2.6], [-4.2, 0.22, 0.38, 0.52, 0.4, 2.2], [-6, 0.34, 0.22, 0.34, 0.26, 2], [-7.2, 0.42, 0.1, 0.17, 0.13, 2], [-7.5, 0.44, 0.03, 0.05, 0.05, 2],
  ]),
  nacelle: body([
    [2.7, 0.02, 0.33, 0.46, 0.46, 2.6], [2.4, 0.02, 0.38, 0.5, 0.5, 2.6], [1.2, 0.02, 0.43, 0.52, 0.54, 2.6], [-0.8, -0.02, 0.45, 0.48, 0.52, 2.4], [-2.6, -0.06, 0.41, 0.42, 0.44, 2.1], [-3.8, -0.08, 0.34, 0.34, 0.34, 2],
  ], 0.86),
  tip: body([[-0.35, 0.21, 0.02, 0.02, 0.02], [-0.5, 0.21, 0.09, 0.09, 0.09], [-0.95, 0.21, 0.15, 0.17, 0.17], [-1.9, 0.21, 0.15, 0.17, 0.17], [-2.7, 0.21, 0.1, 0.11, 0.11], [-3, 0.21, 0.02, 0.02, 0.02]], 7.05),
  wing: wing([[0.45, 0.53, 1.35, 3.2, 0.105, 1, 0.012], [2.6, 0.43, 0.57, 2.5, 0.105, 0, 0.012], [2.62, 0.43, 0.72, 2.65, 0.1, 0, 0.012], [7, 0.23, -0.95, 1.24, 0.1, -2, 0.01]]),
  tailplane: wing([[0.15, 0.62, -5.05, 1.75, 0.08, 0, 0], [2.2, 0.8, -5.95, 0.92, 0.07, 0, 0], [2.33, 0.81, -6.1, 0.66, 0.06, 0, 0]]),
  fin: fin([[0, 0.55, -3.9, 3, 0.08], [0, 1.1, -4.5, 2.55, 0.08], [0, 2.65, -5.65, 1.42, 0.07], [0, 2.78, -5.85, 1.1, 0.06]]),
};
const TI = { ke: 0.72, ce: 0.8 };

export const su25: AirDef = {
  kind: 'air', id: 'su25', era: 'modern', cls: 'attacker', name: 'Su-25SM', short: 'Su-25', nation: 'Russia', cost: 600, storesCost: 170,
  blurb: 'Compact, armoured and happy on rough strips. It hauls laser-guided missiles, rockets and iron bombs in at low level and shrugs off small arms.',
  tips: [
    'S-8 rockets reach out to 2 km. Fire a long ripple across a whole column.',
    'Lase, launch the Kh-25 and keep your nose within reach of the target while it flies.',
    'The twin-barrel cannon empties in five seconds, so count your bursts.',
  ],
  dims: [14.36, 4.8, 15.53], paint: { base: 0x6f7552, camo: [0x4e5a3e, 0x8c7752] },
  crew: [crew('pilot', 'Pilot', [0, 0.4, 3.65], [0.55, 1, 0.75])],
  modules: [
    ...mods('engine', 'engine', 'R-195 engine', [0.86, -0.02, -1.4], [0.75, 0.75, 3], 80),
    mod('breech', 'breech', 'GSh-30-2', [-0.28, -0.5, 4.6], [0.3, 0.25, 1.9], 50),
    mod('fuel_fwd', 'fuel', 'Forward tank', [0, 0.1, 1.5], [0.9, 1, 1.5], 60), mod('fuel_aft', 'fuel', 'Aft tank', [0, 0.1, -0.9], [0.8, 0.9, 1.6], 60),
    ...wings([4, 0.35, -0.7], [5.4, 0.28, 2], 240),
    mod('tail', 'tail', 'Tail', [0, 1.3, -6], [4.4, 2.6, 2], 200),
    mod('controls', 'controls', 'Control rods', [0, 0.35, -3.2], [0.25, 0.25, 3], 55),
    ...mods('gear', 'gear', 'main gear', [0.7, -0.5, -0.4], [0.4, 0.4, 1], 36),
  ],
  plates: [
    ...bodyShell('fus', SU25_LINES.fuselage, [6.85, 5.4, 4.4, 2.6, -0.4, -4.2, -7.2], { mm: 2.5, name: 'Fuselage skin' }, 8, { front: { mm: 3, name: 'Laser window' } }),
    ...pair(bodyShell('nac', SU25_LINES.nacelle, [2.7, 0.6, -1.8, -3.8], { mm: 3, name: 'Left engine nacelle' }, 8, { front: { mm: 2, name: 'Left intake' }, rear: { mm: 2, name: 'Left nozzle' } })),
    ...pair(wingShell('wing', [SU25_LINES.wing[0], SU25_LINES.wing[1], SU25_LINES.wing[3]], { mm: 3, name: 'Left wing skin' })),
    ...pair(wingShell('stab', [SU25_LINES.tailplane[0], SU25_LINES.tailplane[2]], { mm: 2, name: 'Left tailplane' })),
    ...wingShell('fin', [SU25_LINES.fin[0], SU25_LINES.fin[3]], { mm: 2, name: 'Fin' }),
    ...boxPlates('tub', 'hull', [0, 0.02, 3.75], [0.84, 0.9, 1.9], [
      armour('Titanium cockpit, front', 24, TI), armour('Titanium cockpit, rear', 20, TI), armour('Titanium cockpit, left', 17, TI), armour('Titanium cockpit, right', 17, TI), null, armour('Titanium cockpit, floor', 17, TI),
    ]),
    plate('headrest', 'hull', [[0.26, 0.5, 2.98], [-0.26, 0.5, 2.98], [-0.22, 1.2, 2.92], [0.22, 1.2, 2.92]], armour('Headrest armour', 15), [0, 0.4, 3.7]),
    plate('windscreen', 'hull', [[0.27, 0.6, 4.95], [-0.27, 0.6, 4.95], [-0.23, 1.14, 4.3], [0.23, 1.14, 4.3]], armourGlass('Armoured windscreen', 57), [0, 0.4, 3.6]),
  ],
  weapons: [
    guns('gsh302', '30 mm GSh-30-2', 'autocannon', [[-0.24, -0.62, 6.05], [-0.31, -0.62, 6.05]], OFZ30_2, 250, 3000, 2.2),
    drop('kh25', 'Kh-25ML missiles', 'atgm', lr([2.55, -0.2, 1.1]), KH25ML, 2, { reloadS: 2.5 }),
    drop('s8', 'S-8KO rockets', 'rockets', lr([4.4, -0.2, 0.75]), S8KO, 40, { reloadS: 0.45, salvo: 4, salvos: [2, 4, 10, 40], salvoGapS: 0.05, mrad: 7 }),
    drop('fab250', 'FAB-250 bombs', 'bombs', lr([1.75, -0.18, 0]), FAB250, 2, { reloadS: 0.5, salvos: [1, 2], mrad: 7 }),
    drop('r60m', 'R-60M missiles', 'aam', lr([5.35, -0.05, 0.2]), R60M, 2, { reloadS: 1.5 }),
  ],
  massKg: 14600, wingArea: 33.7, wingSpan: 14.36,
  aero: { clAlpha: 4.5, clMax: 1.55, cd0: 0.031, k: 0.066, machCrit: 0.78 },
  thrust: { dry: 88300, wet: 88300, prop: false }, rates: { rollDegS: 100, pitchDegS: 32, yawDegS: 10 },
  gLimit: [-3, 6.5], vne: 271, stallMs: 67, cornerMs: 171, engines: [[0.86, -0.08, -3.9], [-0.86, -0.08, -3.9]], cockpit: [0, 0.95, 3.88], gearHeight: 2, flares: 256,
  flaps: { steps: [[1, 10], [3, 40]], limits: [[10, 139], [40, 117]], lift: 0.55, drag: 0.055, runS: 7 },
};
