import type { Vector3 } from 'three';
import type { VehicleLook } from './state.ts';

export interface ControlInput {
  /** Ground: -1 reverse .. 1 forward. Air: throttle target 0..1.1 (above 1 = WEP/afterburner). */
  throttle: number;
  steer: number;
  brake: boolean;
  aim: Vector3;
  /** Direct axis overrides for aircraft, -1..1, 0 = let the instructor fly. pitch + = nose up, roll + = right, yaw + = right. */
  pitch: number;
  roll: number;
  yaw: number;
  zeroM: number;
  fire: boolean;
  fireSecondary: boolean;
  freeLook: boolean;
}
export type PlayerAction =
  | { type: 'selectWeapon'; weapon: number }
  | { type: 'salvo'; weapon: number; count: number }
  | { type: 'selectAmmo'; weapon: number; ammo: number }
  | { type: 'repair' } | { type: 'extinguish' } | { type: 'smoke' } | { type: 'range' }
  | { type: 'scout'; targetId: number } | { type: 'flares' } | { type: 'gear' } | { type: 'flaps' } | { type: 'lock' }
  | { type: 'tow' }
  | { type: 'artillery'; x: number; z: number }
  | { type: 'ping'; x: number; z: number }
  | { type: 'radio'; msg: RadioMsg }
  | { type: 'chat'; text: string; teamOnly: boolean }
  | { type: 'bail' };
export const RADIO_MSGS = [
  'attackA', 'attackB', 'attackD', 'defendA', 'defendB', 'defendD', 'cover', 'artillery', 'follow', 'letsGo', 'retreat', 'watchMark',
  'yes', 'no', 'thanks', 'sorry', 'goodShot', 'repairMe', 'towMe',
] as const;
export type RadioMsg = (typeof RADIO_MSGS)[number];
export type Spam = 'chat' | 'radio' | 'mark' | 'scout' | 'tow' | 'bail' | 'side' | 'vote' | 'join' | 'create' | 'name';
export interface SpawnOptions {
  point: number | 'air' | 'runway';
  /** Rounds carried of each type of the main gun, index-matched to its `ammo`. Left out: the usual full mix. */
  ammo?: readonly number[];
  stores?: 'guns' | 'full';
  nuke?: boolean;
  look?: VehicleLook;
}
