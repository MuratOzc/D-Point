import type { MapProp } from '../../world/types.ts';
import type { SurfaceKind } from '../../core/types/events.ts';
import type { V3 } from '../../core/types/ids.ts';
import { KINDS } from '../../world/props/kinds.ts';
import { isPlant, PLANTS } from '../../world/props/plants.ts';
import { LEAF, LUMP, SHARD, SLAB, SPLINTER } from './bits.ts';
import { clods, dustRing, sparks } from './blasts.ts';
import type { Box } from './calls.ts';
import { rand, srand } from './common.ts';
import { LIT } from './sprites.ts';
import { cone, frame, groundOf, lod, some, type FxStage } from './stage.ts';

const PLASTER = [0.62, 0.58, 0.51] as const, STRAW = [0.46, 0.37, 0.17] as const;

export function chips(s: FxStage, stuff: SurfaceKind, n: number, size: number, speed: number, spread: number, at: () => V3): void {
  const g = groundOf(s, stuff);
  for (let i = some(n * s.density); i > 0; i--) {
    const p = at(), d = cone(spread), v = speed * rand(0.25, 1), c = g.chips[Math.floor(Math.random() * g.chips.length)], t = rand(0.75, 1.2), k = size * rand(0.35, 1) ** 1.5;
    const [sx, sy, sz] = g.chip === SPLINTER ? [k * 0.09, k * 0.07, k] : g.chip === SHARD ? [k * 0.55, k * 0.5, k * 0.7] : g.chip === SLAB ? (stuff === 'metal' ? [k * 0.8, k * 0.05, k * 0.55] : [k * 0.5, k * 0.3, k * rand(0.5, 1)]) : [k * 0.6, k * 0.5, k * 0.7];
    s.bits.add(g.chip, p[0], p[1], p[2], d.x * v, d.y * v, d.z * v, sx, sy, sz, rand(4, 10)).look(c[0] * t, c[1] * t, c[2] * t, 0, g.chip === SPLINTER ? 0.22 : 0.09).gloss(stuff === 'glass' || stuff === 'ice' ? 1 : stuff === 'metal' ? 0.5 : 0);
  }
}
const inside = (b: Box): V3 => {
  const c = Math.cos(b.yaw), q = Math.sin(b.yaw), lx = srand() * b.half[0], lz = srand() * b.half[2];
  return [b.x + lx * c + lz * q, b.y + Math.random() * b.half[1] * 2, b.z - lx * q + lz * c];
};

export function crumble(s: FxStage, stuff: SurfaceKind, b: Box, dir: V3, force: number): void {
  const g = groundOf(s, stuff), plaster = s.map.id === 'desert' ? g.dust : PLASTER, [hx, hy, hz] = b.half, r = Math.cbrt(hx * hy * hz) + 0.15, span = Math.max(hx, hz), k = lod(s, b.x, b.y, b.z, r * 3), dry = 1 - 0.55 * s.wet, sp = s.sp;
  frame(dir[0] * (0.4 + force), 0.45, dir[2] * (0.4 + force));
  chips(s, stuff, (8 + 20 * r) * (g.chip === LUMP || g.chip === SLAB ? 1 : 2) * (0.35 + 0.65 * force) * Math.min(1, k * 1.5), stuff === 'wood' ? 0.2 + 0.12 * r : stuff === 'glass' ? 0.16 : 0.14 + 0.1 * r, 3 + 8 * force, 0.8, () => inside(b));
  if (stuff === 'brick') for (let i = some(5 * r * k); i > 0; i--) {
    const p = inside(b), d = cone(0.9), v = rand(1, 5), t = rand(0.8, 1.1), q = rand(0.06, 0.2);
    s.bits.add(LUMP, p[0], p[1], p[2], d.x * v, d.y * v, d.z * v, q, q * 0.4, q, rand(4, 9)).look(plaster[0] * t, plaster[1] * t, plaster[2] * t, 0, 0.2);
  }
  if (g.hard && force > 0.4) sparks(s, b.x, b.y + hy, b.z, 5 * force * k, 14, 0.9, 0.4);
  if (g.loose < 0.13) return;
  const n = (5 + 9 * r) * (0.4 + 0.6 * force) * Math.min(1.1, 0.3 + g.loose);
  for (let i = some(n * k); i > 0; i--) {
    const p = inside(b), d = cone(0.7), v = rand(0.6, 5) * (0.4 + force), sz = r * rand(0.6, 1.05), t = rand(0.85, 1.12);
    sp.add(LIT, p[0], p[1], p[2], rand(1.6, 4.2) * (0.7 + 0.35 * r), 1).vel(d.x * v, d.y * v, d.z * v).size(sz * 0.6, sz * rand(1.8, 3), 2.4).move(2.2, 0.12, 1, 0.5)
      .rgb(g.dust[0] * t, g.dust[1] * t, g.dust[2] * t).fade(rand(0.45, 0.85) * dry, 0.04, 0.15).tile(i % 3 ? (i & 1 ? 'wisp' : 'wisp2') : 'billow').spin(srand() * 0.5);
  }
  trickle(s, stuff, b.x, b.y + hy * 1.9, b.z, span);
}

export function trickle(s: FxStage, stuff: SurfaceKind, x: number, y: number, z: number, width: number): void {
  const g = groundOf(s, stuff), k = lod(s, x, y, z, width);
  if (g.loose < 0.3 || s.wet > 0.7 || k < 0.3) return;
  for (let i = some(3 * Math.min(3, width) * k); i > 0; i--) {
    const px = x + srand() * width, pz = z + srand() * width;
    s.sp.add(LIT, px, y, pz, rand(0.7, 1.4), 0).vel(0, -0.6, 0).size(0.08, rand(0.22, 0.45), 1.6).move(0.7, -3.4, 0.7, 0.3).rgb(g.dust[0], g.dust[1], g.dust[2], 0.12).fade(0.5, 0.1, 0.3).tile('wisp').along(0, 1, 0, rand(2.4, 4)).soft(0.3).delay(rand(0.2, 3.5));
  }
}

export function thud(s: FxStage, stuff: SurfaceKind, x: number, y: number, z: number, size: number, speed: number): void {
  const g = groundOf(s, stuff), on = s.map.surface(x, z), k = lod(s, x, y, z, size * 2), e = Math.min(1, speed / 11);
  if (on === 'water') { splash(s, x, z, size * (0.6 + e)); return; }
  const h = groundOf(s, on), loose = Math.max(g.loose, h.loose * 0.8);
  if (e > 0.45 && size > 0.35) { frame(0, 1, 0); chips(s, stuff, 3 + 5 * size * e, 0.09 + 0.05 * size, 2 + 4 * e, 1.2, () => [x, y + 0.1, z]); }
  if (loose < 0.13 || size < 0.2) return;
  for (let i = some((3 + 4 * size) * e * Math.min(1, loose) * k); i > 0; i--) {
    const a = Math.random() * 6.283, v = size * rand(1.2, 4) * (0.4 + e), sz = size * rand(0.4, 0.8), m = Math.random() < 0.6 ? g : h;
    s.sp.add(LIT, x + Math.cos(a) * size * 0.4, y + sz * 0.3, z + Math.sin(a) * size * 0.4, rand(1.2, 3) * Math.sqrt(0.5 + size), 1).vel(Math.cos(a) * v, rand(0.2, 1.2) * e, Math.sin(a) * v).size(sz * 0.5, sz * rand(1.8, 2.8), 2.4).move(2.6, 0.1, 1, 0.4)
      .rgb(m.dust[0], m.dust[1], m.dust[2], 0.12).fade(rand(0.35, 0.7) * (0.5 + 0.5 * e) * (1 - 0.6 * s.wet), 0.05, 0.12).tile(i & 1 ? 'wisp' : 'wisp2').spin(srand() * 0.6);
  }
}
export function splash(s: FxStage, x: number, z: number, size: number): void {
  const y = s.map.waterLevel, w = groundOf(s, 'water'), k = lod(s, x, y, z, size * 2);
  for (let i = some((5 + 4 * size) * k); i > 0; i--) {
    const a = Math.random() * 6.283, v = rand(0.4, 1.8) * Math.sqrt(size), q = size * rand(0.25, 0.5);
    s.sp.add(LIT, x + Math.cos(a) * size * 0.3, y + q * 0.6, z + Math.sin(a) * size * 0.3, rand(0.7, 1.4), 1).vel(Math.cos(a) * v, rand(1.5, 4.5) * Math.sqrt(size), Math.sin(a) * v).size(q * 0.5, q * 1.5, 1.6).move(0.6, -8, 0.4).rgb(w.soil[0], w.soil[1], w.soil[2]).fade(0.8, 0.02, 0.35).tile('splash').along(Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3, rand(1.3, 2)).soft(0.4);
  }
  s.gd.foam(x, z, size * 1.6);
}

export function cave(s: FxStage, stuff: SurfaceKind, b: Box, seconds: number): void {
  const g = groundOf(s, stuff), [hx, hy, hz] = b.half, span = Math.max(hx, hz), flat = Math.min(hx, hz), H = hy * 2, k = lod(s, b.x, b.y, b.z, span * 2), sp = s.sp, dry = 1 - 0.5 * s.wet, ca = Math.cos(b.yaw), sa = Math.sin(b.yaw), dist = Math.hypot(b.x - s.cam.x, b.y - s.cam.y, b.z - s.cam.z);
  const out = (lx: number, lz: number): [number, number] => [b.x + lx * ca + lz * sa, b.z - lx * sa + lz * ca], [dr, dg, db] = g.dust;
  for (let i = some((14 + 5 * span) * k); i > 0; i--) {
    const long = Math.random() < hx / (hx + hz), side = Math.random() < 0.5 ? -1 : 1, lx = long ? srand() * hx : side * hx, lz = long ? side * hz : srand() * hz, [x, z] = out(lx, lz), nx = long ? sa * side : ca * side, nz = long ? ca * side : -sa * side, f = Math.random(), v = rand(3, 9) * Math.sqrt(0.5 + H / 8), q = rand(0.5, 0.9) + flat * 0.1, t = rand(0.88, 1.1);
    sp.add(LIT, x, b.y + f * H * 0.8, z, rand(1.6, 3.6), 1).vel(nx * v, -rand(0, 2) * f, nz * v).size(q * 0.5, q * rand(2.4, 3.8), 2.8).move(2, -0.1, 0.9, 0.6).rgb(dr * t, dg * t, db * t).fade(rand(0.5, 0.9) * dry, 0.04, 0.15).tile(i & 1 ? 'wisp2' : 'billow').spin(srand() * 0.7).delay(f * seconds * 0.6);
  }
  for (let i = some((12 + 7 * span + 1.4 * span * Math.min(12, H)) * k); i > 0; i--) {
    const [x, z] = out(srand() * hx * 0.9, srand() * hz * 0.9), f = Math.random(), q = Math.min(7, Math.max(1, flat * rand(0.5, 0.85))), t = rand(0.82, 1.1);
    sp.add(LIT, x, b.y + f * H * 0.55 + q * 0.4, z, rand(6, 13) * Math.sqrt(0.6 + H / 14), 2).vel(srand() * 1.8, rand(0.4, 2.4) * (0.4 + f), srand() * 1.8).size(q * 0.6, q * rand(1.7, 2.7), 2.2).move(0.8, 0.12, 0.9, 0.7).rgb(dr * t, dg * t, db * t).fade(rand(0.7, 1) * dry, 0.07, 0.16).tile(i % 3 ? (i & 1 ? 'billow' : 'billow2') : 'wisp').spin(srand() * 0.22).delay(seconds * (0.25 + 0.75 * f * Math.random()));
  }
  for (let i = some((20 + 9 * span) * k); i > 0; i--) {
    const a = Math.random() * 6.283, c = Math.cos(a), q = Math.sin(a), reach = span * rand(1.4, 3.2) + H * 0.35, sz = Math.min(5, 0.6 + span * rand(0.18, 0.34)), x = b.x + c * span * 0.8, z = b.z + q * span * 0.8, t = rand(0.9, 1.12);
    sp.add(LIT, x, s.map.height(x, z) + sz * 0.35, z, rand(4, 9), 1).vel(c * reach * 1.5, rand(0, 0.6), q * reach * 1.5).size(sz * 0.5, sz * rand(1.8, 2.8), 2.2).move(1.5, 0.05, 0.9, 0.5).rgb(dr * t, dg * t, db * t).fade(rand(0.5, 0.9) * dry, 0.06, 0.14).tile(i % 3 ? (i & 1 ? 'wisp' : 'wisp2') : 'billow').spin(srand() * 0.4).delay(seconds * rand(0.45, 1));
  }
  s.gd.dusting(b.x, b.y, b.z, span * 2.2, dr, dg, db, 0.6 * dry);
  s.kick(Math.min(0.6, 0.05 * span + 0.02 * H), dist, 2);
}

export function broken(s: FxStage, p: MapProp, dir: V3): void {
  const half: V3 = [p.half[0] * p.scale, p.half[1] * p.scale, p.half[2] * p.scale], b: Box = { x: p.x, y: p.y, z: p.z, half, yaw: p.yaw }, stuff = KINDS[p.kind].surface;
  if (KINDS[p.kind].leafy) {
    if (isPlant(p.kind) && PLANTS[p.kind].shape === 'mass') leaves(s, p.x, p.y + half[1], p.z, 14 + 12 * Math.min(4, half[0] * half[1]), Math.max(half[0], half[2]) + 0.3, [0.08, 0.13, 0.03]); else fell(s, p, dir);
    return;
  }
  if (stuff === 'grass') { leaves(s, p.x, p.y + half[1], p.z, 60, half[0] + 0.4, STRAW); return; }
  if ('part' in p || Math.max(half[0], half[2]) < 2.6 || half[1] < 1.4) { crumble(s, stuff, b, dir, 0.7); dustRing(s, p.x, p.y, p.z, 1.2 + Math.max(half[0], half[2]) * 0.6, 7, 0.3, s.map.surface(p.x, p.z), 1.8); return; }
  cave(s, stuff, b, 0.6 + half[1] * 0.16);
  frame(dir[0] * 0.6, 0.8, dir[2] * 0.6);
  chips(s, stuff, 60, 0.32, 8, 1, () => inside(b));
}
export function leaves(s: FxStage, x: number, y: number, z: number, n: number, r: number, [cr, cg, cb]: readonly [number, number, number]): void {
  for (let i = some(n * lod(s, x, y, z, 5)); i > 0; i--) {
    const t = rand(0.6, 1.3);
    s.bits.add(LEAF, x + srand() * r, y + srand() * r * 0.6, z + srand() * r, srand() * 2.4 + s.sp.wind.x * 0.3, rand(0, 3), srand() * 2.4 + s.sp.wind.z * 0.3, 0.03, 0.03, 0.05, rand(3, 7)).look(cr * t, cg * t, cb * t, 0, 2.8);
  }
}
function fell(s: FxStage, p: MapProp, dir: V3) {
  const h = Math.max(4, p.half[1] * 2 * p.scale), l = Math.hypot(dir[0], dir[2]) || 1, dx = dir[0] / l, dz = dir[2] / l, g = groundOf(s, s.map.surface(p.x, p.z)), k = lod(s, p.x, p.y, p.z, h * 0.7), fall = 0.45 * Math.sqrt(h);
  frame(dx, 0.6, dz);
  chips(s, 'wood', 40, 0.24, 6, 0.9, () => [p.x, p.y + rand(0.3, 0.8), p.z]);
  clods(s, p.x, p.y + 0.1, p.z, 8, 4, 0.8, 0.07, g.soil[0], g.soil[1], g.soil[2]);
  leaves(s, p.x + dx * 1.5, p.y + h * 0.7, p.z + dz * 1.5, 44, h * 0.2, [0.08, 0.13, 0.03]);
  for (let i = some(26 * k); i > 0; i--) {
    const f = rand(0.25, 1), x = p.x + dx * h * f + srand() * h * 0.14, z = p.z + dz * h * f + srand() * h * 0.14;
    s.sp.add(LIT, x, s.map.height(x, z) + 0.4, z, rand(1.6, 4), 1).vel(srand() * 3.2 + dx, rand(0.5, 2), srand() * 3.2 + dz).size(0.5, rand(1.4, 2.6), 2.2).move(1.8, 0.1, 1, 0.5).rgb(g.dust[0], g.dust[1], g.dust[2], 0.1).fade(0.5 * Math.min(1, g.loose + 0.15), 0.06, 0.15).tile(i & 1 ? 'wisp' : 'wisp2').delay(fall * (0.86 + 0.14 * f)).spin(srand() * 0.5);
  }
}
