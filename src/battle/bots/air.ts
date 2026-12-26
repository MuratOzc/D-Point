import { Vector3 } from 'three';
import { DEG, clamp, lerp } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import { getDef } from '../../content/index.ts';
import { Airframe, floorAt } from './airframe.ts';
import { flatDist, type CrewTask, type Ctx } from './context.ts';
import { Dogfight, look, type View } from './dogfight.ts';
import { swoops } from './match-up.ts';
import { Senses, type Contact } from './senses.ts';
import { AirArms } from './arms.ts';
import { Sway } from './sway.ts';
import { MissileWatch } from './flares.ts';
import { pickPrey, onMySix } from './prey.ts';
import { Raid } from './raid.ts';
import { Bomber, reported, nukeRun } from './bomber.ts';

type Mode = 'patrol' | 'duel' | 'attack' | 'egress' | 'evade' | 'bomb' | 'home';

const right = new Vector3(), dir = new Vector3(), to = new Vector3(), tmp = new Vector3(), rel = new Vector3(), line = new Vector3();
const UP = new Vector3(0, 1, 0);

export class AirPilot {
  private readonly senses = new Senses();
  private readonly frame = new Airframe();
  private readonly fight = new Dogfight();
  private readonly arms = new AirArms();
  private readonly sway = new Sway();
  private readonly watch = new MissileWatch();
  private readonly raid = new Raid(this.frame, this.arms, this.senses, this.sway);
  private readonly bomber: Bomber;
  private readonly view: View = { k: null!, dist: 0, rel: new Vector3(), off: 0, his: 0, above: 0, closing: 0 };
  private mode: Mode = 'patrol';
  private modeAt = 0;
  private target: Contact | null = null;
  private targetAt = 0;
  private wing = 1;
  private tight = false;
  private jinkAt = 0;
  private tailAt = -1;
  private chaser: Contact | null = null;
  private site = 0;
  private siteAt = 0;
  private idleAt = 0;
  private readonly egressTo = { x: 0, z: 0 };
  private readonly cover = { x: 0, z: 0 };
  private coverUntil = -99;
  private covering = false;
  private readonly cruise: number;

  constructor(c: Ctx<AirDef>) {
    this.cruise = c.def.cls === 'bomber' ? c.rng.range(1700, 2300) : c.def.cls === 'attacker' ? c.rng.range(650, 950) : c.rng.range(1100, 1700) + 600 * swoops(c.def);
    this.wing = c.rng.chance(0.5) ? 1 : -1;
    this.site = c.rng.int(c.world.zones.length);
    this.bomber = new Bomber(this.frame, this.arms, this.sway, this.cruise, this.site);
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
    this.senses.update(c);
    this.frame.update(c);
    if (this.target && (!this.target.v.alive || !this.senses.contacts.has(this.target.id))) this.target = null;
    if (def.cls !== 'bomber' && now >= this.targetAt && !(this.raid.running && this.target && !this.target.air && (def.cls === 'attacker' || !this.company(c)))) { this.targetAt = now + 0.6 + c.rng.next() * 0.2; this.choose(c); }
    this.sway.update(c, this.raid.calm(c));

    const strike = !!def.nuclear && !!this.arms.store(c, 'nuke');
    if (this.frame.leg === 'none' && !strike && (this.arms.spent(c, this.idleAt) || c.me.fuel! < 0.2 || this.frame.steer < 0.5 || this.frame.power < 0.45)) this.frame.goHome(c);
    if (me.grounded) this.frame.depart(c);
    if (this.frame.leg !== 'none') {
      const dodging = this.watch.dodge(c, this.frame, this.inHisSeeker());
      if (this.frame.leg === 'home' && (dodging || this.defend(c))) { this.frame.guard(c); this.frame.flaps(c, 0); return; }
      if (this.frame.recover(c, this.restocked(c))) { this.mode = 'home'; c.board.claim(me.id, null); return; }
      this.resume(c);
    }
    if (me.gearDown && this.frame.agl > 25) c.actions.push({ type: 'gear' });
    this.tight = false;
    if (!this.watch.dodge(c, this.frame, this.inHisSeeker())) {
      if (strike) nukeRun(c, this.frame, this.arms);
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
    const { me, def, now, board } = c, best = pickPrey(c, this.senses, this.arms, this.frame.ahead, this.raid, this.target);
    if (best !== this.target) {
      this.target = best;
      if (this.mode !== 'egress') this.resume(c);
    }
    if (best || def.cls !== 'attacker' || this.arms.store(c, 'atgm')) this.idleAt = now;
    board.claim(me.id, best?.id ?? null);
  }
  private set(c: Ctx, m: Mode) { this.mode = m; this.modeAt = c.now; this.raid.running = false; }
  private resume(c: Ctx) { this.set(c, this.target ? (this.target.air ? 'duel' : 'attack') : 'patrol'); }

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
    if (c.def.cls !== 'attacker' || this.raid.running || c.skill.craft < 0.3) return false;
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
    for (const e of this.senses.contacts.values()) if (onMySix(c, e, this.frame.ahead) && (!tail || e.pos.distanceToSquared(me.pos) < tail.pos.distanceToSquared(me.pos))) tail = e;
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
    const low = this.raid.low && now - this.modeAt < 9;
    this.frame.toward(c, e.x, low ? c.map.height(c.me.pos.x, c.me.pos.z) + 140 : floorAt(c, e.x, e.z) + (c.def.cls === 'bomber' ? this.cruise * 0.75 : Math.max(this.cruise * 0.75, 950)), e.z);
    if (now >= this.jinkAt) { this.jinkAt = now + 1.4 + c.rng.next() * 1.6; this.wing = -this.wing; }
    if (now - this.modeAt < 7) { right.crossVectors(this.frame.ahead, UP).normalize(); c.input.aim.addScaledVector(right, this.wing * 0.22).normalize(); }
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

  private attack(c: Ctx<AirDef>, k: Contact) {
    const end = this.raid.fly(c, k, this.view), { away } = this.raid;
    if (end === 'lost') { this.target = null; this.patrol(c); }
    if (end === 'worked') this.targetAt = 0;
    if (end === 'worked' || end === 'off') this.breakOff(c, away, away.len);
  }
  private bombRun(c: Ctx<AirDef>) {
    const from = this.bomber.fly(c, this.mode === 'egress' ? this.egressTo : null, this.modeAt);
    if (from === 'back') this.set(c, 'bomb'); else if (from) this.breakOff(c, from, 3400);
  }

  private busiest(c: Ctx<AirDef>) {
    const zones = c.world.zones, any = c.rng.int(zones.length);
    if (c.def.cls === 'fighter' || c.rng.chance(0.4 * (1 - c.skill.craft))) return any;
    const n = zones.map(() => 0.9 * c.rng.next()), list = reported(c);
    for (const v of list) zones.forEach((z, i) => { if (flatDist(z, v.pos) < z.radius + 250) n[i]++; });
    return n.indexOf(Math.max(...n));
  }

  private duel(c: Ctx<AirDef>, k: Contact) {
    const { me, def, input } = c, shell = this.arms.guns(c)?.ammo[0]?.shell, reach = (def.era === 'modern' ? 950 : 620) * lerp(1.3, 1, c.skill.craft), v = look(c, k, this.view);
    this.arms.flyMissile(c, k, v.dist, v.off);
    let sight: Vector3 | null = null, gunOff = 9;
    if (shell && v.dist < reach * 2.2) {
      to.copy(v.rel).multiplyScalar(v.dist).add(me.pos);
      this.arms.gunLine(c, to, k.vel, shell, dir);
      gunOff = this.frame.ahead.angleTo(dir);
      this.sway.bias(dir);
      sight = line.copy(dir);
    }
    this.tight = this.fight.fight(c, this.frame, v, sight, reach);
    const size = Math.min(12, getDef(k.v.defId).dims[0]) * 0.55;
    if (k.seen && v.dist < reach * (v.closing > 150 ? lerp(0.9, 1.6, c.skill.craft) : 1) && gunOff < Math.max(0.012, size / v.dist) + 0.004) this.arms.squeeze(c, 0.5, 0.35);
    if (this.frame.agl < 900) this.frame.point(c, dir.copy(input.aim));
  }

  private sitting(c: Ctx<AirDef>, k: Contact) {
    return !!(getDef(k.v.defId) as AirDef).rotor && k.vel.lengthSq() < 70 * 70 && k.pos.y - floorAt(c, k.pos.x, k.pos.z) < 250 && !!this.arms.guns(c);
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
    c.input.aim.copy(dir.copy(c.me.vel).setY(0).normalize().setY(this.raid.low ? 0.12 : 0.4).normalize());
    c.input.throttle = 1.1;
  }

  private inHisSeeker() {
    const v = this.view, k = this.mode === 'evade' ? this.chaser : this.mode === 'duel' ? this.target : null;
    if (!k?.air || !k.seen || v.k !== k || v.dist < 400 || v.dist > 2600) return false;
    const w = getDef(k.v.defId).weapons.find((q) => q.kind === 'aam');
    return !!w && v.his < ((w.ammo[0].shell.guidance?.seekerDeg ?? 12) + 4) * DEG;
  }

  private restocked(c: Ctx<AirDef>) { return c.me.service?.left === 0; }
}
