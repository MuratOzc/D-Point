import { Vector3 } from 'three';
import { clamp, lerp, wrapPi } from '../../core/math.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import { FOLIAGE_CONCEALMENT } from '../../content/looks.ts';
import { dustAt, sightRange, thermalRange } from '../../world/weather.ts';
import { smokeBlocks } from '../match/smoke.ts';
import { foe } from './board.ts';
import { flatDist, headingTo, yawOf, type Ctx } from './context.ts';

export interface Contact {
  id: number;
  v: VehicleState;
  air: boolean;
  seen: boolean;
  topOnly: boolean;
  detect: number;
  since: number;
  seenAt: number;
  checkedAt: number;
  nextCheck: number;
  /** Last known position and velocity. Never read `v.pos` while `seen` is false. */
  pos: Vector3;
  vel: Vector3;
  shotMeAt: number;
}
const eye = new Vector3(), top = new Vector3(), mid = new Vector3();
const MEMORY_S = 45;

export function eyePoint(v: VehicleState, height: number, out: Vector3): Vector3 {
  return out.set(0, height, 0).applyQuaternion(v.quat).add(v.pos);
}

export class Senses {
  readonly contacts = new Map<number, Contact>();
  hitAt = -99;
  hitBy = -1;
  private hp = -1;
  private scanAt = 0;

  update(c: Ctx) {
    const { me, board, now } = c;
    this.feelHits(c);
    if (now < this.scanAt) {
      this.track(c);
      return;
    }
    this.scanAt = now + 0.12 + c.rng.next() * 0.04;
    const enemy = foe(me.team), inAir = c.def.kind === 'air';
    for (const v of board.ground[enemy]) this.consider(c, v, false);
    for (const v of board.air[enemy]) this.consider(c, v, true);
    let due: Contact | null = null, second: Contact | null = null;
    for (const k of this.contacts.values()) {
      if (!k.v.alive || (!k.seen && now - k.seenAt > MEMORY_S && now - k.checkedAt > 6)) { this.contacts.delete(k.id); continue; }
      if (now < k.nextCheck) continue;
      if (!due || k.nextCheck < due.nextCheck) { second = due; due = k; } else if (!second || k.nextCheck < second.nextCheck) second = k;
    }
    eyePoint(me, inAir ? 0.8 : c.def.dims[1] * 0.92, eye);
    if (due && board.spendRay()) this.look(c, due);
    if (second && board.spendRay()) this.look(c, second);
    this.track(c);
  }

  private track(c: Ctx) {
    for (const k of this.contacts.values()) if (k.seen) { k.pos.copy(k.v.pos); k.vel.copy(k.v.vel); k.seenAt = c.now; }
  }

  private consider(c: Ctx, v: VehicleState, air: boolean) {
    if (this.contacts.has(v.id) || v.invulnerableUntil > c.now) return;
    const reach = reachOf(c, air);
    if (flatDist(c.me.pos, v.pos) > reach) return;
    this.contacts.set(v.id, {
      id: v.id, v, air, seen: false, topOnly: false, detect: 0, since: 0, seenAt: -99, checkedAt: c.now, nextCheck: c.now + c.rng.next() * 0.5,
      pos: new Vector3(), vel: new Vector3(), shotMeAt: -99,
    });
  }

  private look(c: Ctx, k: Contact) {
    const { me, board, now, def } = c, t = k.v, td = getDef(t.defId);
    const inAir = def.kind === 'air', step = Math.min(1.2, now - k.checkedAt);
    k.checkedAt = now;
    const dist = eye.distanceTo(t.pos), reach = reachOf(c, k.air);
    const urgent = k.seen || k.detect > 0.05 || dist < 500;
    k.nextCheck = now + (urgent ? 0.28 : dist < 1400 ? 0.6 : 1) + c.rng.next() * 0.12;
    const shot = board.shots.get(t.id), still = t.vel.length() < 2.8 && !t.fire && !(shot && now - shot.t < 4), hide = still ? FOLIAGE_CONCEALMENT[t.look?.foliage ?? 0] : 1;
    if (dist > reach * hide) { this.lose(k); return; }

    const loud = shot && now - shot.t < 2.2 ? shot.loud : 0;
    eyePoint(t, td.dims[1] * (k.air ? 0.5 : 0.93), top);
    let clear = !smokeBlocks(c.world, eye, top) && c.map.visible(eye, top, c.world.destroyed);
    if (clear && !k.air) {
      eyePoint(t, td.dims[1] * 0.42, mid);
      k.topOnly = !c.map.visible(eye, mid, c.world.destroyed);
      board.rays--;
    }
    if (clear && dist > 40 && this.wreckBlocks(c, top)) clear = false;
    if (!clear) {
      this.lose(k);
      if (loud && dist < 1500 * loud && now - k.seenAt > 3) {
        const err = dist * 0.09;
        k.pos.set(shot!.x + c.rng.gauss() * err, shot!.y, shot!.z + c.rng.gauss() * err);
        k.vel.set(0, 0, 0);
        k.seenAt = now - 4;
      }
      return;
    }
    const gaze = yawOf(me) + (def.kind === 'ground' ? me.turretYaw : 0), off = Math.abs(wrapPi(headingTo(me.pos, t.pos) - gaze));
    const cone = off < 0.7 ? 1 : off < 1.6 ? 0.4 : inAir ? lerp(0.06, 0.3, c.skill.craft) : 0.16;
    const ref = (k.air ? 1700 : def.kind === 'air' ? 900 : def.era === 'modern' ? 1050 : 620) * hide;
    const motion = 0.7 + Math.min(1.6, t.vel.length() / 6), size = clamp((td.dims[0] * td.dims[1]) / 8, 0.5, 1.6) * (k.topOnly ? 0.5 : 1);
    const known = now < Math.max(t.spottedUntil, t.loudUntil ?? 0) || now - (board.spotted[me.team].get(t.id) ?? -99) < 5;
    const rate = 0.9 * c.skill.detect * Math.pow(ref / Math.max(60, dist), 1.6) * (k.air ? 1.5 : motion * size) * Math.max(cone, loud ? 0.7 : 0) * (known ? 2.5 : 1) * (1 + loud * 3) * Math.exp((-2.8 * dist) / haze(c));
    k.detect = Math.min(1, k.detect + rate * step);
    if (k.detect < 1) return;
    if (!k.seen) { k.seen = true; k.since = now - k.seenAt < 8 && k.since ? k.since : now; }
    board.spotted[me.team].set(t.id, now);
  }

  private lose(k: Contact) {
    k.seen = false;
    k.detect = Math.max(0, k.detect - 0.25);
  }

  private wreckBlocks(c: Ctx, target: Vector3) {
    if (c.def.kind === 'air') return false;
    const dx = target.x - eye.x, dy = target.y - eye.y, dz = target.z - eye.z, l2 = dx * dx + dz * dz;
    for (const w of c.board.wrecks) {
      const t = ((w.pos.x - eye.x) * dx + (w.pos.z - eye.z) * dz) / l2;
      if (t < 0.02 || t > 0.98) continue;
      if (Math.hypot(eye.x + dx * t - w.pos.x, eye.z + dz * t - w.pos.z) < 1.7 && eye.y + dy * t < w.pos.y + 2.1) return true;
    }
    return false;
  }

  private feelHits(c: Ctx) {
    let hp = 0;
    for (const p of c.me.crew) hp += Math.max(0, p.hp / p.max);
    for (const p of c.me.modules) hp += Math.max(0, p.hp / p.max);
    const under = c.board.fireOn.get(c.me.id);
    if (this.hp >= 0 && hp < this.hp - 0.02) {
      this.hitAt = c.now;
      this.hitBy = under && c.now - under.t < 5 ? under.by : -1;
    }
    this.hp = hp;
    if (under && c.now - under.t < 0.1) {
      const k = this.contacts.get(under.by);
      if (k) k.shotMeAt = c.now;
    }
  }
  underFire(c: Ctx) {
    const u = c.board.fireOn.get(c.me.id);
    return c.now - this.hitAt < 6 || (!!u && c.now - u.t < 4);
  }
}
const haze = (c: Ctx) => (c.def.era === 'modern' ? thermalRange : sightRange)(c.world.weather, dustAt(c.world.weatherPlan, c.world.weather, c.me.pos.x, c.me.pos.z));
const reachOf = (c: Ctx, air: boolean) => Math.min(air ? 5200 : c.def.kind === 'air' ? 4200 : c.def.era === 'modern' ? 2900 : 1900, 0.8 * haze(c));
