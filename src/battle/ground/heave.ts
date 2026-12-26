import type { BattleMap, MapProp, PropKind } from '../../world/types.ts';
import type { Crater, VehicleState } from '../../core/types/state.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import { clamp } from '../../core/math.ts';
import { ROAM_M, TRACK_M, heftOf, keptBy } from '../../world/props/heft.ts';
import { boundsOf, topOf, type Bounds } from '../../world/props/shape.ts';
import { pushT } from '../../world/structures/rules.ts';
import { inPlaceOf, leaningOn } from './collide.ts';

export interface Heaved { moves: Crater[]; broken: number[]; }
const LEAD_S = 0.45, LEAST_M = 0.2, MOST_M = 4.5, ROW = 3, MU_G = 6;
const RISE = 0.45, TURN_MOST = 0.35, RAISED_M = 0.35;
const cm = (v: number) => Math.round(v * 100) / 100, b: Bounds = { x: 0, z: 0, hx: 0, hz: 0, y0: 0, y1: 0 }, near: MapProp[] = [];

function bed(map: BattleMap, destroyed: ReadonlySet<number>, p: MapProp, x: number, z: number, skip: ReadonlySet<number>): number {
  let y = map.height(x, z, p.y + 0.5);
  for (const q of map.queryProps(x, z, 0.3, near)) if (q.solid && !skip.has(q.id) && !destroyed.has(q.id)) { const top = topOf(q); if (top <= p.y + 0.3) y = Math.max(y, top); }
  return y;
}
const TORN = new Set<PropKind>(['hulk', 'lander']);
const low = (p: MapProp, tip = p.tip) => (tip === 0 ? -(TRACK_M[p.kind] ?? 0) : 0);
export function at(map: BattleMap, p: MapProp, x: number, y: number, z: number, yaw: number, tip: number): MapProp {
  const c = Math.cos(yaw), s = Math.sin(yaw), [hx, , hz] = p.half, up = (u: number, v: number) => map.height(x + u * c + v * s, z - u * s + v * c, y + 0.5), rise = (d: number) => cm(clamp(d, -0.4, 0.4));
  const level = Math.abs(map.height(x, z, y + 0.5) - y) > 0.6;
  const q: MapProp = { ...p, x: cm(x), y: cm(y), z: cm(z), yaw: cm(yaw), tip, lean: level ? [0, 0] : [rise((up(hx, 0) - up(-hx, 0)) / (2 * hx)), rise((up(0, hz) - up(0, -hz)) / (2 * hz))] };
  return tip === (p.tip ?? 0) ? q : { ...q, y: cm(2 * y - boundsOf(q, b).y0 - (TORN.has(p.kind) ? 0.28 : 0.06)) };
}
export const shifted = (p: MapProp): Crater => ({ x: p.x, z: p.z, radius: 0, depth: 0, shift: { id: p.id, y: p.y, yaw: p.yaw, tip: p.tip ?? 0, lean: p.lean ?? [0, 0] } });

export interface Way { dx: number; dz: number; step: number; turn: number; roll: number; power: number; }
export function slide(map: BattleMap, destroyed: ReadonlySet<number>, p: MapProp, w: Way, free: (p: MapProp) => boolean, going: ReadonlySet<number> = new Set()): Heaved | null {
  const with1 = new Set(going).add(p.id), riders = (map.holds?.get(p.id) ?? []).map((h) => h.prop).filter((q) => !with1.has(q.id) && !destroyed.has(q.id) && q.y > p.y + RAISED_M);
  for (const q of riders) with1.add(q.id);
  const rest = p.y - low(p) - bed(map, destroyed, p, p.x, p.z, with1), sunk = Math.abs(rest) < 0.6 ? rest : 0, beside = new Map(inPlaceOf(p, map, destroyed, with1).map((q) => [q.prop.id, q.depth]));
  for (const part of [1, 0.5, 0.25]) {
    const step = w.step * part, x = p.x + w.dx * step, z = p.z + w.dz * step, tip = (p.tip ?? 0) + (part === 1 ? w.roll : 0), y = bed(map, destroyed, p, x, z, with1) + sunk + low(p, tip), q = at(map, p, x, y, z, p.yaw + w.turn * part, tip);
    if (step < 0.08) return null;
    if (y - p.y > RISE * step + 0.3 || (map.strayed?.(p, q.x, q.z) ?? 0) > ROAM_M || !free(q)) continue;
    const out: Heaved = { moves: [shifted(q)], broken: [] };
    let clear = true;
    for (const { prop: k, depth } of inPlaceOf(q, map, destroyed, with1)) {
      if (depth <= (beside.get(k.id) ?? 0) + 0.02) continue;
      const own = heftOf(k);
      if (own && with1.size < ROW + riders.length) {
        const next = slide(map, destroyed, k, { ...w, step, turn: 0, roll: 0, power: w.power - 0.5 * own }, free, with1);
        if (next) { out.moves.push(...next.moves); out.broken.push(...next.broken); continue; }
      }
      if (k.crushT * (own ? 1.4 : 1.1) <= w.power) { out.broken.push(k.id); continue; }
      clear = false;
      break;
    }
    if (!clear) continue;
    for (const r of riders) {
      if (!heftOf(r)) { out.broken.push(r.id); continue; }
      out.moves.push(shifted(w.roll ? at(map, r, r.x, map.height(r.x, r.z, p.y + 0.5), r.z, r.yaw, r.tip ?? 0) : at(map, r, r.x + w.dx * step, r.y + y - p.y, r.z + w.dz * step, r.yaw, r.tip ?? 0)));
    }
    return out;
  }
  return null;
}

export function heave(v: VehicleState, def: GroundDef, map: BattleMap, destroyed: ReadonlySet<number>, p: MapProp, free: (p: MapProp) => boolean): Heaved | null {
  const on = leaningOn(v, def, p), heft = heftOf(p);
  if (!on) return null;
  const sp = Math.hypot(v.vel.x, v.vel.z), ax = -on.nx + (sp > 0.5 ? (0.7 * v.vel.x) / sp : 0), az = -on.nz + (sp > 0.5 ? (0.7 * v.vel.z) / sp : 0), l = Math.hypot(ax, az);
  if (l < 0.3) return null;
  const dx = ax / l, dz = az / l, along = Math.max(0, v.vel.x * dx + v.vel.z * dz), k = keptBy(def.massT, heft);
  const step = clamp(LEAST_M + along * LEAD_S + (k * along * along) / (4 * MU_G), LEAST_M, MOST_M);
  boundsOf(p, b);
  const long = Math.max(b.hx, b.hz), rx = on.x - b.x, rz = on.z - b.z, turn = clamp(((rz * dx - rx * dz) / long) * (step / long) * 0.8, -TURN_MOST, TURN_MOST);
  return slide(map, destroyed, p, { dx, dz, step, turn, roll: 0, power: pushT(def.massT, along / k) }, free);
}

export function toss(map: BattleMap, destroyed: ReadonlySet<number>, p: MapProp, dose: number, dx: number, dz: number, free: (p: MapProp) => boolean): Heaved | null {
  const heft = heftOf(p), step = Math.min(MOST_M, (4.5 * dose) / heft);
  if (step < 0.15) return null;
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw), [hx, , hz] = p.half, long = hz >= hx, side = long ? dx * c - dz * s : dx * s + dz * c;
  const roll = dose > 1 + 0.22 * heft && Math.abs(side) > 0.5 ? (long ? -Math.sign(side) : Math.sign(side)) : 0;
  return slide(map, destroyed, p, { dx, dz, step, turn: clamp(side * (1 - Math.abs(side)) * step * 0.3, -TURN_MOST, TURN_MOST), roll, power: 6 * dose }, free);
}
