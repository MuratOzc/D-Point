import { Vector3 } from 'three';
import { DEG, G, clamp, damp, lerp, wrapPi } from '../../core/math.ts';
import type { AirDef, GroundDef } from '../../core/types/vehicles.ts';
import type { ShellDef, WeaponDef } from '../../core/types/weapons.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import { flightTime, leadPoint, predictImpact } from '../ballistics.ts';
import { Airframe, floorAt } from './airframe.ts';
import { foe } from './board.ts';
import { flatDist, headingTo, type CrewTask, type Ctx } from './context.ts';
import { Dogfight, look, type View } from './dogfight.ts';
import { soft } from './gunner.ts';
import { swoops } from './match-up.ts';
import { Senses, type Contact } from './senses.ts';
import { armsFor, planRun, type Arm, type Run } from './strike.ts';

type Mode = 'patrol' | 'duel' | 'attack' | 'egress' | 'evade' | 'bomb' | 'home';
interface Store { def: WeaponDef; index: number; }

const fwd = new Vector3(), right = new Vector3(), dir = new Vector3(), to = new Vector3(), hit = new Vector3(), tmp = new Vector3(), rel = new Vector3(), line = new Vector3();
const shot = new Vector3(), mark = new Vector3(), from = new Vector3(), push = new Vector3();
const UP = new Vector3(0, 1, 0);
const ZEROED_M = 400;
const AIR_FOCUS_HUMAN = 1;
const AIR_FOCUS_BOT = 2;

export class AirPilot {
  private readonly senses = new Senses();
  private readonly frame = new Airframe();
  private readonly fight = new Dogfight();
  private readonly view: View = { k: null!, dist: 0, rel: new Vector3(), off: 0, his: 0, above: 0, closing: 0 };
  private mode: Mode = 'patrol';
  private modeAt = 0;
  private target: Contact | null = null;
  private targetAt = 0;
  private readonly err = { x: 0, y: 0, gx: 0, gy: 0, at: 0 };
  private wing = 1;
  private tight = false;
  private jinkAt = 0;
  private lockAt = 0;
  private flareAt = 0;
  private missileSeen = -1;
  private tailAt = -1;
  private chaser: Contact | null = null;
  private storeAt = 0;
  private sightAt = 0;
  private burstUntil = 0;
  private restUntil = 0;
  private low = false;
  private site = 0;
  private siteAt = 0;
  private released = false;
  private running = false;
  private passes = 0;
  private readonly worked = { x: 0, z: 0, until: -1 };
  private run: Run | null = null;
  private runAt = 0;
  private lastRun: number | null = null;
  private hurt = -1;
  private idleAt = 0;
  private next = -1;
  private massed = 0;
  private readonly lay = new Vector3();
  private readonly slip = new Vector3();
  private layAt = 0;
  private readonly egressTo = { x: 0, z: 0 };
  private readonly cover = { x: 0, z: 0 };
  private coverUntil = -99;
  private covering = false;
  private readonly cruise: number;

  constructor(c: Ctx<AirDef>) {
    this.cruise = c.def.cls === 'bomber' ? c.rng.range(1700, 2300) : c.def.cls === 'attacker' ? c.rng.range(650, 950) : c.rng.range(1100, 1700) + 600 * swoops(c.def);
    this.wing = c.rng.chance(0.5) ? 1 : -1;
    this.site = c.rng.int(c.world.zones.length);
  }
  get debug(): Record<string, unknown> { return { mode: this.mode, leg: this.frame.leg, target: this.target?.id ?? null, plan: this.mode === 'duel' || this.mode === 'evade' ? this.fight.plan : this.covering ? 'cover' : this.mode }; }

  task(): CrewTask {
    if (this.frame.leg !== 'none' || this.mode === 'home') return { task: 'home' };
    return { task: this.mode === 'bomb' || (this.target && !this.target.air) ? 'strike' : this.target ? 'fight' : 'patrol' };
  }

  think(c: Ctx<AirDef>) {
    const { me, def, now, input } = c;
    input.fire = input.fireSecondary = false;
    input.pitch = input.roll = input.yaw = 0;
    input.brake = input.freeLook = false;
    input.steer = 0;
    input.throttle = 1;
    fwd.set(0, 0, 1).applyQuaternion(me.quat);
    this.senses.update(c);
    this.frame.update(c);
    if (this.target && (!this.target.v.alive || !this.senses.contacts.has(this.target.id))) this.target = null;
    if (def.cls !== 'bomber' && now >= this.targetAt && !(this.running && this.target && !this.target.air && (def.cls === 'attacker' || !this.company(c)))) { this.targetAt = now + 0.6 + c.rng.next() * 0.2; this.choose(c); }
    this.sway(c);

    const strike = !!def.nuclear && !!this.store(c, 'nuke');
    if (this.frame.leg === 'none' && !strike && (this.spent(c) || c.me.fuel! < 0.2 || this.frame.steer < 0.5 || this.frame.power < 0.45)) this.frame.goHome(c);
    if (me.grounded) this.frame.depart(c);
    if (this.frame.leg !== 'none') {
      const dodging = this.dodgeMissiles(c);
      if (this.frame.leg === 'home' && (dodging || this.defend(c))) { this.frame.guard(c); this.frame.flaps(c, 0); return; }
      if (this.frame.recover(c, this.restocked(c))) { this.mode = 'home'; c.board.claim(me.id, null); return; }
      this.resume(c);
    }
    if (me.gearDown && this.frame.agl > 25) c.actions.push({ type: 'gear' });
    this.tight = false;
    if (!this.dodgeMissiles(c)) {
      if (strike) this.nukeRun(c);
      else if (def.cls === 'bomber') this.bombRun(c);
      else this.fightOrAttack(c);
    }
    if (c.skill.craft > 0.5 && c.input.throttle > 1 && !def.thrust.prop && this.inHisSeeker()) c.input.throttle = 1;
    this.frame.guard(c);
    this.frame.flaps(c, this.tight ? 1 : 0);
  }
  private company(c: Ctx) {
    for (const k of this.senses.contacts.values()) if (k.air && k.seen && !k.v.grounded && k.pos.distanceToSquared(c.me.pos) < 2500 * 2500) return true;
    return false;
  }
  release(c: Ctx) { c.board.claim(c.me.id, null); }

  private choose(c: Ctx<AirDef>) {
    const { me, def, now, board } = c, attacker = def.cls === 'attacker', armed = !!this.guns(c);
    let best: Contact | null = null, bestScore = 0;
    for (const k of this.senses.contacts.values()) {
      if (now - k.seenAt > (k.air ? 10 : 25)) continue;
      const dist = flatDist(k.pos, me.pos), others = (board.focus.get(k.id) ?? 0) - (board.aims.get(me.id) === k.id ? 1 : 0);
      if (k !== this.target && others >= (k.v.bot ? AIR_FOCUS_BOT : AIR_FOCUS_HUMAN + (c.difficulty === 'veteran' ? 1 : 0))) continue;
      const td = getDef(k.v.defId);
      let s: number;
      if (k.air) {
        if (k.v.grounded || (!armed && !this.store(c, 'aam'))) continue;
        s = (attacker ? 0.5 : 2.2) - dist / 5000 + (td.cls === 'fighter' ? 0 : 0.35) - others * 0.35;
        if (this.onMySix(c, k)) s += 0.8;
        if (k.seen) {
          tmp.set(0, 0, 1).applyQuaternion(k.v.quat);
          rel.copy(k.pos).sub(me.pos).normalize();
          if (tmp.dot(rel) > 0.2) s += 0.35 * c.skill.craft;
          s += clamp((me.pos.y - k.pos.y) / 600, -1, 1) * 0.25 * c.skill.craft;
          if (board.air[me.team].some((f) => f !== me && !f.grounded && rel.copy(f.pos).sub(k.pos).lengthSq() < 1000 * 1000 && tmp.dot(rel.normalize()) > 0.93)) s += 0.9 * c.skill.craft;
        }
      } else {
        const arm = this.armsAt(c, k)[0], value = Math.max(arm?.value ?? 0, this.store(c, 'atgm') ? (soft(td) ? 0.5 : 1) : 0);
        if (!value || Math.max(Math.abs(k.pos.x), Math.abs(k.pos.z)) > c.map.groundHalf) continue;
        s = (attacker ? 1.6 : def.era === 'modern' ? 0.8 : 1.05) - dist / 5000 + (value - 0.6) + (k.seen ? 0.2 : 0);
        for (const z of c.world.zones) if (flatDist(z, k.pos) < z.radius * 2.5) { s += 0.45; break; }
        const far = !!this.store(c, 'atgm'), modern = def.era === 'modern', flak = this.flakAt(k.pos, modern ? 2600 : 1200) - (td.cls === 'spaa' ? 1 : 0);
        if (modern && !far && c.skill.craft > 0.5 && (td.cls === 'spaa' || this.flakAt(k.pos, 1300) > 0)) continue;
        s -= flak * (far ? 0 : modern ? 0.5 : 0.3) * c.skill.craft;
        if (td.cls === 'spaa') s += far ? 0.5 : attacker ? 0.1 - (modern ? 1.1 : 0.6) * c.skill.craft : -0.4 - 0.6 * c.skill.craft;
        if (now < this.worked.until && flatDist(k.pos, this.worked) < 700) s -= 1.2;
        if (k.id === this.hurt) s += 0.5 * c.skill.craft;
      }
      s -= others * 0.4;
      if (k === this.target) s += 0.4;
      if (s > bestScore) { bestScore = s; best = k; }
    }
    if (best !== this.target) {
      this.target = best;
      if (this.mode !== 'egress') this.resume(c);
    }
    if (best || !attacker || this.store(c, 'atgm')) this.idleAt = now;
    board.claim(me.id, best?.id ?? null);
  }
  private set(c: Ctx, m: Mode) { this.mode = m; this.modeAt = c.now; this.running = false; }
  private resume(c: Ctx) { this.set(c, this.target ? (this.target.air ? 'duel' : 'attack') : 'patrol'); }

  private onMySix(c: Ctx, k: Contact) {
    if (!k.air || !k.seen) return false;
    rel.copy(c.me.pos).sub(k.pos);
    const d = rel.length();
    if (d > 1100) return false;
    rel.divideScalar(d);
    if (d > 700 && tmp.copy(k.vel).sub(c.me.vel).dot(rel) < 15) return false;
    tmp.set(0, 0, 1).applyQuaternion(k.v.quat);
    return tmp.dot(rel) > 0.93 && fwd.dot(rel) > 0.1;
  }

  private fightOrAttack(c: Ctx<AirDef>) {
    const { me, now } = c;
    if (this.defend(c)) return;
    if (this.mode === 'egress') {
      if (now - this.modeAt > 16 || flatDist(me.pos, this.egressTo) < 500) this.resume(c);
      else { this.egress(c); return; }
    }
    if (this.shelter(c)) return;
    const k = this.target;
    if (k?.air && !this.sitting(c, k)) this.duel(c, k);
    else if (k) this.attack(c, k);
    else this.patrol(c);
  }

  private shelter(c: Ctx<AirDef>) {
    this.covering = false;
    const { me, now, board } = c, reach = c.def.era === 'modern' ? 2200 : 1300;
    if (c.def.cls !== 'attacker' || this.running || c.skill.craft < 0.3) return false;
    if (now >= this.coverUntil) {
      if (now < this.coverUntil + 45) return false;
      let hunter: Contact | null = null;
      for (const e of this.senses.contacts.values()) {
        if (!e.air || !e.seen || getDef(e.v.defId).cls !== 'fighter') continue;
        rel.copy(me.pos).sub(e.pos);
        const d = rel.length();
        if (d < reach && tmp.set(0, 0, 1).applyQuaternion(e.v.quat).dot(rel) > d * 0.85) hunter = e;
      }
      if (!hunter || board.air[me.team].some((f) => !f.grounded && getDef(f.defId).cls === 'fighter' && flatDist(f.pos, me.pos) < 900)) return false;
      const home = c.map.spawns[me.team].airfield;
      let near = 6000;
      this.cover.x = home.x;
      this.cover.z = home.z;
      for (const f of [...board.air[me.team], ...board.ground[me.team]]) {
        const cls = getDef(f.defId).cls, d = flatDist(f.pos, me.pos);
        if (f === me || f.grounded || (cls !== 'fighter' && cls !== 'spaa') || d > near || flatDist(f.pos, hunter.pos) < d * 0.6) continue;
        near = d;
        this.cover.x = f.pos.x;
        this.cover.z = f.pos.z;
      }
      this.coverUntil = now + 10;
    }
    if (flatDist(me.pos, this.cover) < 500) { this.coverUntil = now; return false; }
    this.frame.toward(c, this.cover.x, floorAt(c, me.pos.x, me.pos.z) + 260, this.cover.z);
    c.input.throttle = 1.1;
    this.covering = true;
    return true;
  }

  private defend(c: Ctx<AirDef>) {
    const { me, now } = c;
    let tail: Contact | null = null;
    for (const e of this.senses.contacts.values()) if (this.onMySix(c, e) && (!tail || e.pos.distanceToSquared(me.pos) < tail.pos.distanceToSquared(me.pos))) tail = e;
    if (!tail) this.tailAt = -1;
    else if (this.tailAt < 0) this.tailAt = now + c.skill.reaction[0] * (0.6 + c.rng.next() * 1.4);
    const fresh = this.mode !== 'evade';
    if (tail && (!fresh || now >= this.tailAt)) this.chaser = tail;
    else if (fresh) return false;
    if (fresh) this.set(c, 'evade');
    else if (!this.chaser?.v.alive || now - this.modeAt > (tail ? 9 : 2)) { this.resume(c); return false; }
    this.fight.defend(c, this.frame, look(c, this.chaser!, this.view), fresh);
    return true;
  }

  private egress(c: Ctx<AirDef>) {
    const { now } = c, e = this.egressTo;
    const low = this.low && now - this.modeAt < 9;
    this.frame.toward(c, e.x, low ? c.map.height(c.me.pos.x, c.me.pos.z) + 140 : floorAt(c, e.x, e.z) + (c.def.cls === 'bomber' ? this.cruise * 0.75 : Math.max(this.cruise * 0.75, 950)), e.z);
    if (now >= this.jinkAt) { this.jinkAt = now + 1.4 + c.rng.next() * 1.6; this.wing = -this.wing; }
    if (now - this.modeAt < 7) { right.crossVectors(fwd, UP).normalize(); c.input.aim.addScaledVector(right, this.wing * 0.22).normalize(); }
    c.input.throttle = 1.05;
  }

  private patrol(c: Ctx<AirDef>) {
    const { me, now } = c;
    if (now >= this.siteAt) { this.siteAt = now + 22 + c.rng.next() * 12; this.site = this.busiest(c); }
    const z = c.world.zones[this.site], floor = floorAt(c, z.x, z.z);
    if (flatDist(z, me.pos) > 2600) this.frame.toward(c, z.x, floor + this.cruise, z.z);
    else {
      const a = Math.atan2(me.pos.x - z.x, me.pos.z - z.z) + this.wing * 0.7;
      this.frame.toward(c, z.x + Math.sin(a) * 900, floor + this.cruise * 0.85, z.z + Math.cos(a) * 900);
    }
    if (c.def.cls === 'fighter') c.input.aim.y = Math.min(c.input.aim.y, clamp((this.frame.speed / c.def.cornerMs - 0.85) * 0.6, 0.04, 0.38));
    c.input.throttle = 0.95 + 0.1 * swoops(c.def);
  }

  private busiest(c: Ctx<AirDef>) {
    const zones = c.world.zones, any = c.rng.int(zones.length);
    if (c.def.cls === 'fighter' || c.rng.chance(0.4 * (1 - c.skill.craft))) return any;
    const n = zones.map(() => 0.9 * c.rng.next()), list = this.reported(c);
    for (const v of list) zones.forEach((z, i) => { if (flatDist(z, v.pos) < z.radius + 250) n[i]++; });
    return n.indexOf(Math.max(...n));
  }

  private duel(c: Ctx<AirDef>, k: Contact) {
    const { me, def, input } = c, shell = this.guns(c)?.ammo[0]?.shell, reach = (def.era === 'modern' ? 950 : 620) * lerp(1.3, 1, c.skill.craft), v = look(c, k, this.view);
    this.flyMissile(c, k, v.dist, v.off);
    let sight: Vector3 | null = null, gunOff = 9;
    if (shell && v.dist < reach * 2.2) {
      to.copy(v.rel).multiplyScalar(v.dist).add(me.pos);
      this.gunLine(c, to, k.vel, shell);
      gunOff = fwd.angleTo(dir);
      this.bias(dir);
      sight = line.copy(dir);
    }
    this.tight = this.fight.fight(c, this.frame, v, sight, reach);
    const size = Math.min(12, getDef(k.v.defId).dims[0]) * 0.55;
    if (k.seen && v.dist < reach * (v.closing > 150 ? lerp(0.9, 1.6, c.skill.craft) : 1) && gunOff < Math.max(0.012, size / v.dist) + 0.004) this.squeeze(c, 0.5, 0.35);
    if (this.frame.agl < 900) this.frame.point(c, dir.copy(input.aim));
  }

  private sitting(c: Ctx<AirDef>, k: Contact) {
    return !!(getDef(k.v.defId) as AirDef).rotor && k.vel.lengthSq() < 70 * 70 && k.pos.y - floorAt(c, k.pos.x, k.pos.z) < 250 && !!this.guns(c);
  }

  private armsAt(c: Ctx<AirDef>, k: Contact): Arm[] {
    if (k.air) { const def = this.guns(c); return def ? [{ kind: 'guns', def, index: c.def.weapons.indexOf(def), ways: [], dive: 20 * DEG, open: 950, close: 280, value: 1 }] : []; }
    let group = 0;
    for (const e of this.senses.contacts.values()) if (!e.air && e.v.alive && flatDist(e.pos, k.pos) < 45) group++;
    return armsFor(c.me, c.def, getDef(k.v.defId) as GroundDef, group);
  }

  private attack(c: Ctx<AirDef>, k: Contact) {
    const { me, def, now, map, input } = c, sp = this.frame.speed, craft = c.skill.craft;
    to.copy(k.pos);
    if (!k.seen) to.addScaledVector(k.vel, Math.min(2, now - k.seenAt));
    if (k.air) { const v = look(c, k, this.view); this.flyMissile(c, k, v.dist, v.off); } else to.y = map.height(to.x, to.z) + getDef(k.v.defId).dims[1] * 0.5;
    const slant = to.distanceTo(me.pos), above = me.pos.y - to.y, flat = flatDist(to, me.pos), aside = Math.abs(wrapPi(headingTo(me.pos, to) - Math.atan2(me.vel.x, me.vel.z)));
    let run = this.run;
    if (!k.air && !this.running && (this.ownMissile(c, 'ATGM') || this.store(c, 'atgm'))) {
      if (this.standoff(c, k, slant)) return;
      if (!this.armsAt(c, k).length) { this.breakOff(c, to, 3300); return; }
    }
    if (!run || run.id !== k.id || !me.weapons[run.index].ammo.some((n) => n > 0)) {
      const arms = this.armsAt(c, k), arm = arms.length > 1 && c.rng.chance(0.5 * (1 - craft)) ? c.rng.pick(arms) : arms[0];
      if (!arm) {
        this.run = this.target = null;
        this.patrol(c);
        return;
      }
      run = this.run = planRun(c, k, to, arm, Math.max(sp, def.cornerMs), this.senses.contacts.values(), this.lastRun);
      this.running = false;
    }

    if (!this.running) {
      const x = to.x + run.x, z = to.z + run.z, d = flatDist(me.pos, { x, z }), steep = Math.atan2(above, flat), track = Math.atan2(me.vel.x, me.vel.z), high = above > run.height * (run.dive > 0.7 ? 0.88 : 0.72);
      const there = d < sp * 1.8 || (d < 700 && Math.abs(wrapPi(Math.atan2(x - me.pos.x, z - me.pos.z) - track)) > 1.4);
      const fits = !run.low && slant > run.open + sp * 3 && steep > run.dive * 0.8 && steep < run.dive * 1.2 && Math.abs(wrapPi(headingTo(me.pos, to) - run.heading)) < 0.45;
      if (fits || there) {
        if (!high && !fits && now - run.from < 70) { this.breakOff(c, to, 2400); return; }
        this.running = true;
        this.runAt = now;
      } else {
        this.frame.toward(c, x, Math.max(to.y + run.height + (run.low ? 0 : 50), run.floor), z);
        this.frame.hold(c, Math.max(def.cornerMs * 1.1, def.stallMs * 2));
        if (above < run.height) { input.throttle = 1.1; input.brake = false; if (sp < def.stallMs * 1.9) input.aim.setY(Math.min(input.aim.y, 0.09)).normalize(); }
        return;
      }
    }
    line.copy(to).sub(me.pos).normalize();
    const wild = fwd.angleTo(line), since = now - this.runAt;
    if (wild < 0.3 && this.frame.steer > 0.8) this.frame.care = lerp(1, 0.74, craft);
    if ((!run.low && above - this.frame.sink(c) < (42 + def.wingSpan) * this.frame.care) || (run.low ? flat < 60 : slant < Math.max(run.close, sp)) || (slant < run.open * 0.7 && aside > 0.6) || (since > 16 && wild > 0.5) || since > 28) { this.passed(c, k, 2200); return; }
    const pace = Math.max(def.cornerMs * 1.05, def.stallMs * 2.2), shell = run.def.ammo[0].shell, gun = run.kind === 'guns';
    input.throttle = clamp(0.5 + (pace - sp) * 0.05, 0, 1);
    input.brake = sp > pace * 1.12;
    if (run.low) { this.level(c, run, k, run.low); return; }
    if (wild > 0.4) { this.frame.sight(c, to, line); return; }
    if (gun) { this.gunLine(c, to, push.copy(k.vel).multiplyScalar(run.lead), shell); this.lay.copy(dir).sub(line); }
    else this.layStore(c, run, k);
    shot.copy(line).add(this.lay).normalize();
    dir.copy(shot);
    this.bias(dir);
    this.frame.sight(c, gun ? to : mark, dir);
    if (gun && k.seen && slant < run.open * lerp(1.5, 1, craft) && fwd.angleTo(dir) < Math.max(0.006, 2.2 / slant) && !this.friendNear(c, to, 20)) this.squeeze(c, lerp(0.7, 2, craft), 0.3);
  }

  private passed(c: Ctx<AirDef>, k: Contact, len: number) {
    const flak = this.flakAt(k.pos, 1500);
    this.passes = c.now < this.worked.until + 60 && flatDist(k.pos, this.worked) < 700 ? this.passes + 1 : 1;
    this.worked.x = k.pos.x;
    this.worked.z = k.pos.z;
    this.worked.until = c.now;
    if (this.passes >= (flak ? 1 : 2) + (c.rng.chance(0.6 * (1 - c.skill.craft)) ? 2 : 0)) {
      this.worked.until = c.now + 45;
      this.passes = 0;
      this.targetAt = 0;
      len *= 1.5;
    }
    this.lastRun = Math.atan2(c.me.vel.x, c.me.vel.z);
    this.run = null;
    this.hurt = k.id;
    this.low = flak > 0 && c.def.cls !== 'bomber';
    this.breakOff(c, k.pos, len);
  }
  private flakAt(at: { x: number; z: number }, r: number) {
    let n = 0;
    for (const k of this.senses.contacts.values()) if (!k.air && k.v.alive && getDef(k.v.defId).cls === 'spaa' && flatDist(k.pos, at) < r) n++;
    return n;
  }

  private layStore(c: Ctx<AirDef>, run: Run, k: Contact) {
    if (c.now < this.layAt) return;
    this.layAt = c.now + 0.05;
    const { me } = c, w = run.def, rocket = run.kind === 'rockets', at = this.fall(c, run.index);
    if (!at) return;
    const flat = Math.hypot(me.vel.x, me.vel.z), slant = to.distanceTo(me.pos), eta = rocket ? slant / (this.frame.speed + 280) : flatDist(at, me.pos) / Math.max(30, flat);
    mark.copy(to).addScaledVector(k.vel, eta * run.lead);
    rel.copy(me.vel).normalize();
    this.slip.lerp(push.copy(fwd).sub(rel), 0.05).clampLength(0, 0.12);
    this.lay.copy(mark).sub(to).divideScalar(slant).add(this.slip).add(rel).sub(push.copy(at).sub(me.pos).normalize()).clampLength(0, 0.34);
    if (!k.seen || !this.ready(c, run)) return;
    const slack = (slant * c.skill.airErr * 0.3) / 1000, x = at.x - mark.x + this.err.x * slack, z = at.z - mark.z + this.err.y * slack;
    if (slant > run.open || Math.hypot(x, z) > (rocket ? 3 + slant * 0.008 : slant > 430 ? 3.5 : lerp(16, 6, c.skill.craft)) || this.friendNear(c, mark, rocket ? 28 : 55)) return;
    c.input.fireSecondary = true;
    this.storeAt = c.now + Math.max(0.35, w.reloadS + 0.05);
  }
  private level(c: Ctx<AirDef>, run: Run, k: Contact, height: number) {
    const { me } = c, at = this.fall(c, run.index), flat = Math.max(30, Math.hypot(me.vel.x, me.vel.z)), ux = me.vel.x / flat, uz = me.vel.z / flat;
    mark.copy(to).addScaledVector(k.vel, at ? (flatDist(at, me.pos) / flat) * run.lead : 0);
    const h = headingTo(me.pos, mark), el = clamp((Math.max(to.y + height, floorAt(c, me.pos.x + me.vel.x * 2, me.pos.z + me.vel.z * 2) + height * 0.7) - me.pos.y) / 450, -0.35, 0.3);
    this.frame.sight(c, mark, dir.set(Math.sin(h) * Math.cos(el), Math.sin(el), Math.cos(h) * Math.cos(el)));
    c.input.throttle = 1;
    c.input.brake = false;
    if (!at || !this.ready(c, run) || !k.seen) return;
    const x = mark.x - at.x, z = mark.z - at.z, ahead = x * ux + z * uz + this.err.y, across = x * uz - z * ux + this.err.x;
    if (ahead > flat * 0.05 || ahead < -30 || Math.abs(across) > 12 || this.friendNear(c, mark, 70)) return;
    c.input.fireSecondary = true;
    this.storeAt = c.now + run.def.reloadS + 0.05;
  }
  private ready(c: Ctx<AirDef>, run: Run) {
    if (c.now < this.storeAt || !this.arm(c, run.index)) return false;
    const count = this.stick(run);
    if (count === (c.me.weapons[run.index].salvo ?? run.def.salvo ?? 1)) return true;
    c.actions.push({ type: 'salvo', weapon: run.index, count });
    return false;
  }
  private stick(run: Run) {
    const all = run.def.salvos, usual = run.def.salvo ?? 1;
    if (!all) return usual;
    return run.kind === 'bombs' && run.def.ammo[0].shell.tntKg < 60 ? all.find((n) => n >= usual * 2) ?? usual : usual;
  }
  private fall(c: Ctx<AirDef>, index: number) {
    const { me } = c, w = c.def.weapons[index], shell = w.ammo[0].shell, st = me.weapons[index], n = Math.min(st.salvo ?? w.salvo ?? 1, st.ammo[0]);
    from.set(0, 0, 0);
    for (const m of w.muzzles) from.add(tmp.set(0, m[1], m[2]));
    from.divideScalar(w.muzzles.length).applyQuaternion(me.quat).add(me.pos).addScaledVector(me.vel, ((n - 1) / 2) * (w.salvoGapS ?? 0.12));
    tmp.set(0, w.kind === 'bombs' ? -1 : 0, w.kind === 'bombs' ? 0 : 1).applyQuaternion(me.quat).multiplyScalar(shell.velocity).add(me.vel);
    return predictImpact(c.map, from, tmp, shell, hit, 40, c.world.weather.wind);
  }

  private standoff(c: Ctx<AirDef>, k: Contact, dist: number) {
    const w = this.store(c, 'atgm'), away = Math.max(650, this.frame.speed * 3.2);
    if (dist < away) return false;
    dir.copy(k.pos).setY(k.pos.y + 1).sub(c.me.pos).normalize();
    const off = fwd.angleTo(dir);
    if (this.ownMissile(c, 'ATGM')) {
      this.frame.point(c, dir);
      c.input.throttle = 0.5;
      return true;
    }
    if (dist < away + (off < 0.2 ? 350 : off < 0.7 ? 800 : 1500)) return false;
    const reach = w ? Math.min(2900, (w.def.ammo[0].shell.guidance?.rangeM ?? 3500) * 0.8) : 0;
    if (dist > reach + 400 || !k.seen) { this.frame.toward(c, k.pos.x, Math.max(k.pos.y + 500, floorAt(c, k.pos.x, k.pos.z) + 400), k.pos.z); c.input.throttle = 0.9; return true; }
    this.frame.point(c, dir);
    c.input.throttle = 0.6;
    if (!w || dist > reach || off > 0.05 || !this.arm(c, w.index)) this.sightAt = c.now + c.skill.reaction[1] * 1.2;
    else if (c.now >= this.sightAt && c.now >= this.storeAt) { c.input.fireSecondary = true; this.storeAt = c.now + 6; }
    return true;
  }

  private breakOff(c: Ctx<AirDef>, from: { x: number; z: number }, len: number) {
    const { pos, vel } = c.me, lim = c.map.airHalf * 0.6, track = Math.atan2(vel.x, vel.z) + c.rng.range(-0.6, 0.6);
    let h = track, least = 1e9;
    if (c.def.cls !== 'bomber') for (const off of [0, -0.6, 0.6, -1.2, 1.2]) {
      let top = pos.y - this.frame.agl;
      for (let i = 1; i <= 5; i++) top = Math.max(top, floorAt(c, pos.x + Math.sin(track + off) * i * 320, pos.z + Math.cos(track + off) * i * 320));
      const cost = Math.max(0, top + 60 - pos.y) + Math.abs(off) * 40;
      if (cost < least) { least = cost; h = track + off; }
    }
    this.egressTo.x = clamp(from.x + Math.sin(h) * len, -lim, lim);
    this.egressTo.z = clamp(from.z + Math.cos(h) * len, -lim, lim);
    this.set(c, 'egress');
    c.input.aim.copy(dir.copy(c.me.vel).setY(0).normalize().setY(this.low ? 0.12 : 0.4).normalize());
    c.input.throttle = 1.1;
  }

  private bombRun(c: Ctx<AirDef>) {
    const { me, now, world, map, input } = c, bombs = this.store(c, 'bombs');
    if (now >= this.siteAt) {
      this.siteAt = now + 12;
      let best = -1e9, pick = this.site;
      world.zones.forEach((z, i) => {
        const enemies = me.team === 'blue' ? z.redIn : z.blueIn, friends = me.team === 'blue' ? z.blueIn : z.redIn;
        if (i !== this.site && flatDist(z, me.pos) < 1500) return;
        const s = enemies * 1.2 - friends * 1.6 + (z.owner === foe(me.team) ? 0.6 : 0.3) + c.rng.next() * 0.5 + (i === this.site ? 0.3 : 0);
        if (s > best) { best = s; pick = i; }
      });
      this.site = pick;
    }
    const z = world.zones[this.site], alt = floorAt(c, z.x, z.z) + this.cruise;
    if (this.mode === 'egress') {
      this.frame.toward(c, this.egressTo.x, alt, this.egressTo.z);
      if (flatDist(me.pos, this.egressTo) < 700 || now - this.modeAt > 60) this.set(c, 'bomb');
      return;
    }
    if (!bombs) {
      const home = map.spawns[me.team].air;
      this.frame.toward(c, home.x * 0.45, alt, home.z * 0.45);
      return;
    }
    const d = flatDist(me.pos, z), off = Math.abs(wrapPi(headingTo(me.pos, z) - Math.atan2(me.vel.x, me.vel.z))), at = this.fall(c, bombs.index), flat = Math.max(30, Math.hypot(me.vel.x, me.vel.z)), falls = at ? flatDist(at, me.pos) / flat : 0;
    if (!at || !this.crowd(c, falls)) mark.set(z.x, 0, z.z);
    mark.y = map.height(mark.x, mark.z);
    const ux = me.vel.x / flat, uz = me.vel.z / flat, dx = mark.x - (at ?? mark).x, dz = mark.z - (at ?? mark).z, ahead = dx * ux + dz * uz, across = dx * uz - dz * ux, wind = c.world.weather.wind;
    this.frame.toward(c, mark.x - wind[0] * falls * 0.4, alt, mark.z - wind[1] * falls * 0.4);
    const m = flatDist(me.pos, mark), aside = Math.abs(wrapPi(headingTo(me.pos, mark) - Math.atan2(me.vel.x, me.vel.z)));
    if (m < 5000 && aside < 0.35) {
      if (m < 2600) { input.aim.y = clamp((alt - me.pos.y) / 1500, -0.12, 0.12); input.aim.normalize(); }
      const slack = c.skill.airErr * 0.5;
      if (at && this.massed > 0 && ahead < flat * 0.06 && ahead > -40 && Math.abs(across + this.err.x * slack) < 14 + 6 * this.massed && !this.friendNear(c, mark, 70)) {
        const all = bombs.def.salvos ?? [], usual = bombs.def.salvo ?? 1, count = this.massed > 2 ? all.find((n) => n > usual) ?? usual : usual;
        if (now >= this.storeAt && this.arm(c, bombs.index)) {
          if (count !== (me.weapons[bombs.index].salvo ?? usual)) c.actions.push({ type: 'salvo', weapon: bombs.index, count });
          else { input.fireSecondary = true; this.storeAt = now + 0.5; this.released = true; }
        }
      }
    }
    if ((d < 900 && off > 1.2 && m < 900) || (this.released && ahead < -200)) {
      this.released = false;
      this.breakOff(c, z, 3400);
    }
  }
  private reported(c: Ctx) {
    const seen = c.board.spotted[c.me.team];
    return c.board.ground[foe(c.me.team)].filter((v) => c.now - (seen.get(v.id) ?? -99) < 4);
  }
  private crowd(c: Ctx<AirDef>, falls: number) {
    const { me } = c, track = Math.atan2(me.vel.x, me.vel.z), list = this.reported(c);
    let best = 0;
    this.massed = 0;
    for (const k of list) {
      const reach = Math.min(falls, 25), x = k.pos.x + k.vel.x * reach, z = k.pos.z + k.vel.z * reach, d = flatDist(me.pos, { x, z }), off = Math.abs(wrapPi(headingTo(me.pos, { x, z }) - track));
      if (d > 6000 || off > (d < falls * 95 + 900 ? 0.2 : 0.9)) continue;
      let n = 0, sx = 0, sz = 0;
      for (const o of list) { const ox = o.pos.x + o.vel.x * reach, oz = o.pos.z + o.vel.z * reach; if (Math.hypot(ox - x, oz - z) < 60) { n++; sx += ox; sz += oz; } }
      const s = n + 0.5 / (1 + k.vel.length() * 0.3) - off - d / 6000 + (k.id === this.hurt ? 0.6 : 0);
      if (s <= best) continue;
      best = s;
      this.massed = n;
      this.next = k.id;
      mark.set(sx / n, 0, sz / n);
    }
    if (best > 0) this.hurt = this.next;
    return best > 0;
  }

  private nukeRun(c: Ctx<AirDef>) {
    const { me } = c, w = this.store(c, 'nuke');
    this.frame.toward(c, 0, floorAt(c, 0, 0) + 2600, 0);
    c.input.throttle = 1.1;
    if (w && Math.hypot(me.pos.x, me.pos.z) < c.map.groundHalf * 0.45 && this.arm(c, w.index) && c.now >= this.storeAt) { c.input.fireSecondary = true; this.storeAt = c.now + 0.6; }
  }

  private guns(c: Ctx<AirDef>) {
    let best: WeaponDef | null = null;
    for (let i = 0; i < c.def.weapons.length; i++) {
      const w = c.def.weapons[i];
      if ((w.kind !== 'autocannon' && w.kind !== 'mg') || w.mount !== 'fixed' || !c.me.weapons[i].ammo.some((n) => n > 0)) continue;
      if (!best || w.ammo[0].shell.caliberMm > best.ammo[0].shell.caliberMm) best = w;
    }
    return best;
  }
  private store(c: Ctx<AirDef>, kind: WeaponDef['kind']): Store | null {
    for (let i = 0; i < c.def.weapons.length; i++) {
      const w = c.def.weapons[i];
      if (w.kind === kind && c.me.weapons[i].ammo.some((n) => n > 0)) return { def: w, index: i };
    }
    return null;
  }
  private arm(c: Ctx<AirDef>, index: number) {
    if (c.me.activeWeapon === index) return true;
    c.actions.push({ type: 'selectWeapon', weapon: index });
    return false;
  }
  private gunLine(c: Ctx<AirDef>, at: Vector3, vel: Vector3, shell: ShellDef) {
    const t = flightTime(shell, ZEROED_M);
    leadPoint(c.me.pos, c.me.vel, at, vel, shell, dir).sub(c.me.pos).normalize();
    dir.addScaledVector(tmp.set(0, 1, 0).applyQuaternion(c.me.quat), (-0.5 * G * t * t) / ZEROED_M).normalize();
  }
  private squeeze(c: Ctx<AirDef>, len: number, rest: number) {
    if (c.now < this.burstUntil) { c.input.fire = true; return; }
    if (c.now < this.restUntil) return;
    this.burstUntil = c.now + len * (0.7 + c.rng.next() * 0.7);
    this.restUntil = this.burstUntil + rest * (0.6 + c.rng.next());
    c.input.fire = true;
  }
  private flyMissile(c: Ctx<AirDef>, k: Contact, dist: number, off: number) {
    const s = this.store(c, 'aam');
    if (!s || c.skill.careless || c.now < this.storeAt || dist > (s.def.ammo[0].shell.guidance?.rangeM ?? 4000) * 0.75 || dist < 500 || off > 0.32 || !this.arm(c, s.index)) return;
    const lock = c.me.lock;
    if (lock?.targetId === k.id && lock.progress >= 1) {
      c.input.fireSecondary = true;
      this.storeAt = c.now + 5 + c.rng.next() * 4;
    } else if (lock?.targetId !== k.id && c.now >= this.lockAt) {
      c.actions.push({ type: 'lock' });
      this.lockAt = c.now + 0.5;
    }
  }
  private ownMissile(c: Ctx, type: ShellDef['type']) {
    for (const s of c.world.shells.values()) if (s.ownerId === c.me.id && s.def.type === type) return true;
    return false;
  }
  private dodgeMissiles(c: Ctx<AirDef>) {
    const { me, now, skill, input } = c;
    let near = 1e9;
    for (const s of c.world.shells.values()) if (s.targetId === me.id && s.def.type === 'IRAAM') { const d = s.pos.distanceTo(me.pos); if (d < near) { near = d; line.copy(s.pos).sub(me.pos).normalize(); } }
    if (near > 3500) {
      this.missileSeen = -1;
      if (skill.craft > 0.5 && now >= this.flareAt && me.flares > 8 && this.inHisSeeker()) {
        c.actions.push({ type: 'flares' });
        this.flareAt = now + (0.7 + c.rng.next() * 0.6);
      }
      return false;
    }
    if (this.missileSeen < 0) this.missileSeen = now + skill.flareDelay * (0.6 + c.rng.next() * 0.8);
    if (now < this.missileSeen) return false;
    if (me.flares > 0 && now >= this.flareAt) { c.actions.push({ type: 'flares' }); this.flareAt = now + 0.55; }
    if (skill.careless || near > 1500) return false;
    dir.copy(fwd).addScaledVector(line, -fwd.dot(line));
    if (dir.lengthSq() < 0.02) dir.crossVectors(line, UP);
    input.aim.copy(dir.normalize()).setY(dir.y * 0.5 - (this.frame.agl > 600 ? 0.15 : 0)).normalize();
    input.throttle = 0.9;
    return true;
  }
  private inHisSeeker() {
    const v = this.view, k = this.mode === 'evade' ? this.chaser : this.mode === 'duel' ? this.target : null;
    if (!k?.air || !k.seen || v.k !== k || v.dist < 400 || v.dist > 2600) return false;
    const w = getDef(k.v.defId).weapons.find((q) => q.kind === 'aam');
    return !!w && v.his < ((w.ammo[0].shell.guidance?.seekerDeg ?? 12) + 4) * DEG;
  }
  private friendNear(c: Ctx, at: Vector3, r: number) {
    return c.board.ground[c.me.team].some((v: VehicleState) => flatDist(v.pos, at) < r);
  }

  private sway(c: Ctx<AirDef>) {
    const e = this.err, calm = this.running ? clamp((c.now - this.runAt - 4) / 4, 0, 1) * c.skill.craft : 0, s = c.skill.airErr * (1 - 0.55 * calm);
    if (c.now >= e.at) { e.at = c.now + 0.5 + c.rng.next() * 0.7; e.gx = clamp(c.rng.gauss(), -2.2, 2.2) * s; e.gy = clamp(c.rng.gauss(), -2.2, 2.2) * s; }
    e.x = damp(e.x, e.gx, 3, c.dt);
    e.y = damp(e.y, e.gy, 3, c.dt);
  }
  private bias(d: Vector3) {
    right.crossVectors(d, UP).normalize();
    d.addScaledVector(right, this.err.x / 1000).addScaledVector(UP, this.err.y / 1000).normalize();
  }

  private spent(c: Ctx<AirDef>) {
    const heavy = !!this.store(c, 'bombs') || !!this.store(c, 'rockets') || !!this.store(c, 'atgm');
    if (c.def.cls === 'bomber') return !this.store(c, 'bombs');
    if (c.def.cls === 'attacker' && this.emptied(c) && c.now - this.idleAt > 8) return true;
    if (heavy) return false;
    if (c.def.cls !== 'attacker') return !this.guns(c) && !this.store(c, 'aam');
    let most = 0;
    for (const w of c.def.weapons) if (w.mount === 'fixed') most = Math.max(most, w.ammo[0].shell.caliberMm);
    return (this.guns(c)?.ammo[0]!.shell.caliberMm ?? 0) < most;
  }
  private emptied(c: Ctx<AirDef>) { return c.def.weapons.some((w, i) => w.kind === 'atgm' && !c.me.weapons[i].ammo.some((n) => n > 0)); }
  private restocked(c: Ctx<AirDef>) { return c.me.service?.left === 0; }
}
