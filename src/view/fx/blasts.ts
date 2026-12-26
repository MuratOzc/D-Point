import type { SurfaceKind } from '../../core/types/events.ts';
import { rand, srand } from './common.ts';
import { CASE, LUMP, SLAB, TORN } from './bits.ts';
import { GLOW, LIT, STREAK } from './sprites.ts';
import { cone, frame, groundOf, lod, some, type FxStage, type Ground, type Rgb } from './stage.ts';
import { chips } from './wreckage.ts';

export function sparks(s: FxStage, x: number, y: number, z: number, n: number, speed: number, spread: number, life: number, width = 0.012, floor = -1e9): void {
  for (let i = some(n * s.density); i > 0; i--) {
    const d = cone(spread), v = speed * rand(0.25, 1) ** 1.3, k = rand(1.6, 6);
    s.sp.add(STREAK, x, y, z, life * rand(0.35, 1), 0).vel(d.x * v, d.y * v, d.z * v).size(width * rand(0.6, 1.4)).move(1.1, -9.8, 0).rgb(k * 1.9, k * 0.95, k * 0.3).rgbEnd(k * 0.9, k * 0.16, k * 0.02).fade(1, 0, 0.6).streak(0.028).ground(floor, 0.35);
  }
}
export function glow(s: FxStage, x: number, y: number, z: number, size: number, k: number, life: number, r = 1, g = 0.62, b = 0.3): void {
  s.sp.add(GLOW, x, y, z, life, 3).size(size, size * 0.8).move(0, 0, 0).rgb(r * k, g * k, b * k).fade(1, 0, 0.05).soft(size * 0.5);
}
export function clods(s: FxStage, x: number, y: number, z: number, n: number, speed: number, spread: number, size: number, r: number, g: number, b: number, hot = 0): void {
  for (let i = some(n * s.density); i > 0; i--) {
    const d = cone(spread), v = speed * rand(0.35, 1), k = size * rand(0.35, 1) ** 1.6, t = rand(0.7, 1.25);
    s.bits.add(LUMP, x, y, z, d.x * v, d.y * v, d.z * v, k * rand(0.6, 1.2), k * rand(0.5, 1), k * rand(0.7, 1.5), rand(2.2, 6)).look(r * t, g * t, b * t, hot * rand(0.3, 1), 0.12);
  }
}
const mixed = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export function dustRing(s: FxStage, x: number, y: number, z: number, radius: number, n: number, alpha: number, surface: SurfaceKind, life = 3): void {
  const g = groundOf(s, surface);
  if (g.loose <= 0) return;
  for (let i = some(n * lod(s, x, y, z, radius)); i > 0; i--) {
    const a = Math.random() * 6.283, c = Math.cos(a), q = Math.sin(a), v = radius * rand(1.1, 3.4), x1 = x + c * radius * 0.2, z1 = z + q * radius * 0.2, sz = radius * rand(0.18, 0.36);
    s.sp.add(LIT, x1, s.map.height(x1, z1, y + 1) + sz * 0.35, z1, life * rand(0.6, 1.25), 1).vel(c * v, rand(0.05, 0.3) * radius * 0.3, q * v).size(sz * 0.6, sz * rand(1.7, 2.7), 2.4).move(2.6, 0.12, 0.8, 0.5)
      .rgb(g.dust[0], g.dust[1], g.dust[2], 0.12).fade(alpha * Math.min(1, 0.2 + g.loose) * (1 - 0.65 * s.wet) * rand(0.5, 1), 0.05, 0.15).tile(i % 3 ? (i & 1 ? 'wisp' : 'wisp2') : 'billow', 0, i % 3 ? 0 : 6).spin(srand() * 0.35);
  }
}
export function fountain(s: FxStage, x: number, y: number, z: number, h: number, stuff: SurfaceKind | Ground, ux = 0, uy = 1, uz = 0, late = 0): void {
  const g = typeof stuff === 'string' ? groundOf(s, stuff) : stuff, wet = stuff === 'water', k = lod(s, x, y, z, h), life = 2 * Math.sqrt(h * 0.31) + 0.25, small = h < 1.8, n = (small ? 1 : h < 6 ? 2 : 3) + (wet && h > 3 ? 2 : 0), tilt = small ? 0.32 : 0.14;
  for (let i = 0; i < n; i++) {
    const tall = small ? rand(1.4, 2.2) : wet ? rand(1.1, 1.7) : rand(0.95, 1.2), q = h * (small ? rand(0.28, 0.4) : i ? rand(0.3, 0.5) : 0.55), up = wet ? q : q * tall, solid = wet && i < 1 + n * 0.3, off = i ? h * 0.12 : 0, [r, b, c] = wet ? g.soil : mixed(g.soil, g.dust, g.hard ? rand(0.6, 0.85) : rand(0.12, 0.4)), dx = ux + srand() * tilt, dz = uz + srand() * tilt;
    s.sp.add(LIT, x + dx * up + srand() * off, y + uy * up * (wet ? 0.8 : 0.94), z + dz * up + srand() * off, life * (small ? rand(0.5, 0.8) : rand(0.9, 1.2)), 2).size(q, q * 1.1, 1).move(wet ? 0.12 : 0.3, wet && h > 3 ? -h * 0.034 : 0, 0.7).rgb(r, b, c, 0.1)
      .fade(wet ? (solid ? 0.6 : 0.85) : small ? 0.9 : 1.15, 0, small ? 0.2 : 0.42).tile(solid ? 'splash' : Math.random() < 0.5 ? 'burst' : 'burst2').along(dx, uy, dz, tall).soft(q * (small ? 0.6 : 0.3)).delay(late);
  }
  for (let i = some((h < 1.8 ? 1.6 : 5) * k * (wet ? 1 : Math.min(1, g.loose + 0.2))); i > 0; i--) {
    const a = Math.random() * 6.283, v = Math.sqrt(9 * h) * rand(0.05, 0.3), w = h * rand(0.16, 0.3), t = wet ? g.dust : mixed(g.soil, g.dust, 0.65);
    s.sp.add(LIT, x + ux * w, y + w * 0.6 + uy * h * rand(0, 0.3), z + uz * w, life * rand(0.9, 1.9), 1).vel(Math.cos(a) * v + ux * v, rand(0.2, 0.8) * v, Math.sin(a) * v + uz * v).size(w * 0.5, w * rand(1.5, 2.4), 2).move(1.2, wet ? -0.8 : -0.05, 1, 0.4)
      .rgb(t[0], t[1], t[2], 0.12).fade((wet ? 0.45 : 0.6) * (1 - 0.6 * s.wet), 0.12, 0.25).tile(i & 1 ? 'wisp' : 'wisp2').spin(srand() * 0.3);
  }
}
function streamers(s: FxStage, x: number, y: number, z: number, n: number, speed: number, size: number, [r, g, b]: Rgb, hot: number) {
  for (let i = 0; i < n; i++) {
    const d = cone(0.95), v = speed * rand(0.55, 1), drag = 0.35, steps = 9, sz = size * rand(0.6, 1.2);
    s.bits.add(LUMP, x, y, z, d.x * v, d.y * v, d.z * v, sz * 0.16, sz * 0.14, sz * 0.2, 6).look(r * 0.6, g * 0.6, b * 0.6, hot, 0.1);
    for (let j = 0; j < steps; j++) {
      const t = 0.05 + (j / steps) ** 1.25 * 1.15, e = (1 - Math.exp(-drag * t)) / drag, px = x + d.x * v * e, py = y + d.y * v * e - 4.9 * t * t, pz = z + d.z * v * e, f = j / steps;
      if (py < s.map.height(px, pz, py + 1)) break;
      s.sp.add(LIT, px, py, pz, rand(1.3, 2.2) * (1.15 - f * 0.5), 1).vel(d.x * v * 0.05, 0, d.z * v * 0.05).size(sz * 0.22, sz * (0.95 - f * 0.5), 2.5).move(1.5, -0.35, 1, 0.3).rgb(r, g, b, 0.1).fade(0.85 - f * 0.4, 0.03, 0.2).tile(j & 1 ? 'wisp' : 'billow').spin(srand() * 0.4).delay(t);
    }
  }
}

export function explosion(s: FxStage, x: number, y: number, z: number, tnt: number, surface: SurfaceKind | 'air'): void {
  const c = Math.cbrt(Math.max(tnt, 0.004)), R = 1.75 * c, k = lod(s, x, y, z, R * 2.2), sp = s.sp, air = surface === 'air', water = surface === 'water', big = Math.min(1, c / 5);
  const dist = Math.hypot(x - s.cam.x, y - s.cam.y, z - s.cam.z), heatMul = water ? 0.4 : 1;
  glow(s, x, y + R * 0.3, z, R * 4.5, 2.2 * heatMul, 0.045 + 0.035 * c);
  glow(s, x, y + R * 0.3, z, R * 1.7, 14 * heatMul, 0.035 + 0.03 * c, 1, 0.75, 0.5);
  sp.add(LIT, x, y + R * 0.3, z, 0.05 + 0.03 * c, 4).size(R * 1.2, R * 2.3).move(0).rgb(0.2, 0.2, 0.2).fade(1, 0, 0.4).fire(1.75 * heatMul, 3, 0.05).still('star');
  s.li.flash(x, y + R * 0.7 + 0.5, z, 700 * c * c, 26 * R + 12, 13 / Math.sqrt(c), s.cam, 1, 0.58, 0.26);
  s.kick(Math.min(1.5, 0.62 * c), dist, Math.max(0.5, c));
  if (dist < 500) s.ds.wave(x, y + R * 0.4, z, R * 9, 0.1 + 0.075 * c, 0.9);

  const soot = air ? [0.2, 0.185, 0.165] as const : mixed(groundOf(s, surface).dust, [0.16, 0.15, 0.135], 0.45), burn = 0.8 + 1.15 * c ** 0.8, cool = 6.2 / c ** 0.8;
  for (let i = water ? 0 : Math.max(2, some((3 + 1.8 * c) * Math.min(1, k * 1.5))); i > 0; i--) {
    const a = Math.random() * 6.283, e = air ? srand() * 0.8 : rand(0.05, 0.9), q = Math.sqrt(1 - e * e), v = R * rand(0.5, 1.7) / Math.sqrt(c), r = i === 1 ? 0 : R * rand(0.15, 0.7), sm = rand(0.8, 1.2);
    sp.add(LIT, x + Math.cos(a) * q * r, y + R * 0.35 + e * r, z + Math.sin(a) * q * r, burn * rand(0.8, 1.35), 3).vel(Math.cos(a) * q * v, e * v * 0.8 + R * 0.25, Math.sin(a) * q * v).size(R * rand(0.5, 0.75), R * rand(1.2, 1.65), 5).move(1.9 / Math.sqrt(c), 0.35 + big * 1.4, 0.8, 0.3)
      .rgb(0.2 * sm, 0.165 * sm, 0.128 * sm).rgbEnd(soot[0] * 1.25 * sm, soot[1] * 1.25 * sm, soot[2] * 1.25 * sm).fade(1.3, 0, 0.4).fire((1.75 + 0.35 * big) * rand(0.85, 1.1), cool * rand(0.8, 1.25)).tile(i & 1 ? 'blast' : 'blast2', 0, 5).spin(srand() * 0.3);
  }
  frame(0, 1, 0);
  const floor = air ? -1e9 : y;
  sparks(s, x, y + 0.1, z, (10 + 14 * c) * Math.min(1, k * 1.4) * heatMul, 26 * c ** 0.4, air ? 3 : 1.1, 0.5 + 0.35 * c, 0.014 * c ** 0.5, floor);
  if (air) {
    for (let i = Math.max(3, some((4 + 2 * c) * k)); i > 0; i--) {
      const sm = rand(0.85, 1.15);
      sp.add(LIT, x + srand() * R * 0.6, y + srand() * R * 0.6, z + srand() * R * 0.6, (5 + 3 * c) * rand(0.7, 1.2), 2).vel(srand() * R * 0.4, srand() * R * 0.3, srand() * R * 0.4).size(R * rand(0.5, 0.7), R * rand(1.3, 1.9), 2).move(0.8, 0.05, 1, 0.3).rgb(soot[0] * sm, soot[1] * sm, soot[2] * sm).fade(0.8, 0.08, 0.2).tile(i & 1 ? 'billow' : 'wisp').spin(srand() * 0.15).delay(0.12 * c);
    }
    return;
  }

  const g = groundOf(s, surface as SurfaceKind), h = (5.4 + 0.9 * big) * R * (1 - 0.15 * s.wet), late = 0.018 * c;
  if (water) {
    fountain(s, x, y, z, h * 1.45, 'water', 0, 1, 0, late);
    for (let i = some((14 + 10 * c) * k); i > 0; i--) {
      const a = Math.random() * 6.283, e = Math.cos(a), q = Math.sin(a), sz = R * rand(0.4, 0.95);
      sp.add(LIT, x + e * R * 1.3, y + sz * 0.3, z + q * R * 1.3, (1.6 + 1.4 * c) * rand(0.6, 1.2), 1).vel(e * R * rand(1.5, 5), rand(0.1, 0.6) * R, q * R * rand(1.5, 5)).size(sz * 0.6, sz * rand(1.5, 2.4), 2.4).move(2.2, -0.5, 0.8, 0.4)
        .rgb(g.dust[0], g.dust[1], g.dust[2], 0.08).fade(0.55, 0.08, 0.2).tile(i & 1 ? 'wisp' : 'wisp2').spin(srand() * 0.3);
    }
    for (let i = some((5 + 3 * c) * k); i > 0; i--) {
      const a = Math.random() * 6.283, q = R * rand(0.4, 2.2), sz = R * rand(0.7, 1.2);
      sp.add(LIT, x + Math.cos(a) * q, y + sz * 0.25, z + Math.sin(a) * q, (3.5 + 2.2 * c) * rand(0.7, 1.2), 2).vel(Math.cos(a) * R * 0.5, 0, Math.sin(a) * R * 0.5).size(sz * 0.8, sz * rand(1.6, 2.2), 2).move(0.9, 0, 0.8, 0.3)
        .rgb(g.dust[0], g.dust[1], g.dust[2], 0.06).fade(0.6, 0.12, 0.5).tile(i & 1 ? 'wisp' : 'wisp2').spin(srand() * 0.15).delay(0.25 * c * Math.random());
    }
    s.gd.foam(x, z, R * 3);
    return;
  }
  const deep = g.below && c > 0.55 ? s.bare[g.below] : g, dirt = mixed(deep.soil, deep.dust, 0.45), cloud = mixed(mixed(mixed(deep.dust, deep.soil, 0.3), g.dust, 0.2), [0.12, 0.11, 0.098], 0.25);
  fountain(s, x, y, z, h, deep, 0, 1, 0, late);
  if (deep !== g) fountain(s, x, y, z, h * 0.62, g, 0, 1, 0, late * 0.5);
  frame(0, 1, 0);
  clods(s, x, y + 0.1, z, (12 + 13 * c) * Math.min(1, k * 1.3), 11 + 9 * c ** 0.5, 0.85, 0.055 * c ** 0.8 + 0.02, dirt[0] * 0.7, dirt[1] * 0.7, dirt[2] * 0.7);
  if (g.chip !== LUMP || g.hard) chips(s, surface as SurfaceKind, (8 + 10 * c) * Math.min(1, k * 1.3), 0.12 + 0.05 * c, 9 + 8 * c ** 0.5, 0.95, () => [x, y + 0.1, z]);
  if (c > 1.15 && k > 0.35) { frame(0, 1, 0); streamers(s, x, y + R * 0.2, z, some(Math.min(9, 2 + 1.3 * c)), 13 + 7 * c ** 0.6, 0.5 + 0.3 * c, dirt, 0); }
  dustRing(s, x, y, z, R * 4.8, 18 + 12 * c, 0.8, surface as SurfaceKind, 2.6 + 1.7 * c ** 0.6);
  const life = Math.min(30, 4.5 + 4.6 * c);
  for (let i = some((5 + 6 * c) * Math.min(1.1, k * 1.2) * Math.min(1, 0.3 + tnt)); i > 0; i--) {
    const f = Math.random(), sz = R * (0.62 + 0.28 * f) * rand(0.8, 1.15), t = rand(0.85, 1.12), rise = R * 2.5 * f;
    sp.add(LIT, x + srand() * R * 0.55, y + sz * 0.5 + rise * 0.35, z + srand() * R * 0.55, life * rand(0.6, 1.15), 2).vel(srand() * R * 0.35, rise * 0.75, srand() * R * 0.35).size(sz * 0.6, sz * rand(1.5, 2.1), 2.4).move(0.95 / Math.sqrt(c), (0.05 + 0.15 * big) * f - 0.03, 0.4 + 0.4 * f, 0.25)
      .rgb(cloud[0] * t, cloud[1] * t, cloud[2] * t).fade(0.95 * (1 - 0.35 * s.wet), 0.07, 0.25).tile(i % 3 ? (i & 1 ? 'billow' : 'billow2') : 'wisp').spin(srand() * 0.1).delay(0.13 * c * (0.4 + f));
  }
  const fall = deep.hard ? deep.dust : dirt, touch = Math.min(1, 1.6 - (y - s.map.height(x, z, y + 1)) / (R * 1.2));
  if (c > 0.6) s.gd.dusting(x, y, z, R * 4.4, fall[0], fall[1], fall[2], deep.hard ? 0.6 : 1);
  if (touch > 0) s.gd.scorch(x, y, z, R * 3.2, Math.min(1, 0.8 + c * 0.1) * touch, deep.hard ? mixed(deep.dust, [0.1, 0.095, 0.09], 0.6) : deep.soil);
}

export function fuelBall(s: FxStage, x: number, y: number, z: number, R: number, vx = 0, vy = 0, vz = 0): void {
  const k = lod(s, x, y, z, R * 2), sp = s.sp, slow = Math.sqrt(R / 4 + 0.4);
  glow(s, x, y + R * 0.3, z, R * 4, 3.5, 0.18);
  s.li.flash(x, y + R, z, 260 * R * R, 14 * R + 20, 1.9, s.cam, 1, 0.5, 0.18);
  for (let i = Math.max(4, some(13 * k)); i > 0; i--) {
    const a = Math.random() * 6.283, e = rand(-0.1, 1), q = Math.sqrt(1 - e * e), v = R * rand(0.3, 1.5), r = R * rand(0, 0.4), sm = rand(0.7, 1.3);
    sp.add(LIT, x + Math.cos(a) * q * r, y + e * r, z + Math.sin(a) * q * r, rand(2.4, 4.6) * slow, 3).vel(vx + Math.cos(a) * q * v, vy + e * v * 0.9 + R * 0.4, vz + Math.sin(a) * q * v).size(R * rand(0.34, 0.5), R * rand(0.95, 1.5), 3).move(1.35, 2.1, 0.7, 0.7)
      .rgb(0.028 * sm, 0.024 * sm, 0.021 * sm).rgbEnd(0.07 * sm, 0.065 * sm, 0.06 * sm).fade(1.35, 0, 0.45).fire(rand(1.15, 1.6), rand(0.75, 1.35) / slow).tile(i & 1 ? 'blast' : 'blast2').spin(srand() * 0.4);
  }
  frame(0, 1, 0);
  sparks(s, x, y, z, 26 * Math.min(1, k * 1.5), 5 * Math.sqrt(R) + 6, 1.4, 1.6, 0.02);
}
export function scrap(s: FxStage, x: number, y: number, z: number, n: number, speed: number, size: number, vx = 0, vy = 0, vz = 0, hot = 0.8): void {
  frame(0, 1, 0);
  for (let i = some(n * s.density); i > 0; i--) {
    const d = cone(1.5), v = speed * rand(0.3, 1), k = size * rand(0.25, 1) ** 1.5, t = rand(0.05, 0.24), thick = Math.random() < 0.25;
    s.bits.add(thick ? SLAB : TORN, x, y, z, vx + d.x * v, vy + d.y * v, vz + d.z * v, k * (thick ? 0.4 : 1), k * rand(0.12, 0.4), k * rand(0.4, 1.5), rand(5, 11)).look(t, t * 0.96, t * 0.9, hot * rand(0.2, 1), thick ? 0.1 : 0.45).gloss(0.35);
  }
}
export function casing(s: FxStage, x: number, y: number, z: number, vx: number, vy: number, vz: number, calM: number, len: number): void {
  s.bits.add(CASE, x, y, z, vx, vy, vz, calM * 1.25, calM * 1.25, len * 0.5, 4).look(0.52, 0.37, 0.13, 0.12, 0.08);
}
