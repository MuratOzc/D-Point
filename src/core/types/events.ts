import type { HitOutcome, HitReport, DeathFilm } from './hits.ts';
import type { Team, ZoneId, V3, VehicleId } from './ids.ts';
import type { RadioMsg, Spam } from './input.ts';
import type { DeathCause, SmokeCloud, Crater, MatchPhase } from './state.ts';
import type { ShellDef } from './weapons.ts';

export type SurfaceKind = 'dirt' | 'grass' | 'rock' | 'sand' | 'snow' | 'ice' | 'road' | 'water' | 'wood' | 'concrete' | 'brick' | 'glass' | 'metal';

export type SimEvent =
  | { t: 'shot'; vehicleId: number; weapon: number; shell: ShellDef; pos: V3; dir: V3 }
  | { t: 'impact'; pos: V3; normal: V3; surface: SurfaceKind; shell: ShellDef; dir: V3 }
  | { t: 'armorHit'; pos: V3; normal: V3; outcome: HitOutcome; shell: ShellDef; victimId: number; dir: V3; hull?: V3 }
  | { t: 'explosion'; pos: V3; tntKg: number; surface: SurfaceKind | 'air' }
  | { t: 'hit'; report: HitReport }
  | { t: 'kill'; victimId: number; victimName: string; victimTeam: Team; victimDef: VehicleId; killerId: number | null; killerName: string | null; killerTeam: Team | null; killerDef: VehicleId | null; weapon: string; cause: DeathCause; assist: string | null; others?: string[]; pos: V3; leftArea?: boolean }
  | { t: 'film'; to: string; film: DeathFilm; shell?: ShellDef }
  | { t: 'spawn'; vehicleId: number }
  | { t: 'zone'; zone: ZoneId; team: Team; by: string[]; state: 'captured' | 'neutralized' }
  | { t: 'crater'; crater: Crater }
  /** `dir`: a unit vector for a knock of about 4 m/s; for pieces of buildings it may be longer and is then their launch velocity in m/s. */
  | { t: 'prop'; propId: number; dir: V3 }
  | { t: 'ruins'; props: number[]; craters: Crater[]; redraw: boolean }
  | { t: 'burn'; propId: number; until: number }
  | { t: 'smoke'; cloud: SmokeCloud; from: V3; vel: V3; vehicleId: number }
  | { t: 'flare'; vehicleId: number; pos: V3; vel: V3 }
  | { t: 'track'; vehicleId: number; side: 'l' | 'r' }
  | { t: 'reloaded'; vehicleId: number; weapon: number }
  /** `bearing` is the world yaw towards the laser in radians, rounded on purpose; online only the victim gets it. */
  | { t: 'lased'; victimId: number; bearing: number }
  | { t: 'artillery'; x: number; z: number; r: number; team: Team; by: string }
  | { t: 'ping'; x: number; z: number; team: Team; by: string }
  | { t: 'mark'; why: 'spotted' | 'hit'; foe: number; def: VehicleId; pos: V3; team: Team; by: string }
  | { t: 'radio'; msg: RadioMsg; team: Team; by: string }
  | { t: 'chat'; text: string; by: string; team: Team; teamOnly: boolean }
  | { t: 'chatSync'; list: { time: number; by: string; team: Team; text: string; teamOnly: boolean }[] }
  | { t: 'nuke'; stage: 'ready' | 'inbound' | 'released' | 'stopped' | 'detonated'; team: Team; by: string; vehicleId: number | null; pos: V3 | null }
  | { t: 'notice'; to: string | null; text: string; tone: 'info' | 'good' | 'bad' }
  | { t: 'wait'; to: string; what: Spam; s: number }
  | { t: 'reward'; to: string; label: string; sp: number; score: number; fall?: { id: number; name: string; def: VehicleId; by: { name: string; def: VehicleId } | null } }
  | { t: 'phase'; phase: MatchPhase; winner: Team | null }
  | { t: 'lightning'; pos: V3; power: number };
