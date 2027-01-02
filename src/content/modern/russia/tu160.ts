import type { AirDef } from '../../../core/types/vehicles.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines, type Body, type Foil } from '../../air/lines.ts';
import { armourGlass, crew, mod, mods, wings } from '../../air/parts.ts';
import { TU160_GLOVE } from './tu160shape.ts';
import { FAB1500, NUKE_RU, PGU28, drop, lr } from '../../air/stores.ts';

export const TU160_LINES: AirLines & { glove: Foil[]; nacelle: Body; bullet: Body; hump: Body } = {
  fuselage: body([
    [27.75, 0, 0.02, 0.02, 0.02], [27, -0.02, 0.2, 0.17, 0.18], [26, -0.03, 0.48, 0.39, 0.39], [25, -0.03, 0.75, 0.55, 0.57], [24, 0, 0.97, 0.7, 0.68, 2.1], [23, 0.05, 1.1, 0.83, 0.78, 2.2], [22, 0.1, 1.16, 0.96, 0.85, 2.3],
    [21.35, 0.15, 1.17, 1.05, 0.91, 2.4], [20.3, 0.3, 1.17, 1.4, 1.06, 2.6], [19.3, 0.4, 1.17, 1.58, 1.16, 2.8], [18.2, 0.4, 1.18, 1.66, 1.16, 2.9, 2.3], [16, 0.35, 1.2, 1.68, 1.11, 2.7, 3], [13, 0.3, 1.25, 1.67, 1.06, 2.4, 5], [10, 0.25, 1.28, 1.66, 1.01, 2.25, 9], [8, 0.2, 1.3, 1.65, 0.96, 2.2, 10],
    [1, 0.15, 1.42, 1.55, 0.9, 2.1, 10], [-3, 0.15, 1.46, 1.6, 0.88, 2.05, 10], [-6.2, 0.15, 1.55, 1.64, 0.88, 2, 9], [-8.5, 0.15, 2.52, 1.67, 0.88, 1.9, 4], [-9.5, 0.16, 2.52, 1.66, 0.89, 1.9, 3.6], [-12, 0.2, 2.15, 1.6, 0.93, 1.9, 3], [-15, 0.3, 1.78, 1.46, 1.03, 1.9, 2.6], [-17.4, 0.45, 1.48, 1.25, 1.05, 1.9, 2.4],
    [-20, 0.6, 1.13, 1.05, 0.85, 2, 2.2], [-22.5, 0.8, 0.82, 0.8, 0.6], [-25, 1.05, 0.42, 0.48, 0.4], [-26.15, 1.18, 0.3, 0.33, 0.31], [-26.35, 1.18, 0.26, 0.29, 0.27],
  ]),
  glove: TU160_GLOVE,
  wing: wing([
    [6.7, 0.02, 2.62, 5.2, 0.07, 0, 0.01], [7.4, 0.02, 2.34, 6.2, 0.065, 0, 0.01], [8.05, 0.02, 2.08, 6.62, 0.062, 0, 0.012], [8.9, 0.025, 1.74, 6.47, 0.062, 0, 0.012], [11, 0.045, 0.9, 6.05, 0.062, 0, 0.012], [13.6, 0.1, -0.14, 5.52, 0.061, 0, 0.012],
    [16.4, 0.2, -1.26, 4.94, 0.06, 0, 0.012], [19.6, 0.36, -2.54, 4.28, 0.058, 0, 0.012], [23.2, 0.6, -3.98, 3.55, 0.056, 0, 0.012], [26.4, 0.87, -5.26, 2.88, 0.053, 0, 0.01], [27.14, 0.94, -5.64, 2.64, 0.05, 0, 0.01], [27.45, 0.965, -6.28, 2.06, 0.046, 0, 0.01], [27.7, 0.985, -7.2, 1.2, 0.045, 0, 0.01], [27.85, 1, -8.1, 0.33, 0.045, 0, 0],
  ]),
  nacelle: body([
    [2.95, -1.36, 1.32, 0.68, 0.68, 14, 14, 4.88], [1.5, -1.36, 1.46, 0.68, 0.81, 11, 10, 4.88], [-1.1, -1.3, 1.61, 0.7, 0.88, 8, 6, 4.915], [-4, -1.2, 1.74, 0.85, 0.9, 6, 4.4, 4.92], [-7, -1.1, 1.8, 0.98, 0.88, 4.5, 3.6, 4.945], [-8.9, -1.03, 1.81, 0.98, 0.89, 4, 3.2, 4.96],
  ]),
  tailplane: wing([[0.2, 3.62, -16.3, 5.9, 0.048, 0, 0], [6, 3.62, -21.9, 2.57, 0.045, 0, 0], [6.3, 3.62, -22.22, 2.36, 0.042, 0, 0], [6.5, 3.62, -22.55, 2.1, 0.038, 0, 0], [6.62, 3.62, -22.95, 1.74, 0.035, 0, 0]]),
  fin: fin([[0, 1.55, -5.6, 17.25, 0.035], [0, 2.45, -9.95, 12.9, 0.045], [0, 3.4, -14.6, 8.25, 0.062], [0, 3.62, -15.4, 7.45, 0.06], [0, 4.1, -16.25, 6.6, 0.058], [0, 8.6, -20.8, 2.08, 0.048], [0, 8.85, -21.05, 1.83, 0.044], [0, 8.95, -21.35, 1.53, 0.036]]),
  bullet: body([[-15.9, 3.62, 0.03, 0.03, 0.03], [-16.8, 3.63, 0.22, 0.45, 0.2], [-18.5, 3.63, 0.42, 0.48, 0.46, 3], [-21, 3.63, 0.45, 0.48, 0.48, 3], [-23.2, 3.65, 0.38, 0.36, 0.38, 2.6], [-24.2, 3.67, 0.27, 0.24, 0.27, 2.3], [-24.5, 3.67, 0.15, 0.14, 0.15], [-24.6, 3.67, 0.02, 0.02, 0.02]]),
  hump: body([[-0.3, 0.55, 0.02, 0.1, 0.1, 2, 2, 2.72], [-1.2, 0.5, 0.2, 0.36, 0.3, 2.4, 2, 2.78], [-2.5, 0.42, 0.3, 0.5, 0.4, 2.6, 2, 2.84], [-4, 0.3, 0.32, 0.56, 0.4, 2.6, 2, 2.85], [-5.5, 0.15, 0.28, 0.58, 0.4, 2.4, 2, 2.82], [-6.9, 0, 0.16, 0.42, 0.3, 2, 2, 2.74], [-7.7, -0.1, 0.02, 0.15, 0.1, 2, 2, 2.68]]),
};
const L = TU160_LINES;

export const tu160: AirDef = {
  kind: 'air', id: 'tu160', era: 'modern', cls: 'bomber', name: 'Tupolev Tu-160', short: 'Tu-160', nation: 'Russia', cost: 1150, alwaysLoaded: true,
  blurb: 'The largest and heaviest bomber ever to fly faster than sound. Four afterburning engines carry two long bays of bombs over the front before most guns can turn.',
  tips: [
    'Speed is your armour. Come in with the afterburners lit and keep them lit until you are out of range.',
    'Four hot engines are easy prey for missiles. Save the flares for the way out.',
    'Twelve bombs of 1,500 kg, four per pass. The two bays lie 13 metres apart, so aim at the middle of the stick.',
  ],
  dims: [55.7, 13.1, 54.1], paint: { base: 0xdfe1de, camo: [0xd3d6d4, 0xe6e8e5] },
  crew: [
    crew('pilot', 'Commander', [0.55, 0.95, 19.65], [0.55, 1, 0.8]), crew('pilot', 'Co-pilot', [-0.55, 0.95, 19.65], [0.55, 1, 0.8]),
    crew('gunner', 'Navigator', [0.55, 0.95, 18.1], [0.55, 1, 0.8]), crew('gunner', 'Weapons officer', [-0.55, 0.95, 18.1], [0.55, 1, 0.8]),
  ],
  modules: [
    ...mods('eng_in', 'engine', 'inner NK-32 engine', [4.05, -1.05, -6.2], [1.35, 1.35, 5.6], 110), ...mods('eng_out', 'engine', 'outer NK-32 engine', [5.85, -1.05, -6.2], [1.35, 1.35, 5.6], 110),
    ...mods('fuel_in', 'fuel', 'fuselage tank', [1.55, 0.3, 5.5], [0.9, 1, 8], 80), ...mods('fuel_out', 'fuel', 'wing root tank', [4.4, 0, 2.6], [3.2, 0.6, 6], 80), mod('fuel_aft', 'fuel', 'Aft tank', [0, 0.45, -15.6], [1.8, 1.2, 4], 80),
    mod('bay_fwd', 'ammo', 'Forward bomb bay', [0, -0.1, 6.8], [1.7, 1.1, 11], 90, { rounds: 6, order: 1 }), mod('bay_aft', 'ammo', 'Aft bomb bay', [0, -0.1, -6.7], [1.7, 1.1, 11], 90, { rounds: 6, order: 0 }),
    ...wings([17, 0.25, -3.9], [15, 0.5, 4.8], 190),
    mod('tail', 'tail', 'Tail', [0, 4.4, -20.4], [9, 5.6, 4.6], 140),
    mod('controls', 'controls', 'Fly-by-wire unit', [0, 0.9, 14.6], [1.2, 0.8, 1.4], 60),
    mod('radar', 'radar', 'Obzor-K radar', [0, -0.02, 24.2], [1.1, 0.8, 1.2], 40),
    ...mods('gear', 'gear', 'main gear', [2.35, -0.3, -3.3], [0.8, 0.5, 4.4], 60),
  ],
  plates: [
    ...bodyShell('fus', L.fuselage, [27, 25, 23, 21.35, 20, 18.2, 13, 8, 1, -4, -8.3, -15, -20, -26.15], (bay, seg) => (bay < 2 ? { mm: 6, name: 'Radome', ke: 0.15 } : bay === 3 && seg < 4 ? armourGlass('Windscreen', 24) : { mm: 3, name: 'Fuselage skin' }), 10, { front: { mm: 6, name: 'Radome', ke: 0.15 }, rear: { mm: 2.5, name: 'Tail cone' } }),
    ...pair(wingShell('glove', [0, 7, 9, 11, 13, 15, 17, 18, 20, 22].map((i) => L.glove[i]!), { mm: 3, name: 'Left wing root' })),
    ...pair(wingShell('wing', [3, 6, 8, 9, 10].map((i) => L.wing[i]!), { mm: 3, name: 'Left wing skin' })),
    ...pair(bodyShell('nac', L.nacelle, [2.95, -1, -5, -8.9], { mm: 2.5, name: 'Left engine nacelle' }, 8, { rear: { mm: 2.5, name: 'Left nozzles' } })),
    ...pair(wingShell('stab', [L.tailplane[0], L.tailplane[1], L.tailplane[4]!], { mm: 2.5, name: 'Left stabilator' })),
    ...wingShell('fin', [L.fin[0], L.fin[2], L.fin[4]!, L.fin[5]!], { mm: 2.5, name: 'Fin' }),
  ],
  weapons: [
    { id: 'no_gun', name: 'No gun fitted', kind: 'mg', mount: 'fixed', muzzles: [[0, 0, 27.8]], ammo: [{ shell: PGU28, count: 0 }], reloadS: 0, rpm: 60, dispersionMrad: 1 },
    drop('fab1500', 'FAB-1500 bombs', 'bombs', lr([0.45, -1.15, 6.8], [0.45, -1.15, -6.7]), FAB1500, 12, { reloadS: 4, salvo: 4, salvos: [1, 2, 4, 6, 12], salvoGapS: 0.14, mrad: 6 }),
    drop('nuke', 'Thermonuclear bomb', 'nuke', [[0, -1.15, 6.8]], NUKE_RU, 1, { reloadS: 1 }),
  ],
  massKg: 165000, wingArea: 380, wingSpan: 51,
  aero: { clAlpha: 5, clMax: 1.3, cd0: 0.0165, k: 0.06, machCrit: 0.9 },
  thrust: { dry: 549000, wet: 980000, prop: false }, rates: { rollDegS: 26, pitchDegS: 13, yawDegS: 4 },
  gLimit: [-1, 2.5], vne: 305, stallMs: 73.1, cornerMs: 116, engines: [[4.05, -1.02, -9.6], [-4.05, -1.02, -9.6], [5.87, -1.02, -9.6], [-5.87, -1.02, -9.6]], cockpit: [0.55, 1.46, 19.75], gearHeight: 4.08, flares: 72, nuclear: true,
  flaps: { steps: [[2, 20], [3, 40]], limits: [[20, 139], [40, 122]], lift: 0.6, drag: 0.07, runS: 12 },
};
