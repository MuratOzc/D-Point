import { Matrix4, Vector3, type Quaternion } from 'three';
import { DEG, clamp, damp, wrapPi } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { BattleMap } from '../../world/types.ts';
import type { ControlInput } from '../../core/types/input.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { stepShell, type Wind } from '../../battle/ballistics.ts';
import { holdCourse } from '../input/holdCourse.ts';

const UP = new Vector3(0, 1, 0), basis = new Matrix4(), right = new Vector3(), p = new Vector3(), u = new Vector3();
const BASE = Math.tan(32 * DEG), ZOOM = [1, 14] as const, FIELD_M = 420, LEAD = 24 * DEG, PASSED_M = 25;
const SIDE = 0.9, AHEAD = 1.6;
const heading = (x: number, z: number) => Math.atan2(x, z);

export function fallTime(pos: Vector3, vel: Vector3, shell: ShellDef, floor: number, wind?: Wind): number {
  p.copy(pos);
  u.copy(vel);
  let t = 0;
  for (; t < 90 && p.y > floor; t += 0.1) stepShell(p, u, shell, t, 0.1, wind);
  return Math.max(0, t - Math.max(0, floor - p.y) / Math.max(1, -u.y));
}

export class Bombsight {
  readonly hit = new Vector3();
  readonly mark = new Vector3();
  marked = false;
  zoom = 3;
  private readonly offset = new Vector3();
  private readonly track = new Vector3(0, 0, 1);
  private ahead = 0;
  private fresh = true;

  open(v: VehicleState, ground: number) {
    this.marked = false;
    this.fresh = true;
    this.zoom = clamp((Math.max(60, v.pos.y - ground) * BASE) / FIELD_M, ZOOM[0], ZOOM[1]);
  }
  update(v: VehicleState, strike: Vector3, dt: number) {
    const k = this.fresh ? 1 : 1 - Math.exp(-5 * dt), flat = Math.hypot(v.vel.x, v.vel.z);
    this.offset.lerp(p.copy(strike).sub(v.pos), k);
    if (flat > 5) this.track.lerp(p.set(v.vel.x / flat, 0, v.vel.z / flat), k).normalize();
    this.hit.copy(v.pos).add(this.offset);
    this.fresh = false;
    const along = this.marked ? this.along() : 0;
    if (along < -PASSED_M) this.marked = false;
    this.ahead = damp(this.ahead, clamp(along, 0, this.field(v) * AHEAD) * 0.5, 4, dt);
  }
  private along() { return (this.mark.x - this.hit.x) * this.track.x + (this.mark.z - this.hit.z) * this.track.z; }
  field(v: VehicleState) { return (Math.max(30, v.pos.y - this.hit.y) * BASE) / this.zoom; }

  steer(dx: number, dy: number, wheel: number, height: number, v: VehicleState, map: BattleMap) {
    if (wheel) this.zoom = clamp(this.zoom * 1.22 ** -wheel, ZOOM[0], ZOOM[1]);
    if (!dx && !dy) return;
    const { mark, track, hit } = this, field = this.field(v), m = (2 * field) / height;
    if (!this.marked) { mark.copy(hit); this.marked = true; }
    right.crossVectors(track, UP);
    mark.addScaledVector(right, dx * m).addScaledVector(track, dy * m).sub(hit);
    const side = clamp(mark.dot(right), -field * SIDE, field * SIDE), along = clamp(mark.dot(track), 0, field * AHEAD);
    mark.copy(hit).addScaledVector(right, side).addScaledVector(track, along);
    mark.y = Math.max(map.height(mark.x, mark.z), map.waterLevel);
  }
  fly(v: VehicleState, def: AirDef, map: BattleMap, throttle: number, out: ControlInput) {
    holdCourse(v, def, map, 0, out);
    out.throttle = throttle;
    if (!this.marked) return;
    const want = heading(this.mark.x - v.pos.x, this.mark.z - v.pos.z) - heading(this.offset.x, this.offset.z);
    const course = heading(v.vel.x, v.vel.z) + clamp(wrapPi(want) * 1.6, -LEAD, LEAD), flat = Math.hypot(out.aim.x, out.aim.z);
    out.aim.set(Math.sin(course) * flat, out.aim.y, Math.cos(course) * flat);
  }
  place(v: VehicleState, pos: Vector3, quat: Quaternion) {
    pos.copy(this.hit).addScaledVector(this.track, this.ahead).setY(Math.max(v.pos.y - 3, this.hit.y + 30));
    quat.setFromRotationMatrix(basis.makeBasis(right.crossVectors(this.track, UP), this.track, UP));
    return (2 * Math.atan(BASE / this.zoom)) / DEG;
  }
}
