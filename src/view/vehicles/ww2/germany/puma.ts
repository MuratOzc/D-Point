import * as THREE from 'three';
import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { PUMA_AXLES, PUMA_BOXES, PUMA_BOX_LOW, PUMA_FENDER, PUMA_FENDER_LOW, PUMA_FENDER_X, PUMA_FRAMES, PUMA_TAIL, PUMA_TURRET, PUMA_WHEEL } from '../../../../content/ww2/germany/puma.ts';
import { ringOf } from '../../../../content/ww2/shape.ts';
import type { VehicleModel } from '../../kit.ts';
import { mg34Barrel } from '../german.ts';
import { crossBars, digits, stamp } from '../marks.ts';
import { part } from '../running.ts';
import { castSkin, lidSkin, Shop, smoothRing } from '../shop.ts';
import { clip, rolled } from '../stow.ts';

const HALF = Math.PI / 2, F = PUMA_FRAMES, X = PUMA_FENDER_X, LOW = PUMA_FENDER_LOW;
const DECK = { y: F[5][0][1], z: F[5][0][2], y1: F[6][0][1], z1: F[6][0][2] }, FALL = Math.atan2(DECK.y - DECK.y1, DECK.z - DECK.z1);
const deckAt = (z: number) => DECK.y - (DECK.z - z) * Math.tan(FALL);
function edge(k: 0 | 1 | 2, z: number): V3 {
  const line = F.map((f) => f[k]), i = Math.max(0, line.findIndex((p, n) => n + 1 < line.length && line[n + 1][2] <= z)), a = line[i], b = line[i + 1], t = (z - a[2]) / (b[2] - a[2]);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z];
}
function on(s: Shop, c: V3, out: V3, ahead: V3, f: () => void) {
  const y = new THREE.Vector3(...out).normalize(), z = new THREE.Vector3(...ahead), x = y.clone().cross(z).normalize();
  s.under(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)).setPosition(...c), f);
}
function onSide(s: Shop, z: number, t: number, f: () => void): void {
  const mix = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], p = (q: number): V3 => mix(edge(1, q), edge(0, q), t);
  const [a, b, lo, hi] = [p(z - 0.05), p(z + 0.05), edge(1, z), edge(0, z)], ahead = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), up = new THREE.Vector3(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  on(s, p(z), up.cross(ahead).toArray() as unknown as V3, ahead.toArray() as unknown as V3, f);
}
const fenderAt = (z: number) => { const i = Math.max(0, PUMA_FENDER.findIndex((p, n) => n + 1 < PUMA_FENDER.length && PUMA_FENDER[n + 1][0] <= z)), a = PUMA_FENDER[i], b = PUMA_FENDER[i + 1]; return a[1] + ((b[1] - a[1]) * (z - a[0])) / (b[0] - a[0]); };
const fenderTilt = (z: number) => -Math.atan2(fenderAt(z + 0.02) - fenderAt(z - 0.02), 0.04);

const hullX = (y: number, z: number): number => {
  const [a, b, c] = [edge(0, z), edge(1, z), edge(2, z)], [p, q] = y > b[1] ? [b, a] : [c, b];
  return p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]);
};
const inner = (z: number) => hullX(fenderAt(z), z);

function visor(s: Shop, w: number, h: number) {
  const ring = (x: number, z: number, y: number): V3[] => [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]];
  s.slab('paint', [0, 0.004, 0], [w + 0.04, 0.012, h + 0.04], 0.004);
  const [a, b] = [ring(w / 2, h / 2, 0.008), ring(w / 2 - 0.035, h / 2 - 0.028, 0.05)];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; s.leaf('paint', [a[i]!, a[j]!, b[j]!, b[i]!], 0.004, 0.006); }
  s.leaf('paint', b, 0.004, 0.008).block('dark', [0, 0.051, 0.012], [w * 0.4, 0.003, 0.008], 'Y');
  for (const x of [-0.3, 0.3]) s.rod('paint', [x * w - 0.03, 0.02, -h / 2 - 0.012], [x * w + 0.03, 0.02, -h / 2 - 0.012], 0.015, 7);
}
function groove(s: Shop, pts: V3[], r = 0.006) { pts.forEach((p, i) => { s.rod('dark', p, pts[(i + 1) % pts.length]!, r, 4); }); }
const rounded = (pts: [number, number][], r: number): [number, number][] => pts.flatMap((p, i) => {
  const to = (q: [number, number], d: number): [number, number] => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + ((q[0] - p[0]) * d) / l, p[1] + ((q[1] - p[1]) * d) / l]; };
  const a = to(pts[(i + pts.length - 1) % pts.length]!, r), b = to(pts[(i + 1) % pts.length]!, r);
  return [a, [(a[0] + b[0] + p[0] * 2) / 4, (a[1] + b[1] + p[1] * 2) / 4], b];
});
function holder(s: Shop, c: V3, tilt: number) {
  s.at(c, [tilt, 0, 0], () => {
    for (const z of [-0.14, 0.14]) s.slab('paint', [0, 0.012, z], [0.34, 0.03, 0.04], 0.006);
    for (const x of [-0.16, 0.16]) for (const z of [-0.14, 0.14]) s.slab('paint', [x, 0.05, z], [0.03, 0.09, 0.05], [0, 0, x > 0 ? -0.25 : 0.25], 0.005);
    s.slab('paint', [0, 0.012, 0], [0.05, 0.026, 0.3], 0.006).rod('steel', [0.05, 0.03, 0.02], [0.13, 0.05, 0.06], 0.012, 6);
  });
}
function lying(s: Shop, c: V3, tilt: number) {
  s.at(c, [tilt, 0, 0], () => {
    s.at([0, 0.1, -0.235], [HALF, 0, 0], () => { s.jerry([0, 0, 0], [0, HALF, 0], 'base'); });
    for (const z of [-0.14, 0.12]) s.block('paint', [0, 0.187, z], [0.37, 0.008, 0.03], 'XxYZz').block('paint', [0.184, 0.095, z], [0.008, 0.19, 0.03], 'XZz').block('paint', [-0.184, 0.095, z], [0.008, 0.19, 0.03], 'xZz');
    s.block('paint', [0, 0.008, 0], [0.38, 0.016, 0.46], 'XxYZz').block('dark', [0.06, 0.196, 0.12], [0.05, 0.016, 0.045], 'XxYZz');
  });
}

function bow(s: Shop) {
  const [top, fold, low] = F[0], [g] = F[1], [r] = F[2];
  const glacis = Math.atan2(g[1] - top[1], top[2] - g[2]), nose = new THREE.Vector3(0, fold[2] - top[2], top[1] - fold[1]).toArray() as unknown as V3;
  s.weld([-top[0], top[1], top[2]], top, 0.012).weld([-fold[0], fold[1], fold[2] + 0.003], [fold[0], fold[1], fold[2] + 0.003], 0.013).weld([-g[0], g[1], g[2]], g, 0.011).weld([-r[0], r[1], r[2] + 0.004], [r[0], r[1], r[2] + 0.004], 0.011).weld([-low[0], low[1], low[2] + 0.004], [low[0], low[1], low[2] + 0.004], 0.011);
  s.at([0, (top[1] + g[1]) / 2, (top[2] + g[2]) / 2], [glacis, 0, 0], () => {
    groove(s, rounded([[-0.36, -0.25], [-0.36, 0.24], [0.36, 0.24], [0.36, -0.25]], 0.07).map(([x, z]): V3 => [x, 0.001, z]));
  });
  const nz = nose, mid: V3 = [0, (top[1] + fold[1]) / 2, (top[2] + fold[2]) / 2];
  on(s, mid, nz, [0, -nz[2], nz[1]], () => {
    s.slab('white', [0, 0.006, -0.06], [0.52, 0.01, 0.11]);
    stamp(s, 'black', digits('1542940', 0.075), [0, 0.012, -0.06], [0, 1, 0], [1, 0, 0]);
  });
  const plate: V3 = [0.15, (g[1] + r[1]) / 2, (g[2] + r[2]) / 2], up: V3 = [0, r[1] - g[1], r[2] - g[2]];
  on(s, plate, [0, -up[2], up[1]], [0, -up[1], -up[2]], () => { visor(s, 0.4, 0.13); });
  s.both((k) => {
    s.weld(top, g, 0.011).weld(g, r, 0.011).weld(fold, F[1]![1], 0.011).weld(top, [fold[0], fold[1], fold[2] + 0.002], 0.011);
    s.path('paint', [[0, 0.93, 2.97], [0.5, 0.93, 2.965], [0.9, 0.925, 2.93], [1.1, 0.92, 2.87]], 0.065, 14, 0.4, 3);
    s.at([1.1, 0.92, 2.87], [0, 1.28, 0], () => { s.lathe('hull', 'paint', [[0.066, -0.004], [0.066, 0.004], [0.052, 0.004], [0.052, -0.03]], 14).lathe('hull', 'dark', [[0.053, -0.004], [0, -0.004]], 14); });
    s.slab('paint', [0.4, 0.91, 2.85], [0.07, 0.1, 0.22], 0.01).leaf('paint', [[1.172, 0.9, 2.46], [1.172, 0.97, 2.46], [1.125, 0.955, 2.88], [1.125, 0.885, 2.88]], 0.02, 0.008);
    s.rod('paint', [0.86, 0.9, 2.6], [0.86, 1.0, 2.68], 0.024, 7).lamp([0.86, 1.04, 2.69], 0.085, [0, 0, 0], 'paint', k < 0);
    s.rod('steel', [1.1, 0.93, 2.57], [1.13, 1.62, 2.6], 0.008, 5).lathe('hull', 'white', [[0, -0.024], [0.017, -0.017], [0.024, 0], [0.017, 0.017], [0, 0.024]], [1.13, 1.64, 2.6], 8);
    s.shackle([0.34, 0.75, 2.7], [0.25, 0, 0], 0.95).slab('cast', [0.34, 0.76, 2.68], [0.11, 0.13, 0.05], [0.25, 0, 0]);
  });
}

function superstructure(s: Shop) {
  const roof = F[2][0][1], back = F[4][0], step = F[5][0];
  s.both((k) => {
    s.weld(F[2][0], F[3][0], 0.01).weld(F[3][0], F[4][0], 0.01).weld(F[4][0], step, 0.01).weld(step, F[6][0], 0.01).weld(F[3][0], F[3][1], 0.012);
    onSide(s, 1.52, 0.52, () => { s.at([0, 0, 0], [0, -HALF, 0], () => { visor(s, 0.32, 0.13); }); });
    if (k < 0) onSide(s, -0.06, 0.52, () => { s.at([0, 0, 0], [0, -HALF, 0], () => { visor(s, 0.32, 0.13); }); });
    for (const z of [1.72, 0.66, -0.3]) s.eye([edge(0, z)[0] - 0.05, roof - 0.004, z], [0, 0, 0], 0.03, 0.01);
  });
  s.weld([-back[0], roof, back[2]], [back[0], roof, back[2]], 0.01).weld([-step[0], step[1], step[2]], step, 0.009);
  on(s, [-0.3, (back[1] + step[1]) / 2, (back[2] + step[2]) / 2], [0, step[2] - back[2], 0].map((_, i) => [0, back[2] - step[2], -(back[1] - step[1])][i]) as unknown as V3, [0, step[1] - back[1], step[2] - back[2]], () => { visor(s, 0.36, 0.11); });
}

function door(s: Shop, zy: [number, number][], [z, y]: [number, number]) {
  const m = zy.reduce((a, p): [number, number] => [a[0] + p[0] / zy.length, a[1] + p[1] / zy.length], [0, 0]), r = X + 0.014;
  groove(s, zy.map(([q, h]): V3 => [X + 0.001, h, q]), 0.0055);
  s.leaf('paint', zy.map(([q, h]): V3 => [r, h + Math.sign(m[1] - h) * 0.013, q + Math.sign(m[0] - q) * 0.013]), 0.014, 0.014);
  for (const d of [-0.071, 0.071]) s.slab('paint', [r + 0.004, y, z + d], [0.026, 0.13, 0.016], 0.004);
  for (const d of [-0.057, 0.057]) s.slab('paint', [r + 0.004, y + d, z], [0.026, 0.016, 0.13], 0.004);
  s.block('dark', [r + 0.001, y, z], [0.004, 0.1, 0.128], 'X').slab('steel', [r + 0.008, y + 0.012, z], [0.014, 0.05, 0.034], 0.004).rod('steel', [r + 0.012, y - 0.03, z - 0.03], [r + 0.012, y - 0.03, z + 0.03], 0.007, 6);
}

function silencer(s: Shop) {
  const c: V3 = [0.93, 1.165, -2.625], w = 0.175;
  s.spin('rust', [[0, -0.18], [0.15, -0.18], [w, -0.165], [w, 0.165], [0.15, 0.18], [0, 0.18]], 26, c);
  for (const x of [-0.1, 0.1]) s.spin('paint', [[w - 0.004, x - 0.018], [w + 0.006, x - 0.018], [w + 0.006, x + 0.018], [w - 0.004, x + 0.018]], 26, c).slab('paint', [c[0] + x, 1.03, -2.56], [0.036, 0.14, 0.1], [0.8, 0, 0], 0.006);
  s.path('paint', [[0.5, 1.4, -2.44], [0.62, 1.4, -2.44], [0.715, 1.36, -2.44], [0.745, 1.27, -2.44]], 0.07, 12, 0.5, 4).rod('dark', [0.744, 1.29, -2.44], [0.746, 1.275, -2.44], 0.066, 12);
  s.path('rust', [[0.735, 1.33, -2.44], [0.76, 1.23, -2.46], [0.79, 1.18, -2.57], [0.8, 1.17, -2.62]], 0.045, 9, 0.4, 3);
  s.path('rust', [[1.0, 1.18, -2.78], [1.0, 1.2, -2.86], [1.0, 1.265, -2.92]], 0.036, 9, 0.4, 3).lathe('hull', 'dark', [[0.031, 0], [0, 0.001]], [1.0, 1.267, -2.922], [-0.75 - HALF / 2, 0, 0], 9);
}

function fenders(s: Shop) {
  const T = 0.036, R = 0.026, n = PUMA_FENDER.length;
  s.both((k) => {
    for (let i = 0; i + 1 < n; i++) {
      const [z0, y0] = PUMA_FENDER[i]!, [z1, y1] = PUMA_FENDER[i + 1]!, a = inner(z0) - 0.03, b = inner(z1) - 0.03;
      s.leaf('paint', [[a, y0, z0], [X - R, y0, z0], [X - R, y1, z1], [b, y1, z1]], T, 0.014).weld([a + 0.03, y0 + 0.004, z0], [b + 0.03, y1 + 0.004, z1], 0.01);
    }
    const under = PUMA_BOXES.map((b): [number, number][] => [[b.top[0], LOW], [b.low[0], PUMA_BOX_LOW], [b.low[1], PUMA_BOX_LOW], [b.top[1], LOW]]), crest = (from: number, to: number): [number, number][] => PUMA_FENDER.filter((p) => p[0] <= from && p[0] >= to).map(([z, y]): [number, number] => [z, y - R]).reverse();
    const front: [number, number][] = [[2.62, 0.85], [2.5, 0.87], [2.4, 0.98], [2.3, LOW], ...under[0]!, [-0.44, LOW]], rear: [number, number][] = [[-0.446, LOW], ...under[1]!, [-2.31, LOW], [-2.43, 0.97], [-2.54, 0.86], [-2.64, 0.85]];
    const wall = (zy: [number, number][]): void => { s.leaf('paint', zy.map(([z, y]): V3 => [X, y, z]), T, 0.016); };
    wall([...front, ...crest(2.63, -0.44)]);
    wall([...rear, ...crest(-1, -2.65), [-0.446, 1.42 - R]]);
    s.path('paint', PUMA_FENDER.map(([z, y]): V3 => [X - R, y - R, z]), R, 10, 0.06, 5);
    s.path('paint', [...front, ...rear.slice(1)].map(([z, y]): V3 => [X + 0.004, y + 0.006, z]), 0.017, 7, 0.06, 3);
    s.rod('paint', [inner(2.64) - 0.02, 0.865, 2.63], [X, 0.855, 2.63], 0.017, 7).rod('paint', [inner(-2.66) - 0.02, 0.865, -2.65], [X, 0.855, -2.65], 0.017, 7);
    for (const u of under) s.extrude('hull', 'paint', u.map(([z, y]): [number, number] => [-z, y]).reverse(), 0.27, [X - 0.31, 0, 0], [0, HALF, 0], 0.004);
    s.block('paint', [X - 0.17, LOW + 0.004, 0], [0.3, 0.008, 1.98], 'yY');
    door(s, [[1.48, 0.93], [1.24, 0.93], [0.98, 1.2], [0.98, 1.43], [1.77, 1.265]], [1.09, 1.32]);
    door(s, [[0.92, 1.2], [0.44, 1.2], [0.44, 1.44], [0.92, 1.44]], [0.68, 1.34]);
    door(s, [[0.38, 1.2], [-0.32, 1.2], [-0.32, 1.355], [0.38, 1.425]], [0.24, 1.315]);
    door(s, [[-1.22, 0.93], [-1.46, 0.93], [-1.7, 1.22], [-1.02, 1.285], [-1.02, 1.18]], [-1.14, 1.18]);
    for (let i = 0; i < 5; i++) s.stud([X + 0.001, 1.15 + i * 0.058, -0.42], [1, 0, 0], 0.012, 0.008);
    for (const [z, y] of [[2.5, 1.02], [-2.42, 1.09]] as const) for (const x of [0.86, 1.08]) s.bolt([x, y + 0.002, z], [0, 1, z > 0 ? 1 : -1], 0.013);
    silencer(s);
    s.at([1.07, 0.93, -2.61], [0.75, Math.PI, 0], () => { s.slab('base', [0, 0, 0], [0.13, 0.07, 0.05], 0.01).slab('redlamp', [0, 0, 0.026], [0.07, 0.035, 0.006]); });
    holder(s, [0.985, fenderAt(2.1) + 0.004, 2.1], fenderTilt(2.1));
    if (k > 0) {
      lying(s, [0.97, fenderAt(1.55) + 0.006, 1.55], fenderTilt(1.55));
      lying(s, [0.955, fenderAt(-1.42) + 0.006, -1.42], fenderTilt(-1.42));
      lying(s, [0.945, fenderAt(-1.94) + 0.006, -1.94], fenderTilt(-1.94));
      s.at([1.06, fenderAt(1.06) + 0.07, 1.06], [fenderTilt(1.06), 0, 0], () => { s.lathe('hull', 'red', [[0, -0.2], [0.05, -0.19], [0.058, -0.15], [0.058, 0.13], [0.03, 0.18], [0, 0.18]], 10).rod('dark', [0, 0, 0.17], [0.03, 0.03, 0.23], 0.013, 6); clip(s, [0, -0.06, -0.06], [0, 0, 0], 0.11); });
      s.at([1.06, fenderAt(0.1) + 0.035, 0.12], [fenderTilt(0.1), -0.04, 0], () => { s.rod('wood', [0, 0, 0.5], [0, 0, -0.38], 0.018, 7).slab('steel', [-0.03, 0, -0.42], [0.18, 0.03, 0.08]); clip(s, [0, -0.03, 0.25]); clip(s, [0, -0.03, -0.2]); });
    } else {
      holder(s, [0.985, fenderAt(1.55) + 0.004, 1.55], fenderTilt(1.55));
      s.at([1.05, fenderAt(0.12) + 0.035, 0.12], [fenderTilt(0.1), Math.PI, 0], () => { s.tool('shovel', [0, 0, 0]); });
      s.at([1.04, fenderAt(1.12) + 0.025, 1.12], [fenderTilt(1.12), 0, 0], () => { s.tool('jack', [0, 0, 0], [0, 0, 0], 0.85); });
      s.at([0.775, 1.405, -1.55], [fenderTilt(-1.5), 0.05, 0], () => {
        s.slab('paint', [0, 0, 0], [0.32, 0.25, 1.34], 0.012).slab('paint', [0.004, 0.128, 0], [0.33, 0.034, 1.37], 0.008);
        for (const z of [-0.5, 0, 0.5]) s.slab('steel', [0.166, 0.09, z], [0.02, 0.1, 0.045], 0.004).slab('paint', [0.164, -0.02, z], [0.014, 0.09, 0.07], 0.004);
        for (const x of [-0.06, 0, 0.06]) s.rod('wood', [x, 0.165, 0.6], [x, 0.165, -0.6], 0.017, 6).rod('steel', [x, 0.165, 0.6], [x, 0.165, 0.65], 0.02, 6);
        for (const z of [-0.4, 0.4]) clip(s, [0, 0.14, z], [0, 0, 0], 0.17);
      });
    }
  });
}

function grille(s: Shop, x: number, z: number, w: number, d: number, n: number) {
  s.block('dark', [x, 0.01, z], [w, 0.012, d], 'Y');
  for (const k of [-1, 1]) s.slab('paint', [x + k * (w / 2), 0.026, z], [0.034, 0.056, d + 0.03], [0, 0, k * 0.35], 0.006).slab('paint', [x, 0.026, z + k * (d / 2)], [w + 0.03, 0.056, 0.034], [-k * 0.35, 0, 0], 0.006);
  for (let i = 0; i < n; i++) s.slab('paint', [x, 0.034, z - d / 2 + ((i + 0.5) * d) / n], [w - 0.02, 0.01, d / n - 0.006], [0.14, 0, 0], 0.003);
}

function engineDeck(s: Shop) {
  const local = (z: number, f: () => void) => { s.at([0, deckAt(z), z], [-FALL, 0, 0], f); };
  local(-1.2, () => { s.both(() => {
    grille(s, 0.3, 0, 0.56, 0.38, 3);
    s.rod('paint', [0.2, 0.03, 0.27], [0.42, 0.03, 0.27], 0.01, 6).slab('cast', [0.31, 0.025, 0.25], [0.05, 0.03, 0.09], 0.008);
  }); });
  local(-1.95, () => {
    grille(s, 0, 0, 0.42, 0.98, 6);
    s.both(() => {
      groove(s, rounded([[0.25, 0.48], [0.57, 0.48], [0.47, -0.5], [0.25, -0.5]], 0.07).map(([x, z]): V3 => [x, 0.001, z]));
      for (const z of [-0.28, 0.26]) s.slab('cast', [0.27, 0.012, z], [0.08, 0.02, 0.05], 0.006).rod('cast', [0.25, 0.026, z - 0.04], [0.25, 0.026, z + 0.04], 0.018, 7);
      for (const z of [-0.45, 0, 0.45]) s.bolt([0.6 + (z - 0.45) * 0.1, 0.002, z], [0, 1, 0], 0.014);
    });
  });
  s.turn('cast', [[0.1, 0], [0.096, 0.02], [0.08, 0.028], [0, 0.03]], 20, [0, deckAt(-0.76), -0.76]).slab('paint', [0, deckAt(-0.76) + 0.034, -0.76], [0.13, 0.014, 0.022]);
  s.weld([-0.66, deckAt(-0.94) + 0.001, -0.94], [0.66, deckAt(-0.94) + 0.001, -0.94], 0.008);
  rolled(s, [0, deckAt(-0.62) + 0.075, -0.58], 1.02, 0.08, [0, 0, 0], 'tarp', 2);
  s.both(() => { s.eye([0.55, deckAt(-0.72), -0.72], [0, 0.2, 0], 0.03, 0.01).eye([0.44, deckAt(-2.5), -2.5], [0, 0.2, 0], 0.03, 0.01); });

  const [top, fold, low] = F[6], foot = PUMA_TAIL, down: V3 = [0, foot[1] - top[1], foot[2] - top[2]];
  on(s, [0, (top[1] + foot[1]) / 2, (top[2] + foot[2]) / 2], [0, -down[2], down[1]], down, () => {
    groove(s, rounded([[-0.4, -0.2], [-0.45, 0], [-0.45, 0.12], [0.45, 0.12], [0.45, 0], [0.4, -0.2]], 0.06).map(([x, z]): V3 => [x, 0.001, z]));
    s.slab('white', [0, 0.005, -0.04], [0.5, 0.01, 0.1]);
    stamp(s, 'black', digits('1542940', 0.072), [0, 0.0105, -0.04], [0, 1, 0], [1, 0, 0]);
    s.both(() => {
      s.slab('cast', [0.27, 0.012, 0.075], [0.07, 0.024, 0.07], 0.008).slab('cast', [0.27, 0.012, 0.16], [0.08, 0.024, 0.06], 0.008).rod('cast', [0.225, 0.028, 0.12], [0.315, 0.028, 0.12], 0.024, 9);
      s.bolt([0.23, 0, -0.17], [0, 1, 0], 0.016);
    });
  });
  const lower = (y: number) => foot[2] + ((low[2] - foot[2]) * (foot[1] - y)) / (foot[1] - low[1]);
  s.both(() => {
    s.weld(top, fold, 0.011).weld(fold, foot, 0.011).weld(foot, low, 0.01);
    s.slab('cast', [0.17, 0.985, lower(0.985) + 0.005], [0.1, 0.07, 0.04], 0.012).rod('steel', [0.17, 0.985, -2.84], [0.17, 0.985, -2.94], 0.026, 10).rod('steel', [0.17, 0.985, -2.93], [0.17, 0.985, -2.965], 0.034, 10);
  });
  s.at([0, 0.985, lower(0.985) - 0.004], [-0.52, 0, 0], () => { s.lathe('hull', 'cast', [[0.05, 0], [0.05, -0.01], [0.036, -0.012], [0.036, 0]].reverse() as [number, number][], 16).lathe('hull', 'dark', [[0, -0.004], [0.037, -0.004]], 16); });
  s.weld([-foot[0], foot[1], foot[2] - 0.003], [foot[0], foot[1], foot[2] - 0.003], 0.012).weld([-top[0], top[1], top[2]], top, 0.01);
}

function axles(s: Shop) {
  s.both(() => {
    for (const z of PUMA_AXLES) {
      const ride = PUMA_WHEEL.r;
      for (const d of [-0.1, 0.1]) s.rod('base', [0.29, ride - 0.1, z + d * 1.5], [0.86, ride - 0.07, z + d * 0.5], 0.026, 7).rod('base', [0.38, ride + 0.09, z + d], [0.86, ride + 0.08, z + d * 0.5], 0.022, 7);
      s.rod('steel', [0.3, ride, z], [0.86, ride, z], 0.034, 9).rod('dark', [0.6, ride - 0.045, z], [0.6, ride + 0.045, z], 0.06, 8);
      s.rod('steel', [0.4, ride + 0.03, z + 0.17], [0.84, ride + 0.03, z + 0.2], 0.014, 6);
    }
    for (const m of [1.35, -1.35]) {
      s.slab('base', [0.7, 0.7, m], [0.16, 0.16, 0.2], 0.02).rod('base', [0.62, 0.64, m], [0.83, 0.64, m], 0.085, 8).rod('steel', [0.83, 0.64, m], [0.86, 0.64, m], 0.05, 6);
      for (const i of [0, 1, 2, 3]) s.path('steel', [[0.72, 0.655 + i * 0.024, m + 0.62 - i * 0.13], [0.72, 0.735 + i * 0.024, m + 0.2], [0.72, 0.735 + i * 0.024, m - 0.2], [0.72, 0.655 + i * 0.024, m - 0.62 + i * 0.13]], 0.022, 4, 0.2, 2);
    }
    s.block('paint', [0.76, 0.93, 0], [0.012, 0.24, 0.5], 'XYyZz').block('base', [0.5, 0.56, 0], [0.02, 0.34, 0.06], 'XZz');
  });
  s.rod('dark', [0, 0.41, 1.9], [0, 0.41, -2.4], 0.05, 8).slab('cast', [0, 0.4, 0.7], [0.34, 0.1, 0.5], 0.02).slab('cast', [0, 0.4, -0.7], [0.34, 0.1, 0.5], 0.02);
}

function hatch(s: Shop, c: V3, scope: number, open: number) {
  s.at(c, () => {
    s.turn('paint', [[0.225, -0.004], [0.222, 0.012], [0.19, 0.018]], 26).turn('paint', [[0.182, 0.008], [0.18, 0.028], [0.165, 0.036], [0, 0.04]], 24);
    s.rod('paint', [-0.07, 0.028, -0.195], [0.07, 0.028, -0.195], 0.02, 8).slab('paint', [0, 0.036, -0.15], [0.1, 0.012, 0.11], 0.004).handle([-0.05, 0.038, -0.02], [0.05, 0.038, -0.02], [0, 1, 0], 0.028);
    s.at([0, 0.034, scope], [0, open, 0], () => { s.slab('paint', [0, 0.05, 0], [0.16, 0.1, 0.085], 0.012).block('dark', [0, 0.058, 0.0435], [0.13, 0.05, 0.003], 'Z').block('lens', [0, 0.058, 0.0455], [0.115, 0.036, 0.002], 'Z'); });
  });
}

function turret(s: Shop) {
  const [lo, hi] = PUMA_TURRET.map(ringOf) as [V3[], V3[]], n = lo.length, roof = hi[0][1], [a, b] = [lo, hi].map((r) => smoothRing(r, 4, [0, 5, 6, 11])) as [V3[], V3[]];
  const strip = castSkin([a, b], 1, 1), skin = new THREE.BufferGeometry(), pos: number[] = [], idx: number[] = [], m = 5 * 4;
  for (let i = 0; i <= m; i++) pos.push(...a[i], ...b[i]);
  for (let i = 0; i < m; i++) idx.push(i * 2, i * 2 + 2, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 1);
  skin.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setIndex(idx);
  skin.computeVertexNormals();
  s.both(() => { s.add('turret', 'paint', skin); });
  s.add('turret', 'paint', lidSkin(b));
  s.turn('steel', [[0.75, -0.004], [0.75, 0.035]], 30);
  for (const i of [0, 5, n - 1, n - 6]) s.weld(lo[i], hi[i], 0.01);
  s.weld(hi[0], hi[n - 1], 0.009).weld(hi[5], hi[6], 0.009).weld(lo[0], lo[n - 1], 0.009);
  for (let i = 0; i < b.length; i += 2) if (i < m || (i >= m + 4 && i < 2 * m + 4)) s.weld(b[i], b[(i + 2) % b.length], 0.007);
  hatch(s, [0.27, roof, 0.07], 0.205, 0.25);
  hatch(s, [-0.27, roof, -0.12], 0.205, -0.3);
  s.turn('cast', [[0.07, 0], [0.066, 0.024], [0.05, 0.032], [0, 0.036]], 14, [-0.36, roof, 0.25]).turn('cast', [[0.055, 0], [0.05, 0.02], [0, 0.026]], 12, [0.1, roof, -0.5]);
  s.whip([0, roof, -0.62], 1.7, 0.03);
  const tilt = Math.atan2(lo[0][2] - hi[0][2], roof - lo[0][1]), front = (y: number) => lo[0][2] - (y - lo[0][1]) * Math.tan(tilt), aft = (y: number) => lo[5][2] + (y - lo[5][1]) * ((hi[5][2] - lo[5][2]) / (roof - lo[5][1]));
  s.at([0.31, 0.3, front(0.3)], [-tilt, 0, 0], () => { s.lathe('turret', 'cast', [[0.042, 0], [0.04, 0.014], [0.026, 0.018], [0.022, 0.012]], 12).lathe('turret', 'dark', [[0.024, 0.012], [0, 0.012]], 10); });
  s.slab('cast', [0, 0.28, front(0.28) - 0.012], [0.5, 0.44, 0.03], [-tilt, 0, 0], 0.01).lathe('turret', 'dark', [[0.262, 0.0], [0.262, 0.05], [0.24, 0.052]], [0, 0.29, 0.69], 26);
  s.at([-0.26, 0.3, aft(0.3)], () => { s.lathe('turret', 'cast', [[0.085, -0.01], [0.082, 0.03], [0.07, 0.036], [0.03, 0.042], [0, 0.043]], [0, 0, 0], [Math.PI + 0.43, 0, 0], 18).rod('paint', [-0.05, 0.1, -0.0], [0.05, 0.1, -0.0], 0.014, 6); });
  s.both(() => {
    s.eye([0.4, roof - 0.01, 0.52], [0, 0.5, 0], 0.034, 0.012).eye([0.4, roof - 0.01, -0.56], [0, -0.6, 0], 0.034, 0.012);
    s.slab('paint', [0.565, 0.4, 0.42], [0.05, 0.12, 0.3], [0.5, 0.35, 0.42], 0.008);
    for (const i of [0, 1, 2]) s.at([0.655 - i * 0.018, 0.385 + i * 0.062, 0.52 - i * 0.083], [0.5 - i * 0.05, 0, -0.16 - i * 0.05], () => {
      s.lathe('turret', 'paint', [[0, -0.1], [0.045, -0.098], [0.049, -0.085], [0.049, 0.095], [0.053, 0.097], [0.053, 0.11], [0.042, 0.11], [0.041, 0.02]], [0, 0, 0], [-HALF, 0, 0], 16).lathe('turret', 'dark', [[0.042, 0.06], [0, 0.06]], [0, 0, 0], [-HALF, 0, 0], 12);
      s.block('paint', [-0.055, -0.03, 0], [0.06, 0.07, 0.03], 'YyZz');
    });
  });
  const c = crossBars(0.25);
  for (const k of [1, -1]) {
    const nrm: V3 = [k, 0, 0], u: V3 = [0, 0, -k];
    stamp(s, 'white', c.white, [k * 0.7, 0.27, 0.12], nrm, u, strip, 0.005);
    stamp(s, 'black', c.black, [k * 0.7, 0.27, 0.12], nrm, u, strip, 0.005);
    stamp(s, 'red', digits('1111', 0.23), [k * 0.68, 0.27, -0.32], nrm, u, strip, 0.005);
  }
}

function gun(s: Shop, muzzle: number): void {
  s.into('gun', () => {
    s.lathe('gun', 'cast', [[0.2, 0.04], [0.246, 0.055], [0.254, 0.1], [0.25, 0.15], [0.232, 0.21], [0.2, 0.275], [0.165, 0.335], [0.135, 0.39], [0.115, 0.45], [0.106, 0.52], [0.1, 0.7], [0.094, 0.712], [0.05, 0.714]], 32);
    s.slab('cast', [-0.26, 0, 0.13], [0.16, 0.21, 0.2], 0.025).lathe('gun', 'cast', [[0.05, 0.22], [0.046, 0.262], [0.026, 0.265]], [-0.26, 0.02, 0], 12);
    mg34Barrel(s, [-0.26, 0.02, 0.22], [0, 0, 1], 0.14);
    for (const x of [-0.3, -0.22]) s.bolt([x, -0.07, 0.23], [0, 0, 1], 0.012);
  });
  s.lathe('barrel', 'paint', [[0.056, 0.7], [0.056, 0.82], [0.044, 0.845], [0.035, muzzle - 0.34]], 20);
  brake(s, muzzle);
}

function brake(s: Shop, muzzle: number) {
  const a = muzzle - 0.34, box = (z0: number, z1: number, h: number): THREE.Vector2[] => [[z0, -h], [z1, -h], [z1, h], [z0, h]].map(([z, y]) => new THREE.Vector2(-(a + z!), y));
  const body = new THREE.Shape([[0, -0.044], [0.09, -0.047], [0.13, -0.064], [0.326, -0.064], [0.34, -0.052], [0.34, 0.052], [0.326, 0.064], [0.13, 0.064], [0.09, 0.047], [0, 0.044]].map(([z, y]) => new THREE.Vector2(-(a + z!), y)));
  body.holes.push(new THREE.Path(box(0.215, 0.312, 0.042)), new THREE.Path(box(0.14, 0.19, 0.038)));
  s.add('barrel', 'paint', new THREE.ExtrudeGeometry(body, { depth: 0.07, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.008, bevelSegments: 1 }), new THREE.Matrix4().makeRotationY(HALF).setPosition(-0.035, 0, 0));
  s.lathe('barrel', 'paint', [[0.036, a - 0.05], [0.05, a - 0.045], [0.052, a + 0.02], [0.044, a + 0.03]], 20).lathe('barrel', 'dark', [[0.026, muzzle + 0.006], [0, muzzle + 0.006]], 14);
  for (const z of [0.311, 0.189]) s.lathe('barrel', 'dark', [[0, a + z], [0.027, a + z]], 12);
}

function wheel({ r, w }: { r: number; w: number }) {
  const h = w / 2, rim = 0.292;
  return part((s) => {
    s.spin('rubber', [[rim, -h + 0.03], [rim + 0.05, -h], [r - 0.09, -h], [r - 0.035, -h + 0.022], [r - 0.018, -h + 0.045], [r - 0.018, h - 0.045], [r - 0.035, h - 0.022], [r - 0.09, h], [rim + 0.05, h], [rim + 0.005, h - 0.018]], 32);
    s.spokes(32, () => {
      for (const k of [1, -1]) s.at([0, 0, 0], [k > 0 ? 0 : Math.PI / 32, 0, 0], () => {
        s.block('rubber', [k * h * 0.46, r - 0.013, 0], [h * 0.8, 0.026, 0.055], k > 0 ? 'xYZz' : 'XYZz', { Y: 0.25 });
        s.block('rubber', [k * (h - 0.014), r - 0.05, 0], [0.04, 0.07, 0.042], k > 0 ? 'XYZz' : 'xYZz');
      });
    });
    s.spin('base', [[rim + 0.008, h - 0.02], [rim + 0.006, h], [rim - 0.008, h + 0.002], [rim - 0.012, h - 0.018]], 32).spin('base', [[rim - 0.01, h - 0.022], [0.262, h - 0.02], [0.257, h - 0.07]], 32);
    s.spin('dark', [[0.258, h - 0.07], [0.22, h - 0.07]], 26).spin('dark', [[0.13, h - 0.026], [0.115, h - 0.026]], 26);
    s.spin('base', [[0.244, h - 0.075], [0.24, h - 0.056], [0.215, h - 0.036], [0.145, h - 0.03], [0.14, h - 0.022], [0.128, h - 0.02], [0.122, h - 0.03]], 30).spin('base', [[0.121, h - 0.04], [0.119, h + 0.012], [0.108, h + 0.022], [0.046, h + 0.026], [0.042, h + 0.04], [0, h + 0.042]], 26);
    s.spin('dark', [[0, -h + 0.07], [rim * 0.8, -h + 0.06], [rim + 0.002, -h + 0.03]], 14);
    s.spokes(10, (i) => { s.bolt([h - 0.034, 0.178, 0], [1, 0, 0], i % 2 ? 0.014 : 0.021, 0.022, 'base'); });
    s.spokes(8, () => { s.stud([h + 0.022, 0.084, 0], [1, 0, 0], 0.012, 0.012, 'base'); });
    s.spokes(4, () => { for (const a of [-0.18, 0, 0.18]) s.at([0, 0, 0], [a, 0, 0], () => { s.at([h - 0.042, 0.226, 0], [0, 0, 0.65], () => { s.block('dark', [0, 0, 0], [0.006, 0.026, 0.045], 'X'); }); }); }, 0.6);
  });
}

export function buildPuma(def: GroundDef): VehicleModel {
  const s = new Shop();
  s.plates(def.plates);
  bow(s);
  superstructure(s);
  fenders(s);
  engineDeck(s);
  axles(s);
  s.into('turret', () => { turret(s); });
  gun(s, def.gun.barrelLength);
  return {
    groups: s.build(),
    stains: [[1, 1.25, -2.88, 0.3], [-1, 1.25, -2.88, 0.3], [0, 2.035, 3.84, 0.28], [0.2, 1.5, -1.9, -0.3]],
    running: { roadWheels: PUMA_AXLES.map((z) => ({ y: PUMA_WHEEL.r, z, r: PUMA_WHEEL.r })), wheelGeo: wheel(PUMA_WHEEL), steers: def.running.contactLength * 2 },
  };
}
