import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate, ringPlates } from '../../blueprint.ts';
import { cannon, M42A1, M62, M79, M93, m1919, m2hb } from '../rounds.ts';
import { barrel, bent, both, crew, loftPlates, mod, panel, ringDeck, ringOf, sideName, strips, tracks, turretBase, wall, type Section } from '../shape.ts';

const PIVOT: V3 = [0, 1.92, 0.2], GUN: V3 = [0, 0.42, 0.5], RING = 0.876, MUZZLE = 3.71;
export const M4_NOSE: [number, number][] = [[0.43, 2.2], [0.48, 2.46], [0.62, 2.68], [0.82, 2.78], [1.0, 2.73], [1.18, 2.46], [1.32, 2.14]];
export const M4_TURRET: Section[] = [
  { y: 0.07, pts: [[0.5, 0.91], [0.81, 0.56], [1, 0], [1.035, -0.36], [0.87, -0.84], [0.6, -1.12], [0.3, -1.22]] },
  { y: [0.3, 0.32, 0.36, 0.38, 0.41, 0.42, 0.42], pts: [[0.51, 0.81], [0.8, 0.51], [0.99, 0], [1.02, -0.36], [0.96, -0.87], [0.74, -1.41], [0.37, -1.63]] },
  { y: [0.57, 0.67, 0.78, 0.8, 0.8, 0.79, 0.78], pts: [[0.49, 0.78], [0.76, 0.48], [0.94, -0.02], [0.965, -0.36], [0.9, -0.84], [0.68, -1.34], [0.34, -1.56]] },
  { y: [0.62, 0.74, 0.845, 0.86, 0.855, 0.845, 0.835], pts: [[0.46, 0.72], [0.72, 0.42], [0.91, -0.03], [0.93, -0.36], [0.86, -0.82], [0.65, -1.31], [0.32, -1.52]] },
];
export const M4_MANTLET: [number, number][] = [[-0.225, 0.2], [-0.215, 0.36], [-0.16, 0.41], [0.21, 0.415], [0.27, 0.36], [0.28, 0.2]];
export const M4_GLACIS = { y: 1.25, z: 2.22, top: 1.92, lean: 1.045 };
export const M4_TAIL = { half: 0.86, from: -0.75, z: -2.83, y: 1.66, edge: 1.51, foot: -2.96 };
const h = 7, rings = M4_TURRET.map(ringOf), IN: V3 = [0, 0.45, -0.2], W = 1.31, L = 0.82;
const { half: H, from: Z0, z: Z1 } = M4_TAIL, FRONT = 1.52, REAR = -2.6;
const NOSE_MM = [51, 64, 108, 108, 108, 76];

const plates = [
  ...panel('Upper front plate', 'hull', 'x', { y: 1.25, o: 2.22, lo: -W, hi: W }, { y: 1.92, o: FRONT, lo: -W, hi: W }, { mm: 63.5 }, [
    { id: 'bow_mg', name: 'Bow MG ball', mm: 51, mat: 'cast', lo: -0.66, hi: -0.32, v0: 0.25, v1: 0.6 },
  ]),
  ...bent('nose', 'hull', M4_NOSE, L, (i) => ({ mm: NOSE_MM[i], mat: 'cast', name: 'Differential housing', hidden: true }), () => [], { mm: 51, mat: 'cast', name: 'Final drive housing', hidden: true }),
  ...both([
    plate('upper_side', 'hull', [[W, 1.25, 2.22], [W, 1.92, FRONT], [W, 1.92, 0.42], [W, M4_TAIL.edge, Z1], [W, 1.25, M4_TAIL.foot]], { mm: 38, name: 'Left hull side' }),
    plate('lower_side', 'hull', [[L, 0.43, 2.2], [L, 1.25, 2.22], [L, 1.25, REAR], [L, 0.43, REAR]], { mm: 38, name: 'Left lower side' }),
    plate('sponson_floor', 'hull', [[L, 1.25, 2.22], [W, 1.25, 2.22], [W, 1.25, M4_TAIL.foot], [L, 1.25, M4_TAIL.foot]], { mm: 13, name: 'Left sponson floor' }, [1, 1.5, 0]),
    plate('deck_side', 'hull', [[W, 1.92, 0.42], [H, 1.92, Z0], [W, M4_TAIL.edge, Z1]], { mm: 13, name: 'Engine deck side' }, [0, 1, -1]),
    plate('deck_corner', 'hull', [[H, 1.92, Z0], [H, M4_TAIL.y, Z1], [W, M4_TAIL.edge, Z1]], { mm: 13, name: 'Engine deck side' }, [0, 1, -1]),
  ]),
  plate('rear_upper', 'hull', [[-W, 1.25, M4_TAIL.foot], [W, 1.25, M4_TAIL.foot], [W, M4_TAIL.edge, Z1], [-W, M4_TAIL.edge, Z1]], { mm: 38, name: 'Upper rear plate' }, [0, 1.3, 0]),
  plate('rear_crown', 'hull', [[-W, M4_TAIL.edge, Z1], [W, M4_TAIL.edge, Z1], [H, M4_TAIL.y, Z1], [-H, M4_TAIL.y, Z1]], { mm: 38, name: 'Upper rear plate' }, [0, 1.3, 0]),
  ...panel('Rear apron', 'hull', 'x', { y: 1, o: -3.04, lo: -L, hi: L }, { y: 1.25, o: M4_TAIL.foot, lo: -L, hi: L }, { mm: 38, mat: 'spaced' }),
  ...panel('Rear overhang floor', 'hull', 'x', { y: 1.25, o: M4_TAIL.foot, lo: -L, hi: L }, { y: 1.25, o: REAR, lo: -L, hi: L }, { mm: 13 }, [], [0, 1.5, -2.7]),
  ...panel('Lower rear plate', 'hull', 'x', { y: 0.43, o: REAR, lo: -L, hi: L }, { y: 1.25, o: REAR, lo: -L, hi: L }, { mm: 38 }),
  ...panel('Hull roof', 'hull', 'x', { y: 1.92, o: 1.1, lo: -W, hi: W }, { y: 1.92, o: FRONT, lo: -W, hi: W }, { mm: 19 }, [
    { id: 'driver_hatch', name: "Driver's hatch", mm: 13, lo: 0.2, hi: 0.8, v0: 0.06, v1: 0.94 },
    { id: 'codriver_hatch', name: "Assistant driver's hatch", mm: 13, lo: -0.8, hi: -0.2, v0: 0.06, v1: 0.94 },
  ]),
  ...ringDeck('ring_deck', 'hull', 1.92, [[W, 1.1], [W, 0.42], [H, Z0], [-H, Z0], [-W, 0.42], [-W, 1.1]], [0, PIVOT[2]], RING, { mm: 19, name: 'Hull roof' }),
  ...panel('Engine deck', 'hull', 'x', { y: 1.92, o: Z0, lo: -H, hi: H }, { y: M4_TAIL.y, o: Z1, lo: -H, hi: H }, { mm: 13 }, [
    { id: 'engine_doors', name: 'Engine grille doors', mm: 8, mat: 'structural', ke: 6.4, lo: -0.75, hi: 0.75, v0: 0.375, v1: 0.715 },
  ]),
  ...panel('Forward floor', 'hull', 'x', { y: 0.43, o: 0, lo: -L, hi: L }, { y: 0.43, o: 2.2, lo: -L, hi: L }, { mm: 25 }),
  ...panel('Rear floor', 'hull', 'x', { y: 0.43, o: REAR, lo: -L, hi: L }, { y: 0.43, o: 0, lo: -L, hi: L }, { mm: 13 }),

  ...turretBase(RING, 0.07, rings[0], { mm: 63.5, mat: 'cast' }, { mm: 25, mat: 'cast', hidden: true }),
  ...loftPlates('turret', 'turret', rings, (seg, lvl) => {
    const { side, k } = wall(seg, h);
    if (side === 'front') return { mm: 38, mat: 'cast', name: 'Gun aperture', hidden: true };
    if (side === 'rear' || k === 5) return { mm: 63.5, mat: 'cast', name: 'Turret bustle', hidden: true };
    if (k === 0) return { mm: 76, mat: 'cast', name: 'Turret front', hidden: true };
    return { mm: lvl === 2 ? 51 : 63.5, mat: 'cast', name: sideName(side, 'turret side'), hidden: true };
  }, IN),
  ...strips('turret_roof', 'turret', rings[3]!.slice(0, h), () => ({ mm: 25, mat: 'cast', name: 'Turret roof', hidden: true }), IN),
  ...ringPlates('cupola', 'turret', [-0.435, 0.84, -0.49], 0.42, 0.33, 0.17, 12, { mm: 60, mat: 'cast', name: "Commander's cupola", hidden: true }, 'y', { mm: 25, name: 'Cupola hatch', hidden: true }),
  ...bent('mantlet', 'gun', M4_MANTLET, 0.625, (i) => ({ mm: i === 2 ? 89 : 76, mat: 'cast', name: 'Gun shield', hidden: true }), () => [], { mm: 64, mat: 'cast', name: 'Gun shield edge', hidden: true }),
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
    crew('driver', 'Driver', 'hull', [0.5, 1.32, 1.2], [0.52, 1.05, 0.6]),
    crew('radio', 'Assistant driver', 'hull', [-0.5, 1.32, 1.2], [0.52, 1.05, 0.6]),
    crew('gunner', 'Gunner', 'turret', [-0.44, 0.06, 0.31], [0.46, 1, 0.46]),
    crew('commander', 'Commander', 'turret', [-0.42, 0.19, -0.33], [0.46, 1.25, 0.46]),
    crew('loader', 'Loader', 'turret', [0.46, 0.08, 0], [0.46, 1.25, 0.5]),
  ],
  modules: [
    mod('engine', 'engine', 'Ford GAA V8', 'hull', [0, 1.05, -1.55], [1, 0.95, 1.35], 110),
    mod('transmission', 'transmission', 'Transmission and final drives', 'hull', [0, 0.8, 2.1], [1.4, 0.5, 0.7], 100),
    mod('radiator', 'radiator', 'Radiators', 'hull', [0, 1.15, -2.45], [1.3, 0.7, 0.25], 40),
    mod('fuel_l', 'fuel', 'Left fuel tank', 'hull', [1.05, 1.43, -1.4], [0.42, 0.34, 1.2], 55),
    mod('fuel_r', 'fuel', 'Right fuel tank', 'hull', [-1.05, 1.43, -1.4], [0.42, 0.34, 1.2], 55),
    mod('ammo_ready', 'ammo', 'Ready rounds', 'turret', [0.4, -0.95, 0.36], [0.28, 0.55, 0.3], 45, { rounds: 6, order: 3 }),
    mod('ammo_floor_l', 'ammo', 'Left wet rack', 'hull', [0.4, 0.64, 0.4], [0.62, 0.34, 1.4], 90, { rounds: 35, order: 2 }),
    mod('ammo_floor_r', 'ammo', 'Right wet rack', 'hull', [-0.4, 0.64, 0.4], [0.62, 0.34, 1.4], 90, { rounds: 30, order: 1 }),
    mod('breech', 'breech', 'M1A2 breech', 'gun', [0, 0, -0.3], [0.34, 0.36, 0.95], 80),
    barrel(0.42, MUZZLE, 0.16),
    mod('traverse', 'traverse', 'Oilgear traverse', 'turret', [-0.74, 0.26, 0.24], [0.18, 0.2, 0.3], 45),
    mod('elevation', 'elevation', 'Elevation gear and gyro', 'turret', [-0.23, 0.24, 0.62], [0.12, 0.24, 0.26], 40),
    mod('optics', 'optics', 'M71D telescope', 'gun', [-0.36, 0.15, 0.18], [0.09, 0.1, 0.4], 20),
    ...tracks(2.26, 0.584, 1.1, 5.6, 75, -0.06),
  ],
  plates,
  weapons: [
    cannon('main', '76 mm M1A2', MUZZLE, [{ shell: M62, count: 36 }, { shell: M42A1, count: 20 }, { shell: M79, count: 9 }, { shell: M93, count: 6, limited: true }], 5.4, 0.5),
    m1919([0.38, 0.09, 0.44], 6250),
    m2hb([0, 1.44, -0.05], 600),
  ],
  massT: 33.7, powerHp: 500, topKmh: 42, reverseKmh: 6, hullTraverseDegS: 32, neutralSteer: false,
  running: { gauge: 2.26, contactLength: 3.84, trackWidth: 0.584, wheelRadius: 0.26, wheelCount: 6, clearance: 0.43 },
  turret: { pivot: PIVOT, traverseDegS: 24 },
  gun: { pivot: GUN, elevMin: -10, elevMax: 25, elevDegS: 8, barrelLength: MUZZLE, barrelRadius: 0.068, stabilizer: 'vertical' },
  optics: { zooms: [3, 5], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 2,
};
