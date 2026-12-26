import * as THREE from 'three';
import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { PUMA_AXLES, PUMA_BOXES, PUMA_BOX_LOW, PUMA_FENDER, PUMA_FENDER_LOW, PUMA_FENDER_X, PUMA_FRAMES, PUMA_TURRET, PUMA_WHEEL } from '../../../../content/ww2/germany/puma.ts';
import { ringOf } from '../../../../content/ww2/shape.ts';
import type { VehicleModel } from '../../kit.ts';
import { brake, mg34Barrel } from '../german.ts';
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

function visor(s: Shop, w: number, h: number) {
  s.slab('paint', [0, 0.008, 0], [w + 0.05, 0.016, h + 0.05], 0.005).slab('paint', [0, 0.024, 0], [w, 0.032, h], 0.012).block('dark', [0, 0.041, 0.01], [w * 0.62, 0.003, 0.016], 'Y').block('lens', [0, 0.0425, 0.01], [w * 0.5, 0.002, 0.007], 'Y');
  for (const x of [-0.32, 0.32]) s.rod('paint', [x * w - 0.03, 0.022, -h / 2 - 0.008], [x * w + 0.03, 0.022, -h / 2 - 0.008], 0.014, 6);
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
    s.slab('paint', [-0.27, 0.009, 0], [0.48, 0.018, 0.44], 0.007);
    for (const z of [-0.19, 0, 0.19]) for (const x of [-0.48, -0.06]) s.bolt([x, 0.018, z], [0, 1, 0], 0.012);
    s.block('paint', [0.3, 0.006, 0.12], [0.02, 0.012, 0.3], 'XxYZz').handle([0.12, 0.004, -0.06], [0.28, 0.004, -0.06], [0, 1, 0], 0.035);
  });
  const nz = nose, mid: V3 = [0, (top[1] + fold[1]) / 2, (top[2] + fold[2]) / 2];
  on(s, mid, nz, [0, -nz[2], nz[1]], () => {
    s.slab('white', [0, 0.006, -0.06], [0.52, 0.01, 0.11]);
    stamp(s, 'black', digits('1542940', 0.075), [0, 0.012, -0.06], [0, 1, 0], [1, 0, 0]);
    for (const x of [-0.42, 0.42]) s.slab('paint', [x, 0.014, 0.13], [0.16, 0.028, 0.07], 0.008).rod('paint', [x - 0.08, 0.02, 0.17], [x + 0.08, 0.02, 0.17], 0.016, 6);
  });
  const plate: V3 = [0.15, (g[1] + r[1]) / 2, (g[2] + r[2]) / 2], up: V3 = [0, r[1] - g[1], r[2] - g[2]];
  on(s, plate, [0, -up[2], up[1]], [0, -up[1], -up[2]], () => { visor(s, 0.4, 0.13); });
  s.both((k) => {
    s.weld(top, g, 0.011).weld(g, r, 0.011).weld(fold, F[1]![1], 0.011).weld(top, [fold[0], fold[1], fold[2] + 0.002], 0.011);
    s.path('paint', [[0, 0.87, 3.04], [0.98, 0.87, 3.04], [1.1, 0.87, 2.99], [1.13, 0.89, 2.86], [1.12, 0.93, 2.5]], 0.045, 10, 0.12, 3);
    s.slab('paint', [0.5, 0.88, 2.94], [0.07, 0.09, 0.2], 0.01).slab('paint', [1.0, 0.92, 2.7], [0.3, 0.012, 0.5], [0.12, 0, 0]);
    s.at([0.92, 1.0, 2.8], () => { s.rod('paint', [0, -0.09, -0.02], [0, -0.03, -0.02], 0.018, 7).lamp([0, 0.04, 0], 0.075, [0, 0, 0], 'paint', k < 0); });
    s.rod('steel', [1.13, 0.94, 2.62], [1.19, 1.62, 2.66], 0.007, 5).lathe('hull', 'white', [[0, -0.024], [0.017, -0.017], [0.024, 0], [0.017, 0.017], [0, 0.024]], [1.19, 1.64, 2.66], 8);
    s.shackle([0.34, 0.74, 2.76], [0.25, 0, 0], 0.95).slab('cast', [0.34, 0.75, 2.74], [0.11, 0.13, 0.05], [0.25, 0, 0]);
  });
}

function superstructure(s: Shop) {
  const roof = F[2][0][1], back = F[4][0], step = F[5][0];
  s.both(() => {
    s.weld(F[2][0], F[3][0], 0.01).weld(F[3][0], F[4][0], 0.01).weld(F[4][0], step, 0.01).weld(step, F[6][0], 0.01).weld(F[3][0], F[3][1], 0.012);
    onSide(s, 1.52, 0.52, () => { s.at([0, 0, 0], [0, -HALF, 0], () => { visor(s, 0.26, 0.1); }); });
    onSide(s, -0.06, 0.52, () => { s.at([0, 0, 0], [0, -HALF, 0], () => { visor(s, 0.26, 0.1); }); });
    for (const z of [1.72, 0.66, -0.3]) s.eye([edge(0, z)[0] - 0.05, roof - 0.004, z], [0, 0, 0], 0.03, 0.01);
  });
  s.weld([-back[0], roof, back[2]], [back[0], roof, back[2]], 0.01).weld([-step[0], step[1], step[2]], step, 0.009);
  on(s, [-0.3, (back[1] + step[1]) / 2, (back[2] + step[2]) / 2], [0, step[2] - back[2], 0].map((_, i) => [0, back[2] - step[2], -(back[1] - step[1])][i]) as unknown as V3, [0, step[1] - back[1], step[2] - back[2]], () => { visor(s, 0.36, 0.11); });
}

function fenders(s: Shop) {
  const inner = (z: number) => (z > -0.44 ? edge(1, Math.min(z, 2.5))[0] : edge(1, z)[0] - 0.1) - 0.03;
  s.both((k) => {
    PUMA_FENDER.slice(1).forEach(([z1, y1], i) => { const [z0, y0] = PUMA_FENDER[i]; s.leaf('paint', [[inner(z0), y0, z0], [X, y0, z0], [X, y1, z1], [inner(z1), y1, z1]], 0.006, 0.014); });
    const under = PUMA_BOXES.map((b): [number, number][] => [[b.top[0], LOW], [b.low[0], PUMA_BOX_LOW], [b.low[1], PUMA_BOX_LOW], [b.top[1], LOW]]), top = (from: number, to: number): [number, number][] => PUMA_FENDER.filter((p) => p[0] <= from + 1e-6 && p[0] >= to - 1e-6).reverse();
    const wall = (zy: [number, number][]): void => { s.leaf('paint', zy.map(([z, y]): V3 => [X, y, z]), 0.006, 0.016); };
    wall([[2.62, 0.93], [2.56, 0.93], [2.19, LOW], ...under[0]!, [-0.44, LOW], ...top(2.62, -0.44)]);
    wall([[-0.446, LOW], ...under[1]!, [-2.42, LOW], [-2.42, 1.13], ...top(-1, -2.24), [-0.446, 1.404]]);
    for (const u of under) {
      s.extrude('hull', 'paint', u.map(([z, y]): [number, number] => [-z, y]).reverse(), 0.3, [X - 0.312, 0, 0], [0, HALF, 0], 0.004);
      const m = (u[1]![0] + u[2]![0]) / 2;
      s.rod('paint', [X + 0.006, PUMA_BOX_LOW + 0.012, m - 0.11], [X + 0.006, PUMA_BOX_LOW + 0.012, m + 0.11], 0.012, 6);
    }
    s.block('paint', [X - 0.15, LOW + 0.004, -0.0], [0.3, 0.008, 1.9], 'yY');
    const door = (z0: number, z1: number, y0: number, y1: number, lock: number) => {
      s.slab('paint', [X + 0.005, (y0 + y1) / 2, (z0 + z1) / 2], [0.01, y1 - y0, z0 - z1], 0.004).rod('paint', [X + 0.012, y0 + 0.012, z1 + 0.03], [X + 0.012, y0 + 0.012, z0 - 0.03], 0.011, 6);
      s.slab('paint', [X + 0.014, y1 - 0.075, lock], [0.016, 0.115, 0.13], 0.005).block('dark', [X + 0.024, y1 - 0.08, lock], [0.01, 0.05, 0.035], 'XYZz').rod('steel', [X + 0.026, y1 - 0.045, lock - 0.018], [X + 0.026, y1 - 0.045, lock + 0.018], 0.006, 5);
    };
    door(0.89, 0.44, 1.175, 1.43, 0.66);
    door(0.4, -0.4, 1.175, 1.36, 0.27);
    for (const [z, y] of [[1.05, 1.33], [-1.15, 1.16]] as const) s.slab('paint', [X + 0.01, y, z], [0.02, 0.12, 0.13], 0.005).block('dark', [X + 0.024, y - 0.01, z], [0.01, 0.05, 0.035], 'XYZz');
    for (let i = 0; i < 5; i++) s.stud([X + 0.001, 1.1 + i * 0.065, -0.42], [1, 0, 0], 0.012, 0.008);
    s.weld([edge(1, 1.7)[0], fenderAt(1.7) + 0.004, 1.7], [edge(1, 0.74)[0], fenderAt(0.74) + 0.004, 0.74], 0.009).weld([edge(1, 0.7)[0], fenderAt(0.7) + 0.004, 0.7], [edge(1, -0.4)[0], fenderAt(-0.4) + 0.004, -0.4], 0.009);
    s.extrude('hull', 'rust', [[2.3, 1.13], [2.38, 1.24], [2.5, 1.272], [2.62, 1.235], [2.7, 1.13], [2.71, 1.0], [2.66, 0.88]].reverse() as [number, number][], 0.36, [0.77, 0, 0], [0, HALF, 0], 0.012);
    for (const x of [0.83, 1.07]) s.path('paint', [[x, 1.11, -2.29], [x, 1.255, -2.38], [x, 1.29, -2.5], [x, 1.25, -2.63], [x, 1.13, -2.72], [x, 0.99, -2.73]], 0.013, 5, 0.2, 2);
    s.path('rust', [[0.88, 1.26, -2.48], [0.88, 1.4, -2.46], [0.8, 1.45, -2.43], [0.52, 1.43, -2.4]], 0.05, 9, 0.35, 3);
    s.path('rust', [[0.95, 1.14, -2.7], [0.95, 1.17, -2.79], [0.97, 1.21, -2.86]], 0.036, 9, 0.3, 3).lathe('hull', 'dark', [[0.03, 0], [0, 0.001]], [0.972, 1.213, -2.866], [Math.PI + 0.55, 0, 0], 9);
    s.rod('steel', [1.13, 1.12, -2.42], [1.18, 1.62, -2.42], 0.007, 5).slab('rubber', [0.97, 0.8, -2.68], [0.32, 0.14, 0.012], [-0.15, 0, 0]);
    lying(s, [0.95, fenderAt(2.36) + 0.008, 2.36], fenderTilt(2.36));
    lying(s, [0.965, fenderAt(1.86) + 0.012, 1.88], fenderTilt(1.9));
    if (k > 0) {
      lying(s, [0.955, fenderAt(-1.46) + 0.01, -1.46], fenderTilt(-1.46));
      lying(s, [0.945, fenderAt(-1.98) + 0.01, -1.98], fenderTilt(-1.98));
      s.at([1.04, fenderAt(1.18) + 0.07, 1.18], [fenderTilt(1.18), 0, 0], () => { s.lathe('hull', 'red', [[0, -0.2], [0.05, -0.19], [0.058, -0.15], [0.058, 0.13], [0.03, 0.18], [0, 0.18]], 10).rod('dark', [0, 0, 0.17], [0.03, 0.03, 0.23], 0.013, 6); clip(s, [0, -0.06, -0.06], [0, 0, 0], 0.11); });
      s.at([1.06, fenderAt(0.1) + 0.035, 0.12], [fenderTilt(0.1), -0.04, 0], () => { s.rod('wood', [0, 0, 0.5], [0, 0, -0.38], 0.018, 7).slab('steel', [-0.03, 0, -0.42], [0.18, 0.03, 0.08]); clip(s, [0, -0.03, 0.25]); clip(s, [0, -0.03, -0.2]); });
    } else {
      s.at([1.05, fenderAt(0.12) + 0.035, 0.12], [fenderTilt(0.1), Math.PI, 0], () => { s.tool('shovel', [0, 0, 0]); });
      s.at([1.03, fenderAt(1.12) + 0.025, 1.12], [fenderTilt(1.12), 0, 0], () => { s.tool('jack', [0, 0, 0], [0, 0, 0], 0.85); });
      s.at([1.0, fenderAt(-1.35) + 0.03, -1.35], [fenderTilt(-1.35), 0, 0], () => {
        for (const x of [-0.1, -0.04, 0.02]) s.rod('wood', [x, 0.012, 0.75], [x, 0.012, -0.75], 0.017, 6).rod('steel', [x, 0.012, 0.75], [x, 0.012, 0.8], 0.02, 6);
        clip(s, [-0.04, -0.02, 0.45], [0, 0, 0], 0.17); clip(s, [-0.04, -0.02, -0.45], [0, 0, 0], 0.17);
        s.cable([[0.09, 0.02, 0.6], [0.1, 0.02, 0.2], [0.08, 0.02, -0.3], [0.09, 0.02, -0.72]], 0.012);
      });
    }
  });
}

function engineDeck(s: Shop) {
  const local = (z: number, f: () => void) => { s.at([0, deckAt(z), z], [-FALL, 0, 0], f); };
  local(-1.2, () => { s.both(() => { s.louvres([0.29, 0.012, 0], 0.54, 0.37, 7, [0, 0, 0], 'paint', 0.55).handle([0.06, 0.03, -0.08], [0.06, 0.03, 0.08], [0, 1, 0], 0.03); }); });
  local(-1.92, () => {
    s.louvres([0, 0.012, 0], 0.4, 0.95, 13, [0, 0, 0], 'paint', 0.55);
    s.both(() => {
      s.leaf('paint', [[0.25, 0.016, 0.46], [0.56, 0.016, 0.46], [0.46, 0.016, -0.46], [0.25, 0.016, -0.46]], 0.016, 0.02);
      for (const z of [-0.25, 0.2]) s.rod('paint', [0.25, 0.022, z - 0.05], [0.25, 0.022, z + 0.05], 0.018, 7);
      s.handle([0.42, 0.016, -0.08], [0.42, 0.016, 0.08], [0, 1, 0], 0.035);
      for (const z of [-0.4, 0, 0.4]) s.bolt([0.5 + z * 0.09, 0.016, z], [0, 1, 0], 0.013);
    });
  });
  s.turn('cast', [[0.1, 0], [0.096, 0.02], [0.08, 0.028], [0, 0.03]], 20, [0, deckAt(-0.76), -0.76]).slab('paint', [0, deckAt(-0.76) + 0.034, -0.76], [0.13, 0.014, 0.022]);
  s.weld([-0.66, deckAt(-0.94) + 0.001, -0.94], [0.66, deckAt(-0.94) + 0.001, -0.94], 0.008);
  rolled(s, [0, deckAt(-0.62) + 0.075, -0.58], 1.02, 0.08, [0, 0, 0], 'tarp', 2);
  s.both(() => { s.eye([0.55, deckAt(-0.72), -0.72], [0, 0.2, 0], 0.03, 0.01).eye([0.44, deckAt(-2.5), -2.5], [0, 0.2, 0], 0.03, 0.01); });

  const [top, fold] = F[6], slope: V3 = [0, top[2] - fold[2], -(top[1] - fold[1])], down: V3 = [0, fold[1] - top[1], fold[2] - top[2]];
  on(s, [0, (top[1] + fold[1]) / 2, (top[2] + fold[2]) / 2], slope, down, () => {
    s.slab('paint', [0, 0.012, 0.01], [0.92, 0.024, 0.42], 0.01).slab('white', [0, 0.03, -0.02], [0.5, 0.01, 0.1]);
    stamp(s, 'black', digits('1542940', 0.072), [0, 0.0355, -0.02], [0, 1, 0], [1, 0, 0]);
    s.both(() => { s.handle([0.2, 0.024, -0.15], [0.34, 0.024, -0.15], [0, 1, 0], 0.035).rod('paint', [0.26, 0.026, -0.21], [0.38, 0.026, -0.21], 0.018, 7); for (const z of [-0.12, 0.05, 0.18]) s.bolt([0.42, 0.024, z], [0, 1, 0], 0.012); });
  });
  s.both((k) => {
    s.weld(top, [fold[0], fold[1], fold[2] - 0.003], 0.011);
    s.shackle([0.42, 0.88, -2.82], [0, Math.PI, 0], 0.95).slab('cast', [0.42, 0.89, -2.8], [0.12, 0.15, 0.06]);
    s.at([0.62, 1.08, -2.84], [0, Math.PI, 0], () => { s.slab('base', [0, 0, 0], [0.13, 0.07, 0.05], 0.01).slab('redlamp', [k * 0.02, 0, 0.026], [0.07, 0.035, 0.006]); });
  });
  s.weld([-fold[0], fold[1], fold[2] - 0.003], [fold[0], fold[1], fold[2] - 0.003], 0.012).weld([-top[0], top[1], top[2]], top, 0.01);
  s.slab('cast', [0, 0.84, -2.82], [0.2, 0.14, 0.09], 0.015).path('steel', [[0, 0.85, -2.85], [0, 0.83, -2.96], [0, 0.89, -3.0], [0, 0.94, -2.95]], 0.022, 7, 0.4, 3);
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
  s.lathe('turret', 'dark', [[0.262, 0.0], [0.262, 0.05], [0.24, 0.052]], [0, 0.25, 0.69], 26);
  s.at([-0.26, 0.3, aft(0.3)], () => { s.lathe('turret', 'cast', [[0.085, -0.01], [0.082, 0.03], [0.07, 0.036], [0.03, 0.042], [0, 0.043]], [0, 0, 0], [Math.PI + 0.43, 0, 0], 18).rod('paint', [-0.05, 0.1, -0.0], [0.05, 0.1, -0.0], 0.014, 6); });
  s.both(() => {
    s.eye([0.4, roof - 0.01, 0.52], [0, 0.5, 0], 0.034, 0.012).eye([0.4, roof - 0.01, -0.56], [0, -0.6, 0], 0.034, 0.012);
    s.at([0.6, 0.3, 0.42], [0, 0.5, 0], () => {
      s.slab('paint', [0.0, 0.02, -0.02], [0.03, 0.3, 0.09], [0, 0, 0.42], 0.006);
      for (const i of [0, 1, 2]) s.at([0.1 - i * 0.05, -0.08 + i * 0.115, 0.03 - i * 0.035], [-0.72, 0, 0], () => {
        s.lathe('turret', 'paint', [[0, -0.09], [0.04, -0.088], [0.043, -0.07], [0.043, 0.1], [0.047, 0.102], [0.047, 0.115], [0.037, 0.115], [0.036, 0.03]], 13).lathe('turret', 'dark', [[0.037, 0.05], [0, 0.05]], 10);
        s.block('paint', [-0.045, 0, -0.02], [0.05, 0.03, 0.06], 'YyZz');
      });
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
  s.lathe('barrel', 'paint', [[0.056, 0.7], [0.056, 0.82], [0.044, 0.845], [0.035, muzzle - 0.27], [0.035, muzzle - 0.22]], 20);
  brake(s, muzzle, 0.05, 0.026, 0.25);
}

function wheel({ r, w }: { r: number; w: number }) {
  const h = w / 2, rim = 0.3;
  return part((s) => {
    s.spin('rubber', [[rim, -h + 0.03], [rim + 0.05, -h], [r - 0.09, -h], [r - 0.035, -h + 0.022], [r - 0.018, -h + 0.045], [r - 0.018, h - 0.045], [r - 0.035, h - 0.022], [r - 0.09, h], [rim + 0.05, h], [rim + 0.005, h - 0.018]], 32);
    s.spokes(32, () => {
      for (const k of [1, -1]) s.at([0, 0, 0], [k > 0 ? 0 : Math.PI / 32, 0, 0], () => {
        s.block('rubber', [k * h * 0.46, r - 0.013, 0], [h * 0.8, 0.026, 0.055], k > 0 ? 'xYZz' : 'XYZz', { Y: 0.25 });
        s.block('rubber', [k * (h - 0.014), r - 0.05, 0], [0.04, 0.07, 0.042], k > 0 ? 'XYZz' : 'xYZz');
      });
    });
    s.spin('base', [[rim + 0.006, h - 0.02], [rim + 0.002, h - 0.004], [rim - 0.014, h - 0.002], [rim - 0.022, h - 0.05], [0.235, h - 0.075], [0.2, h - 0.072], [0.17, h - 0.045], [0.125, h - 0.04], [0.118, h - 0.006], [0.07, h + 0.004], [0.062, h + 0.022], [0, h + 0.026]], 26);
    s.spin('dark', [[0, -h + 0.07], [rim * 0.8, -h + 0.06], [rim + 0.002, -h + 0.03]], 14);
    s.spokes(8, () => { s.stud([h - 0.075, 0.25, 0], [1, 0, 0], 0.017, 0.02, 'base'); });
    s.spokes(10, () => { s.stud([h - 0.004, 0.094, 0], [1, 0, 0], 0.011, 0.014, 'steel'); });
    s.spokes(4, () => { s.block('dark', [h - 0.0715, 0.214, 0], [0.004, 0.026, 0.06], 'X'); }, 0.39);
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
    stains: [[0.96, 1.15, -2.8, 0.36], [-0.96, 1.15, -2.8, 0.36], [0, 1.995, 3.84, 0.28], [0.2, 1.5, -1.9, -0.3]],
    running: { roadWheels: PUMA_AXLES.map((z) => ({ y: PUMA_WHEEL.r, z, r: PUMA_WHEEL.r })), wheelGeo: wheel(PUMA_WHEEL), steers: def.running.contactLength * 2 },
  };
}
