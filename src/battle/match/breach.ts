import { clamp } from '../../core/math.ts';
import type { Crater } from '../../core/types/state.ts';
import type { MapProp } from '../../world/types.ts';
import type { V3 } from '../../core/types/ids.ts';
import { record } from '../../world/props/heft.ts';
import { beside } from '../../world/structures/holes.ts';
import { destroyProp, wound } from './blast.ts';
import { emit, type Core } from './core.ts';

const SHARE = 0.42, PIER = 0.8;
const LEAST_M = 0.2, DEEP = 0.7, GROWN = 1.22, CAP = 600;
const BOWL = 0.55, CRATER_M = 0.9;
export interface Bite { x: number; y: number; z: number; r: number; told: number; }

export const faceM2 = ({ half: [x, y, z] }: MapProp): number => (4 * x * y * z) / Math.min(x, y, z);
export const strengthOf = (p: MapProp): number => p.hp / clamp(faceM2(p) / 2.5, 0.4, 1.8);

function inside(p: MapProp, x: number, y: number, z: number): V3 {
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw), dx = x - p.x, dz = z - p.z, [hx, hy, hz] = p.half, thin = Math.min(hx, hy, hz);
  const u = hx === thin ? 0 : clamp(dx * c - dz * s, -hx, hx), v = hz === thin ? 0 : clamp(dx * s + dz * c, -hz, hz), rise = hy === thin ? 0 : clamp(y - p.y - hy - (p.slope ?? 0) * v, -hy, hy);
  return [p.x + u * c + v * s, p.y + hy + (p.slope ?? 0) * v + rise, p.z - u * s + v * c];
}

function onto(p: MapProp, x: number, y: number, z: number): V3 {
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw), dx = x - p.x, dz = z - p.z, [hx, hy, hz] = p.half, rise = p.slope ?? 0;
  let u = clamp(dx * c - dz * s, -hx, hx), h = clamp(y - p.y - hy - rise * (dx * s + dz * c), -hy, hy), v = clamp(dx * s + dz * c, -hz, hz);
  if (p.drum === 'y') { const k = Math.min(1, Math.min(hx, hz) / (Math.hypot(u, v) || 1)); u *= k; v *= k; }
  if (p.drum === 'x') { const k = Math.min(1, hy / (Math.hypot(h, v) || 1)); h *= k; v *= k; }
  return [p.x + u * c + v * s, p.y + hy + rise * v + h, p.z - u * s + v * c];
}

export function breach(c: Core, p: MapProp, x: number, y: number, z: number, area: number, dir: V3): boolean {
  if (!(area > 0) || c.world.destroyed.has(p.id)) return false;
  const face = faceM2(p), { cell, of } = p.part!, q = c.map.buildings![of].shape.cells[cell], flat = q.form.t === 'panel' || q.form.t === 'roof' || q.form.t === 'floor';
  if (wound(c, p, area / (SHARE * face), dir)) return true;
  if (face < (flat ? 1 : 0.12)) return false;
  const at = (flat ? inside : onto)(p, x, y, z), list = c.ruins.bites.get(p.id) ?? [], more = (area * (flat ? 1 : BOWL)) / Math.PI, reach = Math.sqrt(more);
  let b = list.find((k) => Math.hypot(k.x - at[0], k.y - at[1], k.z - at[2]) < 0.75 * (k.r + reach));
  if (b) b.r = Math.sqrt(b.r * b.r + more); else {
    b = { x: cm(at[0]), y: cm(at[1]), z: cm(at[2]), r: reach, told: 0 };
    list.push(b);
    c.ruins.bites.set(p.id, list);
  }
  if (q.form.t === 'panel' && b.r > PIER * Math.max(p.half[0], p.half[2])) return destroyProp(c, p.id, dir);
  if (!flat) b.r = Math.min(b.r, CRATER_M);
  if (b.r < Math.max(LEAST_M, flat ? DEEP * Math.min(...p.half) : 0) || b.r < GROWN * b.told || c.ruins.holes >= CAP) return false;
  const grown = Math.PI * (b.r * b.r - b.told * b.told), crater: Crater = { x: b.x, z: b.z, radius: cm(b.r), depth: 0, wall: { id: p.id, y: b.y } };
  b.told = b.r;
  c.ruins.holes++;
  record(c.world.craters, crater);
  c.map.applyCrater(crater);
  emit(c, { t: 'crater', crater });
  for (const { prop, gap } of beside(c.map, p, b.x, b.y, b.z, b.r)) wound(c, prop, (grown * clamp(0.5 - gap / (2 * b.r), 0, 0.5)) / (SHARE * faceM2(prop)), dir);
  return c.world.destroyed.has(p.id);
}
const cm = (v: number) => Math.round(v * 100) / 100;
