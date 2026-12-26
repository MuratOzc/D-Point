import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate, ringPlates } from '../../blueprint.ts';
import { cannon, HL38_75, mg34, PZGR39_40, PZGR40_40, SPRGR_34 } from '../rounds.ts';
import { PZ4_ENGINE, PZ4_RUNNING, PZ4_TUB, pz4Bow, pz4EngineRoom, pz4EngineSides, pz4Floor, pz4Sides } from './pz4.ts';
import { barrel, bent, both, crew, loftPlates, mod, panel, ringDeck, ringOf, sideName, strips, tracks, turretBase, wall, type Edge, type Section } from '../shape.ts';

const PIVOT: V3 = [0.066, 1.68, -0.14], GUN: V3 = [0, 0.37, 0.8], RING = 0.83, MUZZLE = 3.34, L = PZ4_TUB;
export const PZ4H = { ahead: 0.14, front: 1, flare: 0.7, brow: 1.6, ...PZ4_ENGINE };
const { ahead, front, wide: W, foot, flare, fire, brow, roof, ledge } = PZ4H;
export const pz4hFront = (y: number): number => 1.74 - (y - 1.17) * 0.1765;
export const pz4hHalf = (z: number): number => Math.min(W, front + ((1.74 - z) * (W - front)) / (1.74 - flare));
const browW = pz4hHalf(pz4hFront(brow));

export const PZ4H_TURRET: Section[] = [
  { y: 0.03, pts: [[0.78, 0.9], [0.97, 0.44], [0.99, -0.03], [0.79, -0.78], [0.56, -1], [0.26, -1.14]] },
  { y: [0.55, 0.5975, 0.655, 0.65, 0.645, 0.64], pts: [[0.68, 0.8], [0.69, 0.42], [0.7, -0.04], [0.54, -0.67], [0.4, -0.93], [0.24, -1.1]] },
];
export const PZ4H_MANTLET: [number, number][] = [[-0.22, 0.03], [-0.22, 0.09], [-0.13, 0.15], [0.13, 0.15], [0.22, 0.09], [0.22, 0.03]];
export const PZ4H_CUPOLA = { at: [0, 0.655, -0.668] as V3, r: 0.385, h: 0.3 };
export const PZ4H_APRON: [x: number, z: number, top: number][] = [
  [0.97, 1.05, 0.483], [1.2, -0.09, 0.594], ...[0, 25, 50, 70, 90].map((a): [number, number, number] => { const r = (a * Math.PI) / 180; return [Math.cos(r) * 1.2, -0.55 - Math.sin(r) * 1.1, 0.594]; }),
];
export const PZ4H_APRON_LOW = 0.07;
export const PZ4H_SKIRT: [z: number, y: number][] = [[2.07, 0.725], [2.07, 1.672], [0.786, 1.82], [-1.49, 1.82], [-2.66, 1.68], [-2.66, 0.74], [-1.7, 0.513], [0.9, 0.513]];
export const pz4hSkirtX = (y: number): number => 1.6 + (y - 0.5) * 0.05;

const h = 6, rings = PZ4H_TURRET.map(ringOf), IN: V3 = [0, 0.3, 0];
const e = (y: number, o: number, w: number): Edge => ({ y, o, lo: -w, hi: w });
const skirt = (id: string, zy: [number, number][]) => both([plate(id, 'hull', zy.map(([z, y]): V3 => [pz4hSkirtX(y), y, z]), { mm: 5, mat: 'spaced', name: 'Left hull skirt', hidden: true })]);
const apron = (id: string, name: string, verts: V3[]): ArmorPlate[] => both([plate(id, 'turret', verts, { mm: 8, mat: 'spaced', name, hidden: true }, IN)]);

const plates = [
  ...pz4Bow(ahead),
  ...panel("Driver's plate", 'hull', 'x', e(1.17, 1.74, front), e(brow, pz4hFront(brow), browW), { mm: 80 }, [
    { id: 'visor', name: "Driver's visor", mm: 60, ke: 0.9, lo: 0.3, hi: 0.8, v0: 0.42, v1: 0.82 },
    { id: 'bow_mg', name: 'Bow MG ball', mm: 60, mat: 'cast', lo: -0.74, hi: -0.42, v0: 0.24, v1: 0.92 },
  ]),
  ...pz4Sides(ahead),
  ...both([
    plate('cheek', 'hull', [[front, 1.17, 1.74], [browW, brow, pz4hFront(brow)], [W, roof, flare], [W, 1.17, flare]], { mm: 30, name: 'Left superstructure cheek' }),
    plate('upper_side', 'hull', [[W, 1.17, flare], [W, roof, flare], [W, roof, fire], [W, 1.17, fire]], { mm: 30, name: 'Left superstructure side' }),
  ]),
  ...pz4EngineSides(),
  ...both([
    plate('engine_step', 'hull', [[foot, 1.17, fire], [W, 1.17, fire], [W, ledge, fire]], { mm: 20, name: 'Left pannier rear' }, [1.1, 1.3, 0]),
    plate('pannier_floor', 'hull', [[L, 1.17, 1.74], [front, 1.17, 1.74], [W, 1.17, flare], [W, 1.17, fire], [L, 1.17, fire]], { mm: 10, name: 'Left pannier floor' }, [1.05, 1.5, 0]),
  ]),
  ...pz4EngineRoom(),
  ...ringDeck('ring_deck', 'hull', roof, [[W, flare], [W, fire], [-W, fire], [-W, flare]], [PIVOT[0], PIVOT[2]], RING, { mm: 12, name: 'Hull roof' }),
  ...panel('Hull roof', 'hull', 'x', e(roof, flare, W), e(brow, pz4hFront(brow), browW), { mm: 16 }, [
    { id: 'driver_hatch', name: "Driver's hatch", mm: 10, lo: 0.32, hi: 0.84, v0: 0.2, v1: 0.78 },
    { id: 'radio_hatch', name: "Radio operator's hatch", mm: 10, lo: -0.84, hi: -0.32, v0: 0.2, v1: 0.78 },
  ]),
  ...pz4Floor(ahead),
  ...skirt('skirt_l', PZ4H_SKIRT),
  ...skirt('skirt_nose_l', [[2.07, 0.725], [2.56, 1.14], [2.56, 1.366], [2.07, 1.672]]),

  ...turretBase(RING, 0.03, rings[0], { mm: 50 }, { mm: 10 }),
  ...panel('Turret front', 'turret', 'x', e(0.03, 0.9, 0.78), e(0.55, 0.8, 0.68), { mm: 50 }, [
    { id: 'gun_aperture', name: 'Gun cradle', mm: 30, lo: -0.21, hi: 0.21, v0: 0.3, v1: 0.94, hidden: true },
  ], IN),
  ...loftPlates('turret', 'turret', rings, (seg) => {
    const { side, k } = wall(seg, h);
    if (side === 'front') return null;
    if (side === 'rear' || k >= 3) return { mm: 30, name: 'Turret rear' };
    return { mm: 30, name: sideName(side, 'turret side') };
  }, IN),
  ...strips('turret_roof', 'turret', rings[1]!.slice(0, h), () => ({ mm: 16, name: 'Turret roof' }), IN),
  ...ringPlates('cupola', 'turret', [PZ4H_CUPOLA.at[0], PZ4H_CUPOLA.at[1] - 0.02, PZ4H_CUPOLA.at[2]], PZ4H_CUPOLA.r, 0.34, PZ4H_CUPOLA.h + 0.02, 12, { mm: 95, mat: 'cast', name: "Commander's cupola", hidden: true }, 'y', { mm: 16, name: 'Cupola hatch', hidden: true }),
  ...bent('mantlet', 'gun', PZ4H_MANTLET, 0.385, () => ({ mm: 50, mat: 'cast', name: 'Mantlet', hidden: true }), () => [], { mm: 50, mat: 'cast', name: 'Mantlet edge', hidden: true }),
  ...PZ4H_APRON.slice(0, -1).flatMap(([x, z, top], i) => { const [x1, z1, top1] = PZ4H_APRON[i + 1]; return apron(`apron_${i}`, 'Left turret skirt', [[x, PZ4H_APRON_LOW, z], [x1, PZ4H_APRON_LOW, z1], [x1, top1, z1], [x, top, z]]); }),
  ...apron('apron_nose', 'Left turret skirt', [[0.97, PZ4H_APRON_LOW, 1.05], [0.97, 0.483, 1.05], [0.62, PZ4H_APRON_LOW, 1.12]]),
];

export const panzer4h: GroundDef = {
  kind: 'ground', id: 'panzer4h', era: 'ww2', name: 'Panzer IV Ausf. H', short: 'Panzer IV H', nation: 'Germany', cls: 'medium', cost: 115,
  blurb: 'The workhorse of the German tank arm: a long 75 mm gun and an 80 mm bow on a light, simple hull hung with thin skirts. It hits first and hits hard, but the turret and the sides stop very little.',
  tips: [
    'Show the bow, hide the turret: 80 mm in front, only 50 mm around the gun. Ten degrees of depression help on a crest.',
    'The gun is accurate and quick to load. Pick a lane at 500 to 1000 m and make the first shot count.',
    'Against it: shoot the flat turret front, or the 30 mm sides. The skirts spoil shaped charges and light rounds, not a tank gun.',
  ],
  dims: [3.33, 2.68, 5.92], paint: { base: 0x9a8455, camo: [0x4f5a35, 0x6b4630], roughness: 0.82, metal: 0.05 },
  crew: [
    crew('driver', 'Driver', 'hull', [0.55, 1.03, 1.24], [0.5, 1, 0.62]),
    crew('radio', 'Radio operator', 'hull', [-0.55, 1.03, 1.24], [0.5, 1, 0.62]),
    crew('gunner', 'Gunner', 'turret', [0.42, 0, 0.26], [0.4, 1, 0.42]),
    crew('commander', 'Commander', 'turret', [0, 0.16, -0.58], [0.46, 1.25, 0.34]),
    crew('loader', 'Loader', 'turret', [-0.44, -0.02, 0], [0.44, 1.15, 0.5]),
  ],
  modules: [
    mod('engine', 'engine', 'Maybach HL 120 TRM', 'hull', [-0.15, 1.02, -1.72], [0.8, 0.85, 1.15], 95),
    mod('transmission', 'transmission', 'SSG 77 gearbox and steering', 'hull', [0, 0.76, 1.98], [1.4, 0.38, 0.8], 80),
    mod('radiator', 'radiator', 'Radiators', 'hull', [0.8, 1.43, -1.85], [0.5, 0.34, 1], 35),
    mod('fuel', 'fuel', 'Fuel tanks under the floor', 'hull', [0, 0.53, -0.2], [1.5, 0.22, 1.15], 55),
    mod('ammo_floor', 'ammo', 'Rack behind the driver', 'hull', [0.6, 0.95, 0.66], [0.5, 0.56, 0.36], 50, { rounds: 29, order: 0 }),
    mod('ammo_floor_r', 'ammo', 'Rack behind the radio operator', 'hull', [-0.62, 0.9, 0.66], [0.4, 0.46, 0.36], 45, { rounds: 11, order: 1 }),
    mod('ammo_l', 'ammo', 'Left pannier racks', 'hull', [1.06, 1.42, -0.2], [0.28, 0.4, 1.1], 45, { rounds: 18, order: 2 }),
    mod('ammo_r', 'ammo', 'Right pannier racks', 'hull', [-1.06, 1.42, -0.2], [0.28, 0.4, 1.3], 45, { rounds: 24, order: 3 }),
    mod('ammo_ready', 'ammo', 'Ready rounds under the gun', 'turret', [0, -0.88, 0.12], [0.34, 0.2, 0.9], 40, { rounds: 5, order: 4 }),
    mod('breech', 'breech', 'KwK 40 breech', 'gun', [0, -0.02, -0.46], [0.34, 0.3, 0.8], 80),
    barrel(0.16, MUZZLE, 0.15),
    mod('traverse', 'traverse', 'Turret drive and hand crank', 'turret', [0.68, 0.18, 0.34], [0.16, 0.24, 0.26], 40),
    mod('traverse_motor', 'traverse', 'DKW generator of the turret drive', 'hull', [0.56, 0.82, -1.4], [0.34, 0.5, 0.56], 45),
    mod('elevation', 'elevation', 'Elevation gear', 'turret', [0.22, 0.16, 0.56], [0.12, 0.26, 0.24], 40),
    mod('optics', 'optics', 'TZF 5f sight', 'gun', [0.29, 0.03, -0.1], [0.09, 0.1, 0.4], 20),
    ...tracks(2.42, 0.4, 1.06, 5.4, 65),
  ],
  plates,
  weapons: [
    cannon('main', '7.5 cm KwK 40 L/48', MUZZLE, [{ shell: PZGR39_40, count: 42 }, { shell: SPRGR_34, count: 32 }, { shell: PZGR40_40, count: 6, limited: true }, { shell: HL38_75, count: 7 }], 5.8, 0.4),
    mg34([-0.345, 0, 0.42], 3150),
  ],
  massT: 25, powerHp: 300, topKmh: 38, reverseKmh: 8, hullTraverseDegS: 30, neutralSteer: false,
  running: PZ4_RUNNING,
  turret: { pivot: PIVOT, traverseDegS: 16 },
  gun: { pivot: GUN, elevMin: -10, elevMax: 20, elevDegS: 6, barrelLength: MUZZLE, barrelRadius: 0.062, stabilizer: 'none' },
  optics: { zooms: [2.5, 5], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 2,
};
