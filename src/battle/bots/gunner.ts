import { Quaternion, Vector3 } from 'three';
import { DEG, clamp, damp, groupPose, lerp } from '../../core/math.ts';
import type { GroundDef, VehicleDef } from '../../core/types/vehicles.ts';
import type { PartGroup } from '../../core/types/armour.ts';
import type { ShellDef, WeaponDef } from '../../core/types/weapons.ts';
import type { V3 } from '../../core/types/ids.ts';
import { getDef } from '../../content/index.ts';
import { probeArmor } from '../damage/index.ts';
import { gunFloor } from '../ground/index.ts';
import { arcOf, type Ctx } from './context.ts';
import type { Contact } from './senses.ts';
import { solveAim } from './solve.ts';

const pose = { pos: new Vector3(), quat: new Quaternion() };
const tpose = { pos: new Vector3(), quat: new Quaternion() };
const bore = new Vector3(), want = new Vector3(), spot = new Vector3(), up = new Vector3(0, 1, 0), left = new Vector3(), o = new Vector3(), d = new Vector3(), q = new Quaternion();
const ZERO = new Vector3();
const HAND_S = 0.14;

interface AimPoint { group: PartGroup; at: V3; worth: number; man: number; }
export interface GunPlan { weapon: number; ammo: number; point: AimPoint; kill: number; }

const mountOf = (def: VehicleDef) => (def.kind === 'ground' ? { turret: def.turret.pivot, gun: def.gun.pivot } : null);
const WORTH: Partial<Record<string, number>> = {
  ammo: 1, breech: 0.5, engine: 0.45, fuel: 0.6, autoloader: 0.55, transmission: 0.3, gunner: 0.75, driver: 0.55, commander: 0.6, loader: 0.55, radar: 0.4,
};
const pointCache = new Map<string, AimPoint[]>();
function aimPoints(def: VehicleDef): AimPoint[] {
  let list = pointCache.get(def.id);
  if (list) return list;
  const h = def.dims[1], men = def.crew.map((m, man) => ({ group: m.group, at: m.center, worth: WORTH[m.role] ?? 0.5, man }));
  if (def.kind === 'ground' && def.airscrew) { pointCache.set(def.id, (list = [...men, ...def.modules.filter((m) => m.type === 'fuel' || m.type === 'engine').map((m) => ({ group: m.group, at: m.center, worth: 0.3, man: -1 }))])); return list; }
  list = [{ group: 'hull', at: [0, def.kind === 'air' && def.rotor ? 0 : h * 0.42, 0], worth: 0.6, man: -1 }];
  if (def.kind === 'ground') list.push({ group: 'turret', at: [0, def.gun.pivot[1], 0], worth: 0.6, man: -1 });
  for (const p of [...def.modules.map((m) => ({ ...m, key: m.type as string, man: -1 })), ...def.crew.map((m) => ({ ...m, key: m.role as string, man: -1 }))]) {
    const worth = WORTH[p.key];
    if (worth) list.push({ group: p.group, at: p.center, worth, man: p.man });
  }
  pointCache.set(def.id, list);
  return list;
}
export const isSoft = (def: VehicleDef): boolean => def.kind === 'air' || !def.plates.some((p) => p.thicknessMm >= 40 && p.material !== 'spaced');
const softCache = new Map<string, boolean>();
export const soft = (def: VehicleDef): boolean => {
  let s = softCache.get(def.id);
  if (s === undefined) softCache.set(def.id, (s = isSoft(def)));
  return s;
};

const guns = (def: GroundDef) => def.weapons.flatMap((w, i) => (w.mount === 'gun' && (w.kind !== 'mg' || i === 0) ? [i] : []));
const LOB_M = 130, SPLASH_M = 14;
const AMMO_FACTOR: Partial<Record<string, number>> = { AP: 0.85, APHE: 1.15, APCR: 0.72, APDS: 0.78, APFSDS: 1, HEAT: 0.88, HESH: 0.7, HE: 0.45, HEVT: 0.5, SAP: 0.6, ATGM: 0.95, ROCKET: 1.8 };

export class Gunner {
  plan: GunPlan | null = null;
  shots = 0;
  masked = 0;
  why = '';
  private targetId = -1;
  private planAt = 0;
  private engagedAt = 0;
  private react = 0;
  private range = 1;
  private lead = 1;
  private readonly err = { x: 0, y: 0, gx: 0, gy: 0, at: 0 };
  private hold = 0;
  private burstUntil = 0;
  private burstPause = 0;
  private laidAt = 0;
  private checkAt = 0;
  private clear = true;
  private ammoLeft = -1;
  private lockAt = 0;
  private readonly soak = new Map<number, number>();
  private readonly swept = new Vector3();
  private sweptAt = -1;

  guiding = false;

  get engaged(): number { return this.targetId; }
  reloadLeft(c: Ctx<GroundDef>) {
    const i = this.plan?.weapon ?? c.me.activeWeapon, w = c.def.weapons[i], s = c.me.weapons[i];
    return !w || !s || w.kind === 'autocannon' ? (s && s.reload > 1.5 ? s.reload : 0) : s.reload;
  }
  dry(c: Ctx<GroundDef>) { return guns(c.def).every((i) => c.me.weapons[i].ammo.every((n) => n <= 0)); }
  wasted(id: number) { return this.soak.get(id) ?? 0; }

  private begin(c: Ctx<GroundDef>, k: Contact) {
    this.targetId = k.id;
    this.plan = null;
    this.planAt = 0;
    this.engagedAt = c.now;
    this.react = lerp(c.skill.reaction[0], c.skill.reaction[1], c.rng.next());
    this.shots = 0;
    this.masked = 0;
    this.laidAt = 0;
    this.burstPause = 0;
    const sigma = c.def.optics.lrf ? c.skill.rangeErr * 0.09 : c.skill.rangeErr;
    this.range = 1 + clamp(c.rng.gauss(), -2.2, 2.2) * sigma;
    this.lead = 1 + clamp(c.rng.gauss(), -2.2, 2.2) * c.skill.leadErr;
    this.err.x = c.rng.gauss() * c.skill.aimStart;
    this.err.y = c.rng.gauss() * c.skill.aimStart * 0.6;
    this.err.at = 0;
    if (c.def.optics.lrf) c.actions.push({ type: 'range' });
  }
  stop(c: Ctx<GroundDef>) {
    if (this.targetId < 0) return;
    this.targetId = -1;
    this.plan = null;
    this.guiding = false;
    c.board.claim(c.me.id, null);
  }

  engage(c: Ctx<GroundDef>, k: Contact) {
    const { me, def, now, input } = c;
    if (this.targetId !== k.id) this.begin(c, k);
    c.board.claim(me.id, k.id);
    groupPose(me, mountOf(def), 'gun', pose);
    bore.set(0, 0, 1).applyQuaternion(pose.quat);
    this.guiding = !!this.plan && def.weapons[this.plan.weapon].ammo[this.plan.ammo].shell.type === 'ATGM' && this.missileOut(c);
    if (this.plan && def.weapons[this.plan.weapon].byHandS && me.weapons[this.plan.weapon].magazine <= 0) this.planAt = 0;
    if (now >= this.planAt && !this.guiding && k.seen && c.board.spendPlan()) { this.makePlan(c, k); this.planAt = now + (k.air ? 3 : 1.6) + c.rng.next() * 0.6; }
    const td = getDef(k.v.defId), plan = this.plan, weapon = def.weapons[plan?.weapon ?? me.activeWeapon] ?? def.weapons[0], ws = me.weapons[plan?.weapon ?? me.activeWeapon] ?? me.weapons[0];
    this.pickLoad(c, plan);
    this.countShots(c, k, ws.ammo);
    const shell = weapon.ammo[ws.loaded]?.shell ?? weapon.ammo[0].shell;

    if (k.seen) this.pointOn(k, td, plan?.point, spot);
    else spot.copy(k.pos).setY(k.pos.y + td.dims[1] * 0.5);
    const dist = pose.pos.distanceTo(spot), guided = this.guiding || (!!shell.guidance && shell.guidance.kind !== 'none');
    if (k.air) this.radar(c, k);
    if (guided) want.copy(spot).sub(pose.pos).normalize();
    else solveAim(pose.pos, def.gun.stabilizer === 'full' ? ZERO : me.vel, spot, k.seen ? k.vel : ZERO, shell, this.range, this.lead, want);
    this.wander(c, k, dist);
    left.crossVectors(up, want).normalize();
    d.copy(want).addScaledVector(left, this.err.x / 1000).addScaledVector(up, this.err.y / 1000).normalize();
    input.aim.copy(d);
    if (def.gun.byHand && now - this.sweptAt < 0.2) input.aim.addScaledVector(this.swept.sub(want).negate(), HAND_S / Math.max(0.01, now - this.sweptAt)).normalize();
    this.swept.copy(want);
    this.sweptAt = now;
    input.zeroM = 0;

    const off = bore.angleTo(d);
    this.checkMask(c, d);
    if (off > 0.02) this.laidAt = 0; else if (!this.laidAt) this.laidAt = now;
    if (this.guiding) { this.why = 'guiding'; return; }
    if (!k.seen || now - this.engagedAt < this.react || !plan) {
      this.why = !k.seen ? 'unseen' : !plan ? 'noplan' : 'react';
      if (k.seen && !plan && off < 0.01) this.coax(c, k, td, dist);
      return;
    }
    const auto = weapon.kind === 'autocannon' || weapon.kind === 'mg';
    const tol = k.air ? Math.max(0.014, 5 / Math.max(80, dist)) : Math.max(auto ? 0.006 : 0.0017, (k.topOnly ? 0.5 : 1) / Math.max(30, dist));
    if (off > tol && (now > this.burstUntil || off > tol * 3)) { this.why = off > 0.05 ? 'slew' : 'lay'; return; }
    if (auto) this.burst(c, k, dist, shell);
    else this.single(c, dist, weapon, ws.reload);
    this.coax(c, k, td, dist);
  }

  private single(c: Ctx<GroundDef>, dist: number, weapon: WeaponDef, reload: number) {
    const { me, now, def, input } = c;
    if (reload > 0) { this.hold = 0; this.why = 'reload'; return; }
    if (!this.hold) this.hold = now;
    const kmh = me.vel.length() * 3.6, waited = now - this.hold;
    if (weapon.maxFireKmh !== undefined && kmh > weapon.maxFireKmh) { this.why = 'speed'; return; }
    if (def.gun.stabilizer === 'none' && kmh > 5 && dist > 110) { this.why = 'speed'; return; }
    if (def.gun.stabilizer === 'vertical' && kmh > 24 && dist > 250) { this.why = 'speed'; return; }
    if ((me.spread * dist) / 1000 > (dist < 250 ? 1.6 : 1) && waited < 3.5) { this.why = 'spread'; return; }
    if (now - this.laidAt < c.skill.settleS * (dist < 200 ? 0.35 : 0.9) || !this.laidAt) { this.why = 'settle'; return; }
    if (!this.clear || this.friendInLine(c, dist)) { this.why = this.clear ? 'friend' : 'blocked'; return; }
    this.why = 'fire';
    input.fire = true;
  }
  private burst(c: Ctx<GroundDef>, k: Contact, dist: number, shell: ShellDef) {
    const { now, input } = c;
    if (now < this.burstUntil) { input.fire = this.clear; return; }
    if (now < this.burstPause || !this.clear || this.friendInLine(c, dist)) return;
    const reach = k.air ? (shell.velocity > 1000 ? 2500 : 1900) : 1500;
    if (dist > reach) return;
    this.burstUntil = now + (k.air ? 0.9 : 0.6) + c.rng.next() * 0.9;
    this.burstPause = this.burstUntil + (k.air ? 0.35 : 0.5) + c.rng.next() * (k.air ? 0.5 : 0.8);
    this.range = 1 + (this.range - 1) * c.skill.rangeLearn;
    input.fire = true;
  }
  private coax(c: Ctx<GroundDef>, k: Contact, td: VehicleDef, dist: number) {
    if (dist > (k.air ? 900 : 550) || !soft(td)) return;
    c.input.fireSecondary = this.clear && Math.sin(c.now * 2.1 + c.me.id) > -0.2;
  }

  private wander(c: Ctx<GroundDef>, k: Contact, dist: number) {
    const e = this.err, { skill, now } = c;
    if (now >= e.at) {
      const settled = Math.exp(-(now - this.engagedAt) / (skill.settleS * 1.6)), moving = Math.min(2.5, c.me.vel.length() * (c.def.gun.stabilizer === 'none' ? 0.5 : 0.12));
      const sigma = k.air ? skill.flakErr * (0.55 + Math.min(1, dist / 2500)) * (c.me.lock?.targetId === k.id && c.me.lock.progress >= 1 ? 0.65 : 1) : lerp(skill.aimFloor, skill.aimStart, settled) + moving;
      const wild = skill.careless ? Math.max(1, 300 / dist) : 1;
      e.gx = clamp(c.rng.gauss(), -2.3, 2.3) * sigma * wild;
      e.gy = clamp(c.rng.gauss(), -2.3, 2.3) * sigma * wild * 0.7;
      e.at = now + 0.6 + c.rng.next() * 0.7;
    }
    e.x = damp(e.x, e.gx, 2.6, c.dt);
    e.y = damp(e.y, e.gy, 2.6, c.dt);
  }

  private radar(c: Ctx<GroundDef>, k: Contact) {
    if (c.now < this.lockAt || c.me.lock?.targetId === k.id || !c.def.modules.some((m) => m.type === 'radar')) return;
    if (bore.angleTo(o.copy(k.pos).sub(pose.pos)) > 0.2) return;
    c.actions.push({ type: 'lock' });
    this.lockAt = c.now + 1.2;
  }

  private countShots(c: Ctx<GroundDef>, k: Contact, ammo: number[]) {
    let left = 0;
    for (const n of ammo) left += n;
    if (this.ammoLeft > left && left >= 0 && this.ammoLeft - left < 6) {
      this.shots++;
      this.hold = 0;
      this.soak.set(k.id, this.wasted(k.id) + 1);
      this.range = 1 + (this.range - 1) * c.skill.rangeLearn + c.rng.gauss() * c.skill.rangeErr * 0.12;
      this.lead = 1 + (this.lead - 1) * lerp(1, c.skill.rangeLearn, 0.7) + c.rng.gauss() * c.skill.leadErr * 0.2;
      this.err.x += c.rng.gauss() * 1.5;
      this.err.y += Math.abs(c.rng.gauss()) * 2;
      if (this.soak.size > 24) this.soak.clear();
    }
    this.ammoLeft = left;
  }

  private pickLoad(c: Ctx<GroundDef>, plan: GunPlan | null) {
    if (!plan) return;
    const ws = c.me.weapons[plan.weapon];
    if (c.me.activeWeapon !== plan.weapon) c.actions.push({ type: 'selectWeapon', weapon: plan.weapon });
    if (ws.next !== plan.ammo && ws.loaded !== plan.ammo && (ws.ammo[plan.ammo] ?? 0) > 0) c.actions.push({ type: 'selectAmmo', weapon: plan.weapon, ammo: plan.ammo });
  }

  private pointOn(k: Contact, td: VehicleDef, p: AimPoint | undefined, out: Vector3) {
    if (!p) { out.set(0, td.kind === 'air' ? 0 : td.dims[1] * (k.topOnly ? 0.8 : 0.5), 0).applyQuaternion(k.v.quat).add(k.v.pos); return; }
    groupPose(k.v, mountOf(td), p.group, tpose);
    out.set(p.at[0], p.at[1], p.at[2]).applyQuaternion(tpose.quat).add(tpose.pos);
  }

  private makePlan(c: Ctx<GroundDef>, k: Contact) {
    const { def, me, skill, rng } = c, td = getDef(k.v.defId), list = guns(def);
    const smart = rng.chance(skill.weakpoint), points = aimPoints(td);
    const half = td.dims[1] / 2, scatter = (pose.pos.distanceTo(k.v.pos) / 1000) * (skill.aimFloor + 0.6);
    let best: GunPlan | null = null, bestScore = -1;
    q.copy(k.v.quat).invert();
    o.copy(pose.pos).sub(k.v.pos).applyQuaternion(q);
    const origin: V3 = [o.x, o.y, o.z];
    for (const w of list) {
      const weapon = def.weapons[w], ws = me.weapons[w];
      const dist = pose.pos.distanceTo(k.v.pos);
      if (weapon.byHandS && (k.air || ws.magazine <= 0 || dist > LOB_M || dist < SPLASH_M)) continue;
      for (let i = 0; i < weapon.ammo.length; i++) {
        if ((ws.ammo[i] ?? 0) <= 0) continue;
        const shell = weapon.ammo[i].shell, missile = shell.type === 'ATGM';
        if (skill.careless && shell.type === 'IRAAM') continue;
        if (missile && (k.air || dist < 250 || dist > (shell.guidance?.rangeM ?? 3000) || k.vel.length() > 14)) continue;
        if (k.air) {
          const score = (shell.type === 'IRAAM' ? (dist > 1900 ? 4.5 : 0.5) : weapon.kind === 'autocannon' ? 3 : 1) + (shell.type === 'HEVT' ? 1 : 0) + (shell.type === 'HE' ? 0.4 : 0) + (ws.loaded === i ? 0.2 : 0);
          if (score > bestScore) { bestScore = score; best = { weapon: w, ammo: i, point: points[0], kill: 0.3 }; }
          continue;
        }
        const slow = weapon.kind === 'autocannon' ? 0.8 : 1, keep = ws.loaded === i ? 1.12 : 1;
        const shellFactor = (AMMO_FACTOR[shell.type] ?? 0.6) * slow * keep * (shell.type === 'HE' && soft(td) ? 2.3 : 1) * (shell.tntKg > 3 ? 1.6 : 1);
        for (let p = 0; p < points.length; p++) {
          const pt = points[p];
          if (k.topOnly && pt.group === 'hull') continue;
          if (pt.man >= 0 && k.v.crew[pt.man].hp <= 0) continue;
          if (!smart && p > 1) break;
          groupPose(k.v, mountOf(td), pt.group, tpose);
          d.set(pt.at[0], pt.at[1], pt.at[2]).applyQuaternion(tpose.quat).add(tpose.pos).sub(k.v.pos).applyQuaternion(q);
          const safe = clamp((half - Math.abs(d.y - half)) / (scatter * 1.4), 0.35, 1);
          d.sub(o).normalize();
          const probe = probeArmor(td, k.v.turretYaw, k.v.gunPitch, origin, [d.x, d.y, d.z], shell, dist);
          const chance = probe ? probe.chance : 0.25, score = (chance * pt.worth * safe + 0.02) * shellFactor * (0.9 + rng.next() * 0.2);
          if (score > bestScore) { bestScore = score; best = { weapon: w, ammo: i, point: pt, kill: chance * pt.worth }; }
        }
      }
    }
    if (best && best.kill < 0.16 && smart && !k.air && !k.topOnly && !soft(td) && k.vel.length() > 1.2) {
      const side = td.modules.findIndex((m, i) => m.type === (o.x > 0 === td.modules.some((t) => t.type === 'track_l' && t.center[0] > 0) ? 'track_l' : 'track_r') && k.v.modules[i].hp > 0), m = td.modules[side];
      if (m) best = { ...best, point: { group: m.group, at: [m.center[0], m.center[1], Math.sign(o.z) * td.dims[2] * 0.36], worth: 0.2, man: -1 } };
    }
    this.plan = best;
  }

  private checkMask(c: Ctx<GroundDef>, aim: Vector3): void {
    const { def, me, now, map } = c;
    if (now < this.checkAt) return;
    this.checkAt = now + 0.35;
    q.copy(me.quat).invert();
    d.copy(aim).applyQuaternion(q);
    const pitch = Math.asin(clamp(d.y, -1, 1)) / DEG, yaw = Math.atan2(d.x, d.z) / DEG, lim = def.turret.yawLimit;
    const away = arcOf(def) > 0 && Math.abs(yaw) * DEG > arcOf(def), line = away ? aim : bore;
    const bears = away || (pitch > gunFloor(def, yaw * DEG) / DEG - 0.4 && pitch < def.gun.elevMax + 0.4 && (!lim || (yaw > lim[0] - 0.5 && yaw < lim[1] + 0.5)));
    if (away) spot.copy(aim).multiplyScalar(def.gun.barrelLength + 0.3).add(pose.pos); else spot.set(0, 0, def.gun.barrelLength + 0.3).applyQuaternion(pose.quat).add(pose.pos);
    const reach = Math.min(90, spot.distanceTo(c.world.vehicles.get(this.targetId)?.pos ?? spot) - 6);
    this.clear = reach < 4 || (map.raycastTerrain(spot, line, reach) < 0 && !map.raycastProps(spot, line, reach, c.world.destroyed, true));
    this.masked = bears && this.clear ? 0 : this.masked + 0.35;
  }

  private friendInLine(c: Ctx<GroundDef>, dist: number) {
    for (const list of [c.board.ground[c.me.team], c.board.air[c.me.team]]) {
      for (const v of list) {
        if (v === c.me) continue;
        o.copy(v.pos).sub(pose.pos);
        const along = o.dot(bore);
        if (along < 0 || along > dist + 6) continue;
        const h = getDef(v.defId).dims[1] * 0.5;
        o.y += h;
        const near = Math.sqrt(Math.max(0, o.lengthSq() - along * along));
        if (near < 2.6 + along * 0.003) return true;
      }
    }
    return false;
  }
  private missileOut(c: Ctx) {
    for (const s of c.world.shells.values()) if (s.ownerId === c.me.id && s.def.type === 'ATGM') return true;
    return false;
  }
  static prospects(c: Ctx<GroundDef>, k: Contact) {
    const td = getDef(k.v.defId);
    if (td.kind === 'air') return c.def.cls === 'spaa' ? 1 : 0.1;
    if (soft(td)) return 1;
    d.set(0, 0, 1).applyQuaternion(k.v.quat);
    const dx = c.me.pos.x - k.pos.x, dz = c.me.pos.z - k.pos.z, face = (d.x * dx + d.z * dz) / (Math.hypot(dx, dz) || 1);
    const heavy = td.cls === 'heavy' || td.cls === 'mbt' ? 0.45 : 0.75;
    return c.def.cls === 'spaa' || c.def.cls === 'ifv' ? (face > 0 ? 0.15 : 0.6) : lerp(1, heavy, clamp(face + 0.3, 0, 1));
  }
}
