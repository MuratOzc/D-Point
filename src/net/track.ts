import { Quaternion, Vector3 } from 'three';
import { clamp, lerp, wrapPi } from '../core/math.ts';
import { copyPose, type Pose } from './protocol/pose.ts';

const EXTRAPOLATE_S = 0.25, GAP_S = 0.25, KEEP = 16, BLEND_M = 8;
const q = new Quaternion(), err = new Vector3();
const angle = (a: number, b: number, t: number) => a + wrapPi(b - a) * t;

export class Track {
  private readonly buf: { t: number; pose: Pose }[] = [];
  private readonly offset = new Vector3();
  private readonly raw = new Vector3();
  private guessing = false;
  private base = -1;

  get size(): number { return this.buf.length; }
  get last(): { t: number; pose: Pose } | undefined { return this.buf[this.buf.length - 1]; }
  push(t: number, pose: Pose) {
    const last = this.buf[this.buf.length - 1];
    if (last) {
      if (t <= last.t) return;
      const h = t - last.t, speed = last.pose.vel.length(), moved = last.pose.pos.distanceTo(pose.pos);
      const reach = Math.max(speed, pose.vel.length()) * h * 1.6 + 6;
      if (moved > reach) this.clear();
      // The server does not repeat an unchanged pose, so a vehicle at rest must not drift through a long silence.
      else if (h > GAP_S && (speed < 0.5 || moved < speed * h * 0.3)) this.buf.push({ t: t - 1 / 30, pose: last.pose });
    }
    this.buf.push({ t, pose });
    if (this.buf.length > KEEP) this.buf.shift();
  }
  clear() { this.buf.length = 0; this.offset.set(0, 0, 0); this.guessing = false; }
  adopt(from: Vector3) { this.raw.copy(from); this.offset.set(0, 0, 0); this.guessing = true; this.base = -1; }

  sample(t: number, dt: number, out: Pose) {
    const b = this.buf;
    if (!b.length) return false;
    let i = b.length - 1;
    while (i > 0 && b[i].t > t) i--;
    const a = b[i], c = b[i + 1];
    let guess = false;
    if (!c || t <= a.t) {
      const d = clamp(t - a.t, 0, EXTRAPOLATE_S);
      copyPose(out, a.pose);
      if (d > 0 && a.pose.vel.lengthSq() > 0.01) {
        guess = true;
        out.pos.addScaledVector(a.pose.vel, d);
        const w = a.pose.angVel;
        out.quat.multiply(q.set((w.x * d) / 2, (w.y * d) / 2, (w.z * d) / 2, 1).normalize());
      }
    } else mix(a.pose, c.pose, c.t - a.t, (t - a.t) / (c.t - a.t), out);
    if (this.guessing && (a.t !== this.base || !guess)) {
      err.copy(this.raw).addScaledVector(out.vel, dt).sub(out.pos).add(this.offset);
      if (err.length() < BLEND_M) this.offset.copy(err); else this.offset.set(0, 0, 0);
    }
    this.guessing = guess;
    this.base = a.t;
    this.raw.copy(out.pos);
    this.offset.multiplyScalar(Math.exp(-10 * dt));
    out.pos.add(this.offset);
    while (i > 1) { b.shift(); i--; }
    return true;
  }
}

function mix(a: Pose, b: Pose, h: number, t: number, out: Pose) {
  copyPose(out, t < 0.5 ? a : b);
  const p = out.pos, u = 1 - t;
  if (h < 0.3) {
    const h00 = (1 + 2 * t) * u * u, h10 = t * u * u * h, h01 = t * t * (3 - 2 * t), h11 = -t * t * u * h;
    p.set(0, 0, 0).addScaledVector(a.pos, h00).addScaledVector(a.vel, h10).addScaledVector(b.pos, h01).addScaledVector(b.vel, h11);
  } else p.lerpVectors(a.pos, b.pos, t);
  out.quat.copy(a.quat).slerp(b.quat, t);
  out.vel.lerpVectors(a.vel, b.vel, t);
  out.angVel.lerpVectors(a.angVel, b.angVel, t);
  out.stick.lerpVectors(a.stick, b.stick, t);
  out.turretYaw = angle(a.turretYaw, b.turretYaw, t);
  out.gunPitch = lerp(a.gunPitch, b.gunPitch, t);
  out.trackL = lerp(a.trackL, b.trackL, t);
  out.trackR = lerp(a.trackR, b.trackR, t);
  out.rpm = lerp(a.rpm, b.rpm, t);
  out.throttle = lerp(a.throttle, b.throttle, t);
  out.gLoad = lerp(a.gLoad, b.gLoad, t);
  out.aoa = lerp(a.aoa, b.aoa, t);
}
