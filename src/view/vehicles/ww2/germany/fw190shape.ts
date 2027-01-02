import type { V3 } from '../../../../core/types/ids.ts';
import { add, type AirBuilder, cross, mix, norm, sub, type Style } from '../../air/build.ts';
import { c, gearLeg } from '../../air/details.ts';
import { rgba } from '../../air/pen.ts';
import { strip } from '../fittings.ts';

/** [z, half width at the sill, sill y, half width at the top, top y, radius of the upper edge] */
type Cut = [z: number, w: number, y: number, a: number, t: number, r: number];
const HOOD: Cut[] = [
  [-1.13, 0.312, 0.49, 0.166, 0.992, 0.05], [-1.36, 0.296, 0.495, 0.168, 1.005, 0.075], [-1.6, 0.276, 0.505, 0.158, 0.968, 0.1], [-1.9, 0.255, 0.52, 0.143, 0.913, 0.115], [-2.17, 0.238, 0.535, 0.128, 0.862, 0.12],
  [-2.45, 0.222, 0.53, 0.108, 0.806, 0.11], [-2.8, 0.19, 0.5, 0.08, 0.735, 0.08], [-3.15, 0.14, 0.47, 0.05, 0.668, 0.05], [-3.5, 0.06, 0.45, 0.02, 0.6, 0.02],
];
const ROUND = 5, ARC = ROUND * 2 + 7;
function cutAt(z: number): Cut {
  let i = 0;
  while (i < HOOD.length - 2 && HOOD[i + 1][0] > z) i++;
  const p = HOOD[i], q = HOOD[i + 1], u = (p[0] - z) / (p[0] - q[0]);
  return p.map((v, k) => v + (q[k] - v) * u) as Cut;
}
function ring([z, w, y, a, t, r]: Cut): V3[] {
  const side = norm([a - w, t - y, 0]), corner: V3 = [a, t, z], lean = Math.acos(side[0]), turn = lean, reach = r * Math.tan(turn / 2);
  const from = add(corner, side, -reach), half: V3[] = [[w, y, z], mix([w, y, z], from, 0.35), mix([w, y, z], from, 0.7)];
  const mid: V3 = [corner[0] - reach - 0, t - r, z];
  for (let k = 0; k <= ROUND; k++) { const g = lean - Math.PI / 2 - (k / ROUND) * 0, f = g + ((Math.PI / 2 - g) * k) / ROUND; half.push([mid[0] + Math.cos(f) * r, mid[1] + Math.sin(f) * r, z]); }
  const top: V3 = [0, t + 0.012, z];
  return [...half, top, ...half.slice().reverse().map((p): V3 => [-p[0], p[1], p[2]])];
}
/** Glass and fairing meet on a line that leans back to the top. */
function shell(b: AirBuilder, z0: (y: number) => number, z1: (y: number) => number, rows: number, st: Style, out = 0): void {
  const grid = Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: ARC }, (_, j): V3 => {
    let y = 0.7;
    for (let n = 0; n < 5; n++) y = ring(cutAt(z0(y) + ((z1(y) - z0(y)) * i) / rows))[j][1];
    return ring(cutAt(z0(y) + ((z1(y) - z0(y)) * i) / rows))[j];
  }));
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], tone = rgba(st);
  grid.forEach((row, i) => row.forEach((p, j) => {
    const along = sub(grid[Math.min(rows, i + 1)][j], grid[Math.max(0, i - 1)][j]), over = sub(row[Math.min(ARC - 1, j + 1)], row[Math.max(0, j - 1)]), n = norm(cross(along, over)), q = add(p, n, out);
    pos.push(...q); nor.push(...n); col.push(...tone);
    if (i < rows && j < ARC - 1) { const k = i * ARC + j; idx.push(k, k + ARC, k + ARC + 1, k, k + ARC + 1, k + 1); }
  }));
  b.raw(st.mat ?? 'paint', pos, nor, col, idx, [0, 0, 0]);
}
const bow = (y: number) => -1.14 - (0.99 - y) * 0.11, back = (y: number) => -2.16 - (y - 0.54) * 0.95;
const at = (x: number, y: number, z: number): V3 => [x, y, z];
export function hood(b: AirBuilder, frame: Style, skin: Style): void {
  shell(b, bow, back, 12, { mat: 'clear' });
  shell(b, back, () => -3.5, 10, skin);
  const edge = (f: (y: number) => number): V3[] => Array.from({ length: ARC }, (_, j) => { let p = ring(cutAt(f(0.8)))[j]; for (let n = 0; n < 5; n++) p = ring(cutAt(f(p[1])))[j]; return p; });
  strip(b, edge((y) => bow(y) - 0.02), (p) => at(0, 0.6, p[2]), 0.05, 0.03, frame);
  strip(b, edge((y) => back(y) + 0.012), (p) => at(0, 0.55, p[2]), 0.03, 0.02, frame);
  b.both(() => strip(b, Array.from({ length: 9 }, (_, i) => { const g = cutAt(-1.2 - i * 0.12); return at(g[1] - 0.004, g[2] + 0.018, g[0]); }), at(0, 0.5, -1.7), 0.045, 0.025, frame));
  const foot: [V3, V3] = [[0.152, 0.737, -0.705], [0.158, 0.972, -1.13]], rear: V3 = [0.313, 0.5, -1.182];
  const pane = (q: V3[], away: V3) => b.poly(q, away, { mat: 'clear' });
  pane([foot[0], foot[1], at(-foot[1][0], foot[1][1], foot[1][2]), at(-foot[0][0], foot[0][1], foot[0][2])], [0, 3, 2]);
  b.both(() => {
    pane([foot[0], foot[1], rear], [5, 1.5, 0]);
    strip(b, [foot[0], foot[1]], at(0, 0.55, -1.05), 0.042, 0.028, frame);
    strip(b, [foot[0], rear], at(0, 0.5, -1.15), 0.04, 0.03, frame);
    strip(b, [rear, mix(rear, foot[1], 0.5), foot[1]], at(0, 0.6, -1.3), 0.04, 0.03, frame);
  });
  strip(b, [at(-0.165, 0.737, -0.702), at(0, 0.742, -0.7), at(0.165, 0.737, -0.702)], at(0, 0.4, -1.1), 0.04, 0.03, frame);
  strip(b, [at(-0.165, 0.978, -1.134), at(0, 0.984, -1.134), at(0.165, 0.978, -1.134)], at(0, 0.5, -1.2), 0.04, 0.03, frame);
}

/** Leg with its one-piece cover; s runs down the leg, q to the front. */
export function mainLeg(b: AirBuilder, top: V3, axle: V3, skin: Style, inner: Style): void {
  gearLeg(b, top, axle, 0.35, 0.175, { inset: -0.15, dia: 0.06, color: inner.color });
  const foot = add(axle, [0.15, 0, 0]), down = norm(sub(foot, top)), len = Math.hypot(...sub(foot, top)), ahead = norm(add([0, 0, 1], down, -down[2])), out = norm(cross(down, ahead)), side = out[0] < 0 ? -1 : 1;
  const put = (s: number, q: number, lift: number): V3 => add(add(add(top, down, s), ahead, q), out, side * lift);
  const plank: [number, number][] = [[0.03, 0.085], [0.84, 0.08], [0.84, -0.15], [0.03, -0.165]];
  const e = len - 1.4, cover: [number, number][] = [[0.83, 0.085], [1.0 + e, 0.19], [1.12 + e, 0.3], [1.24 + e, 0.355], [1.37 + e, 0.37], [1.49 + e, 0.355], [1.585 + e, 0.315], [1.625 + e, 0.275], [1.38 + e, -0.345], [1.3 + e, -0.345], [1.1 + e, -0.27], [0.83, -0.15]];
  for (const [shape, lift] of [[plank, 0.1], [cover, 0.088]] as const) {
    b.slab(shape.map(([s, q]) => put(s, q, lift)), 0.012, skin);
    b.slab(shape.map(([s, q]) => put(s, q * 0.97, lift - 0.011)), 0.008, inner);
  }
  for (const [s, q] of [[0.15, -0.1], [0.15, 0.05], [0.42, -0.1], [0.42, 0.05], [0.7, 0.05], [0.7, -0.1]]) b.disc(c(0x2b2e2f), put(s, q, 0.1075), 0.013, [0, Math.PI / 2, 0], 8);
  for (const s of [0.28, 0.66]) b.rod(inner, put(s, -0.02, 0), put(s, -0.02, 0.092), 0.022);
}
