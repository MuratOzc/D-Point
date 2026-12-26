import { Quaternion, Vector3 } from 'three';
import type { V3 } from './types/ids.ts';

export const DEG = Math.PI / 180;
export const G = 9.81;
export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const invLerp = (a: number, b: number, v: number): number => clamp((v - a) / (b - a), 0, 1);
export const smooth = (a: number, b: number, v: number): number => {
  const q = (v - a) / (b - a), t = q < 0 ? 0 : q > 1 ? 1 : q;
  return t * t * (3 - 2 * t);
};
export const damp = (a: number, b: number, lambda: number, dt: number): number => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const approach = (a: number, b: number, d: number): number => (Math.abs(b - a) <= d ? b : a + Math.sign(b - a) * d);
export const wrapPi = (a: number): number => {
  const r = (a + Math.PI) % (Math.PI * 2);
  return (r < 0 ? r + Math.PI * 2 : r) - Math.PI;
};
export const v3 = (v: Vector3): V3 => [v.x, v.y, v.z];

export const compass = (dir: { x: number; z: number }): number => {
  const d = Math.atan2(dir.x, -dir.z) / DEG;
  return d < 0 ? d + 360 : d;
};

/** Deterministic PRNG; the sim never calls Math.random. */
export class Rng {
  private s: number;
  constructor(seed: number) { this.s = seed >>> 0 || 1; }
  next() {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(n: number) { return Math.floor(this.next() * n); }
  chance(p: number) { return this.next() < p; }
  pick<T>(arr: readonly T[]): T { return arr[this.int(arr.length)]!; }
  gauss() {
    return Math.sqrt(-2 * Math.log(1 - this.next())) * Math.cos(2 * Math.PI * this.next());
  }
}

export interface GroupPose { pos: Vector3; quat: Quaternion; }
const Y = new Vector3(0, 1, 0);
const X = new Vector3(1, 0, 0);
const q = new Quaternion();
export function groupPose(
  v: { pos: Vector3; quat: Quaternion; turretYaw: number; gunPitch: number },
  mount: { turret: V3; gun: V3 } | null,
  group: 'hull' | 'turret' | 'gun',
  out: GroupPose,
): GroupPose {
  out.pos.copy(v.pos);
  out.quat.copy(v.quat);
  if (group === 'hull' || !mount) return out;
  const t = new Vector3(mount.turret[0], mount.turret[1], mount.turret[2]).applyQuaternion(out.quat);
  out.pos.add(t);
  out.quat.multiply(q.setFromAxisAngle(Y, v.turretYaw));
  if (group === 'turret') return out;
  t.set(mount.gun[0], mount.gun[1], mount.gun[2]).applyQuaternion(out.quat);
  out.pos.add(t);
  out.quat.multiply(q.setFromAxisAngle(X, -v.gunPitch));
  return out;
}
