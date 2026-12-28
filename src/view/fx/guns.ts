import type { HitOutcome } from '../../core/types/hits.ts';
import type { ShellDef, WeaponDef } from '../../core/types/weapons.ts';
import type { SurfaceKind } from '../../core/types/events.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { groundTraits } from '../../content/traits.ts';
import type { Contact } from '../vehicles/kit.ts';
import { SCAR, type ScarShape } from '../vehicles/scars.ts';
import { LEAF, LUMP, SPLINTER } from './bits.ts';
import { casing, clods, dustRing, fountain, glow, scrap, sparks } from './blasts.ts';
import { rand, srand } from './common.ts';
import { POCK, pockOf } from './pocks.ts';
import { LIT, STREAK } from './sprites.ts';
import { _d, _r, _u, cone, frame, groundOf, lod, some, type FxStage } from './stage.ts';
import { chips } from './wreckage.ts';

export function cannonShot(s: FxStage, v: VehicleState | undefined, shell: ShellDef, x: number, y: number, z: number, dir: V3): void {
  const c = Math.max(0.35, shell.caliberMm / 100), sp = s.sp, k = lod(s, x, y, z, 5 * c), own = v?.id === s.localVehicle;
  const dist = Math.hypot(x - s.cam.x, y - s.cam.y, z - s.cam.z), vx = v?.vel.x ?? 0, vz = v?.vel.z ?? 0;
  frame(dir[0], dir[1], dir[2]);
  const dx = _d.x, dy = _d.y, dz = _d.z, rx = _r.x, rz = _r.z;
  glow(s, x + dx * c, y + dy * c, z + dz * c, 6 * c, 0.9, 0.12);
  glow(s, x + dx * 0.7 * c, y + dy * 0.7 * c, z + dz * 0.7 * c, 1.2 * c, 5, 0.04, 1, 0.74, 0.46);
  s.li.flash(x + dx * 1.5, y + dy * 1.5 + 0.6, z + dz * 1.5, 1300 * c * c, 34 + 30 * c, 24, s.cam, 1, 0.6, 0.28);
  s.kick((own ? 0.55 : 0.4) * c, own ? 0 : dist, c);
  if (dist < 300) s.ds.wave(x + dx * c, y, z + dz * c, 8 * c, 0.16, 0.8);
  for (let i = 0; i < 3; i++) {
    const L = c * (1.5 + i * 0.75), w = c * (0.75 + i * 0.12);
    sp.add(LIT, x + dx * L * 0.92, y + dy * L * 0.92, z + dz * L * 0.92, 0.07 + 0.022 * i, 4).vel(dx * 18, dy * 18, dz * 18).size(w * 0.75, w * 1.35, 2).move(3, 0, 0).rgb(0.3, 0.28, 0.26).fade(1, 0, 0.35).fire(2.0 - i * 0.3, 9, 0.12).still('jet').along(dx, dy, dz, 1.85);
  }
  fireball(s, x, y, z, c, vx, vz, own ? 0.62 : 1.05);
  sp.add(LIT, x + dx * 0.5 * c, y + dy * 0.5 * c, z + dz * 0.5 * c, 0.07, 4).size(c * 1.2, c * 2.1).move(0).rgb(0.2, 0.2, 0.2).fade(1, 0, 0.4).fire(1.9, 5, 0.05).still('star');
  const braked = !!v && !!groundTraits(v.defId)?.muzzleBrake;
  if (braked) for (let side = -1; side <= 1; side += 2) for (let i = 0; i < 2; i++) {
    const jx = rx * side - dx * (0.25 + i * 0.4), jy = 0.04, jz = rz * side - dz * (0.25 + i * 0.4), w = c * (0.62 - i * 0.12);
    sp.add(LIT, x + jx * w * 1.3 - dx * i * 0.25, y + jy, z + jz * w * 1.3 - dz * i * 0.25, 0.08, 4).vel(jx * 14, 0, jz * 14).size(w * 0.7, w * 1.2, 2).move(3, 0, 0).rgb(0.3, 0.28, 0.26).fade(1, 0, 0.35).fire(1.75, 9, 0.12).still('jet').along(jx, jy, jz, 1.7);
  }
  const smoke = own ? 0.62 : 0.85;
  for (let i = some(30 * k); i > 0; i--) {
    const d = cone(0.3), q = rand(3, 38) * Math.sqrt(c), t = rand(0.86, 1.12);
    sp.add(LIT, x + dx * rand(0, 1.5) * c, y + dy * c * 0.6, z + dz * rand(0, 1.5) * c, rand(1.6, 5) * Math.sqrt(c), 2).vel(vx + d.x * q, d.y * q, vz + d.z * q).size(0.42 * c, rand(1.6, 3.4) * c, 4).move(6, 0.22, 1, 0.5)
      .rgb(0.56 * t, 0.54 * t, 0.51 * t).fade(smoke * rand(0.3, 0.75), 0.07, 0.1).fire(rand(1.1, 1.5), 13).tile(i % 3 ? (i & 1 ? 'wisp' : 'wisp2') : 'blast', 0, i % 3 ? 0 : 7).spin(srand() * 1.2);
  }
  if (braked) for (let i = some(12 * k); i > 0; i--) {
    const side = i & 1 ? 1 : -1, q = rand(7, 20) * Math.sqrt(c), bx = rx * side - dx * rand(0.1, 0.7), bz = rz * side - dz * rand(0.1, 0.7);
    sp.add(LIT, x + bx * 0.3, y, z + bz * 0.3, rand(0.9, 2.4), 2).vel(vx + bx * q, rand(-1, 1.6), vz + bz * q).size(0.3 * c, rand(1.1, 2.0) * c, 3).move(4.6, 0.2, 1, 0.5).rgb(0.56, 0.54, 0.51, 0.1).fade(smoke * rand(0.3, 0.65), 0.01, 0.1).fire(rand(0.9, 1.3), 14).tile(i & 2 ? 'blast2' : 'wisp2', 0, i & 2 ? 8 : 0).spin(srand() * 1.2);
  }
  for (let i = some(7 * k); i > 0; i--) {
    sp.add(LIT, x, y, z, rand(1.4, 2.6), 0).vel(vx + dx * rand(0.4, 2.6) + srand() * 0.2, rand(0.1, 0.6), vz + dz * rand(0.4, 2.6) + srand() * 0.2).size(0.09, rand(0.5, 0.95), 1.6).move(0.9, 0.35, 1, 0.5).rgb(0.62, 0.6, 0.57).fade(0.34, 0.15, 0.3).tile('wisp').delay(rand(0.1, 1.5)).spin(srand());
  }
  sparks(s, x, y, z, 9 * c * k, 60, 0.3, 0.3, 0.012);

  const gx = x + dx * 1.2, gz = z + dz * 1.2, gy = s.map.height(gx, gz, y), clear = y - gy;
  if (clear < 5.5) {
    const surf = s.map.surface(gx, gz), g = groundOf(s, surf), near = 1 - clear / 5.5;
    if (g.loose > 0) {
      const p = Math.sqrt(near) * Math.min(1.2, c) * Math.min(1.1, 0.25 + g.loose);
      for (let i = some(38 * k * near); i > 0; i--) {
        const a = Math.random() * 6.283, f = rand(0.3, 1), wx = Math.cos(a) * 0.75 + dx * 0.55, wz = Math.sin(a) * 0.75 + dz * 0.55, q = rand(4, 19) * Math.sqrt(c), ox = gx + wx * f * 1.6 * c, oz = gz + wz * f * 1.6 * c;
        sp.add(LIT, ox, s.map.height(ox, oz, y) + 0.25, oz, rand(1.6, 4.4) * Math.sqrt(c), 1).vel(wx * q, rand(0.3, 2.2), wz * q).size(0.5 * c, rand(1.5, 3) * c, 2.6).move(2.9, 0.12, 1, 0.5).rgb(g.dust[0], g.dust[1], g.dust[2], 0.12).fade(rand(0.55, 1) * p, 0.05, 0.12).tile(i & 1 ? 'wisp' : 'wisp2').spin(srand() * 0.7);
      }
      dustRing(s, gx, gy, gz, 4.2 * c, 26 * near, 0.4 * p, surf, 1.3);
    }
  }
  if (dist > 350) farShot(s, x, y, z, c, dx, dz, dist);
  if (shell.type === 'APFSDS' || shell.type === 'APDS') for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + rand(0, 0.6), ox = _r.x * Math.cos(a) + _u.x * Math.sin(a), oy = _r.y * Math.cos(a) + _u.y * Math.sin(a), oz = _r.z * Math.cos(a) + _u.z * Math.sin(a), q = shell.velocity * 0.32;
    s.bits.add(SPLINTER, x + dx * 7 + ox * 0.15, y + dy * 7 + oy * 0.15, z + dz * 7 + oz * 0.15, dx * q + ox * 17, dy * q + oy * 17, dz * q + oz * 17, 0.085, 0.03, 0.24, 3).aim(dx + ox * 0.35, dy + oy * 0.35, dz + oz * 0.35, 3).look(0.32, 0.33, 0.34, 0.05, 0.42);
  }
}

function fireball(s: FxStage, x: number, y: number, z: number, c: number, vx: number, vz: number, life: number) {
  const dx = _d.x, dy = _d.y, dz = _d.z;
  for (let i = 0; i < 9; i++) {
    const f = i / 8, d = cone(0.55), at = c * (0.5 + 2.1 * f), q = c * (5 + 11 * f), w = c * (0.62 + 0.75 * Math.sin(Math.PI * (0.2 + 0.7 * f))) * rand(0.85, 1.15), out = c * 0.55 * Math.sin(Math.PI * Math.min(1, 0.15 + f));
    s.sp.add(LIT, x + dx * at + (d.x - dx) * out, y + dy * at + (d.y - dy) * out, z + dz * at + (d.z - dz) * out, life * rand(0.75, 1.3), 4).vel(vx + d.x * q, d.y * q + 0.6, vz + d.z * q).size(w * 0.62, w * 1.45, 7).move(7, 1.5, 0.5)
      .rgb(0.16, 0.14, 0.12).rgbEnd(0.5, 0.48, 0.45).fade(1, 0, 0.22).fire(rand(1.15, 1.45), rand(1.3, 4.6), 0.75).tile(i & 1 ? 'blast' : 'blast2', 0, 3).spin(srand() * 1.5);
  }
}

function farShot(s: FxStage, x: number, y: number, z: number, c: number, dx: number, dz: number, dist: number) {
  const k = Math.min(1, (dist - 350) / 450), w = Math.sqrt(c), sp = s.sp, gy = s.map.height(x, z, y), g = groundOf(s, s.map.surface(x, z));
  glow(s, x + dx * c, y, z + dz * c, 9 * c, 3 * k, 0.15);
  // Counts stay free of `density`: low quality must show a firing tank as well as ultra does.
  for (let i = 0; i < 5; i++) sp.add(LIT, x + dx * i * 1.6 * w, y + rand(0, 0.8), z + dz * i * 1.6 * w, rand(5, 9), 2).vel(dx * (1 + i) + srand(), rand(0.4, 1.3), dz * (1 + i) + srand()).size(1.4 * w, rand(4, 6.5) * w, 1.4).move(0.8, 0.12, 1, 0.5).rgb(0.74, 0.72, 0.68).fade(0.7 * k, 0.04, 0.12).tile(i & 1 ? 'billow' : 'wisp').spin(srand() * 0.3);
  if (y - gy < 5.5 && g.loose > 0) for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + rand(0, 0.8), ox = x + Math.cos(a) * 3 * w, oz = z + Math.sin(a) * 3 * w;
    sp.add(LIT, ox, s.map.height(ox, oz, y) + 0.6, oz, rand(5, 8), 1).vel(Math.cos(a) * 3, rand(0.3, 1), Math.sin(a) * 3).size(1.6 * w, rand(4, 6) * w, 1.6).move(1.2, 0.1, 1, 0.5).rgb(0.5 * (g.dust[0] + 0.8), 0.5 * (g.dust[1] + 0.74), 0.5 * (g.dust[2] + 0.64)).fade(0.6 * k * Math.min(1, g.loose), 0.06, 0.12).tile(i & 1 ? 'wisp' : 'wisp2').spin(srand() * 0.3);
  }
}

export function autoShot(s: FxStage, v: VehicleState | undefined, w: WeaponDef | undefined, shell: ShellDef, x: number, y: number, z: number, dir: V3): void {
  const c = shell.caliberMm / 100, mg = shell.caliberMm < 16, sp = s.sp, k = lod(s, x, y, z, 2.4), rpm = w?.rpm ?? 600, thin = Math.min(1, 700 / rpm);
  const dist = Math.hypot(x - s.cam.x, y - s.cam.y, z - s.cam.z), vx = v?.vel.x ?? 0, vy = v?.vel.y ?? 0, vz = v?.vel.z ?? 0;
  if (dist > 3500) return;
  const eye = v?.id === s.localVehicle ? Math.min(1, Math.max(0.1, (dist / 12) ** 2)) : 1;
  frame(dir[0], dir[1], dir[2]);
  const dx = _d.x, dy = _d.y, dz = _d.z, f = mg ? 0.17 : 0.24 + c * 1.1;
  glow(s, x + dx * f, y + dy * f, z + dz * f, f * 3.4, (mg ? 2.4 : 4.5) * eye, 0.035);
  for (let i = 0; i < (mg ? 1 : 2); i++) sp.add(LIT, x + dx * f * (1 + i), y + dy * f * (1 + i), z + dz * f * (1 + i), 0.032 + 0.012 * i, 2).vel(vx, vy, vz).size(f * 0.7, f * rand(0.8, 1.1), 1).move(0).rgb(0.2, 0.2, 0.2).fade(1, 0, 0.6).fire(rand(1.3, 1.9), 8, 0.08).still('jet').along(dx + srand() * 0.12, dy + srand() * 0.12, dz + srand() * 0.12, rand(1.3, 2.1));
  if (!mg && Math.random() < thin) sp.add(LIT, x, y, z, 0.035, 2).vel(vx, vy, vz).size(f * 0.8, f * 1.3).move(0).fade(1, 0, 0.5).fire(1.5, 4, 0.05).still('star');
  if (Math.random() < (mg ? 0.3 : 1.6 * thin)) s.li.flash(x + dx * 1.3, y + dy * 1.3 + 0.7, z + dz * 1.3, (mg ? 60 : 200 + 700 * c) * eye, mg ? 10 : 22, 26, s.cam);
  if (!mg) s.kick((v?.id === s.localVehicle ? 0.05 : 0.035) * (1 + c), v?.id === s.localVehicle ? 0 : dist, 0.33);
  for (let i = some((mg ? 0.35 : 1.1) * thin * k); i > 0; i--) {
    const q = rand(4, 18);
    sp.add(LIT, x + dx * f, y + dy * f, z + dz * f, rand(0.5, 1.5), 0).vel(vx * 0.9 + dx * q, vy * 0.9 + dy * q + 0.2, vz * 0.9 + dz * q).size(f * 0.4, f * rand(1.6, 3), 2.4).move(5, 0.3, 1, 0.5).rgb(0.58, 0.56, 0.53).fade(mg ? 0.2 : 0.36, 0.05, 0.15).tile(i & 1 ? 'wisp' : 'wisp2').spin(srand());
  }
  if (v && dist < 90 && Math.random() < thin * s.density) {
    const back = w?.mount === 'gun' ? (mg ? 1.2 : 2.4) : 0.8, side = rand(1.4, 3.2);
    casing(s, x - dx * back + _r.x * 0.2, y - dy * back + 0.05, z - dz * back + _r.z * 0.2, vx + _r.x * side, vy + rand(0.6, 1.8), vz + _r.z * side, c * 0.1, c * 0.62);
  }
}

export function launch(s: FxStage, v: VehicleState | undefined, shell: ShellDef, x: number, y: number, z: number, dir: V3, glare = 1): void {
  const c = Math.max(0.6, shell.caliberMm / 100), k = lod(s, x, y, z, 4), sp = s.sp, vx = v?.vel.x ?? 0, vy = v?.vel.y ?? 0, vz = v?.vel.z ?? 0;
  frame(-dir[0], -dir[1], -dir[2]);
  const dx = _d.x, dy = _d.y, dz = _d.z;
  glow(s, x + dx, y + dy, z + dz, 3.4 * c * Math.sqrt(glare), 5 * Math.sqrt(glare), 0.1);
  s.li.flash(x + dx * 2, y + dy * 2, z + dz * 2, 900 * c * glare, 32, 9 / Math.sqrt(glare), s.cam);
  s.kick(0.16 * c, v?.id === s.localVehicle ? 4 : Math.hypot(x - s.cam.x, y - s.cam.y, z - s.cam.z));
  for (let i = 0; i < 2; i++) sp.add(LIT, x + dx * (1 + i) * c, y + dy * (1 + i) * c, z + dz * (1 + i) * c, 0.12, 3).vel(vx, vy, vz).size(0.4 * c, 0.75 * c).move(0).rgb(0.3, 0.3, 0.3).fade(1, 0, 0.5).fire(1.8, 6, 0.12).still('jet').along(dx, dy, dz, 2.2);
  for (let i = some((v && v.vel.lengthSq() > 900 ? 7 : 20) * k); i > 0; i--) {
    const d = cone(0.3), q = rand(6, 34), t = rand(0.88, 1.1);
    sp.add(LIT, x + dx * 0.5, y + dy * 0.5, z + dz * 0.5, rand(1.2, 3.4), 2).vel(vx * 0.4 + d.x * q, vy * 0.4 + d.y * q, vz * 0.4 + d.z * q).size(0.3 * c, rand(1.2, 2.5) * c, 2.6).move(3.4, 0.25, 1, 0.6).rgb(0.72 * t, 0.71 * t, 0.69 * t).fade(rand(0.45, 0.9), 0.01, 0.12).fire(rand(0.8, 1.3), 11).tile(i & 1 ? 'blast' : 'wisp', 0, i & 1 ? 8 : 0).spin(srand());
  }
  const gx = x + dx * 3, gz = z + dz * 3, gy = s.map.height(gx, gz, y);
  if (y - gy < 5) dustRing(s, gx, gy, gz, 3.4 * c, 16, 0.4, s.map.surface(gx, gz), 1.8);
}

function pock(s: FxStage, shell: ShellDef, surface: SurfaceKind, at: V3, n: V3) {
  const kind = pockOf(surface), mm = shell.caliberMm;
  if (kind === null) return;
  const r = kind === POCK.stone ? 0.05 + mm * 0.0036 : kind === POCK.wood ? 0.05 + mm * 0.0032 : kind === POCK.tin ? 0.02 + mm * 0.0027 : 0.12 + mm * 0.004;
  if (shell.tntKg > 0.02 && BLASTS.has(shell.type) && n[1] < 0.75) { const b = 0.2 + 0.55 * Math.cbrt(shell.tntKg); s.pk.add(POCK.burn, at, n, b, 0.15 + b * 0.4); }
  s.pk.add(kind, at, n, r, 0.1 + r * 0.4);
}
const SPRAY: Partial<Record<SurfaceKind, readonly [number, number, number]>> = { brick: [6, 26, 1], concrete: [6, 26, 1.05], rock: [6, 24, 0.9], road: [4, 20, 0.8], ice: [9, 30, 0.8], wood: [9, 34, 0.6], glass: [10, 40, 0], metal: [2, 14, 0] };
export function impact(s: FxStage, shell: ShellDef, surface: SurfaceKind, x: number, y: number, z: number, n: V3, dir: V3, marks = true): void {
  if (marks) pock(s, shell, surface, [x, y, z], n);
  const c = Math.max(0.12, shell.caliberMm / 100), k = lod(s, x, y, z, 6 * c), g = groundOf(s, surface), sp = s.sp;
  const small = shell.caliberMm < 60, h = small ? 0.5 + 4.2 * c : 1.9 + 2.6 * c;
  if (shell.tntKg > 0.6 && shell.type !== 'APHE' && shell.type !== 'SAP') return;
  if (surface === 'water') { fountain(s, x, y, z, h * 2, 'water'); return; }
  const dn = dir[0] * n[0] + dir[1] * n[1] + dir[2] * n[2], rx = dir[0] - 2 * dn * n[0], ry = dir[1] - 2 * dn * n[1], rz = dir[2] - 2 * dn * n[2];
  const solid = g.hard || g.chip !== LUMP;
  if (solid) {
    frame(n[0] + rx * 0.35, n[1] + ry * 0.35 + 0.2, n[2] + rz * 0.35);
    const tin = surface === 'metal', [few, many, puff] = SPRAY[surface] ?? [6, 24, 1];
    chips(s, surface, (small ? few : many) * k, (g.chip === SPLINTER ? 0.1 : 0.05) + 0.13 * c, 5 + 9 * c, 0.9, () => [x + n[0] * 0.05, y + n[1] * 0.05, z + n[2] * 0.05]);
    if (puff) {
      frame(n[0] * 0.95 + rx * 0.25, 0.08 + 0.92 * n[1] + ry * 0.2, n[2] * 0.95 + rz * 0.25);
      for (let i = Math.max(small ? 2 : 6, some((small ? 4 : 16) * puff * k)); i > 0; i--) {
        const f = Math.random(), d = cone(0.2 + 0.5 * f), v = h * (small ? 11 : 10) * (1.15 - 0.85 * f), m = rand(0.35, 0.75), q = h * rand(0.14, 0.25) * (0.7 + 0.5 * f), [r0, g0, b0] = [0, 1, 2].map((j) => g.soil[j] + (g.dust[j] - g.soil[j]) * m) as [number, number, number];
        sp.add(LIT, x + n[0] * 0.04, y + n[1] * 0.04, z + n[2] * 0.04, rand(0.5, 1.1) * (0.7 + 0.5 * h ** 0.5) * (0.6 + 0.8 * f), 2).vel(d.x * v, d.y * v, d.z * v).size(q * 0.3, q * rand(1.1, 1.7), 5).move(9, -0.35, 0.8, 0.3)
          .rgb(r0, g0, b0).fade(rand(0.4, 0.75) * puff * (1 - 0.4 * s.wet), 0, 0.08).tile(i % 4 ? (i & 1 ? 'wisp' : 'wisp2') : 'billow').spin(srand() * 0.8);
      }
    }
    if (g.hard) {
      frame(rx + n[0] * 0.6, ry + n[1] * 0.6, rz + n[2] * 0.6);
      sparks(s, x, y, z, (small ? (tin ? 11 : 3) : tin ? 46 : 14) * Math.max(0.4, k) * (surface === 'brick' ? 0.4 : 1), tin ? 32 : 24, 0.8, tin ? 0.55 : 0.35, 0.012);
      if (tin || !small) glow(s, x + n[0] * 0.05, y + n[1] * 0.05, z + n[2] * 0.05, 0.12 + 1.5 * c, tin ? 7 : 5, 0.05);
    }
  } else {
    fountain(s, x, y, z, h, surface, n[0] * 0.8, 0.35 + 0.65 * n[1], n[2] * 0.8);
    frame(rx * 0.7 + n[0], ry * 0.7 + n[1], rz * 0.7 + n[2]);
    clods(s, x, y, z, (small ? 2 : 14) * k, 5 + 7 * c, 0.7, 0.03 + 0.07 * c, g.soil[0], g.soil[1], g.soil[2]);
    if (surface === 'grass') for (let i = some((small ? 2 : 10) * k); i > 0; i--) {
      const d = cone(0.8), v = rand(2, 7 + 4 * c);
      s.bits.add(LEAF, x, y + 0.05, z, d.x * v, d.y * v, d.z * v, 0.012 + 0.02 * c, 0.012, 0.07 + 0.09 * c, rand(1.5, 4)).look(0.09, 0.13, 0.035, 0, 0.9);
    }
  }
  frame(n[0] * 0.8 + rx * 0.35, n[1] * 0.8 + ry * 0.35 + 0.1, n[2] * 0.8 + rz * 0.35);
  for (let i = some((small ? 3 : 11) * k); i > 0; i--) {
    const d = cone(0.55), v = rand(1.5, 9) * (0.6 + c), t = rand(0.85, 1.12);
    sp.add(LIT, x + n[0] * 0.1, y + n[1] * 0.1, z + n[2] * 0.1, rand(0.8, 2.6) * (0.55 + 0.6 * c), 1).vel(d.x * v, d.y * v, d.z * v).size(0.12 + 0.22 * c, rand(0.7, 1.5) * (0.35 + 1.15 * c), 2.4).move(3, 0.1, 1, 0.4)
      .rgb(g.dust[0] * t, g.dust[1] * t, g.dust[2] * t).fade(rand(0.35, 0.7) * Math.min(1, 0.4 + g.loose), 0.03, 0.15).tile(i & 1 ? 'wisp' : 'billow').spin(srand());
  }
  if (!small && n[1] > 0.75) s.gd.scorch(x, y, z, 0.8 + c * 0.9, 0.4, g.soil);
}

const DARTS = new Set<ShellDef['type']>(['APFSDS', 'APDS']), JETS = new Set<ShellDef['type']>(['HEAT', 'ATGM']), BLASTS = new Set<ShellDef['type']>(['HE', 'HESH', 'HEVT', 'ROCKET', 'BOMB', 'GBU', 'IRAAM']);
export function scarOf(shell: ShellDef, outcome: HitOutcome): ScarShape {
  const d = shell.caliberMm / 1000, through = outcome === 'pen' || outcome === 'kill' || outcome === 'external', mg = d < 0.016, dart = DARTS.has(shell.type);
  const of = (kind: ScarShape['kind'], radius: number, core: number, heat: number): ScarShape => ({ kind, radius, core: Math.min(0.9, core / radius), heat });
  if (outcome === 'splash' || (BLASTS.has(shell.type) && !(through && d < 0.06))) { const r = 0.1 + 0.42 * Math.cbrt(Math.max(shell.tntKg, 0.002)); return of(SCAR.scorch, r, r * 0.34, d < 0.06 ? 0 : 0.45); }
  if (outcome === 'ricochet') return mg ? of(SCAR.streak, 0.02 + d * 3, d * 0.8, 0) : of(SCAR.streak, 0.05 + d * (dart ? 1.6 : 2.6), d * (dart ? 0.28 : 0.5), d < 0.06 ? 0.4 : 0.8);
  if (mg) return through ? of(SCAR.hole, 0.02 + d * 2.6, d * 0.6, 0) : of(SCAR.splash, 0.02 + d * 2.6, d * 0.9, 0);
  if (JETS.has(shell.type)) return through ? of(SCAR.hole, 0.1 + d * 3, 0.012 + d * 0.11, 1) : of(SCAR.scorch, 0.1 + d * 3, d * 0.9, 0.8);
  if (dart) return through ? of(SCAR.hole, 0.05 + d * 1.7, d * 0.22, 0.95) : of(SCAR.dent, 0.05 + d * 1.6, d * 0.3, 0.8);
  if (through) return of(SCAR.hole, 0.05 + d * (d < 0.06 ? 1.9 : 2.7), d * 0.56, d < 0.06 ? 0.6 : 1);
  return of(SCAR.dent, 0.05 + d * (d < 0.06 ? 1.8 : 2.4), d * 0.62, d < 0.06 ? 0.4 : 0.8);
}
export function armorHit(s: FxStage, shell: ShellDef, outcome: HitOutcome, at: Contact | null, x: number, y: number, z: number, n: V3, dir: V3): void {
  const c = Math.max(0.12, shell.caliberMm / 100), sp = s.sp, k = Math.max(0.4, lod(s, x, y, z, 5 * c)), small = shell.caliberMm < 60;
  const dn = dir[0] * n[0] + dir[1] * n[1] + dir[2] * n[2], rx = dir[0] - 2 * dn * n[0], ry = dir[1] - 2 * dn * n[1], rz = dir[2] - 2 * dn * n[2], dist = Math.hypot(x - s.cam.x, y - s.cam.y, z - s.cam.z);
  at?.mark?.(scarOf(shell, outcome));
  if (outcome === 'splash') return;
  if (outcome === 'ricochet') {
    glow(s, x, y, z, 1.7 * c + 0.35, small ? 5 : 11, 0.07, 1, 0.74, 0.42);
    s.li.flash(x + n[0], y + n[1], z + n[2], 300 * c, 16, 16, s.cam);
    frame(rx, ry, rz);
    sparks(s, x, y, z, (small ? 9 : 70) * k, small ? 40 : 75, 0.2, 0.6, 0.011 + 0.006 * c);
    sparks(s, x, y, z, (small ? 4 : 26) * k, 24, 0.75, 0.45, 0.01);
    if (!small) {
      const d = cone(0.06), v = 190;
      s.bits.add(LUMP, x, y, z, d.x * v, d.y * v, d.z * v, 0.05 * c, 0.05 * c, 0.13 * c, 5).look(0.2, 0.18, 0.16, 1.9, 0.06);
      sp.add(STREAK, x, y, z, 1.5, 4).vel(d.x * v, d.y * v, d.z * v).size(0.06 * c).move(0.14, -9.8, 0).rgb(9, 3.4, 0.9).rgbEnd(3, 0.5, 0.06).fade(1, 0, 0.6).streak(0.03);
      for (let i = some(5 * k); i > 0; i--) sp.add(LIT, x, y, z, rand(0.5, 1.2), 1).vel(rx * rand(3, 16), ry * rand(3, 16), rz * rand(3, 16)).size(0.12, rand(0.4, 0.8), 2.4).move(4, 0.3, 1).rgb(0.5, 0.48, 0.45).fade(0.4, 0.02, 0.15).tile('wisp');
    }
  } else {
    const pen = outcome === 'pen' || outcome === 'kill' || outcome === 'external';
    glow(s, x + n[0] * 0.2, y + n[1] * 0.2, z + n[2] * 0.2, (pen ? 2.1 : 1.7) * c + 0.3, small ? 5 : pen ? 11 : 9, 0.07, 1, 0.76, 0.46);
    s.li.flash(x + n[0] * 1.2, y + n[1] * 1.2, z + n[2] * 1.2, (pen ? 520 : 340) * c, 20, 15, s.cam);
    frame(n[0] * 0.9 + rx * 0.35, n[1] * 0.9 + ry * 0.35, n[2] * 0.9 + rz * 0.35);
    if (!small) sp.add(LIT, x + n[0] * 0.3 * c, y + n[1] * 0.3 * c, z + n[2] * 0.3 * c, 0.09, 3).size(0.6 * c, 1.25 * c).move(0).fade(1, 0, 0.4).fire(pen ? 1.9 : 1.5, 6, 0.05).still('star');
    sparks(s, x, y, z, (small ? 7 : pen ? 80 : 52) * k, pen ? 42 : 34, pen ? 0.75 : 1.15, pen ? 0.8 : 0.5, 0.011 + 0.006 * c);
    for (let i = some((small ? 1.5 : 10) * k); i > 0; i--) {
      const d = cone(0.8), v = rand(2, 13), t = rand(0.8, 1.2);
      sp.add(LIT, x + n[0] * 0.1, y + n[1] * 0.1, z + n[2] * 0.1, rand(0.7, 2.2), 1).vel(d.x * v, d.y * v, d.z * v).size(0.14 * c + 0.06, rand(0.6, 1.4) * (0.3 + c * 0.8), 2.4).move(3.8, 0.35, 1, 0.5).rgb(0.32 * t, 0.305 * t, 0.285 * t).fade(rand(0.28, 0.6), 0.02, 0.15).fire(rand(0.8, 1.3), 10).tile(i & 1 ? 'blast2' : 'wisp', 0, i & 1 ? 7 : 0).spin(srand());
    }
    if (pen && !small) {
      for (let i = some(16 * k); i > 0; i--) {
        const dl = rand(0.05, 1.5), d = cone(0.35), v = rand(5, 17) * (1.2 - dl * 0.5);
        sp.add(STREAK, x, y, z, rand(0.3, 0.8), 2).vel(d.x * v, d.y * v, d.z * v).size(0.012).move(1, -9.8, 0).rgb(8, 3.8, 1.1).rgbEnd(4, 0.8, 0.08).fade(1, 0, 0.5).streak(0.035).delay(dl);
        if (i & 1) sp.add(LIT, x + n[0] * 0.05, y + n[1] * 0.05, z + n[2] * 0.05, rand(1.2, 2.8), 1).vel(d.x * v * 0.24, d.y * v * 0.24 + 0.3, d.z * v * 0.24).size(0.06, rand(0.5, 1.1), 1.8).move(1.4, 0.7, 1, 0.6).rgb(0.13, 0.12, 0.115).fade(0.55, 0.1, 0.3).tile('billow').delay(dl * 1.8).spin(srand());
      }
      scrap(s, x, y, z, 5 * k, 11, 0.07 * c, 0, 0, 0, 0.5);
    }
  }
  s.kick(0.3 * c, dist, Math.max(0.3, c));
}
