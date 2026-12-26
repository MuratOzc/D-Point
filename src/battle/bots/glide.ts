import { G, approach, clamp, damp, wrapPi } from '../../core/math.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { airDrag, pull, skiHold, skiTurn, tyreRoll, type Snowcraft } from '../ground/airscrew.ts';
import { groundSpec, surfaceOf, type Surface } from '../ground/spec.ts';
import { flatDist, headingTo, yawOf, type Ctx } from './context.ts';
import { forwardSpeed, type DriveOrder } from './driver.ts';
import { ARC, shunt, type Arc } from './shunt.ts';
import { GAP, SledLine, under, holdOf, stopOf, RADIUS } from './glide-line.ts';
import { MARGIN, SledHazards } from './glide-hazards.ts';

export interface GlideOrder extends DriveOrder { through?: boolean; }

const H = 0.2, STEEP = 0.5, DROP_M = 0.85, POCKET_M = 14;
const ASIDE = [0, 2, -2, 4, -4, 7, -7, 11, -11, 16, -16];

interface Ride { x: number; z: number; y: number; yaw: number; u: number; side: number; w: number; helm: number; pedal: number; }
interface Way { aside: number; cap: number; turn: number; }
const ride: Ride = { x: 0, z: 0, y: 0, yaw: 0, u: 0, side: 0, w: 0, helm: 0, pedal: 0 };
const cmd = { helm: 0, want: 0 };

export class SledDriver {
  stuckFor = 0;
  why = '';
  private readonly line = new SledLine();
  private readonly hazards = new SledHazards();
  private at = 0;
  private planX = 1e9;
  private planZ = 1e9;
  private planned = -99;
  private way: Way = { aside: 0, cap: 1, turn: 0 };
  private halt = false;
  private bogged = false;
  private astray = false;
  private readonly trail: { x: number; z: number }[] = [];
  private retracing = false;
  private round = 0;
  private nextLook = 0;
  private helm = 0;
  private pedal = 0;
  private moves: Arc[] = [];
  private gone = 0;
  private lostAt = 0;
  private backUntil = -1;
  private backFrom = 0;
  private backHelm = 0;
  private jams = 0;
  private lastJam = -99;
  private stallSince = 0;
  private wanted = false;
  private sampleAt = 0;
  private lastX = 0;
  private lastZ = 0;
  private hitAt = Infinity;

  replan() { this.planned = -99; this.planX = 1e9; }
  reverseTo() { return false; }
  passable() { return true; }

  hold(c: Ctx<GroundDef>, _face: number | null) {
    this.why = 'hold';
    c.input.throttle = c.input.steer = 0;
    c.input.brake = true;
    this.wanted = false;
    this.stuckFor = 0;
    this.stallSince = 0;
    this.moves.length = 0;
    this.feel(c, 0);
  }

  go(c: Ctx<GroundDef>, o: GlideOrder, power = 1) {
    const { me, now, input } = c, u = forwardSpeed(me);
    this.power = power;
    this.watch(c);
    if (flatDist(me.pos, o) < o.arrive && now >= this.backUntil) { this.hold(c, null); return; }
    this.wanted = true;
    this.plan(c, o);
    if (this.moves.length) { this.manoeuvre(c, u); return; }
    if (now < this.backUntil) { this.back(c, u); return; }
    this.progress(me);
    if (now >= this.nextLook) { this.nextLook = now + 0.15 + c.rng.next() * 0.04; this.choose(c, o); }
    if (now < this.backUntil) { this.back(c, u); return; }
    this.enter(me);
    this.guide(ride, c.def, this.at, this.way, o);
    const top = c.def.topKmh / 3.6, want = this.halt ? 0 : cmd.want;
    this.round = Math.abs(cmd.helm) > 0.6 ? Math.sign(cmd.helm) : 0;
    input.steer = cmd.helm;
    input.brake = u > want + 0.8 || (this.halt && u > 0.3);
    input.throttle = input.brake || this.halt ? 0 : want > top * 0.96 ? 1 : Math.min(1, want / top + this.uphill(c, u));
    this.why = this.halt ? 'halt' : this.way.aside || this.way.turn || this.way.cap < 1 ? 'dodge' : 'glide';
    this.feel(c, input.steer);
    if (u > 0.7 || (input.throttle < 0.05 && !this.halt)) this.stallSince = 0;
    else if (!this.stallSince) this.stallSince = now;
    else if (now - this.stallSince > (this.halt ? 0.6 : 2.6)) { if (!this.halt) this.hazards.snag(c, 1); this.turnBack(c, o); }
  }

  private uphill({ me: { quat: q }, def }: Ctx<GroundDef>, u: number) { return Math.max(0, (2 * G * (q.y * q.z - q.w * q.x)) / Math.max(0.5, pull(def, u))); }
  private feel(c: Ctx<GroundDef>, steer: number) {
    this.helm = approach(this.helm, steer, (Math.abs(steer) > Math.abs(this.helm) ? 1.6 : 2.4) * c.dt);
    this.pedal = damp(this.pedal, c.input.throttle > 0 ? 1 : 0, 2.4, c.dt);
  }

  private plan(c: Ctx<GroundDef>, o: GlideOrder) {
    const moved = Math.hypot(o.x - this.planX, o.z - this.planZ), age = c.now - this.planned;
    if ((moved < 6 && age < (this.astray ? 2 : 25)) || (moved < 60 && age < 1.5) || !c.board.spendPath()) return;
    const p = c.me.pos, path = c.map.findPath(p.x, p.z, o.x, o.z, p.y, true), end = path.at(-1) ?? p;
    this.retracing = this.trail.length > 0 && Math.hypot(end.x - p.x, end.z - p.z) < POCKET_M && Math.hypot(o.x - p.x, o.z - p.z) > 2 * POCKET_M;
    this.line.lay(c, [{ x: p.x, z: p.z }, ...(this.retracing ? [...this.trail].reverse() : path)], !!o.through);
    this.at = 0;
    this.planX = o.x;
    this.planZ = o.z;
    this.planned = c.now;
    this.astray = false;
  }

  private progress(me: VehicleState) {
    const p = me.pos;
    this.at = this.line.near(p.x, p.z, this.at, 25);
    const x = this.line.xs[this.at], z = this.line.zs[this.at];
    this.astray = x !== undefined && Math.hypot(x - p.x, z - p.z) > 9;
  }

  private enter(me: VehicleState) {
    const yaw = yawOf(me), s = Math.sin(yaw), k = Math.cos(yaw);
    ride.x = me.pos.x; ride.z = me.pos.z; ride.y = me.pos.y; ride.yaw = yaw;
    ride.u = me.vel.x * s + me.vel.z * k;
    ride.side = me.vel.x * k - me.vel.z * s;
    ride.w = me.angVel.y;
    ride.helm = this.helm;
    ride.pedal = this.pedal;
  }

  private guide(r: Ride, def: GroundDef, at: number, way: Way, o: GlideOrder) {
    const n = this.line.xs.length, u = Math.max(0, r.u), L = 6 + u * 1.15;
    let i = Math.min(n - 1, at + Math.round(L / GAP));
    if (n === 0) i = -1;
    let x = i < 0 ? o.x : this.line.xs[i], z = i < 0 ? o.z : this.line.zs[i];
    if (way.aside && i > 0) {
      const j = Math.max(0, i - 2), dx = x - this.line.xs[j], dz = z - this.line.zs[j], l = Math.hypot(dx, dz) || 1;
      x += (dz / l) * way.aside;
      z -= (dx / l) * way.aside;
    }
    const reach = Math.max(3, Math.hypot(x - r.x, z - r.z)), slip = u > 1.5 ? Math.atan2(r.side, u) : 0, err = wrapPi(Math.atan2(x - r.x, z - r.z) - r.yaw - 0.6 * slip);
    const back = Math.abs(err) > 1.4, bend = way.turn ? way.turn / RADIUS : back ? (Math.abs(err) > 2.3 && this.round ? this.round : Math.sign(err)) / RADIUS : clamp((2 * Math.sin(err)) / reach, -1 / RADIUS, 1 / RADIUS);
    const spec = groundSpec(def), hold = this.grip, most = def.skis ? Math.min(1 / RADIUS, (this.on as Snowcraft).bite / Math.max(1, u * u)) : Math.min(1 / spec.minRadius, (spec.lateral * this.on.grip) / 0.78 / Math.max(1, u * u));
    cmd.helm = clamp(bend / most - (r.w - u * bend) * 0.5, -1, 1);
    cmd.want = Math.min((n ? this.line.vs[at] : def.topKmh / 3.6) * way.cap, o.speed * (def.topKmh / 3.6), Math.sqrt(hold / Math.max(1e-4, Math.abs(bend))));
  }
  private on: Surface = surfaceOf('snow');
  private grip = 2;

  private step(r: Ride, c: Ctx<GroundDef>, helm: number, want: number, ahead: boolean) {
    const { def, map } = c, spec = groundSpec(def), on = this.on, u = Math.abs(r.u);
    r.helm = approach(r.helm, helm, (Math.abs(helm) > Math.abs(r.helm) ? 1.6 : 2.4) * H);
    const rate = def.skis ? skiTurn(on as Snowcraft, r.helm, r.u, r.side) : r.u * r.helm * Math.min(1 / spec.minRadius, (spec.lateral * on.grip) / 0.78 / Math.max(u * u, 1));
    r.w = damp(r.w, rate, def.skis ? 4 : 7, H);
    const s0 = Math.sin(r.yaw), c0 = Math.cos(r.yaw), vx = s0 * r.u + c0 * r.side, vz = c0 * r.u - s0 * r.side;
    r.yaw += r.w * H;
    const s = Math.sin(r.yaw), k = Math.cos(r.yaw);
    let f = vx * s + vz * k, side = vx * k - vz * s;
    const arm = ahead ? 2 : -2.8, hy = map.height(r.x, r.z, r.y + 1.5), fy = map.height(r.x + s * arm, r.z + k * arm, r.y + 1.5), rise = (fy - hy) / arm;
    const brake = ahead && r.u > want + 0.8;
    r.pedal = damp(r.pedal, ahead ? (brake ? 0 : clamp((want * 1.03 - u) / Math.max(0.07, want * 0.08), 0, 1)) : 1, 2.4, H);
    const roll = (def.skis ? on.roll + on.rollV * u : tyreRoll(on, u) ) * G + airDrag(def, u);
    if (ahead) f += pull(def, r.u) * this.power * r.pedal * H; else f -= Math.min(0.7 + roll + Math.max(0, -G * rise), 6) * r.pedal * H * (r.u > -def.reverseKmh / 3.6 ? 1 : 0);
    f -= G * rise * H;
    f = approach(f, 0, Math.min(on.grip * G, roll + (brake ? spec.brake + Math.max(0, -G * rise) : 0)) * H);
    side = approach(side, 0, (def.skis ? skiHold(on as Snowcraft, 1, Math.hypot(f, side), on.grip * G) : on.grip * G) * H);
    r.u = f; r.side = side;
    r.x += (s * f + k * side) * H;
    r.z += (k * f - s * side) * H;
    r.y = map.height(r.x, r.z, hy + 1.5);
    const wide = this.hazards.half + this.berth, ax = r.x + s * arm * 0.7, az = r.z + k * arm * 0.7, tilt = Math.max(Math.abs(map.height(ax + k * wide, az - s * wide, r.y + 1.5) - r.y), Math.abs(map.height(ax - k * wide, az + s * wide, r.y + 1.5) - r.y)) - Math.abs(rise * arm) * 0.7;
    return Math.max(Math.abs(rise), tilt > DROP_M ? 9 : 0, Math.abs(r.y - hy) / Math.max(0.6, Math.hypot(f, side) * H));
  }
  private power = 1;

  private berth = 0.9;

  private trial(c: Ctx<GroundDef>, way: Way, o: GlideOrder, span: number) {
    const { map, me } = c, lim = map.groundHalf * 0.985, half = c.def.dims[2] / 2 - this.hazards.half, wet = me.pos.y < map.waterLevel - 0.3;
    this.enter(me);
    this.hazards.bumps = 0;
    this.hitAt = Infinity;
    this.bogged = false;
    let at = this.at, slow = 0;
    for (let t = H; t <= span; t += H) {
      at = this.line.near(ride.x, ride.z, at, 10);
      this.guide(ride, c.def, at, way, o);
      const steep = this.step(ride, c, cmd.helm, cmd.want, true);
      if (ride.u < 0.4 && cmd.want > 1 && t > 1.6) slow += H;
      if (steep > STEEP || slow > 0.7 || (!wet && ride.y < map.waterLevel - 0.35) || Math.max(Math.abs(ride.x), Math.abs(ride.z)) > lim || this.hazards.gapTo(ride, half, t, false) <= 0) { this.hitAt = t; this.bogged = slow > 0.7; break; }
    }
    const left = this.line.xs.length ? Math.hypot(this.line.xs[Math.min(this.line.xs.length - 1, at + 6)] - ride.x, this.line.zs[Math.min(this.line.zs.length - 1, at + 6)] - ride.z) : 0;
    return Math.abs(way.aside) * 0.09 + Math.abs(way.aside - this.way.aside) * 0.04 + (1 - way.cap) * 1.4 + this.hazards.bumps * 0.6 + (this.hitAt < Infinity ? 14 + (span - this.hitAt) * 5 : 0) - (at - this.at) * GAP * 0.05 + left * 0.03;
  }

  private look(c: Ctx<GroundDef>, reach: number) {
    const { me, map, def } = c, spec = groundSpec(def), s = Math.sin(yawOf(me)), k = Math.cos(yawOf(me));
    this.on = under(c, me.pos.x, me.pos.z, me.pos.y);
    this.grip = holdOf(def, spec, this.on);
    this.hazards.look(c, reach);
    this.hazards.margin = this.stuckFor > 6 ? 0.05 : MARGIN;
    this.enter(me);
    this.hazards.gapTo(ride, def.dims[2] / 2 - this.hazards.half, 0, true);
    const wide = this.hazards.half + 0.9, y = me.pos.y;
    this.berth = Math.abs(map.height(me.pos.x + k * wide, me.pos.z - s * wide, y + 1.5) - y) > DROP_M || Math.abs(map.height(me.pos.x - k * wide, me.pos.z + s * wide, y + 1.5) - y) > DROP_M ? 0.1 : 0.9;
  }

  private choose(c: Ctx<GroundDef>, o: GlideOrder) {
    const u = Math.max(0, forwardSpeed(c.me)), stop = u / stopOf(c.def, groundSpec(c.def), this.on), span = clamp(stop + 1.6, 2.6, 6.5);
    this.look(c, clamp(u * span * 0.9 + 8, 18, 95));
    const plain: Way = { aside: 0, cap: 1, turn: 0 };
    let best = this.trial(c, plain, o, span), pick = plain, hit = this.hitAt;
    if (hit < Infinity || this.hazards.bumps) {
      const off = Math.abs(wrapPi((this.line.xs.length ? headingTo(c.me.pos, { x: this.line.xs[Math.min(this.line.xs.length - 1, this.at + 4)], z: this.line.zs[Math.min(this.line.zs.length - 1, this.at + 4)] }) : headingTo(c.me.pos, o)) - yawOf(c.me)));
      const ways: Way[] = ASIDE.flatMap((aside) => (aside ? [{ aside, cap: 1, turn: 0 }, { aside, cap: 0.45, turn: 0 }] : [{ aside, cap: 0.45, turn: 0 }]));
      if (off > 0.9) ways.push({ aside: 0, cap: 0.3, turn: 1 }, { aside: 0, cap: 0.3, turn: -1 });
      for (const w of ways) {
        const cost = this.trial(c, w, o, span);
        if (cost < best) { best = cost; pick = w; hit = this.hitAt; }
      }
    }
    this.way = pick;
    this.halt = hit < stop + 0.7;
  }

  private turnBack(c: Ctx<GroundDef>, o: GlideOrder) {
    const { me, now } = c;
    this.stallSince = 0;
    this.jams = now - this.lastJam < 30 ? this.jams + 1 : 0;
    this.lastJam = now;
    if (this.stuckFor > 6) this.hazards.forget();
    this.look(c, 26);
    this.trial(c, { aside: 0, cap: 1, turn: 0 }, o, 4);
    if (!this.bogged && this.plot(c)) return;
    const goal = this.line.xs.length ? { x: this.line.xs[Math.min(this.line.xs.length - 1, this.at + 5)], z: this.line.zs[Math.min(this.line.zs.length - 1, this.at + 5)] } : o, aim = headingTo(me.pos, goal);
    let best = 1e9;
    for (const helm of [0, 1, -1]) {
      const [t, yaw] = this.reverse(c, helm, 7), cost = Math.abs(wrapPi(aim - yaw)) * 1.2 + (7 - t) * 1.3 + (this.jams > 1 ? c.rng.next() * this.jams * 1.5 : 0);
      if (cost < best) { best = cost; this.backHelm = helm; this.backUntil = now + Math.max(1.6, t - 0.4); }
    }
    this.backFrom = now;
    if (this.jams % 3 === 2) this.replan();
  }
  private plot(c: Ctx<GroundDef>) {
    const n = this.line.xs.length, { map, me } = c;
    if (n < 3) return false;
    const i = Math.min(n - 1, this.at + 7), j = Math.max(0, i - 2), to = { x: this.line.xs[i], z: this.line.zs[i], yaw: Math.atan2(this.line.xs[i] - this.line.xs[j], this.line.zs[i] - this.line.zs[j]) };
    const half = c.def.dims[2] / 2 - this.hazards.half, probe: Ride = { ...ride }, y0 = me.pos.y;
    const margin = this.hazards.margin;
    this.hazards.margin = Math.min(margin, 0.15);
    const free = (x: number, z: number, yaw: number) => {
      probe.x = x; probe.z = z; probe.yaw = yaw;
      const y = map.height(x, z, y0 + 2.5), s = Math.sin(yaw), k = Math.cos(yaw);
      for (const [f, side] of [[2, 1], [2, -1], [-2, 1], [-2, -1]] as const) if (Math.abs(map.height(x + s * f + k * side, z + k * f - s * side, y + 1.5) - y) > 0.8) return false;
      return this.hazards.gapTo(probe, half, 0, false) > 0;
    };
    this.enter(me);
    const found = shunt({ x: ride.x, z: ride.z, yaw: ride.yaw }, to, RADIUS + 0.5, free);
    this.hazards.margin = margin;
    if (!found?.length) return false;
    this.moves = found;
    this.gone = 0;
    this.lostAt = c.now + 5;
    return true;
  }
  private manoeuvre(c: Ctx<GroundDef>, u: number) {
    const { input, now } = c, arc = this.moves[0], turns = this.moves.findIndex((m) => m.dir !== arc.dir), left = (turns < 0 ? this.moves.length + 1 : turns) * ARC - this.gone;
    this.gone += Math.max(0, u * arc.dir) * c.dt;
    this.why = 'shunt';
    const stop = u * arc.dir > 0.3 && (u * u) / (2 * stopOf(c.def, groundSpec(c.def), this.on)) > left - 0.3;
    input.steer = this.moves[Math.min(this.moves.length - 1, u * arc.dir > 1 && ARC - this.gone < 0.8 && turns !== 1 ? 1 : 0)].helm;
    input.brake = u * arc.dir < -0.4 || stop || u * arc.dir > 2.4;
    input.throttle = input.brake ? 0 : arc.dir > 0 ? Math.min(1, 0.16 + this.uphill(c, u)) : -1;
    this.feel(c, input.steer);
    if (Math.abs(u) > 0.35) this.lostAt = now + 3.5;
    if (this.gone >= ARC - 0.05 || (stop && left < 0.5)) { this.gone = Math.max(0, this.gone - ARC); this.moves.shift(); }
    if (now > this.lostAt) { this.hazards.snag(c, arc.dir); this.moves.length = 0; this.replan(); }
    if (!this.moves.length) { this.at = this.line.near(c.me.pos.x, c.me.pos.z, this.at, 25); this.way = { aside: 0, cap: 1, turn: 0 }; this.nextLook = now; this.stallSince = 0; }
  }
  private reverse(c: Ctx<GroundDef>, helm: number, span: number): [number, number] {
    const half = c.def.dims[2] / 2 - this.hazards.half;
    this.enter(c.me);
    this.hazards.bumps = 0;
    for (let t = H; t <= span; t += H) {
      const steep = this.step(ride, c, helm, 0, false);
      if (steep > STEEP || this.hazards.gapTo(ride, half, t, false) <= 0) return [t, ride.yaw];
    }
    return [span, ride.yaw];
  }
  private back(c: Ctx<GroundDef>, u: number) {
    const { input, now } = c;
    this.why = 'back';
    input.steer = this.backHelm;
    input.brake = u > 0.6;
    input.throttle = input.brake ? 0 : -1;
    this.feel(c, input.steer);
    if (now - this.backFrom < 1.8 || now < this.nextLook) return;
    if (Math.abs(u) < 0.2) { this.hazards.snag(c, -1); this.backUntil = now; }
    else if (now - this.backFrom < 1.8 + 1.4 * Math.min(4, this.jams)) return;
    this.nextLook = now + 0.4;
    this.look(c, 24);
    this.at = this.line.near(c.me.pos.x, c.me.pos.z, Math.max(0, this.at - 12), 40);
    const to = { x: this.planX, z: this.planZ, speed: 1, arrive: 0 };
    for (const w of [{ aside: 0, cap: 1, turn: 0 }, { aside: 3, cap: 0.5, turn: 0 }, { aside: -3, cap: 0.5, turn: 0 }]) {
      this.trial(c, w, to, 5);
      if (this.hitAt < Infinity) continue;
      this.backUntil = now;
      this.way = w;
      this.halt = false;
      return;
    }
  }

  private mark(p: { x: number; z: number }) {
    const { trail } = this, off = () => { const q = trail.at(-1); return q ? Math.hypot(q.x - p.x, q.z - p.z) : 99; };
    if (this.retracing) while (off() < 5) trail.pop();
    else if (off() > 3 && trail.push({ x: p.x, z: p.z }) > 40) trail.shift();
  }
  private watch(c: Ctx<GroundDef>) {
    const { me, now } = c;
    if (now < this.sampleAt) return;
    const gap = Math.min(2, now - this.sampleAt + 1), moved = Math.hypot(me.pos.x - this.lastX, me.pos.z - this.lastZ);
    this.sampleAt = now + 1;
    this.lastX = me.pos.x;
    this.lastZ = me.pos.z;
    this.mark(me.pos);
    this.stuckFor = !this.wanted || moved > 0.6 ? 0 : this.stuckFor + gap;
  }
}
