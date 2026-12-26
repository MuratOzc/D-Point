import type { Quaternion, Vector3 } from 'three';
import type { GroupPose, Rng } from '../../core/math.ts';
import type { AirDef, GroundDef, VehicleDef } from '../../core/types/vehicles.ts';
import type { BattleMap } from '../../world/types.ts';
import type { ControlInput, Spam } from '../../core/types/input.ts';
import type { PlayerState, ShellState, VehicleState, WorldState } from '../../core/types/state.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { SimEvent } from '../../core/types/events.ts';
import type { Team, VehicleId } from '../../core/types/ids.ts';
import type { Fitness } from '../damage/index.ts';
import type { Ruins } from './structures.ts';
import type { Proof, Shot, Trail } from './film.ts';
import type { Patience } from './patience.ts';
import type { Stakes } from './size.ts';

export interface Blame { playerId: string; vehicleId: number; name: string; team: Team; defId: VehicleId; weapon: string; }
export interface DamageEntry { by: Blame; amount: number; at: number; }
export interface Burst { left: number; timer: number; }

export interface VehRt {
  v: VehicleState;
  def: VehicleDef;
  fit: Fitness;
  radius: number;
  dead: boolean;
  nuke: boolean;
  flapless?: boolean;
  rotorless?: boolean;
  trigger: boolean[];
  cool: number[];
  burst: (Burst | null)[];
  ammoCap: number[][];
  owed: number[][];
  quiet?: number;
  smokeSupply: number;
  fpeSupply: number;
  ranging: number;
  damage: Map<string, DamageEntry>;
  lastHitBy: DamageEntry | null;
  fireBy: Blame | null;
  proof?: Proof | null;
  lit?: Proof | null;
  rewardAt: Map<string, number>;
  scout: { by: string; until: number } | null;
  markAgainAt: number;
  outS: number;
  lockLos: boolean;
  lockCheck: number;
  flaredAt: number;
  turrets: { target: number; cool: number; burst: number; scan: number }[];
  history: Float64Array | null;
  poseAt: number;
  poseOf: number;
  poseBudget: number;
  recent?: { at: number; vel: Vector3; grounded: boolean }[];
  rammedAt?: Map<number, number>;
  ice?: { strain: number };
  stuck?: { id: number; n: number };
  fired?: { pos: Vector3; quat: Quaternion; turretYaw: number; gunPitch: number; spread: number; at: number; weapon: number };
  unshown?: number;
  bloom?: number;
  pace?: number;
  stood?: Vector3;
  fateRefused?: { n: number; at: number };
}
export interface ShellRt {
  s: ShellState;
  by: Blame;
  from: Vector3 | null;
  firstDt: number;
  life: number;
  rewind: number;
  guided: boolean;
  blocked: number;
  check: number;
  mark: Vector3;
  marked: boolean;
  decoy: Flare | null;
  bounced: boolean;
  shot: Shot | null;
  trail: Trail;
  clear: number;
  sinkMs: number;
}
export interface Flare { pos: Vector3; vel: Vector3; bornAt: number; }
export interface Barrage { x: number; z: number; r: number; startAt: number; left: number; by: Blame; }
export interface PlayerRt { patience: Patience; noticeAt: number; noticeText: string; }

export interface Core {
  readonly world: WorldState;
  readonly map: BattleMap;
  readonly rng: Rng;
  readonly inputs: Map<string, ControlInput>;
  readonly vehs: Map<number, VehRt>;
  readonly shells: Map<number, ShellRt>;
  readonly players: Map<string, PlayerRt>;
  readonly wear: Map<number, number>;
  readonly ruins: Ruins;
  readonly stakes: Stakes;
  readonly reportAt: Record<Team, number>;
  flares: Flare[];
  barrages: Barrage[];
  events: SimEvent[];
  nextId: number;
  tick: number;
  external: boolean;
  history: boolean;
}

export const emit = (c: Core, e: SimEvent): void => { c.events.push(e); };
export function notice(c: Core, to: string | null, text: string, tone: 'info' | 'good' | 'bad' = 'info'): void {
  if (to !== null) {
    const p = c.world.players.get(to), r = c.players.get(to);
    if (!p || p.bot || !r) return;
    if (r.noticeText === text && c.world.time - r.noticeAt < 1.5) return;
    r.noticeText = text;
    r.noticeAt = c.world.time;
  }
  emit(c, { t: 'notice', to, text, tone });
}
/** Alone, only what the own team of bots hears and sees is counted; bots themselves never are. */
export function may(c: Core, id: string, what: Spam): boolean {
  if (c.world.players.get(id)?.bot || (!c.external && what !== 'radio' && what !== 'mark')) return true;
  const { ok, waitS } = c.players.get(id)!.patience.ask(what, c.world.time);
  if (waitS > 0) emit(c, { t: 'wait', to: id, what, s: waitS });
  return ok;
}
export const inputOf = (c: Core, v: VehicleState): ControlInput | undefined => c.inputs.get(v.playerId);
export const playerOf = (c: Core, v: VehicleState): PlayerState | undefined => c.world.players.get(v.playerId);
export const blameOf = (v: VehicleState, weapon: string): Blame => ({ playerId: v.playerId, vehicleId: v.id, name: v.name, team: v.team, defId: v.defId, weapon });
export const mountOf = (def: VehicleDef): { turret: GroundDef['turret']['pivot']; gun: GroundDef['gun']['pivot'] } | null =>
  def.kind === 'ground' ? { turret: def.turret.pivot, gun: def.gun.pivot } : null;
export const isAir = (def: VehicleDef): def is AirDef => def.kind === 'air';
export const foeOf = (t: Team): Team => (t === 'blue' ? 'red' : 'blue');
export const kmh = (v: VehicleState): number => v.vel.length() * 3.6;
export type { GroupPose, Quaternion, ShellDef };
