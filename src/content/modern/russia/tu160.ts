import type { AirDef } from '../../../core/types/vehicles.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines, type Body, type Foil } from '../../air/lines.ts';
import { armourGlass, crew, mod, mods, wings } from '../../air/parts.ts';
import { FAB1500, NUKE_RU, PGU28, drop, lr } from '../../air/stores.ts';

export const TU160_LINES: AirLines & { glove: Foil[]; nacelle: Body; bullet: Body } = {
  fuselage: body([
    [27.75, 0, 0.02, 0.02, 0.02], [27, -0.02, 0.2, 0.17, 0.18], [26, -0.03, 0.48, 0.39, 0.39], [25, -0.03, 0.75, 0.55, 0.57], [24, 0, 0.97, 0.7, 0.68, 2.1], [23, 0.05, 1.1, 0.83, 0.78, 2.2], [22, 0.1, 1.16, 0.96, 0.85, 2.3],
    [21.35, 0.15, 1.17, 1.05, 0.91, 2.3], [20.3, 0.3, 1.17, 1.4, 1.06, 2.4], [19.3, 0.4, 1.17, 1.58, 1.16, 2.4], [18.2, 0.4, 1.18, 1.66, 1.16, 2.3], [16, 0.35, 1.25, 1.68, 1.11, 2.2, 2.6], [13, 0.3, 1.4, 1.67, 1.06, 2.1, 3], [8, 0.2, 1.75, 1.65, 0.96, 2.1, 3.2],
    [1, 0.15, 2.3, 1.55, 0.9, 2.1, 3.4], [-4, 0.15, 2.6, 1.62, 0.88, 2, 3.4], [-8.3, 0.15, 2.6, 1.67, 0.88, 1.9, 3.4], [-12, 0.2, 2.15, 1.6, 0.93, 1.9, 3], [-15, 0.3, 1.78, 1.46, 1.03, 1.9, 2.6], [-17.4, 0.45, 1.48, 1.25, 1.05, 1.9, 2.4],
    [-20, 0.6, 1.13, 1.05, 0.85, 2, 2.2], [-22.5, 0.8, 0.82, 0.8, 0.6], [-25, 1.05, 0.42, 0.48, 0.4], [-26.15, 1.18, 0.27, 0.3, 0.3], [-26.35, 1.18, 0.08, 0.09, 0.09],
  ]),
  glove: wing([
    [0.95, 0, 18, 26.6, 0.028, 0, 0], [1.6, 0, 15.7, 24.3, 0.05, 0, 0], [2, 0, 14.4, 23, 0.06, 0, 0], [2.5, 0, 13, 21.6, 0.067, 0, 0], [3.2, 0, 11.7, 20.1, 0.072, 0, 0], [4.5, 0, 9, 17.2, 0.074, 0, 0], [5.6, 0, 7, 15, 0.07, 0, 0], [6.55, 0, 5.6, 13.4, 0.066, 0, 0],
    [6.7, 0, 5.35, 7, 0.12, 0, 0], [8, 0, 3.2, 4.35, 0.14, 0, 0], [8.6, 0, 2.25, 1.8, 0.27, 0, 0], [8.85, 0, 1.75, 0.6, 0.4, 0, 0],
  ]),
  wing: wing([[6.7, 0.02, 1, 4.9, 0.06, 0, 0.01], [8, 0.02, 2.2, 6.75, 0.07, 0, 0.012], [18, -0.08, -5.36, 4.2, 0.068, 0, 0.012], [24.9, -0.17, -10.5, 2.7, 0.06, 0, 0.01], [25.25, -0.17, -11, 2.3, 0.05, 0, 0.01], [25.5, -0.18, -11.9, 1.45, 0.045, 0, 0.01]]),
  nacelle: body([
    [2.95, -1.4, 1.32, 0.68, 0.7, 9, 9, 4.85], [2.1, -1.38, 1.4, 0.75, 0.78, 8, 8, 4.86], [-1, -1.3, 1.62, 0.95, 0.9, 6, 5, 4.9], [-4, -1.2, 1.75, 1.1, 0.97, 5, 4, 4.95], [-7, -1.1, 1.83, 1.1, 0.95, 4.5, 3.6, 4.96], [-8.9, -1.03, 1.83, 1, 0.93, 4, 3.2, 4.96],
  ]),
  tailplane: wing([[0.2, 3.62, -16.3, 5.9, 0.048, 0, 0], [6.1, 3.62, -22, 2.45, 0.045, 0, 0], [6.4, 3.62, -22.4, 2.12, 0.042, 0, 0], [6.6, 3.62, -22.95, 1.7, 0.035, 0, 0]]),
  fin: fin([[0, 1.55, -5.6, 17.25, 0.035], [0, 2.45, -10, 12.85, 0.045], [0, 3.4, -14.7, 8.15, 0.062], [0, 4.1, -16.2, 6.65, 0.058], [0, 8.6, -20.85, 2, 0.048], [0, 8.85, -21.2, 1.62, 0.04]]),
  bullet: body([[-15.9, 3.62, 0.03, 0.03, 0.03], [-16.8, 3.62, 0.22, 0.3, 0.2], [-18.5, 3.62, 0.42, 0.44, 0.45, 3], [-21, 3.62, 0.45, 0.46, 0.47, 3], [-23.2, 3.62, 0.36, 0.34, 0.36, 2.6], [-24.3, 3.62, 0.2, 0.19, 0.2], [-24.6, 3.62, 0.03, 0.03, 0.03]]),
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
  dims: [51, 13.1, 54.1], paint: { base: 0xdfe1de, camo: [0xd3d6d4, 0xe6e8e5] },
  crew: [
    crew('pilot', 'Commander', [0.55, 0.95, 19.65], [0.55, 1, 0.8]), crew('pilot', 'Co-pilot', [-0.55, 0.95, 19.65], [0.55, 1, 0.8]),
    crew('gunner', 'Navigator', [0.55, 0.95, 18.1], [0.55, 1, 0.8]), crew('gunner', 'Weapons officer', [-0.55, 0.95, 18.1], [0.55, 1, 0.8]),
  ],
  modules: [
    ...mods('eng_in', 'engine', 'inner NK-32 engine', [4.05, -1.05, -6.2], [1.35, 1.35, 5.6], 110), ...mods('eng_out', 'engine', 'outer NK-32 engine', [5.85, -1.05, -6.2], [1.35, 1.35, 5.6], 110),
    ...mods('fuel_in', 'fuel', 'fuselage tank', [1.55, 0.3, 5.5], [0.9, 1, 8], 80), ...mods('fuel_out', 'fuel', 'wing root tank', [4.4, 0, 2.6], [3.2, 0.6, 6], 80), mod('fuel_aft', 'fuel', 'Aft tank', [0, 0.45, -15.6], [1.8, 1.2, 4], 80),
    mod('bay_fwd', 'ammo', 'Forward bomb bay', [0, -0.1, 6.8], [1.7, 1.1, 11], 90, { rounds: 6, order: 1 }), mod('bay_aft', 'ammo', 'Aft bomb bay', [0, -0.1, -6.7], [1.7, 1.1, 11], 90, { rounds: 6, order: 0 }),
    ...wings([15.5, -0.04, -5.6], [13, 0.35, 4.6], 190),
    mod('tail', 'tail', 'Tail', [0, 4.4, -20.4], [9, 5.6, 4.6], 140),
    mod('controls', 'controls', 'Fly-by-wire unit', [0, 0.9, 14.6], [1.2, 0.8, 1.4], 60),
    mod('radar', 'radar', 'Obzor-K radar', [0, -0.02, 24.2], [1.1, 0.8, 1.2], 40),
    ...mods('gear', 'gear', 'main gear', [2.1, -0.35, -3.4], [0.8, 0.5, 4.4], 60),
  ],
  plates: [
    ...bodyShell('fus', L.fuselage, [27, 25, 23, 21.35, 20, 18.2, 13, 8, 1, -8.3, -15, -20, -26.15], (bay, seg) => (bay < 2 ? { mm: 6, name: 'Radome', ke: 0.15 } : bay === 3 && seg < 4 ? armourGlass('Windscreen', 24) : { mm: 3, name: 'Fuselage skin' }), 10, { front: { mm: 6, name: 'Radome', ke: 0.15 }, rear: { mm: 2.5, name: 'Tail cone' } }),
    ...pair(wingShell('glove', [0, 2, 4, 5, 7, 8, 9, 11].map((i) => L.glove[i]), { mm: 3, name: 'Left wing root' })),
    ...pair(wingShell('wing', L.wing.slice(1, 5), { mm: 3, name: 'Left wing skin' })),
    ...pair(bodyShell('nac', L.nacelle, [2.95, -1, -5, -8.9], { mm: 2.5, name: 'Left engine nacelle' }, 8, { rear: { mm: 2.5, name: 'Left nozzles' } })),
    ...pair(wingShell('stab', [L.tailplane[0], L.tailplane[2]], { mm: 2.5, name: 'Left stabilator' })),
    ...wingShell('fin', [L.fin[0], L.fin[2], L.fin[3], L.fin[4]!], { mm: 2.5, name: 'Fin' }),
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
