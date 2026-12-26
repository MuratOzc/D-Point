import { Vector3 } from 'three';
import { DEG, G, clamp, lerp, wrapPi } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { FlapSetting } from '../../core/types/state.ts';
import { stallNow } from '../air/index.ts';
import { flapNext, flapStep, flapStrain, indicated } from '../air/flaps.ts';
import { fitness } from '../damage/index.ts';
import type { Ctx } from './context.ts';
import { figures } from './match-up.ts';

type Leg = 'none' | 'home' | 'final' | 'around' | 'stop' | 'turn' | 'takeoff';

const nose = new Vector3(), top = new Vector3(), gap = new Vector3(), drift = new Vector3(), side = new Vector3();
const APPROACH_M = 3400, GLIDE = Math.tan(4 * DEG);

export class Airframe {
  speed = 0;
  agl = 0;
  steer = 1;
  power = 1;
  leg: Leg = 'none';
  care = 1;
  readonly ahead = new Vector3();
  private readonly sweep = new Vector3();
  private readonly was = new Vector3();
  private sightAt = -1;
  private turn = 1;
  private turnedAt = -99;
  private react = 0;
  private net = 1;
  private fitAt = 0;
  private legAt = 0;
  private tries = 0;
  private far = false;
  private leverAt = 0;

  update(c: Ctx<AirDef>) {
    this.care = 1;
    const { me, def, now } = c, sp = (this.speed = Math.max(20, me.vel.length()));
    if (now >= this.fitAt) { const f = fitness(me, def); this.steer = f.steer; this.power = f.drive; this.fitAt = now + 0.25; }
    this.agl = me.pos.y - floorAt(c, me.pos.x, me.pos.z);
    nose.set(0, 0, 1).applyQuaternion(me.quat);
    this.ahead.copy(nose);
    top.set(0, 1, 0).applyQuaternion(me.quat);
    const bank = Math.acos(clamp(top.y / Math.max(0.2, Math.sqrt(1 - nose.y * nose.y)), -1, 1)), ail = Math.max(0.15, this.steer);
    const roll = def.rates.rollDegS * DEG * 0.6 * clamp((sp / def.cornerMs) * 1.35, 0.1, 1) * ail;
    this.react = 0.45 + def.wingSpan / 60 + bank / roll;
    const lift = 0.8 * (sp / def.stallMs) ** 2, frame = def.gLimit[1] * (def.cls === 'bomber' ? 0.65 : 0.72);
    this.net = Math.max(0.35, Math.min(lift, frame) * clamp(this.steer * 1.3 - 0.12, 0.1, 1) - 0.9);
  }

  sink(c: Ctx<AirDef>, dive = Math.asin(clamp(-c.me.vel.y / this.speed, -1, 1))) {
    if (dive <= 0) return 0;
    const sp = this.speed + 6;
    return this.care * (((sp * sp) / (G * this.net)) * (1 - Math.cos(dive)) + sp * Math.sin(dive) * this.react);
  }

  point(c: Ctx<AirDef>, d: Vector3) {
    const { me, def, input } = c;
    nose.set(0, 0, 1).applyQuaternion(me.quat);
    const push = def.cls === 'fighter' ? 0.27 : 0.42, low = Math.asin(clamp(nose.y, -1, 1)) - push, el = Math.asin(clamp(d.y, -1, 1));
    if (el >= low) { input.aim.copy(d); return; }
    const k = Math.cos(low) / Math.max(1e-3, Math.hypot(d.x, d.z));
    input.aim.set(d.x * k, Math.sin(low), d.z * k).normalize();
  }
  sight(c: Ctx<AirDef>, at: Vector3, d: Vector3) {
    const { me, def, input, now } = c;
    nose.set(0, 0, 1).applyQuaternion(me.quat);
    const wild = nose.angleTo(d), el = Math.asin(clamp(nose.y, -1, 1)), aside = wrapPi(Math.atan2(d.x, d.z) - Math.atan2(nose.x, nose.z));
    if (now - this.sightAt < 0.2 && wild < 0.35) this.sweep.lerp(gap.copy(d).sub(this.was).divideScalar(Math.max(0.02, now - this.sightAt)), 0.3); else this.sweep.set(0, 0, 0);
    this.was.copy(d);
    this.sightAt = now;
    if (wild > 0.6 && Math.abs(aside) < 0.35) {
      const low = Math.max(Math.asin(clamp(d.y, -1, 1)), el - 0.55), h = Math.atan2(d.x, d.z);
      input.aim.set(Math.sin(h) * Math.cos(low), Math.sin(low), Math.cos(h) * Math.cos(low));
      return wild;
    }
    input.aim.copy(d);
    if (wild < 0.3) input.aim.add(gap.copy(d).sub(nose)).addScaledVector(this.sweep, 0.5).normalize();
    top.set(0, 1, 0).applyQuaternion(me.quat);
    side.set(1, 0, 0).applyQuaternion(me.quat);
    const bank = Math.atan2(-side.y, top.y);
    if (top.y < 0.1 && def.rates.rollDegS < 80 && wild < 0.4) { input.roll = Math.sign(bank); return wild; }
    if (wild > 0.22) return wild;
    const path = wrapPi(Math.atan2(at.x - me.pos.x, at.z - me.pos.z) - Math.atan2(me.vel.x, me.vel.z));
    input.roll = clamp((4 * (bank - clamp(Math.atan((this.speed * path) / G), -1, 1))) / (def.rates.rollDegS * DEG), -1, 1) || 1e-6;
    input.yaw = clamp((me.vel.dot(side) / this.speed - 2 * d.dot(side) + nose.dot(side)) / (clamp(def.rates.yawDegS * 0.85, 3, 12) * DEG), -1, 1);
    return wild;
  }
  toward(c: Ctx<AirDef>, x: number, y: number, z: number) {
    const { me } = c, dx = x - me.pos.x, dz = z - me.pos.z, flat = Math.hypot(dx, dz), track = Math.atan2(me.vel.x, me.vel.z);
    const h = track + clamp(wrapPi(Math.atan2(dx, dz) - track), -1.25, 1.25);
    const climb = clamp((y - me.pos.y) / clamp(flat, 500, 2200), c.def.cls === 'bomber' ? -0.16 : -0.4, this.speed < c.def.stallMs * 1.7 ? 0.08 : 0.38);
    this.point(c, side.set(Math.sin(h) * Math.cos(climb), Math.sin(climb), Math.cos(h) * Math.cos(climb)));
  }
  dip(c: Ctx<AirDef>, heading: number, easyMs: number) {
    const { me } = c, track = Math.atan2(me.vel.x, me.vel.z), turn = clamp(this.speed / easyMs - 0.7, 0, 0.7), h = track + clamp(wrapPi(heading - track), -turn, turn), el = this.agl > 500 ? -0.45 : -0.1;
    this.point(c, side.set(Math.sin(h) * Math.cos(el), Math.sin(el), Math.cos(h) * Math.cos(el)));
  }
  hold(c: Ctx<AirDef>, ms: number) {
    c.input.throttle = clamp(0.75 + (ms - this.speed) * 0.04, 0, 1.1);
    c.input.brake = this.speed > ms * 1.25;
  }

  guard(c: Ctx<AirDef>) {
    const { me, def, map, input } = c, sp = this.speed;
    const near = this.reach(c) > map.airHalf * 0.93 || Math.max(Math.abs(me.pos.x), Math.abs(me.pos.z)) > map.airHalf * 0.88;
    if (near) {
      this.toward(c, 0, Math.max(me.pos.y * (def.cls === 'bomber' ? 1.1 : 0.9), 700), 0);
      input.fire = input.fireSecondary = false;
      input.roll = input.yaw = 0;
    }
    if (me.pos.y > 4200) input.aim.y = Math.min(input.aim.y, -0.08);
    this.collide(c);

    const dive = Math.asin(clamp(-me.vel.y / sp, -1, 1)), margin = (def.cls === 'bomber' ? 200 : 42 + def.wingSpan) * (this.steer < 0.6 ? 1.8 : 1) * this.care;
    const span = this.react + Math.max(0, dive) * (sp / (G * this.net)) + 1.2;
    let high = -1e9;
    for (let i = 0; i <= 6; i++) high = Math.max(high, floorAt(c, me.pos.x + (me.vel.x * span * i) / 6, me.pos.z + (me.vel.z * span * i) / 6));
    const room = me.pos.y - this.sink(c, dive) - high;
    let need = -1;
    for (let i = 1; i <= 6; i++) {
      const t = span + i * 1.4;
      need = Math.max(need, (floorAt(c, me.pos.x + me.vel.x * t, me.pos.z + me.vel.z * t) + margin - me.pos.y) / Math.max(120, Math.hypot(me.vel.x, me.vel.z) * (t - this.react)));
    }
    if (room < margin) {
      const urgency = clamp((margin * 1.3 - room) / margin, 0.3, 1);
      side.copy(me.vel).setY(0).normalize();
      if (near && urgency < 0.95) { const h = Math.atan2(side.x, side.z), t = h + clamp(wrapPi(Math.atan2(-me.pos.x, -me.pos.z) - h), -0.6, 0.6); side.set(Math.sin(t), 0, Math.cos(t)); }
      const boxed = def.cls !== 'fighter' && !near && room > margin * 0.25 && need > this.uphill(c);
      if (boxed) { const h = Math.atan2(side.x, side.z) + this.valley(c) * 1.1; side.set(Math.sin(h), 0, Math.cos(h)); }
      input.aim.set(side.x, sp < def.stallMs * 1.25 && room > 40 ? 0.05 : boxed ? 0.25 : 0.3 + urgency * 0.6, side.z).normalize();
      input.throttle = dive > 0.35 && sp > def.cornerMs * 1.4 ? 0.2 : 1.1;
      input.brake = false;
      input.fireSecondary = false;
      input.roll = input.yaw = 0;
      if (urgency > 0.6) input.fire = false;
      return;
    }
    if (need > 0.12 && def.cls !== 'fighter' && need > this.uphill(c)) {
      const h = Math.atan2(me.vel.x, me.vel.z) + this.valley(c) * 1.1;
      input.aim.set(Math.sin(h), sp < def.stallMs * 1.4 ? 0.02 : 0.1, Math.cos(h)).normalize();
      input.roll = input.yaw = 0;
      input.throttle = 1.1;
      input.brake = false;
      return;
    }
    if (need > 0.02 && input.aim.y < need + 0.05) { input.aim.y = Math.min(0.75, need + 0.08); input.throttle = 1.1; input.brake = false; }
    if (sp < def.stallMs * 1.3) { input.throttle = 1.1; input.brake = false; input.aim.y = Math.min(input.aim.y, room > 250 ? -0.2 : 0); }
    if (sp > def.vne * 0.88) { input.throttle = 0; input.brake = true; input.aim.y = Math.max(input.aim.y, room > 600 ? -0.1 : 0.12); }
    input.aim.normalize();
  }

  private uphill({ def }: Ctx<AirDef>) {
    const f = figures(def), spare = Math.max(0, this.speed ** 2 - (def.stallMs * 1.35) ** 2) / (2 * G);
    return (f.climb * this.power * 0.8) / Math.max(f.climbMs, this.speed) + spare / (this.speed * 9);
  }
  private valley(c: Ctx<AirDef>) {
    const { me } = c, h = Math.atan2(me.vel.x, me.vel.z), top = (side: number) => {
      let y = -1e9;
      for (let i = 1; i <= 4; i++) y = Math.max(y, floorAt(c, me.pos.x + Math.sin(h + side * 1.2) * i * 260, me.pos.z + Math.cos(h + side * 1.2) * i * 260));
      return y;
    };
    if (c.now - this.turnedAt > 6) this.turn = top(1) < top(-1) ? 1 : -1;
    this.turnedAt = c.now;
    return this.turn;
  }
  private reach({ me, map }: Ctx<AirDef>) {
    let x = me.pos.x + me.vel.x * this.react, z = me.pos.z + me.vel.z * this.react, out = Math.max(Math.abs(x), Math.abs(z));
    const flat = Math.hypot(me.vel.x, me.vel.z), rate = (G * Math.max(0.8, Math.sqrt(Math.max(0, (this.net + 0.9) ** 2 - 1)))) / this.speed;
    if (out + (2 * flat) / rate < map.airHalf * 0.93) return out;
    let h = Math.atan2(me.vel.x, me.vel.z);
    const all = wrapPi(Math.atan2(-x, -z) - h), step = all / 8, run = (flat * Math.abs(step)) / rate;
    for (let i = 0; i < 8; i++) {
      h += step;
      x += Math.sin(h - step / 2) * run;
      z += Math.cos(h - step / 2) * run;
      out = Math.max(out, Math.abs(x), Math.abs(z));
    }
    return out;
  }

  private collide(c: Ctx<AirDef>) {
    const { me, def, input } = c;
    for (const list of [c.board.air.blue, c.board.air.red]) for (const o of list) {
      if (o === me || o.grounded) continue;
      gap.copy(o.pos).sub(me.pos);
      if (gap.lengthSq() > 900 * 900) continue;
      drift.copy(o.vel).sub(me.vel);
      const t = -gap.dot(drift) / Math.max(1, drift.lengthSq());
      if (t < 0 || t > 1.7) continue;
      gap.addScaledVector(drift, t);
      const miss = gap.length();
      if (miss > 22 + def.wingSpan) continue;
      if (miss < 3) gap.set(me.id < o.id ? 1 : -1, me.id < o.id ? -1 : 1, 0);
      side.copy(gap).normalize().addScaledVector(nose, -side.dot(nose)).normalize();
      input.aim.copy(nose).addScaledVector(side, -0.6).normalize();
      input.roll = input.yaw = 0;
      return;
    }
  }

  private queued({ me, board }: Ctx<AirDef>, inX: number, inZ: number) {
    return board.air[me.team].some((o) => {
      const dx = o.pos.x - me.pos.x, dz = o.pos.z - me.pos.z;
      return o !== me && o.grounded && dx * inX + dz * inZ > 0 && Math.abs(dx * inZ - dz * inX) < 30;
    });
  }

  flaps(c: Ctx<AirDef>, want: FlapSetting) {
    const { me, def, now } = c, f = def.flaps, set = me.flapsSet ?? 0;
    if (!f || f.auto || me.flaps === undefined || now < this.leverAt) return;
    want = flapStrain(me, def) > 0.96 ? 0 : flapStep(f, want);
    if (set === want || (want > set && indicated(me) > flapNext(me, def)!.ms * 0.96)) return;
    c.actions.push({ type: 'flaps' });
    this.leverAt = now + 0.2;
  }

  goHome(c: Ctx<AirDef>) {
    if (this.leg === 'none') { this.set(c, 'home'); this.tries = 0; }
  }
  depart(c: Ctx<AirDef>) {
    if (this.leg === 'none') this.set(c, 'takeoff');
  }
  private set(c: Ctx, leg: Leg) { this.leg = leg; this.legAt = c.now; }

  recover(c: Ctx<AirDef>, ready: boolean) {
    const { me, def, map, input, now } = c, f = map.spawns[me.team].airfield;
    const inX = Math.sin(f.yaw), inZ = Math.cos(f.yaw), dx = me.pos.x - f.x, dz = me.pos.z - f.z, along = dx * inX + dz * inZ, across = dx * inZ - dz * inX;
    const sp = this.speed, y0 = map.height(f.x, f.z), touch = f.length * 0.34, d = along - touch, flying = !me.grounded, inward = Math.atan2(inX, inZ);
    const track = Math.atan2(me.vel.x, me.vel.z), wheels = me.pos.y - map.height(me.pos.x, me.pos.z) - def.gearHeight;
    input.fire = input.fireSecondary = false;
    const gear = (down: boolean) => { if (flying && me.gearDown !== down && now - this.legAt > 0.3) { c.actions.push({ type: 'gear' }); this.legAt = now; } };

    const stall = stallNow(me, def);
    if (this.leg === 'home') {
      gear(false);
      this.flaps(c, 0);
      const radius = (sp * sp) / (G * Math.sqrt(Math.max(0.5, (this.net + 0.9) ** 2 - 1))), out = Math.abs(wrapPi(track - inward - Math.PI));
      const calm = sp * sp < (def.stallMs * 1.35) ** 2 + 3.2 * Math.max(0, d);
      if (this.far) this.far = d < APPROACH_M + 1400;
      else this.far = d < 2300 && !(Math.abs(across) < 300 && out < 0.5 && calm);
      const at = this.far ? touch + APPROACH_M + 2000 : Math.max(touch, along - clamp(radius * 1.15, 550, 1500));
      const wide = this.far ? Math.min(2.1 * radius, 2600) * (across < 0 ? -1 : 1) : 0;
      this.toward(c, f.x + inX * at + inZ * wide, y0 + clamp(d, 1500, 6500) * GLIDE + 40, f.z + inZ * at - inX * wide);
      this.hold(c, d < 5500 ? def.stallMs * 1.9 : Math.max(def.cornerMs, def.stallMs * 1.9));
      if (d > 1900 && d < 6500 && calm && Math.abs(across) < d * 0.11 && out < 0.4 && me.pos.y < y0 + d * GLIDE + 120) this.set(c, 'final');
      this.guard(c);
      return true;
    }
    if (this.leg === 'final') {
      if (!flying) { this.set(c, 'stop'); return true; }
      if (d < 3200) gear(true);
      this.flaps(c, d < 2600 ? 3 : 2);
      const slip = clamp(across / (sp * (def.cls === 'bomber' ? 9 : 4.5)), -0.4, 0.4), h = inward + Math.PI + slip, want = y0 + def.gearHeight + Math.max(0, d) * GLIDE;
      let el = clamp(-GLIDE + (want - me.pos.y) / Math.max(180, sp * 3), -0.14, 0.08);
      const flare = def.cls === 'bomber' ? Math.max(18, -me.vel.y * 3.2) : Math.max(14, -me.vel.y * 2);
      if (wheels < flare) el = -lerp(def.cls === 'bomber' ? 1 : 0.6, 2.4, clamp(wheels / flare, 0, 1)) * DEG;
      input.aim.set(Math.sin(h) * Math.cos(el), Math.sin(el), Math.cos(h) * Math.cos(el));
      const pace = stall * (d > 2300 ? 1.55 : def.cls === 'bomber' ? 1.25 : 1.32);
      this.hold(c, pace);
      input.brake = sp > pace * 1.04;
      if (wheels < 6) { input.throttle = 0; input.brake = false; }
      const off = Math.abs(wrapPi(track - inward - Math.PI));
      if ((wheels < 35 && wheels > 3 && (Math.abs(across) > 16 || off > 0.09)) || d < -800 || (d < 500 && wheels > d * GLIDE + 70)) { this.set(c, 'around'); this.tries++; }
      return true;
    }
    if (this.leg === 'around') {
      gear(false);
      this.flaps(c, this.agl > 60 ? 0 : 2);
      input.throttle = 1.1;
      input.aim.set(Math.sin(track), sp < def.stallMs * 1.4 ? 0.04 : 0.2, Math.cos(track)).normalize();
      if (this.agl > 80) { if (this.tries > 2) { this.set(c, 'none'); return false; } this.toward(c, f.x + inX * 5200, y0 + 420, f.z + inZ * 5200); if (along > 4600) this.set(c, 'home'); }
      this.guard(c);
      return true;
    }
    if (this.leg === 'stop') {
      const h = inward + Math.PI + clamp(across / 90, -0.25, 0.25);
      input.throttle = 0;
      input.brake = true;
      input.aim.set(Math.sin(h), 0, Math.cos(h));
      if (me.vel.length() > 1) this.legAt = now;
      else if (ready || now - this.legAt > 40) this.set(c, 'turn');
      return true;
    }
    nose.set(0, 0, 1).applyQuaternion(me.quat);
    const face = wrapPi(inward - Math.atan2(nose.x, nose.z)), lane = clamp(-across / 120, -0.2, 0.2);
    if (this.leg === 'turn') {
      input.aim.set(Math.sin(inward), 0, Math.cos(inward));
      input.throttle = me.vel.length() < 5 ? 0.32 : 0.06;
      if (Math.abs(face) < 0.08) this.set(c, 'takeoff');
      return true;
    }
    if (this.leg === 'takeoff') {
      this.flaps(c, wheels > 60 ? 0 : 2);
      if (!flying && me.vel.length() < 8 && this.queued(c, inX, inZ)) { input.throttle = 0; input.brake = true; input.aim.set(inX, 0, inZ); return true; }
      input.throttle = 1.1;
      const lift = me.vel.length() > stall * 1.28 ? 0.14 : 0, h = inward + (flying ? 0 : lane);
      input.aim.set(Math.sin(h), lift, Math.cos(h)).normalize();
      if (wheels > 25) gear(false);
      if (this.agl > 150) { this.set(c, 'none'); return false; }
      return true;
    }
    return false;
  }
}

export const floorAt = (c: Ctx, x: number, z: number): number => Math.max(c.map.height(x, z), c.map.waterLevel);
