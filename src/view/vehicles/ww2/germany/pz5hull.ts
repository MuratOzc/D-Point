import * as THREE from 'three';
import type { V3 } from '../../../../core/types/ids.ts';
import { PZ5, PZ5_SKIRT, pz5Floor, pz5Glacis, pz5HalfW, pz5Rear, pz5SkirtTop } from '../../../../content/ww2/germany/panther.ts';
import type { Stain } from '../../kit.ts';
import { mg34Barrel } from '../german.ts';
import type { Shop } from '../shop.ts';
import { bucket } from '../stow.ts';
import { cast } from './pz5gear.ts';

const HALF = Math.PI / 2, WALL = -Math.PI / 3, REAR = -2.0944, C30 = Math.cos(Math.PI / 6);
export const GLACIS = Math.PI / 2 - (55 * Math.PI) / 180;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
export const slabOf = (pts: [number, number][], depth: number, holes: [number, number][][] = []): THREE.BufferGeometry => {
  const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(...p)));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(...p))));
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
};
export const rounded = (x0: number, x1: number, y0: number, y1: number, r: number, n = 3): [number, number][] => ([[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]] as const)
  .flatMap(([cx, cy, a]) => Array.from({ length: n + 1 }, (_, i): [number, number] => { const q = ((a + (90 * i) / n) * Math.PI) / 180; return [cx + Math.cos(q) * r, cy + Math.sin(q) * r]; }));
export const alongSide = new THREE.Matrix4().makeBasis(Z, X, Y), upright = new THREE.Matrix4().makeBasis(X, Z.clone().negate(), Y);
export const fromSide = (s: Shop, f: () => void): void => { s.at([PZ5.top, PZ5.deck, 0], [0, 0, WALL], f); };

export function bowGun(s: Shop, [x, y]: readonly [number, number]): void {
  const z = pz5Glacis(y);
  s.at([x, y, z], [GLACIS, 0, 0], () => { s.turn('cast', [[0.275, 0], [0.266, 0.026], [0.22, 0.07], [0.15, 0.108], [0.08, 0.122], [0, 0.125]], 30); });
  s.at([x, y + 0.03, z + 0.105], () => {
    s.slab('cast', [0, 0.056, 0], [0.2, 0.022, 0.15], 0.01).slab('cast', [0, -0.056, 0], [0.2, 0.022, 0.15], 0.01);
    for (const k of [1, -1]) s.slab('cast', [k * 0.1, 0, 0], [0.022, 0.13, 0.15], 0.01);
    s.slab('dark', [0, 0, 0.035], [0.18, 0.09, 0.04], 0).lathe('hull', 'cast', [[0.05, -0.02], [0.048, 0.04], [0.03, 0.055]], 12);
  });
  mg34Barrel(s, [x, y + 0.03, z + 0.14], [0, 0.03, 1], 0.24);
}

function nose(s: Shop) {
  const { nose: y, noseZ: z, tub, belly, floorF } = PZ5, low = pz5Glacis(2 * y - belly);
  for (const k of [1, -1]) s.path('weld', [[k * tub, y, z], [k * 0.58, y, z], [k * 0.575, y - 0.055, z - 0.075], [k * 0.31, y - 0.055, z - 0.075], [k * 0.305, y, z], [0, y, z]], 0.009, 4, 0, 1);
  s.both(() => {
    s.extrude('hull', 'paint', [[-pz5Glacis(1.45) + 0.05, 1.47], [-pz5Glacis(1.45) - 0.05, 1.47], [-z + 0.0, 1.17], [-z - 0.09, 1.13], [-z - 0.09, 0.94], [-z - 0.02, 0.92], [-low - 0.02, belly - 0.02], [-low + 0.12, belly - 0.05]], 0.06, [0.885, 0, 0], [0, HALF, 0], 0.006);
    s.lathe('hull', 'steel', [[0.045, -0.05], [0.045, 0.05], [0.03, 0.056], [0, 0.056]], [0.915, 1.06, z + 0.03], [0, HALF, 0], 12);
    s.path('steel', [[0.965, 1.06, z + 0.03], [0.97, 0.93, z + 0.075], [0.915, 0.86, z + 0.09], [0.86, 0.93, z + 0.075], [0.865, 1.06, z + 0.03]], 0.019, 6, 0.3, 3);
    s.spin('cast', [[0.36, 0], [0.35, 0.03], [0.24, 0.045], [0, 0.045]], 24, [0.92, 0.79, 2.73]);
    s.guard('paint', [[2.42, floorF + 0.045], [2.66, 1.455], [2.88, 1.395], [3.06, 1.29], [3.2, 1.19]], 0.93, 1.69, 0.036, 0.034);
    s.add('hull', 'paint', slabOf([[2.36, 1.43], [2.66, 1.44], [2.88, 1.38], [3.06, 1.275], [3.16, 1.19], [3.05, 1.08]], 0.034), new THREE.Matrix4().makeBasis(Z, Y, X.clone().negate()).setPosition(0.955, 0, 0));
    for (const x of [1.13, 1.33, 1.53]) s.path('paint', [[x, 1.468, 2.6], [x, 1.4, 2.89], [x, 1.296, 3.07], [x, 1.205, 3.2]], 0.009, 4, 0.4, 2);
    s.weld([tub, floorF, pz5Glacis(floorF)], [pz5HalfW(floorF), floorF, pz5Glacis(floorF)], 0.012);
    s.spin('rubber', [[0.1, 0.0], [0.1, 0.24], [0.08, 0.26], [0, 0.26]], 14, [PZ5.tub, 0.97, 2.27]);
  });
  s.at([1.22, 1.45, 2.62], () => {
    s.turn('cast', [[0.075, 0], [0.07, 0.025], [0.03, 0.04], [0.026, 0.13]], 12).lamp([0, 0.2, 0.03], 0.088);
    s.path('dark', [[0, 0.17, -0.06], [-0.08, 0.05, -0.08], [-0.2, 0.03, -0.1]], 0.009, 5);
  });
}

function sides(s: Shop) {
  const from = pz5Glacis(1.45), to = pz5Rear(1.5), { x: skirtX, tall, tilt, joints } = PZ5_SKIRT;
  const shelf = (z: number) => 1.462 + (from - z) * tilt;
  s.both(() => {
    const m = (from + to) / 2, y = shelf(m), x0 = pz5HalfW(y) - 0.02;
    s.slab('paint', [(x0 + 1.7) / 2, y, m], [1.7 - x0, 0.034, from - to], [tilt, 0, 0], 0);
    for (let i = 0; i + 1 < joints.length; i++) {
      const a = joints[i]!, b = joints[i + 1]!, mid = (a + b) / 2;
      s.slab('paint', [skirtX, pz5SkirtTop(mid) - tall / 2, mid], [0.034, tall, a - b - 0.016], [tilt, 0, 0], 0);
      for (const z of [a - 0.1, b + 0.1]) s.slab('paint', [1.675, shelf(z) - 0.045, z], [0.05, 0.075, 0.07], 0).slab('dark', [skirtX + 0.02, pz5SkirtTop(z) - 0.06, z], [0.012, 0.05, 0.03], 0);
    }
    const zf = pz5Glacis(PZ5.floorF), zr = pz5Rear(PZ5.floorR);
    s.weld([pz5HalfW(PZ5.deck), PZ5.deck, pz5Glacis(PZ5.deck)], [pz5HalfW(PZ5.floorF), PZ5.floorF, zf], 0.013);
    s.slab('dark', [PZ5.tub + 0.01, pz5Floor(-0.4) - 0.12, -0.4], [0.02, 0.05, 0.05]);
    s.block('paint', [(PZ5.tub + pz5HalfW(PZ5.floorR)) / 2, PZ5.floorR + 0.012, zr + 0.02], [pz5HalfW(PZ5.floorR) - PZ5.tub, 0.034, 0.05]);
    fromSide(s, () => {
      const rear = (d: number) => PZ5.rearZ + d * 0.5, foot = (PZ5.deck - PZ5.floorR) / C30;
      s.add('hull', 'zimm', slabOf([[rear(0) + 0.1, 0], [-3.44, 0], [-3.5, 0.025], [-3.525, 0.08], [-3.5, 0.12], [-3.455, 0.105], [-3.42, 0.125], [rear(0.2) - 0.09, 0.2], [rear(foot) - 0.075, foot], [rear(foot) + 0.1, foot]], 0.05), alongSide.clone().setPosition(0, -0.045, 0));
      s.path('weld', [[0.02, 0.004, rear(0)], [foot, 0.004, rear(foot)]], 0.01, 4, 0, 4);
    });
  });
}

function spares(s: Shop) {
  for (let c = 0; c < 3; c++) for (let r = 0; r < 2; r++) s.at([0.085 + r * 0.148, 0.045, -1.62 - c * 0.665], [0, HALF, 0], () => { cast(s, true); }, [0.96, 1, 1]);
  for (let c = 0; c < 6; c++) s.slab('paint', [0.03, 0.06, -1.46 - c * 0.333], [0.11, 0.02, 0.035], 0).slab('paint', [-0.01, 0.03, -1.46 - c * 0.333], [0.03, 0.06, 0.035], 0);
}
function stowage(s: Shop, tube: number) {
  fromSide(s, () => {
    s.at([0.14, 0.11, tube], () => {
      s.lathe('hull', 'paint', [[0, 0.97], [0.075, 0.97], [0.092, 0.95], [0.096, 0.93], [0.096, 0.88], [0.088, 0.87], [0.088, -0.87], [0.096, -0.88], [0.096, -0.96], [0.08, -0.96], [0.08, -0.93]].reverse() as [number, number][], 16);
      s.lathe('hull', 'dark', [[0.082, -0.93], [0, -0.93]].reverse() as [number, number][], 14);
      for (const z of [-0.6, 0.6]) s.slab('paint', [0.02, -0.06, z], [0.2, 0.1, 0.04]);
    });
    spares(s);
    s.at([0.2, 0.03, 1.32], () => { s.tool('axe', [0.06, 0.02, 0.05]).tool('shovel', [-0.09, 0.02, 0.02]).tool('sledge', [0.15, 0.02, 0.02]); });
  });
  s.at([0, 0, 0], [0, 0, 0], () => {
    fromSide(s, () => {
      spares(s);
      s.slab('paint', [0.17, 0.1, 0.37], [0.24, 0.19, 0.42], 0.012);
      for (const z of [0.22, 0.52]) s.slab('dark', [0.17, 0.105, z], [0.255, 0.2, 0.034]);
      s.tool('bar', [0.28, 0.03, -0.65]).tool('cutters', [0.1, 0.03, 1.4]).tool('axe', [0.2, 0.03, 1.4]);
      s.lathe('hull', 'base', [[0, -0.19], [0.05, -0.19], [0.058, -0.16], [0.058, 0.13], [0.03, 0.18], [0, 0.19]], [0.14, 0.07, -0.95], 12);
      s.cable([[0.02, 0.03, 1.75], [0.05, 0.03, 0.9], [0.03, 0.03, 0], [0.05, 0.03, -1.2]], 0.015);
    });
  }, [-1, 1, 1]);
}

function engineDeck(s: Shop) {
  const { deck } = PZ5;
  s.both(() => {
    for (const z of [-1.62, -3.0]) s.at([0.94, deck + 0.004, z], () => {
      s.louvres([0, 0.002, 0], 0.64, 0.27, 5, [0, 0, 0], 'paint', 0.35);
      for (const x of [-0.16, 0, 0.16]) s.block('paint', [x, 0.02, 0], [0.018, 0.012, 0.27], 'XxY');
    });
    s.at([0.92, deck, -2.33], () => {
      s.turn('cast', [[0.335, 0], [0.332, 0.045], [0.31, 0.055], [0.272, 0.052], [0.27, 0.01]], 30).turn('dark', [[0.27, 0.012], [0, 0.012]], 22);
      for (let i = -4; i <= 4; i++) { const w = 2 * Math.sqrt(0.27 ** 2 - (i * 0.058) ** 2); s.block('steel', [i * 0.058, 0.04, 0], [0.009, 0.009, w], 'XxY').block('steel', [0, 0.046, i * 0.058], [w, 0.009, 0.009], 'YZz'); }
      for (let i = 0; i < 8; i++) s.stud([Math.cos(i * 0.785) * 0.322, 0.05, Math.sin(i * 0.785) * 0.322], [0, 1, 0], 0.014, 0.012);
    });
    s.turn('cast', [[0.16, 0], [0.158, 0.016], [0.15, 0.022], [0, 0.026]], 20, [0.335, deck, -3.08]);
    s.bolts([0.565, deck, -1.8], [0.565, deck, -3.25], 8, [0, 1, 0], 0.012);
    s.weld([pz5HalfW(deck), deck, pz5Glacis(deck)], [pz5HalfW(deck), deck, PZ5.rearZ], 0.011);
  });
  s.add('hull', 'paint', slabOf(rounded(-0.38, 0.38, -2.68, -1.72, 0.09), 0.024), upright.clone().multiply(new THREE.Matrix4().makeScale(1, -1, 1)).setPosition(0, deck, 0));
  for (const x of [-0.18, 0.18]) s.turn('cast', [[0.17, 0.02], [0.17, 0.04], [0.155, 0.06], [0.06, 0.072], [0.055, 0.08], [0, 0.082]], 22, [x, deck, -2.27]).slab('cast', [x, deck + 0.072, -2.27], [0.02, 0.014, 0.28]);
  for (const z of [-1.93, -2.45]) s.slab('cast', [-0.4, deck + 0.02, z], [0.16, 0.04, 0.09], 0.012);
  s.handle([0.27, deck + 0.022, -2.6], [0.05, deck + 0.022, -2.6], [0, 1, 0], 0.035);
  s.turn('cast', [[0.13, 0], [0.128, 0.022], [0.11, 0.03], [0, 0.032]], 18, [0, deck, -2.87]);
  for (let i = 0; i < 6; i++) s.stud([Math.cos(i * 1.047) * 0.105, deck + 0.03, -2.87 + Math.sin(i * 1.047) * 0.105], [0, 1, 0]);
}

function flue(s: Shop, mat: 'rust' | 'paint', pts: V3[], r: number): Shop {
  const [a, b] = [pts.at(-2)!, pts.at(-1)!], q = (i: 0 | 1 | 2) => b[i] + (b[i] - a[i]) * 0.02;
  return s.path(mat, pts, r, 12, 0.4, 4).rod('dark', b, [q(0), q(1), q(2)], r * 1.02, 12);
}
const SHEAR = 0.42;
export interface Pipes { jackets: boolean }
function rear(s: Shop, { jackets }: Pipes) {
  s.at([0, 1.55, pz5Rear(1.55)], [REAR, 0, 0], () => {
    const at = (y: number) => (y - 1.55) / C30;
    s.both(() => {
      s.add('hull', 'paint', slabOf([[0.62, at(1.32)], [1.42, at(1.32)], [1.42, at(1.52)], [1.25, at(1.79)], [0.62, at(1.79)]], 0.29), upright.clone().setPosition(0, 0, 0).premultiply(new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, 0, 0.005, 0, SHEAR, 1, 0, 0, 0, 0, 1)).multiply(new THREE.Matrix4().makeScale(1, -1, 1)));
      for (const a of [0.55, -0.55]) s.slab('paint', [0.96, 0.3, at(1.54) + 0.3 * SHEAR], [0.66, 0.024, 0.034], [0, a, 0]);
      s.slab('paint', [0.94, 0.15, at(1.79) + 0.15 * SHEAR], [0.67, 0.034, 0.33], [Math.PI / 2 - Math.atan(SHEAR), 0, 0], 0.008);
      for (const x of [0.74, 1.14]) s.slab('dark', [x, 0.306, at(1.735) + 0.3 * SHEAR], [0.034, 0.016, 0.1]);
      s.weld([1.36, 0, at(1.76)], [1.58, 0, at(1.32)], 0.01);
      const box = at(1.33);
      if (jackets) {
        s.at([0.345, 0, box], () => {
          s.turn('cast', [[0.17, 0], [0.165, 0.03], [0.13, 0.034], [0.125, 0.12], [0.09, 0.18], [0, 0.19]], 20);
          s.lathe('hull', 'cast', [[0.125, -0.02], [0.12, 0.12], [0.085, 0.2]], [0, 0.09, 0], 16);
          for (let i = 0; i < 8; i++) s.stud([Math.cos(i * 0.785 + 0.39) * 0.15, 0.03, Math.sin(i * 0.785 + 0.39) * 0.15], [0, 1, 0], 0.016, 0.016);
        });
        s.lathe('hull', 'paint', [[0.095, at(1.42)], [0.1, at(1.44)], [0.1, at(1.85)], [0.092, at(1.86)], [0.05, at(1.84)]], [0.345, 0.12, 0], 16);
      } else {
        s.slab('cast', [0.345, 0.09, box], [0.3, 0.18, 0.28], 0.045);
        for (const [x, z] of [[0.17, 0.12], [0.17, -0.12], [0.52, 0.12], [0.52, -0.12]] as const) s.stud([x, 0.02, box + z], [0, 1, 0], 0.018, 0.02);
      }
      flue(s, 'rust', [[0.345, 0.12, at(1.36)], [0.345, 0.12, at(1.8)], [0.345, 0.17, at(1.92)], [0.345, 0.3, at(2.03)]], 0.055);
      s.at([0.66, 0, at(0.97)], () => { s.turn('cast', [[0.115, 0], [0.11, 0.022], [0, 0.026]], 16).stud([-0.13, 0.0, 0.0], [0, 1, 0], 0.03, 0.03).stud([0.13, 0, 0], [0, 1, 0], 0.03, 0.03); });
      s.turn('cast', [[0.075, 0], [0.07, 0.022], [0, 0.026]], 14, [0.42, 0, at(1.0)]);
    });
    if (jackets) for (const x of [0.2, 0.49]) flue(s, 'paint', [[x, 0.1, at(1.4)], [x, 0.1, at(1.82)], [x, 0.16, at(1.95)], [x, 0.28, at(2.05)]], 0.04).slab('paint', [x, 0.09, at(1.41)], [0.1, 0.1, 0.05], 0.01);
    s.at([0, 0, at(1.03)], () => {
      s.turn('cast', [[0.27, 0], [0.265, 0.03], [0.25, 0.034], [0, 0.036]], 28);
      for (let i = 0; i < 10; i++) s.bolt([Math.cos(i * 0.628) * 0.24, 0.032, Math.sin(i * 0.628) * 0.24], [0, 1, 0], 0.02, 0.02);
      for (const x of [-0.075, 0.075]) s.slab('cast', [x, 0.09, 0.03], [0.045, 0.13, 0.17], 0.014);
      s.rod('steel', [-0.13, 0.11, 0.05], [0.13, 0.11, 0.05], 0.018, 8);
    });
    s.at([0, 0.03, at(1.54)], () => { s.tool('jack', [0, 0, 0], [0, 0, 0], 0.95); });
    s.slab('paint', [0, 0.05, at(1.72)], [0.2, 0.09, 0.034], 0.006);
  });
  const { belly, floorR, tub } = PZ5, z = (y: number) => -pz5Rear(y);
  s.both(() => {
    s.extrude('hull', 'paint', [[z(floorR) - 0.15, floorR], [z(floorR) + 0.09, floorR], [z(floorR) + 0.13, floorR - 0.05], [z(floorR) + 0.13, 0.96], [z(0.88) + 0.05, 0.86], [z(belly) + 0.03, belly], [z(belly) - 0.15, belly]], 0.06, [tub - 0.035, 0, 0], [0, HALF, 0], 0.006);
    s.lathe('hull', 'steel', [[0.04, -0.05], [0.04, 0.05], [0, 0.056]], [tub, 1.06, -z(floorR) - 0.08], [0, HALF, 0], 12);
    s.path('steel', [[tub + 0.05, 1.06, -z(floorR) - 0.08], [tub + 0.05, 0.93, -z(floorR) - 0.1], [tub, 0.87, -z(floorR) - 0.1], [tub - 0.05, 0.93, -z(floorR) - 0.1], [tub - 0.05, 1.06, -z(floorR) - 0.08]], 0.018, 6, 0.3, 3);
  });
  bucket(s, [-0.68, 0.6, pz5Rear(0.75) - 0.16], [0, 0.4, 0], 'dark');
}

export const pantherStains: Stain[] = [[0.345, 1.98, -3.7, 0.4], [-0.345, 1.98, -3.7, 0.4], [-0.3, 1.82, -2.8, -0.3]];
export function pantherChassis(s: Shop, mg: readonly [number, number], tube: number, pipes: Pipes): void {
  nose(s);
  bowGun(s, mg);
  sides(s);
  stowage(s, tube);
  engineDeck(s);
  rear(s, pipes);
}
