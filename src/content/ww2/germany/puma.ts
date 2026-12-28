import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { ShellDef } from '../../../core/types/weapons.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate, ringPlates, type PlateSpec } from '../../blueprint.ts';
import { cannon, mg34 } from '../rounds.ts';
import { barrel, both, crew, loftPlates, mod, panel, ringDeck, ringOf, sideName, strips, turretBase, wall, type Edge, type Section } from '../shape.ts';

const PIVOT: V3 = [0, 1.745, 0.66], GUN: V3 = [0, 0.29, 0.62], RING = 0.72, MUZZLE = 2.56;
export const PUMA_AXLES = [2, 0.7, -0.7, -2], PUMA_WHEEL = { r: 0.525, w: 0.27 };
export const PUMA_FRAMES: [top: V3, fold: V3, low: V3, floor: V3][] = [
  [[0.57, 1.32, 2.58], [0.65, 1.07, 2.87], [0.52, 0.78, 2.7], [0.2, 0.42, 2.45]],
  [[0.64, 1.515, 1.95], [0.8, 1.3, 1.9], [0.62, 0.8, 1.9], [0.3, 0.38, 1.9]],
  [[0.6, 1.745, 1.8], [0.82, 1.33, 1.75], [0.63, 0.8, 1.75], [0.3, 0.38, 1.75]],
  [[0.84, 1.745, 0.72], [0.95, 1.5, 0.72], [0.66, 0.8, 0.72], [0.3, 0.38, 0.72]],
  [[0.68, 1.745, -0.36], [0.82, 1.39, -0.36], [0.62, 0.8, -0.36], [0.3, 0.38, -0.36]],
  [[0.7, 1.555, -0.46], [0.81, 1.38, -0.46], [0.62, 0.8, -0.46], [0.3, 0.38, -0.46]],
  [[0.48, 1.49, -2.7], [0.7, 1.14, -2.844], [0.46, 0.75, -2.72], [0.2, 0.42, -2.5]],
];
export const PUMA_TAIL: V3 = [0.65, 1.04, -2.885];
export const PUMA_TURRET: Section[] = [
  { y: 0.03, pts: [[0.51, 0.87], [0.72, 0.5], [0.82, 0.12], [0.8, -0.28], [0.7, -0.62], [0.54, -0.93]] },
  { y: 0.53, pts: [[0.41, 0.66], [0.53, 0.4], [0.585, 0.1], [0.57, -0.2], [0.5, -0.46], [0.4, -0.7]] },
];
export const PUMA_MANTLET: [r: number, z: number][] = [[0.25, 0.11], [0.235, 0.21], [0.13, 0.41], [0.095, 0.71]];
export const PUMA_FENDER_X = 1.155;
export const PUMA_FENDER: [z: number, y: number][] = [[2.64, 0.87], [2.34, 1.19], [1.72, 1.34], [0.76, 1.54], [-0.44, 1.42], [-2.24, 1.25], [-2.66, 0.87]];
export const PUMA_FENDER_LOW = 1.115;
export const PUMA_BOXES: { top: [number, number]; low: [number, number] }[] = [{ top: [1.73, 0.98], low: [1.484, 1.22] }, { top: [-0.98, -1.74], low: [-1.22, -1.48] }];
export const PUMA_BOX_LOW = 0.857;

const IN: V3 = [0, 0.95, 0.2], T_IN: V3 = [0, 0.25, 0], h = 6, turret = PUMA_TURRET.map(ringOf);
const hoop = ([top, fold, low, floor]: (typeof PUMA_FRAMES)[number]): V3[] => { const l = [top, fold, low, floor]; return [...l, ...[...l].reverse().map((p): V3 => [-p[0], p[1], p[2]])]; };
const flip = ([x, y, z]: V3): V3 => [-x, y, z];
const hoops = PUMA_FRAMES.map(hoop), F = PUMA_FRAMES;
const across = (n: number, k: 0 | 1 | 2 | 3): Edge => { const [x, y, z] = F[n][k]; return { y, o: z, lo: -x, hi: x }; };
const plan = (n: number): [number, number] => [F[n][0][0], F[n][0][2]];
const wing = (id: string, zy: [number, number][]) => both([plate(id, 'hull', zy.map(([z, y]): V3 => [PUMA_FENDER_X, y, z]), { mm: 3, mat: 'spaced', name: 'Left stowage box', hidden: true })]);
const side = (seg: number, what: string) => sideName(seg < 4 ? 'left' : 'right', what);
const L = PUMA_FENDER_LOW;

const plates = [
  ...panel('Nose plate', 'hull', 'x', across(0, 1), across(0, 0), { mm: 30 }, [], IN),
  ...panel('Lower nose', 'hull', 'x', across(0, 2), across(0, 1), { mm: 30 }, [], IN),
  ...panel('Keel plate', 'hull', 'x', across(0, 3), across(0, 2), { mm: 30, name: 'Lower nose' }, [], IN),
  ...loftPlates('hull', 'hull', hoops, (seg, level): PlateSpec | null => {
    if (seg === 7) return level === 0 ? { mm: 15, name: 'Glacis' } : null;
    if (seg === 3) return { mm: 5, name: 'Hull floor' };
    if (seg === 0 || seg === 6) return { mm: 8, name: side(seg, level < 4 ? 'superstructure side' : 'engine side') };
    return { mm: 8, name: side(seg, 'lower hull side') };
  }, IN),
  ...panel("Driver's plate", 'hull', 'x', across(1, 0), across(2, 0), { mm: 30 }, [{ id: 'visor', name: "Driver's visor", mm: 30, ke: 0.9, lo: -0.06, hi: 0.36, v0: 0.18, v1: 0.82 }], IN),
  ...ringDeck('ring_deck', 'hull', F[2]![0][1], [plan(2), plan(3), plan(4), ...[plan(4), plan(3), plan(2)].map(([x, z]): [number, number] => [-x, z])], [PIVOT[0], PIVOT[2]], RING, { mm: 7, name: 'Hull roof' }),
  ...panel('Rear superstructure plate', 'hull', 'x', across(4, 0), across(5, 0), { mm: 10 }, [{ id: 'rear_visor', name: "Rear driver's visor", mm: 10, ke: 0.9, lo: -0.5, hi: -0.1, v0: 0.18, v1: 0.82 }], IN),
  ...panel('Engine deck', 'hull', 'x', across(6, 0), across(5, 0), { mm: 5.5 }, [
    { id: 'grille_fan', name: 'Fan grille', mm: 5, mat: 'structural', ke: 4, lo: -0.52, hi: 0.52, v0: 0.575, v1: 0.75 },
    { id: 'grille_engine', name: 'Engine grille', mm: 5, mat: 'structural', ke: 4, lo: -0.2, hi: 0.2, v0: 0.1, v1: 0.55 },
  ], IN),
  plate('rear_plate', 'hull', [F[6][0], F[6][1], PUMA_TAIL, flip(PUMA_TAIL), flip(F[6][1]), flip(F[6][0])], { mm: 10, name: 'Rear plate' }, IN),
  ...both([plate('rear_corner', 'hull', [F[6][1], PUMA_TAIL, F[6][2]], { mm: 8, name: 'Left lower hull side' }, IN)]),
  ...panel('Lower rear plate', 'hull', 'x', across(6, 2), { y: PUMA_TAIL[1], o: PUMA_TAIL[2], lo: -PUMA_TAIL[0], hi: PUMA_TAIL[0] }, { mm: 10 }, [], IN),
  ...panel('Rear keel plate', 'hull', 'x', across(6, 3), across(6, 2), { mm: 10, name: 'Lower rear plate' }, [], IN),
  ...wing('box_front', [[2.3, L], ...PUMA_FENDER.slice(1, 4), [0.76, L]]),
  ...wing('box_middle', [[0.76, L], ...PUMA_FENDER.slice(3, 5), [-0.44, L]]),
  ...wing('box_rear', [[-0.44, L], ...PUMA_FENDER.slice(4, 6), [-2.3, L]]),
  ...PUMA_BOXES.flatMap((b, i) => wing(`box_low_${i}`, [[b.top[0], L], [b.low[0], PUMA_BOX_LOW], [b.low[1], PUMA_BOX_LOW], [b.top[1], L]])),

  ...turretBase(RING, 0.03, turret[0], { mm: 10 }, { mm: 8 }),
  ...panel('Turret front', 'turret', 'x', { y: 0.03, o: 0.87, lo: -0.51, hi: 0.51 }, { y: 0.53, o: 0.66, lo: -0.41, hi: 0.41 }, { mm: 30 }, [
    { id: 'gun_aperture', name: 'Gun cradle', mm: 20, lo: -0.2, hi: 0.2, v0: 0.18, v1: 0.94, hidden: true },
  ], T_IN),
  ...loftPlates('turret', 'turret', turret, (seg) => {
    const at = wall(seg, h);
    if (at.side === 'front') return null;
    return { mm: 10, name: at.side === 'rear' ? 'Turret rear' : sideName(at.side, 'turret side'), hidden: at.side !== 'rear' };
  }, T_IN),
  ...strips('turret_roof', 'turret', turret[1]!.slice(0, h), () => ({ mm: 10, name: 'Turret roof', hidden: true }), T_IN),
  ...PUMA_MANTLET.slice(0, -1).flatMap(([r, z], i) => {
    const [r1, z1] = PUMA_MANTLET[i + 1]!, spec: PlateSpec = { mm: [40, 60, 90][i]!, mat: 'cast', name: 'Gun mantlet', hidden: true };
    return ringPlates(`mantlet_${i}`, 'gun', [0, 0, z], r, r1, z1 - z, 12, spec, 'z', i === 2 ? { ...spec, mm: 100 } : undefined);
  }),
];

const drag = (mm: number, kg: number, cd: number): number => (0.5 * 1.225 * cd * Math.PI * (mm / 2000) ** 2) / kg, WHITE = 0xfff0c8;
const PZGR39: ShellDef = { id: 'pzgr39_50', name: 'PzGr. 39', type: 'APHE', caliberMm: 50, massKg: 2.06, velocity: 835, tntKg: 0.028, pen: [[10, 91], [100, 88], [250, 83], [500, 75], [750, 68], [1000, 61], [1500, 49], [2000, 38], [3000, 24]], drag: drag(50, 2.06, 0.28), ricochet: [48, 63, 71], tracer: true, tracerColor: WHITE, fuseMm: 10, fuseDelayM: 0.9 };
const PZGR40: ShellDef = { id: 'pzgr40_50', name: 'PzGr. 40', type: 'APCR', caliberMm: 50, massKg: 0.925, velocity: 1180, tntKg: 0, pen: [[10, 178], [100, 169], [250, 138], [500, 97], [750, 72], [1000, 53], [1500, 30], [2000, 17]], drag: drag(50, 0.925, 0.36), ricochet: [66, 70, 72], tracer: true, tracerColor: WHITE };
const SPRGR38: ShellDef = { id: 'sprgr38_50', name: 'Sprgr. 38', type: 'HE', caliberMm: 50, massKg: 1.82, velocity: 550, tntKg: 0.17, pen: [[0, 10]], drag: drag(50, 1.82, 0.3), ricochet: [79, 80, 81], tracer: true, tracerColor: WHITE };

export const puma: GroundDef = {
  kind: 'ground', id: 'puma', era: 'ww2', name: 'Sd.Kfz. 234/2 Puma', short: 'Puma', nation: 'Germany', cls: 'light', cost: 110,
  blurb: 'An eight-wheeled armoured car with a 50 mm gun. All wheels steer, a second driver faces aft, and it runs as fast backwards as forwards. Its armour stops rifle bullets and little more.',
  tips: [
    'Stay on roads. Drive in, take two shots, and reverse out at full speed: the second driver needs no turning.',
    'The 50 mm gun beats sides, not fronts. PzGr. 40 is for the one front you must open, and only up close.',
    'Against it: any heavy machine gun goes through the sides, and high explosive finishes it. Lead it well.',
  ],
  dims: [2.33, 2.38, 6.02], paint: { base: 0x9a8455, camo: [0x4f5a35, 0x6b4630], roughness: 0.82, metal: 0.05 },
  crew: [
    crew('driver', 'Driver', 'hull', [0.12, 0.98, 1.4], [0.46, 1, 0.6]),
    crew('radio', 'Radio operator and rear driver', 'hull', [-0.3, 1.08, -0.16], [0.44, 0.72, 0.34]),
    crew('gunner', 'Gunner', 'turret', [0.38, -0.2, -0.05], [0.38, 1.2, 0.46]),
    crew('commander', 'Commander and loader', 'turret', [-0.38, -0.18, -0.12], [0.4, 1.25, 0.44]),
  ],
  modules: [
    mod('engine', 'engine', 'Tatra 103 air-cooled diesel', 'hull', [0, 0.96, -1.73], [0.78, 0.64, 1.11], 75),
    mod('transmission', 'transmission', 'Gearbox and transfer case', 'hull', [0, 0.6, 0.75], [0.5, 0.28, 0.9], 60),
    mod('radiator', 'radiator', 'Cooling fans', 'hull', [0, 1.2, -0.85], [1, 0.3, 0.4], 30),
    mod('fuel', 'fuel', 'Fuel tank', 'hull', [0, 0.66, -0.8], [0.64, 0.32, 0.4], 45),
    mod('ammo_l', 'ammo', 'Left hull rack', 'hull', [0.61, 1.25, 0.72], [0.24, 0.34, 0.8], 40, { rounds: 24, order: 0 }),
    mod('ammo_r', 'ammo', 'Right hull rack', 'hull', [-0.61, 1.25, 0.72], [0.24, 0.34, 0.8], 40, { rounds: 23, order: 1 }),
    mod('ammo_ready', 'ammo', 'Ready rounds', 'turret', [0, -0.62, -0.42], [0.46, 0.28, 0.24], 35, { rounds: 8, order: 2 }),
    mod('breech', 'breech', 'KwK 39/1 breech', 'gun', [0, 0, -0.32], [0.26, 0.26, 0.6], 65),
    barrel(0.71, MUZZLE, 0.11, 45),
    mod('traverse', 'traverse', 'Hand traverse', 'turret', [0.56, 0.16, 0.26], [0.14, 0.2, 0.22], 35),
    mod('elevation', 'elevation', 'Elevation gear', 'turret', [0.2, 0.12, 0.42], [0.1, 0.24, 0.2], 35),
    mod('optics', 'optics', 'TZF 4b sight', 'gun', [0.31, 0.05, -0.05], [0.08, 0.09, 0.36], 20),
    mod('track_l', 'track_l', 'Left wheels', 'hull', [0.97, 0.525, 0], [0.27, 1.05, 5.05], 60),
    mod('track_r', 'track_r', 'Right wheels', 'hull', [-0.97, 0.525, 0], [0.27, 1.05, 5.05], 60),
  ],
  plates,
  weapons: [
    cannon('main', '5 cm KwK 39/1 L/60', MUZZLE, [{ shell: PZGR39, count: 27 }, { shell: SPRGR38, count: 22 }, { shell: PZGR40, count: 6, limited: true }], 4.5, 0.4),
    { ...mg34([-0.26, 0.02, 0.36], 2850, 'coax', 'MG 42 (coaxial)'), rpm: 1200 },
  ],
  massT: 11.74, powerHp: 220, topKmh: 85, reverseKmh: 80, hullTraverseDegS: 34, neutralSteer: false, wheeled: true,
  running: { gauge: 1.94, contactLength: 4, trackWidth: 0.27, wheelRadius: 0.525, wheelCount: 4, clearance: 0.38 },
  turret: { pivot: PIVOT, traverseDegS: 14 },
  gun: { pivot: GUN, elevMin: -10, elevMax: 20, elevDegS: 8, barrelLength: MUZZLE, barrelRadius: 0.04, stabilizer: 'none' },
  optics: { zooms: [2.5, 5], lrf: false, thermal: 0, commander: true }, smokeSalvos: 2, fpe: 1,
};
