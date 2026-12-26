import { Vector3 } from 'three';
import type { ShellDef } from '../../core/types/weapons.ts';
import { stepShell, type Wind } from '../../battle/ballistics.ts';

const STEP = 0.1, p = new Vector3(), u = new Vector3();
function land(shell: ShellDef, vel: Vector3, fallM: number, wind: Wind | undefined, out: Vector3) {
  p.set(0, fallM, 0);
  u.copy(vel);
  for (let t = 0; t < 90 && p.y > 0; t += STEP) { out.copy(p); stepShell(p, u, shell, t, STEP, wind); }
  out.lerp(p, out.y > p.y ? out.y / (out.y - p.y) : 1);
}
const calm = new Vector3(), blown = new Vector3();
export interface Drift { hitX: number; hitZ: number; x: number; z: number; }
export function windDrift(shell: ShellDef, vel: Vector3, fallM: number, wind: Wind): Drift {
  land(shell, vel, fallM, undefined, calm);
  land(shell, vel, fallM, wind, blown);
  return { hitX: calm.x, hitZ: calm.z, x: blown.x - calm.x, z: blown.z - calm.z };
}
export function dropCall(up: number, right: number, speed: number): { s: number; now: boolean; side: number } {
  const s = up / Math.max(1, speed);
  return { s, now: Math.abs(s) < 0.45, side: right };
}
