import { Vector3, type PerspectiveCamera } from 'three';
import { DEG, smooth } from '../../../core/math.ts';
import { getDef } from '../../../content/index.ts';
import type { Battle } from '../../session/battle.ts';
import type { Station } from '../../station.ts';
import type { Settings } from '../../store.ts';
import type { Input } from '../Input.ts';
import { TURN } from '../looking.ts';
import { aimCurve } from './sticks.ts';

/** Radians a second with the stick at its edge, without zoom. */
export const RATE = { ground: 2.5, air: 1.55, bombs: 1.1 } as const;
const UPWARD = 0.72, LEAD = [16 * DEG, 42 * DEG] as const;
const nose = new Vector3(), off = new Vector3(), axis = new Vector3();

export interface AimParts { battle: Battle; station: Station; input: Input; camera: PerspectiveCamera; }

/** The aim runs ahead of an aircraft that turns slowly: the farther it is out, the slower the stick takes it on. */
function lead({ battle, station, camera }: AimParts, x: number, y: number): number {
  const v = battle.vehicle!, far = nose.set(0, 0, 1).applyQuaternion(v.quat).angleTo(station.aimDir);
  if (far < LEAD[0]) return 1;
  off.copy(station.aimDir).sub(nose);
  const right = off.dot(axis.set(1, 0, 0).applyQuaternion(camera.quaternion)), up = off.dot(axis.set(0, 1, 0).applyQuaternion(camera.quaternion));
  return 1 - smooth(LEAD[0], LEAD[1], far) * Math.max(0, (right * x - up * y) / (Math.hypot(right, up) * Math.hypot(x, y) || 1));
}

/** The stick turns the view through the same movements the mouse makes, with the mouse's own settings taken out again. */
export function steer(parts: AimParts, s: Settings, x: number, y: number, dt: number): void {
  const [ax, ay] = aimCurve(x, y);
  if (!ax && !ay) return;
  const { battle, station, input } = parts, v = battle.vehicle, air = !!v && getDef(v.defId).kind === 'air', bombs = station.view === 'bombsight', free = !v || (air && input.on('freeLook')), { scoped } = station;
  const own = scoped ? s.padSightSensitivity : s.padSensitivity, mouse = scoped ? s.sightSensitivity : s.sensitivity;
  const k = ((bombs ? RATE.bombs : air ? RATE.air : RATE.ground) * own * dt) / (TURN * mouse) * (air && !bombs && !free ? lead(parts, ax, ay) : 1);
  const over = air && !bombs && !free ? s.padInvertPitch !== s.invertPitch : !!v && !air && s.padInvert;
  input.dx += ax * k;
  input.dy += ay * k * (air ? 1 : UPWARD) * (over ? -1 : 1);
}
