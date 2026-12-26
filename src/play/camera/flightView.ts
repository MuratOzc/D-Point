import { Euler, Quaternion, Vector3 } from 'three';
import { DEG, clamp, damp, smooth, wrapPi } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { climbOut, takingOff } from '../../battle/air/instructor.ts';
import { AimPath, swing } from '../sights/aimPath.ts';

const UP = new Vector3(0, 1, 0), RIGHT = new Vector3(1, 0, 0);
const HALF_TURN = new Quaternion().setFromAxisAngle(UP, Math.PI);
const f = new Vector3(), u = new Vector3(), t = new Vector3(), axis = new Vector3();
const q = new Quaternion(), body = new Quaternion(), e = new Euler(0, 0, 0, 'YXZ');

const LAG_MAX = 22 * DEG;
const LEAD_S = 0.22;
const STEEP = Math.sin(76 * DEG);
const ROLL_MAX = 2.2;
const HEAD = { yaw: 145 * DEG, up: 80 * DEG, down: 48 * DEG };
const FOLLOW = { yaw: 70 * DEG, up: 45 * DEG, down: 12 * DEG };
const HARNESS = [26 * DEG, 64 * DEG] as const;

export class FlightView {
  private readonly track = new Quaternion();
  private readonly ease = new Vector3(0, 0, 1);
  private readonly head = { yaw: 0, pitch: 0 };
  private readonly look = { yaw: 0, pitch: 0 };
  private free = false;
  private readonly path = new AimPath();
  private over = 0;
  private departing = false;

  reset(v: VehicleState) {
    this.path.reset(this.ease.set(0, 0, 1).applyQuaternion(v.quat));
    this.track.copy(v.quat).multiply(HALF_TURN);
    this.head.yaw = this.head.pitch = this.look.yaw = this.look.pitch = this.over = 0;
    this.free = this.departing = false;
  }

  /** `view` must be the rendered camera, or the aim moves against the screen when it is banked. */
  steer(aim: Vector3, v: VehicleState, def: AirDef, view: Quaternion, right: number, up: number, free: boolean, cockpit: boolean, invert: boolean, dt: number) {
    this.free = free;
    if (free) {
      this.look.yaw = wrapPi(this.look.yaw - right);
      this.look.pitch = clamp(this.look.pitch + up, -85 * DEG, 85 * DEG);
      return;
    }
    t.copy(aim).applyAxisAngle(u.copy(UP).applyQuaternion(view), -right).applyAxisAngle(axis.copy(RIGHT).applyQuaternion(view), invert ? -up : up).normalize();
    if ((def.cls === 'bomber' || def.rotor) && Math.abs(t.y) > STEEP) {
      const flat = Math.hypot(aim.x, aim.z) || 1, k = Math.sqrt(1 - STEEP * STEEP) / flat;
      t.set(aim.x * k, Math.sign(t.y) * STEEP, aim.z * k);
    }
    f.set(0, 0, 1).applyQuaternion(v.quat);
    if (cockpit) this.path.extend(f, aim, t, HARNESS[0], HARNESS[1]); else this.path.extend(f, aim, t);
    this.pitching(Math.abs(up) > 0.12 * dt, dt);
  }
  depart(aim: Vector3, v: VehicleState, def: AirDef, agl: number) {
    this.departing = takingOff(v.grounded, this.departing, v.throttle, agl, def);
    const floor = climbOut(v.vel.length() / def.stallMs);
    if (!this.departing || aim.y >= floor) return;
    t.set(aim.x, 0, aim.z);
    if (t.lengthSq() < 0.06) t.set(0, 0, 1).applyQuaternion(v.quat).setY(0);
    this.path.reset(aim.copy(t.normalize().multiplyScalar(Math.sqrt(1 - floor * floor)).setY(floor)));
  }
  pitching(on: boolean, dt: number) { this.over = on ? 0.5 : Math.max(0, this.over - dt); }

  ride(aim: Vector3, v: VehicleState, vertical: boolean, dt: number) {
    aim.set(0, 0, 1).applyQuaternion(q.setFromEuler(e.set(v.angVel.x * LEAD_S, v.angVel.y * LEAD_S, 0)).premultiply(v.quat));
    this.path.reset(aim);
    this.pitching(vertical, dt);
  }
  swing(aim: Vector3, v: VehicleState) {
    f.set(0, 0, 1).applyQuaternion(v.quat);
    const flat = Math.hypot(aim.x, aim.z), yaw = Math.atan2(f.x, f.z) + v.angVel.y * LEAD_S;
    this.path.reset(aim.set(Math.sin(yaw) * flat, aim.y, Math.cos(yaw) * flat));
  }
  command(v: VehicleState, def: AirDef, aim: Vector3, out: Vector3) {
    this.path.follow(f.set(0, 0, 1).applyQuaternion(v.quat), out);
    return def.cls === 'bomber' || def.rotor ? out.copy(aim) : out;
  }

  update(aim: Vector3, dt: number) {
    const { ease, track, look } = this;
    swing(ease, aim, ease.angleTo(aim) * (1 - Math.exp(-17 * dt)));
    f.set(0, 0, -1).applyQuaternion(track);
    let turn = f.angleTo(ease) * (1 - Math.exp(-11 * dt));
    const lag = f.angleTo(aim);
    if (lag - turn > LAG_MAX) { ease.copy(aim); turn = lag - LAG_MAX; }
    t.copy(f);
    swing(t, ease, turn);
    track.premultiply(q.setFromUnitVectors(f, t));
    this.level(dt);
    if (!this.free) { look.yaw = damp(look.yaw, 0, 6.5, dt); look.pitch = damp(look.pitch, 0, 6.5, dt); }
  }
  private level(dt: number) {
    f.set(0, 0, -1).applyQuaternion(this.track);
    u.set(0, 1, 0).applyQuaternion(this.track);
    const flat = Math.sqrt(Math.max(0, 1 - f.y * f.y));
    if (flat < 0.05) return;
    t.copy(UP).addScaledVector(f, -f.y).divideScalar(flat);
    const off = Math.atan2(axis.crossVectors(u, t).dot(f), u.dot(t)), wait = smooth(70 * DEG, 100 * DEG, Math.abs(off)) * smooth(0, 0.35, this.over);
    const k = 4.5 * smooth(0.08, 0.5, flat) * (1 - wait), roll = clamp(off * (1 - Math.exp(-k * dt)), -ROLL_MAX * dt, ROLL_MAX * dt);
    this.track.premultiply(q.setFromAxisAngle(f, roll)).normalize();
  }

  chase(out: Quaternion) {
    return out.copy(this.track).multiply(q.setFromEuler(e.set(this.look.pitch, this.look.yaw, 0)));
  }
  cockpit(v: VehicleState, aim: Vector3, dt: number, out: Quaternion) {
    const h = this.head;
    body.copy(v.quat).multiply(HALF_TURN);
    f.copy(aim).applyQuaternion(q.copy(body).invert());
    const off = Math.acos(clamp(-f.z, -1, 1)), share = 0.52 * smooth(5 * DEG, 28 * DEG, off), side = Math.atan2(-f.x, -f.z);
    const yaw = Math.abs(side) > 150 * DEG && Math.abs(h.yaw) > 0.2 ? Math.sign(h.yaw) * Math.abs(side) : side;
    h.yaw = damp(h.yaw, clamp(yaw * share, -FOLLOW.yaw, FOLLOW.yaw), 4.5, dt);
    h.pitch = damp(h.pitch, clamp(Math.asin(clamp(f.y, -1, 1)) * share, -FOLLOW.down, FOLLOW.up), 4.5, dt);
    return out.copy(body).multiply(q.setFromEuler(e.set(clamp(h.pitch + this.look.pitch, -HEAD.down, HEAD.up), clamp(h.yaw + this.look.yaw, -HEAD.yaw, HEAD.yaw), 0)));
  }
}

export function eyePoint(v: VehicleState, def: AirDef, heavy: number, out: Vector3): Vector3 {
  return out.set(def.cockpit[0], def.cockpit[1] - clamp((heavy - 1) * 0.0022, -0.012, 0.016), def.cockpit[2]).applyQuaternion(v.quat).add(v.pos);
}
