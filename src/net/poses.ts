import type { Quaternion, Vector3 } from 'three';
import { clamp } from '../core/math.ts';
import type { FlapSetting } from '../core/types/state.ts';
import type { Pose } from './protocol/pose.ts';
import { ANG, POS, TIME_HZ, VEL, type ByteReader, type ByteWriter } from './wire.ts';

/** A pose in whole steps, the only form that travels. `at` in 1/TIME_HZ s. Both ends keep the last one of each vehicle, because the next is told as the difference from it. */
export interface Steps { at: number; n: Int32Array; }

const FLAGS = 0, V = 1, P = 4, BIG = 7, ROT = 8, SPIN = 11, RPM = 14, REST = 15;
const AIR = 1, CHIN = 64, SHAPE = AIR | CHIN, NO_FLAPS = 255, ROT_MAX = 16383, SQ = Math.SQRT1_2, FAR_JUMP = 2 ** 20;
const HEAD = [8, 16, 16, 16, 24, 24, 24, 3, 15, 15, 15, 8, 8, 8, 9];
const GROUND_BITS = [...HEAD, 16, 16, 16, 16, 8, 8, 8], AIR_BITS = [...HEAD, 9, 8, 8, 8, 8, 8, 9, 16, 16];
const GROUND_USUAL = [0, 0, 0, 0, 0, 0, 0, 0, 4, 4, 4, 0, 0, 0, 0, 5, 3, 3, 3, 0, 0, 0], AIR_USUAL = [0, 2, 2, 2, 1, 1, 1, 0, 5, 5, 5, 1, 1, 1, 0, 0, 2, 2, 2, 1, 1, 0, 4, 4];

const fit = (v: number, max: number) => clamp(Math.round(v), -max, max);
function put(n: Int32Array, at: number, v: Vector3, scale: number, max: number) {
  n[at] = fit(v.x * scale, max); n[at + 1] = fit(v.y * scale, max); n[at + 2] = fit(v.z * scale, max);
}
const get = (n: Int32Array, at: number, v: Vector3, scale: number) => v.set(n[at]! / scale, n[at + 1]! / scale, n[at + 2]! / scale);

export function toSteps(p: Pose, air: boolean, at = 0): Steps {
  const chin = air && (p.turretYaw !== 0 || p.gunPitch !== 0), n = new Int32Array(air ? (chin ? 24 : 22) : 22);
  n[FLAGS] = (air ? AIR : 0) | (chin ? CHIN : 0) | ((air ? p.afterburner : p.stick.x > 0.5) ? 2 : 0) | (p.gearDown ? 4 : 0) | (p.grounded ? 8 : 0) | ((p.flapsSet ?? 0) << 4);
  put(n, V, p.vel, VEL, 32767);
  put(n, P, p.pos, POS, 8388607);
  const q = [p.quat.x, p.quat.y, p.quat.z, p.quat.w];
  let big = 0;
  for (let i = 1; i < 4; i++) if (Math.abs(q[i]!) > Math.abs(q[big]!)) big = i;
  n[BIG] = big;
  for (let i = 0, k = ROT, s = q[big]! < 0 ? -1 : 1; i < 4; i++) if (i !== big) n[k++] = fit(((q[i]! * s) / SQ) * ROT_MAX, ROT_MAX);
  put(n, SPIN, p.angVel, 16, 127);
  n[RPM] = clamp(p.rpm, 0, 1.25) * 200 + 0.5;
  if (air) {
    n[REST] = clamp(p.throttle, 0, 1.25) * 200 + 0.5;
    put(n, REST + 1, p.stick, 127, 127);
    n[REST + 4] = fit(p.gLoad * 8, 127);
    n[REST + 5] = fit(p.aoa * 64, 127);
    n[REST + 6] = p.flaps === undefined ? NO_FLAPS : clamp(p.flaps, 0, 1) * 250 + 0.5;
    if (chin) { n[REST + 7] = fit(p.turretYaw * ANG, 32767); n[REST + 8] = fit(p.gunPitch * ANG, 32767); }
  } else {
    n[REST] = fit(p.turretYaw * ANG, 32767); n[REST + 1] = fit(p.gunPitch * ANG, 32767);
    n[REST + 2] = fit(p.trackL * 256, 32767); n[REST + 3] = fit(p.trackR * 256, 32767);
    n[REST + 4] = fit(p.gear, 127); n[REST + 5] = fit(p.throttle * 100, 127); n[REST + 6] = fit(p.stick.y * 100, 127);
  }
  return { at, n };
}
export function fromSteps({ n }: Steps, p: Pose): boolean {
  const f = n[FLAGS]!, air = (f & AIR) !== 0;
  p.afterburner = air && (f & 2) !== 0; p.gearDown = (f & 4) !== 0; p.grounded = (f & 8) !== 0;
  get(n, V, p.vel, VEL);
  get(n, P, p.pos, POS);
  turn(n, p.quat);
  get(n, SPIN, p.angVel, 16);
  p.rpm = n[RPM]! / 200;
  if (air) {
    p.throttle = n[REST]! / 200;
    get(n, REST + 1, p.stick, 127);
    p.gLoad = n[REST + 4]! / 8; p.aoa = n[REST + 5]! / 64;
    p.flaps = n[REST + 6] === NO_FLAPS ? undefined : Math.min(1, n[REST + 6]! / 250);
    p.flapsSet = ((f >> 4) & 3) as FlapSetting;
    p.turretYaw = (n[REST + 7] ?? 0) / ANG; p.gunPitch = (n[REST + 8] ?? 0) / ANG;
  } else {
    p.turretYaw = n[REST]! / ANG; p.gunPitch = n[REST + 1]! / ANG;
    p.trackL = n[REST + 2]! / 256; p.trackR = n[REST + 3]! / 256;
    p.gear = n[REST + 4]!; p.throttle = n[REST + 5]! / 100;
    p.stick.set((f & 2) !== 0 ? 1 : 0, n[REST + 6]! / 100, 0);
  }
  return air;
}
function turn(n: Int32Array, out: Quaternion) {
  const r = [n[ROT]!, n[ROT + 1]!, n[ROT + 2]!].map((v) => (v / ROT_MAX) * SQ);
  r.splice(n[BIG]! & 3, 0, Math.sqrt(Math.max(0, 1 - r[0]! ** 2 - r[1]! ** 2 - r[2]! ** 2)));
  out.set(r[0]!, r[1]!, r[2]!, r[3]!).normalize();
}
export function sameSteps(a: Steps, b: Steps): boolean {
  if (a.n.length !== b.n.length) return false;
  for (let i = 0; i < a.n.length; i++) if (a.n[i] !== b.n[i]) return false;
  return true;
}
/** Where a field is expected after `base`: a position further along the path, everything else as it was. Whole numbers and one product, so both ends agree to the last bit. */
const guess = (base: Steps, now: Steps, i: number) => base.n[i]! + (i >= P && i < P + 3 ? Math.round(((base.n[i - 3]! + now.n[i - 3]!) * (now.at - base.at) * (POS / VEL / 2)) / TIME_HZ) : 0);

export function writeSteps(w: ByteWriter, now: Steps, base: Steps | null = null): void {
  const { n } = now, air = (n[FLAGS]! & AIR) !== 0;
  let near = base !== null && (base.n[FLAGS]! & SHAPE) === (n[FLAGS]! & SHAPE);
  for (let i = P; near && i < P + 3; i++) near = Math.abs(n[i]! - guess(base!, now, i)) < FAR_JUMP;
  w.bits(near ? 1 : 0, 1);
  const bits = near ? (air ? AIR_USUAL : GROUND_USUAL) : air ? AIR_BITS : GROUND_BITS;
  for (let i = 0; i < n.length; i++) if (near) w.change(n[i]! - guess(base!, now, i), bits[i]!); else w.bits(n[i]!, bits[i]!);
}
export function readSteps(r: ByteReader, at: number, base: Steps | null = null): Steps {
  if (r.bits(1)) {
    if (!base) throw new RangeError('a change of an unknown pose');
    const now = { at, n: new Int32Array(base.n.length) }, usual = (base.n[FLAGS]! & AIR) !== 0 ? AIR_USUAL : GROUND_USUAL;
    for (let i = 0; i < now.n.length; i++) now.n[i] = guess(base, now, i) + r.change(usual[i]!);
    return now;
  }
  const flags = r.bits(8), air = (flags & AIR) !== 0, n = new Int32Array(air && (flags & CHIN) === 0 ? 22 : air ? 24 : 22), bits = air ? AIR_BITS : GROUND_BITS;
  n[FLAGS] = flags;
  for (let i = 1; i < n.length; i++) n[i] = (r.bits(bits[i]!) << (32 - bits[i]!)) >> (32 - bits[i]!);
  return { at, n };
}
