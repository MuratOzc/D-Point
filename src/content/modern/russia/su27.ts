import type { AirDef } from '../../../core/types/vehicles.ts';
import { plate } from '../../blueprint.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines, type Body, type Foil } from '../../air/lines.ts';
import { armourGlass, crew, mod, mods, wings } from '../../air/parts.ts';
import { FAB500, OFZ30, R73, S8KO, drop, guns, lr } from '../../air/stores.ts';

export const SU27_LINES: AirLines & { nacelle: Body; boom: Body; blend: Foil[]; ventral: Foil[] } = {
  fuselage: body([
    [11.3, -0.46, 0.015, 0.015, 0.015], [10.9, -0.45, 0.13, 0.13, 0.13], [10.1, -0.4, 0.33, 0.33, 0.33], [9.1, -0.3, 0.5, 0.51, 0.5], [8, -0.16, 0.62, 0.65, 0.62, 2.05], [6.8, -0.02, 0.69, 0.76, 0.7, 2.1],
    [5.4, 0.08, 0.74, 0.86, 0.72, 2.1, 2.2], [4, 0.12, 0.8, 0.94, 0.68, 2.05, 2.3], [2, 0.12, 0.98, 0.86, 0.54, 2, 2.4], [0, 0.08, 1.12, 0.68, 0.42, 2], [-3, 0.02, 1.02, 0.5, 0.36, 2], [-5.6, 0, 0.7, 0.42, 0.36, 2],
    [-7.6, 0, 0.42, 0.36, 0.32, 2], [-9.6, 0, 0.27, 0.27, 0.26, 2], [-10.45, 0, 0.18, 0.18, 0.18, 2], [-10.65, 0, 0.05, 0.05, 0.05, 2],
  ]),
  nacelle: body([
    [2.6, -0.86, 0.45, 0.5, 0.5, 7, 7], [1.6, -0.86, 0.47, 0.52, 0.54, 6, 6], [0, -0.82, 0.54, 0.56, 0.58, 4, 4], [-2, -0.72, 0.64, 0.6, 0.62, 2.9, 2.7], [-4.2, -0.58, 0.68, 0.64, 0.65, 2.2], [-6.4, -0.46, 0.65, 0.63, 0.62, 2], [-7.7, -0.42, 0.61, 0.61, 0.6, 2],
  ], 1.3),
  boom: body([[-3.2, -0.12, 0.1, 0.1, 0.1, 2.6], [-4.6, -0.12, 0.3, 0.26, 0.28, 2.6], [-6.6, -0.12, 0.34, 0.27, 0.3, 2.6], [-8.2, -0.1, 0.24, 0.18, 0.2, 2.4], [-8.9, -0.08, 0.07, 0.07, 0.07, 2]], 2.22),
  wing: wing([[1.9, 0, 2.68, 5.3, 0.05, 0, 0.008], [2.4, 0, 2.24, 4.95, 0.05, 0, 0.01], [7.1, 0, -1.99, 2, 0.04, -2, 0.012], [7.22, 0, -2.1, 1.85, 0.035, -2, 0.01]]),
  blend: wing([[0.6, 0.06, 6.1, 11.6, 0.03, 0, 0], [0.95, 0.06, 5.35, 11, 0.045, 0, 0], [1.4, 0.04, 4.1, 9.7, 0.056, 0, 0], [1.85, 0.02, 2.95, 8.3, 0.06, 0, 0], [2.1, 0, 2.5, 6.6, 0.058, 0, 0.008]]),
  tailplane: wing([[2.42, -0.1, -5.75, 3.15, 0.045, 0, 0], [4.8, -0.1, -8.05, 1.3, 0.038, 0, 0], [4.94, -0.1, -8.3, 1, 0.035, 0, 0]]),
  fin: fin([[2.2, 0.05, -4.15, 4, 0.05], [2.2, 0.75, -4.9, 3.5, 0.05], [2.2, 3.3, -7, 1.62, 0.04], [2.2, 3.42, -7.18, 1.36, 0.035]]),
  ventral: fin([[2.24, -0.3, -5.9, 2, 0.04], [2.24, -1.3, -6.75, 0.95, 0.04]]),
};

export const su27: AirDef = {
  kind: 'air', id: 'su27', era: 'modern', cls: 'fighter', name: 'Su-27S', short: 'Su-27', nation: 'USSR', cost: 610, storesCost: 150,
  blurb: 'Twin-engined and long-legged, with huge lifting surfaces for its weight. It points its nose at will and looses missiles at targets far off its centreline.',
  tips: [
    'The R-73 can be launched well off your nose. You need not finish the turn to shoot.',
    'Only 150 cannon rounds: fire half-second bursts.',
    'It is a big target. Do not circle over an enemy Gepard.',
  ],
  dims: [14.7, 5.93, 21.94], paint: { base: 0x8aa3b2, camo: [0x6d8797, 0x9bb0bc] },
  crew: [crew('pilot', 'Pilot', [0, 0.75, 6], [0.55, 1, 0.8])],
  modules: [
    ...mods('engine', 'engine', 'AL-31F engine', [1.3, -0.55, -5], [1.1, 1.1, 4.6], 85),
    mod('radar', 'radar', 'N001 radar', [0, -0.35, 9.3], [0.75, 0.75, 0.8], 32),
    mod('fuel_fwd', 'fuel', 'Forward tank', [0, 0.2, 2.6], [1.3, 0.9, 2], 55), mod('fuel_mid', 'fuel', 'Centre tank', [0, 0.1, -0.8], [1.8, 0.6, 3], 55),
    ...wings([4.6, 0, -0.9], [4.8, 0.2, 3.4], 85),
    mod('tail', 'tail', 'Tail', [0, 1.1, -7.2], [7.4, 3.2, 2.8], 80),
    mod('controls', 'controls', 'Fly-by-wire unit', [0, 0, 4.4], [0.7, 0.5, 0.6], 38),
    ...mods('gear', 'gear', 'main gear', [1.9, -0.3, -0.6], [0.4, 0.45, 1.5], 34),
  ],
  plates: [
    ...bodyShell('fus', SU27_LINES.fuselage, [10.9, 9.1, 6.8, 4, 0, -5.6, -9.6], (bay) => (bay === 0 ? { mm: 8, name: 'Radome', ke: 0.15 } : { mm: 2.2, name: 'Fuselage skin' }), 8, { rear: { mm: 2, name: 'Tail sting' } }),
    ...pair(bodyShell('nac', SU27_LINES.nacelle, [2.6, -2, -5, -7.7], { mm: 2, name: 'Left engine nacelle' }, 8, { rear: { mm: 2, name: 'Left nozzle' } })),
    ...pair(wingShell('blend', [0, 1, 3, 4].map((i) => SU27_LINES.blend[i]), { mm: 2.4, name: 'Left wing root' })),
    ...pair(wingShell('wing', [SU27_LINES.wing[1], SU27_LINES.wing[3]], { mm: 2.5, name: 'Left wing skin' })),
    ...pair(wingShell('stab', [SU27_LINES.tailplane[0], SU27_LINES.tailplane[2]], { mm: 2, name: 'Left stabilator' })),
    ...pair(wingShell('fin', [SU27_LINES.fin[0], SU27_LINES.fin[3]], { mm: 2, name: 'Left fin' })),
    plate('canopy_front', 'hull', [[0.4, 0.72, 7.35], [-0.4, 0.72, 7.35], [-0.36, 1.3, 6.55], [0.36, 1.3, 6.55]], armourGlass('Windscreen', 20), [0, 0.5, 5.8]),
  ],
  weapons: [
    guns('gsh301', '30 mm GSh-30-1', 'autocannon', [[-0.78, 0.32, 5.35]], OFZ30, 150, 1500, 1.6),
    drop('r73', 'R-73 missiles', 'aam', lr([7.36, -0.02, 0.2], [6.35, -0.46, 0.2]), R73, 4, { reloadS: 1.2 }),
    drop('s8', 'S-8KO rockets', 'rockets', lr([4.9, -0.62, 1.2]), S8KO, 40, { reloadS: 0.5, salvo: 4, salvos: [2, 4, 10, 40], salvoGapS: 0.05, mrad: 7 }),
    drop('fab500', 'FAB-500 bombs', 'bombs', lr([3.6, -0.68, 0.1]), FAB500, 2, { reloadS: 0.5, salvos: [1, 2], mrad: 7 }),
  ],
  massKg: 22500, wingArea: 62, wingSpan: 14.7,
  aero: { clAlpha: 4.1, clMax: 1.72, cd0: 0.0215, k: 0.098, machCrit: 0.92 },
  thrust: { dry: 149000, wet: 245200, prop: false }, rates: { rollDegS: 240, pitchDegS: 48, yawDegS: 11 },
  gLimit: [-3, 9], vne: 389, stallMs: 58, cornerMs: 174, engines: [[1.3, -0.42, -7.8], [-1.3, -0.42, -7.8]], cockpit: [0, 1.22, 6.08], gearHeight: 2.35, flares: 96,
  flaps: { steps: [[3, 18]], limits: [[0, 180], [18, 167]], lift: 0.3, drag: 0.02, runS: 4, auto: true },
  radar: { rangeM: 22000, coneDeg: 60 },
};
