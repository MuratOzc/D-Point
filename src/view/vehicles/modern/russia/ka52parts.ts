import * as THREE from 'three';
import type { V3 } from '../../../../core/types/ids.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import { body, secAt, secPoint } from '../../../../content/air/lines.ts';
import { KA52_LINES as L } from '../../../../content/modern/russia/ka52.ts';
import { add, type AirBuilder, cross, norm, type Style, sub } from '../../air/build.ts';
import { c, HOT, light, pitot, pod, wheel } from '../../air/details.ts';
import { rotorOf } from '../../air/rotor.ts';
import { aimed } from '../../air/spin.ts';

export const PAINT = 0x3a3f3b, BLACK = 0x1a1c1b, TAU = Math.PI * 2;
const UP: V3 = [-Math.PI / 2, 0, 0], DOWN: V3 = [Math.PI / 2, 0, 0], ACROSS: V3 = [0, Math.PI / 2, 0];
const ball = (r: number, from = 0, n = 10): [number, number][] => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((Math.PI / 2 - from) * i) / n; return [i < n ? r * Math.cos(a) : 0, r * Math.sin(a)]; });

export function nose(b: AirBuilder): void {
  const at: V3 = [0, -1.16, 3.92], st = c(0x4a5450), glass = c(0x0c1418, 0), R = 0.325;
  b.cyl(c(PAINT), [0, -0.9, 3.92], 0.3, 0.29, 0.2, DOWN, 28);
  b.own(aimed('yaw'), at, [0, 1, 0], () => { b.cyl(st, add(at, [0, 0.18, 0]), 0.28, 0.3, 0.14, DOWN, 28); });
  b.own(aimed(), at, [0, 1, 0], () => {
    b.lathe(st, [[0, -0.36], [0.13, -0.355], [0.22, -0.31], [0.285, -0.2], [R, -0.08], [R, 0.08], [0.285, 0.2], [0.22, 0.31], [0.13, 0.355], [0, 0.36]], at, ACROSS, 32);
    b.box(st, add(at, [0, 0, 0.15]), [0.42, 0.42, 0.34], 0.06);
    for (const [x, y, r] of [[0.095, 0.09, 0.078], [-0.095, 0.09, 0.078], [0.095, -0.1, 0.07], [-0.1, -0.1, 0.055]] as const) { b.disc(c(0x26302f), add(at, [x, y, 0.322]), r + 0.012, [0, 0, 0], 24); b.disc(glass, add(at, [x, y, 0.325]), r, [0, 0, 0], 24); }
  });
  b.both(() => {
    const p: V3 = [0.84, -0.32, 4.0], turn: V3 = [0, 0.9, 0];
    b.loft(body([[3.62, -0.31, 0.02, 0.04, 0.04, 2.2], [3.82, -0.31, 0.09, 0.1, 0.1, 2.4], [3.98, -0.32, 0.11, 0.115, 0.115, 2.2], [4.04, -0.32, 0.07, 0.09, 0.09, 2]], 0.78), { seg: 6, step: 0.1, capF: c(PAINT), ...c(PAINT) });
    b.cyl(c(0x202322), p, 0.108, 0.108, 0.09, turn, 20);
    b.lathe(c(0x14191b, 0.1), ball(0.098), add(p, [Math.sin(0.9) * 0.04, 0, Math.cos(0.9) * 0.04]), turn, 20);
    b.slab([[0.66, -0.17, 3.84], [0.66, -0.17, 3.68], [0.8, 0.06, 3.88], [0.8, 0.06, 3.93]], 0.022, c(BLACK));
    pitot(b, [0.8, 0.065, 3.87], 4.08, 0.014);
    b.slab([[0.6, -0.86, 3.66], [0.6, -0.86, 3.5], [0.66, -1.13, 3.68], [0.66, -1.13, 3.76]], 0.022, c(BLACK));
  });
}
export function gun(b: AirBuilder, def: AirDef): void {
  const chin = rotorOf(def).chin!, foot = chin.foot as V3, tip = def.weapons[0].muzzles[0], dark = c(0x2a2c2b, 0.5), steel: Style = { mat: 'steel' }, [x, y, z] = foot;
  b.box(c(BLACK), [-0.92, y, z + 0.05], [0.14, 0.5, 1.24], 0.04);
  b.cyl(c(PAINT), [-0.95, y, z], 0.28, 0.28, 0.06, ACROSS, 24);
  b.box(c(PAINT), [-1.02, -0.3, z + 0.05], [0.24, 0.05, 1.2], 0.015);
  b.tube(c(0x23251f), [[-0.92, -0.36, z - 0.45], [-1.06, -0.36, z - 0.38], [-1.06, -0.48, z - 0.2]], 0.06, 8);
  b.own(aimed(), foot, [0, 1, 0], () => {
    b.box(dark, [x, y, z + 0.02], [0.16, 0.2, 1.3], 0.025);
    b.box(dark, [x, y + 0.11, z - 0.05], [0.11, 0.08, 0.5], 0.02);
    b.box(c(PAINT), [x, y - 0.12, z + 0.1], [0.2, 0.05, 1.05], 0.02);
    b.cyl(dark, [x, y, z + 0.8], 0.075, 0.05, 0.4, 16);
    b.rod(dark, [x, y, z + 0.9], [x, y, tip[2] - 0.16], 0.04, 0.028, 14);
    for (const k of [1.12, 1.5, 1.9, 2.25]) b.cyl(dark, [x, y, z + k], 0.044, 0.044, 0.03, 14);
    b.lathe(steel, [[0.03, -0.2], [0.05, -0.18], [0.05, -0.08], [0.036, -0.075], [0.036, -0.055], [0.052, -0.05], [0.052, 0.01], [0.022, 0.012]], [x, y, tip[2]], [0, 0, 0], 16);
    b.disc({ mat: 'dark' }, [x, y, tip[2] + 0.013], 0.022, [0, 0, 0], 10);
    b.rod(steel, [x + 0.05, y - 0.05, z + 0.65], [x + 0.03, y - 0.03, z + 1.4], 0.016);
  });
}
const DUCT = [[1.345, -0.87, 1.25, -1.54, 0.57, 0.275, 0], [1.51, -0.94, 1.33, -1.58, 0.59, 0.34, 0.02], [1.61, -1.11, 1.35, -1.4, 0.735, 0.275, 0.08]] as const;
function exhaust(b: AirBuilder): void {
  const steel = c(0x8d8f90, 0.5), soot = c(0x0b0b0b, HOT.soot), dark = c(0x161716, 0.95);
  const on = (t: number, u: number, v: number, k = 1): V3 => {
    const [fx, fz, rx, rz, y, h, lean] = DUCT[0].map((p, i) => (1 - t) ** 2 * p + 2 * t * (1 - t) * DUCT[1][i] + t * t * DUCT[2][i]);
    return [(fx + rx) / 2 + ((fx - rx) / 2) * u * k - lean * v, y + h * v * k, (fz + rz) / 2 + ((fz - rz) / 2) * u * k];
  };
  const bend = (a: number): [number, number] => [Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.82, Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.82];
  const ring = (t: number, k = 1) => Array.from({ length: 28 }, (_, i) => on(t, ...bend((i / 28) * TAU), k));
  b.rings([ring(0, 1.16).map((p) => add(p, [-0.12, 0, 0])), ring(0, 0.93)], dark, false);
  const rows = Array.from({ length: 8 }, (_, i) => ring(i / 7)), pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], tint = new THREE.Color(steel.color);
  rows.forEach((row, i) => { row.forEach((p, k) => {
    const m = row.length, up = (k + 1) % m;
    pos.push(...p);
    nor.push(...norm(cross(sub(rows[Math.min(7, i + 1)][k], rows[Math.max(0, i - 1)][k]), sub(row[up], row[(k + m - 1) % m]))));
    col.push(tint.r, tint.g, tint.b, steel.a!);
    if (i < 7) idx.push(i * m + k, (i + 1) * m + up, i * m + up, i * m + k, (i + 1) * m + k, (i + 1) * m + up);
  }); });
  b.raw('decal', pos, nor, col, idx, [0, 0, 0]);
  b.sweep([ring(1), ring(1.015, 0.94)], steel, false);
  const sink: V3 = [-0.05, -0.05, 0.11], lip = ring(1.015, 0.94), deep = ring(1, 0.8).map((p) => add(p, sink)), inside = on(1, 0, 0);
  lip.forEach((p, i) => { const m = (i + 1) % lip.length; b.poly([p, lip[m], deep[m], deep[i]], inside, soot); });
  b.poly(deep, inside, soot);
  for (const a of [0.36, -0.4]) {
    for (const [out, wide, st] of [[1.012, 0.17, c(0xa3a5a5, 0.5)], [1.022, 0.125, soot]] as const) {
      const row = Array.from({ length: 8 }, (_, i) => { const q = i / 7, t = 0.5 + (q - 0.5) * (wide * 2 + 0.5), h = wide * Math.sin(Math.PI * (0.06 + 0.88 * q)) ** 0.5; return [on(t, ...bend(a - h), out), on(t, ...bend(a), out), on(t, ...bend(a + h), out)]; });
      for (let i = 0; i < 7; i++) for (const k of [0, 1]) b.poly([row[i][k], row[i][k + 1], row[i + 1][k + 1], row[i + 1][k]], [3, 0.6, -0.4], st);
    }
    const v = bend(a)[1], tip = on(1, 0.96, v), back = on(0.86, 0.96, v), way = add(tip, back, -1);
b.slab([add(tip, way, 0.8), add(on(1, 0.66, v), way, 0.5), on(1, 0.3, v), on(1, -0.9, v), add(on(1, -0.72, v), sink, 0.7), add(on(1, 0.72, v), sink, 0.7)], 0.016, soot);
  }
}
export function engines(b: AirBuilder): void {
  const n = secAt(L.nacelle, 0.9), x = n.x, y = 0.566, skin = c(PAINT), black = c(BLACK);
  b.poly(Array.from({ length: 30 }, (_, i) => secPoint(n, (i / 30) * TAU)), [x, y, 9], { mat: 'dark' });
  b.sweep([0.9, 0.915].map((z, i) => Array.from({ length: 30 }, (_, k) => { const p = secPoint(n, (k / 30) * TAU), q = i ? 0.95 : 1; return [x + (p[0] - x) * q, n.y + (p[1] - n.y) * q, z] as V3; })), black, false);
  b.cyl({ mat: 'dark' }, [x, y, 0.98], 0.27, 0.22, 0.18, [0, 0, 0], 28);
  b.lathe(c(0x1f2221), [[0.2, -0.17], [0.27, -0.09], ...ball(0.285)], [x, y, 1.19], [0, 0, 0], 32);
  b.rod(c(PAINT), [x + 0.25, y - 0.1, 1.24], [x + 0.37, y - 0.2, 0.74], 0.036);
  b.tube(c(0x8a8d86), [[x - 0.05, 0.94, 0.72], [x - 0.05, 1.03, 0.75], [x - 0.05, 1.03, 0.86], [x - 0.05, 0.87, 0.94]], 0.014, 6);
  exhaust(b);
  for (const z of [0.1, -0.5]) b.cyl(black, [x, 1.005, z], 0.11, 0.11, 0.012, UP, 18);
  b.loft(body([[-1.42, 0.35, 0.02, 0.03, 0.03, 2], [-1.6, 0.35, 0.1, 0.1, 0.1, 2.2], [-1.95, 0.34, 0.1, 0.09, 0.1, 2.2], [-2.35, 0.31, 0.02, 0.02, 0.02, 2]], 0.98), { seg: 6, step: 0.2, ...skin });
}
export function gear(b: AirBuilder, def: AirDef): void {
  const [main, front] = rotorOf(def).wheels, R = 0.345, W = 0.27, axle: V3 = [main[0], main[1] + R, main[2]], arm = c(0x59615a), bright = c(0xc9cdcb, 0.5), leg: V3 = [axle[0] - 0.19, axle[1], axle[2]], knee: V3 = [1.13, -1.06, -0.9], skin = c(PAINT);
  b.both(() => {
    b.box(c(0x141615), [0.89, -0.5, -0.78], [0.136, 0.66, 0.5], 0.03);
    b.rod(arm, [1.12, -0.4, -0.83], [1.13, -0.84, -0.85], 0.082, 0.078, 16);
    b.rod(arm, [0.9, -0.44, -0.83], [1.13, -0.44, -0.83], 0.05);
    b.rod(bright, [1.13, -0.82, -0.85], knee, 0.05, 0.05, 12);
    b.sphere(arm, knee, 0.075, [1, 1, 1], 12);
    b.rod(arm, [0.88, -0.95, -0.66], knee, 0.06, 0.06, 12);
    b.rod(arm, knee, leg, 0.065, 0.06, 12);
    b.rod(arm, [1.2, -0.72, -0.78], [1.2, -0.92, -0.72], 0.018);
    b.rod(arm, [1.2, -0.92, -0.72], add(knee, [0.05, 0, 0.02]), 0.018);
    b.rod({ mat: 'steel' }, leg, axle, 0.05);
    wheel(b, axle, R, W);
    b.loft(body([[-1.05, -0.38, 0.04, 0.05, 0.06, 2], [-1.13, -0.42, 0.09, 0.14, 0.26, 2.3], [-1.35, -0.52, 0.12, 0.28, 0.38, 3], [-1.75, -0.58, 0.115, 0.36, 0.33, 4], [-1.86, -0.58, 0.105, 0.36, 0.32, 4]], 0.86), { seg: 9, step: 0.2, capR: c(0x121413), ...skin });
    b.loft(body([[-1.82, -0.52, 0.06, 0.2, 0.02, 2], [-1.9, -0.52, 0.12, 0.3, 0.02, 2], [-2.25, -0.52, 0.125, 0.36, 0.02, 2], [-2.55, -0.52, 0.06, 0.28, 0.02, 2], [-2.78, -0.52, 0.01, 0.12, 0.02, 2]], 0.86), { seg: 9, step: 0.15, ...skin });
    b.loft(body([[-1.84, -0.67, 0.085, 0.16, 0.18, 4], [-2.3, -0.67, 0.06, 0.16, 0.14, 4], [-2.72, -0.62, 0.02, 0.1, 0.08, 3]], 0.84), { seg: 6, step: 0.4, capR: c(0x121413), ...c(0x121413) });
  });
  const f: V3 = [0, front[1] + 0.185, 3.24];
  b.box(c(0x141615), [0, -1.06, f[2] - 0.1], [0.34, 0.04, 0.8], 0.01);
  b.rod(arm, [0, -1.0, f[2] + 0.08], [0, f[1] + 0.2, f[2] + 0.05], 0.065, 0.06, 14);
  b.rod(bright, [0, f[1] + 0.22, f[2] + 0.05], f, 0.042, 0.042, 12);
  b.rod({ mat: 'steel' }, [0.2, f[1], f[2]], [-0.2, f[1], f[2]], 0.028);
  b.rod(arm, [0, f[1] + 0.25, f[2] - 0.03], [0, f[1] + 0.12, f[2] - 0.12], 0.018);
  b.rod(arm, [0, f[1] + 0.12, f[2] - 0.12], [0, f[1], f[2] - 0.02], 0.018);
  b.both(() => {
    wheel(b, [0.15, f[1], f[2]], 0.185, 0.14);
    b.slab([[0.17, -1.04, f[2] + 0.28], [0.17, -1.04, f[2] - 0.48], [0.25, -1.24, f[2] - 0.44], [0.25, -1.24, f[2] + 0.2]], 0.014, skin);
  });
}
export function stores(b: AirBuilder, def: AirDef): void {
  const tube = def.weapons[1].muzzles, s8 = def.weapons[2].muzzles[0], x = (tube[0][0] + tube[4][0]) / 2, mid = (tube[0][1] + tube[2][1]) / 2, z0 = -1.25, z1 = 1.45;
  const hang = (px: number): void => {
    b.slab([[px, 0.17, 0.04], [px, 0.17, 0.2], [px, 0.06, 0.78], [px, -0.16, 0.78], [px, -0.2, -0.42], [px, 0.06, -0.56]], 0.11, c(PAINT));
    b.box(c(0x6d756f), [px, -0.24, 0.16], [0.1, 0.14, 1.16], 0.015);
  };
  b.both((side) => {
    const own = side > 0 ? 0 : 1;
    hang(s8[0]);
    pod(b, [s8[0], s8[1], s8[2] - 0.85], 0.26, 1.7, 19, 0x4b524c);
    hang(x);
    b.box(c(0x33383a), [x, -0.36, 0.05], [0.14, 0.12, 1.3], 0.02);
    b.box(c(0x33383a), [x, mid, 0.05], [0.05, 0.5, 1.5], 0.01);
    for (const z of [-0.65, 0.75]) b.box(c(0x2b2f31), [x, mid, z], [0.44, 0.48, 0.06], 0.02);
    for (let k = 0; k < 4; k++) {
      const m = tube[k * 2], p: V3 = [m[0], m[1], 0];
      b.store(1, k * 2 + own, () => {
        b.lathe({ mat: 'decal' }, [[0.075, z0], [0.088, z0 + 0.03], [0.088, z0 + 0.14], [0.078, z0 + 0.16], [0.078, z1 - 0.16], [0.088, z1 - 0.14], [0.088, z1 - 0.02], [0.08, z1]], p, [0, 0, 0], 16, [0x2a2d2b, 0x3b413c, 0x2a2d2b, 0x4b524c, 0x2a2d2b, 0x3b413c, 0x2a2d2b].map((color) => ({ color })));
        b.disc(c(0x6f6a55), [p[0], p[1], z1 - 0.012], 0.082, [0, 0, 0], 16);
        b.disc(c(0x232625), [p[0], p[1], z0 + 0.01], 0.076, [0, Math.PI, 0], 16);
      });
    }
    const skin = c(PAINT), dark = c(0x2b2f2e);
    b.slab([[3.5, 0.2, -0.28], [3.5, 0.43, -0.42], [3.5, 0.43, -0.84], [3.5, 0.2, -0.84]], 0.03, skin);
    b.slab([[3.42, 0, 0.34], [3.42, -0.19, 0.26], [3.42, -0.19, -0.82], [3.42, 0, -0.82]], 0.05, skin);
    light(b, [3.64, 0.12, 0.05], b.mirrored ? 0x30e060 : 0xff3020, 0.032);
    b.rod(dark, [3.56, 0.24, -0.42], [3.82, 0.47, -0.3], 0.03);
    b.sphere(dark, [3.83, 0.48, -0.26], 0.075, [0.9, 0.9, 1.5], 14);
  });
}
export function hub(b: AirBuilder, y: number, dir: 1 | -1, top: boolean): void {
  const steel = c(0x5d605a, 0.5), olive = c(0x3e4334), dark = c(0x232523), drop = top ? 0.66 : 0.42;
  b.lathe(olive, [[0.11, -0.19], [0.17, -0.15], [0.18, -0.02], [0.18, 0.06], [0.14, 0.13], [0.11, 0.16]], [0, y, 0], UP, 22);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.42, d: V3 = [Math.cos(a), 0, -Math.sin(a)], t: V3 = [Math.sin(a) * dir, 0, Math.cos(a) * dir], at = (r: number, s: number, h: number): V3 => [d[0] * r + t[0] * s, y + h, d[2] * r + t[2] * s];
    const quad = (r: number, w: number, h: number): V3[] => [at(r, w, h), at(r, -w, h), at(r, -w, -h), at(r, w, -h)];
    for (const h of [0.085, -0.085]) b.sweep([quad(0.12, 0.11, 0.02), quad(0.34, 0.075, 0.02)].map((q) => q.map(([px, py, pz]): V3 => [px, py + h, pz])), olive);
    b.rod(steel, at(0.3, 0, -0.13), at(0.3, 0, 0.13), 0.05, 0.05, 12);
    b.sweep([quad(0.26, 0.055, 0.06), quad(0.44, 0.06, 0.065), quad(0.5, 0.085, 0.075), quad(0.8, 0.075, 0.06), quad(1.0, 0.085, 0.055)], olive);
    b.sweep([quad(0.96, 0.12, 0.05), quad(1.0, 0.13, 0.062), quad(1.08, 0.13, 0.062), quad(1.14, 0.12, 0.045)], dark);
    for (const s of [0.09, -0.09]) b.rod(steel, at(1.04, s, -0.085), at(1.04, s, 0.085), 0.024, 0.024, 8);
    for (const s of [1, -1]) for (let k = 0; k < 3; k++) b.disc(dark, at(0.58 + k * 0.12, s * (0.0865 - k * 0.0038), 0), 0.02, [0, Math.atan2(t[0] * s, t[2] * s), 0], 8);
    b.rod(steel, at(0.47, 0.06, -0.02), at(0.47, 0.2, -0.02), 0.035, 0.028, 10);
    b.rod(steel, at(0.47, 0.19, -0.02), at(0.31, 0.12, -drop), 0.016);
    b.rod(olive, at(0.1, 0.04, -drop), at(0.33, 0.13, -drop + 0.02), 0.045, 0.028, 10);
    if (!top) continue;
    b.rod(olive, at(0.05, 0, 0.23), at(0.27, 0.04, 0.25), 0.04, 0.024, 10);
    b.rod(steel, at(0.26, 0.04, 0.26), at(0.24, 0.06, -drop), 0.014);
  }
  b.lathe(olive, [[0.11, -0.05], [0.23, -0.035], [0.23, 0.03], [0.11, 0.05]], [0, y - drop, 0], UP, 24);
  if (top) b.lathe(olive, [[0.095, 0.14], [0.09, 0.2], [0.11, 0.21], [0.11, 0.26], [0.06, 0.28], [0, 0.28]], [0, y, 0], UP, 18);
}
export function mast(b: AirBuilder, def: AirDef): void {
  const r = rotorOf(def), y = r.hub[1], y2 = y + r.coaxial!, steel = c(0x6d7069, 0.5), olive = c(0x3e4334);
  b.lathe(olive, [[0.4, -0.72], [0.32, -0.63], [0.24, -0.6], [0.2, -0.46]], [0, y, 0], UP, 26);
  b.cyl(steel, [0, y - 0.32, 0], 0.115, 0.115, 0.5, UP, 20);
  b.lathe(olive, [[0.1, 0.13], [0.13, 0.17], [0.13, 0.27], [0.17, 0.29]], [0, y, 0], UP, 22);
  b.lathe(steel, [[0.17, 0.29], [0.165, 0.31], [0.165, 0.56], [0.17, 0.58]], [0, y, 0], UP, 24);
  b.lathe(olive, [[0.2, 0.58], [0.2, 0.63], [0.12, 0.66], [0.12, 0.72], [0.09, 0.74], [0.09, r.coaxial! - 0.16]], [0, y, 0], UP, 22);
  for (const a of [0.9, 3, 5.1]) { const q = Math.cos(a), s = Math.sin(a); b.rod(olive, [q * 0.3, y - 0.4, s * 0.3], [q * 0.3, y - 0.66, s * 0.3], 0.024); b.rod(steel, [q * 0.24, y + 0.06, s * 0.24], [q * 0.25, y2 - 0.64, s * 0.25], 0.015); }
}
export function trim(b: AirBuilder): void {
  const olive = c(PAINT), dark = c(0x2b2f2e), pale = c(0x66716a);
  b.box(olive, [0, -1.02, -0.06], [1.1, 0.13, 1.18], 0.03);
  b.box(olive, [0, 1.0, -1.62], [0.3, 0.14, 0.3], 0.03);
  b.sphere({ mat: 'glow', color: 0x8a2a20 }, [0, 1.085, -1.62], 0.05, [1, 0.9, 1], 12);
  b.lathe(dark, [[0.1, -0.06], [0.1, 0.07], [0.085, 0.09], [0, 0.09]], [0, 0.93, -2.95], UP, 18);
  for (const [y, z] of [[0.86, -3.34], [0.74, -4.5]] as const) b.cyl(pale, [0, y, z], 0.1, 0.09, 0.05, UP, 16);
  b.slab([[0, 0.83, -3.52], [0, 0.89, -3.66], [0, 0.83, -4.14], [0, 0.74, -4.18]], 0.14, dark);
  b.slab([[0, 0.66, -5.26], [0, 0.64, -5.5], [0, 1.04, -5.6], [0, 1.04, -5.46]], 0.04, pale);
  for (const [y, z] of [[-0.92, -1.91], [-0.7, -3.18]] as const) b.slab([[0, y, z + 0.11], [0, y, z - 0.11], [0, y - 0.32, z - 0.09], [0, y - 0.32, z + 0.07]], 0.05, pale);
  b.slab([[0, 0.0, -6.95], [0, 0.06, -7.5], [0, -0.1, -7.42], [0, -0.13, -7.2]], 0.03, olive);
  b.rod(dark, [0, 0.2, -7.7], [0, 0.24, -7.95], 0.045, 0.035, 12);
  light(b, [0, 0.24, -7.96], 0xf4f0e0, 0.026);
  b.box(olive, [0, 1.5, -8.36], [0.03, 0.66, 0.13], [-0.03, 0, 0], 0.006);
  b.both(() => {
    b.loft(body([[3.72, -0.92, 0.03, 0.05, 0.05, 2.4], [3.4, -0.93, 0.13, 0.12, 0.12, 2.8], [1.6, -0.93, 0.14, 0.12, 0.12, 2.8], [0.62, -0.9, 0.05, 0.06, 0.06, 2.4]], 0.79), { seg: 6, step: 0.5, ...olive });
    for (const z of [2.48, 1.83]) { b.rod(pale, [0.92, -0.78, z + 0.08], [1.0, -0.97, z], 0.013); b.rod(pale, [0.92, -0.78, z - 0.14], [1.0, -0.97, z - 0.16], 0.013); b.rod(pale, [1.0, -0.97, z], [1.0, -0.97, z - 0.16], 0.015); }
    b.cyl(c(0x454c48), [0.72, -0.95, -0.9], 0.19, 0.19, 0.22, DOWN, 22);
    b.lathe(c(0x3f4743), ball(0.185), [0.72, -1.04, -0.9], DOWN, 22);
    b.cyl(dark, [0.83, 0.47, -2.47], 0.12, 0.12, 0.14, ACROSS, 20);
    b.disc({ mat: 'dark' }, [0.902, 0.47, -2.47], 0.095, ACROSS, 18);
    for (let i = 0; i < 9; i++) b.box(c(0x111312), [0.862, 0.72 - i * 0.045, -2.2 + i * 0.012], [0.03, 0.026, 0.26], [0, 0, 0.14], 0.003);
    b.cyl(olive, [0.34, 0.26, -6.37], 0.1, 0.08, 0.12, ACROSS, 18);
    b.lathe(dark, ball(0.08), [0.39, 0.26, -6.37], ACROSS, 18);
    b.slab([[0.05, 0.82, 2.0], [0.05, 0.82, 1.9], [0.05, 0.94, 1.84], [0.05, 0.94, 1.9]], 0.012, dark);
  });
}
