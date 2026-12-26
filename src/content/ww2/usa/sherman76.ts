import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate, ringPlates } from '../../blueprint.ts';
import { cannon, M42A1, M62, M79, M93, m1919, m2hb } from '../rounds.ts';
import { barrel, bent, both, crew, loftPlates, mod, panel, ringDeck, ringOf, sideName, strips, tracks, turretBase, wall, type Section } from '../shape.ts';

const PIVOT: V3 = [0, 1.92, 0.2], GUN: V3 = [0, 0.42, 0.86], RING = 0.876, MUZZLE = 3.35;
export const M4_NOSE: [number, number][] = [[0.43, 2.4], [0.5, 2.68], [0.66, 2.9], [0.86, 2.95], [1.02, 2.86], [1.1, 2.68]];
export const M4_TURRET: Section[] = [
  { y: 0.12, pts: [[0.44, 1], [0.76, 0.74], [0.95, 0.25], [0.96, -0.35], [0.88, -0.92], [0.7, -1.38], [0.36, -1.62]] },
  { y: [0.3, 0.3, 0.3, 0.3, 0.32, 0.34, 0.36], pts: [[0.47, 1.05], [0.81, 0.78], [1.01, 0.26], [1.02, -0.36], [0.94, -0.96], [0.75, -1.45], [0.4, -1.71]] },
  { y: [0.62, 0.62, 0.63, 0.63, 0.63, 0.62, 0.62], pts: [[0.44, 0.94], [0.74, 0.7], [0.94, 0.24], [0.95, -0.36], [0.87, -0.94], [0.69, -1.42], [0.37, -1.66]] },
  { y: [0.76, 0.78, 0.82, 0.83, 0.82, 0.79, 0.76], pts: [[0.36, 0.72], [0.56, 0.55], [0.74, 0.18], [0.76, -0.36], [0.68, -0.88], [0.52, -1.28], [0.28, -1.48]] },
];
export const M4_MANTLET: [number, number][] = [[-0.3, 0.12], [-0.3, 0.3], [-0.2, 0.36], [0.2, 0.36], [0.3, 0.3], [0.3, 0.12]];
const h = 7, rings = M4_TURRET.map(ringOf), IN: V3 = [0, 0.45, -0.2], W = 1.31, L = 0.8;
const NOSE_MM = [51, 64, 108, 108, 76];

const plates = [
  ...panel('Upper front plate', 'hull', 'x', { y: 1.1, o: 2.68, lo: -W, hi: W }, { y: 1.92, o: 1.8, lo: -W, hi: W }, { mm: 63.5 }, [
    { id: 'bow_mg', name: 'Bow MG ball', mm: 51, mat: 'cast', lo: -0.72, hi: -0.38, v0: 0.36, v1: 0.72 },
  ]),
  ...bent('nose', 'hull', M4_NOSE, 0.98, (i) => ({ mm: NOSE_MM[i], mat: 'cast', name: 'Differential housing', hidden: true }), () => [], { mm: 51, mat: 'cast', name: 'Final drive housing', hidden: true }),
  ...both([
    plate('drive_rear', 'hull', [[L, 0.43, 2.4], [0.98, 0.43, 2.4], [0.98, 1.1, 2.68], [L, 1.1, 2.68]], { mm: 51, mat: 'cast', name: 'Final drive housing', hidden: true }, [0.9, 0.9, 2.9]),
    plate('upper_side', 'hull', [[W, 1.1, 2.68], [W, 1.92, 1.8], [W, 1.92, -0.75], [W, 1.76, -2.95], [W, 1.1, -2.84]], { mm: 38, name: 'Left hull side' }),
    plate('lower_side', 'hull', [[L, 0.43, 2.4], [L, 1.1, 2.68], [L, 1.1, -2.84], [L, 0.43, -2.7]], { mm: 38, name: 'Left lower side' }),
    plate('sponson_floor', 'hull', [[L, 1.1, 2.68], [W, 1.1, 2.68], [W, 1.1, -2.84], [L, 1.1, -2.84]], { mm: 13, name: 'Left sponson floor' }, [1, 1.5, 0]),
  ]),
  ...panel('Upper rear plate', 'hull', 'x', { y: 1.1, o: -2.84, lo: -W, hi: W }, { y: 1.76, o: -2.95, lo: -W, hi: W }, { mm: 38 }),
  ...panel('Lower rear plate', 'hull', 'x', { y: 0.43, o: -2.7, lo: -L, hi: L }, { y: 1.1, o: -2.84, lo: -L, hi: L }, { mm: 38 }),
  ...panel('Hull roof', 'hull', 'x', { y: 1.92, o: 1.12, lo: -W, hi: W }, { y: 1.92, o: 1.8, lo: -W, hi: W }, { mm: 19 }, [
    { id: 'driver_hatch', name: "Driver's hatch", mm: 13, lo: 0.36, hi: 1, v0: 0.06, v1: 0.94 },
    { id: 'codriver_hatch', name: "Assistant driver's hatch", mm: 13, lo: -1, hi: -0.36, v0: 0.06, v1: 0.94 },
  ]),
  ...ringDeck('ring_deck', 'hull', 1.92, [[W, 1.12], [W, -0.75], [-W, -0.75], [-W, 1.12]], [0, PIVOT[2]], RING, { mm: 19, name: 'Hull roof' }),
  ...panel('Engine deck', 'hull', 'x', { y: 1.92, o: -0.75, lo: -W, hi: W }, { y: 1.76, o: -2.95, lo: -W, hi: W }, { mm: 13 }, [
    { id: 'engine_doors', name: 'Engine grille doors', mm: 8, mat: 'structural', ke: 6.4, lo: -0.86, hi: 0.86, v0: 0.2, v1: 0.82 },
  ]),
  ...panel('Forward floor', 'hull', 'x', { y: 0.43, o: 0, lo: -L, hi: L }, { y: 0.43, o: 2.4, lo: -L, hi: L }, { mm: 25 }),
  ...panel('Rear floor', 'hull', 'x', { y: 0.43, o: -2.7, lo: -L, hi: L }, { y: 0.43, o: 0, lo: -L, hi: L }, { mm: 13 }),

  ...turretBase(RING, 0.12, rings[0], { mm: 63.5, mat: 'cast' }, { mm: 25, mat: 'cast', hidden: true }),
  ...loftPlates('turret', 'turret', rings, (seg, lvl) => {
    const { side, k } = wall(seg, h);
    if (side === 'front') return { mm: 38, mat: 'cast', name: 'Gun aperture', hidden: true };
    if (side === 'rear' || k === 5) return { mm: 63.5, mat: 'cast', name: 'Turret bustle', hidden: true };
    if (k === 0) return { mm: 76, mat: 'cast', name: 'Turret front', hidden: true };
    return { mm: lvl === 2 ? 51 : 63.5, mat: 'cast', name: sideName(side, 'turret side'), hidden: true };
  }, IN),
  ...strips('turret_roof', 'turret', rings[3]!.slice(0, h), () => ({ mm: 25, mat: 'cast', name: 'Turret roof', hidden: true }), IN),
  ...ringPlates('cupola', 'turret', [-0.4, 0.8, -0.32], 0.4, 0.34, 0.19, 12, { mm: 60, mat: 'cast', name: "Commander's cupola", hidden: true }, 'y', { mm: 25, name: 'Cupola hatch', hidden: true }),
  ...bent('mantlet', 'gun', M4_MANTLET, 0.55, (i) => ({ mm: i === 2 ? 89 : 76, mat: 'cast', name: 'Gun shield', hidden: true }), () => [], { mm: 64, mat: 'cast', name: 'Gun shield edge', hidden: true }),
];

export const sherman76: GroundDef = {
  kind: 'ground', id: 'sherman76', era: 'ww2', name: 'M4A3(76)W HVSS Sherman', short: 'M4A3(76)W', nation: 'USA', cls: 'medium', cost: 155,
  blurb: 'The late Sherman: long 76 mm gun, vertically stabilised, with wet ammunition stowage in the floor and wide HVSS tracks. A forgiving all-rounder that shoots well on the move.',
  tips: [
    'Ten degrees of gun depression and a stabiliser: crest a ridge, fire, roll back.',
    'HVAP cracks heavy fronts inside 800 m, but you only carry a few. Save it for the Tiger and Panther.',
    'Against it: the flat 38 mm sides are thin, and the transmission sits right behind the rounded nose.',
  ],
  dims: [3, 2.97, 6.27], paint: { base: 0x4b4d33, camo: [0x4b4d33, 0x4b4d33], roughness: 0.82, metal: 0.05 },
  crew: [
    crew('driver', 'Driver', 'hull', [0.5, 1.32, 1.45], [0.52, 1.05, 0.6]),
    crew('radio', 'Assistant driver', 'hull', [-0.5, 1.32, 1.45], [0.52, 1.05, 0.6]),
    crew('gunner', 'Gunner', 'turret', [-0.44, 0.06, 0.31], [0.46, 1, 0.46]),
    crew('commander', 'Commander', 'turret', [-0.42, 0.28, -0.32], [0.46, 1.25, 0.46]),
    crew('loader', 'Loader', 'turret', [0.46, 0.08, 0], [0.46, 1.25, 0.5]),
  ],
  modules: [
    mod('engine', 'engine', 'Ford GAA V8', 'hull', [0, 1.05, -1.55], [1, 0.95, 1.35], 110),
    mod('transmission', 'transmission', 'Transmission and final drives', 'hull', [0, 0.8, 2.2], [1.4, 0.5, 0.7], 100),
    mod('radiator', 'radiator', 'Radiators', 'hull', [0, 1.15, -2.45], [1.3, 0.7, 0.25], 40),
    mod('fuel_l', 'fuel', 'Left fuel tank', 'hull', [1.05, 1.42, -1.4], [0.42, 0.5, 1.2], 55),
    mod('fuel_r', 'fuel', 'Right fuel tank', 'hull', [-1.05, 1.42, -1.4], [0.42, 0.5, 1.2], 55),
    mod('ammo_ready', 'ammo', 'Ready rounds', 'turret', [0.4, -0.95, 0.36], [0.28, 0.55, 0.3], 45, { rounds: 6, order: 3 }),
    mod('ammo_floor_l', 'ammo', 'Left wet rack', 'hull', [0.4, 0.64, 0.4], [0.62, 0.34, 1.4], 90, { rounds: 35, order: 2 }),
    mod('ammo_floor_r', 'ammo', 'Right wet rack', 'hull', [-0.4, 0.64, 0.4], [0.62, 0.34, 1.4], 90, { rounds: 30, order: 1 }),
    mod('breech', 'breech', 'M1A2 breech', 'gun', [0, 0, -0.45], [0.34, 0.36, 0.95], 80),
    barrel(0.36, MUZZLE, 0.16),
    mod('traverse', 'traverse', 'Oilgear traverse', 'turret', [-0.74, 0.26, 0.24], [0.18, 0.2, 0.3], 45),
    mod('elevation', 'elevation', 'Elevation gear and gyro', 'turret', [-0.23, 0.24, 0.62], [0.12, 0.24, 0.26], 40),
    mod('optics', 'optics', 'M71D telescope', 'gun', [-0.3, 0.04, 0.1], [0.09, 0.1, 0.4], 20),
    ...tracks(2.26, 0.584, 1.02, 5.7, 75),
  ],
  plates,
  weapons: [
    cannon('main', '76 mm M1A2', MUZZLE, [{ shell: M62, count: 36 }, { shell: M42A1, count: 20 }, { shell: M79, count: 9 }, { shell: M93, count: 6, limited: true }], 5.4, 0.5),
    m1919([0.26, 0.02, 0.48], 6250),
    m2hb([0.1, 0.92, -0.35], 600),
  ],
  massT: 33.7, powerHp: 500, topKmh: 42, reverseKmh: 6, hullTraverseDegS: 32, neutralSteer: false,
  running: { gauge: 2.26, contactLength: 3.84, trackWidth: 0.584, wheelRadius: 0.26, wheelCount: 6, clearance: 0.43 },
  turret: { pivot: PIVOT, traverseDegS: 24 },
  gun: { pivot: GUN, elevMin: -10, elevMax: 25, elevDegS: 8, barrelLength: MUZZLE, barrelRadius: 0.068, stabilizer: 'vertical' },
  optics: { zooms: [3, 5], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 2,
};
