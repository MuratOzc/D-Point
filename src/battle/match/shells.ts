import { Quaternion, Vector3 } from 'three';
import { clamp, groupPose, v3, type GroupPose } from '../../core/math.ts';
import type { ArmorPlate } from '../../core/types/armour.ts';
import type { MapProp, PropHit } from '../../world/types.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { SurfaceKind } from '../../core/types/events.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { polyNormal } from '../../content/blueprint.ts';
import { volume } from '../../world/props/yield.ts';
import { KINDS } from '../../world/props/kinds.ts';
import { PLANTS, type PlantKind } from '../../world/props/plants.ts';
import { MATS } from '../../world/structures/materials.ts';
import { penAt, stepShell } from '../ballistics.ts';
import { probeArmor, resolveHit, sweepVehicle } from '../damage/index.ts';
import { blastPart, explode, isExplosive, wound } from './blast.ts';
import { breach, strengthOf } from './breach.ts';
import { ARTY_SHELL, NUKE, REWIND_FADE_S, SHELL_CAP } from './consts.ts';
import { emit, isAir, mountOf, type Blame, type Core, type ShellRt, type VehRt } from './core.ts';
import { Trail, type Shot } from './film.ts';
import { guideShell } from './guide.ts';
import { applyReport } from './kill.ts';
import { hitNuke, stepNuke } from './nuke.ts';
import { posePast, type PastPose } from './poses.ts';
import { knockWreck } from './wrecks.ts';

const spent = new WeakMap<ShellDef, ShellDef>();
function spentDef(d: ShellDef) {
  let s = spent.get(d);
  if (!s) {
    s = { ...d, tntKg: 0, fuseMm: undefined, fuseDelayM: undefined, pen: d.pen.map(([r, p]) => [r, p * 0.3]) };
    spent.set(d, s);
  }
  return s;
}
function lifeOf(d: ShellDef) {
  if (d.type === 'BOMB' || d.type === 'NUKE' || d.type === 'GBU') return 70;
  if (d.guidance) return d.guidance.lifeS;
  if (d.type === 'ROCKET') return 14;
  if (d.caliberMm < 15) return 2.6;
  return d.caliberMm <= 40 ? 4.5 : 14;
}

export interface Launch { shell: ShellDef; by: Blame; pos: Vector3; vel: Vector3; from?: Vector3; advance: number; targetId?: number | null; rewind?: number; shot?: Shot; }
export function launch(c: Core, o: Launch): ShellRt {
  const w = c.world;
  if (c.shells.size >= SHELL_CAP) {
    for (const sh of c.shells.values()) if (sh.s.def.caliberMm <= 40 && !sh.s.def.guidance) { drop(c, sh); break; }
  }
  const id = c.nextId++;
  const sh: ShellRt = {
    s: { id, def: o.shell, ownerId: o.by.vehicleId, team: o.by.team, pos: o.pos.clone(), vel: o.vel.clone(), age: 0, dist: 0, targetId: o.targetId ?? null },
    by: o.by, from: o.from?.clone() ?? null, firstDt: o.advance, life: lifeOf(o.shell), rewind: o.rewind ?? 0,
    guided: !!o.shell.guidance && o.shell.guidance.kind !== 'none', blocked: 0, check: 0, mark: new Vector3(), marked: false, decoy: null, bounced: false, shot: o.shot ?? null, trail: new Trail(o.pos), clear: 0, sinkMs: 0, hp: o.shell.type === 'NUKE' ? NUKE.hp : 0,
  };
  w.shells.set(id, sh.s);
  c.shells.set(id, sh);
  return sh;
}
export function drop(c: Core, sh: ShellRt): void {
  c.shells.delete(sh.s.id);
  c.world.shells.delete(sh.s.id);
}

const prev = new Vector3(), dir = new Vector3(), point = new Vector3(), rel = new Vector3(), shifted = new Vector3();
const q = new Quaternion(), nrm = new Vector3(), a = new Vector3(), b = new Vector3();
const past: PastPose = { pos: new Vector3(), quat: new Quaternion(), turretYaw: 0, gunPitch: 0 };
const keep: PastPose = { pos: new Vector3(), quat: new Quaternion(), turretYaw: 0, gunPitch: 0 };
interface Touch { rt: VehRt; t: number; past: boolean; }
const touches: Touch[] = [];
const DOWN = new Vector3(0, -1, 0);
const isOrdnance = (d: ShellDef) => d.type === 'ATGM' || d.type === 'IRAAM' || d.type === 'ROCKET' || d.type === 'BOMB' || d.type === 'GBU';

export function stepShells(c: Core, dt: number): void {
  let hasNuke = false, hasOrdnance = false;
  for (const sh of c.shells.values()) {
    if (sh.s.def.type === 'NUKE') hasNuke = true;
    else if (isOrdnance(sh.s.def)) hasOrdnance = true;
  }
  for (const sh of c.shells.values()) {
    if (!c.shells.has(sh.s.id)) continue;
    const s = sh.s, def = s.def;
    let h = dt;
    if (sh.firstDt >= 0) { h = sh.firstDt; sh.firstDt = -1; }
    s.age += h;
    if (def.type === 'NUKE') { stepNuke(c, sh, h); continue; }
    if (sh.guided) guideShell(c, sh, h);
    prev.copy(s.pos);
    stepShell(s.pos, s.vel, def, s.age, h, c.world.weather.wind);
    s.dist += prev.distanceTo(s.pos);
    if (sh.from) { prev.copy(sh.from); sh.from = null; }
    if (sweep(c, sh, dt, hasNuke, hasOrdnance)) continue;
    sh.trail.follow(s.age, s.pos);
    if (s.age > sh.life) { expire(c, sh); continue; }
    const lim = c.map.airHalf * 1.35;
    if (Math.abs(s.pos.x) > lim || Math.abs(s.pos.z) > lim || s.pos.y > 16000) drop(c, sh);
  }
}

function expire(c: Core, sh: ShellRt) {
  const { def, pos, dist } = sh.s;
  if (def.guidance || (def.caliberMm >= 20 && def.caliberMm <= 40 && isExplosive(def))) explode(c, pos, { tntKg: Math.max(def.tntKg, 0.04), surface: 'air', by: sh.by, shell: def, skip: -1, dist, from: sh });
  drop(c, sh);
}

function sweep(c: Core, sh: ShellRt, dt: number, hasNuke: boolean, hasOrdnance: boolean) {
  const s = sh.s, def = s.def, map = c.map, w = c.world;
  dir.copy(s.pos).sub(prev);
  const len = dir.length();
  if (len < 1e-5) return false;
  dir.multiplyScalar(1 / len);
  const ground = map.height(s.pos.x, s.pos.z, s.pos.y), clear = s.pos.y - ground, low = Math.min(clear, sh.clear);
  sh.clear = clear;
  let best = len + 1e-6, kind: 'none' | 'ground' | 'water' | 'prop' = 'none', prop: PropHit | null = null;
  if (low < 7) {
    let t = map.raycastTerrain(prev, dir, len);
    if (t < 0 && clear < 0 && map.raycastTerrain(s.pos, DOWN, 0.01) >= 0) t = len;
    if (t >= 0) { best = t; kind = 'ground'; }
  }
  if (s.pos.y < map.waterLevel && prev.y > map.waterLevel) {
    const t = (prev.y - map.waterLevel) / Math.max(prev.y - s.pos.y, 1e-6) * len;
    if (t < best) { best = t; kind = 'water'; }
  }
  if (low < 40) {
    prop = map.raycastProps(prev, dir, Math.min(best, len), w.destroyed, true);
    if (prop && prop.dist < best) { best = prop.dist; kind = 'prop'; } else prop = null;
  }
  const touched = gatherTouches(c, sh, best, dt), reach = Math.min(best, len, touched ? touches[0]!.t : Infinity);
  if (low < 40) graze(c, sh, reach);
  if (hasNuke && hitNuke(c, sh, prev, dir, len, reach, dt, rewindOf(sh))) return true;
  if (hasOrdnance && hitOrdnance(c, sh, len, reach, dt, rewindOf(sh))) return true;
  if (touched) for (const t of touches) if (strike(c, sh, t, dt)) return true;
  if (def.proximityM && proximity(c, sh, Math.min(best, len), dt)) return true;
  if (kind === 'none') return false;
  point.copy(prev).addScaledVector(dir, best);
  if (kind === 'prop') return hitProp(c, sh, prop!);
  const wet = kind === 'water';
  if (wet) nrm.set(0, 1, 0); else map.normal(point.x, point.z, nrm, point.y);
  if (!wet && !isExplosive(def) && glance(c, sh, nrm)) return false;
  burst(c, sh, point, wet ? 'water' : map.surface(point.x, point.z, point.y), v3(nrm), -1);
  drop(c, sh);
  return true;
}

function burst(c: Core, sh: ShellRt, at: Vector3, surface: SurfaceKind, normal: V3, skip: number) {
  const { def, dist } = sh.s;
  emit(c, { t: 'impact', pos: v3(at), normal, surface, shell: def, dir: v3(dir) });
  if (!isExplosive(def) || def.tntKg < GOES_OFF_KG) return;
  a.copy(at).addScaledVector(nrm.set(normal[0], normal[1], normal[2]), 0.15);
  explode(c, a, { tntKg: def.tntKg, surface, by: sh.by, shell: def, skip, dist, from: sh });
}

function glance(c: Core, sh: ShellRt, n: Vector3) {
  const s = sh.s, sin = -dir.dot(n);
  if (sh.bounced || s.def.caliberMm < 20 || sin > 0.12 || sin <= 0 || !c.rng.chance(0.7)) return false;
  emit(c, { t: 'impact', pos: v3(point), normal: v3(n), surface: c.map.surface(point.x, point.z), shell: s.def, dir: v3(dir) });
  deflect(c, sh, n, 0.72);
  return true;
}
function deflect(c: Core, sh: ShellRt, n: Vector3, keepSpeed: number) {
  const s = sh.s, k = s.vel.dot(n);
  s.vel.addScaledVector(n, -k * 1.7).multiplyScalar(keepSpeed);
  s.vel.x += c.rng.gauss() * 6;
  s.vel.y += c.rng.gauss() * 6;
  s.vel.z += c.rng.gauss() * 6;
  sh.trail.corner(s.age, point);
  s.pos.copy(point).addScaledVector(n, 0.25);
  s.def = spentDef(s.def);
  sh.bounced = true;
  sh.guided = false;
  sh.life = Math.min(sh.life, s.age + 2.5);
  sh.clear = 0;
}

const PER_M = new Map<string, number>(Object.values(MATS).map((m) => [m.kind, m.resist])), HP = new Map<string, number>(Object.values(MATS).map((m) => [m.kind, m.hp]));
const stoutness = (p: MapProp) => (p.part ? (strengthOf(p) / HP.get(p.kind)!) ** 0.7 : p.kind === 'rock' ? Math.max(0.3, volume(p) / 3) : 1);
const TNT_KJ = 4184;
const TREE_PART = 0.34;
function shotPart(sh: ShellRt, p: MapProp, pen: number, resist: number, tnt: number, leaves = false) {
  const { bulletHp, shrugMm, leafy } = KINDS[p.kind], { def, vel } = sh.s;
  if (pen + 60 * Math.cbrt(tnt) < shrugMm) return 0;
  const left = pen <= resist || tnt > 0 ? 1 : clamp(0.25 + (1.2 * resist) / pen, 0.25, 1);
  const part = ((def.massKg * vel.lengthSq() * left) / 2000 + tnt * TNT_KJ) / (bulletHp * (leafy ? p.scale ** 2 : stoutness(p)));
  return leaves || (leafy && def.caliberMm < 20 && !!PLANTS[p.kind as PlantKind].crown) ? Math.min(part, TREE_PART) : part;
}
function graze(c: Core, sh: ShellRt, reach: number) {
  const s = sh.s;
  for (let from = 0, i = 0; i < 6; i++) {
    a.copy(prev).addScaledVector(dir, from);
    const hit = c.map.raycastProps(a, dir, reach - from, c.world.destroyed, 'soft');
    if (!hit) return;
    const { resistMm, surface } = KINDS[hit.prop.kind];
    a.addScaledVector(dir, hit.dist);
    if (resistMm > 0 && !hit.leaves) emit(c, { t: 'impact', pos: v3(a), normal: hit.normal, surface, shell: s.def, dir: v3(dir) });
    wound(c, hit.prop, shotPart(sh, hit.prop, penAt(s.def, s.dist), resistMm, 0, hit.leaves), v3(dir));
    from += hit.out + 0.01;
    if (from >= reach) return;
  }
}
const GOES_OFF_KG = 0.03, SHOT_M2 = 1.6;
const SOLID_M = 1.5;
const SPALL = 5.2;
const bore = (c: Core, p: MapProp, part: number, through = 0) => { breach(c, p, point.x, point.y, point.z, Math.max(Math.min(SHOT_M2, 2.5 * part), (Math.PI / 4) * (SPALL * through) ** 2), v3(dir)); };
function hitProp(c: Core, sh: ShellRt, hit: PropHit) {
  const s = sh.s, def = s.def, p = hit.prop, { resistMm, surface } = KINDS[p.kind], through = hit.out - hit.dist, pen = penAt(def, s.dist);
  const resist = p.part ? PER_M.get(p.kind)! * Math.min(through, SOLID_M) : p.deck ? Math.min(resistMm, 120 * through) : resistMm;
  if (isExplosive(def)) {
    if (!p.part) wound(c, p, shotPart(sh, p, pen, resist, def.tntKg) + (def.tntKg >= 0.05 ? blastPart(def.tntKg * 1.6, p.hp) : 0), v3(dir));
    else if (def.tntKg < GOES_OFF_KG) bore(c, p, shotPart(sh, p, pen, resist, def.tntKg));
    burst(c, sh, point, surface, hit.normal, -1);
    drop(c, sh);
    return true;
  }
  emit(c, { t: 'impact', pos: v3(point), normal: hit.normal, surface, shell: def, dir: v3(dir) });
  const part = shotPart(sh, p, pen, resist, 0), bullet = def.caliberMm < 20;
  if (p.part) bore(c, p, bullet ? part : part * Math.min(1, pen / resist) ** 2, pen < resist || bullet ? 0 : def.caliberMm / 1000); else wound(c, p, part, v3(dir));
  if (pen < resist) { drop(c, sh); return true; }
  s.vel.multiplyScalar(Math.max(0.35, 1 - (0.5 * resist) / pen));
  s.pos.copy(point).addScaledVector(dir, through + 0.05);
  if (resist > pen * 0.4) s.def = spentDef(def);
  if (sh.guided) sh.guided = false;
  return false;
}

const rewindOf = (sh: ShellRt) => (sh.rewind > 0 && sh.s.age < REWIND_FADE_S ? sh.rewind * (1 - sh.s.age / REWIND_FADE_S) : 0);
function gatherTouches(c: Core, sh: ShellRt, best: number, dt: number) {
  touches.length = 0;
  const s = sh.s, rewind = rewindOf(sh), arty = s.def.id === ARTY_SHELL.id;
  const mx = (prev.x + s.pos.x) / 2, my = (prev.y + s.pos.y) / 2, mz = (prev.z + s.pos.z) / 2, half = prev.distanceTo(s.pos) / 2;
  for (const rt of c.vehs.values()) {
    const v = rt.v;
    if (!arty && v.id === s.ownerId) continue;
    const slack = half + rt.radius + v.vel.length() * (dt + rewind);
    const dx = v.pos.x - mx, dy = v.pos.y - my, dz = v.pos.z - mz;
    if (dx * dx + dy * dy + dz * dz > slack * slack) continue;
    const friendlyAir = isAir(rt.def) && (rt.dead || (!arty && v.team === s.team));
    if (friendlyAir) continue;
    const back = (rewind > 0 || remote(c, rt)) && !rt.dead && posePast(c, rt, rewind, past);
    if (back) swapIn(v);
    shifted.copy(prev).addScaledVector(v.vel, dt);
    const t = sweepVehicle(v, rt.def, shifted, s.pos);
    if (back) swapOut(v);
    if (t >= 0 && t <= best) touches.push({ rt, t, past: back });
  }
  if (touches.length > 1) touches.sort((p, r) => p.t - r.t);
  return touches.length > 0;
}
const remote = (c: Core, rt: VehRt) => c.external && c.history && !rt.v.bot;
function swapIn(v: VehicleState) {
  keep.pos.copy(v.pos); keep.quat.copy(v.quat); keep.turretYaw = v.turretYaw; keep.gunPitch = v.gunPitch;
  v.pos.copy(past.pos); v.quat.copy(past.quat); v.turretYaw = past.turretYaw; v.gunPitch = past.gunPitch;
}
function swapOut(v: VehicleState) {
  v.pos.copy(keep.pos); v.quat.copy(keep.quat); v.turretYaw = keep.turretYaw; v.gunPitch = keep.gunPitch;
}
function toHull(v: VehicleState, p: Vector3, d: Vector3) {
  q.copy(v.quat).invert();
  return { o: v3(a.copy(p).sub(v.pos).applyQuaternion(q)), d: v3(b.copy(d).applyQuaternion(q)) };
}

function strike(c: Core, sh: ShellRt, touch: Touch, dt: number) {
  const { rt } = touch, { v, def: vd } = rt, s = sh.s, w = c.world;
  const back = touch.past && posePast(c, rt, rewindOf(sh), past);
  if (back) swapIn(v);
  const done = (() => {
    shifted.copy(prev).addScaledVector(v.vel, dt);
    rel.copy(s.pos).sub(shifted).normalize();
    point.copy(shifted).addScaledVector(rel, touch.t);
    if (rt.dead || (s.def.id !== ARTY_SHELL.id && v.team === s.team)) {
      const h = toHull(v, shifted, rel), pr = probeArmor(vd, v.turretYaw, v.gunPitch, h.o, h.d, s.def, s.dist);
      if (pr) nrm.set(pr.normal[0], pr.normal[1], pr.normal[2]).applyQuaternion(v.quat); else nrm.copy(rel).negate();
      knockWreck(rt, point, rel, s.def.massKg * s.vel.length());
      burst(c, sh, point, 'metal', v3(nrm), v.id);
      drop(c, sh);
      return true;
    }
    const rep = resolveHit(v, vd, s.def, point, s.vel, { reportId: c.nextId++, time: w.time, shooter: w.vehicles.get(s.ownerId) ?? null, dist: s.dist, rng: c.rng });
    if (!rep) return false;
    const plate = rep.plates[0];
    a.set(rep.entry[0], rep.entry[1], rep.entry[2]).applyQuaternion(v.quat).add(v.pos);
    point.copy(a);
    plateNormal(v, vd, plate?.plateId, rel, nrm);
    const outcome = rep.outcome;
    emit(c, { t: 'armorHit', pos: v3(point), normal: v3(nrm), outcome, shell: s.def, victimId: v.id, dir: v3(rel), hull: rep.entry });
    const n = nrm.clone(), at = point.clone();
    applyReport(c, rt, rep, sh.by, sh);
    knockWreck(rt, at, rel, s.def.massKg * s.vel.length());
    if (outcome === 'ricochet' && !sh.bounced && !isExplosive(s.def)) {
      point.copy(at);
      deflect(c, sh, n, 0.55);
      return true;
    }
    if (isExplosive(s.def) && s.def.tntKg >= 0.03) explode(c, at.addScaledVector(n, 0.1), { tntKg: s.def.tntKg, surface: 'metal', by: sh.by, shell: s.def, skip: v.id, dist: s.dist, from: sh });
    drop(c, sh);
    return true;
  })();
  if (back) swapOut(v);
  return done;
}

const pose: GroupPose = { pos: new Vector3(), quat: new Quaternion() };
const plateIndex = new WeakMap<VehicleDef, Map<string, { p: ArmorPlate; n: V3 }>>();
function plateNormal(v: VehicleState, def: VehicleDef, id: string | undefined, incoming: Vector3, out: Vector3) {
  let m = plateIndex.get(def);
  if (!m) plateIndex.set(def, (m = new Map(def.plates.map((p) => [p.id, { p, n: polyNormal(p.verts) }]))));
  const e = id === undefined ? undefined : m.get(id);
  if (!e) { out.copy(incoming).negate(); return; }
  out.set(e.n[0], e.n[1], e.n[2]).applyQuaternion(groupPose(v, mountOf(def), e.p.group, pose).quat);
  if (out.dot(incoming) > 0) out.negate();
}

function hitOrdnance(c: Core, sh: ShellRt, len: number, maxDist: number, dt: number, rewind: number): boolean {
  const s = sh.s, def = s.def;
  if (def.type === 'NUKE' || def.type === 'BOMB' || def.type === 'GBU') return false;
  let target: ShellRt | null = null, bestT = maxDist;
  const prox = def.proximityM && s.dist >= 60 ? def.proximityM : 0;
  for (const o of c.shells.values()) {
    if (o === sh || o.s.team === s.team || !isOrdnance(o.s.def)) continue;
    const r = (o.s.def.type === 'BOMB' || o.s.def.type === 'GBU' ? 1.6 : 1.35) + prox;
    a.copy(o.s.pos);
    if (rewind > 0) a.addScaledVector(o.s.vel, -rewind);
    shifted.copy(prev).addScaledVector(o.s.vel, dt);
    rel.copy(s.pos).sub(shifted);
    const lenSq = rel.lengthSq(), frac = lenSq > 1e-8 ? clamp(b.copy(a).sub(shifted).dot(rel) / lenSq, 0, 1) : 0;
    const dist = frac * len;
    if (dist > bestT || b.copy(shifted).addScaledVector(rel, frac).distanceToSquared(a) > r * r) continue;
    bestT = dist;
    target = o;
  }
  if (!target) return false;
  point.copy(prev).addScaledVector(dir, bestT);
  nrm.copy(point).sub(target.s.pos);
  if (nrm.lengthSq() > 1e-8) nrm.normalize(); else nrm.copy(dir).negate();
  emit(c, { t: 'impact', pos: v3(point), normal: v3(nrm), surface: 'metal', shell: def, dir: v3(dir) });
  const at = target.s.pos.clone();
  drop(c, sh);
  drop(c, target);
  explode(c, at, { tntKg: Math.max(target.s.def.tntKg, 0.5), surface: 'air', by: sh.by, shell: target.s.def, skip: -1, dist: target.s.dist, from: target });
  return true;
}

function proximity(c: Core, sh: ShellRt, max: number, dt: number) {
  const s = sh.s, def = s.def;
  if (s.dist < 60) return false;
  for (const rt of c.vehs.values()) {
    const v = rt.v;
    if (rt.dead || !isAir(rt.def) || v.team === s.team || v.invulnerableUntil > c.world.time) continue;
    const at0 = remote(c, rt) && posePast(c, rt, 0, past) ? past.pos : v.pos;
    shifted.copy(prev).addScaledVector(v.vel, dt);
    rel.copy(s.pos).sub(shifted);
    const len = rel.length() || 1e-6;
    rel.multiplyScalar(1 / len);
    const t = a.copy(at0).sub(shifted).dot(rel);
    if (t < 0 || t > Math.min(len, max + v.vel.length() * dt)) continue;
    a.copy(shifted).addScaledVector(rel, t);
    if (a.distanceTo(at0) > def.proximityM! + Math.min(rt.def.dims[2] * 0.3, 4)) continue;
    const at = a.clone();
    explode(c, at, { tntKg: def.tntKg, surface: 'air', by: sh.by, shell: def, skip: -1, dist: s.dist, from: sh });
    drop(c, sh);
    return true;
  }
  return false;
}
