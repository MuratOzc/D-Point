import type { PartGroup, ArmorMaterial } from './armour.ts';
import type { Team, V3, VehicleId } from './ids.ts';
import type { VehicleLook, DeathCause } from './state.ts';
import type { ShellType } from './weapons.ts';

export interface PlateHit {
  plateId: string;
  name: string;
  group: PartGroup;
  material: ArmorMaterial;
  /** Strike point in group space. */
  point: V3;
  thicknessMm: number;
  angleDeg: number;
  effectiveMm: number;
  penMm: number;
  result: 'pen' | 'stop' | 'ricochet';
}
export interface PartHit { kind: 'crew' | 'module'; index: number; name: string; before: number; after: number; killed: boolean; }
/** Line segment in vehicle hull space at the moment of impact. */
export interface FragmentRay { from: V3; to: V3; kind: 'core' | 'spall' | 'frag' | 'jet'; hit: boolean; }
export type HitOutcome = 'ricochet' | 'nopen' | 'pen' | 'kill' | 'splash' | 'external';
export interface HitReport {
  id: number;
  time: number;
  shooterId: number;
  shooterName: string;
  shooterDef: VehicleId;
  victimId: number;
  victimName: string;
  victimDef: VehicleId;
  shell: string;
  shellType: ShellType;
  distM: number;
  impactMs: number;
  turretYaw: number;
  gunPitch: number;
  /** Incoming unit direction and first contact, in victim hull space. */
  dir: V3;
  entry: V3;
  plates: PlateHit[];
  parts: PartHit[];
  rays: FragmentRay[];
  outcome: HitOutcome;
  spawnProtected?: boolean;
  deathCause: DeathCause | null;
  /** Victim part states after the hit, index-matched to the def. */
  crewHp: number[];
  moduleHp: number[];
}

export interface Stance { pos: V3; quat: readonly [x: number, y: number, z: number, w: number]; vel: V3; turretYaw: number; gunPitch: number; }
export interface DeathFilm {
  why: 'shot' | 'ram';
  cause: DeathCause;
  by: { id: string; name: string; team: Team; def: VehicleId; weapon: string };
  shooter: (Stance & { look?: VehicleLook; weapon: number }) | null;
  victim: Stance;
  path: [t: number, x: number, y: number, z: number][];
  report: HitReport | number | null;
  lateS: number;
}
