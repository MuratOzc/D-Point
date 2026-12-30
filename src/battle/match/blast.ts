import { Vector3 } from 'three';
import { clamp, v3 } from '../../core/math.ts';
import type { Crater } from '../../core/types/state.ts';
import type { MapProp } from '../../world/types.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { SurfaceKind } from '../../core/types/events.ts';
import type { V3 } from '../../core/types/ids.ts';
import { resolveBlast } from '../damage/index.ts';
import { gapTo, topOf } from '../../world/props/shape.ts';
import { blastCells, cellGone, deckGone, douse } from './structures.ts';
import { ARTY_SHELL, CRATER_CAP, CRATER_MIN_TNT, lastStand } from './consts.ts';
import { emit, type Blame, type Core, type ShellRt } from './core.ts';
import { drop, tossed } from './heavy.ts';
import { applyReport } from './kill.ts';
import { blowWrecks } from './wrecks.ts';

const EXPLOSIVE = new Set<ShellDef['type']>(['HE', 'HEAT', 'HESH', 'HEVT', 'ATGM', 'ROCKET', 'BOMB', 'GBU', 'IRAAM', 'NUKE']);
export const isExplosive = (s: ShellDef): boolean => EXPLOSIVE.has(s.type) || (s.type === 'SAP' && s.tntKg >= 0.02);

const SOFT_SURFACE = new Set<SurfaceKind | 'air'>(['dirt', 'grass', 'sand', 'snow', 'road', 'rock']);

const DROPS: V3 = [0, -0.3, 0];
export function destroyProp(c: Core, id: number, dir: V3): boolean {
  if (c.world.destroyed.has(id)) return false;
  c.world.destroyed.add(id);
  douse(c, id);
  emit(c, { t: 'prop', propId: id, dir });
  const p = c.map.props[id];
  if (p?.part) cellGone(c, p, dir); else if (p?.deck) deckGone(c, p);
  for (const { prop, by } of c.map.holds?.get(id) ?? []) if (by.some((g) => g.length && g.every((k) => c.world.destroyed.has(k)))) if (!drop(c, prop)) destroyProp(c, prop.id, DROPS);
  return true;
}

export function wound(c: Core, p: MapProp, part: number, dir: V3): boolean {
  if (!(part > 0) || c.world.destroyed.has(p.id)) return false;
  const sum = (c.wear.get(p.id) ?? 0) + part;
  if (sum < 1) { c.wear.set(p.id, sum); return false; }
  c.wear.delete(p.id);
  return destroyProp(c, p.id, dir);
}
export const blastPart = (dose: number, hp: number): number => (dose >= hp ? 1 : dose < 0.2 * hp ? 0 : (dose / hp) ** 2);

const near: MapProp[] = [];
const toV = new Vector3(), eye = new Vector3(), centre = new Vector3();
export interface Blast { tntKg: number; surface: SurfaceKind | 'air'; by: Blame; shell: ShellDef | null; skip: number; dist: number; from?: ShellRt; }

export function explode(c: Core, pos: Vector3, b: Blast): void {
  const { tntKg: tnt, by } = b, w = c.world, root = Math.cbrt(Math.max(tnt, 1e-4)), shell = b.shell ?? ARTY_SHELL, arty = b.shell?.id === ARTY_SHELL.id;
  centre.copy(pos);
  if (tnt >= 0.04) emit(c, { t: 'explosion', pos: v3(centre), tntKg: tnt, surface: b.surface });
  if (w.phase === 'ended' && !lastStand(w)) return;
  if (tnt >= 0.03) {
    const reach = 9 * root + 2, shooter = w.vehicles.get(by.vehicleId) ?? null;
    eye.copy(centre).setY(centre.y + 0.6);
    for (const rt of [...c.vehs.values()]) {
      const v = rt.v;
      if (rt.dead || v.id === b.skip || v.invulnerableUntil > w.time || (!arty && v.team === by.team && v.playerId !== by.playerId)) continue;
      const d = v.pos.distanceTo(centre);
      if (d > reach + rt.radius) continue;
      let force = tnt;
      if (d > rt.radius + 1 && b.surface !== 'air') {
        toV.copy(v.pos).setY(v.pos.y + rt.def.dims[1] * 0.6).sub(eye);
        const len = toV.length();
        if (c.map.raycastTerrain(eye, toV.normalize(), len) >= 0) force *= 0.3;
      }
      const rep = resolveBlast(v, rt.def, shell, centre, force, { reportId: c.nextId++, time: w.time, shooter, dist: b.dist, rng: c.rng });
      if (rep) applyReport(c, rt, rep, by, b.from);
    }
  }
  if (tnt >= 0.03) blowWrecks(c, centre, tnt);
  if (tnt >= 0.08 && b.surface !== 'water') blastProps(c, centre, tnt, root);
  if (tnt >= HOLE_MIN_TNT) pierce(c, centre, root);
  if (b.surface !== 'water') blastCells(c, centre, tnt);
  if (tnt >= CRATER_MIN_TNT && SOFT_SURFACE.has(b.surface)) dig(c, centre, root);
}
function blastProps(c: Core, pos: Vector3, tnt: number, root: number): void {
  let budget = 48;
  for (const p of c.map.queryProps(pos.x, pos.z, 3.2 * root, near)) {
    if (budget <= 0) return;
    if (p.part || p.floe || !Number.isFinite(p.hp) || c.world.destroyed.has(p.id)) continue;
    const dx = p.x - pos.x, dz = p.z - pos.z, d = gapTo(p, pos.x, pos.y, pos.z);
    if (pos.y > topOf(p) + 2 * root) continue;
    const l = Math.hypot(dx, dz) || 1, dose = tnt / (1 + (d / root) ** 2);
    if (wound(c, p, blastPart(dose, p.hp), [dx / l, 0.2, dz / l])) budget--; else tossed(c, p, dose, dx / l, dz / l);
  }
}
const HOLE_MIN_TNT = 0.05, HOLE_CAP = 160, tenth = (v: number) => Math.round(v * 10) / 10;
function pierce(c: Core, pos: Vector3, root: number) {
  const { ice } = c.map, w = c.world, holes = ice?.holes;
  if (!ice || !holes || holes.length >= HOLE_CAP || Math.abs(pos.y - ice.y) > 0.8 * root + 0.3) return;
  const radius = tenth(clamp(0.95 * root, 0.4, 14)), hole: Crater = { x: tenth(pos.x), z: tenth(pos.z), radius, depth: 0 };
  if (holes.some((h) => Math.hypot(h.x - hole.x, h.z - hole.z) < h.radius - 0.7 * radius)) return;
  let whole = !!c.map.deckAt!(hole.x, hole.z, ice.y)?.floe;
  for (let a = 0; a < 6.2 && !whole; a += 0.7) whole = !!c.map.deckAt!(hole.x + Math.cos(a) * radius, hole.z + Math.sin(a) * radius, ice.y)?.floe;
  if (!whole) return;
  w.craters.push(hole);
  c.map.applyCrater(hole);
  emit(c, { t: 'crater', crater: hole });
  for (const p of c.map.queryProps(hole.x, hole.z, radius * 1.2, []).filter((q) => q.floe && !w.destroyed.has(q.id))) if (ice.left(p) < 0.28) destroyProp(c, p.id, [0, 0.2, 0]);
}
function dig(c: Core, pos: Vector3, root: number) {
  const w = c.world, holes = w.craters.filter((k) => k.depth > 0);
  if (holes.length >= CRATER_CAP) return;
  const radius = clamp(1.05 * root, 0.7, 14);
  if (holes.some((k) => Math.hypot(k.x - pos.x, k.z - pos.z) < k.radius * 0.5 && k.radius >= radius * 0.8)) return;
  const crater: Crater = { x: pos.x, z: pos.z, radius, depth: radius * 0.34 };
  w.craters.push(crater);
  c.map.applyCrater(crater);
  emit(c, { t: 'crater', crater });
  for (const p of c.map.queryProps(pos.x, pos.z, radius * 0.5, [])) drop(c, p);
}
