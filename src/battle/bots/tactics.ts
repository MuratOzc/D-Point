import { Vector3 } from 'three';
import { clamp, wrapPi } from '../../core/math.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import { getDef } from '../../content/index.ts';
import { flatDist, headingTo, yawOf, type Ctx } from './context.ts';
import type { Driver } from './driver.ts';
import type { Contact } from './senses.ts';
import type { Pt } from './ways.ts';

export type Trick = 'round' | 'push' | 'ambush' | 'shift' | 'cross';
export interface Scene {
  driver: Driver;
  contacts: ReadonlyMap<number, Contact>;
  target: Contact | null;
  kill: number;
  shots: number;
  reload: number;
  danger: boolean;
  hit: boolean;
  arc: number;
  urgent: boolean;
  holding: boolean;
}

const eye = new Vector3(), at = new Vector3();
const SIDE = 1.05, KNOWN_S = 25, TRIES = 18, REST_S: Record<Trick, number> = { round: 32, push: 6, ambush: 22, shift: 18, cross: 25 };

const drill = (c: Ctx) => clamp(c.skill.craft ** 2 * 1.6, 0, 1);

export class Tactics {
  trick: Trick | null = null;
  bare = false;
  private foe = -1;
  private path: Pt[] = [];
  private until = 0;
  private thinkAt = 0;
  private from: Pt = { x: 0, z: 0 };
  private fired = 0;
  private readonly rest = new Map<Trick, number>();
  private readonly refused = new Map<number, number>();

  move(c: Ctx<GroundDef>, s: Scene) {
    const { now, skill, me } = c;
    this.bare = s.danger && s.hit && !this.trick && (s.reload > 4 || s.kill < 0.08);
    if (s.shots < this.fired || flatDist(this.from, me.pos) > 25) { this.fired = s.shots; this.from = { x: me.pos.x, z: me.pos.z }; }
    if (this.trick && this.over(c, s)) this.stop(now);
    if (!this.trick && now >= this.thinkAt && skill.craft > 0.15) {
      this.thinkAt = now + 0.5 + c.rng.next() * 0.4;
      this.look(c, s);
    }
    return this.trick !== null && this.play(c, s);
  }
  private stop(now: number) { if (this.trick) this.rest.set(this.trick, now + REST_S[this.trick]); this.trick = null; this.path = []; }
  private start(c: Ctx, trick: Trick, k: Contact, path: Pt[], seconds: number) { this.trick = trick; this.foe = k.id; this.path = path; this.until = c.now + seconds; }
  private rested(t: Trick, now: number) { return now >= (this.rest.get(t) ?? 0); }

  private over(c: Ctx<GroundDef>, s: Scene) {
    const { now, me } = c, k = s.contacts.get(this.foe);
    if (now > this.until || !k?.v.alive) return true;
    const near = [...s.contacts.values()].some((o) => o !== k && o.seen && !o.air && flatDist(o.pos, me.pos) < 260 && now - o.shotMeAt < 4);
    if (this.trick === 'ambush') return k.seen || near || s.hit || s.urgent;
    if (this.trick === 'shift') return !this.path.length;
    if (this.trick === 'push') return !k.seen || !this.path.length || near;
    if (this.trick === 'cross') return near || !this.path.length || now - k.seenAt > 10;
    if (near || (now - k.shotMeAt < 2 && !this.beside(c, k)) || now - k.seenAt > KNOWN_S) return true;
    return !this.path.length || (k.seen && this.beside(c, k) && flatDist(k.pos, me.pos) < 380 && s.reload < 2.5);
  }
  private beside(c: Ctx, k: Contact) { return Math.abs(wrapPi(headingTo(k.pos, c.me.pos) - yawOf(k.v))) > SIDE; }

  private look(c: Ctx<GroundDef>, s: Scene) {
    const { now, me, nature } = c, k = s.target;
    if (k?.seen && !k.air) {
      const dist = flatDist(k.pos, me.pos), shot = c.board.shots.get(k.id), loads = shot ? getDef(k.v.defId).weapons[0].reloadS - (now - shot.t) : 0;
      if (!s.arc && this.rested('push', now) && shot && now - shot.t < 2.5 && loads > 3 && dist > 45 && dist < 180 + nature.daring * 220 && (s.kill < 0.35 || s.reload > 1.5) && !this.beside(c, k) && this.dares(c, k, 0.35 + nature.daring * 0.65)) {
        const p = this.beyond(c, k, clamp(dist * 0.55, 30, 110));
        if (p) { this.start(c, 'push', k, [p], loads); return; }
      }
      if (!s.arc && this.rested('shift', now) && s.shots - this.fired >= (nature.patience > 0.6 ? 1 : 2) && s.reload > 1.8 && (now - k.shotMeAt < 9 || s.hit) && c.rng.chance(drill(c) * (0.45 + nature.cunning * 0.4))) {
        const p = this.peek(c, k, 32, 85);
        if (p) { this.start(c, 'shift', k, [p], 16); return; }
      }
    }
    if (s.urgent) return;
    if (k?.seen && !k.air && !s.arc && this.rested('cross', now) && now - k.shotMeAt > 5 && s.reload > 1) {
      const mate = c.board.ground[me.team].find((v) => v !== me && c.board.aims.get(v.id) === k.id && Math.abs(wrapPi(headingTo(k.pos, v.pos) - headingTo(k.pos, me.pos))) < 0.7), path = mate && flatDist(k.pos, me.pos) > 90 && this.dares(c, k, 0.25 + nature.loyal * 0.6) ? this.behind(c, k, headingTo(k.pos, mate.pos)) : null;
      if (path) { this.start(c, 'cross', k, path, 30); return; }
    }
    if (!s.arc && (s.holding || !k?.seen) && this.rested('round', now)) for (const e of s.contacts.values()) {
      const dist = flatDist(e.pos, me.pos);
      if (e.air || now - e.seenAt > 12 || dist < 70 || dist > 420 || now - e.shotMeAt < 7 || (k?.seen && (k !== e || s.kill > 0.12 || this.beside(c, e))) || !this.busy(c, e) || !this.dares(c, e, 0.25 + nature.cunning * 0.75)) continue;
      const path = this.behind(c, e);
      if (path) { this.start(c, 'round', e, path, 50); return; }
    }
    if (this.rested('ambush', now) && !k?.seen && c.rng.chance(0.3 + nature.patience * 0.6)) for (const e of s.contacts.values()) {
      const age = now - e.seenAt, dist = flatDist(e.pos, me.pos);
      if (e.air || e.seen || age < 1 || age > 6 || dist < 40 || dist > 350 || !(s.holding || s.hit || s.reload > 3) || !this.dares(c, e, 0.2 + nature.patience * 0.7)) continue;
      const p = s.arc ? null : this.peek(c, e, 6, 40);
      if (p || s.holding || !c.map.visible(this.eyeAt(c, me.pos, 1.2), at.copy(e.pos).setY(e.pos.y + 2.2), c.world.destroyed)) { this.start(c, 'ambush', e, p ? [p] : [], 4 + nature.patience * 8); return; }
    }
  }
  private dares(c: Ctx, k: Contact, p: number) {
    if ((this.refused.get(k.id) ?? 0) > c.now) return false;
    if (c.rng.chance(p * drill(c))) return true;
    this.refused.set(k.id, c.now + 9);
    return false;
  }
  private busy(c: Ctx, k: Contact) {
    for (const [id, f] of c.board.fireOn) if (f.by === k.id && id !== c.me.id && c.now - f.t < 9) return true;
    if ((c.board.focus.get(k.id) ?? 0) - (c.board.aims.get(c.me.id) === k.id ? 1 : 0) > 0) return true;
    return k.seen && Math.abs(wrapPi(headingTo(k.pos, c.me.pos) - yawOf(k.v) - k.v.turretYaw)) > 0.8;
  }

  private play(c: Ctx<GroundDef>, s: Scene) {
    const { me } = c, k = s.contacts.get(this.foe)!, p = this.path[0];
    if (p && flatDist(p, me.pos) < (this.path.length > 1 ? 30 : 6)) this.path.shift();
    const to = this.path[0];
    if (!to) {
      if (this.trick !== 'ambush') { this.stop(c.now); return false; }
      const off = wrapPi(headingTo(me.pos, k.pos) - yawOf(me));
      s.driver.hold(c, Math.abs(off) > 0.5 || s.arc ? headingTo(me.pos, k.pos) : null);
      return true;
    }
    if (this.trick === 'shift' && flatDist(to, me.pos) < 40 && s.driver.reverseTo(c, to.x, to.z)) return true;
    s.driver.go(c, { ...to, speed: 1, arrive: 5 });
    return true;
  }
  get prey(): number { return this.trick === 'ambush' ? this.foe : -1; }

  private eyeAt(c: Ctx, p: Pt, h: number) { return eye.set(p.x, c.map.height(p.x, p.z) + h, p.z); }
  private stands(c: Ctx<GroundDef>, x: number, z: number) {
    const { map } = c;
    return Math.max(Math.abs(x), Math.abs(z)) < map.groundHalf * 0.95 && map.height(x, z) > map.waterLevel + 0.2 && map.open(x, z, x + 1, z + 1) && !map.queryProps(x, z, c.def.dims[2] * 0.55, []).some((p) => (p.part || p.crushT > c.def.massT) && !p.deck && !c.world.destroyed.has(p.id));
  }
  private beyond(c: Ctx<GroundDef>, k: Contact, r: number): Pt | null {
    const yaw = yawOf(k.v), near = Math.sign(wrapPi(headingTo(k.pos, c.me.pos) - yaw)) || c.nature.hand;
    for (const side of [near, -near]) for (const a of [1.7, 1.3]) {
      const x = k.pos.x + Math.sin(yaw + side * a) * r, z = k.pos.z + Math.cos(yaw + side * a) * r;
      if (this.stands(c, x, z) && c.map.open(c.me.pos.x, c.me.pos.z, x, z)) return { x, z };
    }
    return null;
  }
  private behind(c: Ctx<GroundDef>, k: Contact, mate?: number): Pt[] | null {
    const { me, map, world, board, nature } = c, yaw = mate ?? yawOf(k.v), from = headingTo(k.pos, me.pos), dist = flatDist(k.pos, me.pos), r = clamp(dist * 0.6, 70, 210);
    let best: Pt[] | null = null, top = -1;
    for (const side of [nature.hand, -nature.hand]) for (const a of mate === undefined ? [1.75, 2.4] : [1.2, 1.6]) {
      if (board.rays <= 0) break;
      const goal = yaw + side * a, x = k.pos.x + Math.sin(goal) * r, z = k.pos.z + Math.cos(goal) * r, turn = wrapPi(goal - from), half = from + turn / 2, wide = Math.max(r, dist * 0.85);
      const mid = { x: k.pos.x + Math.sin(half) * wide, z: k.pos.z + Math.cos(half) * wide };
      if (Math.abs(turn) > 2.7 || !this.stands(c, x, z) || !this.stands(c, mid.x, mid.z)) continue;
      at.copy(k.pos).setY(k.pos.y + 2.2);
      board.rays -= 2;
      const s = (map.visible(this.eyeAt(c, { x, z }, 2.1), at, world.destroyed) ? 1 : -0.3) + (map.visible(this.eyeAt(c, mid, 2), at, world.destroyed) ? 0 : 0.8) - Math.abs(turn) * 0.35;
      if (s > top) { top = s; best = [mid, { x, z }]; }
    }
    if (top <= -0.4 || !best || !board.spendPath()) return null;
    const path = map.findPath(me.pos.x, me.pos.z, best[0].x, best[0].z, me.pos.y), first = path.find((p) => flatDist(p, me.pos) > 15) ?? best[0];
    if (Math.abs(wrapPi(headingTo(me.pos, first) - yawOf(me))) > 2) return null;
    let m = 0, last: Pt = me.pos;
    for (const p of path) { m += flatDist(last, p); last = p; }
    return m < flatDist(me.pos, best[0]) * 1.35 + 15 ? best : null;
  }
  private peek(c: Ctx<GroundDef>, k: Contact, near: number, far: number): Pt | null {
    const { me, map, world, board, rng } = c, h = headingTo(me.pos, k.pos);
    let best: Pt | null = null, top = 0.25;
    for (let i = 0; i < TRIES && board.rays > 0; i++) {
      const a = h + (rng.chance(0.5) ? 1 : -1) * rng.range(0.9, 2.3), r = rng.range(near, far), x = me.pos.x + Math.sin(a) * r, z = me.pos.z + Math.cos(a) * r;
      if (!this.stands(c, x, z) || !map.open(me.pos.x, me.pos.z, x, z)) continue;
      at.copy(k.pos).setY(k.pos.y + 2.1);
      board.rays--;
      if (!map.visible(this.eyeAt(c, { x, z }, c.def.dims[1] * 0.92), at, world.destroyed)) continue;
      const s = (map.visible(this.eyeAt(c, { x, z }, 0.9), at, world.destroyed) ? 0.3 : 1) - (r / far) * 0.15 + rng.next() * 0.1;
      if (s > top) { top = s; best = { x, z }; }
    }
    return best;
  }
}
