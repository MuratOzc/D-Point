import { Vector3 } from 'three';
import { DEG, clamp, lerp, wrapPi } from '../../core/math.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { ModuleType } from '../../core/types/armour.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import { GROUND_TRAITS } from '../../content/traits.ts';
import { fitness, type Fitness } from '../damage/index.ts';
import { DAMAGED } from '../damage/tick.ts';
import { artilleryRadius } from '../match/actions.ts';
import { foe, type Spot } from './board.ts';
import { arcOf, flatDist, headingTo, yawOf, type CrewTask, type Ctx } from './context.ts';
import { Driver } from './driver.ts';
import { SledDriver } from './glide.ts';
import { Gunner, soft } from './gunner.ts';
import type { Crew } from './orders.ts';
import { Route } from './route.ts';
import { Senses, eyePoint, type Contact } from './senses.ts';
import { Skirmish } from './skirmish.ts';
import { Tactics } from './tactics.ts';

type Style = 'assault' | 'flank' | 'flak';
interface Pt { x: number; z: number; }

const eye = new Vector3(), to = new Vector3();
const DRIVES = new Set<ModuleType>(['engine', 'transmission', 'track_l', 'track_r']);
const WORTH_A_BARRAGE = 2 / 48 ** 2;

export class GroundPilot {
  private readonly senses = new Senses();
  private readonly gunner = new Gunner();
  private readonly driver: Driver | SledDriver;
  private readonly skirmish = new Skirmish();
  private readonly tactics = new Tactics();
  private readonly style: Style;
  private readonly crew: Crew;
  private site = -1;
  private siteAt = 0;
  private slot: Pt | null = null;
  private slotSite = -1;
  private readonly route: Route;
  private spot: Spot | null = null;
  private spotAt = 0;
  private spotShots = 0;
  private target: Contact | null = null;
  private targetAt = 0;
  private cover: Pt | null = null;
  private coverAt = -99;
  private coverTry = 0;
  private coverBest: { p: Pt; score: number } | null = null;
  private threatYaw = 0;
  private threatAt = -99;
  private gaze = 0;
  private gazeAt = 0;
  private smokeAt = -99;
  private actAt = 0;
  private burnSeen = -1;
  private halting = false;
  private haltShots = 0;
  private haltUntil = 0;
  private advanceUntil = 0;
  private flankPt: Pt | null = null;
  private flankAt = -99;
  private resupply = false;
  private dry = false;
  private readonly nerve: number;
  private readonly few: boolean;
  private readonly arc: number;
  private laying = false;
  private helpless = 0;
  private commandAt = 0;
  private scoutAt = 0;
  private fit: Fitness | null = null;
  private fitAt = 0;
  private strayAt = 0;
  private strayUntil = 0;
  private strayTo: Pt | null = null;
  private readonly aimed = new Vector3();

  constructor(c: Ctx<GroundDef>) {
    this.nerve = c.nature.daring;
    this.route = new Route(c);
    this.arc = arcOf(c.def);
    this.few = [...c.world.players.values()].filter((p) => p.team === c.me.team).length <= 2;
    this.style = this.pickStyle(c);
    this.crew = { v: c.me, def: c.def, order: null, nature: c.nature, craft: c.skill.craft };
    const orders = c.board.orders[c.me.team];
    orders.begin(c.rng.int(1e9));
    if (this.style !== 'flak') orders.crews.set(c.playerId, this.crew);
    const lane = c.rng.range(-9, 9);
    this.driver = c.def.airscrew ? new SledDriver() : new Driver(lane);
    this.strayAt = c.skill.stray ? c.now + c.skill.stray * c.rng.range(0.5, 1.5) : Infinity;
    this.aimed.copy(c.input.aim);
  }
  get stuckFor(): number { return this.driver.stuckFor; }
  private get role(): Style | 'overwatch' {
    const o = this.crew.order;
    if (!o || this.few) return this.style;
    if (o.job === 'hunt' || o.raid === 'side' || o.raid === 'feint') return 'flank';
    return o.job === 'cover' || o.wait ? 'overwatch' : o.foes ? this.style : 'assault';
  }
  task(c: Ctx): CrewTask {
    const z = c.world.zones[this.site], site = z?.id;
    if (c.me.repair.kind !== 'none') return { task: 'repair', site };
    if (this.target?.seen) return { task: 'fight', site };
    return { task: this.resupply ? 'resupply' : z && z.owner === c.me.team ? 'hold' : 'attack', site };
  }
  get debug(): Record<string, unknown> { return { trick: this.tactics.trick, team: this.crew.order?.raid ?? (this.crew.order?.job === 'hunt' ? 'hunt' : null), muster: this.route.mustering, role: this.role, job: this.crew.order?.wait ? 'wait' : this.crew.order?.job, site: this.site, target: this.target?.id ?? null, seen: this.target?.seen, cover: !!this.cover, masked: this.gunner.masked, why: this.gunner.why, wants: this.driver.why, plan: this.gunner.plan, contacts: this.senses.contacts.size }; }

  think(c: Ctx<GroundDef>) {
    const { me, def, now, input } = c;
    if (!this.fit || now >= this.fitAt) { this.fit = fitness(me, def); this.fitAt = now + 0.2; }
    const fit = this.fit;
    input.fire = input.fireSecondary = false;
    input.brake = false;
    input.throttle = input.steer = 0;
    this.senses.update(c);
    for (const k of this.senses.contacts.values()) if (k.seen && !k.air) c.board.orders[me.team].sight(k.id, k.pos);
    if (now >= this.strayAt) this.stray(c);
    const lost = now < this.strayUntil;
    if (lost) this.target = null;
    else if (now >= this.targetAt && !this.gunner.guiding) { this.targetAt = now + 0.35 + c.rng.next() * 0.15; this.pickTarget(c); }
    if (this.target && (!this.target.v.alive || !this.senses.contacts.has(this.target.id))) { this.target = null; this.gunner.stop(c); }
    const dry = this.gunner.dry(c);
    if (dry !== this.dry) { this.dry = dry; this.siteAt = now; }
    if (now >= this.siteAt) this.pickSite(c);
    this.assessThreat(c);

    if (!lost || !fit.canMove) this.move(c, fit.canMove, fit.canFire);
    else if (this.strayTo) this.driver.go(c, { ...this.strayTo, speed: 0.7, arrive: 8 });
    else this.driver.hold(c, null);
    if (this.target && fit.canFire) this.gunner.engage(c, this.target);
    else { this.gunner.stop(c); this.lookAround(c); }
    const turn = this.aimed.angleTo(input.aim), step = c.skill.slew * c.dt;
    if (turn > step) input.aim.copy(this.aimed.lerp(input.aim, step / turn).normalize()); else this.aimed.copy(input.aim);
    this.upkeep(c, fit.canMove, fit.canFire);
    if (now >= this.commandAt && c.world.phase === 'battle') this.command(c);
  }

  private stray(c: Ctx<GroundDef>) {
    const { rng, me, now, map } = c, a = rng.next() * Math.PI * 2, d = rng.range(60, 260), lim = map.groundHalf * 0.85, to = { x: clamp(me.pos.x + Math.sin(a) * d, -lim, lim), z: clamp(me.pos.z + Math.cos(a) * d, -lim, lim) };
    this.strayTo = rng.chance(0.65) && map.height(to.x, to.z) > map.waterLevel + 0.5 ? to : null;
    this.strayUntil = now + (this.strayTo ? rng.range(9, 20) : rng.range(3, 8));
    this.strayAt = this.strayUntil + c.skill.stray * rng.range(0.5, 1.5);
    this.siteAt = this.strayUntil;
    this.releaseSpot(c);
    this.slot = null;
    this.route.drop(c);
    this.site = -1;
  }

  private pickStyle(c: Ctx<GroundDef>) {
    const { cls, id } = c.def;
    if (cls === 'spaa') return 'flak';
    if (this.few || this.arc || cls === 'heavy') return 'assault';
    if (GROUND_TRAITS[id].flanker || cls === 'ifv') return 'flank';
    return this.nerve < 0.7 ? 'assault' : 'flank';
  }

  private pickSite(c: Ctx<GroundDef>) {
    const { me, world, now } = c, orders = c.board.orders[me.team];
    this.siteAt = now + 0.8 + c.rng.next() * 0.6;
    const w = me.weapons[0], cap = c.def.weapons[0].ammo.reduce((s, a) => s + a.count, 0), left = w.ammo.reduce((s, n) => s + n, 0);
    if (left < Math.max(2, cap * 0.08)) this.resupply = true;
    else if (left > cap * 0.3) this.resupply = false;
    const own = this.resupply ? world.zones.map((z, i) => ({ z, i })).filter((e) => e.z.owner === me.team).sort((p, q) => flatDist(p.z, me.pos) - flatDist(q.z, me.pos))[0] : undefined;
    const site = own?.i ?? (this.style === 'flak' ? orders.busiest(me.pos, this.site) : orders.orderOf(this.crew, c.board.ground[me.team]).site);
    if (site === this.site) return;
    this.site = site;
    this.slot = null;
    this.releaseSpot(c);
    this.driver.replan();
    if (!own) this.radio(c);
  }

  private siteSlot(c: Ctx<GroundDef>) {
    const z = c.world.zones[this.site];
    if (this.slot && this.slotSite === this.site) return this.slot;
    let best: Pt = z, bestScore = -1e9;
    for (let i = 0; i < 10; i++) {
      const a = c.rng.next() * Math.PI * 2, r = z.radius * Math.sqrt(c.rng.range(0.03, 0.55)), p = { x: z.x + Math.sin(a) * r, z: z.z + Math.cos(a) * r };
      let s = c.rng.next() * 6 + (this.arc ? this.homeward(c, z, p) * 0.4 : 0);
      if (c.map.queryProps(p.x, p.z, c.def.dims[2] * 0.6, []).some((b) => (b.part || b.crushT > c.def.massT) && !b.deck && !c.world.destroyed.has(b.id))) s -= 40;
      if (c.map.height(p.x, p.z) < c.map.waterLevel + 0.2) s -= 40;
      for (const v of c.board.ground[c.me.team]) if (v !== c.me) s -= Math.max(0, 22 - flatDist(v.pos, p));
      for (const w of c.board.wrecks) s -= Math.max(0, 12 - flatDist(w.pos, p)) * 2;
      if (s > bestScore) { bestScore = s; best = p; }
    }
    this.slot = best;
    this.slotSite = this.site;
    return best;
  }

  private releaseSpot(c: Ctx): void {
    if (this.spot?.takenBy === c.me.id) this.spot.takenBy = 0;
    this.spot = null;
  }
  private overwatch(c: Ctx<GroundDef>): Pt | null {
    const { me, now, world } = c;
    if (this.spot && (now - this.spotAt > 75 || this.gunner.shots - this.spotShots > 4 || (now - this.senses.hitAt < 2 && now - this.spotAt > 8))) {
      if (flatDist(this.spot, me.pos) < 25) this.releaseSpot(c);
    }
    if (this.spot) return this.spot;
    const list = c.board.overwatch[me.team][this.site] ?? [];
    let best: Spot | null = null, bestScore = -1e9;
    for (const s of list) {
      if (s.takenBy && s.takenBy !== me.id && world.vehicles.get(s.takenBy)?.alive) continue;
      const score = s.score - flatDist(s, me.pos) / 700 + c.rng.next() * 0.8 - (flatDist(s, me.pos) < 30 ? 1.5 : 0);
      if (score > bestScore) { bestScore = score; best = s; }
    }
    if (!best) return null;
    best.takenBy = me.id;
    this.spot = best;
    this.spotAt = now;
    this.spotShots = this.gunner.shots;
    return best;
  }

  private flakPost(c: Ctx<GroundDef>) {
    if (this.slot && this.slotSite === this.site) return this.slot;
    const z = c.world.zones[this.site], home = c.map.spawns[c.me.team].ground[1] ?? c.map.spawns[c.me.team].ground[0];
    const dx = home.x - z.x, dz = home.z - z.z, l = Math.hypot(dx, dz) || 1, back = 260 + this.nerve * 160;
    let best: Pt = z, bestScore = -1e9;
    for (let i = 0; i < 8; i++) {
      const p = { x: z.x + (dx / l) * back + c.rng.range(-110, 110), z: z.z + (dz / l) * back + c.rng.range(-70, 70) };
      const h = c.map.height(p.x, p.z), s = (h < c.map.waterLevel + 0.5 ? -99 : 0) + h * 0.05 - c.map.queryProps(p.x, p.z, 12, []).length * 0.6 + c.rng.next();
      if (s > bestScore) { bestScore = s; best = p; }
    }
    this.slot = best;
    this.slotSite = this.site;
    return best;
  }

  private pickTarget(c: Ctx<GroundDef>): void {
    const { me, now, board, def } = c;
    let best: Contact | null = null, bestScore = 0.05;
    for (const k of this.senses.contacts.values()) {
      const age = now - k.seenAt;
      if (!k.seen && (age > (this.arc ? 14 : 7) || k !== this.target)) continue;
      const td = getDef(k.v.defId), dist = Math.hypot(k.pos.x - me.pos.x, k.pos.y - me.pos.y, k.pos.z - me.pos.z);
      const others = (board.focus.get(k.id) ?? 0) - (board.aims.get(me.id) === k.id ? 1 : 0), cap = k.v.bot ? c.skill.focusBot : c.skill.focusHuman;
      const close = !k.air && dist < 130, shotMe = now - k.shotMeAt < 5;
      if (others >= cap && !(close && k.v.bot) && !(shotMe && k.v.bot)) continue;
      let s: number;
      if (k.air) {
        if (def.cls === 'spaa') s = dist > 3600 ? 0 : 3.4 - dist / 1800 - (Math.abs(k.pos.y - me.pos.y) > 1500 ? 1 : 0);
        else if (def.weapons[0].kind === 'autocannon' && dist < 1000) s = 0.7 - dist / 2000;
        else if (td.kind === 'air' && td.rotor && dist < 1300 && k.vel.length() < 14) s = 0.95 - dist / 1700;
        else continue;
      } else {
        const range = this.engageRange(c);
        if (dist > range && !(shotMe && dist < range * 1.4)) continue;
        s = 1.6 - dist / 1500 + Gunner.prospects(c, k) * 0.8;
        if (shotMe) s += 0.7; else if (this.arc) s -= Math.abs(wrapPi(headingTo(me.pos, k.pos) - yawOf(me))) * 0.16;
        if (close) s += 0.8;
        if (this.pointsAtMe(c, k.v)) s += 0.35;
        const z = c.world.zones.some((o) => flatDist(o, k.pos) < o.radius);
        if (z) s += 0.35;
        s -= Math.min(0.9, this.gunner.wasted(k.id) * 0.12);
        if (def.cls === 'spaa') s *= 0.5;
      }
      s -= others * 0.22;
      if (k === this.target) s += 0.45;
      if (!k.seen) s -= 0.5 + Math.min(age, this.arc ? 6 : 7) * 0.12;
      if (s > bestScore) { bestScore = s; best = k; }
    }
    this.target = best;
    board.claim(me.id, best?.id ?? null);
  }
  private engageRange(c: Ctx<GroundDef>) {
    const { cls, era } = c.def, posted = this.role === 'overwatch' ? 1.5 : 1;
    if (cls === 'spaa') return 900;
    return (era === 'modern' ? (soft(c.def) ? 1300 : 1700) : 950) * posted;
  }
  private pointsAtMe(c: Ctx, v: VehicleState) {
    return Math.abs(wrapPi(headingTo(v.pos, c.me.pos) - yawOf(v) - v.turretYaw)) < 0.12;
  }

  private assessThreat(c: Ctx<GroundDef>) {
    const { me, now } = c;
    let by: Contact | null = null, best = 0;
    for (const k of this.senses.contacts.values()) {
      if (k.air || now - k.seenAt > 14) continue;
      const s = (k.seen ? 1 : 0.4) + (now - k.shotMeAt < 8 ? 1.4 : 0) + (k === this.target ? 0.4 : 0) - flatDist(k.pos, me.pos) / 2500;
      if (s > best) { best = s; by = k; }
    }
    if (by) { this.threatYaw = headingTo(me.pos, by.pos); this.threatAt = now; return; }
    const shooter = c.board.fireOn.get(me.id), heard = shooter && now - shooter.t < 6 ? c.board.shots.get(shooter.by) : null;
    if (heard) { this.threatYaw = headingTo(me.pos, heard); this.threatAt = now; }
  }

  private outlook(c: Ctx<GroundDef>) {
    const { me, now } = c, z = c.world.zones[this.site] ?? { x: 0, z: 0 };
    if (now - this.threatAt < 12) return this.threatYaw;
    let near = 700, to = flatDist(me.pos, z) < 90 ? headingTo(me.pos, c.map.spawns[foe(me.team)].ground[1] ?? { x: 0, z: 0 }) : headingTo(me.pos, z);
    for (const k of this.senses.contacts.values()) if (!k.air && now - k.seenAt < 25 && flatDist(k.pos, me.pos) < near) { near = flatDist(k.pos, me.pos); to = headingTo(me.pos, k.pos); }
    return to;
  }

  private lookAround(c: Ctx<GroundDef>) {
    const { me, now, input } = c;
    if (now >= this.gazeAt) {
      this.gazeAt = now + 2 + c.rng.next() * 2.5;
      const z = c.world.zones[this.site] ?? { x: 0, z: 0 };
      let base = headingTo(me.pos, z);
      if (flatDist(me.pos, z) < 90) base = headingTo(me.pos, c.map.spawns[foe(me.team)].ground[c.rng.int(3)] ?? { x: 0, z: 0 });
      if (now - this.threatAt < 12) base = this.threatYaw;
      else {
        let near = 700;
        for (const k of this.senses.contacts.values()) if (!k.air && now - k.seenAt < 25 && flatDist(k.pos, me.pos) < near) { near = flatDist(k.pos, me.pos); base = headingTo(me.pos, k.pos); }
      }
      const prey = this.senses.contacts.get(this.tactics.prey);
      this.gaze = prey ? headingTo(me.pos, prey.pos) + c.rng.range(-0.06, 0.06) : base + c.rng.range(-0.55, 0.55);
    }
    const pitch = c.def.cls === 'spaa' ? 0.12 : 0;
    input.aim.set(Math.sin(this.gaze) * Math.cos(pitch), Math.sin(pitch), Math.cos(this.gaze) * Math.cos(pitch));
    input.zeroM = 0;
  }

  private move(c: Ctx<GroundDef>, canMove: boolean, canFire: boolean) {
    const { me, def, now, skill } = c;
    if (!canMove || me.repair.kind === 'repair') { this.driver.hold(c, null); return; }
    if (this.driver instanceof SledDriver) { this.skirmish.move(c, this.driver, c.world.zones[this.site], this.goal(c), this.target, !this.pressed(c) && this.broken(c, canMove, canFire), this.fit!.drive, now - this.threatAt < 1); return; }
    const k = this.target, danger = now - this.threatAt < 8 && (this.senses.underFire(c) || (!!k?.seen && this.pointsAtMe(c, k.v)));
    if (!canFire || me.fire > 0 || this.crippled(c)) { this.fallBack(c); return; }

    const { arc } = this;
    const flank = arc ? this.flanked(c) : null;
    if (flank !== null) { this.driver.hold(c, flank); return; }

    const reload = this.reloadLeft(c), fight = k && !k.air && k.seen && !this.dry, dist = k ? flatDist(k.pos, me.pos) : 0;
    if (this.gunner.guiding) { this.driver.hold(c, null); return; }
    const order = this.crew.order, urgent = !this.resupply && this.style !== 'flak' && order?.job === 'take' && !order.foes;
    if (this.style !== 'flak' && !this.dry && !this.resupply && this.tactics.move(c, { driver: this.driver, contacts: this.senses.contacts, target: k, kill: this.gunner.plan?.kill ?? 0, shots: this.gunner.shots, reload, danger, hit: now - this.senses.hitAt < 3, arc, urgent, holding: this.role === 'overwatch' || order?.job === 'hunt' || flatDist(me.pos, this.post(c)) < 40 })) return;
    if (fight && this.gunner.masked < 1.6) {
      if (danger && skill.craft > 0.4 && reload > 2.6 && now >= this.advanceUntil) {
        const cv = this.findCover(c, k);
        if (cv && flatDist(cv, me.pos) > 4 && this.driver.reverseTo(c, cv.x, cv.z)) return;
        if (cv && !arc) { this.driver.go(c, { x: cv.x, z: cv.z, speed: 1, arrive: 3 }); return; }
      }
      const stab = def.gun.stabilizer, wasted = this.gunner.wasted(k.id);
      if (wasted >= 3 && !def.turret.yawLimit && this.role !== 'overwatch' && c.rng.chance(0.4 * c.dt) && dist < 700) this.startFlank(c, k);
      if (this.flankPt && now < this.flankAt + 14) {
        if (flatDist(this.flankPt, me.pos) > 12) {
          const pause = reload < 0.4 && stab === 'none';
          if (!pause) { this.driver.go(c, { ...this.flankPt, speed: stab === 'full' ? 0.6 : 0.9, arrive: 8 }); return; }
        } else this.flankPt = null;
      } else this.flankPt = null;

      const planned = def.weapons[this.gunner.plan?.weapon ?? -1];
      if (planned?.maxFireKmh !== undefined && reload < 1.5) { this.driver.hold(c, null); return; }
      const flanking = this.role === 'flank', pushing = this.role === 'assault' || flanking, far = flatDist(me.pos, this.goal(c)) > 40;
      if (!pushing || !far || (def.turret.yawLimit && dist < this.engageRange(c))) { this.driver.hold(c, this.facing(c, k)); return; }
      if (stab === 'full') { this.driver.go(c, { ...this.goal(c), speed: dist < 500 ? 0.42 : 0.6, arrive: 9 }); return; }
      if (flanking && dist > 520 && now - k.shotMeAt > 6) { this.driver.go(c, { ...this.goal(c), speed: 1, arrive: 9 }); return; }
      if (this.halting) {
        const fired = this.gunner.shots !== this.haltShots, stale = now > this.haltUntil;
        if (fired || stale) {
          this.halting = false;
          this.advanceUntil = now + (fired ? clamp(reload + 0.5, 3, 10) : 5 + c.rng.next() * 3);
        }
      } else if (now >= this.advanceUntil && reload < 1.4) {
        this.halting = true;
        this.haltShots = this.gunner.shots;
        this.haltUntil = now + 5 + c.rng.next() * 2;
      }
      if (this.halting) this.driver.hold(c, this.facing(c, k));
      else this.driver.go(c, { ...this.goal(c), speed: 1, arrive: 9 });
      return;
    }
    if (fight && this.gunner.masked >= 1.6) {
      const goal = this.role === 'overwatch' || arc ? k.pos : this.goal(c);
      if (this.gunner.masked > 14) this.releaseSpot(c);
      this.driver.go(c, { x: goal.x, z: goal.z, speed: 0.4, arrive: 6 });
      return;
    }
    if (k?.air && def.cls === 'spaa' && !this.dry && flatDist(k.pos, me.pos) < 2600) { this.driver.hold(c, null); return; }
    if (arc && k && !k.seen && !k.air) {
      if (reload < 0.5 && (now - k.seenAt > 6 || (this.cover && flatDist(this.cover, me.pos) < 6))) this.driver.go(c, { x: k.pos.x, z: k.pos.z, speed: 0.5, arrive: 6 }); else this.driver.hold(c, headingTo(me.pos, k.pos));
      return;
    }
    if (k && !k.seen && !k.air && (this.halting || this.role === 'overwatch') && now - k.seenAt < 3.5) { this.driver.hold(c, null); return; }
    this.halting = false;
    const goal = this.goal(c), left = flatDist(goal, me.pos);
    if (left < 9) this.driver.hold(c, arc ? this.outlook(c) : now - this.threatAt < 10 ? this.threatYaw : this.role === 'flak' ? null : headingTo(me.pos, c.map.spawns[foe(me.team)].ground[1] ?? { x: 0, z: 0 }));
    else this.driver.go(c, { ...goal, speed: this.route.pace, arrive: 7 });
  }

  private goal(c: Ctx<GroundDef>): Pt {
    const to = this.post(c);
    const o = this.crew.order, z = c.world.zones[this.site], held = !!z && !!z.owner && z.owner !== c.me.team;
    return this.driver instanceof SledDriver || this.few ? to : this.route.next(c, to, { site: this.site, sly: this.sly(c), haste: this.resupply || o?.job !== 'take' || o.foes || held ? 0 : 1, together: !this.resupply && o?.job === 'take' && (o.foes > 0 || held) });
  }
  private sly(c: Ctx<GroundDef>) {
    const o = this.crew.order;
    if (o?.at) return 1;
    return clamp((this.style === 'flank' ? 0.55 : 0.1) + c.nature.cunning * 0.45 - (o?.job === 'take' && !o.foes ? 0.35 : 0), 0, 1) * Math.min(1, c.skill.craft * 1.5);
  }
  private post(c: Ctx<GroundDef>): Pt {
    if (this.resupply) return this.siteSlot(c);
    if (this.role === 'flak') return this.flakPost(c);
    if (this.crew.order?.at) return this.crew.order.at;
    if (this.role === 'overwatch' || (this.arc && !this.few && this.target && this.contested(c) && flatDist(c.me.pos, c.world.zones[this.site]) > c.world.zones[this.site].radius)) {
      const s = this.overwatch(c);
      if (s) return s;
    }
    return this.siteSlot(c);
  }

  private facing(c: Ctx<GroundDef>, k: Contact) {
    const base = headingTo(c.me.pos, k.pos), { def } = c;
    if (this.arc) return this.lay(c, k, base);
    const slew = Math.abs(wrapPi(base - yawOf(c.me) - c.me.turretYaw));
    if (slew < 0.6 && this.reloadLeft(c) < 1.5) return null;
    if (def.cls === 'heavy' && c.skill.craft > 0.2) {
      const now = wrapPi(yawOf(c.me) - base);
      return base + (now >= 0 ? 1 : -1) * (lerp(22, 32, this.nerve) + (this.reloadLeft(c) > 2 ? Math.sin(c.now * 1.7) * 7 : 0)) * DEG;
    }
    return base;
  }

  private lay(c: Ctx<GroundDef>, k: Contact, base: number) {
    const { me } = c, dx = k.pos.x - me.pos.x, dz = k.pos.z - me.pos.z, rate = (dz * k.vel.x - dx * k.vel.z) / Math.max(1, dx * dx + dz * dz), ahead = base + clamp(rate * 3, -0.5 * this.arc, 0.5 * this.arc);
    const off = Math.abs(wrapPi(base - yawOf(me))), err = Math.abs(wrapPi(ahead - yawOf(me)));
    if (off > this.arc * 0.85 || (this.reloadLeft(c) > 2 && err > this.arc * 0.4)) this.laying = true;
    else if (err < Math.max(0.05, this.arc * 0.3)) this.laying = false;
    return this.laying ? ahead : null;
  }

  private flanked(c: Ctx<GroundDef>) {
    const { me, now, board } = c, k = this.target, shot = board.fireOn.get(me.id), from = shot && now - shot.t < 8 ? board.shots.get(shot.by) : null;
    if (!from || !board.ground[foe(me.team)].some((v) => v.id === shot!.by) || shot!.by === k?.id || (k?.seen && flatDist(k.pos, me.pos) < flatDist(from, me.pos))) return null;
    const to = headingTo(me.pos, from);
    return k?.seen && Math.abs(wrapPi(to - yawOf(me))) < this.arc ? null : to;
  }

  private contested(c: Ctx) { const z = c.world.zones[this.site]; return !!z && (c.me.team === 'blue' ? z.redIn : z.blueIn) > 0; }
  private homeward(c: Ctx, z: Pt, p: Pt) {
    const home = c.map.spawns[c.me.team].ground[1] ?? c.map.spawns[c.me.team].ground[0], l = flatDist(home, z) || 1;
    return ((p.x - z.x) * (home.x - z.x) + (p.z - z.z) * (home.z - z.z)) / l;
  }

  private startFlank(c: Ctx<GroundDef>, k: Contact) {
    const side = this.nerve > 0.5 ? 1 : -1, h = headingTo(k.pos, c.me.pos), d = clamp(flatDist(k.pos, c.me.pos) * 0.7, 60, 220);
    this.flankPt = { x: k.pos.x + Math.sin(h + side * 1.15) * d, z: k.pos.z + Math.cos(h + side * 1.15) * d };
    this.flankAt = c.now;
  }

  private findCover(c: Ctx<GroundDef>, k: { pos: Vector3 }) {
    const { me, now, map } = c;
    if (this.cover && now - this.coverAt < 9) return this.cover;
    if (now - this.coverAt > 9) { this.cover = null; this.coverBest = null; this.coverTry = 0; this.coverAt = now; }
    if (this.coverTry >= 14) return this.cover;
    eye.copy(k.pos).setY(k.pos.y + 2.3);
    const away = headingTo(k.pos, me.pos);
    for (let i = 0; i < 2 && this.coverTry < 14 && c.board.rays > 0; i++) {
      this.coverTry++;
      const a = away + c.rng.range(-1.9, 1.9) * (this.arc ? this.arc / 1.9 : 1), r = c.rng.range(9, 42), x = me.pos.x + Math.sin(a) * r, z = me.pos.z + Math.cos(a) * r, h = map.height(x, z);
      if (h < map.waterLevel + 0.2 || !this.driver.passable(c, x, z) || map.queryProps(x, z, c.def.dims[2] * 0.55, []).some((p) => (p.part || p.crushT > c.def.massT) && !c.world.destroyed.has(p.id))) continue;
      c.board.rays--;
      to.set(x, h + c.def.dims[1] * 0.9, z);
      const low = !map.visible(eye, to, c.world.destroyed);
      if (!low) continue;
      const s = -r * 0.05 + c.rng.next() * 0.3;
      if (!this.coverBest || s > this.coverBest.score) this.coverBest = { p: { x, z }, score: s };
    }
    if (this.coverTry >= 14 || (this.coverBest && this.coverTry >= 6)) { this.cover = this.coverBest?.p ?? null; this.coverTry = 14; }
    return this.cover;
  }

  private fallBack(c: Ctx<GroundDef>) {
    const { me, now } = c, recent = now - this.threatAt < 12;
    if (recent) {
      eyePoint(me, 0, to);
      const pos = this.target?.pos ?? to.set(me.pos.x + Math.sin(this.threatYaw) * 300, me.pos.y + 4, me.pos.z + Math.cos(this.threatYaw) * 300);
      const cv = this.findCover(c, { pos });
      if (cv) {
        if (flatDist(cv, me.pos) < 4) { this.driver.hold(c, this.threatYaw); return; }
        if (this.driver.reverseTo(c, cv.x, cv.z)) return;
        if (this.arc) this.driver.hold(c, this.threatYaw); else this.driver.go(c, { ...cv, speed: 1, arrive: 3 });
        return;
      }
      if (this.driver.reverseTo(c, me.pos.x - Math.sin(this.threatYaw) * 30, me.pos.z - Math.cos(this.threatYaw) * 30)) return;
    }
    this.driver.hold(c, recent ? this.threatYaw : null);
  }

  private reloadLeft(c: Ctx<GroundDef>) {
    const i = this.gunner.plan?.weapon ?? c.me.activeWeapon, w = c.def.weapons[i], s = c.me.weapons[i];
    return !w || !s || w.kind === 'autocannon' ? (s && s.reload > 1.5 ? s.reload : 0) : s.reload;
  }
  private pressed(c: Ctx) { return c.now - this.threatAt < 6 && !!this.target?.seen && !this.target.air; }
  private crippled(c: Ctx<GroundDef>) { return c.me.repair.kind !== 'none' && c.now - this.threatAt < 8; }

  private broken(c: Ctx<GroundDef>, canMove: boolean, canFire: boolean) {
    if ((!canMove || !canFire) && !c.def.airscrew) return true;
    if (c.def.airscrew && c.def.modules.some((m, i) => c.me.modules[i].hp < c.me.modules[i].max * DAMAGED && DRIVES.has(m.type))) return true;
    return c.def.modules.some((m, i) => c.me.modules[i].hp <= 0 && m.type !== 'ammo' && m.type !== 'fuel' && m.type !== 'radio');
  }

  private upkeep(c: Ctx<GroundDef>, canMove: boolean, canFire: boolean) {
    const { me, now, skill, actions } = c, hurt = now - this.senses.hitAt < 5;
    if (me.fire > 0) {
      if (this.burnSeen < 0) this.burnSeen = now + lerp(skill.reaction[0], skill.reaction[1], c.rng.next()) * 0.8;
      if (now >= this.burnSeen && me.fpe > 0 && me.repair.kind !== 'extinguish') { actions.push({ type: 'extinguish' }); this.burnSeen = now + 2; }
    } else this.burnSeen = -1;

    const pressed = this.pressed(c), aside = Math.abs(wrapPi(this.threatYaw - yawOf(me) - me.turretYaw)) < 0.7, z = c.world.zones[this.site];
    const crossing = !this.tactics.trick && now - this.coverAt > 9 && me.vel.length() > 3 && (this.gunner.plan?.kill ?? 0) < 0.15 && !!z && flatDist(me.pos, z) > z.radius + 60;
    if (me.smoke > 0 && now - this.smokeAt > 25 && (this.tactics.bare || crossing) && aside && this.senses.underFire(c) && c.rng.chance(skill.craft * 0.7 * c.dt)) { actions.push({ type: 'smoke' }); this.smokeAt = now; }
    if (me.smoke > 0 && now - this.smokeAt > 16 && hurt && (!canMove || !canFire || me.fire > 0 || (pressed && c.rng.chance(skill.craft * 0.25 * c.dt)))) {
      if (c.rng.chance(clamp(skill.craft * 1.6 * c.dt, 0, 1))) { actions.push({ type: 'smoke' }); this.smokeAt = now; }
    }

    if (now >= this.actAt && me.repair.kind === 'none' && me.fire <= 0 && this.broken(c, canMove, canFire)) {
      const covered = now - this.smokeAt < 8 || !pressed, idle = !canFire || this.reloadLeft(c) > 5;
      if (covered || idle) {
        if (me.vel.length() < 0.8) actions.push({ type: 'repair' });
        else if (!pressed) this.driver.hold(c, null);
        this.actAt = now + 0.7;
      }
    }

    const flipped = to.set(0, 1, 0).applyQuaternion(me.quat).y < 0.25;
    if (flipped || this.driver.stuckFor > 55) this.helpless += c.dt; else this.helpless = 0;
    if (this.helpless > 9 && !this.target?.seen) { actions.push({ type: 'bail' }); this.helpless = 0; }
  }
  private radio(c: Ctx<GroundDef>) {
    const { board, me, now, world } = c, z = world.zones[this.site];
    if (world.phase !== 'battle' || now < board.radioAt[me.team] || !c.rng.chance(0.3)) return;
    board.radioAt[me.team] = now + 25 + c.rng.next() * 25;
    c.actions.push({ type: 'radio', msg: `${z.owner === me.team ? 'defend' : 'attack'}${z.id}` as const });
  }
  private command(c: Ctx<GroundDef>) {
    const { board, me, now, world, rng } = c, k = this.target;
    this.commandAt = now + 1.5 + rng.next() * 1.5;
    if (this.style === 'flank' && k?.seen && !k.air && now >= this.scoutAt && k.v.spottedUntil < now) { this.scoutAt = now + 9; c.actions.push({ type: 'scout', targetId: k.id }); }
    if (now < board.barrageAt[me.team] || now < (board.calledBy.get(c.playerId) ?? -99) + 65 || !rng.chance(c.skill.craft * 0.5)) return;
    let best = WORTH_A_BARRAGE, goal: { x: number; z: number; r: number } | null = null;
    for (const z of world.zones) {
      const held = [...this.senses.contacts.values()].filter((e) => !e.air && now - e.seenAt < 8 && e.vel.length() < 4 && flatDist(e.pos, z) < z.radius * 1.4);
      if (held.length < 2) continue;
      for (const { pos } of held) {
        const r = artilleryRadius(me.pos, pos.x, pos.z), worth = held.filter((e) => flatDist(e.pos, pos) < r).length / (r * r);
        if (worth > best && !board.ground[me.team].some((v) => flatDist(v.pos, pos) < r + 86)) { best = worth; goal = { x: pos.x, z: pos.z, r }; }
      }
    }
    if (!goal) return;
    board.barrageAt[me.team] = now + 80 + rng.next() * 50;
    board.calledBy.set(c.playerId, now);
    c.actions.push({ type: 'artillery', x: goal.x + rng.gauss() * goal.r * 0.4, z: goal.z + rng.gauss() * goal.r * 0.4 });
  }
  release(c: Ctx) {
    this.releaseSpot(c);
    this.route.drop(c);
    c.board.claim(c.me.id, null);
    c.board.orders[c.me.team].crews.delete(c.playerId);
  }
}
