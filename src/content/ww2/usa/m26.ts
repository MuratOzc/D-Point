import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate, ringPlates } from '../../blueprint.ts';
import { cannon, m1919, m2hb, M304, M71_HE, M82, T33 } from '../rounds.ts';
import { barrel, bent, both, crew, loftPlates, mod, panel, ringDeck, ringOf, sideName, strips, tracks, turretBase, wall, type Edge, type Section } from '../shape.ts';

export const M26_HULL = { half: 1.07, floor: 0.437, foot: 2.07, edge: 0.9, nose: 2.68, roof: 1.58, brow: 1.98, bulkhead: -0.5, step: -1.75, tail: 1.38, tailZ: -3.05, low: 0.8, lowZ: -2.95, heel: -2.27 };
const H = M26_HULL, L = H.half;
const PIVOT: V3 = [0, H.roof, 0.47], GUN: V3 = [0, 0.41, 1], RING = 0.876, MUZZLE = 3.95;
export const M26_TURRET: Section[] = [
  { y: 0.05, pts: [[0.66, 0.95], [0.9, 0.54], [1.0, -0.05], [0.93, -0.55], [0.68, -0.98], [0.36, -1.18]] },
  { y: [0.22, 0.22, 0.22, 0.24, 0.35, 0.42], pts: [[0.69, 0.97], [0.95, 0.55], [1.09, -0.06], [1.03, -0.62], [0.78, -1.32], [0.52, -1.72]] },
  { y: 0.68, pts: [[0.67, 0.87], [0.92, 0.5], [1.06, -0.07], [1.0, -0.62], [0.76, -1.32], [0.5, -1.7]] },
  { y: [0.84, 0.9, 0.94, 0.94, 0.93, 0.9], pts: [[0.58, 0.74], [0.79, 0.44], [0.93, -0.08], [0.89, -0.58], [0.67, -1.25], [0.42, -1.6]] },
];
export const M26_MANTLET: [number, number][] = [[-0.33, 0.02], [-0.32, 0.15], [-0.21, 0.29], [0, 0.34], [0.2, 0.31], [0.34, 0.19], [0.39, 0.02]];
export const M26_CUPOLA = { at: [-0.48, 0.9, -0.38] as V3, r: 0.4, h: 0.22 };
const h = 6, rings = M26_TURRET.map(ringOf), IN: V3 = [0, 0.45, -0.3];
const e = (y: number, o: number): Edge => ({ y, o, lo: -L, hi: L });

const plates = [
  ...panel('Lower front plate', 'hull', 'x', e(H.floor, H.foot), e(H.edge, H.nose), { mm: 76, mat: 'cast' }),
  ...panel('Glacis', 'hull', 'x', e(H.edge, H.nose), e(H.roof, H.brow), { mm: 102, mat: 'cast' }, [
    { id: 'bow_mg', name: 'Bow MG ball', mm: 90, mat: 'cast', lo: -0.82, hi: -0.5, v0: 0.3, v1: 0.68 },
  ]),
  ...both([
    plate('side_front', 'hull', [[L, H.floor, H.foot], [L, H.edge, H.nose], [L, H.roof, H.brow], [L, H.roof, H.bulkhead], [L, H.floor, H.bulkhead]], { mm: 76, name: 'Left hull side' }),
    plate('side_rear', 'hull', [[L, H.floor, H.bulkhead], [L, H.roof, H.bulkhead], [L, H.roof, H.step], [L, H.tail, H.tailZ], [L, H.low, H.lowZ], [L, H.floor, H.heel]], { mm: 51, name: 'Left engine side' }),
  ]),
  ...panel('Upper rear plate', 'hull', 'x', e(H.low, H.lowZ), e(H.tail, H.tailZ), { mm: 51 }),
  ...panel('Lower rear plate', 'hull', 'x', e(H.floor, H.heel), e(H.low, H.lowZ), { mm: 19 }),
  ...panel('Hull roof', 'hull', 'x', e(H.roof, 1.42), e(H.roof, H.brow), { mm: 22 }, [
    { id: 'driver_hatch', name: "Driver's hatch", mm: 22, ke: 0.95, lo: 0.42, hi: 0.96, v0: 0.08, v1: 0.92 },
    { id: 'codriver_hatch', name: "Assistant driver's hatch", mm: 22, ke: 0.95, lo: -0.96, hi: -0.42, v0: 0.08, v1: 0.92 },
  ]),
  ...ringDeck('ring_deck', 'hull', H.roof, [[L, 1.42], [L, H.bulkhead], [-L, H.bulkhead], [-L, 1.42]], [0, PIVOT[2]], RING, { mm: 22, name: 'Hull roof' }),
  ...panel('Engine deck', 'hull', 'x', e(H.roof, H.step), e(H.roof, H.bulkhead), { mm: 22 }, [
    { id: 'grille_l', name: 'Left engine grille doors', mm: 10, mat: 'structural', ke: 8, lo: 0.1, hi: 0.98, v0: 0.16, v1: 0.94 },
    { id: 'grille_r', name: 'Right engine grille doors', mm: 10, mat: 'structural', ke: 8, lo: -0.98, hi: -0.1, v0: 0.16, v1: 0.94 },
  ]),
  ...panel('Rear deck', 'hull', 'x', e(H.tail, H.tailZ), e(H.roof, H.step), { mm: 22 }, [
    { id: 'outlet_l', name: 'Left air outlet', mm: 10, mat: 'structural', ke: 8, lo: 0.12, hi: 0.86, v0: 0.06, v1: 0.62 },
    { id: 'outlet_r', name: 'Right air outlet', mm: 10, mat: 'structural', ke: 8, lo: -0.86, hi: -0.12, v0: 0.06, v1: 0.62 },
  ]),
  ...panel('Forward floor', 'hull', 'x', e(H.floor, 0.2), e(H.floor, H.foot), { mm: 25 }),
  ...panel('Rear floor', 'hull', 'x', e(H.floor, H.heel), e(H.floor, 0.2), { mm: 13 }),

  ...turretBase(RING, 0.05, rings[0], { mm: 76, mat: 'cast' }, { mm: 25, mat: 'cast', hidden: true }),
  ...loftPlates('turret', 'turret', rings, (seg, lvl) => {
    const { side, k } = wall(seg, h);
    if (side === 'front' || k === 0) return { mm: 102, mat: 'cast', name: 'Turret front', hidden: true };
    if (side === 'rear' || k === 4) return { mm: 76, mat: 'cast', name: 'Turret bustle', hidden: true };
    return { mm: lvl === 2 ? 64 : 76, mat: 'cast', name: sideName(side, 'turret side'), hidden: true };
  }, IN),
  ...strips('turret_roof', 'turret', rings[3]!.slice(0, h), () => ({ mm: 25, mat: 'cast', name: 'Turret roof', hidden: true }), IN),
  ...ringPlates('cupola', 'turret', [M26_CUPOLA.at[0], M26_CUPOLA.at[1] - 0.02, M26_CUPOLA.at[2]], M26_CUPOLA.r, 0.33, M26_CUPOLA.h + 0.02, 12, { mm: 76, mat: 'cast', name: "Commander's cupola", hidden: true }, 'y', { mm: 25, name: 'Cupola hatch', hidden: true }),
  ...bent('mantlet', 'gun', M26_MANTLET, 0.67, () => ({ mm: 114, mat: 'cast', name: 'Gun shield', hidden: true }), () => [], { mm: 102, mat: 'cast', name: 'Gun shield edge', hidden: true }),
];

export const m26: GroundDef = {
  kind: 'ground', id: 'm26', era: 'ww2', name: 'M26 Pershing', short: 'M26', nation: 'USA', cls: 'medium', cost: 250,
  blurb: 'The answer to the Panther: a 90 mm gun behind 102 mm of cast front, low and well laid out. Forty-two tonnes on the engine of a Sherman make it slow to get going.',
  tips: [
    'Gun and front are a match for anything here. Ten degrees of depression let you fight over a crest.',
    'It has only as many horses as a Sherman. Choose the position first, then the fight.',
    'Against it: the 76 mm sides, the lower front plate, and the rounds that cover the floor under the turret.',
  ],
  dims: [3.51, 2.78, 6.33], paint: { base: 0x4b4d33, camo: [0x4b4d33, 0x4b4d33], roughness: 0.82, metal: 0.05 },
  crew: [
    crew('driver', 'Driver', 'hull', [0.62, 1, 1.62], [0.52, 1.02, 0.6]),
    crew('radio', 'Assistant driver', 'hull', [-0.62, 1, 1.62], [0.52, 1.02, 0.6]),
    crew('gunner', 'Gunner', 'turret', [-0.44, 0.05, 0.32], [0.44, 1.05, 0.46]),
    crew('commander', 'Commander', 'turret', [-0.44, 0.24, -0.28], [0.44, 1.25, 0.44]),
    crew('loader', 'Loader', 'turret', [0.44, 0.1, -0.12], [0.46, 1.25, 0.52]),
  ],
  modules: [
    mod('engine', 'engine', 'Ford GAF V8', 'hull', [0, 0.98, -1.26], [1, 0.8, 1.16], 110),
    mod('transmission', 'transmission', 'Torqmatic transmission', 'hull', [0, 1, -2.42], [1.1, 0.5, 0.66], 95),
    mod('radiator', 'radiator', 'Radiators and fans', 'hull', [0, 1.05, -1.96], [1.5, 0.7, 0.16], 40),
    mod('fuel_l', 'fuel', 'Left fuel tank', 'hull', [0.79, 0.98, -1.15], [0.42, 0.8, 0.9], 55),
    mod('fuel_r', 'fuel', 'Right fuel tank', 'hull', [-0.79, 0.98, -1.15], [0.42, 0.8, 0.9], 55),
    mod('ammo_ready', 'ammo', 'Ready rack', 'turret', [0.74, 0.3, 0.14], [0.2, 0.32, 0.6], 45, { rounds: 10, order: 2 }),
    mod('ammo_floor_l', 'ammo', 'Left floor racks', 'hull', [0.5, 0.68, 0.36], [0.76, 0.38, 1.4], 60, { rounds: 30, order: 1 }),
    mod('ammo_floor_r', 'ammo', 'Right floor racks', 'hull', [-0.5, 0.68, 0.36], [0.76, 0.38, 1.4], 60, { rounds: 30, order: 0 }),
    mod('breech', 'breech', '90 mm M3 breech', 'gun', [0, 0, -0.66], [0.4, 0.4, 1], 90),
    barrel(0.34, MUZZLE, 0.18, 70),
    mod('traverse', 'traverse', 'Hydraulic traverse', 'turret', [-0.74, 0.24, 0.34], [0.16, 0.22, 0.26], 45),
    mod('elevation', 'elevation', 'Elevation gear', 'turret', [-0.3, 0.22, 0.7], [0.12, 0.26, 0.24], 40),
    mod('optics', 'optics', 'M71C telescope', 'gun', [-0.48, 0.13, 0.1], [0.09, 0.1, 0.4], 20),
    ...tracks(2.794, 0.584, 1.2, 6, 85),
  ],
  plates,
  weapons: [
    cannon('main', '90 mm M3', MUZZLE, [{ shell: M82, count: 32 }, { shell: M71_HE, count: 20 }, { shell: T33, count: 12 }, { shell: M304, count: 6, limited: true }], 7.5, 0.4),
    m1919([0.37, 0.1, 0.42], 5000),
    m2hb([0.12, 1.32, -0.4], 550),
  ],
  massT: 41.9, powerHp: 500, topKmh: 40, reverseKmh: 12, hullTraverseDegS: 27, neutralSteer: false,
  running: { gauge: 2.794, contactLength: 3.85, trackWidth: 0.584, wheelRadius: 0.33, wheelCount: 6, clearance: H.floor },
  turret: { pivot: PIVOT, traverseDegS: 24 },
  gun: { pivot: GUN, elevMin: -10, elevMax: 20, elevDegS: 8, barrelLength: MUZZLE, barrelRadius: 0.075, stabilizer: 'none' },
  optics: { zooms: [3, 5], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 2,
};
