import { Vector3 } from 'three';
import { DEG, clamp, lerp, wrapPi } from '../../core/math.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import { GROUND_TRAITS } from '../../content/traits.ts';
import { fitness, type Fitness } from '../damage/index.ts';
import { foe } from './board.ts';
import { arcOf, flatDist, headingTo, yawOf, type CrewTask, type Ctx } from './context.ts';
import { Driver } from './driver.ts';
import { SledDriver } from './glide.ts';
import { Gunner } from './gunner.ts';
import type { Crew } from './orders.ts';
import { Route } from './route.ts';
import { Senses, eyePoint, type Contact } from './senses.ts';
import { Skirmish } from './skirmish.ts';
import { Tactics } from './tactics.ts';
import { Watch } from './watch.ts';
import { CoverSearch } from './cover.ts';
import { Posts } from './posts.ts';
import { pickTarget, engageRange, pointsAtMe } from './quarry.ts';
import { Upkeep, broken } from './upkeep.ts';
import { Calls } from './calls.ts';

type Style = 'assault' | 'flank' | 'flak';
interface Pt { x: number; z: number; }

const to = new Vector3();

export class GroundPilot {
  private readonly senses = new Senses();
  private readonly gunner = new Gunner();
  private readonly driver: Driver | SledDriver;
  private readonly skirmish = new Skirmish();
  private readonly tactics = new Tactics();
  private readonly watch = new Watch(this.senses);
  private readonly cover = new CoverSearch();
  private readonly calls = new Calls();
  private readonly posts: Posts;
  private readonly upkeep: Upkeep;
  private readonly style: Style;
  private readonly crew: Crew;
  private site = -1;
  private siteAt = 0;
  private readonly route: Route;
  private target: Contact | null = null;
  private targetAt = 0;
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
    this.posts = new Posts(this.senses, this.gunner, this.arc, this.nerve);
    this.upkeep = new Upkeep(this.senses, this.gunner, this.tactics, this.watch, this.cover, this.driver);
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
  get debug(): Record<string, unknown> { return { trick: this.tactics.trick, team: this.crew.order?.raid ?? (this.crew.order?.job === 'hunt' ? 'hunt' : null), muster: this.route.mustering, role: this.role, job: this.crew.order?.wait ? 'wait' : this.crew.order?.job, site: this.site, target: this.target?.id ?? null, seen: this.target?.seen, cover: !!this.cover.spot, masked: this.gunner.masked, why: this.gunner.why, wants: this.driver.why, plan: this.gunner.plan, contacts: this.senses.contacts.size }; }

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
    else if (now >= this.targetAt && !this.gunner.guiding) { this.targetAt = now + 0.35 + c.rng.next() * 0.15; this.target = pickTarget(c, this.senses, this.gunner, this.arc, this.role === 'overwatch', this.target); }
    if (this.target && (!this.target.v.alive || !this.senses.contacts.has(this.target.id))) { this.target = null; this.gunner.stop(c); }
    const dry = this.gunner.dry(c);
    if (dry !== this.dry) { this.dry = dry; this.siteAt = now; }
    if (now >= this.siteAt) this.pickSite(c);
    this.watch.assess(c, this.target);

    if (!lost || !fit.canMove) this.move(c, fit.canMove, fit.canFire);
    else if (this.strayTo) this.driver.go(c, { ...this.strayTo, speed: 0.7, arrive: 8 });
    else this.driver.hold(c, null);
    if (this.target && fit.canFire) this.gunner.engage(c, this.target);
    else { this.gunner.stop(c); this.watch.lookAround(c, this.site, this.tactics.prey); }
    const turn = this.aimed.angleTo(input.aim), step = c.skill.slew * c.dt;
    if (turn > step) input.aim.copy(this.aimed.lerp(input.aim, step / turn).normalize()); else this.aimed.copy(input.aim);
    this.upkeep.see(c, fit.canMove, fit.canFire, this.target, this.site);
    this.calls.command(c, this.senses, this.target, this.style === 'flank');
  }

  private stray(c: Ctx<GroundDef>) {
    const { rng, me, now, map } = c, a = rng.next() * Math.PI * 2, d = rng.range(60, 260), lim = map.groundHalf * 0.85, to = { x: clamp(me.pos.x + Math.sin(a) * d, -lim, lim), z: clamp(me.pos.z + Math.cos(a) * d, -lim, lim) };
    this.strayTo = rng.chance(0.65) && map.height(to.x, to.z) > map.waterLevel + 0.5 ? to : null;
    this.strayUntil = now + (this.strayTo ? rng.range(9, 20) : rng.range(3, 8));
    this.strayAt = this.strayUntil + c.skill.stray * rng.range(0.5, 1.5);
    this.siteAt = this.strayUntil;
    this.posts.leave(c);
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
    this.posts.leave(c);
    this.driver.replan();
    if (!own) this.calls.radio(c, this.site);
  }

  private move(c: Ctx<GroundDef>, canMove: boolean, canFire: boolean) {
    const { me, def, now, skill } = c;
    if (!canMove || me.repair.kind === 'repair') { this.driver.hold(c, null); return; }
    if (this.driver instanceof SledDriver) { this.skirmish.move(c, this.driver, c.world.zones[this.site], this.goal(c), this.target, !this.watch.pressed(c, this.target) && broken(c, canMove, canFire), this.fit!.drive, now - this.watch.threatAt < 1); return; }
    const k = this.target, danger = now - this.watch.threatAt < 8 && (this.senses.underFire(c) || (!!k?.seen && pointsAtMe(c, k.v)));
    if (!canFire || me.fire > 0 || this.watch.crippled(c)) { this.fallBack(c); return; }

    const { arc } = this;
    const flank = arc ? this.flanked(c) : null;
    if (flank !== null) { this.driver.hold(c, flank); return; }

    const reload = this.gunner.reloadLeft(c), fight = k && !k.air && k.seen && !this.dry, dist = k ? flatDist(k.pos, me.pos) : 0;
    if (this.gunner.guiding) { this.driver.hold(c, null); return; }
    const order = this.crew.order, urgent = !this.resupply && this.style !== 'flak' && order?.job === 'take' && !order.foes;
    if (this.style !== 'flak' && !this.dry && !this.resupply && this.tactics.move(c, { driver: this.driver, contacts: this.senses.contacts, target: k, kill: this.gunner.plan?.kill ?? 0, shots: this.gunner.shots, reload, danger, hit: now - this.senses.hitAt < 3, arc, urgent, holding: this.role === 'overwatch' || order?.job === 'hunt' || flatDist(me.pos, this.post(c)) < 40 })) return;
    if (fight && this.gunner.masked < 1.6) {
      if (danger && skill.craft > 0.4 && reload > 2.6 && now >= this.advanceUntil) {
        const cv = this.cover.find(c, k, this.driver, this.arc);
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
      if (!pushing || !far || (def.turret.yawLimit && dist < engageRange(c, false))) { this.driver.hold(c, this.facing(c, k)); return; }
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
      if (this.gunner.masked > 14) this.posts.releaseSpot(c);
      this.driver.go(c, { x: goal.x, z: goal.z, speed: 0.4, arrive: 6 });
      return;
    }
    if (k?.air && def.cls === 'spaa' && !this.dry && flatDist(k.pos, me.pos) < 2600) { this.driver.hold(c, null); return; }
    if (arc && k && !k.seen && !k.air) {
      if (reload < 0.5 && (now - k.seenAt > 6 || (this.cover.spot && flatDist(this.cover.spot, me.pos) < 6))) this.driver.go(c, { x: k.pos.x, z: k.pos.z, speed: 0.5, arrive: 6 }); else this.driver.hold(c, headingTo(me.pos, k.pos));
      return;
    }
    if (k && !k.seen && !k.air && (this.halting || this.role === 'overwatch') && now - k.seenAt < 3.5) { this.driver.hold(c, null); return; }
    this.halting = false;
    const goal = this.goal(c), left = flatDist(goal, me.pos);
    if (left < 9) this.driver.hold(c, arc ? this.watch.outlook(c, this.site) : now - this.watch.threatAt < 10 ? this.watch.threatYaw : this.role === 'flak' ? null : headingTo(me.pos, c.map.spawns[foe(me.team)].ground[1] ?? { x: 0, z: 0 }));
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
    if (this.resupply) return this.posts.siteSlot(c, this.site);
    if (this.role === 'flak') return this.posts.flakPost(c, this.site);
    if (this.crew.order?.at) return this.crew.order.at;
    if (this.role === 'overwatch' || (this.arc && !this.few && this.target && this.contested(c) && flatDist(c.me.pos, c.world.zones[this.site]) > c.world.zones[this.site].radius)) {
      const s = this.posts.overwatch(c, this.site);
      if (s) return s;
    }
    return this.posts.siteSlot(c, this.site);
  }

  private facing(c: Ctx<GroundDef>, k: Contact) {
    const base = headingTo(c.me.pos, k.pos), { def } = c;
    if (this.arc) return this.lay(c, k, base);
    const slew = Math.abs(wrapPi(base - yawOf(c.me) - c.me.turretYaw));
    if (slew < 0.6 && this.gunner.reloadLeft(c) < 1.5) return null;
    if (def.cls === 'heavy' && c.skill.craft > 0.2) {
      const now = wrapPi(yawOf(c.me) - base);
      return base + (now >= 0 ? 1 : -1) * (lerp(22, 32, this.nerve) + (this.gunner.reloadLeft(c) > 2 ? Math.sin(c.now * 1.7) * 7 : 0)) * DEG;
    }
    return base;
  }

  private lay(c: Ctx<GroundDef>, k: Contact, base: number) {
    const { me } = c, dx = k.pos.x - me.pos.x, dz = k.pos.z - me.pos.z, rate = (dz * k.vel.x - dx * k.vel.z) / Math.max(1, dx * dx + dz * dz), ahead = base + clamp(rate * 3, -0.5 * this.arc, 0.5 * this.arc);
    const off = Math.abs(wrapPi(base - yawOf(me))), err = Math.abs(wrapPi(ahead - yawOf(me)));
    if (off > this.arc * 0.85 || (this.gunner.reloadLeft(c) > 2 && err > this.arc * 0.4)) this.laying = true;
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

  private startFlank(c: Ctx<GroundDef>, k: Contact) {
    const side = this.nerve > 0.5 ? 1 : -1, h = headingTo(k.pos, c.me.pos), d = clamp(flatDist(k.pos, c.me.pos) * 0.7, 60, 220);
    this.flankPt = { x: k.pos.x + Math.sin(h + side * 1.15) * d, z: k.pos.z + Math.cos(h + side * 1.15) * d };
    this.flankAt = c.now;
  }

  private fallBack(c: Ctx<GroundDef>) {
    const { me, now } = c, recent = now - this.watch.threatAt < 12;
    if (recent) {
      eyePoint(me, 0, to);
      const pos = this.target?.pos ?? to.set(me.pos.x + Math.sin(this.watch.threatYaw) * 300, me.pos.y + 4, me.pos.z + Math.cos(this.watch.threatYaw) * 300);
      const cv = this.cover.find(c, { pos }, this.driver, this.arc);
      if (cv) {
        if (flatDist(cv, me.pos) < 4) { this.driver.hold(c, this.watch.threatYaw); return; }
        if (this.driver.reverseTo(c, cv.x, cv.z)) return;
        if (this.arc) this.driver.hold(c, this.watch.threatYaw); else this.driver.go(c, { ...cv, speed: 1, arrive: 3 });
        return;
      }
      if (this.driver.reverseTo(c, me.pos.x - Math.sin(this.watch.threatYaw) * 30, me.pos.z - Math.cos(this.watch.threatYaw) * 30)) return;
    }
    this.driver.hold(c, recent ? this.watch.threatYaw : null);
  }

  release(c: Ctx) {
    this.posts.releaseSpot(c);
    this.route.drop(c);
    c.board.claim(c.me.id, null);
    c.board.orders[c.me.team].crews.delete(c.playerId);
  }
}
