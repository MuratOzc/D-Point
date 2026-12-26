import { Quaternion, Vector3 } from 'three';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { MapProp } from '../../world/types.ts';
import { breakIce, breaksDeck, canGiveWay, closingOn, givesWay } from '../ground/collide.ts';
import { stacked } from '../ground/ram.ts';
import { groundSpec } from '../ground/spec.ts';
import { trampleCells } from './structures.ts';
import { emit, isAir, blameOf, type Blame, type Core, type VehRt } from './core.ts';
import { heftOf } from '../../world/props/heft.ts';
import { destroyProp } from './blast.ts';
import { collided } from './film.ts';
import { overrun } from './heavy.ts';
import { killVehicle } from './kill.ts';
import { posePast, type PastPose } from './poses.ts';

const REPORT_M = 4;
const d = new Vector3(), near: MapProp[] = [];

export function jolt(c: Core, rt: VehRt, k: number, by: Blame | null): void {
  const { v, def } = rt;
  if (rt.dead || k <= 0 || v.invulnerableUntil > c.world.time) return;
  def.modules.forEach((m, i) => {
    if (m.type !== 'track_l' && m.type !== 'track_r') return;
    const st = v.modules[i], was = st.hp;
    st.hp = Math.max(0, was - st.max * k * c.rng.range(0.3, 1.1));
    if (was > 0 && st.hp <= 0) emit(c, { t: 'track', vehicleId: v.id, side: m.type === 'track_l' ? 'l' : 'r' });
  });
  for (const m of v.crew) if (m.hp > 0) m.hp = Math.max(k > 0.7 ? 0 : 0.1, m.hp - k * c.rng.range(0, 0.55));
  if (!by || by.team === v.team) return;
  const e = rt.damage.get(by.playerId) ?? { by, amount: 0, at: 0 };
  e.by = by;
  e.amount += k * 0.4;
  e.at = c.world.time;
  rt.damage.set(by.playerId, e);
  rt.lastHitBy = e;
}
export function ram(c: Core, rt: VehRt, hit: { id: number; speed: number }): void {
  const o = c.vehs.get(hit.id);
  if (!o || o.dead || hit.speed < 5 || isAir(o.def) || isAir(rt.def) || o.v.team === rt.v.team) return;
  const k = (hit.speed - 4) / 13, sum = rt.def.massT + o.def.massT;
  collided(c, o, rt, hit.speed);
  collided(c, rt, o, hit.speed);
  jolt(c, o, Math.min(1, k * (rt.def.massT / sum) * 1.4), blameOf(rt.v, 'Ramming'));
  jolt(c, rt, Math.min(1, k * (o.def.massT / sum) * 0.9), blameOf(o.v, 'Ramming'));
}

const GAP_M = 0.45, RAM_PAUSE_S = 1.5, REACH_M = 14;
interface Box { x: number; z: number; fx: number; fz: number; hw: number; hl: number; }
const boxA: Box = { x: 0, z: 0, fx: 0, fz: 1, hw: 0, hl: 0 }, boxB: Box = { ...boxA };
const past: PastPose = { pos: new Vector3(), quat: new Quaternion(), turretYaw: 0, gunPitch: 0 };
function box(rt: VehRt, at: Pick<PastPose, 'pos' | 'quat'>, out: Box): Box {
  const spec = groundSpec(rt.def as GroundDef);
  d.set(0, 0, 1).applyQuaternion(at.quat).setY(0).normalize();
  return Object.assign(out, { x: at.pos.x, z: at.pos.z, fx: d.x, fz: d.z, hw: spec.halfW + GAP_M / 2, hl: spec.halfL + GAP_M / 2 });
}
function contactAxis(a: Box, b: Box): [number, number] | null {
  let least = Infinity, out: [number, number] | null = null;
  for (const [nx, nz] of [[a.fx, a.fz], [a.fz, -a.fx], [b.fx, b.fz], [b.fz, -b.fx]] as const) {
    const span = (r: Box) => Math.abs(r.fx * nx + r.fz * nz) * r.hl + Math.abs(r.fz * nx - r.fx * nz) * r.hw;
    const dist = (a.x - b.x) * nx + (a.z - b.z) * nz, depth = span(a) + span(b) - Math.abs(dist);
    if (depth <= 0) return null;
    if (depth < least) { least = depth; out = dist < 0 ? [-nx, -nz] : [nx, nz]; }
  }
  return out;
}
function speedAlong(rt: VehRt, nx: number, nz: number) {
  let best = rt.v.vel.x * nx + rt.v.vel.z * nz;
  for (const r of rt.recent ?? []) best = Math.max(best, r.vel.x * nx + r.vel.z * nz);
  return best;
}
function touching(c: Core, rt: VehRt, o: VehRt): [number, number] | null {
  const a = box(rt, rt.v, boxA), late = (c.world.players.get(rt.v.playerId)?.ping ?? 0) / 1000;
  return contactAxis(a, box(o, o.v, boxB)) ?? (late > 0 && posePast(c, o, late, past) ? contactAxis(a, box(o, past, boxB)) : null);
}
export function ramRemote(c: Core, rt: VehRt): void {
  if (isAir(rt.def)) return;
  for (const o of c.vehs.values()) {
    if (o === rt || o.dead || isAir(o.def) || o.v.team === rt.v.team || stacked(rt.v, o.v) || Math.hypot(o.v.pos.x - rt.v.pos.x, o.v.pos.z - rt.v.pos.z) > REACH_M) continue;
    const n = touching(c, rt, o), now = c.world.time;
    if (!n || now - (rt.rammedAt?.get(o.v.id) ?? -9) < RAM_PAUSE_S) continue;
    const mine = speedAlong(rt, -n[0], -n[1]), theirs = speedAlong(o, n[0], n[1]);
    if (mine + theirs < 5) continue;
    (rt.rammedAt ??= new Map()).set(o.v.id, now);
    (o.rammedAt ??= new Map()).set(rt.v.id, now);
    if (mine >= theirs) ram(c, rt, { id: o.v.id, speed: mine + theirs }); else ram(c, o, { id: rt.v.id, speed: mine + theirs });
    if (rt.dead) return;
  }
}
export function landRemote(c: Core, rt: VehRt): void {
  const r = rt.recent;
  if (isAir(rt.def) || !r || !rt.v.grounded || !r.some((x) => !x.grounded)) return;
  const fall = r.filter((x) => !x.grounded), sink = Math.max(...fall.map((x) => -x.vel.y));
  r.length = 0;
  if (fall.length > 2 && sink > 6) jolt(c, rt, Math.min(1, (sink - 5) / 11), null);
}

const ICE_LAG = 0.6;
export function trample(c: Core, rt: VehRt, dt: number): void {
  trampleCells(c, rt);
  if (!isAir(rt.def)) for (const p of [...breakIce(rt.v, rt.def, (rt.ice ??= { strain: 0 }), c.map, c.world.destroyed, dt * ICE_LAG)]) destroyProp(c, p.id, along(rt));
  if (isAir(rt.def) || rt.v.vel.lengthSq() < 1) return;
  const { v, def } = rt;
  for (const p of c.map.queryProps(v.pos.x, v.pos.z, Math.hypot(def.dims[0], def.dims[2]) / 2 + 0.3, near).slice()) {
    if (p.part || p.floe || c.world.destroyed.has(p.id)) continue;
    if (p.deck && breaksDeck(p, v, def)) { destroyProp(c, p.id, along(rt)); continue; }
    if (p.kind === 'icesheet' || heftOf(p) || !canGiveWay(p, def.massT)) continue;
    const closing = closingOn(v, def, p, 0.15);
    if (closing !== null && givesWay(p, def.massT * 1.1, closing + 1.5)) destroyProp(c, p.id, along(rt));
  }
}
export function runDown(c: Core, rt: VehRt, ids: readonly number[]): void {
  const { v, def } = rt;
  if (isAir(def)) return;
  const at = c.map.queryProps(v.pos.x, v.pos.z, Math.hypot(def.dims[0], def.dims[2]) / 2 + REPORT_M, near).filter((p) => canGiveWay(p, def.massT) && ids.includes(p.id));
  for (const p of at) overrun(c, rt, p.id);
}
export function along(rt: VehRt): [number, number, number] {
  d.copy(rt.v.vel).setY(0);
  if (d.lengthSq() < 1e-4) d.set(0, 0, 1).applyQuaternion(rt.v.quat);
  d.normalize();
  return [d.x, d.y, d.z];
}

export function airCollisions(c: Core, rt: VehRt): void {
  const { v, def } = rt;
  for (const o of c.vehs.values()) {
    if (o === rt || o.dead || rt.dead) continue;
    const air = isAir(o.def), reach = def.dims[2] * 0.36 + (air ? o.def.dims[2] * 0.36 : 1.6);
    if (Math.abs(o.v.pos.y - v.pos.y) > reach || o.v.pos.distanceToSquared(v.pos) > reach * reach || ((o.v.grounded && (v.grounded || (def.kind === 'air' && def.rotor && !air))) && v.vel.distanceToSquared(o.v.vel) < (v.grounded ? 60 : 144))) continue;
    const foe = o.v.team !== v.team;
    if (air || foe) collided(c, o, rt);
    collided(c, rt, o);
    if (air) killVehicle(c, o, 'crash', foe ? blameOf(v, 'Collision') : null);
    else if (foe) jolt(c, o, 1, blameOf(v, 'Collision'));
    killVehicle(c, rt, 'crash', foe ? blameOf(o.v, 'Collision') : null);
    return;
  }
}
