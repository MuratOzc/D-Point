import type { PerspectiveCamera } from 'three';
import type { FilmWords } from '../camera/film.ts';
import type { RideWords } from '../ride.ts';
import type { GameSession } from '../../battle/session.ts';
import type { PlayerState, VehicleState } from '../../core/types/state.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';

export type ViewMode = 'chase' | 'sight' | 'binocular' | 'cockpit' | 'bombsight' | 'bombcam' | 'nuke' | 'killcam' | 'orbit' | 'spectate' | 'ride';
export interface ScreenPoint { x: number; y: number; visible: boolean; }
export interface HudFrame {
  dt: number;
  width: number;
  height: number;
  session: GameSession;
  camera: PerspectiveCamera;
  me: PlayerState;
  vehicle: VehicleState | null;
  def: VehicleDef | null;
  view: ViewMode;
  thermal: boolean;
  aim: ScreenPoint;
  bore: ScreenPoint;
  pipper?: ScreenPoint | null;
  zeroM: number;
  pxPerMrad: number;
  zoom: number;
  ccip: ScreenPoint | null;
  bomb: { altM: number; speedMs: number; fallS: number; hit: V3; armed: number } | null;
  lead: ScreenPoint | null;
  hovered: VehicleState | null;
  losses: { shade: number; under: { x: number; low: number; wide: number } | null } | null;
  film?: FilmWords | null;
  ride?: RideWords | null;
  keysHeld: { map: boolean; radio: boolean };
  cruise?: -1 | 0 | 1 | 2 | 3 | 4;
}
