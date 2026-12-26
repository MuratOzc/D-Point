import { Vector3 } from 'three';
import { clamp, lerp, wrapPi } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import { getDef } from '../../content/index.ts';
import { floorAt, type Airframe } from './airframe.ts';
import { flatDist, headingTo, type Ctx } from './context.ts';
import { look, type View } from './dogfight.ts';
import type { Senses, Contact } from './senses.ts';
import { planRun, type Run } from './strike.ts';
import { friendNear, type AirArms } from './arms.ts';
import type { Sway } from './sway.ts';
import { flakAt, armsAt } from './prey.ts';

const dir = new Vector3(), to = new Vector3(), rel = new Vector3(), line = new Vector3(), shot = new Vector3(), push = new Vector3();

export type RaidEnd = 'lost' | 'off' | 'worked' | null;

export class Raid {
  running = false;
  low = false;
  hurt = -1;
  readonly worked = { x: 0, z: 0, until: -1 };
  readonly away = { x: 0, z: 0, len: 0 };
  private readonly frame: Airframe;
  private readonly arms: AirArms;
  private readonly senses: Senses;
  private readonly sway: Sway;
  private passes = 0;
  private run: Run | null = null;
  private runAt = 0;
  private lastRun: number | null = null;
  private sightAt = 0;
  private readonly lay = new Vector3();
  private readonly slip = new Vector3();
  private layAt = 0;

  constructor(frame: Airframe, arms: AirArms, senses: Senses, sway: Sway) {
    this.frame = frame;
    this.arms = arms;
    this.senses = senses;
    this.sway = sway;
  }
  calm(c: Ctx<AirDef>) { return this.running ? clamp((c.now - this.runAt - 4) / 4, 0, 1) * c.skill.craft : 0; }

  fly(c: Ctx<AirDef>, k: Contact, view: View): RaidEnd {
    const { me, def, now, map, input } = c, sp = this.frame.speed, craft = c.skill.craft;
    to.copy(k.pos);
    if (!k.seen) to.addScaledVector(k.vel, Math.min(2, now - k.seenAt));
    if (k.air) { const v = look(c, k, view); this.arms.flyMissile(c, k, v.dist, v.off); } else to.y = map.height(to.x, to.z) + getDef(k.v.defId).dims[1] * 0.5;
    const slant = to.distanceTo(me.pos), above = me.pos.y - to.y, flat = flatDist(to, me.pos), aside = Math.abs(wrapPi(headingTo(me.pos, to) - Math.atan2(me.vel.x, me.vel.z)));
    let run = this.run;
    if (!k.air && !this.running && (this.arms.ownMissile(c, 'ATGM') || this.arms.store(c, 'atgm'))) {
      if (this.standoff(c, k, slant)) return null;
      if (!armsAt(c, this.senses, this.arms, k).length) return this.leave(to, 3300);
    }
    if (!run || run.id !== k.id || !me.weapons[run.index].ammo.some((n) => n > 0)) {
      const arms = armsAt(c, this.senses, this.arms, k), arm = arms.length > 1 && c.rng.chance(0.5 * (1 - craft)) ? c.rng.pick(arms) : arms[0];
      if (!arm) {
        this.run = null;
        return 'lost';
      }
      run = this.run = planRun(c, k, to, arm, Math.max(sp, def.cornerMs), this.senses.contacts.values(), this.lastRun);
      this.running = false;
    }

    if (!this.running) {
      const x = to.x + run.x, z = to.z + run.z, d = flatDist(me.pos, { x, z }), steep = Math.atan2(above, flat), track = Math.atan2(me.vel.x, me.vel.z), high = above > run.height * (run.dive > 0.7 ? 0.88 : 0.72);
      const there = d < sp * 1.8 || (d < 700 && Math.abs(wrapPi(Math.atan2(x - me.pos.x, z - me.pos.z) - track)) > 1.4);
      const fits = !run.low && slant > run.open + sp * 3 && steep > run.dive * 0.8 && steep < run.dive * 1.2 && Math.abs(wrapPi(headingTo(me.pos, to) - run.heading)) < 0.45;
      if (fits || there) {
        if (!high && !fits && now - run.from < 70) return this.leave(to, 2400);
        this.running = true;
        this.runAt = now;
        this.arms.mark.copy(to);
      } else {
        this.frame.toward(c, x, Math.max(to.y + run.height + (run.low ? 0 : 50), run.floor), z);
        this.frame.hold(c, Math.max(def.cornerMs * 1.1, def.stallMs * 2));
        if (above < run.height) { input.throttle = 1.1; input.brake = false; if (sp < def.stallMs * 1.9) input.aim.setY(Math.min(input.aim.y, 0.09)).normalize(); }
        return null;
      }
    }
    line.copy(to).sub(me.pos).normalize();
    const wild = this.frame.ahead.angleTo(line), since = now - this.runAt;
    if (wild < 0.3 && this.frame.steer > 0.8) this.frame.care = lerp(1, 0.74, craft);
    if ((!run.low && above - this.frame.sink(c) < (42 + def.wingSpan) * this.frame.care) || (run.low ? flat < 60 : slant < Math.max(run.close, sp)) || (slant < run.open * 0.7 && aside > 0.6) || (since > 16 && wild > 0.5) || since > 28) return this.passed(c, k, 2200);
    const pace = Math.max(def.cornerMs * 1.05, def.stallMs * 2.2), shell = run.def.ammo[0].shell, gun = run.kind === 'guns';
    input.throttle = clamp(0.5 + (pace - sp) * 0.05, 0, 1);
    input.brake = sp > pace * 1.12;
    if (run.low) { this.level(c, run, k, run.low); return null; }
    if (wild > 0.4) { this.frame.sight(c, to, line); return null; }
    if (gun) { this.arms.gunLine(c, to, push.copy(k.vel).multiplyScalar(run.lead), shell, dir); this.lay.copy(dir).sub(line); }
    else this.layStore(c, run, k);
    shot.copy(line).add(this.lay).normalize();
    dir.copy(shot);
    this.sway.bias(dir);
    this.frame.sight(c, gun ? to : this.arms.mark, dir);
    if (gun && k.seen && slant < run.open * lerp(1.5, 1, craft) && this.frame.ahead.angleTo(dir) < Math.max(0.006, 2.2 / slant) && !friendNear(c, to, 20)) this.arms.squeeze(c, lerp(0.7, 2, craft), 0.3);
    return null;
  }

  private leave(from: { x: number; z: number }, len: number): RaidEnd {
    this.away.x = from.x;
    this.away.z = from.z;
    this.away.len = len;
    return 'off';
  }
  private passed(c: Ctx<AirDef>, k: Contact, len: number): RaidEnd {
    let done = false;
    const flak = flakAt(this.senses, k.pos, 1500);
    this.passes = c.now < this.worked.until + 60 && flatDist(k.pos, this.worked) < 700 ? this.passes + 1 : 1;
    this.worked.x = k.pos.x;
    this.worked.z = k.pos.z;
    this.worked.until = c.now;
    if (this.passes >= (flak ? 1 : 2) + (c.rng.chance(0.6 * (1 - c.skill.craft)) ? 2 : 0)) {
      this.worked.until = c.now + 45;
      this.passes = 0;
      done = true;
      len *= 1.5;
    }
    this.lastRun = Math.atan2(c.me.vel.x, c.me.vel.z);
    this.run = null;
    this.hurt = k.id;
    this.low = flak > 0 && c.def.cls !== 'bomber';
    this.leave(k.pos, len);
    return done ? 'worked' : 'off';
  }

  private layStore(c: Ctx<AirDef>, run: Run, k: Contact) {
    if (c.now < this.layAt) return;
    this.layAt = c.now + 0.05;
    const { me } = c, { mark } = this.arms, w = run.def, rocket = run.kind === 'rockets', at = this.arms.fall(c, run.index);
    if (!at) return;
    const flat = Math.hypot(me.vel.x, me.vel.z), slant = to.distanceTo(me.pos), eta = rocket ? slant / (this.frame.speed + 280) : flatDist(at, me.pos) / Math.max(30, flat);
    mark.copy(to).addScaledVector(k.vel, eta * run.lead);
    rel.copy(me.vel).normalize();
    this.slip.lerp(push.copy(this.frame.ahead).sub(rel), 0.05).clampLength(0, 0.12);
    this.lay.copy(mark).sub(to).divideScalar(slant).add(this.slip).add(rel).sub(push.copy(at).sub(me.pos).normalize()).clampLength(0, 0.34);
    if (!k.seen || !this.arms.ready(c, run)) return;
    const slack = (slant * c.skill.airErr * 0.3) / 1000, x = at.x - mark.x + this.sway.x * slack, z = at.z - mark.z + this.sway.y * slack;
    if (slant > run.open || Math.hypot(x, z) > (rocket ? 3 + slant * 0.008 : slant > 430 ? 3.5 : lerp(16, 6, c.skill.craft)) || friendNear(c, mark, rocket ? 28 : 55)) return;
    c.input.fireSecondary = true;
    this.arms.storeAt = c.now + Math.max(0.35, w.reloadS + 0.05);
  }
  private level(c: Ctx<AirDef>, run: Run, k: Contact, height: number) {
    const { me } = c, { mark } = this.arms, at = this.arms.fall(c, run.index), flat = Math.max(30, Math.hypot(me.vel.x, me.vel.z)), ux = me.vel.x / flat, uz = me.vel.z / flat;
    mark.copy(to).addScaledVector(k.vel, at ? (flatDist(at, me.pos) / flat) * run.lead : 0);
    const h = headingTo(me.pos, mark), el = clamp((Math.max(to.y + height, floorAt(c, me.pos.x + me.vel.x * 2, me.pos.z + me.vel.z * 2) + height * 0.7) - me.pos.y) / 450, -0.35, 0.3);
    this.frame.sight(c, mark, dir.set(Math.sin(h) * Math.cos(el), Math.sin(el), Math.cos(h) * Math.cos(el)));
    c.input.throttle = 1;
    c.input.brake = false;
    if (!at || !this.arms.ready(c, run) || !k.seen) return;
    const x = mark.x - at.x, z = mark.z - at.z, ahead = x * ux + z * uz + this.sway.y, across = x * uz - z * ux + this.sway.x;
    if (ahead > flat * 0.05 || ahead < -30 || Math.abs(across) > 12 || friendNear(c, mark, 70)) return;
    c.input.fireSecondary = true;
    this.arms.storeAt = c.now + run.def.reloadS + 0.05;
  }
  private standoff(c: Ctx<AirDef>, k: Contact, dist: number) {
    const w = this.arms.store(c, 'atgm'), away = Math.max(650, this.frame.speed * 3.2);
    if (dist < away) return false;
    dir.copy(k.pos).setY(k.pos.y + 1).sub(c.me.pos).normalize();
    const off = this.frame.ahead.angleTo(dir);
    if (this.arms.ownMissile(c, 'ATGM')) {
      this.frame.point(c, dir);
      c.input.throttle = 0.5;
      return true;
    }
    if (dist < away + (off < 0.2 ? 350 : off < 0.7 ? 800 : 1500)) return false;
    const reach = w ? Math.min(2900, (w.def.ammo[0].shell.guidance?.rangeM ?? 3500) * 0.8) : 0;
    if (dist > reach + 400 || !k.seen) { this.frame.toward(c, k.pos.x, Math.max(k.pos.y + 500, floorAt(c, k.pos.x, k.pos.z) + 400), k.pos.z); c.input.throttle = 0.9; return true; }
    this.frame.point(c, dir);
    c.input.throttle = 0.6;
    if (!w || dist > reach || off > 0.05 || !this.arms.arm(c, w.index)) this.sightAt = c.now + c.skill.reaction[1] * 1.2;
    else if (c.now >= this.sightAt && c.now >= this.arms.storeAt) { c.input.fireSecondary = true; this.arms.storeAt = c.now + 6; }
    return true;
  }
}
