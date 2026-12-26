import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { ShellDef } from '../../../core/types/weapons.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate, type PlateSpec } from '../../blueprint.ts';
import { dt } from '../rounds.ts';
import { nkl26, nkl26s, running, tracksOf } from './nkl26.ts';
import { barrel, crew, loftPlates, mod, ringDeck } from '../shape.ts';

const ROOF = 1.51;
export const PIVOT42: V3 = [0, ROOF, 0.37], GUN42: V3 = [0, 0.19, 0.34], AXIS42 = 1.87;
export const halfWidth42 = (y: number): number => 0.309 + 0.069 * y;
const pair = (yt: number, zt: number, yl: number, zl: number): { top: V3; low: V3 } => ({ top: [halfWidth42(yt), yt, zt], low: [halfWidth42(yl), yl, zl] });
export const NKL42_FRAMES = [pair(1.5, 1.2, 0.302, 1.6), pair(ROOF, 1.12, 0.302, 1.5), pair(ROOF, -0.05, 0.302, -0.05), pair(1.43, -0.55, 0.302, -0.55), pair(1.185, -1.1, 0.307, -1.1), pair(0.92, -1.5, 0.318, -1.5), pair(0.55, -1.775, 0.335, -1.88)];
const NOSE = [pair(0.545, 2.205, 0.44, 2.205), pair(0.79, 1.97, 0.325, 2.08), pair(1.13, 1.555, 0.303, 1.9), pair(1.215, 1.43, 0.302, 1.7)];
const rings = [...NOSE, ...NKL42_FRAMES.slice(1)].map(({ top, low }): V3[] => [low, top, [-top[0], top[1], top[2]], [-low[0], low[1], low[2]]]).reverse();
const DECK = 4, NAMES = ['Left plywood side', 'Plywood roof', 'Right plywood side', 'Plywood floor'];
const PLY: PlateSpec = { mm: 10, mat: 'structural', ke: 0.14, ce: 0.14, hidden: true }, SHEET: PlateSpec = { mm: 6, hidden: true, name: 'Nose plate' };

export const HOOD_R = 0.455, HOOD_END = 144, HOOD_TOP = 0.61;
export const hoodAt = (deg: number, y: number, r = HOOD_R): V3 => { const a = (Math.max(-90, Math.min(90, deg)) * Math.PI) / 180; return [Math.sin(a) * r, y, Math.cos(a) * r - Math.max(0, Math.abs(deg) - 90) * 0.0079]; };
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
export const hoodTop = (deg: number): number => 0.385 + 0.065 * ease((Math.abs(deg) - 50) / 45) - 0.02 * ease((Math.abs(deg) - 95) / 25) - 0.205 * ease((Math.abs(deg) - 121) / 15);
const HOOD: PlateSpec = { mm: 4, name: 'Blast hood', hidden: true }, DEGS = [-HOOD_END, -122, -90, -65, -40, -13, 13, 40, 65, 90, 122, HOOD_END];
const hood = [
  ...DEGS.slice(0, -1).map((a, i) => { const b = DEGS[i + 1]; return plate(`hood_${i}`, 'turret', [hoodAt(a, 0.05), hoodAt(b, 0.05), hoodAt(b, hoodTop(b)), hoodAt(a, hoodTop(a))], HOOD, [0, 0.2, 0]); }),
  ...DEGS.slice(2, 9).map((a, i) => { const b = DEGS[i + 3]; return plate(`dome_${i}`, 'turret', [hoodAt(a, hoodTop(a)), hoodAt(b, hoodTop(b)), [0, HOOD_TOP, 0]], HOOD, [0, 0.1, 0]); }),
];

export const RAIL_X = 0.52, RAIL_Y = [0.1, 0.015] as const, RAIL_Z = [-0.65, 0.335] as const;
export const ROCKET_Y = [0.172, -0.036] as const, ROCKET_LONG = 0.68, ROCKET_NOSE = -0.01;
const MUZZLE = 0.58, muzzles = ROCKET_Y.flatMap((y): V3[] => [[RAIL_X, y, ROCKET_NOSE], [-RAIL_X, y, ROCKET_NOSE]]);
const M8: ShellDef = {
  id: 'm8_82', name: 'M-8 rocket', type: 'ROCKET', caliberMm: 82, massKg: 7.9, velocity: 45, drag: 2.6e-4, pen: [[0, 22]], tntKg: 0.64, ricochet: [70, 80, 88], tracer: false,
  motor: { accel: 460, burnS: 0.6, topSpeed: 315 },
};

const inside = [
  mod('engine', 'engine', 'M-11G radial', 'hull', [0, AXIS42, -1.79], [0.92, 0.92, 0.34], 45, { shape: 'cylZ' }),
  mod('propeller', 'transmission', 'Propeller', 'hull', [0, AXIS42, -2.07], [1.3, 1.3, 0.1], 40, { shape: 'cylZ' }),
  mod('fuel_main', 'fuel', 'Main fuel tank', 'hull', [0, 0.7, -0.78], [0.46, 0.5, 0.8], 30),
  mod('fuel_top', 'fuel', 'Reserve fuel tank', 'hull', [0, AXIS42, -1.2], [0.5, 0.5, 0.5], 25, { shape: 'cylZ' }),
  mod('breech', 'breech', 'DT receiver', 'gun', [0, 0, -0.12], [0.09, 0.14, 0.42], 30),
  barrel(0.12, MUZZLE, 0.05, 25),
  mod('traverse', 'traverse', 'Gun ring', 'turret', [0, 0.03, -0.34], [0.3, 0.06, 0.08], 25),
  mod('elevation', 'elevation', 'Gun pintle', 'turret', [0, 0.12, 0.34], [0.07, 0.16, 0.07], 25),
  mod('optics', 'optics', 'Ring sight', 'gun', [0, 0.11, 0.05], [0.05, 0.06, 0.3], 15),
  mod('rails_l', 'launcher', 'Left rocket rails', 'gun', [RAIL_X, 0.057, -0.16], [0.08, 0.16, 0.98], 22), mod('rails_r', 'launcher', 'Right rocket rails', 'gun', [-RAIL_X, 0.057, -0.16], [0.08, 0.16, 0.98], 22),
  mod('ammo_spare', 'ammo', 'Spare rockets', 'hull', [0, 0.42, -0.02], [0.4, 0.18, 0.7], 30, { rounds: 4 }),
];
const change = {
  short: 'NKL-26-42', name: 'NKL-26-42', cost: 55, massT: 1.4,
  blurb: 'The plywood sled again, with four rockets beside the gunner’s ears and a tin hood so that he keeps them. The army tried it once, thanked everybody and ordered none.',
  tips: [
    'The rockets go roughly where you point. Fire from 150 m or less, at sides, tracks and roofs.',
    'A Tiger does not mind them from the front. A flak tank or another sled minds very much.',
    'Four hang on the rails and four lie inside. The commander hangs up new ones only while the sled stands still.',
  ],
  paint: { base: 0xb9bab2, camo: [0xb9bab2, 0xb9bab2], roughness: 0.8, metal: 0.02 },
  crew: [crew('driver', 'Driver', 'hull', [0, 0.84, 0.86], [0.44, 0.9, 0.52]), crew('gunner', 'Commander and gunner', 'turret', [0, -0.3, -0.12], [0.44, 1.52, 0.34])],
  plates: [
    ...loftPlates('hull', 'hull', rings, (side, level) => (side !== 1 ? { ...PLY, name: NAMES[side]! } : level === DECK ? null : level < DECK ? { ...PLY, name: NAMES[1]! } : { ...SHEET, name: level === DECK + 1 ? 'Windscreen' : 'Nose plate' }), [0, 0.95, 0]),
    plate('stern', 'hull', rings[0]!, { ...PLY, name: 'Plywood stern' }, [0, 0.9, 0]), plate('nose_tip', 'hull', rings.at(-1)!, SHEET, [0, 0.9, 0]),
    ...ringDeck('ring_deck', 'hull', ROOF, [[0.413, 1.12], [0.413, -0.05], [-0.413, -0.05], [-0.413, 1.12]], [0, PIVOT42[2]], 0.39, { ...PLY, name: 'Plywood roof' }),
    ...hood,
  ],
  weapons: [
    { ...dt([0, 0, MUZZLE], 1008, 'main', '7.62 mm DT'), mount: 'gun' },
    { id: 'rockets', name: 'M-8 rockets', kind: 'rockets', mount: 'gun', muzzles, ammo: [{ shell: M8, count: 8 }], magazine: 4, byHandS: 13, reloadS: 0.6, dispersionMrad: 12 },
  ],
  turret: { pivot: PIVOT42, traverseDegS: 60, yawLimit: [-150, 150] },
  gun: { ...nkl26.gun, pivot: GUN42, elevMin: -8, elevMax: 20 },
} satisfies Partial<GroundDef>;

const { winterId: _, ...sled } = nkl26;
export const nkl42: GroundDef = { ...sled, ...change, id: 'nkl42', winterId: 'nkl42s', dims: [2, 2.56, 4.42], topKmh: 62, airscrew: { ...sled.airscrew!, thrustN: 3720 }, modules: [...inside, ...tracksOf(nkl26)], running };
export const nkl42s: GroundDef = { ...nkl26s, ...change, id: 'nkl42s', dims: [2, 2.56, 5.5], topKmh: 72, modules: [...inside, ...tracksOf(nkl26s)] };
