import { Vector3 } from 'three';
import { DEG, clamp, damp, lerp, smooth, wrapPi } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { MapProp } from '../../world/types.ts';
import type { WeaponDef } from '../../core/types/weapons.ts';
import { getDef } from '../../content/index.ts';
import { predictImpact } from '../ballistics.ts';
import { chinLine } from '../air/chin.ts';
import { power } from '../air/heli.ts';
import { rotorSpec } from '../air/rotor.ts';
import { fitness } from '../damage/index.ts';
import { floorAt } from './airframe.ts';
import { foe } from './board.ts';
import { flatDist, headingTo, yawOf, type CrewTask, type Ctx } from './context.ts';
import { soft } from './gunner.ts';
import { Senses, type Contact } from './senses.ts';

type Mode = 'travel' | 'hide' | 'peek' | 'home';
type Arm = 'gun' | 'atgm' | 'rockets';
interface Post { x: number; z: number; low: number; high: number; score: number; hidden: boolean; }
interface Search { x: number; y: number; z: number; near: number; far: number; tries: number; best: Post | null; }

const fwd = new Vector3(), eye = new Vector3(), mark = new Vector3(), dir = new Vector3(), side = new Vector3(), at = new Vector3(), vel = new Vector3(), UP = new Vector3(0, 1, 0);
const nearby: MapProp[] = [];
const ROOM_M = 13, LOW_M = 9, TRIES = 16, CLIMBS = [15, 26, 40], CLIMB_MS = 13, SINK_MS = 9, CREEP_MS = 7, NEAR_M = 45, CLEAR_M = 14, JINK_M = 9;

export class HeliPilot {
  private readonly senses = new Senses();
  private mode: Mode = 'travel';
  private modeAt = 0;
  private target: Contact | null = null;
  private targetAt = 0;
  private post: Post | null = null;
  private search: Search | null = null;
  private lastPost = { x: 1e9, z: 1e9 };
  private peeks = 0;
  private wait = 0;
  private pad: { x: number; z: number } | null = null;
  private site = 0;
  private siteAt = 0;
  private laidAt = 0;
  private firedAt = -99;
  private burstUntil = 0;
  private restUntil = 0;
  private alarmAt = -1;
  private flareAt = 0;
  private swing = 1;
  private swingAt = 0;
  private quietAt = 0;
  private rising = false;
  private fit = 1;
  private engines = 1;
  private fitAt = 0;
  private readonly err = { x: 0, y: 0, gx: 0, gy: 0, at: 0 };

  constructor(c: Ctx<AirDef>) {
    this.site = c.rng.int(c.world.zones.length);
    this.quietAt = c.now;
  }
  get debug(): Record<string, unknown> { return { mode: this.mode, target: this.target?.id ?? null, plan: this.post ? `${Math.round(this.post.x)} ${Math.round(this.post.z)}` : 'searching', hidden: this.post?.hidden ?? false }; }
  task(): CrewTask { return { task: this.mode === 'home' ? 'home' : this.target ? (this.target.air ? 'fight' : 'strike') : 'patrol' }; }
  release(c: Ctx) { c.board.claim(c.me.id, null); }

  think(c: Ctx<AirDef>) {
    const { me, now, input } = c;
    input.fire = input.fireSecondary = input.freeLook = input.brake = false;
    input.pitch = input.roll = input.yaw = input.steer = 0;
    input.throttle = 0.5;
    fwd.set(0, 0, 1).applyQuaternion(me.quat);
    this.senses.update(c);
    if (now >= this.fitAt) { this.fitAt = now + 0.5; const f = fitness(me, c.def); this.fit = Math.min(f.steer, f.drive); this.engines = power(me, rotorSpec(c.def), f); }
    if (this.target && (!this.target.v.alive || !this.senses.contacts.has(this.target.id))) this.target = null;
    if (now >= this.targetAt && !this.guiding(c)) { this.targetAt = now + 0.7 + c.rng.next() * 0.3; this.choose(c); }
    this.sway(c);
    const alarm = this.threatened(c);
    if (this.mode !== 'home' && (this.fit < 0.6 || (this.engines < 0.9 && !this.target?.air) || (me.fuel ?? 1) < 0.18 || this.empty(c))) { this.set(c, 'home'); this.pad = null; }
    if (this.mode === 'home') { this.goHome(c); return; }
    if (me.grounded) {
      this.rising = true;
      if (c.board.air[me.team].some((v) => v !== me && !v.grounded && flatDist(v.pos, me.pos) < 45 && v.pos.y - me.pos.y < 60)) { this.look(yawOf(me), 0, c); input.throttle = 0; return; }
    }
    if (this.rising) { this.look(yawOf(me), 0, c); input.throttle = 1; input.brake = !me.grounded; this.modeAt = now; this.rising = me.pos.y < Math.max(floorAt(c, me.pos.x, me.pos.z) + CLEAR_M, this.roof(c, me.pos.x, me.pos.z, ROOM_M) + 5); return; }
    if (alarm && this.post && c.skill.craft > 0.2 && !(this.guiding(c) && alarm < 2)) {
      if (this.mode === 'peek') this.set(c, 'hide');
      if (now - this.modeAt > 1.5 && this.mode === 'hide' && this.peeks > 0) this.leave(c);
    }
    if (!this.post) this.seek(c);
    if (this.mode === 'travel') this.travel(c); else if (this.mode === 'hide') this.hide(c); else this.peek(c);
  }
  private set(c: Ctx, m: Mode) { this.mode = m; this.modeAt = c.now; this.laidAt = 0; }
  private leave(c: Ctx) {
    if (this.post) this.lastPost = { x: this.post.x, z: this.post.z };
    this.post = this.search = null;
    this.peeks = 0;
    this.set(c, 'travel');
  }

  private choose(c: Ctx<AirDef>) {
    const { me, now, board, skill } = c;
    let best: Contact | null = null, top = 0;
    for (const k of this.senses.contacts.values()) {
      const age = now - k.seenAt, dist = flatDist(k.pos, me.pos), td = getDef(k.v.defId), others = (board.focus.get(k.id) ?? 0) - (board.aims.get(me.id) === k.id ? 1 : 0);
      if (age > (k.air ? 5 : 25) || (k !== this.target && others >= (k.v.bot ? 2 : 1))) continue;
      if (k.air && (k.v.grounded || dist > 1400 || !this.store(c, 'gun') || k.vel.length() > 110)) continue;
      const arm = this.armFor(c, k, dist);
      if (!arm) continue;
      let s = 1.7 - dist / 3200 - others * 0.5 + (k.seen ? 0.25 : 0) + (k === this.target ? 0.45 : 0);
      if (k.air) s += td.kind === 'air' && td.rotor ? 0.8 : 0.1;
      else if (td.cls === 'spaa') s += dist > 1500 && arm === 'atgm' ? 0.7 * skill.craft : -0.8 * skill.craft;
      else if (arm === 'atgm' && !soft(td)) s += 0.3;
      for (const z of c.world.zones) if (flatDist(z, k.pos) < z.radius * 2) { s += 0.25; break; }
      if (s > top) { top = s; best = k; }
    }
    if (best) this.quietAt = now;
    if (best !== this.target) this.laidAt = 0;
    this.target = best;
    board.claim(me.id, best?.id ?? null);
  }
  private armFor(c: Ctx<AirDef>, k: Contact, dist: number): Arm | null {
    if (k.air) return this.store(c, 'gun') ? 'gun' : null;
    const weak = soft(getDef(k.v.defId)), gun = this.store(c, 'gun'), reach = lerp(900, 1500, c.skill.craft);
    if (weak && gun && dist < reach) return 'gun';
    if (this.store(c, 'atgm') && dist > 350) return 'atgm';
    if (this.store(c, 'rockets')) return 'rockets';
    return weak && gun ? 'gun' : null;
  }
  private store(c: Ctx<AirDef>, kind: Arm) {
    for (let index = 0; index < c.def.weapons.length; index++) {
      const def = c.def.weapons[index];
      if ((kind === 'gun' ? def.kind === 'autocannon' || def.kind === 'mg' : def.kind === kind) && c.me.weapons[index].ammo.some((n) => n > 0)) return { def, index };
    }
    return null;
  }
  private empty(c: Ctx<AirDef>) {
    const left = (kind: Arm) => !!this.store(c, kind), had = (kind: Arm) => c.def.weapons.some((w) => w.kind === kind);
    return !left('gun') || (!left('atgm') && !left('rockets') && (had('atgm') || had('rockets')) && !this.target);
  }

  private seek(c: Ctx<AirDef>) {
    const { me, map, skill, rng, board, now } = c, k = this.target;
    if (!this.search) {
      if (!k && now >= this.siteAt) { this.siteAt = now + 20; this.site = this.busiest(c); }
      const z = c.world.zones[this.site], to = k?.pos ?? z, arm = k && this.armFor(c, k, 1600), far = arm === 'gun' ? 1000 : arm === 'rockets' ? 850 : 2300;
      this.search = { x: to.x, z: to.z, y: floorAt(c, to.x, to.z) + 2.2, near: k?.air ? 300 : arm === 'atgm' || !k ? 1000 : 450, far, tries: 0, best: null };
    }
    const s = this.search;
    if (s.tries >= TRIES * (0.4 + 0.6 * skill.craft)) {
      this.post = s.best ?? this.over(c, me.pos.x, me.pos.z);
      this.search = null;
      return;
    }
    if (!board.spendRay()) return;
    s.tries++;
    const home = map.spawns[me.team].ground[1] ?? map.spawns[me.team].ground[0], base = s.tries % 2 ? headingTo(s, me.pos) : headingTo(s, home), a = base + rng.range(-1.1, 1.1), d = rng.range(s.near, s.far), x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d;
    if (Math.max(Math.abs(x), Math.abs(z)) > map.groundHalf * 0.94) return;
    const p = this.over(c, x, z), ground = floorAt(c, x, z);
    mark.set(s.x, s.y, s.z);
    p.hidden = p.low < ground + LOW_M + 2 && !map.visible(eye.set(x, p.low + 1, z), mark, c.world.destroyed);
    let seen = false;
    for (const h of CLIMBS) { board.rays--; if (map.visible(eye.set(x, ground + h, z), mark, c.world.destroyed)) { p.high = Math.max(p.low, ground + h + 2); seen = true; break; } }
    if (!seen) return;
    p.score = (p.hidden ? 1.6 * skill.craft : 0) - (p.high - p.low) / 45 - flatDist(me.pos, p) / 2600 - (flatDist(p, this.lastPost) < 220 ? 1.2 : 0) - Math.max(0, p.low - me.pos.y) / 120 + rng.next() * 0.3;
    for (const e of this.senses.contacts.values()) if (!e.air && e !== k && now - e.seenAt < 30) { const near = flatDist(e.pos, p); if (near < 700) p.score -= 0.5 * skill.craft; if (near < 1800 && getDef(e.v.defId).cls === 'spaa') p.score -= skill.craft; }
    for (const f of board.air[me.team]) if (f !== me && flatDist(f.pos, p) < 120) p.score -= 0.8;
    if (!s.best || p.score > s.best.score) s.best = p;
  }
  private over(c: Ctx, x: number, z: number): Post {
    const low = Math.max(floorAt(c, x, z) + LOW_M, this.roof(c, x, z, ROOM_M + JINK_M) + 5);
    return { x, z, low, high: low + 14, score: -9, hidden: false };
  }
  private roof(c: Ctx, x: number, z: number, r: number): number {
    let y = floorAt(c, x, z);
    for (let i = 0; i < 8; i++) y = Math.max(y, floorAt(c, x + Math.sin((i * Math.PI) / 4) * r, z + Math.cos((i * Math.PI) / 4) * r) - 3);
    for (const p of c.map.queryProps(x, z, r, nearby)) if (!c.world.destroyed.has(p.id)) y = Math.max(y, p.y + p.half[1] * 2);
    return y;
  }
  private busiest(c: Ctx<AirDef>) {
    const seen = c.board.spotted[c.me.team], n = c.world.zones.map((z) => (z.owner === c.me.team ? 0 : 0.7) + c.rng.next() * 1.2);
    for (const v of c.board.ground[foe(c.me.team)]) if (c.now - (seen.get(v.id) ?? -99) < 8) c.world.zones.forEach((z, i) => { if (flatDist(z, v.pos) < z.radius + 300) n[i]++; });
    return n.indexOf(Math.max(...n));
  }

  private travel(c: Ctx<AirDef>) {
    const { me, input } = c, p = this.post, k = this.target;
    if (!p) {
      this.steer(c, me.pos.x, me.pos.z, me.pos.y, k?.pos ?? c.world.zones[this.site], 0);
      return;
    }
    const d = flatDist(me.pos, p);
    if (k?.seen && k.air && d > 120) { this.steer(c, p.x, p.z, this.cruise(c), k.pos, 1); if (this.shoot(c, k)) return; }
    if (d < 14 && Math.hypot(me.vel.x, me.vel.z) < 6) { this.set(c, 'hide'); this.wait = lerp(4, 1, c.skill.craft) * (0.6 + c.rng.next()); return; }
    this.steer(c, p.x, p.z, d < NEAR_M ? Math.max(p.low, this.roof(c, me.pos.x, me.pos.z, ROOM_M) + 5) : this.cruise(c), d < NEAR_M ? this.focus(c) : null, 1);
    if (d < NEAR_M) input.brake = true;
  }
  private cruise(c: Ctx<AirDef>) {
    const { me, skill } = c;
    let y = this.roof(c, me.pos.x, me.pos.z, ROOM_M);
    for (const t of [0.8, 1.6, 2.6, 3.8, 5.2]) y = Math.max(y, this.roof(c, me.pos.x + me.vel.x * t, me.pos.z + me.vel.z * t, 14));
    return y + lerp(38, 9, skill.craft);
  }
  private focus(c: Ctx): { x: number; z: number } { return this.target?.pos ?? c.world.zones[this.site]; }

  private hide(c: Ctx<AirDef>) {
    const { now, skill } = c, p = this.post!;
    this.steer(c, p.x, p.z, flatDist(c.me.pos, p) < 4 ? p.low : Math.max(p.low, this.roof(c, c.me.pos.x, c.me.pos.z, ROOM_M) + 5), this.focus(c), 0);
    c.input.brake = true;
    if (this.peeks >= (skill.craft > 0.5 ? 2 : 4) || (!this.target && this.peeks > 0 && now - this.quietAt > 18)) { this.leave(c); return; }
    const k = this.target;
    if (k && !k.seen && now - k.seenAt > 12 && this.peeks > 1) { this.leave(c); return; }
    if (now - this.modeAt < this.wait || (skill.craft > 0.4 && now - this.alarmAt < 3)) return;
    this.peeks++;
    this.set(c, 'peek');
  }
  private peek(c: Ctx<AirDef>) {
    const { me, now, skill, rng } = c, p = this.post!, k = this.target, since = now - this.modeAt, guiding = this.guiding(c);
    if (now >= this.swingAt) { this.swingAt = now + rng.range(1.2, 2.8); this.swing = -this.swing; }
    const jink = guiding || !k || skill.craft < 0.3 ? 0 : this.swing * JINK_M * skill.craft, a = headingTo(me.pos, this.focus(c)) + Math.PI / 2;
    this.steer(c, p.x + Math.sin(a) * jink, p.z + Math.cos(a) * jink, p.high, this.focus(c), 0);
    c.input.brake = true;
    const busy = k ? this.shoot(c, k) : false;
    if (guiding) return;
    if (since > lerp(24, 11, skill.craft) * (busy ? 1 : 0.7) || (skill.craft > 0.5 && this.firedAt > this.modeAt && now - this.firedAt < 1 && !this.store(c, 'gun'))) { this.wait = lerp(1, 4, rng.next()); this.set(c, 'hide'); }
  }

  private shoot(c: Ctx<AirDef>, k: Contact) {
    const { me, now, input, skill } = c, td = getDef(k.v.defId);
    mark.copy(k.pos);
    if (!k.air) mark.y += td.dims[1] * 0.45;
    if (!k.seen && !this.guiding(c)) return false;
    const dist = mark.distanceTo(me.pos), arm = this.guiding(c) ? 'atgm' : this.armFor(c, k, dist), w = arm && this.store(c, arm);
    if (this.guiding(c)) { this.lay(c, 0.08); return true; }
    if (!arm || !w) return false;
    if (!this.laidAt) this.laidAt = now + lerp(skill.reaction[0], skill.reaction[1], c.rng.next());
    if (arm === 'gun') {
      mark.addScaledVector(k.vel, dist / w.def.ammo[0].shell.velocity);
      this.lay(c, 1);
      const ready = now >= this.laidAt && dist < 1700 && chinLine(me, side).angleTo(input.aim) < 0.02 && !this.friendNear(c, mark, 12);
      if (now < this.burstUntil) input.fire = true;
      else if (ready && now >= this.restUntil) { this.burstUntil = now + 0.5 + c.rng.next() * 0.7; this.restUntil = this.burstUntil + lerp(1.4, 0.5, skill.craft) * (0.6 + c.rng.next()); this.firedAt = now; }
      return true;
    }
    if (me.activeWeapon !== w.index) { c.actions.push({ type: 'selectWeapon', weapon: w.index }); return true; }
    if (arm === 'atgm') {
      this.lay(c, 0.08);
      const aside = Math.abs(wrapPi(Math.atan2(input.aim.x, input.aim.z) - Math.atan2(fwd.x, fwd.z)));
      if (dist > Math.min(3200, (w.def.ammo[0].shell.guidance?.rangeM ?? 3000) * 0.8) || aside > 0.06 || k.vel.length() > lerp(5, 16, skill.craft)) return true;
      if (now >= this.laidAt && now - this.firedAt > w.def.reloadS + 1) { input.fireSecondary = true; this.firedAt = now; }
      return true;
    }
    this.rockets(c, k, w, dist);
    return true;
  }
  private rockets(c: Ctx<AirDef>, k: Contact, w: { def: WeaponDef; index: number }, dist: number) {
    const { me, now, input, skill } = c, shell = w.def.ammo[0].shell, count = w.def.salvos?.[1] ?? w.def.salvo ?? 1;
    mark.addScaledVector(k.vel, dist / 450);
    eye.set(0, w.def.muzzles[0][1], 0).applyQuaternion(me.quat).add(me.pos);
    const falls = predictImpact(c.map, eye, vel.copy(fwd).multiplyScalar(shell.velocity).add(me.vel), shell, at, 20, c.world.weather.wind);
    this.lay(c, 0.5);
    if (!falls) return;
    dir.copy(mark).sub(me.pos).normalize().sub(side.copy(at).sub(me.pos).normalize()).clampLength(0, 0.12);
    input.aim.add(dir).normalize();
    if ((me.weapons[w.index].salvo ?? w.def.salvo ?? 1) !== count) { c.actions.push({ type: 'salvo', weapon: w.index, count }); return; }
    if (now >= this.laidAt && dist < 1100 && now - this.firedAt > 1.2 && flatDist(at, mark) < 5 + dist * lerp(0.03, 0.01, skill.craft) && !this.friendNear(c, mark, 30)) { input.fireSecondary = true; this.firedAt = now; }
  }
  private lay(c: Ctx, share: number) {
    dir.copy(mark).sub(c.me.pos).normalize();
    side.crossVectors(dir, UP).normalize();
    c.input.aim.copy(dir).addScaledVector(side, (this.err.x * share) / 1000).addScaledVector(UP, (this.err.y * share) / 1000).normalize();
  }
  private guiding(c: Ctx) {
    for (const s of c.world.shells.values()) if (s.ownerId === c.me.id && s.def.type === 'ATGM') return true;
    return false;
  }
  private friendNear(c: Ctx, p: Vector3, r: number) { return c.board.ground[c.me.team].some((v) => flatDist(v.pos, p) < r); }
  private sway(c: Ctx) {
    const e = this.err, s = c.skill.airErr;
    if (c.now >= e.at) { e.at = c.now + 0.5 + c.rng.next() * 0.7; e.gx = clamp(c.rng.gauss(), -2.2, 2.2) * s; e.gy = clamp(c.rng.gauss(), -2.2, 2.2) * s * 0.7; }
    e.x = damp(e.x, e.gx, 3, c.dt);
    e.y = damp(e.y, e.gy, 3, c.dt);
  }

  private threatened(c: Ctx<AirDef>) {
    const { me, now, skill } = c;
    let missile = false, locked = false;
    const hurt = now - this.senses.hitAt < 3;
    for (const s of c.world.shells.values()) if (s.targetId === me.id && s.def.type === 'IRAAM') { missile = true; break; }
    for (const list of [c.board.ground[foe(me.team)], c.board.air[foe(me.team)]]) for (const v of list) if (v.lock?.targetId === me.id && v.lock.progress > 0.5) locked = true;
    if (!missile && !locked && !this.senses.underFire(c)) { this.alarmAt = Math.min(this.alarmAt, now); if (now - this.alarmAt > 4) this.alarmAt = -1; return 0; }
    if (this.alarmAt < 0 || now - this.alarmAt > 12) this.alarmAt = now + (missile ? skill.flareDelay : skill.reaction[1]) * (0.6 + c.rng.next() * 0.8);
    if (now < this.alarmAt) return 0;
    if (missile && me.flares > 0 && now >= this.flareAt) { c.actions.push({ type: 'flares' }); this.flareAt = now + 0.55; }
    return missile || hurt ? 2 : 1;
  }

  private goHome(c: Ctx<AirDef>) {
    const { me, map, input, now } = c;
    c.board.claim(me.id, null);
    this.target = null;
    if (me.grounded && this.pad && flatDist(me.pos, this.pad) < 60) {
      this.look(yawOf(me), 0, c);
      input.throttle = 0;
      input.brake = true;
      if (me.service?.left === 0) { this.leave(c); this.quietAt = now; } else if (!me.service && now - this.modeAt > 12) { this.pad = null; this.modeAt = now; input.throttle = 1; }
      return;
    }
    if (me.grounded) { this.look(yawOf(me), 0, c); input.throttle = 1; return; }
    this.pad ??= this.findPad(c);
    const d = flatDist(me.pos, this.pad), slow = Math.hypot(me.vel.x, me.vel.z) < 2.5, ground = floorAt(c, this.pad.x, this.pad.z);
    if (d > 6 || !slow) this.modeAt = now;
    this.steer(c, this.pad.x, this.pad.z, d > NEAR_M ? Math.max(this.cruise(c), ground + 16) : d > 5 || !slow ? Math.max(ground + 10, this.roof(c, me.pos.x, me.pos.z, ROOM_M) + 4) : ground - 3, null, 1);
    if (d < NEAR_M) { input.brake = true; this.look(yawOf(me), 0, c); }
    if (d > NEAR_M && c.map.waterLevel > map.height(this.pad.x, this.pad.z)) this.pad = null;
  }
  private findPad(c: Ctx<AirDef>) {
    const { me, map, rng } = c, list = map.spawns[me.team].ground;
    let best = { x: list[0].x, z: list[0].z }, top = -1e9;
    for (const s of list) for (let i = 0; i < 10; i++) {
      const a = rng.range(0, Math.PI * 2), r = rng.range(0, 80), x = s.x + Math.sin(a) * r, z = s.z + Math.cos(a) * r, tilt = 1 - map.normal(x, z, side).y;
      const crowd = [...c.board.ground[me.team], ...c.board.air[me.team]].filter((v) => v !== me && flatDist(v.pos, { x, z }) < 24).length, high = this.roof(c, x, z, ROOM_M) - floorAt(c, x, z);
      const score = -flatDist(me.pos, { x, z }) / 800 - tilt * 120 - crowd * 3 - (high > 0.3 ? 4 : 0) - (map.height(x, z) < map.waterLevel + 0.5 ? 9 : 0);
      if (score > top) { top = score; best = { x, z }; }
    }
    return best;
  }

  private slope(c: Ctx<AirDef>, h: number) {
    const { me } = c, weak = this.engines < 0.9;
    let ms = 99;
    for (const m of [25, 50, 90, 140, 200, 270]) {
      const rise = this.roof(c, me.pos.x + Math.sin(h) * m, me.pos.z + Math.cos(h) * m, 14) + 12 - me.pos.y;
      if (rise > 0) ms = Math.min(ms, (m * (weak ? 4 : CLIMB_MS * 0.75)) / rise);
    }
    return Math.max(ms, weak ? 25 : 2);
  }
  private look(yaw: number, el: number, c: Ctx) { c.input.aim.set(Math.sin(yaw) * Math.cos(el), Math.sin(el), Math.cos(yaw) * Math.cos(el)); }
  private steer(c: Ctx<AirDef>, x: number, z: number, y: number, face: { x: number; z: number } | null, pace: number) {
    const { me, input, skill } = c, dx = x - me.pos.x, dz = z - me.pos.z, d = Math.hypot(dx, dz), climb = clamp((y - me.pos.y) * 0.5, -lerp(3, SINK_MS, smooth(20, 34, Math.hypot(me.vel.x, me.vel.z))), CLIMB_MS), yaw = yawOf(me), s = Math.sin(yaw), k = Math.cos(yaw);
    input.throttle = Math.abs(climb) < 0.8 ? 0.5 : climb > 0 ? 0.5 + climb / CLIMB_MS / 2 : 0.5 + climb / SINK_MS / 2;
    if (d > NEAR_M && pace) {
      const h = headingTo(me.pos, { x, z }), off = wrapPi(h - yaw), flat = Math.hypot(me.vel.x, me.vel.z), ahead = flat > 30 ? flat : me.vel.x * s + me.vel.z * k, top = this.engines < 0.9 ? 36 : lerp(30, 58, skill.craft) * pace, want = Math.min(top, this.slope(c, h), Math.sqrt(3.4 * Math.max(0, d - NEAR_M * 0.5))) * clamp(1.4 - Math.abs(off), 0.1, 1);
      const dip = clamp((ahead - want) * 1.3, -18, 13), dive = ahead > 24 ? Math.sin(Math.max(0, -dip - 12) * DEG) * ahead : 0;
      this.look(h, dip * DEG, c);
      if (dive > 0.5) input.throttle = 0.5 + clamp(climb + dive, -SINK_MS, CLIMB_MS) / (climb + dive > 0 ? CLIMB_MS : SINK_MS) / 2;
      input.brake = Math.abs(off) > 1.2 && ahead < 12;
      return;
    }
    input.brake = true;
    input.pitch = -clamp(((dx * s + dz * k) * 0.35) / CREEP_MS, -1, 1);
    input.roll = clamp(((dz * s - dx * k) * 0.35) / CREEP_MS, -1, 1);
    if (d < 1.5) input.pitch = input.roll = 0;
    if (face) this.look(headingTo(me.pos, face), 0, c); else this.look(yaw, 0, c);
  }
}
