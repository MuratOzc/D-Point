import type { PlayerAction, SpawnOptions, Spam } from '../../core/types/input.ts';
import type { Blocs, Era, MapId, Team, VehicleId, V3 } from '../../core/types/ids.ts';
import type { Ballot, BattleSize, BotFill, LobbyInfo } from '../../core/types/lobby.ts';
import type { FlapSetting, MatchPhase, PlayerState, VehicleState, Crater, SmokeCloud } from '../../core/types/state.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { WeatherPlan } from '../../core/types/weather.ts';
import type { BotTask } from '../../battle/bots/index.ts';
import type { Wish } from '../sides.ts';
import type { PoseArray } from './pose.ts';

export type { Ballot };
export const PROTOCOL = 21;
export const SNAP_HZ = 30;
export const INPUT_HZ = 30;
export const RESUME_S = 30;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 24;
export const MAX_CLIENT_BYTES = 4096;
export const NAME_LEN = 18;
export const LOBBY_NAME_LEN = 32;
export const CHAT_LEN = 160;
export const NO_SLOT = 255;

export type ClientMsg =
  | { t: 'hello'; v: number; data: number; name: string; who: string | null }
  | { t: 'name'; name: string }
  | { t: 'list' }
  | { t: 'join'; lobby: string; token: string | null; side: Wish; by: string | null }
  | { t: 'create'; name: string; era: Era; sleds?: boolean; countries?: boolean; max: number; map: MapId | null; private: boolean; bots: BotFill }
  | { t: 'side'; side: Wish }
  | { t: 'kick'; player: string }
  | { t: 'vote'; map: MapId }
  | { t: 'leave' }
  | { t: 'ready'; match: number; map?: string }
  /** The battle is on the screen, not only its map in memory. */
  | { t: 'here'; match: number }
  | { t: 'spawn'; req: number; def: VehicleId; opts: SpawnOptions }
  | { t: 'take'; req: number; vehicle: number }
  | { t: 'ride'; vehicle: number | null }
  | { t: 'act'; a: PlayerAction }
  | { t: 'crush'; ids: number[] };

export interface LobbySeat { id: string; name: string; host: boolean; private: boolean; origin: string | null; me: string; max: number; size?: BattleSize; bots: BotFill; side: Team; choosing: boolean; note?: string; }
export interface OfferWire { id: number; rounds: number; fuel?: number; task: BotTask; site?: string; }
export type PlayerWire = Partial<PlayerState> & { id: string };
export type Changes<T> = { [K in keyof T]?: T[K] | null };
export type StatChange = Changes<Omit<StatWire, 'own'>> & { id: number; own?: Changes<NonNullable<StatWire['own']>> };
export interface WorldWire {
  tickets: [number, number];
  clock: number;
  phase: MatchPhase;
  sides: number;
  winner: Team | null;
  end: 'tickets' | 'nuke' | 'time' | null;
  zones: [control: number, owner: Team | null, blueIn: number, redIn: number][];
}
export interface StatWire {
  id: number;
  alive: boolean;
  diedAt: number;
  cause: VehicleState['deathCause'];
  fire: number;
  mods: number[];
  aw: number;
  spot: number;
  inv: number;
  crew?: number[];
  era?: number[];
  stores?: [weapon: number, ammo: number[], muzzle: number][];
  tow?: [number, number, V3, V3];
  own?: {
    weapons: { ammo: number[]; loaded: number; next: number; ready: number; total: number; mag: number; muzzle: number; salvo?: number }[];
    repair: [kind: VehicleState['repair']['kind'], until: number, total: number];
    fpe: number; smoke: number; flares: number;
    fuel?: number;
    service?: [number, number, number, number];
    range: number | null;
    lock: [number, number] | null;
  };
}
export interface VehicleWire {
  id: number; slot: number; def: VehicleId; player: string; name: string; team: Team; born: number; gear: boolean; flaps?: [at: number, set: FlapSetting];
  look?: [foliage: number, decal: string | null, paint: string | null];
  pose: PoseArray;
  stat: StatWire;
  wheel?: { throttle: number; steer: number; brake: boolean; aim: V3; lagS: number };
}
export type ShellRef = number | ShellDef;
export interface ShellWire { id: number; ref: ShellRef; owner: number; team: Team; pos: V3; vel: V3; age: number; target: number | null; }
export interface ChatWire { time: number; by: string; team: Team; text: string; teamOnly: boolean; }

export type ServerMsg =
  | { t: 'hi'; v: number }
  | { t: 'refuse'; reason: string; fatal: boolean }
  | { t: 'lobbies'; list: LobbyInfo[] }
  | { t: 'lobby'; l: LobbySeat }
  | { t: 'ballot'; b: Ballot }
  | { t: 'match'; match: number; lobby: string; me: string; token: string; map: MapId; era: Era; sleds?: boolean; groundOnly?: boolean; places?: number; small?: boolean; blocs?: Blocs; weather: WeatherPlan; stake: number; lastsS: number; resumed: boolean }
  | {
    t: 'init'; at: number; match: number; world: WorldWire; players: PlayerWire[]; vehicles: VehicleWire[]; shells: ShellWire[];
    smokes: SmokeCloud[]; craters: Crater[]; destroyed: string; burning: [number, number][]; defs: [number, ShellDef][]; chat?: ChatWire[];
  }
  | { t: 'w'; at: number; w: Changes<WorldWire> }
  | { t: 'p'; at: number; list: PlayerWire[]; gone?: string[] }
  | { t: 'v+'; at: number; v: VehicleWire }
  | { t: 'v-'; at: number; ids: number[] }
  | { t: 'driver'; at: number; id: number; player: string; name: string }
  | { t: 'offer'; list: OfferWire[] | null }
  | { t: 's'; at: number; list: StatChange[] }
  | { t: 'ev'; at: number; e: unknown[] }
  | { t: 'def'; list: [number, ShellDef][] }
  | { t: 'spawnFail'; req: number; reason: string }
  | { t: 'fix'; n: number; id: number; pose: PoseArray; hard: boolean }
  | { t: 'wait'; what: Spam; s: number }
  | { t: 'left' }
  | { t: 'moved'; lobby: string | null };
