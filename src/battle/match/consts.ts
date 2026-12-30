import { Vector3 } from 'three';
import type { BattleMap } from '../../world/types.ts';
import type { Blocs, Era, VehicleClass } from '../../core/types/ids.ts';
import type { ControlInput } from '../../core/types/input.ts';
import type { DeathCause, WorldState } from '../../core/types/state.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { WeatherPlan } from '../../core/types/weather.ts';
import type { Stakes } from './size.ts';

export const TICK = 1 / 60;
export const RESPAWN_S = 5;
export const WARMUP_S = 8;
export const MUSTER_S = 15;
export const BATTLE_S = 1500;
export const RESTART_S = 15;
export const LAST_S = 6;
type Course = Pick<WorldState, 'phase' | 'clock' | 'endReason'>;
export const lastStand = (w: Course): boolean => w.phase === 'ended' && w.endReason !== 'nuke' && w.clock > RESTART_S;
/** Crews may deploy before a battle, but nobody drives off until its last seconds. */
export const held = (w: Course): boolean => w.phase === 'warmup' && w.clock > WARMUP_S;
export const armed = (w: Course): boolean => w.phase === 'battle' || lastStand(w);

export const SP = {
  start: 320,
  trickle: 0.5,
  /** Waiting pays only up to this; everything dearer has to be earned. Must stay below the cheapest aircraft. */
  idleCap: 300,
  floorS: 15,
  artillery: 150,
  max: 3000,
};
export const REWARD = {
  hit: [6, 10], critical: [22, 25], kill: [80, 100], airKill: [130, 150], killCostShare: 0.35, airCostShare: 0.15, assist: [55, 60],
  capture: [120, 120], neutralize: [40, 50], scout: [10, 10], scoutAgainS: 60, scoutAssist: [40, 50], support: [35, 40], nuke: [0, 1500],
} as const;
export const CREDIT_S = 30;
export const ASSIST_SHARE = 0.25;

export const TICKET_LOSS: Record<VehicleClass, number> = { medium: 29, heavy: 32, mbt: 19, td: 21, ifv: 15, spaa: 14, light: 5, fighter: 13, attacker: 16, helicopter: 16, bomber: 24 };
export const BLEED = [0, 0.3, 0.6, 1.1];
export const CAPTURE_S = 15;
export const CAPTURE_DECAY_S = 45;

export const SPAWN_PROTECT_S = 10;
export const BOUNDARY_S = 10;
export const WRECK_S = 90;
export const WRECK_CAP = 24;
export const CRATER_CAP = 200;
export const CRATER_MIN_TNT = 0.5;
export const SHELL_CAP = 700;
export const HISTORY_S = 0.4;
export const REWIND_FADE_S = 0.5;
export const SPOT_S = 20;
export const CONVERGENCE_M = 400;
export const AIR_CEILING_M = 7000;

export const ARTY = { cooldownS: 60, delayS: 6, overS: 10, rounds: 12, nearM: 300, leastM: 20, farM: 2500, mostM: 80, spawnGuardM: 220 };
export const NUKE = { fallS: 25, burstAglM: 60, minAglM: 120, viewS: 14, hitRadiusM: 2.5, hp: 100 };

export const ARTY_SHELL: ShellDef = {
  id: 'arty_he', name: 'Artillery HE', type: 'HE', caliberMm: 122, massKg: 22, velocity: 300, drag: 0.00006, pen: [[0, 30]], tntKg: 3.4, ricochet: [80, 85, 90], tracer: false,
};
export const DEFAULT_NUKE: ShellDef = {
  id: 'nuke', name: 'Atomic bomb', type: 'NUKE', caliberMm: 700, massKg: 4000, velocity: 2, drag: 0.00002, pen: [[0, 100]], tntKg: 15e6, ricochet: [80, 85, 90], tracer: false,
};
export const CAUSE_LABEL: Record<DeathCause, string> = {
  ammo: 'Ammunition detonated', crew: 'Crew knocked out', fire: 'Burned out', overpressure: 'Overpressure', crash: 'Crashed', breakup: 'Airframe breakup',
  nuke: 'Nuclear strike', bailout: 'Bailed out', drowned: 'Drowned', fuel: 'Fuel explosion',
};

export interface MatchOptions {
  era: Era;
  map: BattleMap;
  weather: WeatherPlan;
  seed: number;
  stakes?: Stakes;
  tickets?: number;
  durationS?: number;
  warmupS?: number;
  /** How long sides can be changed. */
  sidesS?: number;
  externalMovement?: boolean;
  sleds?: boolean;
  blocs?: Blocs;
  places?: number;
  groundOnly?: boolean;
}
export const neutralInput = (): ControlInput => ({ throttle: 0, steer: 0, brake: false, aim: new Vector3(0, 0, 1), pitch: 0, roll: 0, yaw: 0, zeroM: 0, fire: false, fireSecondary: false, freeLook: false });
