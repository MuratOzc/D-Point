import type { V3 } from '../../../core/types/ids.ts';
import { secAt, secPoint, type Body } from '../../../content/air/lines.ts';
import { ringAngle, type AirBuilder, type Style } from './build.ts';
import { c, darken } from './details.ts';
import type { CabinPose } from './interior.ts';

const DARK: Style = { mat: 'dark' };
export const hands = (pull: number, lean: number, [closed, travel]: [closed: number, travel: number], push: number): Record<'stick' | 'throttle' | 'pedal_l' | 'pedal_r', CabinPose> => ({
  stick: (s) => [-s.stick.x * pull, 0, s.stick.z * lean],
  throttle: (s) => [closed + Math.min(1.1, s.throttle) * travel, 0, 0],
  pedal_l: (s) => [-s.stick.y * push, 0, 0],
  pedal_r: (s) => [s.stick.y * push, 0, 0],
});
export function tub(b: AirBuilder, body: Body, zF: number, zR: number, open: number, color: number, o: { floor?: number; ribs?: number; bulkF?: boolean } = {}): void {
  const inset = -0.025, mid = secAt(body, (zF + zR) / 2);
  b.loft(body, { z0: zR, z1: zF, mat: 'decal', color, inside: true, offset: inset, step: 0.2, seg: 12, skip: (_z, s) => s > open && s < 2 - open });
  const ends = (z: number, toward: number) => {
    const s = secAt(body, z), k = { ...s, w: s.w * 0.955, t: s.t * 0.955, b: s.b * 0.955 };
    b.poly(Array.from({ length: 21 }, (_, i) => secPoint(k, ringAngle(k, 2 - open + ((2 + 2 * open) * i) / 20))), [0, s.y, toward], c(darken(color, 0.8)));
  };
  ends(zR, zF);
  if (o.bulkF !== false) ends(zF, zR);
  const fy = o.floor ?? mid.y - mid.b * 0.72;
  b.poly([[mid.w * 0.9, fy, zF], [-mid.w * 0.9, fy, zF], [-mid.w * 0.9, fy, zR], [mid.w * 0.9, fy, zR]], [0, fy + 1, (zF + zR) / 2], c(darken(color, 0.6)));
  const n = o.ribs ?? 3;
  for (let i = 1; i <= n; i++) {
    const z = zR + ((zF - zR) * i) / (n + 1);
    b.bow(body, z, 0.025, { ...c(darken(color, 1.15)), range: [-open * 0.7, open * 0.98], out: -0.026, depth: 0.05 });
    b.bow(body, z, 0.025, { ...c(darken(color, 1.15)), range: [2 - open * 0.98, 2 + open * 0.7], out: -0.026, depth: 0.05 });
  }
}



export function sill(b: AirBuilder, body: Body, glass: Body, open: number, z0: number, z1: number, st: Style): void {
  const n = Math.max(4, Math.ceil(Math.abs(z1 - z0) / 0.12)), row = Array.from({ length: n + 1 }, (_, i): [V3, V3] => {
    const z = z0 + ((z1 - z0) * i) / n, s = secAt(body, z), g = secAt(glass, z);
    return [secPoint(s, ringAngle(s, open)), [g.w - 0.01, g.y, z]];
  });
  b.both(() => { for (let i = 0; i < n; i++) for (const up of [1, -1]) b.poly([row[i]![0], row[i]![1], row[i + 1]![1], row[i + 1]![0]], [row[i]![0][0], up * 9, row[i]![0][2]], st); });
}
export function reflector(b: AirBuilder, p: V3, w = 0.09, h = 0.1): void {
  const [x, y, z] = p, y0 = y - h / 2, lean = 0.55, dz = h * lean;
  b.box(DARK, [x, y0 - 0.05, z + 0.03], [w * 1.05, 0.075, 0.13], 0.018);
  b.cyl(c(0x101111), [x, y0 - 0.008, z + 0.02], 0.034, 0.034, 0.018, [Math.PI / 2, 0, 0], 20);
  b.disc({ mat: 'glass' }, [x, y0 + 0.002, z + 0.02], 0.029, [-Math.PI / 2, 0, 0], 20);
  b.box(DARK, [x, y0 - 0.11, z + 0.05], [w * 0.45, 0.07, 0.07]);
  b.cyl({ mat: 'rubber' }, [x, y0 - 0.045, z - 0.045], 0.026, 0.02, 0.03, 16);
  pane(b, p, w, h);
  for (const s of [1, -1]) b.slab([[x + (s * w) / 2, y0 - 0.02, z + 0.07], [x + (s * w) / 2, y0 + h * 0.4, z + 0.055 - dz * 0.4], [x + (s * w) / 2, y0 - 0.02, z + 0.02]], 0.004, DARK);
}
export function pane(b: AirBuilder, [x, y, z]: V3, w: number, h: number): void {
  const y0 = y - h / 2, dz = h * 0.55, g: V3[] = [[x + w / 2, y0, z + 0.055], [x - w / 2, y0, z + 0.055], [x - w / 2, y + h / 2, z + 0.055 - dz], [x + w / 2, y + h / 2, z + 0.055 - dz]];
  b.poly(g, [x, y, z - 1], { mat: 'blur', color: 0xa8cbbb, a: 0.13 });
  b.tube(c(0x51615b), [...g, g[0]!], 0.0016, 5);
}
export function combiner(b: AirBuilder, [x, y, z]: V3, w: number, h: number, round = false, tint = 0.055): void {
  const lean = 0.5;
  const pane = (zz: number, k: number, hh: number): void => {
    const y0 = y - h / 2, y1 = y0 + hh, z0 = zz + (hh * lean) / 2, z1 = zz - (hh * lean) / 2, r = round ? w * 0.18 : w * 0.05, q = (w / 2) * k;
    const pts: V3[] = [[x + q, y0, z0], [x + q, y1 - r, z1 + r * lean], [x + q - r, y1, z1], [x - q + r, y1, z1], [x - q, y1 - r, z1 + r * lean], [x - q, y0, z0]];
    b.poly(pts, [x, y, zz - 1], { mat: 'blur', color: 0x7fe0b0, a: tint });
    b.tube(c(0x3a3f3e), pts, 0.0028, 5);
  };
  pane(z, 1, h);
  pane(z + 0.055, 0.96, h * 0.82);
}
export function hud(b: AirBuilder, p: V3, w: number, h: number, o: { base: number; round?: boolean }): void {
  const [x, y, z] = p, frame = c(0x1a1c1c);
  b.box(DARK, [x, y - h / 2 - o.base / 2, z + 0.1], [w * 1.02, o.base, 0.26], 0.02);
  b.disc({ mat: 'glass' }, [x, y - h / 2 + 0.002, z + 0.07], w * 0.36, [-Math.PI / 2, 0, 0], 24);
  combiner(b, p, w, h, o.round);
  for (const s of [1, -1]) {
    b.slab([[x + s * w * 0.53, y - h / 2 - 0.02, z + 0.16], [x + s * w * 0.53, y - h * 0.1, z + 0.09], [x + s * w * 0.53, y - h * 0.1, z + 0.02], [x + s * w * 0.53, y - h / 2 - 0.02, z - 0.02]], 0.008, frame);
  }
}
