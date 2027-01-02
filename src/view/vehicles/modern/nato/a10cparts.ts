import type { V3 } from '../../../../core/types/ids.ts';
import { body, secAt, secPoint, type Body } from '../../../../content/air/lines.ts';
import { type AirBuilder, bodySide, ringAngle, type Style } from '../../air/build.ts';
import { c, HOT } from '../../air/details.ts';

const TAU = Math.PI * 2, GLASS = c(0x8d9ba3, 0.5);
const SPINE = 0.29;

function leant(glass: Body, z0: number, s: number, dz: number): V3 {
  const base = secAt(glass, z0).y;
  let p: V3 = [0, base, z0];
  for (let i = 0; i < 12; i++) { const sec = secAt(glass, z0 + dz + SPINE * (p[1] - base)); p = secPoint(sec, ringAngle(sec, s)); }
  return p;
}
const grow = (glass: Body, p: V3, by: number): V3 => { const y = secAt(glass, p[2]).y, l = Math.hypot(p[0], p[1] - y) || 1; return [p[0] + (p[0] / l) * by, p[1] + ((p[1] - y) / l) * by, p[2]]; };
export function bow(b: AirBuilder, glass: Body, z: number, width: number, st: Style = {}): void {
  const n = 32, row = (s: number): V3[] => ([[-0.5, 0.01], [0.5, 0.01], [0.5, -0.03], [-0.5, -0.03]] as const).map(([k, out]) => grow(glass, leant(glass, z, s, k * width), out));
  b.sweep(Array.from({ length: n + 1 }, (_, i) => row((2 * i) / n)), st);
}
export function posts(b: AirBuilder, glass: Body, x: number, z0: number, z1: number, width: number): void {
  const n = 12, at = (z: number, px: number, out: number): V3 => {
    const s = secAt(glass, z), y = s.y + s.t * (1 - Math.min(0.999, px / s.w) ** s.n) ** (1 / s.n);
    return [px, y + out, z];
  };
  b.both(() => b.sweep(Array.from({ length: n + 1 }, (_, i) => { const z = z0 + ((z1 - z0) * i) / n; return [at(z, x - width / 2, 0.01), at(z, x + width / 2, 0.01), at(z, x + width / 2, -0.03), at(z, x - width / 2, -0.03)]; }), {}));
}

export function gau8(b: AirBuilder, [x, y, z]: V3): void {
  b.loft(body([[z - 0.27, y, 0.13, 0.13, 0.13], [z - 0.3, y, 0.155, 0.17, 0.15], [z - 0.45, y + 0.02, 0.165, 0.24, 0.16], [z - 0.9, y + 0.03, 0.18, 0.25, 0.17, 2, 2.6], [z - 1.5, y + 0.06, 0.22, 0.2, 0.17, 2, 3]], x), { seg: 9, step: 0.2, capF: { mat: 'dark' } });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + Math.PI / 2, bx = x + Math.cos(a) * 0.073, by = y + Math.sin(a) * 0.073;
    b.cyl({ mat: 'steel' }, [bx, by, z - 0.2], 0.025, 0.024, 0.4, 10);
    b.disc({ mat: 'dark' }, [bx, by, z + 0.002], 0.015, [0, 0, 0], 8);
  }
  for (const dz of [-0.03, -0.15]) b.lathe({ mat: 'steel' }, [[0.05, -0.02], [0.104, -0.018], [0.104, 0.018], [0.05, 0.02]], [x, y, z + dz], [0, 0, 0], 20);
}

export function engine(b: AirBuilder, [x, y, z]: V3): void {
  const at = (r: number, a: number, dz: number): V3 => [x + Math.cos(a) * r, y + Math.sin(a) * r, z + dz];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU, tone = c(i % 2 ? 0x7b7f80 : 0x65696a, 0.5);
    b.poly([at(0.15, a, 0), at(0.15, a + 0.17, -0.06), at(0.31, a + 0.24, -0.07), at(0.31, a + 0.08, 0.01)], [x, y, 9], tone);
    b.poly([at(0.31, a + 0.08, 0.01), at(0.31, a + 0.24, -0.07), at(0.485, a + 0.34, -0.05), at(0.485, a + 0.19, 0.02)], [x, y, 9], tone);
  }
  b.lathe(c(0x6c7071), [[0.17, -0.05], [0.15, 0.08], [0.09, 0.2], [0, 0.26]], [x, y, z + 0.01], [0, 0, 0], 18);
}
export function exhaust(b: AirBuilder, [x, y, z]: V3): void {
  const hot = (color: number) => c(color, HOT.metal);
  b.lathe(hot(0x6a6863), [[0.3, -0.27], [0.315, -0.27], [0.345, -0.02], [0.36, 0.35]], [x, y, z], [0, 0, 0], 28);
  b.lathe(c(0x2a2826, HOT.soot), [[0.28, 0.3], [0.3, -0.27]], [x, y, z], [0, 0, 0], 28);
  b.disc(c(0x171716, HOT.soot), [x, y, z + 0.16], 0.31, [0, Math.PI, 0], 24);
  b.lathe(hot(0x4c4a46), [[0, -0.12], [0.07, -0.06], [0.14, 0.16]], [x, y, z], [0, 0, 0], 18);
}

export function fittings(b: AirBuilder, hull: Body): void {
  b.both((side) => {
    b.slab([[0.655, -0.66, 2.25], [0.7, -0.93, 1.72], [0.7, -0.95, 1.1], [0.66, -0.66, 0.95]], 0.03);
    const lens = bodySide(hull, 7.5, -0.46, 1)(0, 0);
    b.sphere(GLASS, lens.p, 0.05, [0.5, 1, 1], 12);
    b.loft(body([[-6.3, -0.24, 0.015, 0.03, 0.03], [-6.42, -0.24, 0.06, 0.09, 0.1], [-7.25, -0.23, 0.06, 0.08, 0.1], [-7.5, -0.23, 0.02, 0.05, 0.06]], 3), { seg: 5 });
    b.sphere({ mat: 'glow', color: side > 0 ? 0xff3020 : 0x30e060 }, [8.76, -0.06, -0.4], 0.03, [0.8, 0.8, 1.6], 8);
  });
  const blade = (x: number, z: number, y0: number, y1: number, chord: number, rake: number) => b.slab([[x, y0, z], [x, y0, z - chord], [x, y1, z - rake - chord * 0.75], [x, y1, z - rake]], 0.02);
  blade(0, 1.55, 0.8, 1.06, 0.17, 0.03);
  b.box({}, [0, 1.07, 1.47], [0.3, 0.022, 0.34], 0.01);
  blade(0, 0.72, 0.78, 0.9, 0.16, 0.06);
  blade(0, 2.48, 0.86, 0.97, 0.06, 0.02);
  blade(0, 3.3, -0.86, -1.08, 0.06, 0);
  blade(0, -4.42, -0.55, -1.02, 0.22, 0.03);
  blade(0.1, -4.72, -0.54, -0.86, 0.19, 0.28);
  blade(0, -5.1, -0.52, -0.97, 0.26, 0.24);
}
