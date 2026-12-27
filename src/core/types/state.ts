import type { Quaternion, Vector3 } from 'three';
import type { Team, Era, Blocs, MapId, ZoneId, V3, VehicleId } from './ids.ts';
import type { ShellDef } from './weapons.ts';
import type { WeatherNow, WeatherPlan } from './weather.ts';

export interface WeaponState {
  ammo: number[];
  /** Ammo index currently in the breech, and the one to load next. */
  loaded: number;
  next: number;
  reload: number;
  reloadTotal: number;
  magazine: number;
  muzzle: number;
  salvo?: number;
}
export interface PartState { hp: number; max: number; }
export interface Tow { otherId: number; mine: V3; theirs: V3; lengthM: number; }
export type FlapSetting = 0 | 1 | 2 | 3;
export type RepairKind = 'none' | 'repair' | 'extinguish' | 'crew';

export interface Dress {
  foliage: 0 | 1 | 2 | 3;
  decal: string | null;
}
export interface VehicleLook extends Dress { paint: string | null; }
export type Paints = Partial<Record<VehicleId, string>>;
export interface VehicleState {
  id: number;
  defId: VehicleId;
  look?: VehicleLook;
  playerId: string;
  name: string;
  bot: boolean;
  team: Team;
  alive: boolean;
  bornAt: number;
  diedAt: number;
  deathCause: DeathCause | null;
  pos: Vector3;
  quat: Quaternion;
  vel: Vector3;
  /** Body-frame angular velocity rad/s. */
  angVel: Vector3;
  /** Radians, + = left (counter-clockwise from above), relative to hull. */
  turretYaw: number;
  /** Radians, + = up. */
  gunPitch: number;
  trackL: number;
  trackR: number;
  rpm: number;
  gear: number;
  grounded: boolean;
  spread: number;
  tow?: Tow | null;
  throttle: number;
  afterburner: boolean;
  gLoad: number;
  aoa: number;
  stick: Vector3;
  gearDown: boolean;
  flaps?: number;
  flapsSet?: FlapSetting;
  gEffect: number;
  flares: number;
  fuel?: number;
  weapons: WeaponState[];
  activeWeapon: number;
  crew: PartState[];
  modules: PartState[];
  fire: number;
  repair: { kind: RepairKind; left: number; total: number };
  service?: { repair: number; rearm: number; fuel: number; left: number } | null;
  fpe: number;
  smoke: number;
  rangeM: number | null;
  lock: { targetId: number; progress: number } | null;
  spottedUntil: number;
  loudUntil?: number;
  invulnerableUntil: number;
}
export type DeathCause = 'ammo' | 'crew' | 'fire' | 'overpressure' | 'crash' | 'breakup' | 'nuke' | 'bailout' | 'drowned' | 'fuel';

export interface ShellState {
  id: number;
  def: ShellDef;
  ownerId: number;
  team: Team;
  pos: Vector3;
  vel: Vector3;
  age: number;
  dist: number;
  targetId: number | null;
}
export interface SmokeCloud {
  id: number; pos: Vector3; radius: number;
  /** When the grenade bursts; in the future while it still flies. */
  bornAt: number; lifeS: number; growS: number; drift: V3;
}
export interface Crater { x: number; z: number; radius: number; depth: number; wall?: { id: number; y: number }; shift?: { id: number; y: number; yaw: number; tip: number; lean: readonly [x: number, z: number] }; }

export interface ZoneState {
  id: ZoneId;
  x: number;
  z: number;
  radius: number;
  /** -1 = fully red, +1 = fully blue. */
  control: number;
  owner: Team | null;
  blueIn: number;
  redIn: number;
}

export interface PlayerState {
  id: string;
  name: string;
  team: Team;
  bot: boolean;
  vehicleId: number | null;
  sp: number;
  score: number;
  kills: number;
  airKills: number;
  assists: number;
  deaths: number;
  captures: number;
  respawnAt: number;
  artilleryAt: number;
  nukeReady: boolean;
  nukeUsed: boolean;
  ping: number;
  fought?: boolean;
  choosing?: boolean;
  fielded?: VehicleId | null;
}

export type MatchPhase = 'warmup' | 'battle' | 'ended';

export interface WorldState {
  time: number;
  era: Era;
  mapId: MapId;
  weatherPlan: WeatherPlan;
  weather: WeatherNow;
  phase: MatchPhase;
  tickets: Record<Team, number>;
  stake: number;
  winner: Team | null;
  endReason: 'tickets' | 'nuke' | 'time' | null;
  clock: number;
  lastsS: number;
  sidesUntil: number;
  places?: number;
  groundOnly?: boolean;
  zones: ZoneState[];
  players: Map<string, PlayerState>;
  vehicles: Map<number, VehicleState>;
  shells: Map<number, ShellState>;
  smokes: SmokeCloud[];
  craters: Crater[];
  destroyed: Set<number>;
  burning: Map<number, number>;
  sleds?: boolean;
  blocs?: Blocs;
}
