import type { ArmorPlate, CrewDef, ModuleDef } from './armour.ts';
import type { Era, V3, GroundId, AirId, VehicleClass } from './ids.ts';
import type { ShellDef, WeaponDef } from './weapons.ts';

export interface VehicleDefBase {
  era: Era;
  name: string;
  short: string;
  nation: string;
  cls: VehicleClass;
  cost: number;
  blurb: string;
  tips: string[];
  crew: CrewDef[];
  modules: ModuleDef[];
  plates: ArmorPlate[];
  weapons: WeaponDef[];
  /** Overall dimensions in metres: [width x, height y, length z (hull, without gun)]. */
  dims: V3;
  paint: { base: number; camo: [number, number]; roughness?: number; metal?: number };
}
export interface GroundDef extends VehicleDefBase {
  kind: 'ground';
  id: GroundId;
  massT: number;
  powerHp: number;
  topKmh: number;
  reverseKmh: number;
  hullTraverseDegS: number;
  neutralSteer: boolean;
  wheeled?: boolean;
  skis?: boolean;
  airscrew?: { thrustN: number; diameterM: number };
  winterId?: GroundId;
  running: {
    gauge: number;
    contactLength: number;
    trackWidth: number;
    wheelRadius: number;
    wheelCount: number;
    clearance: number;
    /** Height of the centre of gravity, where the overall height misleads. */
    cgM?: number;
  };
  turret: {
    /** Turret ring centre in hull space. Turret space = hull space translated here, rotated about Y. */
    pivot: V3;
    traverseDegS: number;
    yawLimit?: [number, number];
  };
  gun: {
    /** Trunnion in turret space. Gun space = turret space translated here, pitched. Bore along +Z. */
    pivot: V3;
    elevMin: number;
    elevMax: number;
    elevDegS: number;
    barrelLength: number;
    barrelRadius: number;
    stabilizer: 'none' | 'vertical' | 'full';
  byHand?: boolean;
    /** An arm on the turret that carries the gun. It lies down behind the turned turret while driving; `hinge` in turret space. */
    fold?: { hinge: V3; swingDeg: number; seconds: number };
  };
  optics: { zooms: [number, number]; lrf: boolean; thermal: 0 | 1 | 2 | 3; commander: boolean };
  smokeSalvos: number;
  fpe: number;
}
export interface AirDef extends VehicleDefBase {
  kind: 'air';
  id: AirId;
  massKg: number;
  wingArea: number;
  wingSpan: number;
  aero: { clAlpha: number; clMax: number; cd0: number; k: number; machCrit: number };
  thrust: { dry: number; wet: number; prop: boolean };
  rates: { rollDegS: number; pitchDegS: number; yawDegS: number };
  gLimit: [neg: number, pos: number];
  /** Airframe breaks up above this (m/s IAS). */
  vne: number;
  stallMs: number;
  cornerMs: number;
  engines: V3[];
  cockpit: V3;
  gearHeight: number;
  flaps?: {
    steps: [set: 1 | 2 | 3, deg: number][];
    limits: [deg: number, ms: number][];
    lift: number;
    drag: number;
    runS: number;
    auto?: true;
    yields?: true;
  };
  flares: number;
  radar?: { rangeM: number; coneDeg: number };
  turrets?: { pivot: V3; dir: V3; arcDeg: number; rpm: number; shell: ShellDef; rangeM: number }[];
  alwaysLoaded?: true;
  nuclear?: boolean;
  tailwheel?: true;
  rotor?: {
    radius: number;
    blades: number;
    chord: number;
    rpm: number;
    hub: V3;
    coaxial?: number;
    inertia: number;
    powerW: number;
    plate: number;
    yawInertia: number;
    tail?: { hub: V3; radius: number; blades: number; chord: number; rpm: number };
    wheels: readonly [main: V3, single: V3];
    chin?: { weapon: number; foot: V3; yaw: readonly [right: number, left: number]; up: number; down: number; slewDegS: number };
    hull: V3[];
  };
}
export type VehicleDef = GroundDef | AirDef;
