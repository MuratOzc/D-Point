import * as THREE from 'three';
import type { V3 } from '../../../../core/types/ids.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import { body, secAt, secPoint } from '../../../../content/air/lines.ts';
import { AH64_LINES as L } from '../../../../content/modern/nato/ah64d.ts';
import { add, type AirBuilder, mix, type Style } from '../../air/build.ts';
import { c, HOT, light, pod, pylon, wheel } from '../../air/details.ts';
import { rotorOf } from '../../air/rotor.ts';
import { aimed } from '../../air/spin.ts';

export const DRAB = 0x43473a, BLACK = 0x1d1f1d, TAU = Math.PI * 2;
const ACROSS: V3 = [0, Math.PI / 2, 0], UP: V3 = [-Math.PI / 2, 0, 0], RUBBER = 0x23251f, CHROME = 0xa9aeab;
const ring = (pts: readonly (readonly [number, number])[]) => pts.map(([r, z]) => [r, z] as [number, number]);

export function nose(b: AirBuilder): void {
  const at: V3 = [0, -0.17, 4.84], st = c(DRAB), glass = c(0x0c1114, 0);
  b.poly(Array.from({ length: 30 }, (_, i) => secPoint(secAt(L.fuselage, 4.56), (i / 30) * TAU)), [0, 0, 9], c(BLACK));
  b.cyl(st, [0, -0.15, 4.6], 0.28, 0.2, 0.18, 24);
  b.loft(body([[4.25, 0.1, 0.28, 0.16, 0.2, 2.6], [4.45, 0.1, 0.355, 0.14, 0.2, 2.8], [4.64, 0.09, 0.355, 0.11, 0.14, 2.8], [4.76, 0.08, 0.29, 0.07, 0.08, 2.6], [4.82, 0.07, 0.17, 0.03, 0.04, 2.4]]), { seg: 8, step: 0.2, ...st });
  b.own(aimed(), at, [0, 1, 0], () => {
    b.both(() => { b.lathe(st, ring([[0.222, 0.05], [0.226, 0.07], [0.226, 0.25], [0.212, 0.31], [0.17, 0.352], [0, 0.366]]), at, ACROSS, 26); });
    b.cyl(c(BLACK), at, 0.19, 0.19, 0.12, ACROSS, 20);
    b.box(st, add(at, [0, 0.01, 0.02]), [0.07, 0.47, 0.46], 0.03);
    b.box(st, add(at, [-0.19, 0.01, 0.16]), [0.27, 0.34, 0.14], 0.055);
    b.box(c(0x4a2a25), add(at, [-0.19, 0.01, 0.228]), [0.22, 0.27, 0.01], 0.03);
    b.box(glass, add(at, [-0.19, 0.01, 0.232]), [0.2, 0.25, 0.01], 0.03);
    for (let i = 0; i < 5; i++) b.box(c(0x4a4e49), add(at, [-0.19, -0.08 + i * 0.045, 0.239]), [0.19, 0.01, 0.008], [0, 0, 0.5], 0.002);
    b.box(st, add(at, [0.18, 0.01, 0.16]), [0.24, 0.35, 0.15], 0.055);
    b.box(c(0x2e2236, 0), add(at, [0.18, 0.06, 0.233]), [0.12, 0.13, 0.01], 0.02);
    b.disc(c(0x15302f, 0), add(at, [0.18, -0.07, 0.236]), 0.055);
  });
  const eye: V3 = [0, 0.255, 4.56];
  b.cyl(st, [0, 0.19, 4.55], 0.16, 0.15, 0.07, [Math.PI / 2, 0, 0], 20);
  b.own(aimed(), eye, [0, 1, 0], () => {
    b.box(st, eye, [0.31, 0.155, 0.27], 0.05);
    b.box(glass, add(eye, [0.03, 0.005, 0.136]), [0.15, 0.11, 0.01], 0.02);
  });
}

export function gun(b: AirBuilder, def: AirDef): void {
  const foot: V3 = [0, -0.8, 2.62], tip = def.weapons[0].muzzles[0], y = tip[1], steel: Style = { mat: 'steel' }, dark = c(0x2a2c2a, 0.5), p: V3 = [0, y, 2.62];
  b.cyl(c(DRAB), add(foot, [0, 0.02, 0]), 0.27, 0.23, 0.14, [Math.PI / 2, 0, 0], 20);
  b.own(aimed('yaw'), foot, [0, 1, 0], () => {
    b.both(() => { b.slab([add(foot, [0.17, 0.02, 0.15]), add(foot, [0.17, 0.02, -0.16]), add(foot, [0.14, -0.36, -0.07]), add(foot, [0.14, -0.36, 0.08])], 0.035, c(DRAB)); });
    b.tube(c(RUBBER), [add(foot, [0.18, 0.04, -0.24]), add(foot, [0.25, -0.13, -0.32]), add(foot, [0.13, -0.25, -0.26])], 0.05, 8);
  });
  b.own(aimed(), p, [0, 1, 0], () => {
    b.box(dark, add(p, [0, 0, -0.05]), [0.16, 0.19, 0.74], 0.03);
    b.box(dark, add(p, [0.02, 0.1, 0]), [0.12, 0.09, 0.4], 0.02);
    b.cyl(dark, add(p, [0, 0, 0.42]), 0.06, 0.036, 0.3, 14);
    b.rod(dark, add(p, [0, 0, 0.3]), [0, y, tip[2] - 0.05], 0.026, 0.022, 14);
    b.lathe(steel, [[0.022, 1.12], [0.034, 1.13], [0.036, 1.285], [0.024, 1.3]], p, [0, 0, 0], 14);
    for (const z of [1.16, 1.2, 1.24]) b.cyl(dark, add(p, [0, 0, z]), 0.037, 0.037, 0.012, 12);
    b.disc({ mat: 'dark' }, add(p, [0, 0, 1.302]), 0.016, [0, 0, 0], 10);
    b.both(() => {
      b.rod(steel, add(p, [0.065, 0.02, 0.3]), add(p, [0.04, 0.01, 0.62]), 0.018);
      b.tube(dark, [add(p, [0.1, -0.03, -0.42]), add(p, [0.14, -0.27, -0.34]), add(p, [0.13, -0.27, 0.16]), add(p, [0.05, -0.05, 0.72])], 0.02, 6);
      for (const z of [-0.2, 0.1]) b.rod(dark, add(p, [0.08, -0.04, z]), add(p, [0.135, -0.27, z]), 0.015);
    });
    for (const z of [-0.33, -0.1, 0.15]) b.rod(dark, add(p, [0.135, -0.27, z]), add(p, [-0.135, -0.27, z]), 0.014);
  });
}

export function engines(b: AirBuilder): void {
  const n = secAt(L.nacelle, -0.17), x = n.x, y = n.y, px = 0.95;
  b.poly(Array.from({ length: 28 }, (_, i) => secPoint(n, (i / 28) * TAU)), [x, y, 9], c(DRAB));
  b.lathe(c(0x2c2f29), ring([[0.18, -0.12], [0.245, -0.02], [0.268, 0], [0.275, -0.02]]), [x, y, -0.165], [0, 0, 0], 28);
  b.disc({ mat: 'dark' }, [x, y, -0.166], 0.25, [0, 0, 0], 24);
  b.lathe(c(DRAB), ring([[0.13, 0], [0.16, 0.06], [0.165, 0.24], [0.145, 0.32], [0.1, 0.375], [0, 0.39]]), [px, y + 0.02, -0.18], [0, 0, 0], 22);
  b.disc(c(BLACK), [px, y + 0.02, 0.212], 0.07, [0, 0, 0], 16);
  b.rod(c(DRAB), [px, y + 0.02, 0.02], [0.5, y + 0.02, 0.02], 0.13, 0.16, 16);
  const end = secAt(L.nacelle, -2.46), cap = -2.455;
  b.poly(Array.from({ length: 28 }, (_, i) => secPoint(end, (i / 28) * TAU)), [end.x, end.y, -9], c(0x141412, HOT.soot));
  for (let i = 0; i < 3; i++) {
    const w = 0.178, cx = 0.66 + i * 0.2, turn = 0.3, h = 0.52;
    b.box(c(0x2b2c29, HOT.metal), [cx, end.y, cap + 0.02], [w, h, 0.2], [0, -turn, 0], 0.03);
    const o: V3 = [cx + Math.sin(turn) * 0.101, end.y, cap + 0.02 - Math.cos(turn) * 0.101];
    b.box(c(0x0b0b0b, HOT.soot), o, [w - 0.03, h - 0.05, 0.012], [0, -turn, 0], 0.01);
    for (let k = 0; k < 7; k++) b.box(c(0x24231f, HOT.metal), add(o, [0, -0.2 + k * 0.066, 0]), [w - 0.03, 0.012, 0.024], [0, -turn, 0], 0.003);
  }
  for (const z of [-1.75, -1.95]) for (let i = 0; i < 4; i++) b.box(c(BLACK), [0.8 + i * 0.07, secAt(L.nacelle, z).y + secAt(L.nacelle, z).t, z], [0.03, 0.012, 0.15], [0.1, 0, 0], 0.003);
  b.tube(c(DRAB), [[1.28, 0.66, -1.78], [1.3, 0.83, -1.8], [1.42, 0.86, -1.82], [1.85, 0.86, -1.86]], 0.02, 7);
  b.sphere(c(BLACK), [2.02, 0.86, -1.88], 0.045, [1, 1, 1], 10);
  b.rod(c(BLACK), [1.84, 0.86, -1.86], [2.0, 0.86, -1.88], 0.03);
  b.rod(c(BLACK), [1.72, 0.86, -1.85], [1.62, 0.97, -1.85], 0.01);
}

export function gear(b: AirBuilder, def: AirDef): void {
  const [main, tail] = rotorOf(def).wheels, R = 0.31, axle: V3 = [main[0], main[1] + R, main[2]], arm = c(DRAB), top: V3 = [0.5, -0.82, 2.16], leg: V3 = [axle[0] - 0.15, axle[1], axle[2]], knee = mix(top, leg, 0.5);
  b.both(() => {
    b.rod(arm, top, leg, 0.075, 0.062, 14);
    b.rod(arm, add(top, [-0.1, 0, 0]), add(top, [0.1, 0, 0]), 0.085, 0.085, 14);
    b.rod(arm, [0.56, -0.84, 1.9], mix([0.56, -0.84, 1.9], add(knee, [0, 0, -0.08]), 0.55), 0.06, 0.06, 12);
    b.rod(c(CHROME, 0.5), mix([0.56, -0.84, 1.9], add(knee, [0, 0, -0.08]), 0.5), add(knee, [0, 0, -0.08]), 0.042, 0.042, 12);
    b.sphere(arm, knee, 0.095, [1, 1, 1], 12);
    b.rod(arm, leg, axle, 0.05);
    b.slab([add(knee, [0.02, -0.06, 0.02]), add(knee, [0.02, -0.08, -0.1]), add(knee, [0.05, -0.33, 0.1])], 0.014, c(BLACK));
    b.tube(c(RUBBER), [add(top, [0.08, -0.03, -0.02]), add(knee, [0.1, 0.05, 0.02]), add(leg, [0, 0.08, 0.03])], 0.012, 5);
    wheel(b, axle, R, 0.2);
  });
  const t: V3 = [0, tail![1] + 0.183, tail![2]], yoke = add(t, [0, 0.4, 0.08]);
  b.both(() => {
    b.rod(arm, [0.16, -1.25, -8.38], add(yoke, [0.07, -0.02, 0.04]), 0.034, 0.03);
    b.rod(arm, [0.15, -1.02, -8.4], add(yoke, [0.05, 0.02, 0.04]), 0.02, 0.02);
    b.rod(arm, add(yoke, [0.1, -0.08, 0]), add(t, [0.095, 0, 0]), 0.03);
  });
  b.rod(arm, [0, -0.95, -8.4], add(yoke, [0, 0.03, 0.3]), 0.05, 0.05, 12);
  b.rod(c(CHROME, 0.5), add(yoke, [0, 0.03, 0.32]), add(yoke, [0, 0.03, 0]), 0.03);
  b.cyl(arm, yoke, 0.06, 0.06, 0.2, [Math.PI / 2, 0, 0], 14);
  b.box(arm, add(yoke, [0, -0.09, 0]), [0.25, 0.06, 0.1], 0.02);
  wheel(b, t, 0.183, 0.13);
}

function hellfire(b: AirBuilder, p: V3): void {
  b.lathe({ mat: 'decal' }, [[0.07, -0.81], [0.089, -0.79], [0.089, 0.38], [0.089, 0.42], [0.089, 0.6], [0.08, 0.72], [0.05, 0.8], [0, 0.82]], p, [0, 0, 0], 16, [0x2a2a2a, 0x3d4235, 0x7d742f, 0x3d4235, 0x20292c, 0x20292c].map((color) => ({ color })));
  for (let i = 0; i < 4; i++) {
    const a = (i + 0.5) * (Math.PI / 2), o: V3 = [Math.cos(a), Math.sin(a), 0], at = (r: number, z: number): V3 => [p[0] + o[0] * r, p[1] + o[1] * r, p[2] + z];
    b.slab([at(0.08, -0.35), at(0.165, -0.55), at(0.165, -0.78), at(0.08, -0.78)], 0.008, c(0x353a2f));
    b.slab([at(0.08, 0.48), at(0.14, 0.42), at(0.14, 0.34), at(0.08, 0.34)], 0.007, c(0x353a2f));
  }
}
export function stores(b: AirBuilder, def: AirDef): void {
  const agm = def.weapons[1]!.muzzles, hyd = def.weapons[2]!.muzzles, x1 = (agm[0][0] + agm[4][0]) / 2, x2 = hyd[0][0], z = 0.45, rack = c(0x2f332a);
  b.both((side) => {
    const own = side > 0 ? 0 : 1;
    pylon(b, x2, 0.92, 0.08, -0.12, -0.52, 0.24);
    pod(b, [x2, hyd[0][1], hyd[0][2] - 0.85], 0.2, 1.66, 19, DRAB);
    b.box(c(DRAB), [x2, hyd[0][1] + 0.22, z + 0.05], [0.08, 0.1, 0.7], 0.01);
    pylon(b, x1, 0.9, 0.06, -0.12, -0.5, 0.24);
    b.box(rack, [x1, -0.58, z], [0.12, 0.14, 1.1], 0.02);
    b.box(rack, [x1, (agm[0][1] + agm[2][1]) / 2, z], [0.07, 0.52, 0.9], 0.015);
    for (let row = 0; row < 2; row++) for (const s of [1, -1]) {
      const y = agm[row * 2][1], p: V3 = [x1 + s * 0.17, y, agm[0][2] - 0.82], k = row * 2 + own + (s > 0 ? 0 : 4);
      b.rod(rack, [x1, y + 0.13, z], [x1 + s * 0.17, y + 0.11, z], 0.024);
      b.box(c(0x2a2d26), [x1 + s * 0.17, y + 0.115, z + 0.03], [0.05, 0.04, 1.42], 0.01);
      b.store(1, k, () => { hellfire(b, p); });
    }
    light(b, [2.6, -0.1, 0.16], b.mirrored ? 0x30e060 : 0xff3020, 0.028);
  });
}

export function head(b: AirBuilder, def: AirDef): void {
  const [x, y, z] = rotorOf(def).hub, steel = c(0x4a4c48, 0.5), dark = c(0x2c2e2b);
  b.lathe(dark, ring([[0.02, -0.17], [0.27, -0.13], [0.3, 0], [0.27, 0.12], [0.16, 0.19], [0.12, 0.2]]), [x, y, z], UP, 24);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.42, d: V3 = [Math.cos(a), 0, -Math.sin(a)], t: V3 = [Math.sin(a), 0, Math.cos(a)], at = (r: number, s: number, h: number): V3 => [x + d[0] * r + t[0] * s, y + h, z + d[2] * r + t[2] * s];
    const quad = (r: number, w: number, h: number): V3[] => [at(r, w, h), at(r, -w, h), at(r, -w, -h), at(r, w, -h)];
    b.sweep([quad(0.2, 0.13, 0.07), quad(0.46, 0.15, 0.075), quad(0.74, 0.12, 0.05), quad(0.98, 0.1, 0.035)], dark);
    for (const s of [1, -1]) { b.rod(steel, at(0.3, s * 0.2, 0.02), at(0.66, s * 0.17, 0.02), 0.045, 0.04, 10); b.sphere(steel, at(0.5, s * 0.19, 0.02), 0.062, [1, 1, 1], 8); b.cyl(steel, at(0.9, s * 0.1, 0), 0.03, 0.03, 0.16, UP, 8); }
    b.rod(steel, at(0.42, 0.24, -0.03), at(0.34, 0.2, -0.42), 0.018);
    b.rod(steel, at(0.6, 0.1, -0.06), at(0.36, 0.05, -0.24), 0.02);
    b.rod(steel, at(0.36, 0.05, -0.24), at(0.2, 0.02, -0.42), 0.016);
  }
  b.lathe(steel, ring([[0.1, -0.04], [0.37, -0.03], [0.37, 0.03], [0.1, 0.05]]), [x, y - 0.45, z], UP, 28);
}
export function mast(b: AirBuilder, def: AirDef): void {
  const [x, y, z] = rotorOf(def).hub, steel = c(0x55574f, 0.5), skin = c(DRAB);
  b.cyl(steel, [x, 1.5, z], 0.135, 0.125, 0.78, UP, 20);
  b.lathe(skin, ring([[0.3, -0.84], [0.3, -0.69], [0.19, -0.66], [0.18, -0.54]]), [x, y, z], UP, 24);
  for (const a of [0.4, 2.5, 4.6]) b.rod(steel, [x + Math.cos(a) * 0.24, 1.14, z + Math.sin(a) * 0.24], [x + Math.cos(a) * 0.28, 1.47, z + Math.sin(a) * 0.28], 0.03);
  b.lathe(skin, ring([[0.165, 0.14], [0.17, 0.34], [0.2, 0.35], [0.2, 0.41], [0.13, 0.42], [0.13, 0.5], [0.23, 0.51], [0.23, 0.56], [0.3, 0.6]]), [x, y, z], UP, 24);
  for (const a of [0.5, 2.1, 3.6, 5.2]) b.box(c(BLACK), [x + Math.cos(a) * 0.2, y + 0.45, z + Math.sin(a) * 0.2], [0.09, 0.09, 0.09], [0, -a, 0], 0.015);
  const dome = Array.from({ length: 21 }, (_, i): [number, number] => { const a = (i / 20 - 0.5) * Math.PI; return [i % 20 ? 0.66 * Math.cos(a) ** 0.5 : 0, Math.sign(Math.sin(a)) * 0.26 * Math.abs(Math.sin(a)) ** 0.8]; });
  b.lathe(c(0x4f5347), dome, [x, 2.77, z + 0.01], UP, 40);
  for (const s of [1, -1]) b.box(c(0x42463b), [x + s * 0.3, 2.6, z + 0.5], [0.15, 0.1, 0.01], [0.75, s * 0.5, 0], 0.003);
}

export function trim(b: AirBuilder): void {
  const skin = c(DRAB), black = c(BLACK);
  b.slab([[0, 1.05, 1.5], [0, 1.36, 1.84], [0, 1.34, 1.72], [0, 1.2, 1.5]], 0.022, black);
  b.slab([[0, -0.68, 3.26], [0, -0.95, 3.9], [0, -0.9, 3.72], [0, -0.68, 3.42]], 0.022, black);
  b.tube(black, [[-0.34, -1.16, -7.14], [-0.5, -1.38, -7.14], [-0.56, -1.4, -6], [-0.68, -1.4, -4.2], [-0.72, -1.16, -3.9], [-0.74, -0.85, -3.66], [-0.5, -0.8, -3.3]], 0.018, 6, 2);
  for (const [z, x] of [[-5.1, 0.62], [-6.1, 0.55]] as const) b.rod(black, [-0.3, -1.15, z], [-x, -1.4, z], 0.014);
  b.loft(body([[-2.14, -1.08, 0.1, 0.06, 0.06, 2.4, 2.4, -0.1], [-2.3, -1.08, 0.24, 0.1, 0.17, 2.6, 3, -0.1], [-3.24, -1.14, 0.22, 0.1, 0.21, 2.6, 3, -0.1], [-3.65, -1.17, 0.12, 0.08, 0.13, 2.4, 2.6, -0.1], [-4.05, -1.2, 0.02, 0.04, 0.04, 2.2, 2.2, -0.1]]), { seg: 8, step: 0.4, ...skin });
  b.slab([[0.16, -1, -1.88], [0.16, -1, -2.08], [0.16, -1.39, -2.02], [0.16, -1.39, -1.88]], 0.045, skin);
  b.rod(black, [0.16, -1.39, -1.9], [0.16, -1.43, -2.42], 0.016);
  for (const z of [-4.5, -5.5, -6.6]) b.slab([[0.1, -1.15, z], [0.1, -1.15, z - 0.14], [0.1, -1.44, z - 0.1], [0.1, -1.44, z - 0.02]], 0.025, skin);
  b.rod(black, [0, 1.74, -8.98], [0, 2.95, -9.48], 0.013, 0.006, 6);
  b.rod(black, [0.2, 1.2, 0.95], [0.2, 1.48, 0.95], 0.012);
  b.sphere(skin, [0.2, 1.24, 0.95], 0.07, [1, 0.6, 1], 10);
  b.loft(body([[-8.27, 1.22, 0.12, 0.2, 0.2, 3.4], [-8.31, 1.21, 0.165, 0.265, 0.265, 3.4], [-8.5, 1.19, 0.2, 0.32, 0.32, 3.4], [-8.75, 1.17, 0.195, 0.31, 0.31, 3.2], [-8.95, 1.15, 0.1, 0.2, 0.2, 2.6]], 0.12), { seg: 8, step: 0.15, capF: skin, ...skin });
  b.box(black, [0.14, 1.22, -8.272], [0.14, 0.2, 0.012], 0.03);
  b.rod(skin, [0.3, 1.17, -8.71], [0.68, 1.17, -8.71], 0.13, 0.07, 16);
  light(b, [0, 1.69, -9.84], 0xf4f0e0, 0.025);
  b.both(() => {
    for (const [y, z] of [[0.7, 0.98], [0.15, 1.02]] as const) { b.rod(skin, [0.54, y, z], [0.7, y, z + 0.04], 0.018); b.rod(skin, [0.7, y, z - 0.02], [0.7, y, z + 0.2], 0.016); }
    b.box(skin, [0.47, 1.1, -0.34], [0.12, 0.34, 0.17], 0.02);
    b.box(black, [0.532, 1.16, -0.34], [0.006, 0.18, 0.11], 0.003);
    for (let i = 0; i < 6; i++) { const z = -1.2 - i * 0.24, s = secAt(L.fuselage, z), q = secAt(L.fuselage, z - 0.24); b.rod(black, [0.33, s.y + s.t * 0.985, z], [0.33, q.y + q.t * 0.985, z - 0.24], 0.014, 0.014, 6); }
    for (const [z, y] of [[1.28, -0.74], [1.05, -0.36]] as const) b.box(black, [1.036, y, z], [0.014, 0.17, 0.19], 0.006);
    for (const [z, y, h, w] of [[-0.98, -0.6, 0.52, 0.26], [-1.33, -0.64, 0.34, 0.17]] as const) {
      const s = secAt(L.bay, z), x = s.x + s.w;
      b.box(skin, [x - 0.01, y, z], [0.035, h + 0.07, w + 0.07], 0.012);
      b.box(c(0x121311), [x + 0.008, y, z], [0.01, h, w], 0.004);
      for (let i = 0; i < 7; i++) b.box(skin, [x + 0.011, y - h * 0.42 + (h * 0.84 * i) / 6, z], [0.008, 0.012, w], 0.002);
    }
    b.box(black, [0.5, -0.68, -4.1], [0.1, 0.24, 0.3], 0.02);
    b.cyl(black, [0.33, -1.0, -7.45], 0.09, 0.09, 0.14, ACROSS, 14);
    b.cyl(skin, [0.92, -0.33, 3.88], 0.06, 0.06, 0.06, [0, 0.9, 0], 14);
  });
}
