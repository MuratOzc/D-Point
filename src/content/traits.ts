import type { SoundName } from './sounds/names.ts';
import type { AirId, GroundId, V3, VehicleId } from '../core/types/ids.ts';

export interface GroundTraits {
  livery: 'german' | 'soviet' | 'american' | 'nato' | 'british' | 'russian' | 'none';
  muzzleBrake: boolean;
  recoilM: number;
  /** Height above the ground of the highest gun, sight or hatch on the roof, without aerials. The camera stays over it. */
  crownM: number;
  burst: Burst;
  exhaust: readonly V3[] | 'tail';
  fuel: 'petrol' | 'diesel';
  engine: Engine;
  voice: GroundVoice;
  gunLoop: GunLoop | null;
  decal: Decal;
  flanker: boolean;
}
export interface AirTraits {
  topSpeed: number;
  engine: Engine;
  voice: AirVoice;
  gunLoop: GunLoop | null;
  gunnersLoop: boolean;
  plain: readonly [color: number, rough: number, metal: number];
  glass: readonly [tint: number, opacity: number];
  flaperon: number;
  decal: Decal;
}
export type Engine = 'vee' | 'radial' | 'turbine';

export interface Burst {
  cut: number;
  strips: number; len: number; curl: number;
  droop: number; side: number; from: number;
  swell: number;
}
const burst = (cut: number, strips: number, len: number, curl: number, droop: number, side: number, from: number, swell: number): Burst => ({ cut, strips, len, curl, droop, side, from, swell });

export type DecalGroup = 'hull' | 'turret' | 'gun';
export interface Spot { on: DecalGroup; x?: number; reach?: number; y: number; z: number; s: number; n?: V3; up?: V3; }
export type Decal = readonly [left: Spot, right?: Spot];
const at = (on: DecalGroup, y: number, z: number, s: number, more: Partial<Spot> = {}): Spot => ({ on, y, z, s, ...more });

export type Rev = readonly [name: SoundName, rpm: number];
export interface Motor {
  revs: readonly Rev[];
  idle: number;
  top: number;
  pitch: number;
  follow: number;
  quiet: number;
  loud: number;
}
export interface GroundVoice { motor: Motor; run: 'steel' | 'pad' | 'tyre' | 'ski'; turret: SoundName; autoloader?: boolean; }
export interface JetVoice { kind: 'jet'; pitch: number; whine: number; level: number; }
export interface PropVoice { kind: 'prop'; motor: Motor; }
export interface RotorVoice { kind: 'rotor'; twin?: boolean; pitch: number; level: number; tail: number | null; whine: number; }
export type AirVoice = JetVoice | PropVoice | RotorVoice;
export interface GunLoop { name: SoundName; rate: number; lufs: number; heavy: boolean; }

const PETROL: Motor = { revs: [['petrol_idle', 718], ['petrol_mid', 1500], ['petrol_high', 2600]], idle: 640, top: 2550, pitch: 1, follow: 1, quiet: -33, loud: -26.5 };
const V2: Motor = { revs: [['v2_idle', 576], ['v2_mid', 1250], ['v2_high', 2000]], idle: 620, top: 1950, pitch: 1, follow: 1, quiet: -32.5, loud: -26 };
const DIESEL: Motor = { revs: [['diesel_idle', 700], ['diesel_mid', 1500], ['diesel_high', 2300]], idle: 700, top: 2300, pitch: 1, follow: 1, quiet: -32.5, loud: -26.5 };
const TURBINE: Motor = { revs: [['turbine_idle', 0.35], ['turbine_high', 1]], idle: 0.33, top: 1.02, pitch: 1, follow: 0.3, quiet: -33, loud: -26.5 };
const V12: Motor = { revs: [['prop_v12_low', 1500], ['prop_v12_high', 2900]], idle: 900, top: 2950, pitch: 1, follow: 1, quiet: -32, loud: -24.5 };
const RADIAL4: Motor = { revs: [['prop_radial4', 2300]], idle: 1050, top: 2450, pitch: 1, follow: 1, quiet: -31, loud: -24.5 };
const M11: Motor = { revs: [['prop_m11_low', 800], ['prop_m11_high', 1600]], idle: 640, top: 1650, pitch: 1, follow: 1, quiet: -33.5, loud: -25.5 };

const PANTHER_PIPES: readonly V3[] = [[0.345, 2.0, -3.75], [-0.345, 2.0, -3.75]];
const STUBS: readonly V3[] = [[0.42, 1.86, -1.72], [0.26, 1.36, -1.72], [-0.26, 1.36, -1.72], [-0.42, 1.86, -1.72]], HIGH_STUBS = STUBS.map(([x, y, z]): V3 => [x, y + 0.21, z - 0.03]);
const SLED: Omit<GroundTraits, 'livery' | 'exhaust' | 'decal'> = {
  muzzleBrake: false, recoilM: 0, crownM: 2.42, burst: burst(0.43, 3, 0.05, 1.1, 0.12, 0.06, 0.2, 0.25), fuel: 'petrol', engine: 'radial',
  voice: { motor: M11, run: 'tyre', turret: 'turret_crank' }, gunLoop: null, flanker: false,
};
const nkl26: GroundTraits = { ...SLED, livery: 'soviet', exhaust: STUBS, decal: [at('hull', 0.98, 0.1, 0.62), at('hull', 1.12, 0.6, 0.6)] };
const nkl42: GroundTraits = { ...SLED, livery: 'none', exhaust: HIGH_STUBS, decal: [at('hull', 0.98, 0.1, 0.62), at('hull', 1.24, 0.24, 0.4)] };
const onSkis = (t: GroundTraits): GroundTraits => ({ ...t, voice: { ...t.voice, run: 'ski' } });

export const GROUND_TRAITS: Record<GroundId, GroundTraits> = {
  t34_85: {
    livery: 'soviet', muzzleBrake: false, recoilM: 0.3, crownM: 2.72, burst: burst(3.12, 4, 0.34, 1.25, 0.03, 0.02, 0.8, 0.16), exhaust: [[0.5, 1.05, -3.05], [-0.5, 1.05, -3.05]], fuel: 'diesel', engine: 'vee',
    voice: { motor: V2, run: 'steel', turret: 'turret_electric' }, gunLoop: null, flanker: false, decal: [at('turret', 2.02, -0.32, 0.9), at('turret', 2.0, 0.4, 0.86)],
  },
  sherman76: {
    livery: 'american', muzzleBrake: true, recoilM: 0.3, crownM: 3.4, burst: burst(2.98, 3, 0.32, 1.35, 0.02, -0.03, 0.7, 0.14), exhaust: 'tail', fuel: 'petrol', engine: 'vee',
    voice: { motor: { ...PETROL, pitch: 1.08, top: 2450 }, run: 'steel', turret: 'turret_hydraulic' }, gunLoop: null, flanker: false, decal: [at('turret', 2.42, -0.16, 0.84), at('turret', 2.42, -0.4, 0.82)],
  },
  tiger1: {
    livery: 'german', muzzleBrake: true, recoilM: 0.58, crownM: 2.95, burst: burst(3.3, 4, 0.4, 1.3, 0.03, -0.02, 0.8, 0.15), exhaust: [[0.375, 1.98, -3.1], [-0.375, 1.98, -3.1]], fuel: 'petrol', engine: 'vee',
    voice: { motor: { ...PETROL, pitch: 0.94 }, run: 'steel', turret: 'turret_hydraulic' }, gunLoop: null, flanker: false, decal: [at('turret', 2.2, -0.36, 0.8)],
  },
  panther_g: {
    livery: 'german', muzzleBrake: true, recoilM: 0.4, crownM: 2.97, burst: burst(3.62, 4, 0.36, 1.1, 0.05, 0.02, 0.9, 0.16), exhaust: PANTHER_PIPES, fuel: 'petrol', engine: 'vee',
    voice: { motor: PETROL, run: 'steel', turret: 'turret_hydraulic' }, gunLoop: null, flanker: false, decal: [at('turret', 2.22, 0.75, 0.82)],
  },
  panzer4h: {
    livery: 'german', muzzleBrake: true, recoilM: 0.4, crownM: 2.7, burst: burst(2.52, 4, 0.33, 1.2, 0.03, 0.03, 0.7, 0.16), exhaust: [[-0.11, 1.32, -2.8]], fuel: 'petrol', engine: 'vee',
    voice: { motor: { ...PETROL, pitch: 1.12 }, run: 'steel', turret: 'turret_electric' }, gunLoop: null, flanker: false, decal: [at('hull', 1.2, -0.35, 0.84)],
  },
  kv2: {
    livery: 'soviet', muzzleBrake: false, recoilM: 0.5, crownM: 3.21, burst: burst(2.1, 5, 0.38, 0.95, 0, 0.02, 0.3, 0.1), exhaust: [[0.46, 1.66, -2.1], [-0.46, 1.66, -2.1]], fuel: 'diesel', engine: 'vee',
    voice: { motor: { ...V2, pitch: 0.93 }, run: 'steel', turret: 'turret_electric' }, gunLoop: null, flanker: false, decal: [at('turret', 2.45, -0.35, 1.1), at('turret', 2.45, -0.35, 1.1)],
  },
  jagdpanther: {
    livery: 'german', muzzleBrake: true, recoilM: 0.55, crownM: 2.74, burst: burst(3.95, 3, 0.4, 1.2, 0.05, -0.03, 1.1, 0.16), exhaust: PANTHER_PIPES, fuel: 'petrol', engine: 'vee',
    voice: { motor: { ...PETROL, pitch: 0.98 }, run: 'steel', turret: 'turret_crank' }, gunLoop: null, flanker: false, decal: [at('hull', 2.06, 0.36, 0.8)],
  },
  m18: {
    livery: 'american', muzzleBrake: true, recoilM: 0.3, crownM: 2.77, burst: burst(2.38, 4, 0.3, 1.3, 0.02, 0.03, 0.6, 0.14), exhaust: 'tail', fuel: 'petrol', engine: 'radial',
    voice: { motor: { ...PETROL, pitch: 1.15, top: 2400 }, run: 'steel', turret: 'turret_hydraulic' }, gunLoop: null, flanker: true, decal: [at('turret', 1.94, -0.75, 0.94)],
  },
  wirbelwind: {
    livery: 'german', muzzleBrake: false, recoilM: 0.04, crownM: 2.92, burst: burst(1.18, 3, 0.1, 1.1, 0.3, 0.2, 0.55, 0.2), exhaust: [[-0.11, 1.32, -2.8]], fuel: 'petrol', engine: 'vee',
    voice: { motor: { ...PETROL, pitch: 1.12, quiet: -34, loud: -27.5 }, run: 'steel', turret: 'turret_crank' }, gunLoop: { name: 'gun_gsh', rate: 1.02, lufs: -17, heavy: true }, flanker: false, decal: [at('turret', 2.02, -0.75, 0.9)],
  },
  m24: {
    livery: 'american', muzzleBrake: false, recoilM: 0.25, crownM: 2.84, burst: burst(1.52, 4, 0.28, 1.25, 0.02, 0.03, 0.5, 0.15), exhaust: 'tail', fuel: 'petrol', engine: 'vee',
    voice: { motor: { ...PETROL, pitch: 1.2, top: 2500 }, run: 'steel', turret: 'turret_hydraulic' }, gunLoop: null, flanker: true, decal: [at('turret', 1.98, 0.02, 0.5)],
  },
  su100: {
    livery: 'soviet', muzzleBrake: false, recoilM: 0.52, crownM: 2.3, burst: burst(3.72, 4, 0.4, 1.2, 0.04, 0.02, 0.9, 0.15), exhaust: [[0.5, 1.05, -3.05], [-0.5, 1.05, -3.05]], fuel: 'diesel', engine: 'vee',
    voice: { motor: V2, run: 'steel', turret: 'turret_crank' }, gunLoop: null, flanker: false, decal: [at('hull', 1.46, 0.66, 0.74), at('hull', 1.42, 0.3, 0.62)],
  },
  stug3g: {
    livery: 'german', muzzleBrake: true, recoilM: 0.4, crownM: 2.4, burst: burst(2.3, 4, 0.33, 1.2, 0.03, -0.03, 0.7, 0.16), exhaust: [[0.34, 0.58, -2.63], [-0.34, 0.58, -2.63]], fuel: 'petrol', engine: 'vee',
    voice: { motor: { ...PETROL, pitch: 1.14 }, run: 'steel', turret: 'turret_crank' }, gunLoop: null, flanker: false, decal: [at('hull', 1.16, -1.46, 0.62)],
  },
  puma: {
    livery: 'german', muzzleBrake: true, recoilM: 0.3, crownM: 2.42, burst: burst(1.98, 3, 0.24, 1.25, 0.03, 0.02, 0.6, 0.18), exhaust: [[0.97, 1.21, -2.88], [-0.97, 1.21, -2.88]], fuel: 'diesel', engine: 'vee',
    voice: { motor: { ...DIESEL, pitch: 1.3, quiet: -34, loud: -28 }, run: 'tyre', turret: 'turret_crank' }, gunLoop: null, flanker: true, decal: [at('hull', 1.27, -0.02, 0.36)],
  },
  is1: {
    livery: 'soviet', muzzleBrake: false, recoilM: 0.3, crownM: 2.94, burst: burst(2.72, 4, 0.34, 1.2, 0.03, -0.02, 0.8, 0.16), exhaust: [[0.95, 1.76, -2.32], [-0.95, 1.76, -2.32]], fuel: 'diesel', engine: 'vee',
    voice: { motor: { ...V2, pitch: 0.95 }, run: 'steel', turret: 'turret_electric' }, gunLoop: null, flanker: false, decal: [at('turret', 2.12, 0.42, 0.7)],
  },
  m19: {
    livery: 'american', muzzleBrake: false, recoilM: 0.2, crownM: 2.98, burst: burst(2.1, 3, 0.18, 1.1, 0.14, 0.1, 0.8, 0.18), exhaust: [[1.4, 1.34, -1.0], [-1.4, 1.34, -1.0]], fuel: 'petrol', engine: 'vee',
    voice: { motor: { ...PETROL, pitch: 1.18, top: 2500 }, run: 'steel', turret: 'turret_hydraulic' }, gunLoop: null, flanker: false, decal: [at('turret', 2.0, -1.72, 0.5)],
  },
  brummbar: {
    livery: 'german', muzzleBrake: false, recoilM: 0.5, crownM: 2.62, burst: burst(0.87, 5, 0.22, 0.95, 0, -0.02, 0.2, 0.1), exhaust: [[0.03, 1.07, -3.05]], fuel: 'petrol', engine: 'vee',
    voice: { motor: { ...PETROL, pitch: 1.06 }, run: 'steel', turret: 'turret_crank' }, gunLoop: null, flanker: false, decal: [at('hull', 1.2, -0.25, 0.8)],
  },
  m26: {
    livery: 'american', muzzleBrake: true, recoilM: 0.32, crownM: 3.06, burst: burst(3.05, 4, 0.38, 1.25, 0.03, -0.02, 0.9, 0.15), exhaust: [[0, 1.18, -3.25]], fuel: 'petrol', engine: 'vee',
    voice: { motor: { ...PETROL, pitch: 1.05, top: 2500 }, run: 'steel', turret: 'turret_hydraulic' }, gunLoop: null, flanker: false, decal: [at('turret', 2.1, -0.75, 0.8)],
  },
  nkl26, nkl26s: onSkis(nkl26), nkl42, nkl42s: onSkis(nkl42),

  m1a2: {
    livery: 'nato', muzzleBrake: false, recoilM: 0.305, crownM: 3.34, burst: burst(3.7, 4, 0.38, 1.2, 0.035, 0.02, 0.8, 0.1), exhaust: [[0, 1.15, -4.05]], fuel: 'diesel', engine: 'turbine',
    voice: { motor: TURBINE, run: 'pad', turret: 'turret_hydraulic' }, gunLoop: null, flanker: false, decal: [at('hull', 0.97, 1.28, 0.5)],
  },
  leopard2a7: {
    livery: 'nato', muzzleBrake: false, recoilM: 0.32, crownM: 3.5, burst: burst(4.46, 3, 0.42, 1.1, 0.045, -0.02, 1, 0.1), exhaust: [[0.9, 1.2, -3.85], [-0.9, 1.2, -3.85]], fuel: 'diesel', engine: 'vee',
    voice: { motor: DIESEL, run: 'pad', turret: 'turret_electric' }, gunLoop: null, flanker: false, decal: [at('turret', 2.06, 0.42, 0.74)],
  },
  t90m: {
    livery: 'russian', muzzleBrake: false, recoilM: 0.28, crownM: 3.02, burst: burst(4.02, 4, 0.4, 1.3, 0.035, 0.03, 0.9, 0.1), exhaust: [[1.75, 1.15, -2.3]], fuel: 'diesel', engine: 'vee',
    voice: { motor: { ...V2, pitch: 1.05 }, run: 'steel', turret: 'turret_electric', autoloader: true }, gunLoop: null, flanker: false, decal: [at('hull', 0.94, -1.37, 0.94)],
  },
  t80bvm: {
    livery: 'russian', muzzleBrake: false, recoilM: 0.28, crownM: 2.86, burst: burst(4.02, 4, 0.38, 1.25, 0.04, -0.03, 0.9, 0.1), exhaust: [[0, 1.15, -3.6]], fuel: 'diesel', engine: 'turbine',
    voice: { motor: { ...TURBINE, pitch: 1.08 }, run: 'pad', turret: 'turret_electric', autoloader: true }, gunLoop: null, flanker: false, decal: [at('hull', 1.08, 0.27, 0.5)],
  },
  t72b3m: {
    livery: 'russian', muzzleBrake: false, recoilM: 0.28, crownM: 2.84, burst: burst(4.02, 3, 0.42, 1.2, 0.03, 0.03, 0.9, 0.1), exhaust: [[1.75, 1.15, -2.3]], fuel: 'diesel', engine: 'vee',
    voice: { motor: V2, run: 'steel', turret: 'turret_electric', autoloader: true }, gunLoop: null, flanker: false, decal: [at('hull', 1.05, 0.35, 0.5)],
  },
  challenger2: {
    livery: 'british', muzzleBrake: false, recoilM: 0.37, crownM: 3.4, burst: burst(4.6, 4, 0.36, 1.25, 0.04, 0.02, 1, 0.1), exhaust: 'tail', fuel: 'diesel', engine: 'vee',
    voice: { motor: { ...DIESEL, pitch: 0.95 }, run: 'pad', turret: 'turret_electric' }, gunLoop: null, flanker: false, decal: [at('turret', 2.04, 0.05, 0.6)],
  },
  altay: {
    livery: 'nato', muzzleBrake: false, recoilM: 0.32, crownM: 3.5, burst: burst(4.2, 4, 0.4, 1.15, 0.04, 0.02, 1, 0.1), exhaust: [[1.05, 1.36, -3.8], [-1.05, 1.36, -3.8]], fuel: 'diesel', engine: 'vee',
    voice: { motor: { ...DIESEL, pitch: 1.03 }, run: 'pad', turret: 'turret_electric' }, gunLoop: null, flanker: false, decal: [at('hull', 1.3, 0.77, 0.6)],
  },
  bmp2m: {
    livery: 'russian', muzzleBrake: false, recoilM: 0.04, crownM: 2.52, burst: burst(1.92, 3, 0.14, 1.1, 0.17, -0.08, 0.7, 0.2), exhaust: [[-1.4, 1.6, 0.6]], fuel: 'diesel', engine: 'vee',
    voice: { motor: { ...V2, pitch: 1.24, quiet: -34, loud: -28 }, run: 'steel', turret: 'turret_electric' }, gunLoop: null, flanker: true, decal: [at('hull', 1.285, 0.05, 0.5)],
  },
  m2a3: {
    livery: 'nato', muzzleBrake: false, recoilM: 0.03, crownM: 3.32, burst: burst(1.44, 3, 0.14, 1.1, 0.16, 0.07, 0.7, 0.2), exhaust: [[-1.2, 2.06, 1.24]], fuel: 'diesel', engine: 'vee',
    voice: { motor: { ...DIESEL, pitch: 1.16, quiet: -34, loud: -28 }, run: 'pad', turret: 'turret_electric' }, gunLoop: null, flanker: true, decal: [at('hull', 1.465, 0.42, 0.56)],
  },
  m901: {
    livery: 'nato', muzzleBrake: false, recoilM: 0, crownM: 3.45, burst: burst(0.6, 3, 0.1, 1, 0, 0, 0.3, 0.1), exhaust: [[-1.08, 1.99, 0.8], [-1.08, 1.99, 0.3]], fuel: 'diesel', engine: 'vee',
    voice: { motor: { ...DIESEL, pitch: 1.3, quiet: -34, loud: -28 }, run: 'pad', turret: 'turret_hydraulic' }, gunLoop: null, flanker: true, decal: [at('hull', 1.5, -1.6, 0.5)],
  },
  centauro: {
    livery: 'nato', muzzleBrake: true, recoilM: 0.71, crownM: 3.1, burst: burst(3.85, 4, 0.34, 1.25, 0.04, -0.03, 0.9, 0.1), exhaust: [[-1.46, 1.54, 1.3]], fuel: 'diesel', engine: 'vee',
    voice: { motor: { ...DIESEL, pitch: 1.22, quiet: -34, loud: -28 }, run: 'tyre', turret: 'turret_electric' }, gunLoop: null, flanker: true, decal: [at('hull', 1.6, 0.25, 0.4)],
  },
  sprutsd: {
    livery: 'russian', muzzleBrake: false, recoilM: 0.74, crownM: 3.3, burst: burst(4.3, 4, 0.4, 1.3, 0.04, 0.03, 1, 0.1), exhaust: [[1.06, 1.3, -3.42], [-1.06, 1.3, -3.42]], fuel: 'diesel', engine: 'vee',
    voice: { motor: { ...V2, pitch: 1.18, quiet: -34, loud: -28 }, run: 'steel', turret: 'turret_electric', autoloader: true }, gunLoop: null, flanker: true, decal: [at('hull', 1.45, -0.32, 0.46)],
  },
  gepard: {
    livery: 'nato', muzzleBrake: false, recoilM: 0.06, crownM: 3.56, burst: burst(3.02, 3, 0.16, 1.1, 0.14, 0.07, 1, 0.18), exhaust: 'tail', fuel: 'diesel', engine: 'vee',
    voice: { motor: { ...DIESEL, pitch: 1.04 }, run: 'pad', turret: 'turret_electric' }, gunLoop: { name: 'gun_gsh', rate: 0.72, lufs: -16.5, heavy: true }, flanker: false, decal: [at('gun', 2.12, -0.2, 0.66)],
  },
  tunguska: {
    livery: 'russian', muzzleBrake: false, recoilM: 0.04, crownM: 3.24, burst: burst(1.95, 3, 0.12, 1.1, 0.15, 0.08, 0.7, 0.2), exhaust: [[-0.76, 1.46, -3.95]], fuel: 'diesel', engine: 'vee',
    voice: { motor: { ...V2, pitch: 1.08 }, run: 'steel', turret: 'turret_hydraulic' }, gunLoop: { name: 'gun_gau8', rate: 1.05, lufs: -16.5, heavy: true }, flanker: false, decal: [at('gun', 2.4, -0.2, 0.5)],
  },
};

const CLEAR: AirTraits['glass'] = [0x8fa8a8, 0.18];
export const AIR_TRAITS: Record<AirId, AirTraits> = {
  p51d: {
    topSpeed: 172, engine: 'vee', voice: { kind: 'prop', motor: { ...V12, pitch: 1.02 } }, gunLoop: { name: 'gun_mgs', rate: 1, lufs: -18, heavy: false }, gunnersLoop: false,
    plain: [0xc6c9cb, 0.34, 1], glass: CLEAR, flaperon: 0, decal: [at('hull', -0.19, 1.5, 0.6)],
  },
  bf109k: {
    topSpeed: 168, engine: 'vee', voice: { kind: 'prop', motor: { ...V12, pitch: 0.95 } }, gunLoop: { name: 'gun_mixed', rate: 1, lufs: -17.5, heavy: true }, gunnersLoop: false,
    plain: [0x7d8a8d, 0.6, 0], glass: CLEAR, flaperon: 0, decal: [at('hull', 0.17, 0.34, 0.54)],
  },
  fw190a8: {
    topSpeed: 160, engine: 'radial', voice: { kind: 'prop', motor: { ...RADIAL4, pitch: 1.1 } }, gunLoop: { name: 'gun_mixed', rate: 1.05, lufs: -17, heavy: true }, gunnersLoop: false,
    plain: [0x7d8588, 0.6, 0], glass: CLEAR, flaperon: 0, decal: [at('hull', 0.1, 1.02, 0.56)],
  },
  la7: {
    topSpeed: 168, engine: 'radial', voice: { kind: 'prop', motor: { ...RADIAL4, pitch: 1.18 } }, gunLoop: { name: 'gun_mixed', rate: 1.1, lufs: -18, heavy: true }, gunnersLoop: false,
    plain: [0x7b8a92, 0.62, 0], glass: CLEAR, flaperon: 0, decal: [at('hull', 0.1, 0.3, 0.52)],
  },
  il2m: {
    topSpeed: 112, engine: 'vee', voice: { kind: 'prop', motor: { ...V12, pitch: 0.82, top: 2600 } }, gunLoop: { name: 'gun_mixed', rate: 0.94, lufs: -17.5, heavy: true }, gunnersLoop: false,
    plain: [0x56613c, 0.68, 0], glass: CLEAR, flaperon: 0, decal: [at('hull', 0.06, 1.02, 0.74)],
  },
  hs129: {
    topSpeed: 103, engine: 'radial', voice: { kind: 'prop', motor: { ...RADIAL4, pitch: 1.12, top: 2700 } }, gunLoop: { name: 'gun_mixed', rate: 0.86, lufs: -17, heavy: true }, gunnersLoop: false,
    plain: [0x434d3a, 0.64, 0], glass: CLEAR, flaperon: 0, decal: [at('hull', 0, 1.45, 0.5)],
  },
  b29: {
    topSpeed: 135, engine: 'radial', voice: { kind: 'prop', motor: RADIAL4 }, gunLoop: { name: 'gun_mgs', rate: 0.96, lufs: -20, heavy: false }, gunnersLoop: true,
    plain: [0xc4c7c9, 0.34, 1], glass: CLEAR, flaperon: 0, decal: [at('hull', 0.12, 5.6, 1.7, { reach: 1.7 })],
  },
  he177: {
    topSpeed: 118, engine: 'vee', voice: { kind: 'prop', motor: { ...V12, pitch: 0.74, top: 2700 } }, gunLoop: { name: 'gun_mixed', rate: 0.9, lufs: -19, heavy: false }, gunnersLoop: true,
    plain: [0x434d3a, 0.62, 0], glass: CLEAR, flaperon: 0, decal: [at('hull', 0, 4.1, 1.3, { reach: 1.2 })],
  },
  f16c: {
    topSpeed: 361, engine: 'turbine', voice: { kind: 'jet', pitch: 1, whine: -12, level: 0 }, gunLoop: { name: 'gun_m61', rate: 1, lufs: -17, heavy: true }, gunnersLoop: false,
    plain: [0x7c868d, 0.55, 0], glass: [0x6b5f3a, 0.34], flaperon: 0.35, decal: [at('hull', 1.3, -4.05, 1.36)],
  },
  su27: {
    topSpeed: 376, engine: 'turbine', voice: { kind: 'jet', pitch: 0.93, whine: -11, level: 1 }, gunLoop: { name: 'gun_gsh', rate: 0.93, lufs: -17, heavy: true }, gunnersLoop: false,
    plain: [0x9fb4bf, 0.55, 0], glass: [0x5f7274, 0.26], flaperon: 0.44, decal: [at('hull', 0.74, -6.39, 1.45)],
  },
  a10c: {
    topSpeed: 196, engine: 'turbine', voice: { kind: 'jet', pitch: 1.06, whine: -5, level: -2 }, gunLoop: { name: 'gun_gau8', rate: 1, lufs: -15.5, heavy: true }, gunnersLoop: false,
    plain: [0x838d93, 0.6, 0], glass: [0x64767a, 0.26], flaperon: 0, decal: [at('hull', 0.04, 1.9, 1.5)],
  },
  su25: {
    topSpeed: 262, engine: 'turbine', voice: { kind: 'jet', pitch: 1.04, whine: -10, level: -1 }, gunLoop: { name: 'gun_gau8', rate: 0.8, lufs: -16.5, heavy: true }, gunnersLoop: false,
    plain: [0x7c8557, 0.62, 0], glass: [0x64767a, 0.26], flaperon: 0, decal: [at('hull', 0, 3.6, 1.2)],
  },
  b2: {
    topSpeed: 240, engine: 'turbine', voice: { kind: 'jet', pitch: 0.84, whine: -16, level: -3 }, gunLoop: null, gunnersLoop: false,
    plain: [0x3b4146, 0.55, 0], glass: [0x1c2224, 0.85], flaperon: 0, decal: [at('hull', 1.2, 0.5, 2.0, { x: 1.16, n: [0.2, 1, 0], up: [0, 0, 1] })],
  },
  tu160: {
    topSpeed: 286, engine: 'turbine', voice: { kind: 'jet', pitch: 0.78, whine: -13, level: 3 }, gunLoop: null, gunnersLoop: false,
    plain: [0xdcdedb, 0.45, 0], glass: [0x1c2224, 0.85], flaperon: 0, decal: [at('hull', 1.1, 17, 1.0)],
  },
  ah64d: {
    topSpeed: 81, engine: 'turbine', voice: { kind: 'rotor', pitch: 1, level: 0, tail: 0, whine: 0 }, gunLoop: { name: 'gun_gsh', rate: 0.62, lufs: -17, heavy: true }, gunnersLoop: false,
    plain: [0x474b39, 0.68, 0], glass: [0x8fa8a8, 0.2], flaperon: 0, decal: [at('hull', -0.45, 1.9, 0.62)],
  },
  ka52: {
    topSpeed: 81, engine: 'turbine', voice: { kind: 'rotor', twin: true, pitch: 1, level: 0, tail: null, whine: 1 }, gunLoop: { name: 'gun_gsh', rate: 0.5, lufs: -17, heavy: true }, gunnersLoop: false,
    plain: [0x3a3f3b, 0.7, 0], glass: [0x8fa8a8, 0.2], flaperon: 0, decal: [at('hull', -0.42, 2.45, 0.6)],
  },
};

const ground: Partial<Record<VehicleId, GroundTraits>> = GROUND_TRAITS, air: Partial<Record<VehicleId, AirTraits>> = AIR_TRAITS;
export const groundTraits = (id: VehicleId): GroundTraits | null => ground[id] ?? null;
export const airTraits = (id: VehicleId): AirTraits | null => air[id] ?? null;
