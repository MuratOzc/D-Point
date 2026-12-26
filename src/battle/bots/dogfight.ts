import { Vector3 } from 'three';
import { G, clamp, lerp } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import { getDef } from '../../content/index.ts';
import type { Airframe } from './airframe.ts';
import type { Ctx } from './context.ts';
import { edge, figures, type Edge } from './match-up.ts';
import type { Contact } from './senses.ts';

export type Plan = 'turn' | 'run' | 'away' | 'quit' | 'wait' | 'break' | 'dive' | 'scissors';
export interface View {
  k: Contact;
  dist: number;
  rel: Vector3;
  off: number;
  his: number;
  above: number;
  closing: number;
}
const fwd = new Vector3(), his = new Vector3(), side = new Vector3(), flat = new Vector3(), d = new Vector3();
const UP = new Vector3(0, 1, 0);

export function look(c: Ctx<AirDef>, k: Contact, out: View): View {
  const { me } = c;
  fwd.set(0, 0, 1).applyQuaternion(me.quat);
  out.k = k;
  out.rel.copy(k.pos).addScaledVector(k.vel, k.seen ? 0 : Math.min(3, c.now - k.seenAt)).sub(me.pos);
  out.dist = Math.max(1, out.rel.length());
  out.rel.divideScalar(out.dist);
  if (k.seen) his.set(0, 0, 1).applyQuaternion(k.v.quat); else his.copy(k.vel).normalize();
  out.off = fwd.angleTo(out.rel);
  out.his = Math.PI - his.angleTo(out.rel);
  out.above = me.pos.y - k.pos.y + (me.vel.lengthSq() - k.vel.lengthSq()) / (2 * G);
  out.closing = d.copy(me.vel).sub(k.vel).dot(out.rel);
  return out;
}

export class Dogfight {
  plan: Plan = 'turn';
  private boom = false;
  private foe = -1;
  private odds: Edge = { turn: 0, energy: 0, dive: 0, roll: 0, guns: 0 };
  private since = 0;
  private strayed = 0;
  private wing = 1;
  private flipAt = 0;
  private gunnersM = 0;
  private readonly course = new Vector3();

  private go(c: Ctx, p: Plan) {
    if (this.plan === p) return;
    this.plan = p;
    this.since = c.now;
    this.strayed = 0;
  }
  private meet(c: Ctx<AirDef>, k: Contact) {
    if (this.foe === k.id) return;
    this.foe = k.id;
    const o = (this.odds = edge(c.def, getDef(k.v.defId) as AirDef));
    this.boom = !c.skill.careless && (o.turn < -0.04 || (o.turn < 0.04 && o.energy + o.dive * 0.4 > 0.2)) !== c.rng.chance(0.45 * (1 - c.skill.craft) ** 1.5);
    this.gunnersM = c.skill.craft > 0.4 ? Math.max(0, ...((getDef(k.v.defId) as AirDef).turrets ?? []).map((t) => (t.dir[2] < 0 ? t.rangeM : 0))) : 0;
    this.go(c, this.boom ? 'run' : 'turn');
  }

  fight(c: Ctx<AirDef>, frame: Airframe, v: View, shot: Vector3 | null, reach: number) {
    this.meet(c, v.k);
    const { input, def } = c, sp = frame.speed;
    input.throttle = sp > def.vne * 0.86 ? 0.3 : 1.1;
    input.brake = false;
    return this.boom ? this.strike(c, frame, v, shot, reach) : this.circle(c, frame, v, shot, reach);
  }

  private chase(c: Ctx<AirDef>, frame: Airframe, v: View, shot: Vector3 | null) {
    const easy = figures(c.def).climbMs;
    if (v.off > 0.7 && (v.rel.y < -0.6 ? frame.speed < easy * 1.1 : v.rel.y < -0.2 && frame.speed < c.def.stallMs * 1.5)) { frame.dip(c, Math.atan2(v.rel.x, v.rel.z), easy); return; }
    if (shot) { c.input.aim.copy(shot); return; }
    const lead = clamp(v.dist / Math.max(80, frame.speed + 60), 0, 9) * 0.8, k = v.k;
    frame.toward(c, k.pos.x + k.vel.x * lead, k.pos.y + k.vel.y * lead * 0.5 + (v.dist > 1800 ? 180 : 0), k.pos.z + k.vel.z * lead);
  }

  private circle(c: Ctx<AirDef>, frame: Airframe, v: View, shot: Vector3 | null, reach: number) {
    const { input } = c, f = figures(c.def), sp = frame.speed, { dist } = v;
    if (v.above < -220 && v.his > 1 && dist > reach * 0.8 && v.k.vel.y > 0.12 * v.k.vel.length()) this.go(c, 'wait');
    else if (this.plan !== 'wait' || v.his < 0.7 || v.above > -80 || dist < reach * 0.6) this.go(c, 'turn');
    if (this.plan === 'wait') {
      flat.copy(v.rel).setY(0).normalize();
      input.aim.copy(flat).setY(sp > f.climbMs * 1.1 ? 0.22 : 0.08).normalize();
      return false;
    }
    return this.pursue(c, frame, v, shot);
  }

  private pursue(c: Ctx<AirDef>, frame: Airframe, v: View, shot: Vector3 | null) {
    const { me, def, input } = c, f = figures(def), sp = frame.speed, { dist, off } = v;
    this.chase(c, frame, v, shot);
    if (dist < 420 && off > 0.9) input.aim.copy(v.rel).addScaledVector(UP, me.pos.y > v.k.pos.y + 250 ? -0.1 : sp > f.circleMs * 1.15 ? 0.45 : 0.1).normalize();
    if (off > 0.5 && sp < f.circleMs * 0.9) { input.aim.y -= frame.agl > 400 ? 0.18 : 0.04; input.aim.normalize(); }
    if (off < 0.6 && dist < 350 && v.closing > 35) input.throttle = 0.3;
    else if (off > 0.6 && sp > def.cornerMs * 1.2) { input.throttle = 0.4; input.brake = sp > def.cornerMs * 1.45; }
    if (this.gunnersM && v.his > 1.9 && off < 0.5 && dist < this.gunnersM * 1.4 && v.closing > -8) { input.throttle = 0.2; input.brake = dist < this.gunnersM * 1.25; }
    return dist < 1500 && off > ((me.flapsSet ?? 0) > 0 ? 0.15 : 0.35) && sp < f.circleMs * 1.15;
  }

  private strike(c: Ctx<AirDef>, frame: Airframe, v: View, shot: Vector3 | null, reach: number) {
    const { def, now, skill } = c, f = figures(def), sp = frame.speed, { dist, off } = v, age = now - this.since;
    const hunted = v.his < 0.6 && off > 1.4, high = c.me.pos.y - v.k.pos.y, room = Math.max(1000, (sp * sp) / (G * 1.6));
    if (this.plan === 'quit') {
      if (v.above > 120 || (dist > 2600 && v.above > -60) || dist > 4200 || age > 70) this.go(c, 'run');
    } else if (v.above < -400 && age > 1 && (v.his > 0.7 || dist > reach) && c.rng.chance(c.dt * 0.8 * skill.craft)) {
      this.leave(c, v);
      this.go(c, 'quit');
    } else if (this.plan === 'away') {
      if ((high > 60 && sp < f.climbMs * 1.05 && (!hunted || dist > reach * 0.6)) || (high > 350 && !hunted) || (dist > room * 1.3 && !hunted) || dist > room * 2 || age > 25) this.go(c, 'run');
    } else {
      const perched = v.above > 250 && high > 150 && dist > 450;
      this.strayed = off > v.his + 0.15 && dist < room && !perched ? this.strayed + c.dt : Math.max(0, this.strayed - c.dt);
      const faster = sp - v.k.vel.length(), tired = this.strayed > lerp(6, 1, skill.craft);
      if (tired && v.his > 0.9 && (faster > 8 || dist > 600 || v.above > 200)) this.leave(c, v);
      else this.go(c, 'run');
    }
    if (this.plan === 'quit') { this.flee(c, frame, v); return false; }
    if (this.plan === 'away') { this.extend(c, frame, v, reach); return false; }
    const tight = this.pursue(c, frame, v, shot);
    if (dist > 3000 && v.above < 350) c.input.aim.setY(sp > f.climbMs * 1.15 ? 0.28 : 0.16).normalize();
    return tight;
  }

  private extend(c: Ctx<AirDef>, frame: Airframe, v: View, reach: number) {
    const f = figures(c.def), sp = frame.speed, safe = v.dist > reach || v.his > 0.5, plunge = this.odds.dive > 0.2 && frame.agl > 500 && sp < f.dive * 0.82 && v.dist < reach * 2.5;
    const el = v.above > 150 && (safe || v.above > 300) && sp > f.climbMs && (!plunge || v.above > 250) ? 0.8 : plunge ? -0.7 : v.dist > reach * 1.5 || v.his > 1 ? (sp > f.climbMs * 1.3 ? 0.25 : 0.1) : frame.agl > 500 ? -0.06 : 0.02;
    c.input.aim.copy(this.course).setY(Math.tan(el)).normalize();
  }

  private flee(c: Ctx<AirDef>, frame: Airframe, v: View) {
    const { me, def, map, input } = c, home = map.spawns[me.team].air, sp = frame.speed, f = figures(def);
    flat.set(home.x * 0.5 - me.pos.x, 0, home.z * 0.5 - me.pos.z);
    const l = flat.length();
    if (l > 900) this.course.addScaledVector(flat.divideScalar(l), 0.25 * c.dt).normalize();
    this.course.addScaledVector(flat.copy(v.rel).setY(0).normalize(), -0.6 * c.dt).normalize();
    const el = v.dist < 1700 ? (frame.agl > 450 && sp < def.vne * 0.8 ? -0.5 : 0.03) : sp > f.climbMs * 1.2 ? 0.25 : 0.12;
    input.aim.copy(this.course).setY(Math.tan(el)).normalize();
  }

  private leave(c: Ctx<AirDef>, v: View) {
    this.go(c, 'away');
    this.course.copy(c.me.vel).setY(0).normalize();
    flat.copy(v.rel).setY(0).normalize();
    if (v.dist > 200) this.course.addScaledVector(flat, this.course.dot(flat) > 0 ? 0 : -0.4).normalize();
  }

  defend(c: Ctx<AirDef>, frame: Airframe, v: View, fresh: boolean) {
    const { me, def, now, input, skill } = c, o = edge(def, getDef(v.k.v.defId) as AirDef), sp = frame.speed, f = figures(def), agl = frame.agl;
    side.crossVectors(fwd.set(0, 0, 1).applyQuaternion(me.quat), UP).normalize();
    if (this.boom && v.off > 1.3 && ((v.dist > 380 && v.closing < 12) || (v.above > 220 && v.dist > 180 && sp > f.climbMs))) {
      if (this.plan !== 'away' && this.plan !== 'quit') this.leave(c, v);
      input.throttle = 1.1;
      if (this.plan === 'quit') this.flee(c, frame, v); else this.extend(c, frame, v, def.era === 'modern' ? 950 : 620);
      this.flipAt = 0;
      return;
    }
    if (fresh || this.flipAt === 0) {
      this.wing = side.dot(v.rel) > 0 ? 1 : -1;
      this.flipAt = now + 2.5;
      this.go(c, skill.careless || c.rng.chance(0.4 * (1 - skill.craft)) ? 'break' : o.dive > 0.3 && o.turn < 0.05 && agl > 900 && sp < def.vne * 0.8 ? 'dive' : o.turn < -0.04 && o.roll > 0.2 && v.dist < 500 ? 'scissors' : 'break');
    }
    input.throttle = 1.1;
    input.brake = false;
    flat.copy(fwd).setY(0).normalize();
    if (this.plan === 'dive') {
      if (agl < 450 || sp > def.vne * 0.86) this.leave(c, v);
      input.aim.copy(flat).addScaledVector(side, this.wing * 0.35).setY(-0.85).normalize();
      return;
    }
    if (this.plan === 'away') { this.extend(c, frame, v, 0); return; }
    if (this.plan === 'scissors' && now >= this.flipAt) { this.wing = -this.wing; this.flipAt = now + f.rollS + 0.9 + c.rng.next() * 0.8; }
    input.aim.copy(flat).multiplyScalar(0.3).addScaledVector(side, this.wing);
    input.aim.y = agl > 700 ? (sp < f.circleMs ? -0.4 : -0.1) : agl > 350 ? 0 : 0.18;
    input.aim.normalize();
    if (v.closing < -40 && v.dist < 350 && sp > f.circleMs) input.throttle = 0.4;
  }
}
