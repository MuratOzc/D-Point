import type { V3 } from '../../../../core/types/ids.ts';
import { body, type Foil, secAt, secPoint } from '../../../../content/air/lines.ts';
import { add, type AirBuilder, bodyNormal, bodyRim, bodySide, cross, foilRim, mix, norm, ringAngle, type Style, sub, wingFace, type WingOpts } from '../../air/build.ts';
import { barrel, c, duct, HOT, wheel } from '../../air/details.ts';
import { rgba } from '../../air/pen.ts';
import { behindDoor, fold, leg, shut, swing } from '../../air/live.ts';
import { BF109_LINES as L } from '../../../../content/ww2/germany/bf109k.ts';

const STEEL: Style = { mat: 'steel' }, DARK: Style = { mat: 'dark' }, LEG = c(0x7f8783), CHROME = c(0xe2e5e6, 0.5);
const SILL = 0.418, ROOF = 0.837, EAVE = 0.795, FOOT = 0.605, BOW = -0.724, REAR = -1.454, END = -1.83;
const wide = (y: number) => 0.3 - (y - SILL) * 0.32;
const side = (y: number, z: number): V3 => [wide(y), y, z];

const rim = (z: number) => (z > BOW ? SILL + ((z - BOW) * 0.2) / 0.326 : z > REAR ? SILL : SILL + ((REAR - z) * (ROOF - SILL)) / 0.396);
export const HATCH = { z: [-1.85, -0.4] as const, cuts: [-0.4, -0.48, -0.56, -0.64, BOW, -0.82, -0.92, -1.02, -1.12, -1.22, -1.33, REAR, -1.5, -1.545, -1.59, -1.635, -1.68, -1.725, -1.77, -1.81, -1.85] };
export const open = (z: number, y: number) => z < HATCH.z[1] && z > HATCH.z[0] && y > rim(z);
const WAIST = 0.4;
export const WAISTS = [WAIST, 2 - WAIST];
export const hatched = (z: number, s: number) => z < HATCH.z[1] && z > HATCH.z[0] && s > WAIST && s < 2 - WAIST;
function shoulder(z: number) {
  const sec = secAt(L.fuselage, z), on = (s: number) => secPoint(sec, ringAngle(sec, s));
  let lo = WAIST, hi = 1;
  for (let i = 0; i < 20; i++) { const mid = (lo + hi) / 2; if (on(mid)[1] < rim(z)) lo = mid; else hi = mid; }
  return Array.from({ length: 9 }, (_, k) => { const p = on(WAIST + ((lo - WAIST) * k) / 8); return { p, n: bodyNormal(L.fuselage, sec, p) }; });
}
export function shoulders(b: AirBuilder) {
  const rows = HATCH.cuts.map(shoulder), all = rows.flat(), tint = rgba({}), idx: number[] = [];
  for (let i = 1; i < rows.length; i++) for (let k = 0; k < 8; k++) { const a = (i - 1) * 9 + k, d = a + 9; idx.push(a, d, a + 1, a + 1, d, d + 1); }
  b.both(() => b.on('fuselage', 'body', () => b.raw('paint', all.flatMap((q) => q.p), all.flatMap((q) => q.n), all.flatMap(() => tint), idx, [0, 0, 0])));
}

function bar(b: AirBuilder, path: V3[], out: V3, w: number, st: Style) {
  b.sweep(path.map((p, i) => {
    const t = norm(sub(path[Math.min(path.length - 1, i + 1)]!, path[Math.max(0, i - 1)]!)), s = cross(norm(out), t);
    return [add(add(p, s, -w / 2), out, 0.008), add(add(p, s, w / 2), out, 0.008), add(add(p, s, w / 2), out, -0.02), add(add(p, s, -w / 2), out, -0.02)];
  }), st);
}
export function hood(b: AirBuilder, frame: Style) {
  const glass: Style = { mat: 'clear' }, out = norm([1, 0.32, 0]), up: V3 = [0, 1, 0], ahead: V3 = norm([0, 0.65, 0.76]), slant: V3 = norm([0.75, 0.5, 0.6]);
  const foot: V3 = [0.11, 0.622, -0.395], brow: V3 = [0.09, ROOF, -0.583], cheek = side(FOOT, -0.43), temple = side(EAVE, -0.605), crown: V3 = [0.135, ROOF, END];
  const far = (p: V3, n: V3) => add(p, n, 5), flip = (p: V3): V3 => [-p[0], p[1], p[2]], ridge: V3 = [0.135, ROOF, -0.62];
  b.poly([foot, flip(foot), flip(brow), brow], far(foot, ahead), glass);
  b.poly([brow, flip(brow), flip(crown), crown, ridge], far(brow, up), glass);
  bar(b, [foot, flip(foot)], ahead, 0.045, frame);
  bar(b, [temple, brow, flip(brow), flip(temple)], norm([0, 1, 0.5]), 0.045, frame);
  bar(b, [[0.15, ROOF - 0.004, BOW], [-0.15, ROOF - 0.004, BOW]], up, 0.07, frame);
  bar(b, [[0.13, ROOF, END], [-0.13, ROOF, END]], up, 0.07, frame);
  b.both(() => {
    const low = side(SILL, BOW), back = side(SILL, REAR), rear = side(EAVE, END);
    b.poly([foot, cheek, temple, brow], far(foot, slant), glass);
    b.poly([cheek, low, side(EAVE, BOW), temple], far(low, out), glass);
    b.poly([low, back, rear, side(EAVE, BOW)], far(low, out), glass);
    b.poly([temple, rear, crown, ridge, brow], far(temple, norm([0.7, 1, 0])), glass);
    bar(b, [foot, brow], slant, 0.035, frame);
    bar(b, [foot, cheek], slant, 0.05, frame);
    bar(b, [cheek, temple], out, 0.035, frame);
    bar(b, [cheek, low], out, 0.06, frame);
    bar(b, [low, add(back, [0, 0, -0.07])], out, 0.055, frame);
    bar(b, [side(SILL, BOW), side(EAVE, BOW)], out, 0.07, frame);
    bar(b, [add(back, [0, 0, -0.01]), add(rear, [0, 0, 0.01])], out, 0.085, frame);
    bar(b, [temple, side(EAVE, BOW), rear], out, 0.03, frame);
    bar(b, [rear, crown], norm([0.7, 1, 0]), 0.085, frame);
  });
}

const RIM = 0.33, TOP: V3 = [0.53, -0.42, 0.13];
export const mainLeg = (gearHeight: number) => {
  const axle: V3 = [1.0, RIM - gearHeight, 0.4];
  return { top: TOP, axle, ...fold(sub(axle, TOP), [1, 0.2, -0.1]) };
};
function mainWheel(b: AirBuilder, p: V3) {
  const w = 0.165, rot: V3 = [-0.2, Math.PI / 2, 0], tyre: [number, number][] = [[0.57, -0.4], [0.72, -0.5], [0.87, -0.5], [0.96, -0.36], [1, -0.17], [1, 0.17], [0.96, 0.36], [0.87, 0.5], [0.72, 0.5], [0.57, 0.4]];
  b.lathe({ mat: 'rubber' }, tyre.map(([r, z]) => [r * RIM, z * w]), p, rot, 28);
  for (const s of [1, -1]) {
    const hub: [number, number][] = [[0.59, 0.4], [0.55, 0.44], [0.5, 0.36], [0.2, 0.34], [0.17, 0.42], [0, 0.44]].map(([r, z]) => [r! * RIM, z! * w * s]);
    b.lathe(c(0x3c4143), s > 0 ? hub : hub.reverse(), p, rot, 24);
  }
}
export function mainGear(b: AirBuilder, g: ReturnType<typeof mainLeg>) {
  b.own(leg(g.angle), g.top, g.axis, () => {
    const foot = add(g.axle, [-0.15, 0.1, -0.035]), at = (t: number, z = 0, x = 0): V3 => add(mix(g.top, foot, t), [x, 0, z]);
    b.rod(LEG, at(-0.04), at(0.58), 0.05, 0.047, 14);
    b.rod(LEG, at(0.52), at(0.6), 0.06, 0.06, 14);
    b.rod(CHROME, at(0.58), foot, 0.035, 0.035, 14);
    b.sphere(LEG, foot, 0.052, [1, 1, 1], 12);
    b.rod(STEEL, foot, g.axle, 0.034);
    b.rod(LEG, at(0.6, -0.05), at(0.78, -0.14), 0.015);
    b.rod(LEG, at(0.78, -0.14), at(0.98, -0.04), 0.015);
    b.tube(c(0x1a1a1a), [at(0.08, 0.06), at(0.55, 0.07), at(0.8, 0.1), add(foot, [0, 0, 0.06])], 0.008, 5);
    mainWheel(b, g.axle);
  }, 'gear');
}
const STRIP = { at: [0.6, 1.24], over: [0.13, 0.23] } as const, DISC = { at: [1.24, 1.5], over: [0.05, 0.42] } as const;
export function legBay(b: AirBuilder, w: Foil[], g: ReturnType<typeof mainLeg>, color: number, under: Style): { skin: Required<Pick<WingOpts, 'cuts' | 'chordCuts' | 'cell'>>; close: () => void } {
  const patch = b.door(shut('gear'), g.top, g.axis), bays = [STRIP, DISC];
  const wheelX = 1.56, wheelZ = 0.03, R = 0.31, edge = Math.acos((wheelX - 1.49) / R);
  const on = (x: number, z: number): V3 => add(wingFace(w, x, z, -1)(0, 0).p, [0, 0.012, 0]);
  return {
    skin: {
      cuts: bays.flatMap((q) => [...q.at]), chordCuts: bays.flatMap((q) => [...q.over]),
      cell: (p, upper, ch) => (!upper && bays.some((q) => p[0] > q.at[0] && p[0] < q.at[1] && ch > q.over[0] && ch < q.over[1]) ? patch : null),
    },
    close: () => {
      for (const q of bays) b.well(foilRim(w, q.at[0], q.at[1], q.over[0], q.over[1], -1), [0, 0.15, 0], c(color));
      b.own(behindDoor('gear', swing(-g.angle, 0.15, 0.9)), g.top, g.axis, () => {
        b.slab([on(0.61, 0.2), on(1.3, 0.13), on(1.3, -0.05), on(0.61, 0.03)], 0.012, under);
        b.slab(Array.from({ length: 13 }, (_, i) => { const a = Math.PI - edge + (edge * i) / 6; return on(wheelX + Math.cos(a) * R, wheelZ + Math.sin(a) * R); }), 0.012, under);
      });
    },
  };
}
const ramp = (v: number, a: number, e: number) => { const t = Math.min(1, Math.max(0, (v - a) / (e - a))); return t * t * (3 - 2 * t); };
export const BULGE = [1.06, 1.14, 1.2, 1.5, 1.56, 1.64];
export const bulge = (x: number, z: number, upper: boolean) => (upper ? 0.04 * ramp(x, 1.06, 1.2) * ramp(x, 1.64, 1.5) * ramp(z, -0.92, -0.7) * ramp(z, 0.42, 0.2) : 0);
export function tailGear(b: AirBuilder) {
  const post: V3 = [0, 0.14, -5.19], hub: V3 = [0, -0.251, -5.376], t = fold(sub(hub, post), [0, 0.28, -1]), fork: V3 = [0, -0.1, -5.25];
  b.own(leg(t.angle), post, t.axis, () => {
    b.rod(STEEL, post, fork, 0.026);
    b.box(STEEL, fork, [0.11, 0.05, 0.06], [-0.4, 0, 0], 0.01);
    b.both(() => b.rod(STEEL, add(fork, [0.048, 0, 0]), add(hub, [0.048, 0, 0]), 0.012));
    wheel(b, hub, 0.137, 0.075);
  }, 'gear');
}
export const TROUGH = { z: [0.93, 1.16] as const, s: [0.825, 0.905] as const };
export function guns(b: AirBuilder, muzzle: V3) {
  b.both(() => {
    b.well(bodyRim(L.fuselage, ...TROUGH.z, ...TROUGH.s), [0, -0.075, 0], DARK);
    barrel(b, muzzle, 0.019, 0.17, STEEL);
  });
}
const INTAKE = body([[0.69, 0.11, 0.1, 0.1, 0.1, 2, 2, 0.472], [0.64, 0.11, 0.115, 0.115, 0.115, 2, 2, 0.47], [0.45, 0.105, 0.118, 0.125, 0.125, 2, 2, 0.455], [0.2, 0.09, 0.095, 0.125, 0.11, 2, 2, 0.4], [0.02, 0.08, 0.05, 0.08, 0.07, 2, 2, 0.355]]);
const OIL = body([[1.17, -0.515, 0.235, 0.09, 0.075, 3.4, 3.4], [1.1, -0.52, 0.262, 0.1, 0.1, 3.4, 3.4], [0.85, -0.52, 0.265, 0.1, 0.108, 3.4, 3.2], [0.6, -0.48, 0.235, 0.1, 0.085, 3, 2.8], [0.42, -0.46, 0.18, 0.06, 0.03, 3, 2.6]]);
export function ducts(b: AirBuilder) {
  b.loft(INTAKE, { seg: 9, color: 0x5c635c });
  duct(b, INTAKE, 0.69, 0.3, { shrink: 0.86 });
  b.loft(OIL, { seg: 8 });
  duct(b, OIL, 1.17, 0.25, { shrink: 0.9 });
}
export function exhausts(b: AirBuilder) {
  for (let i = 0; i < 6; i++) {
    const z = 1.58 - i * 0.187, x = 0.355 + i * 0.004;
    b.tube(c(0x2c2724, HOT.soot), [[x - 0.02, -0.17, z + 0.03], [x + 0.045, -0.17, z], [x + 0.073, -0.172, z - 0.1]], 0.038, 9);
    b.disc(DARK, [x + 0.074, -0.172, z - 0.1015], 0.031, [0, Math.PI - 0.27, 0], 12);
  }
  const on = (z: number, y: number) => add(bodySide(L.fuselage, z, y, 1)(0, 0).p, [0.005, 0, 0]);
  for (let z = 1.67; z > 0.5; z -= 0.3) b.slab([on(z, -0.115), on(z - 0.3, -0.115), on(z - 0.3, -0.222), on(z, -0.222)], 0.004, DARK);
  b.slab([[0.34, -0.118, 1.66], [0.412, -0.118, 1.62], [0.428, -0.118, 0.56], [0.36, -0.118, 0.52]], 0.01, c(0x45494a));
}
