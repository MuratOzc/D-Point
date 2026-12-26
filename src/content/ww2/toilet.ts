import type { GroundDef } from '../../core/types/vehicles.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { V3 } from '../../core/types/ids.ts';
import { boxPlates, plate, ringPlates, type PlateSpec } from '../blueprint.ts';
import { cannon, dt } from './rounds.ts';
import { barrel, crew, loftPlates, mod, ringDeck, ringOf, turretBase, type Half } from './shape.ts';

export const TOILET = { rim: 1.75, mid: 0.45, ring: 0.62, bowlZ: 0.6, neck: 3.05, muzzle: 1.45, lidAt: [0, 1.92, -1.02] as V3, lidLong: 2.3, lidWide: 1.28, lidTilt: 0.2, cistern: { y0: 1.76, y1: 3.02, z0: -2.5, z1: -1.46, w: 1.24 } } as const;

export function egg(a: number, w: number, front: number, rear: number, q = 0.72): [x: number, z: number] {
  const c = Math.cos(a), s = Math.sin(a), e = c < 0 ? q : 1, pow = (v: number) => Math.sign(v) * Math.abs(v) ** e;
  return [w * pow(s), TOILET.mid + pow(c) * (c > 0 ? front - TOILET.mid : TOILET.mid - rear)];
}
const half = (w: number, front: number, rear: number, q?: number): Half => Array.from({ length: 6 }, (_, i) => egg(((i + 0.5) / 6) * Math.PI, w, front, rear, q));
const ring = (y: number, w: number, front: number, rear: number, q?: number): V3[] => ringOf({ y, pts: half(w, front, rear, q) });
const round = (y: number, w: number, z0: number, z1: number): V3[] => ringOf({ y, pts: Array.from({ length: 5 }, (_, i) => { const a = ((i + 0.5) / 5) * Math.PI; return [w * Math.sin(a), (z0 + z1) / 2 + (Math.cos(a) * (z1 - z0)) / 2]; }) });

const PIVOT: V3 = [0, TOILET.rim, TOILET.bowlZ], GUN: V3 = [0, TOILET.neck, 0], { rim, muzzle: MUZZLE, cistern: C } = TOILET;
const china = (name: string, mm = 420): PlateSpec => ({ mm, name, hidden: true });
const body = [ring(0.15, 1.02, 1.8, -2.4), ring(0.85, 0.92, 1.72, -2.3), ring(rim, 1.42, 2.45, -2.45)], hole = ring(rim, 1.04, 2.04, -0.88, 1);
const neck = [round(0.02, 0.9, -0.98, 0.72), round(0.3, 0.86, -0.98, 0.66), round(2.5, 0.8, -0.98, 0.62)];
const head = [round(-0.72, 0.5, 0.0, 1.2), round(-0.1, 0.95, -0.95, 1.42), round(0.9, 1.08, -1.4, 1.35), round(1.75, 1.08, -1.6, 1.25), round(2.4, 0.75, -1.2, 0.85), round(2.75, 0.35, -0.7, 0.3)];
const up = Math.cos(TOILET.lidTilt), back = Math.sin(TOILET.lidTilt), [, ly, lz] = TOILET.lidAt;
const lid = (x: number, h: number, t: number): V3 => [x * TOILET.lidWide, ly + h * TOILET.lidLong * up + t * back, lz - h * TOILET.lidLong * back + t * up];

const plates = [
  ...loftPlates('bowl', 'hull', body, (_, level) => china(level ? 'Porcelain bowl' : 'Porcelain foot'), [0, 0.9, 0]),
  plate('foot_floor', 'hull', body[0]!, china('Porcelain floor', 200), [0, 0.9, 0]),
  ...loftPlates('rim', 'hull', [body[2]!, hole], () => china('Porcelain rim'), [0, 0.9, 0]),
  ...ringDeck('open_bowl', 'hull', rim, hole.map((p): [number, number] => [p[0], p[2]]), [0, PIVOT[2]], TOILET.ring, china('Open bowl', 60)),
  ...boxPlates('cistern', 'hull', [0, (C.y0 + C.y1) / 2, (C.z0 + C.z1) / 2], [C.w * 2, C.y1 - C.y0, C.z1 - C.z0], Array.from({ length: 6 }, () => china('Cistern'))),
  ...([['lid_side_l', [lid(1, 0, 0), lid(1, 0, 0.12), lid(1, 1, 0.12), lid(1, 1, 0)]], ['lid_side_r', [lid(-1, 0, 0), lid(-1, 0, 0.12), lid(-1, 1, 0.12), lid(-1, 1, 0)]], ['lid_front', [lid(-1, 0, 0.12), lid(1, 0, 0.12), lid(1, 1, 0.12), lid(-1, 1, 0.12)]], ['lid_back', [lid(-1, 0, 0), lid(1, 0, 0), lid(1, 1, 0), lid(-1, 1, 0)]]] as [string, V3[]][])
    .map(([id, vs]) => plate(id, 'hull', vs, { mm: 60, mat: 'spaced', name: 'Toilet lid', hidden: true }, lid(0, 0.5, 0.06))),
  ...turretBase(TOILET.ring, 0.02, neck[0]!, china('Neck'), china('Neck')),
  ...loftPlates('neck', 'turret', neck, () => china('Neck'), [0, 0.8, 0]),
  plate('neck_top', 'turret', neck[2]!, china('Neck'), [0, 0.8, 0]),
  ...loftPlates('head', 'gun', head, (_, level) => china(level < 1 ? 'Chin' : level === 1 ? 'Face' : 'Forehead'), [0, 0.8, 0]),
  plate('chin_floor', 'gun', head[0]!, china('Chin'), [0, 0.8, 0]),
  plate('crown', 'gun', head[5]!, china('Hair'), [0, 0.8, 0]),
];

const shell = (s: Pick<ShellDef, 'id' | 'name' | 'type' | 'massKg' | 'velocity' | 'tntKg' | 'pen' | 'ricochet'> & Partial<ShellDef>): ShellDef => ({ caliberMm: 128, drag: 0.00009, tracer: true, tracerColor: 0x8fd8ff, ...s });
const FLUSH = shell({ id: 'royal_flush', name: 'Royal Flush', type: 'APHE', massKg: 28, velocity: 1150, tntKg: 1.4, pen: [[10, 520], [500, 490], [1000, 460], [2000, 410], [3000, 360]], fuseMm: 14, fuseDelayM: 1.1, ricochet: [78, 83, 87] });
const NUMBER_TWO = shell({ id: 'number_two', name: 'Number Two', type: 'HE', massKg: 26, velocity: 900, tntKg: 7, pen: [[0, 70]], ricochet: [79, 80, 81], tracerColor: 0xc98a4a });

export const toilet: GroundDef = {
  kind: 'ground', id: 'toilet', era: 'ww2', name: 'Skibidi Toilet', short: 'Skibidi Toilet', nation: 'The bathroom', cls: 'medium', cost: 0,
  blurb: 'Forty-five tonnes of glazed porcelain with a man in it. Nobody ordered it, nobody can explain it, and it does a hundred on grass.',
  tips: [
    'The shot comes out of the mouth. Point the face at the problem.',
    'Tank shells bounce off the porcelain from every side. Heavy bombs do not.',
    'Against it: dive on it and shoot into the open bowl, again and again.',
  ],
  dims: [2.85, 7.6, 5], paint: { base: 0xeceeee, camo: [0xeceeee, 0xeceeee], roughness: 0.3, metal: 0 },
  crew: [
    crew('driver', 'Plumber', 'hull', [0.38, 0.92, 0.85], [0.44, 1, 0.5]),
    crew('gunner', 'Gunner', 'hull', [-0.38, 0.92, 0.85], [0.44, 1, 0.5]),
    crew('loader', 'Janitor', 'hull', [0.38, 0.92, -0.35], [0.44, 1, 0.5]),
    crew('commander', 'Head of the toilet', 'hull', [-0.38, 0.92, -0.35], [0.44, 1, 0.5]),
  ],
  modules: [
    mod('engine', 'engine', 'Flush pump', 'hull', [0, 0.8, -1.55], [0.9, 0.7, 0.7], 3000),
    mod('transmission', 'transmission', 'Drain', 'hull', [0, 0.5, -0.95], [0.7, 0.4, 0.3], 3000),
    mod('radiator', 'radiator', 'Cistern', 'hull', [0, 2.35, -1.98], [1.9, 0.9, 0.7], 2000),
    mod('fuel', 'fuel', 'Water pipe', 'hull', [0, 0.42, -0.35], [0.24, 0.24, 0.6], 4000),
    mod('ammo_front', 'ammo', 'Front paper stock', 'hull', [0, 0.45, 1.3], [0.6, 0.3, 0.3], 2000, { rounds: 24, order: 1, blowout: true }),
    mod('ammo_mid', 'ammo', 'Paper stock', 'hull', [0, 0.5, 0.35], [0.7, 0.4, 0.3], 2000, { rounds: 32, order: 2, blowout: true }),
    mod('ammo_ready', 'ammo', 'Ready rolls', 'hull', [0, 1.2, -0.9], [0.8, 0.4, 0.2], 2000, { rounds: 24, order: 3, blowout: true }),
    mod('breech', 'breech', 'Throat', 'gun', [0, 0.1, -0.25], [0.4, 0.4, 0.5], 4000),
    barrel(0.15, MUZZLE, 0.3, 4000),
    mod('traverse', 'traverse', 'Neck muscles', 'turret', [0, 0.35, 0], [0.4, 0.3, 0.4], 3000),
    mod('elevation', 'elevation', 'Nodding muscles', 'turret', [0, 1.2, 0], [0.34, 0.3, 0.34], 3000),
    mod('optics', 'optics', 'Eyes', 'gun', [0, 1.03, 0.95], [1.2, 0.3, 0.3], 3000),
    mod('track_l', 'track_l', 'Left glider', 'hull', [0.6, 0.38, -0.3], [0.24, 0.36, 3], 6000),
    mod('track_r', 'track_r', 'Right glider', 'hull', [-0.6, 0.38, -0.3], [0.24, 0.36, 3], 6000),
  ],
  plates,
  weapons: [
    cannon('main', '128 mm mouth', MUZZLE, [{ shell: FLUSH, count: 60 }, { shell: NUMBER_TWO, count: 20 }], 2.6, 0.3),
    dt([0.12, -0.05, 0.9], 2520),
  ],
  massT: 45, powerHp: 11000, topKmh: 105, reverseKmh: 60, hullTraverseDegS: 115, neutralSteer: true, glides: true,
  running: { gauge: 2.2, contactLength: 3.7, trackWidth: 0.4, wheelRadius: 0.3, wheelCount: 4, clearance: 0.3 },
  turret: { pivot: PIVOT, traverseDegS: 110 },
  gun: { pivot: GUN, elevMin: -12, elevMax: 35, elevDegS: 70, barrelLength: MUZZLE, barrelRadius: 0.09, stabilizer: 'full' },
  optics: { zooms: [2.5, 6], lrf: false, thermal: 0, commander: true }, smokeSalvos: 2, fpe: 3,
};
