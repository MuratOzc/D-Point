import { Quaternion, Vector3 } from 'three';
import { lerp, wrapPi } from '../../core/math.ts';
import type { ShellState, VehicleState, WorldState } from '../../core/types/state.ts';
import { TICK } from './consts.ts';

interface Slot { v: VehicleState; p0: Vector3; p1: Vector3; q0: Quaternion; q1: Quaternion; a: [number, number, number, number]; }
/** `restore` must run before the next tick: `blend` leaves in-between poses in the live state. */
export class Smoother {
  private slots = new Map<number, Slot>();
  private shells: { s: ShellState; p: Vector3; dist: number }[] = [];
  private blended = false;

  before(w: WorldState) {
    for (const v of w.vehicles.values()) {
      let s = this.slots.get(v.id);
      if (!s) this.slots.set(v.id, (s = { v, p0: new Vector3(), p1: new Vector3(), q0: new Quaternion(), q1: new Quaternion(), a: [0, 0, 0, 0] }));
      s.p0.copy(v.pos);
      s.q0.copy(v.quat);
      s.a[0] = v.turretYaw;
      s.a[1] = v.gunPitch;
    }
  }
  blend(w: WorldState, k: number) {
    for (const [id, s] of this.slots) {
      if (!w.vehicles.has(id)) { this.slots.delete(id); continue; }
      const v = s.v;
      s.p1.copy(v.pos);
      s.q1.copy(v.quat);
      s.a[2] = v.turretYaw;
      s.a[3] = v.gunPitch;
      v.pos.lerpVectors(s.p0, s.p1, k);
      v.quat.slerpQuaternions(s.q0, s.q1, k);
      v.turretYaw = wrapPi(s.a[0] + wrapPi(s.a[2] - s.a[0]) * k);
      v.gunPitch = lerp(s.a[1], s.a[3], k);
    }
    this.shells.length = 0;
    for (const s of w.shells.values()) {
      this.shells.push({ s, p: s.pos.clone(), dist: s.dist });
      const back = Math.min((1 - k) * TICK, s.age);
      s.pos.addScaledVector(s.vel, -back);
      s.dist = Math.max(0, s.dist - back * s.vel.length());
    }
    this.blended = true;
  }
  restore() {
    if (!this.blended) return;
    this.blended = false;
    for (const { v, p1, q1, a } of this.slots.values()) {
      v.pos.copy(p1);
      v.quat.copy(q1);
      v.turretYaw = a[2];
      v.gunPitch = a[3];
    }
    for (const { s, p, dist } of this.shells) { s.pos.copy(p); s.dist = dist; }
  }
}
