import { Quaternion, Vector3 } from 'three';
import { DEG, G, clamp, groupPose, type GroupPose } from '../../core/math.ts';
import type { ControlInput } from '../../core/types/input.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { sweepVehicle } from '../damage/index.ts';
import { inputOf, isAir, mountOf, type Core, type Flare, type ShellRt, type VehRt } from './core.ts';
import { zeroElevation } from './movement.ts';
import { smokeBlocks } from './smoke.ts';

const pose: GroupPose = { pos: new Vector3(), quat: new Quaternion() };
const X = new Vector3(1, 0, 0);
const o = new Vector3(), d = new Vector3(), want = new Vector3(), los = new Vector3(), rv = new Vector3(), om = new Vector3(), acc = new Vector3(), end = new Vector3();

export function aimLine(rt: VehRt, input: ControlInput, origin: Vector3, dir: Vector3): void {
  const { v, def } = rt;
  if (isAir(def)) { origin.copy(v.pos); dir.copy(input.aim).normalize(); return; }
  groupPose(v, mountOf(def), 'gun', pose);
  origin.copy(pose.pos);
  dir.set(0, 0, 1).applyAxisAngle(X, zeroElevation(v, def, input.zeroM)).applyQuaternion(pose.quat);
}

export function guideShell(c: Core, sh: ShellRt, dt: number): void {
  const s = sh.s, g = s.def.guidance!;
  if (g.kind === 'ir') { homeIn(c, sh, dt); return; }
  const rt = c.vehs.get(s.ownerId), input = rt && inputOf(c, rt.v);
  if (!rt || rt.dead || !input || s.dist > g.rangeM * 1.05) { sh.guided = false; return; }
  aimLine(rt, input, o, d);
  sh.check -= dt;
  if (sh.check <= 0) {
    sh.check = 0.1;
    sh.marked = false;
    los.copy(s.pos).sub(o);
    const far = los.length();
    const hidden = far > 12 && (c.map.raycastTerrain(o, los.multiplyScalar(1 / far), far - 4) >= 0 || smokeBlocks(c.world, o, s.pos));
    sh.blocked = hidden ? sh.blocked + 0.1 : 0;
    if (sh.blocked > 0.65) { sh.guided = false; return; }
    if (g.kind === 'laser' && isAir(rt.def)) sh.marked = designate(c, rt, g.rangeM, sh.mark);
  }
  if (sh.blocked > 0) return;
  const sp = s.vel.length();
  if (sh.marked) want.copy(sh.mark).sub(s.pos);
  else {
    want.copy(s.pos).sub(o);
    const along = want.dot(d);
    if (along < 0) return;
    want.copy(o).addScaledVector(d, along + clamp(sp * 0.5, 30, 240)).sub(s.pos);
  }
  if (s.def.motor || s.def.type === 'ATGM') s.vel.y += G * dt * clamp(sp / 90, 0, 1);
  steer(s.vel, want.normalize(), Math.min(g.turnDegS * DEG, (g.maxG * G) / Math.max(sp, 30)) * clamp((s.age + 0.05) / 0.35, 0, 1) * dt);
}

function steer(vel: Vector3, to: Vector3, max: number) {
  const sp = vel.length();
  if (sp < 1) return;
  const ang = vel.angleTo(to);
  if (ang < 1e-5) return;
  if (ang <= max) { vel.copy(to).multiplyScalar(sp); return; }
  om.crossVectors(vel, to);
  if (om.lengthSq() < 1e-9) om.set(0, 1, 0);
  vel.applyAxisAngle(om.normalize(), max);
}

function designate(c: Core, rt: VehRt, range: number, out: Vector3) {
  let t = c.map.raycastTerrain(o, d, range);
  const p = c.map.raycastProps(o, d, t < 0 ? range : t, c.world.destroyed, true);
  if (p) t = p.dist;
  end.copy(o).addScaledVector(d, t < 0 ? range : t);
  let hit = t;
  for (const e of c.vehs.values()) {
    if (e.dead || e.v.team === rt.v.team || e.v.id === rt.v.id) continue;
    const k = sweepVehicle(e.v, e.def, o, end);
    if (k >= 0 && (hit < 0 || k < hit)) hit = k + e.radius * 0.5;
  }
  if (hit < 0) return false;
  out.copy(o).addScaledVector(d, hit);
  return true;
}

function homeIn(c: Core, sh: ShellRt, dt: number) {
  const s = sh.s, g = s.def.guidance!;
  const target = s.targetId === null ? undefined : c.vehs.get(s.targetId);
  let tp: Vector3, tv: Vector3;
  if (sh.decoy) {
    if (c.world.time - sh.decoy.bornAt > 4.5) { sh.guided = false; return; }
    tp = sh.decoy.pos;
    tv = sh.decoy.vel;
  } else if (target && !target.dead) { tp = target.v.pos; tv = target.v.vel; } else { s.targetId = null; sh.guided = false; return; }
  los.copy(tp).sub(s.pos);
  const r = los.length();
  if (r < 1) return;
  const sp = Math.max(s.vel.length(), 1);
  if (los.dot(s.vel) / (r * sp) < Math.cos(Math.min(80, (g.seekerDeg ?? 15) * 2 + 10) * DEG)) { s.targetId = null; sh.guided = false; return; }
  sh.check -= dt;
  if (sh.check <= 0) {
    sh.check = 0.15;
    if (c.map.raycastTerrain(s.pos, want.copy(los).multiplyScalar(1 / r), r - 6) >= 0) { s.targetId = null; sh.guided = false; return; }
  }
  if (s.age < 0.25) return;
  rv.copy(tv).sub(s.vel);
  const closing = Math.max(60, -rv.dot(los) / r);
  om.crossVectors(los, rv).multiplyScalar(1 / (r * r));
  acc.crossVectors(om, want.copy(los).multiplyScalar(1 / r)).multiplyScalar(4 * closing);
  acc.y += G;
  const lim = Math.min(g.maxG * G * clamp((sp / 330) ** 2, 0.08, 1), g.turnDegS * DEG * sp), mag = acc.length();
  if (mag > lim) acc.multiplyScalar(lim / mag);
  s.vel.addScaledVector(acc, dt);
  const load = Math.min(mag, lim) / (g.maxG * G);
  s.vel.multiplyScalar((sp - 38 * load * load * dt) / Math.max(s.vel.length(), 1));
}

export function aspect(target: VehicleState, from: Vector3): number {
  want.set(0, 0, -1).applyQuaternion(target.quat);
  los.copy(from).sub(target.pos).normalize();
  return want.dot(los);
}
export function signature(target: VehicleState, from: Vector3): number {
  const k = aspect(target, from) * 0.5 + 0.5;
  return (0.42 + 0.38 * k) * (target.afterburner ? 1.25 : 0.7 + 0.3 * clamp(target.throttle, 0, 1)) * (target.defId === 'b2' ? 0.55 : 1);
}
export function decoyChance(shell: ShellDef, missile: { pos: Vector3; vel: Vector3 }, target: VehicleState): number {
  const k = aspect(target, missile.pos), r = missile.pos.distanceTo(target.pos), tti = r / Math.max(80, missile.vel.length() - target.vel.length() * k);
  const base = k > 0.5 ? 0.5 : k > -0.3 ? 0.62 : 0.78;
  const timing = tti < 0.45 ? 0.2 : tti < 4 ? 1 : tti < 7 ? 0.5 : 0.2;
  return clamp(base * timing * (target.afterburner ? 0.45 : 1) * (shell.tntKg > 3 ? 0.9 : 1), 0, 0.85);
}
export function distract(c: Core, rt: VehRt, flare: Flare): void {
  for (const sh of c.shells.values()) {
    if (sh.s.targetId !== rt.v.id || sh.decoy || sh.s.def.guidance?.kind !== 'ir') continue;
    if (c.rng.chance(decoyChance(sh.s.def, sh.s, rt.v))) { sh.decoy = flare; sh.s.targetId = null; }
  }
  for (const o2 of c.vehs.values()) {
    const l = o2.v.lock;
    if (l?.targetId === rt.v.id && isAir(o2.def) && c.rng.chance(rt.v.afterburner ? 0.12 : 0.3)) l.progress = Math.max(0, l.progress - 0.7);
  }
}
