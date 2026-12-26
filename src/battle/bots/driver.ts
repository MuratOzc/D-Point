import { Vector3 } from 'three';
import { clamp, wrapPi } from '../../core/math.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { MapProp } from '../../world/types.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import { groundSpec, surfaceOf } from '../ground/spec.ts';
import { WADE } from '../../world/nav.ts';
import { edgesOf, type Edges } from '../../world/props/shape.ts';
import { steersRound } from '../match/structures.ts';
import { flatDist, headingTo, yawOf, type Ctx } from './context.ts';

const OFFSETS = [0, 0.22, -0.22, 0.45, -0.45, 0.75, -0.75, 1.15, -1.15, 1.6, -1.6, 2.3, -2.3];
const climbAt = (c: Ctx) => surfaceOf(c.map.surface(c.me.pos.x, c.me.pos.z, c.me.pos.y)).grip - 0.1;
const TIPS = 0.7, ROUGH = 1.2, SHORE_M = 6, LEVEL = 0.22;
const props: MapProp[] = [];
const blocks: Edges[] = [];
const halfTrack = (def: GroundDef) => def.dims[0] / 2 + 0.4;
interface Disc { x: number; z: number; r: number; }

export interface DriveOrder { x: number; z: number; speed: number; arrive: number; }

export class Driver {
  private path: { x: number; z: number }[] = [];
  private idx = 0;
  private readonly start = { x: 0, z: 0 };
  private planX = 1e9;
  private planZ = 1e9;
  private planned = -99;
  private heading = 0;
  private free = 50;
  private ahead = 50;
  private nextSteer = 0;
  private readonly discs: Disc[] = [];
  private lane = 0;
  private climb = 0.6;
  private lastX = 0;
  private lastZ = 0;
  private lastYaw = 0;
  private sampleAt = 0;
  private still = 0;
  private backUntil = -1;
  private backSteer = 0;
  private backDir = -1;
  private detourUntil = -1;
  private detour = { x: 0, z: 0 };
  private jams = 0;
  private lastJam = -99;
  private jamX = 1e9;
  private jamZ = 1e9;
  private wanted = false;
  stuckFor = 0;
  why = '';

  constructor(lane: number) { this.lane = lane; }

  replan() { this.planned = -99; this.planX = 1e9; }

  go(c: Ctx<GroundDef>, o: DriveOrder) {
    const { me, now } = c;
    this.watchProgress(c);
    if (now < this.backUntil && this.edgeAhead(c, this.backDir)) this.backUntil = now;
    if (now < this.backUntil) {
      this.wanted = true;
      this.why = 'back';
      c.input.brake = false;
      c.input.throttle = Math.abs(forwardSpeed(me)) > 4 ? 0 : this.backDir;
      c.input.steer = this.backSteer;
      return;
    }
    const goal = now < this.detourUntil ? this.detour : o, dist = flatDist(me.pos, goal);
    if (dist < o.arrive && goal === o) { this.hold(c, null); return; }
    this.plan(c, o);
    if (now >= this.nextSteer) {
      this.nextSteer = now + 0.16 + c.rng.next() * 0.05;
      const aim = goal === o ? this.lookAhead(c, o) : headingTo(me.pos, goal);
      this.chooseHeading(c, aim, dist);
    }
    const yaw = yawOf(me), err = wrapPi(this.heading - yaw), off = Math.abs(err);
    if (off > 1.9 && this.onBridge(c) && this.reverseTo(c, me.pos.x + Math.sin(this.heading) * 20, me.pos.z + Math.cos(this.heading) * 20, 0.6)) return;
    const top = c.def.topKmh / 3.6, sp = forwardSpeed(me);
    let want = Math.min(o.speed * top, Math.sqrt(2 * 3 * Math.max(0.5, this.free - 3)), 2.5 + Math.sqrt(dist * 3.2));
    want *= off > 1 ? (c.def.wheeled ? 0.28 : 0.05) : off > 0.5 ? 0.38 : off > 0.25 ? 0.65 : 1;
    if (c.def.wheeled) want = Math.max(want, 2.6);
    else if (off > 1.2 && sp < 1.5) want = 0;
    this.why = off > 0.25 ? `turn${off > 1 ? 3 : off > 0.5 ? 2 : 1}` : want < o.speed * top * 0.7 ? 'free' : 'cruise';
    const edge = this.edgeAhead(c, 1, 0, !!c.def.wheeled || off < 1.2) || c.def.wheeled && this.arcWet(c, err);
    if (edge && sp < 0.5 && (!c.def.neutralSteer || off < 0.5)) { this.backDir = -1; this.backSteer = -Math.sign(err) * 0.7; this.backUntil = now + 1.4; }
    c.input.steer = clamp(err * 2.4 - me.angVel.y * 0.35, -1, 1) * (c.skill.careless ? 0.5 : 1);
    this.speed(c, edge ? 0 : want, sp);
    if (edge && sp > 0.5) { c.input.throttle = 0; c.input.brake = true; }
    this.wanted = true;
  }

  hold(c: Ctx<GroundDef>, face: number | null) {
    this.why = 'hold';
    const sp = forwardSpeed(c.me);
    c.input.throttle = 0;
    c.input.brake = true;
    c.input.steer = 0;
    this.wanted = false;
    this.still = 0;
    this.stuckFor = 0;
    if (face === null) return;
    const err = wrapPi(face - yawOf(c.me));
    if (Math.abs(err) < 0.05) return;
    if (!c.def.wheeled) {
      c.input.brake = false;
      c.input.throttle = 0;
      const lay = c.def.turret.yawLimit || Math.abs(c.me.turretYaw) > 0.9 ? 1 : clamp((0.55 * c.def.turret.traverseDegS) / c.def.hullTraverseDegS, 0.15, 1);
      c.input.steer = clamp(err * 2 - c.me.angVel.y * 0.4, -lay, lay);
    } else if (Math.abs(err) > 0.35) {
      c.input.brake = false;
      c.input.steer = Math.sign(err);
      this.speed(c, 2.2, sp);
    }
  }

  reverseTo(c: Ctx<GroundDef>, x: number, z: number, speed = 1) {
    this.watchProgress(c);
    const d = Math.hypot(x - c.me.pos.x, z - c.me.pos.z);
    if (d < 3) { this.hold(c, null); return true; }
    const err = wrapPi(headingTo(c.me.pos, { x, z }) + Math.PI - yawOf(c.me));
    if (Math.abs(err) > 1.25 || this.edgeAhead(c, -1)) return false;
    c.input.brake = false;
    c.input.throttle = -clamp(speed, 0.2, 1) * (Math.abs(err) > 0.6 ? 0.6 : 1);
    c.input.steer = clamp(err * 2.2 - c.me.angVel.y * 0.35, -1, 1) * (c.def.wheeled && forwardSpeed(c.me) < 0.3 ? -1 : 1);
    this.wanted = true;
    return true;
  }

  private speed(c: Ctx<GroundDef>, want: number, sp: number) {
    const top = c.def.topKmh / 3.6;
    c.input.brake = sp > want + 3.5;
    c.input.throttle = c.input.brake || (want === 0 && Math.abs(sp) < 1) ? 0 : clamp(want / top + (want - sp) * 0.35, -0.35, 1);
  }

  private plan(c: Ctx<GroundDef>, o: DriveOrder) {
    const moved = Math.hypot(o.x - this.planX, o.z - this.planZ), age = c.now - this.planned;
    if ((moved < 14 && age < 25) || (moved < 60 && age < 2.5) || !c.board.spendPath()) return;
    this.path = c.map.findPath(c.me.pos.x, c.me.pos.z, o.x, o.z, c.me.pos.y);
    this.idx = 0;
    this.start.x = c.me.pos.x;
    this.start.z = c.me.pos.z;
    this.planX = o.x;
    this.planZ = o.z;
    this.planned = c.now;
  }

  private lookAhead(c: Ctx<GroundDef>, o: DriveOrder) {
    const p = c.me.pos, L = 9 + Math.max(0, forwardSpeed(c.me)) * 1.1, path = this.path;
    while (this.idx < path.length - 1) {
      const a = path[this.idx], b = path[this.idx + 1], d = flatDist(p, a);
      const passed = (p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z) > 0;
      if (d < 3 || ((d < 8 || (passed && d < 45)) && c.map.open(p.x, p.z, b.x, b.z))) this.idx++; else break;
    }
    const a = path[this.idx];
    if (!a) return headingTo(p, o);
    let { x, z } = this.along(L - flatDist(p, a)), steep = this.steepest(c, x, z);
    if (steep > LEVEL) {
      const b = path[this.idx - 1] ?? this.start, len = flatDist(a, b) || 1, rest = ((a.x - p.x) * (a.x - b.x) + (a.z - p.z) * (a.z - b.z)) / len;
      for (let l = L; steep > LEVEL && l > 5; l *= 0.7) {
        const k = (rest - l) / len, on = k > 0 ? { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k } : this.along(l - rest), least = this.steepest(c, on.x, on.z);
        if (least < steep * 0.75) { ({ x, z } = on); steep = least; }
      }
    }
    const remaining = flatDist(p, o);
    if (remaining > 70 && !c.map.deckAt?.(x, z, p.y)) {
      const h = headingTo(p, { x, z }), paved = c.map.surface(x, z, p.y) === 'road', climb = climbAt(c);
      for (let k = this.lane; Math.abs(k) > 0.8; k *= 0.5) {
        const ox = x + Math.cos(h) * k, oz = z - Math.sin(h) * k, wide = k + Math.sign(k) * halfTrack(c.def), sx = x + Math.cos(h) * wide, sz = z - Math.sin(h) * wide;
        if (paved ? c.map.surface(sx, sz, p.y) !== 'road' : !this.dry(c, sx, sz) || !this.dry(c, 2 * x - ox, 2 * z - oz) || Math.abs(c.map.height(sx, sz, p.y + 3) - c.map.height(x, z, p.y + 3)) > climb * Math.abs(wide) || this.steepest(c, ox, oz) > Math.max(LEVEL, steep)) continue;
        x = ox;
        z = oz;
        break;
      }
    }
    this.ahead = flatDist(p, { x, z });
    return headingTo(p, { x, z });
  }
  private along(left: number) {
    const { path } = this;
    let { x, z } = path[this.idx];
    for (let i = this.idx; left > 0 && i < path.length - 1; i++) {
      const s = path[i], e = path[i + 1], len = flatDist(s, e) || 1, k = Math.min(1, left / len);
      x = s.x + (e.x - s.x) * k;
      z = s.z + (e.z - s.z) * k;
      left -= len;
    }
    return { x, z };
  }
  private steepest(c: Ctx<GroundDef>, x: number, z: number) {
    const { map, me: { pos: p } } = c, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1, n = Math.ceil(Math.min(d, 40) / 2.5), step = Math.min(d, 40) / n, w = halfTrack(c.def), sx = dx / d, sz = dz / d;
    let worst = 0, prev = p.y;
    for (let i = 1; i <= n; i++) {
      const px = p.x + sx * step * i, pz = p.z + sz * step * i, y = prev + 1.5, h = map.height(px, pz, y);
      worst = Math.max(worst, Math.hypot(i > 1 ? (h - prev) / step : 0, (map.height(px + sz * w, pz - sx * w, y) - map.height(px - sz * w, pz + sx * w, y)) / (2 * w)));
      prev = h;
    }
    return worst;
  }
  private dry(c: Ctx, x: number, z: number) { return c.map.height(x, z, c.me.pos.y) > c.map.waterLevel + 0.3; }

  private gather(c: Ctx<GroundDef>, reach: number): void {
    const { me, map } = c, yaw = this.heading;
    this.climb = climbAt(c);
    blocks.length = 0;
    for (const p of map.queryProps(me.pos.x + Math.sin(yaw) * reach * 0.4, me.pos.z + Math.cos(yaw) * reach * 0.4, reach * 0.8 + 6, props)) {
      if (c.world.destroyed.has(p.id) || !steersRound(p, me, c.def) || p.y + 2 * p.half[1] < map.height(p.x, p.z, me.pos.y + 1.5) + 0.3) continue;
      blocks.push(...edgesOf(p, p.deck ? map.height(p.x, p.z, -Infinity) : p.y));
    }
    this.discs.length = 0;
    const mine = c.def.dims[2] / 2;
    const add = (v: VehicleState) => {
      if (v === me || flatDist(v.pos, me.pos) > reach + 14) return;
      const d = getDef(v.defId), lead = v.alive ? 0.7 : 0;
      this.discs.push({ x: v.pos.x + v.vel.x * lead, z: v.pos.z + v.vel.z * lead, r: d.dims[2] * 0.42 + Math.min(mine, c.def.dims[0] / 2 + 1.1) });
    };
    for (const v of c.board.ground.blue) add(v);
    for (const v of c.board.ground.red) add(v);
    for (const v of c.board.wrecks) add(v);
  }

  private clearance(c: Ctx<GroundDef>, yaw: number, reach: number) {
    const { me } = c, sx = Math.sin(yaw), sz = Math.cos(yaw), half = c.def.dims[0] / 2 + 0.55;
    let best = reach;
    for (const d of this.discs) {
      const rx = d.x - me.pos.x, rz = d.z - me.pos.z, along = rx * sx + rz * sz;
      if (along <= 0) continue;
      const side = Math.abs(rx * sz - rz * sx);
      if (side < d.r) best = Math.min(best, Math.max(0, along - Math.sqrt(d.r * d.r - side * side)));
    }
    for (const e of blocks) {
      let from = -Infinity, to = Infinity, deep = -Infinity, turn = 0;
      for (let i = 0; i < e.length && from <= to; i += 3) {
        const v = e[i] * sx + e[i + 1] * sz, d = e[i + 2] + half - e[i] * me.pos.x - e[i + 1] * me.pos.z;
        if (-d > deep) { deep = -d; turn = v; }
        if (Math.abs(v) < 1e-9) { if (d < 0) to = -Infinity; } else if (v < 0) from = Math.max(from, d / v); else to = Math.min(to, d / v);
      }
      if (deep < 0) { if (turn < 0) best = 0; continue; }
      if (to >= from && to > 0) best = Math.min(best, Math.max(0, from));
    }
    return best;
  }
  passable(c: Ctx, x: number, z: number) {
    const p = c.me.pos, d = Math.hypot(x - p.x, z - p.z), steps = Math.ceil(d / 4), climb = climbAt(c);
    let prev = p.y;
    for (let i = 1; i <= steps; i++) {
      const h = c.map.height(p.x + ((x - p.x) * i) / steps, p.z + ((z - p.z) * i) / steps, prev + 1.5);
      if (Math.abs(h - prev) > (climb * d) / steps) return false;
      prev = h;
    }
    return true;
  }
  private onBridge(c: Ctx<GroundDef>) {
    const { x, y, z } = c.me.pos, long = c.def.dims[2], yaw = yawOf(c.me);
    return [0, long * 0.5 + 1.5].some((d) => {
      const deck = c.map.deckAt?.(x + Math.sin(yaw) * d, z + Math.cos(yaw) * d, y);
      return !!deck && !deck.floe && Math.min(deck.half[0], deck.half[2]) < long;
    });
  }
  private edgeAhead(c: Ctx<GroundDef>, dir: number, turn = 0, wary = true) {
    const { me, map } = c, sp = forwardSpeed(me) * dir, yaw = yawOf(me), wide = turn && groundSpec(c.def).minRadius * Math.sign(turn), to = yaw + turn, sx = Math.sin(to) * dir, sz = Math.cos(to) * dir;
    const x = me.pos.x + wide * (Math.cos(yaw) - Math.cos(to)), z = me.pos.z + wide * (Math.sin(to) - Math.sin(yaw));
    const nose = c.def.dims[2] / 2, stop = turn ? 0 : nose + 2 + Math.max(0, sp) ** 2 / 12, shore = !wary || me.pos.y < map.waterLevel || map.deckAt?.(me.pos.x, me.pos.z, me.pos.y) ? 0 : nose + SHORE_M;
    let prev = me.pos.y, at = 0;
    for (let d = nose + 1; d <= Math.max(stop, shore); d += 2) {
      const h = map.height(x + sx * d, z + sz * d, prev + 1.5);
      if (d <= stop && prev - h > d - at || d <= shore && h < Math.min(map.waterLevel - WADE, me.pos.y - 0.3)) return true;
      prev = h;
      at = d;
    }
    return false;
  }
  private arcWet(c: Ctx<GroundDef>, err: number) {
    for (let a = 0.5; a < Math.abs(err); a += 0.5) if (this.edgeAhead(c, 1, a * Math.sign(err))) return true;
    return false;
  }
  private groundCost(c: Ctx<GroundDef>, yaw: number, far = 25) {
    const { map, me } = c, sx = Math.sin(yaw), sz = Math.cos(yaw), w = halfTrack(c.def), wade = me.pos.y < map.waterLevel ? WADE : 0.5;
    let cost = 0, rough = 0, prev = me.pos.y, at = 0;
    for (const d of [7, 15, 25]) {
      const x = me.pos.x + sx * d, z = me.pos.z + sz * d, h = map.height(x, z, prev + 1.5), grade = Math.abs(h - prev) / (d - at);
      if (h < map.waterLevel - wade) cost += d < 10 ? 6 : 3.5;
      if (grade > 0.36 && (!at || d <= far)) rough += (grade - 0.36) * 9;
      if (grade > this.climb) cost += at ? 2 : 6;
      if (Math.max(Math.abs(x), Math.abs(z)) > map.groundHalf * 0.98) cost += 4;
      const lean = Math.max(Math.abs(h - map.height(x + sz * w, z - sx * w, h + 1.5)), Math.abs(h - map.height(x - sz * w, z + sx * w, h + 1.5))) / w;
      if (lean > 0.37 && (!at || d <= far)) rough += (lean - 0.37) * 6;
      if (lean > TIPS) cost += (lean - TIPS) * 20;
      prev = h;
      at = d;
    }
    return cost + Math.min(ROUGH, rough);
  }
  private chooseHeading(c: Ctx<GroundDef>, aim: number, room: number) {
    if (c.skill.careless) { this.heading = aim; this.free = room; return; }
    const reach = clamp(16 + Math.max(0, forwardSpeed(c.me)) * 2.4, 16, 70), need = Math.min(reach, room + 2), near = Math.min(need, this.ahead);
    this.gather(c, reach);
    let best = 1e9, pick = aim, free = need;
    for (const o of OFFSETS) {
      if (best < Math.abs(o) * 0.8) break;
      const yaw = aim + o, clear = Math.min(need, this.clearance(c, yaw, reach));
      const cost = Math.abs(o) * 0.8 + (1 - Math.min(1, clear / near)) * 3.4 + (clear < 4 && need > 4 ? 3 : 0) + this.groundCost(c, yaw, near) + Math.abs(wrapPi(yaw - this.heading)) * 0.12;
      if (cost < best) { best = cost; pick = yaw; free = clear; }
    }
    this.heading = wrapPi(pick);
    this.free = free;
  }

  private watchProgress(c: Ctx<GroundDef>) {
    const { me, now } = c;
    if (now < this.sampleAt) return;
    const gap = Math.min(2, now - this.sampleAt + 1);
    this.sampleAt = now + 1;
    const yaw = yawOf(me), moved = Math.hypot(me.pos.x - this.lastX, me.pos.z - this.lastZ), turned = Math.abs(wrapPi(yaw - this.lastYaw));
    this.lastX = me.pos.x;
    this.lastZ = me.pos.z;
    this.lastYaw = yaw;
    if (!this.wanted || moved > 0.9) { this.still = 0; this.stuckFor = 0; if (now - this.lastJam > 25) this.jams = 0; return; }
    this.stuckFor += gap;
    if (turned > 0.12 && this.stuckFor < 9) return;
    this.still += gap;
    if (this.still < 2.6 || now < this.backUntil) return;
    this.still = 0;
    this.jams++;
    const again = now - this.lastJam < 25 && Math.hypot(me.pos.x - this.jamX, me.pos.z - this.jamZ) < 2.5;
    this.lastJam = now;
    this.jamX = me.pos.x;
    this.jamZ = me.pos.z;
    this.backUntil = now + 1.5 + c.rng.next() * 1.2 + this.jams * 0.3;
    this.gather(c, 20);
    const room = (a: number) => this.clearance(c, a, 20) - this.groundCost(c, a) * 3, front = room(yaw), rear = room(yaw + Math.PI), nose = f.set(0, 0, 1).applyQuaternion(me.quat).y;
    this.backDir = again ? -this.backDir : Math.abs(nose) > 0.25 ? -Math.sign(nose) : front > rear + 3 ? 1 : rear > front + 3 || this.jams % 2 ? -1 : 1;
    this.backSteer = this.backDir > 0 && !again ? 0 : c.rng.chance(0.5) ? 0.7 : -0.7;
    if (this.jams % 2 === 0) this.takeDetour(c);
    this.replan();
  }
  private takeDetour(c: Ctx<GroundDef>) {
    this.gather(c, 34);
    let best = -1e9;
    for (let i = 0; i < 12; i++) {
      const yaw = (i / 12) * Math.PI * 2 + c.rng.next() * 0.4, score = this.clearance(c, yaw, 34) - this.groundCost(c, yaw) * 8 + c.rng.next() * 10;
      if (score > best) { best = score; this.detour.x = c.me.pos.x + Math.sin(yaw) * 30; this.detour.z = c.me.pos.z + Math.cos(yaw) * 30; }
    }
    this.detourUntil = this.backUntil + 5;
  }
}
const f = new Vector3();
export function forwardSpeed(v: VehicleState): number {
  f.set(0, 0, 1).applyQuaternion(v.quat);
  return v.vel.dot(f);
}
