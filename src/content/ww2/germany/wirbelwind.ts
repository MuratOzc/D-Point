import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate } from '../../blueprint.ts';
import { MGR_20, PZGR40_20, PZGR_20, SPRGR_20 } from '../rounds.ts';
import { PZ4_RUNNING, pz4EngineRoom, pz4Superstructure, pz4Tub } from './pz4hull.ts';
import { barrel, both, crew, loftPlates, mod, ringOf, tracks, turretBase, type Section } from '../shape.ts';

const PIVOT: V3 = [0, 1.68, -0.14], GUN: V3 = [0, 0.6, 0.3], RING = 0.83, MUZZLE = 1.62, REAR = 4, LAST = 8;
const BEND = [[0, 1.02], [0.66, 0.77], [1.15, 0.17], [1.14, -0.32], [0.46, -1.65]];
const section = (y: number, k: number, back: number): Section => ({ y, pts: BEND.map(([x, z]): [number, number] => [x * k, z * k - back - PIVOT[2]]) });
export const WIRBEL_TURRET: Section[] = [section(0.09, 0.84, 0.045), section(0.59, 1, 0), section(1.04, 0.8, 0.06)];
export const FLAK_X = 0.335;
export const FLAK_BARRELS: V3[] = [[FLAK_X, 0.14, MUZZLE], [-FLAK_X, -0.14, MUZZLE], [-FLAK_X, 0.14, MUZZLE], [FLAK_X, -0.14, MUZZLE]];
const rings = WIRBEL_TURRET.map(ringOf), IN: V3 = [0, 0.4, 0], SLOT = [FLAK_X - 0.042, FLAK_X + 0.042, 0.2] as const;

export interface FrontPiece { id: string; verts: V3[]; slot: boolean; }
export const WIRBEL_FRONT: FrontPiece[] = [0, 1].flatMap((level) => {
  const [a, b, c, d] = [rings[level]![0]!, rings[level]![1]!, rings[level + 1]![0]!, rings[level + 1]![1]!];
  const mix = (p: number, q: number, t: number) => p + (q - p) * t, corner = (v: number) => mix(b[0], d[0], v);
  const at = (x: number, v: number): V3 => [x, mix(a[1], c[1], v), mix(mix(a[2], c[2], v), mix(b[2], d[2], v), x / corner(v))];
  const [x0, x1, foot] = SLOT, v0 = level ? 0 : foot;
  const quad = (id: string, l: number, r: number | null, v: number, w: number, slot = false): FrontPiece => ({ id: `${id}_${level}`, slot, verts: [at(l, v), at(r ?? corner(v), v), at(r ?? corner(w), w), at(l, w)] });
  return [...(level ? [] : [quad('front_foot', 0, null, 0, foot)]), quad('front_mid', 0, x0, v0, 1), quad('slot', x0, x1, v0, 1, true), quad('front_out', x1, null, v0, 1)];
});

const plates: ArmorPlate[] = [
  ...pz4Tub(),
  ...pz4Superstructure(PIVOT, RING),
  ...pz4EngineRoom(),
  ...turretBase(RING, 0.09, rings[0]!, { mm: 30 }, { mm: 10 }),
  ...loftPlates('turret', 'turret', rings, (seg) => (seg === 0 || seg === LAST ? null : { mm: 16, name: seg === REAR ? 'Turret rear' : `${seg < REAR ? 'Left' : 'Right'} turret side` }), IN),
  ...both(WIRBEL_FRONT.map((p) => plate(p.id, 'turret', p.verts, p.slot ? { mm: 5, mat: 'structural', name: 'Gun slot', hidden: true } : { mm: 16, name: 'Turret front' }, IN))),
];

export const wirbelwind: GroundDef = {
  kind: 'ground', id: 'wirbelwind', era: 'ww2', name: 'Flakpanzer IV Wirbelwind', short: 'Wirbelwind', nation: 'Germany', cls: 'spaa', cost: 140,
  blurb: 'Four 20 mm Flak 38 cannon in an open nine-sided turret on a Panzer IV hull. Murder for low aircraft and light armour, and nervous work whenever a tank looks its way.',
  tips: [
    'Lead aircraft by their own length for every 100 m or so, and fire in one-second bursts to spare the magazines.',
    'Tungsten rounds go through light hulls and the sides of some mediums up close. Aim for the tracks of anything heavier.',
    'Against it: a high-explosive shell anywhere on the turret kills the crew. Aircraft should dive from directly above or behind.',
  ],
  dims: [2.92, 2.76, 5.92], paint: { base: 0x9a8455, camo: [0x515c38, 0x6b442b], roughness: 0.82, metal: 0.05 },
  crew: [
    crew('driver', 'Driver', 'hull', [0.55, 1.03, 1.24], [0.5, 1, 0.62]),
    crew('radio', 'Radio operator', 'hull', [-0.55, 1.03, 1.24], [0.5, 1, 0.62]),
    crew('gunner', 'Gunner and commander', 'turret', [0, 0.28, -0.36], [0.5, 1.1, 0.5]),
    crew('loader', 'Left loader', 'turret', [0.51, 0.28, -0.31], [0.34, 1.1, 0.34]),
    crew('loader', 'Right loader', 'turret', [-0.51, 0.28, -0.31], [0.34, 1.1, 0.34], 'loader2'),
  ],
  modules: [
    mod('engine', 'engine', 'Maybach HL 120 TRM', 'hull', [-0.15, 1.02, -1.72], [0.8, 0.85, 1.1], 95),
    mod('transmission', 'transmission', 'SSG 77 gearbox and steering', 'hull', [0, 0.76, 1.98], [1.4, 0.38, 0.8], 80),
    mod('radiator', 'radiator', 'Radiators', 'hull', [0.8, 1.45, -1.83], [0.46, 0.32, 0.9], 35),
    mod('fuel', 'fuel', 'Fuel tanks', 'hull', [0, 0.56, -0.2], [1.4, 0.26, 1.1], 55),
    mod('ammo_ready_l', 'ammo', 'Left ready magazines', 'turret', [0.8, 0.24, 0.08], [0.3, 0.26, 0.28], 35, { rounds: 600, order: 3 }),
    mod('ammo_ready_r', 'ammo', 'Right ready magazines', 'turret', [-0.8, 0.24, 0.08], [0.3, 0.26, 0.28], 35, { rounds: 600, order: 2 }),
    mod('ammo_l', 'ammo', 'Left pannier boxes', 'hull', [1.06, 1.46, -0.15], [0.3, 0.38, 1.4], 40, { rounds: 1000, order: 1 }),
    mod('ammo_r', 'ammo', 'Right pannier boxes', 'hull', [-1.06, 1.46, -0.15], [0.3, 0.38, 1.4], 40, { rounds: 1000, order: 0 }),
    mod('breech', 'breech', 'Flakvierling receivers', 'gun', [0, 0, -0.12], [0.8, 0.42, 0.9], 70),
    barrel(0.4, MUZZLE, 0.72, 50),
    mod('traverse', 'traverse', 'Hand traverse', 'turret', [0.24, 0.12, 0], [0.16, 0.24, 0.2], 35),
    mod('elevation', 'elevation', 'Elevation gear', 'turret', [-0.24, 0.3, 0], [0.14, 0.24, 0.24], 35),
    mod('optics', 'optics', 'Flakvisier 40', 'gun', [0, 0.42, -0.3], [0.2, 0.16, 0.2], 20),
    ...tracks(2.42, 0.4, 1.06, 5.4, 65),
  ],
  plates,
  weapons: [{
    id: 'main', name: '4 x 2 cm Flak 38', kind: 'autocannon', mount: 'gun', muzzles: FLAK_BARRELS,
    ammo: [{ shell: SPRGR_20, count: 1600 }, { shell: MGR_20, count: 640 }, { shell: PZGR_20, count: 640 }, { shell: PZGR40_20, count: 320, limited: true }],
    reloadS: 3.4, rpm: 1600, magazine: 80, dispersionMrad: 1.7,
  }],
  massT: 22, powerHp: 300, topKmh: 40, reverseKmh: 8, hullTraverseDegS: 32, neutralSteer: false,
  running: PZ4_RUNNING,
  turret: { pivot: PIVOT, traverseDegS: 38 },
  gun: { pivot: GUN, elevMin: -10, elevMax: 90, elevDegS: 32, barrelLength: MUZZLE, barrelRadius: 0.025, stabilizer: 'none' },
  optics: { zooms: [1.5, 3], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 1,
};
