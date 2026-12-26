import { G, approach, clamp, damp, wrapPi } from '../../core/math.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { MapProp } from '../../world/types.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import { edgesOf, railsOf, type Edges } from '../../world/props/shape.ts';
import { airDrag, pull, skiHold, skiTurn, tyreRoll, underSkis, type Snowcraft } from '../ground/airscrew.ts';
import { groundSpec, surfaceOf, type GroundSpec, type Surface } from '../ground/spec.ts';
import { steersRound } from '../match/structures.ts';
import { flatDist, headingTo, yawOf, type Ctx } from './context.ts';
import { forwardSpeed, type DriveOrder } from './driver.ts';
import { ARC, shunt, type Arc } from './shunt.ts';

export interface GlideOrder extends DriveOrder { through?: boolean; }

const GAP = 2, BEND = 4, H = 0.2, MARGIN = 0.4, RADIUS = 8.5, PUSH_T = 4.4, STEEP = 0.5, DROP_M = 0.85, POCKET_M = 14;
const ASIDE = [0, 2, -2, 4, -4, 7, -7, 11, -11, 16, -16];
const props: MapProp[] = [];

interface Block { e: Edges; x: number; z: number; r: number; from: number; soft: boolean; }
interface Disc { x: number; z: number; vx: number; vz: number; r: number; from: number; }
interface Ride { x: number; z: number; y: number; yaw: number; u: number; side: number; w: number; helm: number; pedal: number; }
interface Way { aside: number; cap: number; turn: number; }
const ride: Ride = { x: 0, z: 0, y: 0, yaw: 0, u: 0, side: 0, w: 0, helm: 0, pedal: 0 };
const cmd = { helm: 0, want: 0 };

export class SledDriver {
  stuckFor = 0;
  why = '';
  private xs: number[] = [];
  private zs: number[] = [];
  private vs: number[] = [];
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
  private readonly blocks: Block[] = [];
  private readonly discs: Disc[] = [];
  private readonly snags: { x: number; z: number; until: number }[] = [];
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
    else if (now - this.stallSince > (this.halt ? 0.6 : 2.6)) { if (!this.halt) this.snag(c, 1); this.turnBack(c, o); }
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
    this.lay(c, [{ x: p.x, z: p.z }, ...(this.retracing ? [...this.trail].reverse() : path)], o);
    this.planX = o.x;
    this.planZ = o.z;
    this.planned = c.now;
    this.astray = false;
  }

  private lay(c: Ctx<GroundDef>, path: { x: number; z: number }[], o: GlideOrder) {
    const xs = [path[0].x], zs = [path[0].z];
    let need = GAP;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i], l = Math.hypot(b.x - a.x, b.z - a.z);
      let d = need;
      for (; d <= l; d += GAP) { xs.push(a.x + ((b.x - a.x) * d) / l); zs.push(a.z + ((b.z - a.z) * d) / l); }
      need = d - l;
    }
    const n = xs.length;
    for (let pass = 0; pass < 3; pass++) for (let i = 1, px = xs[0], pz = zs[0]; i < n - 1; i++) {
      const x = xs[i], z = zs[i];
      xs[i] = (px + 2 * x + xs[i + 1]) / 4;
      zs[i] = (pz + 2 * z + zs[i + 1]) / 4;
      px = x; pz = z;
    }
    const vs = new Array<number>(n), top = c.def.topKmh / 3.6, spec = groundSpec(c.def);
    let y = c.me.pos.y, on = this.under(c, xs[0], zs[0], y);
    const stops = new Array<number>(n);
    for (let i = 0; i < n; i++) {
      y = c.map.height(xs[i], zs[i], y + 1.5);
      if (i % 3 === 0) on = this.under(c, xs[i], zs[i], y);
      const a = Math.max(0, i - BEND), b = Math.min(n - 1, i + BEND);
      const bend = i > 0 && i < n - 1 ? Math.abs(wrapPi(Math.atan2(xs[b] - xs[i], zs[b] - zs[i]) - Math.atan2(xs[i] - xs[a], zs[i] - zs[a]))) / (BEND * GAP) : 0;
      vs[i] = Math.min(top, Math.sqrt(holdOf(c.def, spec, on) / Math.max(1e-4, Math.min(bend, 1 / RADIUS))));
      stops[i] = stopOf(c.def, spec, on);
    }
    vs[n - 1] = Math.min(vs[n - 1], o.through ? top : 1.5);
    for (let i = n - 2; i >= 0; i--) vs[i] = Math.min(vs[i], Math.sqrt(vs[i + 1] ** 2 + 2 * stops[i] * GAP));
    this.xs = xs; this.zs = zs; this.vs = vs;
    this.at = 0;
  }
  private under(c: Ctx<GroundDef>, x: number, z: number, y: number) { const k = c.map.surface(x, z, y); return c.def.skis ? underSkis(k) : surfaceOf(k); }

  private progress(me: VehicleState) {
    const p = me.pos;
    this.at = this.near(p.x, p.z, this.at, 25);
    const x = this.xs[this.at], z = this.zs[this.at];
    this.astray = x !== undefined && Math.hypot(x - p.x, z - p.z) > 9;
  }
  private near(x: number, z: number, from: number, span: number) {
    let best = from, dist = 1e9;
    for (let i = from, end = Math.min(this.xs.length, from + span); i < end; i++) {
      const d = (this.xs[i] - x) ** 2 + (this.zs[i] - z) ** 2;
      if (d < dist) { dist = d; best = i; }
    }
    return best;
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
    const n = this.xs.length, u = Math.max(0, r.u), L = 6 + u * 1.15;
    let i = Math.min(n - 1, at + Math.round(L / GAP));
    if (n === 0) i = -1;
    let x = i < 0 ? o.x : this.xs[i], z = i < 0 ? o.z : this.zs[i];
    if (way.aside && i > 0) {
      const j = Math.max(0, i - 2), dx = x - this.xs[j], dz = z - this.zs[j], l = Math.hypot(dx, dz) || 1;
      x += (dz / l) * way.aside;
      z -= (dx / l) * way.aside;
    }
    const reach = Math.max(3, Math.hypot(x - r.x, z - r.z)), slip = u > 1.5 ? Math.atan2(r.side, u) : 0, err = wrapPi(Math.atan2(x - r.x, z - r.z) - r.yaw - 0.6 * slip);
    const back = Math.abs(err) > 1.4, bend = way.turn ? way.turn / RADIUS : back ? (Math.abs(err) > 2.3 && this.round ? this.round : Math.sign(err)) / RADIUS : clamp((2 * Math.sin(err)) / reach, -1 / RADIUS, 1 / RADIUS);
    const spec = groundSpec(def), hold = this.grip, most = def.skis ? Math.min(1 / RADIUS, (this.on as Snowcraft).bite / Math.max(1, u * u)) : Math.min(1 / spec.minRadius, (spec.lateral * this.on.grip) / 0.78 / Math.max(1, u * u));
    cmd.helm = clamp(bend / most - (r.w - u * bend) * 0.5, -1, 1);
    cmd.want = Math.min((n ? this.vs[at] : def.topKmh / 3.6) * way.cap, o.speed * (def.topKmh / 3.6), Math.sqrt(hold / Math.max(1e-4, Math.abs(bend))));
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
    const wide = this.half + this.berth, ax = r.x + s * arm * 0.7, az = r.z + k * arm * 0.7, tilt = Math.max(Math.abs(map.height(ax + k * wide, az - s * wide, r.y + 1.5) - r.y), Math.abs(map.height(ax - k * wide, az + s * wide, r.y + 1.5) - r.y)) - Math.abs(rise * arm) * 0.7;
    return Math.max(Math.abs(rise), tilt > DROP_M ? 9 : 0, Math.abs(r.y - hy) / Math.max(0.6, Math.hypot(f, side) * H));
  }
  private power = 1;

  private gapTo(r: Ride, half: number, t: number, first: boolean) {
    let worst = 9;
    const s = Math.sin(r.yaw), k = Math.cos(r.yaw);
    for (const b of this.blocks) {
      if (!first && (r.x - b.x) ** 2 + (r.z - b.z) ** 2 > (b.r + half + 2) ** 2) continue;
      let gap = 99;
      for (let q = -1; q <= 1; q++) {
        const x = r.x + s * half * q, z = r.z + k * half * q;
        let out = -99;
        for (let i = 0; i < b.e.length; i += 3) out = Math.max(out, b.e[i] * x + b.e[i + 1] * z - b.e[i + 2]);
        gap = Math.min(gap, out);
      }
      if (first) b.from = gap; else if (gap < Math.min(this.half + this.margin, b.from - 0.04)) { if (b.soft) this.bumps++; else worst = Math.min(worst, 0); }
    }
    for (const d of this.discs) {
      const x = d.x + d.vx * Math.min(t, 1.5), z = d.z + d.vz * Math.min(t, 1.5), gap = Math.min(Math.hypot(r.x + s * half - x, r.z + k * half - z), Math.hypot(r.x - x, r.z - z), Math.hypot(r.x - s * half - x, r.z - k * half - z)) - d.r;
      if (first) d.from = gap; else if (gap < Math.min(this.half + this.margin, d.from - 0.04)) worst = Math.min(worst, 0);
    }
    return worst;
  }
  private half = 1;
  private berth = 0.9;
  private bumps = 0;

  private trial(c: Ctx<GroundDef>, way: Way, o: GlideOrder, span: number) {
    const { map, me } = c, lim = map.groundHalf * 0.985, half = c.def.dims[2] / 2 - this.half, wet = me.pos.y < map.waterLevel - 0.3;
    this.enter(me);
    this.bumps = 0;
    this.hitAt = Infinity;
    this.bogged = false;
    let at = this.at, slow = 0;
    for (let t = H; t <= span; t += H) {
      at = this.near(ride.x, ride.z, at, 10);
      this.guide(ride, c.def, at, way, o);
      const steep = this.step(ride, c, cmd.helm, cmd.want, true);
      if (ride.u < 0.4 && cmd.want > 1 && t > 1.6) slow += H;
      if (steep > STEEP || slow > 0.7 || (!wet && ride.y < map.waterLevel - 0.35) || Math.max(Math.abs(ride.x), Math.abs(ride.z)) > lim || this.gapTo(ride, half, t, false) <= 0) { this.hitAt = t; this.bogged = slow > 0.7; break; }
    }
    const left = this.xs.length ? Math.hypot(this.xs[Math.min(this.xs.length - 1, at + 6)] - ride.x, this.zs[Math.min(this.zs.length - 1, at + 6)] - ride.z) : 0;
    return Math.abs(way.aside) * 0.09 + Math.abs(way.aside - this.way.aside) * 0.04 + (1 - way.cap) * 1.4 + this.bumps * 0.6 + (this.hitAt < Infinity ? 14 + (span - this.hitAt) * 5 : 0) - (at - this.at) * GAP * 0.05 + left * 0.03;
  }

  private look(c: Ctx<GroundDef>, reach: number) {
    const { me, map, def } = c, spec = groundSpec(def), s = Math.sin(yawOf(me)), k = Math.cos(yawOf(me));
    this.on = this.under(c, me.pos.x, me.pos.z, me.pos.y);
    this.grip = holdOf(def, spec, this.on);
    this.half = def.dims[0] / 2;
    this.blocks.length = this.discs.length = 0;
    this.margin = this.stuckFor > 6 ? 0.05 : MARGIN;
    const cx = me.pos.x + s * reach * 0.35, cz = me.pos.z + k * reach * 0.35, round = reach * 0.75 + 5;
    for (const p of map.queryProps(cx, cz, round, props)) {
      if (c.world.destroyed.has(p.id)) continue;
      if (p.deck && Math.abs(p.y + 2 * p.half[1] - me.pos.y) < 3) { for (const { e, x, z, r } of railsOf(p)) if (Math.hypot(x - cx, z - cz) < round + r) this.blocks.push({ e, x, z, r: r + 0.5, from: 0, soft: false }); continue; }
      if (!steersRound(p, me, def) || p.y + 2 * p.half[1] < map.height(p.x, p.z, me.pos.y + 1.5) + 0.3) continue;
      const soft = !p.part && p.crushT <= PUSH_T;
      for (const e of edgesOf(p, p.deck ? map.height(p.x, p.z, -Infinity) : p.y)) this.blocks.push({ e, x: p.x, z: p.z, r: Math.hypot(p.half[0], p.half[2]) + 0.5, from: 0, soft });
    }
    const add = (v: VehicleState) => {
      if (v === me || flatDist(v.pos, me.pos) > reach + 14) return;
      const d = getDef(v.defId), yaw = yawOf(v), arm = d.dims[2] / 2 - d.dims[0] / 2;
      for (const q of [-1, 0, 1]) this.discs.push({ x: v.pos.x + Math.sin(yaw) * arm * q, z: v.pos.z + Math.cos(yaw) * arm * q, vx: v.alive ? v.vel.x : 0, vz: v.alive ? v.vel.z : 0, r: d.dims[0] / 2 + 0.2, from: 0 });
    };
    for (const v of c.board.ground.blue) add(v);
    for (const v of c.board.ground.red) add(v);
    for (const v of c.board.wrecks) add(v);
    for (const q of this.snags) if (q.until > c.now) this.discs.push({ x: q.x, z: q.z, vx: 0, vz: 0, r: 0.8, from: 0 });
    this.enter(me);
    this.gapTo(ride, def.dims[2] / 2 - this.half, 0, true);
    const wide = this.half + 0.9, y = me.pos.y;
    this.berth = Math.abs(map.height(me.pos.x + k * wide, me.pos.z - s * wide, y + 1.5) - y) > DROP_M || Math.abs(map.height(me.pos.x - k * wide, me.pos.z + s * wide, y + 1.5) - y) > DROP_M ? 0.1 : 0.9;
  }

  private choose(c: Ctx<GroundDef>, o: GlideOrder) {
    const u = Math.max(0, forwardSpeed(c.me)), stop = u / stopOf(c.def, groundSpec(c.def), this.on), span = clamp(stop + 1.6, 2.6, 6.5);
    this.look(c, clamp(u * span * 0.9 + 8, 18, 95));
    const plain: Way = { aside: 0, cap: 1, turn: 0 };
    let best = this.trial(c, plain, o, span), pick = plain, hit = this.hitAt;
    if (hit < Infinity || this.bumps) {
      const off = Math.abs(wrapPi((this.xs.length ? headingTo(c.me.pos, { x: this.xs[Math.min(this.xs.length - 1, this.at + 4)], z: this.zs[Math.min(this.zs.length - 1, this.at + 4)] }) : headingTo(c.me.pos, o)) - yawOf(c.me)));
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

  private snag({ me, def, now }: Ctx<GroundDef>, dir: number) {
    const yaw = yawOf(me), arm = dir * (def.dims[2] / 2 + 0.6);
    this.snags.push({ x: me.pos.x + Math.sin(yaw) * arm, z: me.pos.z + Math.cos(yaw) * arm, until: now + 40 });
    if (this.snags.length > 6) this.snags.shift();
  }
  private turnBack(c: Ctx<GroundDef>, o: GlideOrder) {
    const { me, now } = c;
    this.stallSince = 0;
    this.jams = now - this.lastJam < 30 ? this.jams + 1 : 0;
    this.lastJam = now;
    if (this.stuckFor > 6) this.snags.length = 0;
    this.look(c, 26);
    this.trial(c, { aside: 0, cap: 1, turn: 0 }, o, 4);
    if (!this.bogged && this.plot(c)) return;
    const goal = this.xs.length ? { x: this.xs[Math.min(this.xs.length - 1, this.at + 5)], z: this.zs[Math.min(this.zs.length - 1, this.at + 5)] } : o, aim = headingTo(me.pos, goal);
    let best = 1e9;
    for (const helm of [0, 1, -1]) {
      const [t, yaw] = this.reverse(c, helm, 7), cost = Math.abs(wrapPi(aim - yaw)) * 1.2 + (7 - t) * 1.3 + (this.jams > 1 ? c.rng.next() * this.jams * 1.5 : 0);
      if (cost < best) { best = cost; this.backHelm = helm; this.backUntil = now + Math.max(1.6, t - 0.4); }
    }
    this.backFrom = now;
    if (this.jams % 3 === 2) this.replan();
  }
  private plot(c: Ctx<GroundDef>) {
    const n = this.xs.length, { map, me } = c;
    if (n < 3) return false;
    const i = Math.min(n - 1, this.at + 7), j = Math.max(0, i - 2), to = { x: this.xs[i], z: this.zs[i], yaw: Math.atan2(this.xs[i] - this.xs[j], this.zs[i] - this.zs[j]) };
    const half = c.def.dims[2] / 2 - this.half, probe: Ride = { ...ride }, y0 = me.pos.y;
    const margin = this.margin;
    this.margin = Math.min(margin, 0.15);
    const free = (x: number, z: number, yaw: number) => {
      probe.x = x; probe.z = z; probe.yaw = yaw;
      const y = map.height(x, z, y0 + 2.5), s = Math.sin(yaw), k = Math.cos(yaw);
      for (const [f, side] of [[2, 1], [2, -1], [-2, 1], [-2, -1]] as const) if (Math.abs(map.height(x + s * f + k * side, z + k * f - s * side, y + 1.5) - y) > 0.8) return false;
      return this.gapTo(probe, half, 0, false) > 0;
    };
    this.enter(me);
    const found = shunt({ x: ride.x, z: ride.z, yaw: ride.yaw }, to, RADIUS + 0.5, free);
    this.margin = margin;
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
    if (now > this.lostAt) { this.snag(c, arc.dir); this.moves.length = 0; this.replan(); }
    if (!this.moves.length) { this.at = this.near(c.me.pos.x, c.me.pos.z, this.at, 25); this.way = { aside: 0, cap: 1, turn: 0 }; this.nextLook = now; this.stallSince = 0; }
  }
  private margin = MARGIN;
  private reverse(c: Ctx<GroundDef>, helm: number, span: number): [number, number] {
    const half = c.def.dims[2] / 2 - this.half;
    this.enter(c.me);
    this.bumps = 0;
    for (let t = H; t <= span; t += H) {
      const steep = this.step(ride, c, helm, 0, false);
      if (steep > STEEP || this.gapTo(ride, half, t, false) <= 0) return [t, ride.yaw];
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
    if (Math.abs(u) < 0.2) { this.snag(c, -1); this.backUntil = now; }
    else if (now - this.backFrom < 1.8 + 1.4 * Math.min(4, this.jams)) return;
    this.nextLook = now + 0.4;
    this.look(c, 24);
    this.at = this.near(c.me.pos.x, c.me.pos.z, Math.max(0, this.at - 12), 40);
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
const holdOf = (def: GroundDef, spec: GroundSpec, on: Surface) => (def.skis ? (on as Snowcraft).edge * 1.15 : Math.min((spec.lateral * on.grip) / 0.78, on.grip * G) * 0.85);
const stopOf = (_: GroundDef, spec: GroundSpec, on: Surface) => Math.min(on.grip * G, spec.brake + on.roll * G) * 0.75;
