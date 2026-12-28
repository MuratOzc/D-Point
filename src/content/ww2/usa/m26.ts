import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate, ringPlates, type PlateSpec } from '../../blueprint.ts';
import { cannon, m1919, m2hb, M304, M71_HE, M82, T33 } from '../rounds.ts';
import { barrel, bent, both, crew, loftPlates, mod, panel, ringDeck, ringOf, sideName, strips, tracks, turretBase, wall, type Edge, type Section } from '../shape.ts';

export const M26_HULL = { half: 1.07, floor: 0.437, foot: 2.12, edge: 0.84, nose: 2.75, roof: 1.58, brow: 1.98, bulkhead: -0.5, step: -2.2, tail: 1.365, tailZ: -2.97, low: 0.8, lowZ: -2.89, heel: -2.2 };
const H = M26_HULL, L = H.half, SHOULDER = 0.9;
const PIVOT: V3 = [0, H.roof, 0.47], GUN: V3 = [0, 0.39, 1], RING = 0.876, MUZZLE = 3.98;
export const M26_TURRET: Section[] = [
  { y: 0.05, pts: [[0.66, 0.94], [0.84, 0.6], [0.94, 0.25], [0.98, -0.1], [0.95, -0.42], [0.78, -0.7], [0.5, -0.88], [0.2, -0.95]] },
  { y: [0.14, 0.14, 0.14, 0.14, 0.14, 0.15, 0.19, 0.2], pts: [[0.7, 0.91], [0.9, 0.6], [1.04, 0.25], [1.08, -0.1], [1.06, -0.45], [0.93, -0.95], [0.76, -1.24], [0.52, -1.34]] },
  { y: [0.3, 0.3, 0.3, 0.3, 0.3, 0.33, 0.36, 0.36], pts: [[0.7, 0.83], [0.92, 0.58], [1.06, 0.24], [1.1, -0.1], [1.08, -0.45], [0.96, -1.0], [0.79, -1.31], [0.55, -1.42]] },
  { y: 0.68, pts: [[0.69, 0.74], [0.91, 0.54], [1.05, 0.22], [1.09, -0.1], [1.07, -0.45], [0.94, -1.0], [0.77, -1.3], [0.53, -1.42]] },
  { y: [0.87, 0.92, 0.95, 0.96, 0.95, 0.91, 0.86, 0.84], pts: [[0.64, 0.68], [0.85, 0.48], [0.98, 0.18], [1.02, -0.12], [1.0, -0.45], [0.86, -0.97], [0.69, -1.23], [0.47, -1.35]] },
];
export const M26_MANTLET: [number, number][] = [[-0.33, 0.02], [-0.32, 0.15], [-0.21, 0.28], [0, 0.33], [0.2, 0.3], [0.33, 0.19], [0.385, 0.02]];
export const M26_CUPOLA = { at: [-0.57, 0.97, -0.36] as V3, r: 0.44, h: 0.2 };
/** Left half of the tail seen from above, from the engine side to the corner of the rear plate. */
export const M26_FLANK: [number, number][] = [[L, H.step], [1.0, -2.56], [0.9, -2.78], [0.75, H.tailZ]];
const h = 8, rings = M26_TURRET.map(ringOf), IN: V3 = [0, 0.45, -0.3];
const e = (y: number, o: number, w = L): Edge => ({ y, o, lo: -w, hi: w });
const under = (z: number) => H.floor + ((H.heel - z) / (H.heel - H.lowZ)) * (H.low - H.floor), top = (z: number) => H.roof + ((H.step - z) / (H.step - H.tailZ)) * (H.tail - H.roof);
const deck = M26_FLANK.map(([x, z]): V3 => [x, top(z), z]), keel = M26_FLANK.map(([x, z], i): V3 => [x, under(z + (i ? 0.08 : 0)), z + (i ? 0.08 : 0)]);
const inner: V3[] = [[L, H.roof, 1.25], [SHOULDER, H.roof, 1.42], [SHOULDER, H.roof, H.brow], [SHOULDER, H.edge, H.nose], [SHOULDER, H.floor, H.foot]];
const outer: V3[] = [[L, H.roof, 1.25], [L, 1.545, 1.6], [L, 1.46, 1.93], [L, 0.8, 2.68], [L, H.floor, H.foot]];
const mirror = (p: V3[]): V3[] => p.map(([x, y, z]) => [-x, y, z]);

function between(id: string, a: V3[], b: V3[], spec: (i: number) => PlateSpec): ArmorPlate[] {
  const same = (p: V3, q: V3) => p.every((v, i) => Math.abs(v - q[i]!) < 1e-6);
  return a.slice(0, -1).flatMap((p, i) => [[p, a[i + 1]!, b[i + 1]!], [p, b[i + 1]!, b[i]!]].filter(([u, v, w]) => !same(u!, v!) && !same(v!, w!) && !same(w!, u!)).map((t, k) => plate(`${id}_${i}${k ? 'b' : ''}`, 'hull', t, spec(i))));
}
const cast = (mm: number, name: string): PlateSpec => ({ mm, mat: 'cast', name, hidden: true });

const plates = [
  ...panel('Lower front plate', 'hull', 'x', e(H.floor, H.foot, SHOULDER), e(H.edge, H.nose, SHOULDER), cast(76, 'Lower front plate')),
  ...panel('Glacis', 'hull', 'x', e(H.edge, H.nose, SHOULDER), e(H.roof, H.brow, SHOULDER), cast(102, 'Glacis'), [
    { id: 'bow_mg', name: 'Bow MG ball', mm: 90, mat: 'cast', lo: -0.9, hi: -0.61, v0: 0.3, v1: 0.66, hidden: true },
  ]),
  ...[1, -1].flatMap((k) => between(k > 0 ? 'shoulder_l' : 'shoulder_r', k > 0 ? inner : mirror(inner), k > 0 ? outer : mirror(outer), (i) => (i < 2 ? cast(22, 'Hull roof') : i === 2 ? cast(102, 'Glacis') : cast(76, 'Lower front plate')))),
  ...both([
    plate('side_front', 'hull', [...outer.slice().reverse(), [L, H.roof, H.bulkhead], [L, H.floor, H.bulkhead]], { mm: 76, mat: 'cast', name: 'Left hull side' }),
    plate('side_rear', 'hull', [[L, H.floor, H.bulkhead], [L, H.roof, H.bulkhead], [L, H.roof, H.step], [L, H.floor, H.heel]], { mm: 51, name: 'Left engine side' }),
    plate('deck_side', 'hull', [[0.75, H.roof, H.step], ...deck], { mm: 22, name: 'Rear deck' }),
  ]),
  ...[1, -1].flatMap((k) => between(k > 0 ? 'flank_l' : 'flank_r', k > 0 ? deck : mirror(deck), k > 0 ? keel : mirror(keel), () => ({ mm: 51, mat: 'cast', name: `${k > 0 ? 'Left' : 'Right'} tail side`, hidden: true }))),
  ...panel('Upper rear plate', 'hull', 'x', e(H.low, H.lowZ, 0.75), e(H.tail, H.tailZ, 0.75), { mm: 51 }),
  plate('lower_rear', 'hull', [...keel, ...mirror(keel).reverse()], { mm: 19, name: 'Lower rear plate' }),
  ...panel('Hull roof', 'hull', 'x', e(H.roof, 1.42, SHOULDER), e(H.roof, H.brow, SHOULDER), cast(22, 'Hull roof'), [
    { id: 'driver_hatch', name: "Driver's hatch", mm: 22, ke: 0.95, lo: 0.4, hi: 0.88, v0: 0.08, v1: 0.92, hidden: true },
    { id: 'codriver_hatch', name: "Assistant driver's hatch", mm: 22, ke: 0.95, lo: -0.88, hi: -0.4, v0: 0.08, v1: 0.92, hidden: true },
  ]),
  ...ringDeck('ring_deck', 'hull', H.roof, [[SHOULDER, 1.42], [L, 1.25], [L, H.bulkhead], [-L, H.bulkhead], [-L, 1.25], [-SHOULDER, 1.42]], [0, PIVOT[2]], RING, { mm: 22, name: 'Hull roof' }),
  ...panel('Engine deck', 'hull', 'x', e(H.roof, H.step), e(H.roof, H.bulkhead), { mm: 22 }, [
    { id: 'grille_l', name: 'Left engine grille doors', mm: 10, mat: 'structural', ke: 8, lo: 0.4, hi: 1.0, v0: 0.33, v1: 0.95 },
    { id: 'grille_r', name: 'Right engine grille doors', mm: 10, mat: 'structural', ke: 8, lo: -1.0, hi: -0.4, v0: 0.33, v1: 0.95 },
  ]),
  ...panel('Rear deck', 'hull', 'x', e(H.tail, H.tailZ, 0.75), e(H.roof, H.step, 0.75), { mm: 22 }, [
    { id: 'outlet_l', name: 'Left air outlet', mm: 10, mat: 'structural', ke: 8, lo: 0.08, hi: 0.72, v0: 0.05, v1: 0.95 },
    { id: 'outlet_r', name: 'Right air outlet', mm: 10, mat: 'structural', ke: 8, lo: -0.72, hi: -0.08, v0: 0.05, v1: 0.95 },
  ]),
  ...panel('Forward floor', 'hull', 'x', e(H.floor, 0.2), e(H.floor, H.foot), { mm: 25 }),
  ...panel('Rear floor', 'hull', 'x', e(H.floor, H.heel), e(H.floor, 0.2), { mm: 13 }),

  ...turretBase(RING, 0.05, rings[0], { mm: 76, mat: 'cast' }, { mm: 25, mat: 'cast', hidden: true }),
  ...loftPlates('turret', 'turret', rings, (seg, lvl) => {
    const { side, k } = wall(seg, h);
    if (side === 'front' || k === 0) return { mm: 102, mat: 'cast', name: 'Turret front', hidden: true };
    if (side === 'rear' || k >= 6) return { mm: 76, mat: 'cast', name: 'Turret bustle', hidden: true };
    return { mm: lvl === 3 ? 64 : 76, mat: 'cast', name: sideName(side, 'turret side'), hidden: true };
  }, IN),
  ...strips('turret_roof', 'turret', rings[4]!.slice(0, h), () => ({ mm: 25, mat: 'cast', name: 'Turret roof', hidden: true }), IN),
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
    mod('breech', 'breech', '90 mm M3 breech', 'gun', [0, 0, -0.75], [0.4, 0.4, 0.92], 90),
    barrel(0.34, MUZZLE, 0.18, 70),
    mod('traverse', 'traverse', 'Hydraulic traverse', 'turret', [-0.74, 0.24, 0.34], [0.16, 0.22, 0.26], 45),
    mod('elevation', 'elevation', 'Elevation gear', 'turret', [-0.3, 0.22, 0.7], [0.12, 0.26, 0.24], 40),
    mod('optics', 'optics', 'M71C telescope', 'gun', [-0.4, 0.21, 0.02], [0.09, 0.1, 0.4], 20),
    ...tracks(2.794, 0.584, 1.2, 6, 85),
  ],
  plates,
  weapons: [
    cannon('main', '90 mm M3', MUZZLE, [{ shell: M82, count: 32 }, { shell: M71_HE, count: 20 }, { shell: T33, count: 12 }, { shell: M304, count: 6, limited: true }], 7.5, 0.4),
    m1919([0.49, 0.19, 0.4], 5000),
    m2hb([0, 1.36, -0.4], 550),
  ],
  massT: 41.9, powerHp: 500, topKmh: 40, reverseKmh: 12, hullTraverseDegS: 27, neutralSteer: false,
  running: { gauge: 2.794, contactLength: 3.9, trackWidth: 0.584, wheelRadius: 0.33, wheelCount: 6, clearance: H.floor },
  turret: { pivot: PIVOT, traverseDegS: 24 },
  gun: { pivot: GUN, elevMin: -10, elevMax: 20, elevDegS: 8, barrelLength: MUZZLE, barrelRadius: 0.075, stabilizer: 'none' },
  optics: { zooms: [3, 5], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 2,
};
