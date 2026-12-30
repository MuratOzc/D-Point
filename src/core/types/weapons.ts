import type { V3 } from './ids.ts';

export type ShellType =
  | 'AP' | 'APHE' | 'APCR' | 'APDS' | 'APFSDS' | 'HEAT' | 'HE' | 'HESH'
  | 'ATGM' | 'SAP' | 'HEVT' | 'ROCKET' | 'BOMB' | 'GBU' | 'IRAAM' | 'NUKE' | 'MG';
export type GuidanceKind = 'saclos' | 'laser' | 'ir' | 'none';

export interface ShellDef {
  id: string;
  name: string;
  type: ShellType;
  caliberMm: number;
  massKg: number;
  /** Muzzle / release velocity in m/s, true to life. */
  velocity: number;
  drag: number;
  pen: [number, number][];
  /** TNT-equivalent filler, kg. */
  tntKg: number;
  fuseMm?: number;
  fuseDelayM?: number;
  ricochet: [number, number, number];
  tracer: boolean;
  tracerColor?: number;
  motor?: { accel: number; burnS: number; topSpeed: number };
  guidance?: { kind: GuidanceKind; turnDegS: number; maxG: number; seekerDeg?: number; rangeM: number; lifeS: number };
  proximityM?: number;
  tandem?: boolean;
}

export type WeaponKind =
  | 'cannon' | 'autocannon' | 'mg' | 'atgm' | 'rockets' | 'bombs' | 'aam' | 'nuke';
export interface WeaponDef {
  id: string;
  name: string;
  kind: WeaponKind;
  /** 'gun' = aims with turret+gun; 'coax' = gun-mounted MG; 'roof' = turret-mounted MG; 'hull' = hull-mounted MG; 'fixed' = airframe/hull forward; 'pylon' = released. */
  mount: 'gun' | 'coax' | 'roof' | 'hull' | 'fixed' | 'pylon';
  /** Muzzle points in gun space (gun/coax), turret space (roof), or hull space (hull/fixed/pylon). Cycled per shot. */
  muzzles: V3[];
  ammo: { shell: ShellDef; count: number; limited?: true }[];
  reloadS: number;
  rpm?: number;
  magazine?: number;
  byHandS?: number;
  salvo?: number;
  salvos?: readonly number[];
  salvoGapS?: number;
  dispersionMrad: number;
  maxFireKmh?: number;
}
