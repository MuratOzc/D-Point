import { Quaternion, Vector3 } from 'three';
import { approach, clamp } from '../core/math.ts';
import type { BattleMap } from '../world/types.ts';
import type { GroundDef } from '../core/types/vehicles.ts';
import type { VehicleState, WorldState } from '../core/types/state.ts';
import { getDef } from '../content/index.ts';
import { fitness } from '../battle/damage/index.ts';
import { stepGround, stepHulk } from '../battle/ground/index.ts';
import { groundSpec } from '../battle/ground/spec.ts';
import { pull } from '../battle/ground/tow.ts';
import { TICK, neutralInput } from '../battle/match/index.ts';
import { copyPose, newPose, type Pose } from './protocol/pose.ts';

export interface Heard { t: number; pose: Pose; }
interface Past { t: number; pos: Vector3; quat: Quaternion; vel: Vector3; }
interface Near { body: VehicleState; prev: Pose; log: Past[]; seen: number; shown: number; off: Vector3; turn: Quaternion; }

const LOG = 60, MOST = 8, FAR_M = 10, FAR_S = 1.4, CLOSE_M = 1.5, CLOSE_S = 0.9, SHOW_S = 0.7, LOST_M = 5;
const TRUST = 0.4;
/** Height and tilt come from the ground and the springs; corrected as hard as the rest, a hull would never stop rocking. */
const LIE = 0.15, LEVEL_M = 1;
const QUIET_S = 0.08;
const BLUR_S = 0.045;
const twin = (v: VehicleState): VehicleState => ({ ...v, pos: v.pos.clone(), quat: v.quat.clone(), vel: v.vel.clone(), angVel: v.angVel.clone(), stick: v.stick.clone() });
const d = new Vector3(), e = new Vector3(), ev = new Vector3(), ev2 = new Vector3(), lo = new Vector3(), hi = new Vector3(), dir = new Vector3(), q = new Quaternion(), spin = new Quaternion(), yaw = new Quaternion(), ONE = new Quaternion(), UP = new Vector3(0, 1, 0);
const input = neutralInput();

export class Neighbours {
  private readonly near = new Map<number, Near>();
  private readonly world: WorldState;
  private readonly map: BattleMap;
  private readonly heard: (id: number) => Heard | undefined;

  constructor(world: WorldState, map: BattleMap, heard: (id: number) => Heard | undefined) { this.world = world; this.map = map; this.heard = heard; }

  *bodies(): Generator<VehicleState> { for (const n of this.near.values()) yield n.body; }
  body(id: number) { return this.near.get(id)?.body; }

  gather(me: VehicleState, now: number, news: number) {
    const { near, world } = this;
    for (const id of near.keys()) if (!world.vehicles.has(id)) near.delete(id);
    for (const o of world.vehicles.values()) {
      if (o.id === me.id || getDef(o.defId).kind !== 'ground') continue;
      let n = near.get(o.id);
      const last = this.heard(o.id);
      if (!last || !(this.tied(me, o) || this.within(me, n?.body ?? o, FAR_M, FAR_S))) { if (n && n.shown <= 0) near.delete(o.id); else if (n && last) this.learn(n, last, now, news); continue; }
      if (!n) { if (near.size < MOST || this.tied(me, o)) near.set(o.id, (n = this.meet(o, last, now))); else continue; }
      n.body.alive = o.alive;
      n.body.tow = o.tow;
      this.learn(n, last, now, news);
    }
    for (const n of near.values()) copyPose(n.prev, n.body);
  }
  step(me: VehicleState, now: number) {
    for (const { body } of this.near.values()) {
      const def = getDef(body.defId) as GroundDef;
      if (body.alive) {
        input.throttle = body.throttle; input.steer = body.stick.y; input.brake = body.stick.x > 0.5;
        input.aim.set(0, 0, 1).applyQuaternion(body.quat);
        stepGround(body, def, input, fitness(body, def), this.map, this.world.destroyed, this.others(me, body), 0, TICK);
      } else stepHulk(body, def, this.map, this.world.destroyed, this.wrecks(body), TICK);
    }
    this.cables(me);
    for (const n of this.near.values()) {
      const { body } = n;
      n.log.push({ t: now, pos: body.pos.clone(), quat: body.quat.clone(), vel: body.vel.clone() });
      if (n.log.length > LOG) n.log.shift();
      const wide = n.shown > 0 ? 2 : 1;
      n.shown = approach(n.shown, this.tied(me, body) || this.within(me, body, CLOSE_M * wide, CLOSE_S) ? 1 : 0, TICK / SHOW_S);
      n.off.multiplyScalar(Math.exp(-10 * TICK));
      n.turn.slerp(ONE, 1 - Math.exp(-10 * TICK));
    }
  }
  show(f: number) {
    for (const [id, n] of this.near) {
      const o = this.world.vehicles.get(id);
      if (!o || n.shown <= 0) continue;
      const k = n.shown * n.shown * (3 - 2 * n.shown);
      o.pos.lerp(d.lerpVectors(n.prev.pos, n.body.pos, f).add(n.off), k);
      o.quat.slerp(q.copy(n.prev.quat).slerp(n.body.quat, f).premultiply(n.turn), k);
      o.vel.lerp(n.body.vel, k);
    }
  }

  private tied(me: VehicleState, o: VehicleState) { return me.tow?.otherId === o.id || o.tow?.otherId === me.id; }
  private cables(me: VehicleState) {
    const at = (id: number) => (id === me.id ? me : this.near.get(id)?.body);
    for (const v of [me, ...this.bodies()]) {
      const o = v.tow && at(v.tow.otherId);
      if (o) pull(v, o, v.tow!, false, false, TICK);
    }
  }
  private *others(me: VehicleState, but: VehicleState): Generator<VehicleState> { yield me; for (const n of this.near.values()) if (n.body !== but) yield n.body; }
  private *wrecks(but: VehicleState): Generator<VehicleState> { for (const n of this.near.values()) if (n.body !== but && !n.body.alive) yield n.body; }
  private within(a: VehicleState, b: VehicleState, metres: number, seconds: number) {
    d.subVectors(b.pos, a.pos).setY(0);
    const far = d.length(), closing = far > 0.1 ? (d.dot(a.vel) - d.dot(b.vel)) / far : 0;
    return far - reach(a, d, far) - reach(b, d, far) < metres + seconds * Math.max(0, closing);
  }
  private meet(o: VehicleState, last: Heard, now: number): Near {
    const body = twin(o), log: Past[] = [], { pose, t } = last;
    copyPose(body, pose);
    for (let i = LOG; i > 0; i--) {
      const at = now - i * TICK, s = at - t;
      log.push({ t: at, pos: pose.pos.clone().addScaledVector(pose.vel, s), quat: turned(pose, s, new Quaternion()), vel: pose.vel.clone() });
    }
    body.pos.copy(log[LOG - 1].pos);
    body.quat.copy(log[LOG - 1].quat);
    return { body, prev: copyPose(newPose(), body), log, seen: t, shown: 0, off: new Vector3(), turn: new Quaternion() };
  }
  private learn(n: Near, { t, pose }: Heard, now: number, news: number) {
    if (pose.vel.lengthSq() < 0.01) t = Math.max(t, news - QUIET_S);
    if (t < n.seen + TICK) return;
    n.seen = t;
    const { log, body } = n;
    let i = log.length - 1;
    while (i > 0 && log[i].t > t) i--;
    const was = log[i];
    if (t < was.t - TICK) return;
    const s = t - was.t;
    e.copy(pose.pos).sub(was.pos).addScaledVector(was.vel, -s);
    lo.copy(was.vel);
    hi.copy(was.vel);
    for (let k = log.length - 1; k >= 0 && log[k].t > t - BLUR_S; k--) if (log[k].t < t + BLUR_S) { lo.min(log[k].vel); hi.max(log[k].vel); }
    ev.copy(pose.vel).sub(ev2.copy(pose.vel).clamp(lo, hi));
    body.throttle = pose.throttle;
    body.stick.copy(pose.stick);
    if (e.length() > LOST_M) {
      const fresh = this.meet(body, { t, pose }, now);
      Object.assign(n, { ...fresh, body, shown: 0 });
      copyPose(body, fresh.body);
      return;
    }
    const trust = pose.vel.lengthSq() < 0.01 && body.vel.lengthSq() < 0.04 ? 1 : TRUST;
    const lie = Math.abs(e.y) > LEVEL_M ? 1 : LIE;
    e.multiplyScalar(trust);
    ev.multiplyScalar(trust);
    e.y *= lie;
    ev.y = 0;
    spin.copy(pose.quat).multiply(q.copy(was.quat).invert());
    if (spin.w < 0) spin.set(-spin.x, -spin.y, -spin.z, -spin.w);
    yaw.set(0, spin.y, 0, spin.w).normalize();
    spin.multiply(q.copy(yaw).invert()).slerp(ONE, 1 - trust * lie).multiply(yaw.slerp(ONE, 1 - trust));
    for (let k = i; k < log.length; k++) {
      const p = log[k];
      p.pos.add(e).addScaledVector(ev, Math.max(0, p.t - t));
      p.vel.add(ev);
      p.quat.premultiply(spin).normalize();
    }
    const ahead = clamp(now - t, 0, 1);
    d.copy(e).addScaledVector(ev, ahead);
    body.pos.add(d);
    body.vel.add(ev);
    body.quat.premultiply(spin).normalize();
    n.off.sub(d);
    n.turn.multiply(q.copy(spin).invert());
  }
}
const reach = (v: VehicleState, to: Vector3, far: number) => {
  const s = groundSpec(getDef(v.defId) as GroundDef), along = far > 0.1 ? Math.abs(dir.set(0, 0, 1).applyQuaternion(v.quat).dot(to)) / far : 1;
  return along * s.halfL + Math.sqrt(Math.max(0, 1 - along * along)) * s.halfW;
};
const turned = (p: Pose, s: number, out: Quaternion) => out.setFromAxisAngle(UP, p.angVel.y * s).premultiply(p.quat);
