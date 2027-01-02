import type { V3 } from '../../../../core/types/ids.ts';
import { body, foilAt, foilPoint, secAt } from '../../../../content/air/lines.ts';
import { LA7_LINES as L } from '../../../../content/ww2/ussr/la7.ts';
import { add, type AirBuilder, cross, norm, sub, type Style } from '../../air/build.ts';
import { c, duct, gearLeg, HOT } from '../../air/details.ts';
import { rgba } from '../../air/pen.ts';
import { airscrew } from '../airscrew.ts';
import { strip } from '../fittings.ts';

const WHITE: Style = { color: 0xd6d5cd }, TOP: Style = { color: 0x59676e }, SKIN: Style = { color: 0x62717a }, UNDER: Style = { color: 0x86a9bd }, STEEL = c(0x9a9c99, 0.5), HUB: V3 = [0, 0, 2.365], TAU = Math.PI * 2;
const spinner: [number, number][] = [[0, 0.41], [0.03, 0.404], [0.05, 0.395], [0.11, 0.33], [0.173, 0.2], [0.215, 0.12], [0.247, 0.045], [0.275, -0.03], [0.292, -0.1], [0.297, -0.14]];
const blast = body([[2.18, 0.505, 0.025, 0.012, 0.03], [2.1, 0.54, 0.04, 0.026, 0.04], [1.98, 0.563, 0.045, 0.026, 0.04], [1.85, 0.578, 0.02, 0.01, 0.03]], 0.25);
const hump = body([[0.61, 0.575, 0.02, 0.01, 0.03], [0.42, 0.575, 0.085, 0.05, 0.05], [0.22, 0.572, 0.11, 0.062, 0.05], [0.02, 0.57, 0.095, 0.052, 0.05], [-0.17, 0.566, 0.03, 0.015, 0.03]], 0.286);
/** [z, height on the fuselage, x of the outer edge, height of that edge behind the wing] */
const FILLET: [z: number, top: number, x: number, edge?: number][] = [[-0.45, -0.33, 0.57], [-0.7, -0.27, 0.62], [-1, -0.2, 0.67], [-1.25, -0.155, 0.71], [-1.48, -0.13, 0.73], [-1.62, -0.125, 0.73], [-1.74, -0.13, 0.7, -0.478], [-1.88, -0.15, 0.635, -0.47], [-2.02, -0.19, 0.55, -0.46], [-2.16, -0.245, 0.455, -0.445], [-2.3, -0.32, 0.36, -0.425], [-2.42, -0.395, 0.265, -0.405]];
function fillet(b: AirBuilder): void {
  const onWing = (x: number, z: number) => { const f = foilAt(L.wing, (x - 0.5) / 0.42); return foilPoint(f, Math.min(0.99, (f.le[2] - z) / f.c), 1)[1] - 0.004; };
  const inner = (y: number, z: number) => { const s = secAt(L.fuselage, z), k = y - s.y, n = k > 0 ? s.n : s.m; return s.w * (1 - Math.min(1, Math.abs(k) / (k > 0 ? s.t : s.b)) ** n) ** (1 / n) - 0.006; };
  const over = FILLET.map(([z, top, x, edge]) => {
    const y = edge ?? onWing(x, z), a = inner(top, z);
    return Array.from({ length: 9 }, (_, i): V3 => { const t = (i / 8) * (Math.PI / 2), u = 1 - Math.cos(t), v = Math.sin(t); return [a + (x - a) * (0.25 * (i / 8) + 0.75 * u), y + (top - y) * (1 - 0.25 * (i / 8) - 0.75 * v), z]; });
  });
  const under = FILLET.slice(5).map(([z, , x, edge = -0.5]) => Array.from({ length: 5 }, (_, i): V3 => { const u = i / 4, y = edge - 0.035 * u - 0.05 * Math.sin(u * Math.PI); return [x + (inner(edge - 0.035, z) - x) * u, y, z]; }));
  for (const [grid, up, st] of [[over, 1, SKIN], [under, -1, UNDER]] as const) {
    const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], m = grid[0]!.length;
    grid.forEach((r, i) => r.forEach((p, k) => {
      const n = norm(cross(sub(r[Math.min(m - 1, k + 1)]!, r[Math.max(0, k - 1)]!), sub(grid[Math.min(grid.length - 1, i + 1)]![k]!, grid[Math.max(0, i - 1)]![k]!)));
      pos.push(...p); nor.push(...n); col.push(...rgba(st));
      if (i < grid.length - 1 && k < m - 1) { const q = i * m + k; idx.push(q, q + 1, q + m + 1, q, q + m + 1, q + m); }
    }));
    if (nor[1 + 3 * (m + 1)]! * up < 0) throw new Error(`fillet faces the wrong way: ${up}`);
    b.raw('paint', pos, nor, col, idx, [0, 0, 0]);
  }
}

export function engine(b: AirBuilder): void {
  duct(b, L.fuselage, 2.27, 0.3, { shrink: 0.94, lipR: 0.02 });
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU, at = (r: number, d: number, z: number): V3 => [Math.cos(a + d) * r, Math.sin(a + d) * r, z];
    b.slab([at(0.24, -0.14, 2.17), at(0.4, -0.14, 2.17), at(0.4, 0.16, 2.14), at(0.24, 0.16, 2.14)], 0.006, c(0x6f7474, 0.5));
  }
  b.cyl(c(0x33373a), [0, 0, 2.16], 0.25, 0.25, 0.2, 24);
  b.lathe(WHITE, [...spinner].reverse(), HUB, [0, 0, 0], 32);
  airscrew(b, HUB, { r: 1.55, blades: 3, chord: [[0.28, 0.14], [0.45, 0.2], [0.7, 0.265], [0.95, 0.285], [1.15, 0.275], [1.32, 0.24], [1.45, 0.17], [1.52, 0.1], [1.55, 0.02]], twist: [55, 22], blade: 0x1b1d1c, tip: 0xc9a12c, tipFrom: 0.93, cuff: 0.06 });
  for (const z of [1.8, 1.05]) b.bow(L.fuselage, z, 0.045, { ...STEEL, range: [0, 4], out: 0.006, depth: 0.004, seg: 12 });
  const skinX = (y: number, z: number) => { const s = secAt(L.fuselage, z), k = y - s.y; return s.w * Math.sqrt(1 - (k / (k > 0 ? s.t : s.b)) ** 2); };
  const row = (y: number, q: [z: number, out: number][]) => q.map(([z, out]): V3 => [skinX(y, z) + out, y, z]), ys = Array.from({ length: 8 }, (_, i) => 0.32 - (i * 0.38) / 7);
  b.both(() => {
    b.loft(blast, { color: 0x98221e, seg: 6 });
    b.loft(hump, { ...TOP, range: [0, 2], seg: 6 });
    fillet(b);
    b.loft(L.fuselage, { z0: 0.945, z1: 1.03, mat: 'decal', color: 0x1b1816, a: 1, range: [-0.07, 0.33], offset: 0.003, step: 0.04, seg: 16 });
    for (let i = 0; i < 7; i++) { const y = 0.28 - i * 0.05; b.cyl(c(0x3a2d23, HOT.soot), [skinX(y, 0.97) - 0.015, y, 0.97], 0.021, 0.021, 0.07, [0, 0.35, 0], 8); }
    b.rings(ys.map((y) => row(y, [[0.95, -0.01], [0.95, 0.026], [0.94, 0.028], [0.775, 0.008], [0.76, -0.01]])), SKIN);
    b.rings(ys.map((y) => row(y, [[0.951, 0], [0.951, 0.022], [0.955, 0.022], [0.955, 0]])), { mat: 'dark' });
    strip(b, [[0.81, -0.413, 0.852], [0.865, -0.409, 0.826], [0.92, -0.405, 0.8], [0.975, -0.401, 0.79], [1.03, -0.397, 0.78]], (p) => [p[0], p[1], p[2] - 1], 0.055, 0.03, { mat: 'dark' });
  });
}

/** Plank on the leg and a round cover over the wheel, cut level below; s runs down the leg, q to the front. */
export function mainLeg(b: AirBuilder, top: V3, axle: V3, skin: Style, inner: Style): void {
  gearLeg(b, top, axle, 0.33, 0.19, { inset: -0.16, dia: 0.06, color: 0x7f8f95 });
  const foot = add(axle, [0.16, 0, 0]), down = norm(sub(foot, top)), len = Math.hypot(...sub(foot, top)), ahead = norm(add([0, 0, 1], down, -down[2])), out = norm(cross(down, ahead)), side = out[0] < 0 ? -1 : 1;
  const put = (s: number, q: number, lift: number): V3 => add(add(add(top, down, s), ahead, q), out, side * lift);
  const plank: [number, number][] = [[0.016, 0.086], [-0.02, -0.096], [0.55, -0.26], [0.66, -0.123], [0.86, -0.125], [0.86, 0.054], [0.75, 0.054]];
  const tilt = Math.atan2(-down[2], -down[1]), disc: [number, number][] = Array.from({ length: 27 }, (_, i) => { const a = -0.23 + (i / 26) * (Math.PI + 0.46) + tilt; return [len - Math.sin(a) * 0.36, Math.cos(a) * 0.36]; });
  for (const [shape, lift] of [[plank, 0.088], [disc, 0.1]] as const) {
    b.slab(shape.map(([s, q]) => put(s, q, lift)), 0.012, skin);
    b.slab(shape.map(([s, q]) => put(s, q * 0.97, lift - 0.011)), 0.008, inner);
  }
  for (const s of [0.25, 0.6]) b.rod(inner, put(s, -0.02, 0), put(s, -0.02, 0.08), 0.022);
}
