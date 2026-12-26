import { Vector3 } from 'three';
import { DEG, type Rng } from '../../core/math.ts';
import type { BattleMap } from '../../world/types.ts';
import type { ControlInput, PlayerAction } from '../../core/types/input.ts';
import type { GroundDef, VehicleDef } from '../../core/types/vehicles.ts';
import type { VehicleState, WorldState } from '../../core/types/state.ts';
import type { MatchSim } from '../match/index.ts';
import type { Board } from './board.ts';
import type { Nature } from './nature.ts';
import type { Difficulty, Skill } from './skill.ts';

export type BotTask = 'fight' | 'attack' | 'hold' | 'repair' | 'resupply' | 'patrol' | 'strike' | 'home';
export interface CrewTask { task: BotTask; site?: string; }
export interface Ctx<D extends VehicleDef = VehicleDef> {
  sim: MatchSim;
  world: WorldState;
  map: BattleMap;
  board: Board;
  me: VehicleState;
  def: D;
  skill: Skill;
  nature: Nature;
  difficulty: Difficulty;
  rng: Rng;
  playerId: string;
  now: number;
  dt: number;
  input: ControlInput;
  actions: PlayerAction[];
}
const f = new Vector3();
export const yawOf = (v: VehicleState): number => {
  f.set(0, 0, 1).applyQuaternion(v.quat);
  return Math.atan2(f.x, f.z);
};
export const arcOf = (def: GroundDef): number => { const lim = def.turret.yawLimit; return lim && lim[1] < 45 ? lim[1] * DEG : 0; };
export const flatDist = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);
export const headingTo = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.atan2(b.x - a.x, b.z - a.z);
