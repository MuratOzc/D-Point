import type { V3 } from '../../../../core/types/ids.ts';
import { body, secAt, secPoint, type Body } from '../../../../content/air/lines.ts';
import { add, type AirBuilder, mix, ringAngle, type Style, sub } from '../../air/build.ts';
import { c, darken, light, wheel } from '../../air/details.ts';
import { fold, leg } from '../../air/live.ts';

export const SKIN = c(0x626d4a);
const TAU = Math.PI * 2, STEEL: Style = { mat: 'steel' }, WHITE = c(0x9da19d), SAND = 0x8a7350, GREEN = c(0x3c4a33);
const LEAN = 0.46;

function leant(glass: Body, z0: number, s: number, dz: number): V3 {
  const base = secAt(glass, z0).y;
  let p: V3 = [0, base, z0];
  for (let i = 0; i < 16; i++) { const sec = secAt(glass, z0 + dz + LEAN * (p[1] - base)); p = secPoint(sec, ringAngle(sec, s)); }
  return p;
}
const grow = (glass: Body, p: V3, by: number): V3 => { const y = secAt(glass, p[2]).y, l = Math.hypot(p[0], p[1] - y) || 1; return [p[0] + (p[0] / l) * by, p[1] + ((p[1] - y) / l) * by, p[2]]; };
export function bow(b: AirBuilder, glass: Body, z: number, width: number, st: Style = SKIN): void {
  const n = 32, row = (s: number): V3[] => ([[-0.5, 0.01], [0.5, 0.01], [0.5, -0.03], [-0.5, -0.03]] as const).map(([k, out]) => grow(glass, leant(glass, z, s, k * width), out));
  b.sweep(Array.from({ length: n + 1 }, (_, i) => row((2 * i) / n)), st);
}
export function posts(b: AirBuilder, glass: Body, [x0, z0]: [x: number, z: number], [x1, z1]: [x: number, z: number], width: number): void {
  const n = 12, at = (z: number, px: number, out: number): V3 => {
    const s = secAt(glass, z);
    return [px, s.y + s.t * (1 - Math.min(0.97, px / s.w) ** s.n) ** (1 / s.n) + out, z];
  };
  b.both(() => b.sweep(Array.from({ length: n + 1 }, (_, i) => { const u = i / n, z = z0 + (z1 - z0) * u, x = x0 + (x1 - x0) * u, h = width / 2; return [at(z, x - h, 0.012), at(z, x + h, 0.012), at(z, x + h, -0.03), at(z, x - h, -0.03)]; }), SKIN));
}

export function mouth(b: AirBuilder, nacelle: Body, top: number, bottom: number): void {
  const z0 = nacelle[nacelle.length - 1]!.z, s = secAt(nacelle, z0), n = 44, hi = s.y + s.t, lo = s.y - s.b;
  const at = (a: number, k: number, back: number): V3 => { const p = secPoint({ ...s, w: s.w * k, t: s.t * k, b: s.b * k }, a); return [p[0], p[1], bottom + ((top - bottom) * (p[1] - lo)) / (hi - lo) - back]; };
  const row = (i: number): V3[] => { const a = ringAngle(s, ((i % n) / n) * 4), q = at(a, 1, 0); return [[q[0], q[1], z0], at(a, 0.995, 0.035), at(a, 0.975, 0.008), at(a, 0.94, 0), at(a, 0.9, 0.012), at(a, 0.875, 0.06), ((e: V3): V3 => [e[0], e[1], z0])(at(a, 0.87, 0))]; };
  b.rings(Array.from({ length: n + 1 }, (_, i) => row(i)), GREEN, false);
}
export function noseCap(b: AirBuilder): void {
  const face = (y: number): number => 7 + ((y + 0.256) / 0.208) * 0.14;
  const ring = (k: number, w: number, top: number, low: number): V3[] => {
    const y = (top + low) / 2, h = (top - low) / 2;
    return Array.from({ length: 32 }, (_, i) => { const p = secPoint({ z: 0, x: 0, y, w, t: h, b: h, n: 2.5, m: 2.6 }, (i / 32) * TAU); return [p[0], p[1], 6.92 + (face(p[1]) - 6.92) * k]; });
  };
  b.rings([ring(0, 0.246, 0.04, -0.281), ring(0.45, 0.235, 0.012, -0.277), ring(0.75, 0.215, -0.01, -0.271), ring(0.93, 0.185, -0.03, -0.264), ring(1, 0.155, -0.052, -0.25)], GREEN);
  const pane = (wt: number, wb: number, t: number, l: number, out: number): V3[] => [[wt, t, face(t) + out], [-wt, t, face(t) + out], [-wb, l, face(l) + out], [wb, l, face(l) + out]];
  b.poly(pane(0.066, 0.092, -0.074, -0.232, 0.003), [0, -0.3, 9], c(SAND));
  b.poly(pane(0.055, 0.078, -0.084, -0.222, 0.006), [0, -0.3, 9], c(0xa8571d, 0.35));
}
export const TROUGH = { z: [5.62, 6.72], s: [3.25, 3.83] } as const;
export function gun(b: AirBuilder, hull: Body, muzzles: readonly V3[]): void {
  const [za, zb] = TROUGH.z, [sa, sb] = TROUGH.s, nz = 14, ns = 8;
  const at = (i: number, j: number): { p: V3; d: number } => {
    const u = i / nz, v = j / ns, z = za - 0.01 + (zb - za + 0.02) * u, sec = secAt(hull, z), p = secPoint(sec, ringAngle(sec, sa - 0.02 + (sb - sa + 0.04) * v));
    const d = i && i < nz ? Math.min(1, (1 - u) / 0.52) * Math.min(1, 3 * v, 3 * (1 - v)) : 0;
    return { p: add(p, [-0.11 * d - 0.003, 0.17 * d + 0.002, 0]), d };
  };
  for (let i = 0; i < nz; i++) for (let j = 0; j < ns; j++) {
    const q = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)], deep = q.reduce((t, e) => t + e.d / 4, 0);
    b.poly(q.map((e) => e.p), [3, -1.5, q[0]!.p[2]], c(darken(SAND, 1 - 0.72 * deep)));
  }
  for (const m of muzzles) {
    b.rod(STEEL, [m[0], m[1], m[2] - 0.4], m, 0.031, 0.029, 12);
    b.cyl(STEEL, [m[0], m[1], m[2] - 0.04], 0.04, 0.04, 0.07, 12);
    b.disc({ mat: 'dark' }, [m[0], m[1], m[2] + 0.002], 0.019, [0, 0, 0], 10);
  }
  const [p, q] = muzzles as [V3, V3];
  b.box(STEEL, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, p[2] - 0.13], [0.16, 0.07, 0.06], 0.015);
}

export const STATIONS: readonly (readonly [x: number, nose: number, low: number])[] = [[1.99, 1.5, 0.2], [2.75, 1.25, 0.17], [3.52, 1, 0.14], [4.28, 0.7, 0.11], [5.03, 0.3, 0.19]];
export function pylons(b: AirBuilder): void {
  for (const [x, z, y] of STATIONS) {
    const edge = 1.18 - (x - 1.22) * 0.3574, wing = 0.78 - (x - 1.22) * 0.0636, outer = x > 5;
    b.slab([[x, y + 0.02, z - 0.02], [x, y + 0.15, z - 0.03], [x, wing - 0.1, edge + 0.02], [x, wing - 0.02, edge - 0.12], [x, wing - 0.06, z - 1.75], [x, y + 0.05, z - 1.72], [x, y, z - 1.5], [x, y, z - 0.1]], outer ? 0.08 : 0.115, SKIN);
  }
}

export function mainGear(b: AirBuilder, low: number): void {
  const top: V3 = [0.97, -0.15, -0.1], axle: V3 = [1.25, 0.42 - low, -0.28], knee: V3 = [1, -0.9, 0.2], arm: V3 = [1.04, axle[1], -0.24], f = fold(sub(axle, top), [-0.1, 0.18, 1]);
  b.own(leg(f.angle), top, f.axis, () => {
    b.rod(WHITE, top, mix(top, knee, 0.6), 0.06, 0.055, 14);
    b.rod(c(0xe2e5e6, 0.5), mix(top, knee, 0.55), knee, 0.042, 0.042, 12);
    b.sphere(WHITE, knee, 0.085, [0.9, 1, 1], 12);
    b.rod(WHITE, knee, arm, 0.062, 0.05, 12);
    b.rod(STEEL, arm, axle, 0.045, 0.045, 12);
    b.rod(WHITE, [0.99, -0.22, -0.16], mix(knee, arm, 0.7), 0.042, 0.034, 12);
    b.rod(WHITE, mix(top, knee, 0.5), [0.8, -0.34, 0.3], 0.024, 0.024, 8);
    b.tube(c(0x1a1a1a), [mix(top, knee, 0.2), add(mix(top, knee, 0.6), [0.06, 0, 0.03]), add(knee, [0.08, 0.05, 0.02]), arm], 0.009, 5);
    wheel(b, axle, 0.42, 0.33);
  }, 'gear');
}
export function noseGear(b: AirBuilder, low: number): void {
  const x = 0.14, top: V3 = [x, -0.22, 3.47], axle: V3 = [x, 0.33 - low, 3.22], knee: V3 = [x, -0.78, 3.5], f = fold(sub(axle, top), [0, 0.14, -1]);
  b.own(leg(f.angle), top, f.axis, () => {
    b.rod(WHITE, top, knee, 0.06, 0.05, 14);
    b.rod(c(0xe2e5e6, 0.5), [x - 0.14, knee[1], knee[2]], [x + 0.14, knee[1], knee[2]], 0.035, 0.035, 10);
    for (const s of [1, -1]) b.rod(WHITE, [x + s * 0.135, knee[1], knee[2]], [x + s * 0.13, axle[1], axle[2]], 0.034, 0.024, 10);
    b.rod(WHITE, [x, -0.32, 3.12], [x, -0.72, 3.46], 0.024, 0.024, 8);
    b.rod(STEEL, [x - 0.14, axle[1], axle[2]], [x + 0.14, axle[1], axle[2]], 0.022, 0.022, 8);
    wheel(b, axle, 0.33, 0.2);
    const guard = (r: number, a: number): V3 => [0, axle[1] + Math.sin(a) * r, axle[2] - Math.cos(a) * r], green = c(0x2f5a3c);
    for (let i = 0; i < 8; i++) { const a = -0.35 + i * 0.19, e = a + 0.19; b.slab([guard(0.355, a), guard(0.355, e), guard(0.385, e), guard(0.385, a)].map((p) => [x, p[1], p[2]] as V3), 0.24, green); }
    for (const s of [1, -1]) for (const a of [-0.3, 0.45, 1.1]) b.rod(green, [x + s * 0.115, axle[1], axle[2]], [x + s * 0.115, guard(0.37, a)[1], guard(0.37, a)[2]], 0.012, 0.012, 6);
    b.sphere({ mat: 'glow', color: 0x8f938c }, [x, -0.62, 3.56], 0.05, [1, 1, 0.5], 12);
  }, 'gear');
}

export function fittings(b: AirBuilder): void {
  const blade = (x: number, z: number, y0: number, y1: number, chord: number, rake: number, th = 0.02) => b.slab([[x, y0, z], [x, y0, z - chord], [x, y1, z - rake - chord * 0.8], [x, y1, z - rake]], th, SKIN);
  blade(0, 0.66, 1.27, 1.6, 0.15, -0.17);
  b.box(SKIN, [0, 1.607, 0.8], [0.035, 0.018, 0.42], 0.006);
  b.outer(() => { b.loft(body([[4.2, 1.29, 0.02, 0.01, 0.02], [4.1, 1.29, 0.07, 0.08, 0.03], [4.02, 1.29, 0.075, 0.085, 0.03]]), { ...SKIN, seg: 5, capR: { mat: 'dark' } }); });
  b.loft(body([[-2.68, 1.345, 0.085, 0.075, 0.09, 2.6], [-3.1, 1.34, 0.085, 0.075, 0.09, 2.6], [-3.5, 1.31, 0.05, 0.04, 0.06]]), { ...SKIN, seg: 6, capF: c(0x3b1512) });
  b.loft(body([[-4.95, 1.38, 0.05, 0.06, 0.15], [-5.2, 1.4, 0.095, 0.115, 0.17], [-6.2, 1.415, 0.1, 0.1, 0.13], [-6.56, 1.43, 0.095, 0.085, 0.09], [-6.85, 1.45, 0.075, 0.065, 0.065], [-7.08, 1.455, 0.045, 0.04, 0.04], [-7.19, 1.455, 0.008, 0.008, 0.008]]), { ...SKIN, seg: 6, step: 0.3 });
  b.rod(SKIN, [0, 2.93, -5.42], [0, 2.94, -5.84], 0.03, 0.022, 8);
  b.rod(SKIN, [0, 3.12, -5.3], [0, 3.13, -5.66], 0.02, 0.016, 8);
  for (const s of [1, -1]) {
    b.slab([[s * 0.06, 1.88, -4.45], [s * 0.2, 1.89, -4.55], [s * 0.2, 1.89, -4.78], [s * 0.06, 1.88, -4.85]], 0.02, SKIN);
    b.loft(body([[-4.92, 1.38, 0.01, 0.01, 0.01], [-5, 1.38, 0.05, 0.035, 0.035], [-5.16, 1.38, 0.01, 0.01, 0.01]], s * 0.13), { ...SKIN, seg: 4 });
    b.rod(SKIN, [s * 0.28, 0.125, 6.42], [s * 0.285, 0.1, 7.15], 0.033, 0.028, 10);
    b.rod(c(0x8b8f8c, 0.5), [s * 0.285, 0.1, 7.1], [s * 0.29, 0.07, s > 0 ? 7.9 : 8.29], 0.02, 0.011, 8);
  }
  for (const z of [7.28, 7.4]) for (const a of [0, Math.PI / 2]) b.box(c(0x8b8f8c, 0.5), [-0.285, 0.094, z], [0.2, 0.006, 0.05], [0, 0, a + Math.PI / 4], 0.002);
  [5.74, 5.83, 5.92].forEach((z, i) => b.rod(SKIN, [0.035 * (i - 1), 0.36, z], [0.035 * (i - 1), 0.62 - i * 0.05, z], 0.008, 0.006, 5));
  for (const z of [-4.35, -4.78]) blade(0, z, 0.42 - (z + 4.35) * 0.1, 0.15 - (z + 4.35) * 0.3, 0.07, -0.02, 0.05);
  b.box(SKIN, [0, 0.2, -4.58], [0.05, 0.02, 0.5], [0.3, 0, 0], 0.008);
  for (const z of [-5.3, -5.42, -5.54]) b.rod(STEEL, [0, 0.62, z], [0, 0.4, z - 0.05], 0.009, 0.007, 5);
  b.sphere(STEEL, [0, 0.86, -6.6], 0.05, [1, 0.9, 1.2], 8);
  b.both((side) => {
    b.slab([[6.7, 0.35, -0.45], [6.7, 0.35, -1], [6.7, 0.1, -0.88], [6.7, 0.1, -0.52]], 0.018, SKIN);
    light(b, [7.165, 0.45, -0.85], side > 0 ? 0xff3020 : 0x30e060, 0.035);
    b.rod(STEEL, [0.5, 0.18, 2.92], [0.66, 0.18, 2.94], 0.014, 0.012, 6);
    for (const z of [-1.55, -1.95]) b.slab([[1.1, -0.12, z], [1.1, -0.12, z - 0.16], [1.19, -0.12, z - 0.15], [1.19, -0.12, z - 0.02]], 0.012);
  });
}
