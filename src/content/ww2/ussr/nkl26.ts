import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate, type PlateSpec } from '../../blueprint.ts';
import { dt } from '../rounds.ts';
import { barrel, crew, loftPlates, mod, panel, ringDeck, tracks } from '../shape.ts';

const ROOF = 1.55, RING_Z = 0.52, RING = 0.41, MUZZLE = 0.58;
export const PIVOT: V3 = [0, ROOF, RING_Z], GUN: V3 = [0, 0.22, 0.34];
export const halfWidth = (y: number): number => 0.35 + (0.15 * (y - 0.42)) / (ROOF - 0.42);
const frame = (yt: number, zt: number, yl: number, zl: number): { top: V3; low: V3 } => ({ top: [halfWidth(yt), yt, zt], low: [halfWidth(yl), yl, zl] });
export const NKL_FRAMES: { top: V3; low: V3 }[] = [
  frame(ROOF, 1.36, 0.42, 2), frame(ROOF, 1.02, 0.325, 1.62), frame(ROOF, 0.02, 0.32, 0.02), frame(1.463, -0.42, 0.32, -0.42),
  frame(1.24, -0.88, 0.32, -0.88), frame(0.9, -1.325, 0.325, -1.3), frame(0.55, -1.61, 0.35, -1.69),
];
const flip = ([x, y, z]: V3): V3 => [-x, y, z];
const rings = NKL_FRAMES.map(({ top, low }): V3[] => [low, top, flip(top), flip(low)]).reverse();
const PLY: PlateSpec = { mm: 10, mat: 'structural', ke: 0.14, ce: 0.14 };
const ply = (name: string): PlateSpec => ({ ...PLY, name });
const deck = rings.length - 3;

export const NKL_SHIELD: [deg: number, top: number][] = [[-53, 0.36], [-33, 0.445], [-11, 0.445], [11, 0.445], [33, 0.445], [53, 0.36]];
export const SHIELD_R = 0.446;
const around = (deg: number, y: number): V3 => [Math.sin((deg * Math.PI) / 180) * SHIELD_R, y, Math.cos((deg * Math.PI) / 180) * SHIELD_R];
const shield = NKL_SHIELD.slice(0, -1).flatMap(([a, ha], i) => {
  const [b, hb] = NKL_SHIELD[i + 1]!, spec: PlateSpec = { mm: 6, name: 'Gun shield', hidden: true };
  return [plate(`shield_${i}`, 'turret', [around(a, 0), around(b, 0), around(b, hb), around(a, ha)], spec, [0, 0.2, 0])];
});

const plates = [
  ...panel('Front plate', 'hull', 'x', { y: 0.42, o: 2.0, lo: -0.35, hi: 0.35 }, { y: ROOF, o: 1.36, lo: -0.5, hi: 0.5 }, { mm: 10, hidden: true }, [
    { id: 'visor', name: "Driver's visor box", mm: 10, ke: 0.7, hidden: true, lo: -0.18, hi: 0.18, v0: 0.69, v1: 0.85 },
  ]),
  ...loftPlates('hull', 'hull', rings, (side, level) => (side === 1 && level === deck ? null : { ...ply(side === 1 ? 'Plywood roof' : side === 3 ? 'Plywood floor' : side === 0 ? 'Left plywood side' : 'Right plywood side'), hidden: true }), [0, 0.95, 0]),
  plate('stern', 'hull', rings[0]!, { ...ply('Plywood stern'), hidden: true }, [0, 0.9, 0]),
  ...ringDeck('ring_deck', 'hull', ROOF, [[0.5, 1.02], [0.5, 0.02], [-0.5, 0.02], [-0.5, 1.02]], [0, RING_Z], RING, { ...ply('Plywood roof'), hidden: true }),
  ...shield,
];

export const running = { gauge: 1.74, contactLength: 3, trackWidth: 0.33, wheelRadius: 0.36, wheelCount: 2, clearance: 0.33 };
const parts = (gauge: number, left: string, right: string, w: number, h: number, len: number, gap: number, z: number, shape: 'box' | 'cylX') => [
  mod('engine', 'engine', 'M-11G radial', 'hull', [0, 1.66, -1.76], [0.92, 0.92, 0.34], 45, { shape: 'cylZ' }),
  mod('propeller', 'transmission', 'Propeller', 'hull', [0, 1.66, -2.04], [1.3, 1.3, 0.1], 40, { shape: 'cylZ' }),
  mod('fuel_main', 'fuel', 'Main fuel tank', 'hull', [0, 0.72, -0.72], [0.5, 0.5, 0.8], 30),
  mod('fuel_top', 'fuel', 'Reserve fuel tank', 'hull', [0, 1.66, -1.08], [0.4, 0.4, 0.5], 25),
  mod('breech', 'breech', 'DT receiver', 'gun', [0, 0, -0.12], [0.09, 0.14, 0.42], 30),
  barrel(0.12, MUZZLE, 0.05, 25),
  mod('traverse', 'traverse', 'Gun ring', 'turret', [0, 0.03, -0.37], [0.3, 0.06, 0.08], 25),
  mod('elevation', 'elevation', 'Gun pintle', 'turret', [0, 0.12, 0.34], [0.07, 0.16, 0.07], 25),
  mod('optics', 'optics', 'Ring sight', 'gun', [0, 0.11, 0.05], [0.05, 0.06, 0.3], 15),
  ...tracks(gauge, w, h, len, 30, z).map((m) => ({ ...m, gap, shape, name: m.type === 'track_l' ? left : right })),
];

export const nkl26: GroundDef = {
  kind: 'ground', id: 'nkl26', winterId: 'nkl26s', era: 'ww2', name: 'NKL-26', short: 'NKL-26', nation: 'USSR', cls: 'light', cost: 40,
  blurb: 'A plywood box, a machine gun and the back half of a biplane. On snow it stands on skis, everywhere else somebody has found it four wheels. It cannot hurt a tank. It can arrive before one.',
  tips: [
    'The one armour plate is in front. The rest is furniture.',
    'You cannot kill a tank, so do not argue with one. Take the site, scout, and be gone.',
    'It hardly brakes and does not turn on the spot. Reverse is the commander pushing.',
  ],
  dims: [2, 2.36, 4.1], paint: { base: 0x494c31, camo: [0x494c31, 0x494c31], roughness: 0.84, metal: 0.02 },
  crew: [
    crew('driver', 'Driver', 'hull', [0, 0.86, 0.98], [0.46, 0.9, 0.52]),
    crew('gunner', 'Commander and gunner', 'turret', [0, -0.28, -0.12], [0.44, 1.56, 0.34]),
  ],
  modules: parts(1.74, 'Left wheels', 'Right wheels', 0.16, 0.72, 3.72, 2.28, 0, 'cylX'),
  plates,
  weapons: [{ ...dt([0, 0, MUZZLE], 1008, 'main', '7.62 mm DT'), mount: 'gun' }],
  massT: 1.26, powerHp: 110, topKmh: 62, reverseKmh: 5, hullTraverseDegS: 34, neutralSteer: false, wheeled: true,
  airscrew: { thrustN: 3350, diameterM: 2.4 },
  running,
  turret: { pivot: PIVOT, traverseDegS: 70, yawLimit: [-150, 150] },
  gun: { pivot: GUN, elevMin: -10, elevMax: 45, elevDegS: 40, barrelLength: MUZZLE, barrelRadius: 0.016, stabilizer: 'none', byHand: true },
  optics: { zooms: [1.5, 3], lrf: false, thermal: 0, commander: true }, smokeSalvos: 0, fpe: 1,
};

const { wheeled: _, winterId: __, ...rest } = nkl26;
export const nkl26s: GroundDef = {
  ...rest, id: 'nkl26s', skis: true, dims: [2, 2.36, 5.5], topKmh: 75,
  modules: parts(1.65, 'Left skis', 'Right skis', 0.34, 0.24, 5.5, 0.48, 0.155, 'box'), running: { ...running, gauge: 1.65, wheelRadius: 0.12 },
};
export const tracksOf = (d: GroundDef): GroundDef['modules'] => d.modules.filter((m) => m.type === 'track_l' || m.type === 'track_r');
