import type { ArmorPlate } from '../../../../core/types/armour.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import type { GroundDef } from '../../../../core/types/vehicles.ts';
import { shift } from '../../../../content/modern/build.ts';
import { T80_CAGE, T80_CAST, T80_LIP, T80_SKIRT } from '../../../../content/modern/russia/t80bvm.ts';
import type { VehicleModel } from '../../kit.ts';
import { model, opened, type Detailer } from '../detail.ts';
import { headlamp, hatch, hinge, launchers, scope, towRope } from '../fittings.ts';
import { gear80 } from './gear.ts';
import { lipguard, screen } from './hull72.ts';
import { barrel2a46, facets, gloomLamp, line3, rack, sawSkirt, stepMast, whip } from './parts.ts';
import { castDome, drawWedges } from './shared.ts';
import { nsvt, ringCage, rowBox, sleeve, sosnaShut } from './t72turret.ts';

type Plates = ReadonlyMap<string, ArmorPlate>;
const Q = Math.PI / 2, UP: V3 = [0, 1, 0], TOP = 1.36, TILT = Math.hypot(0.48, 1.14);
const up = (t: number, x: number, h: number): V3 => [x, 0.88 + 0.48 * t + (1.14 / TILT) * h, 3.2 - 1.14 * t + (0.48 / TILT) * h];

function front(d: Detailer, of: Plates) {
  for (let i = 0; i < 5; i++) { const p = of.get(`era_glacis_${i}`)!; d.era(p.id, () => { d.bricks(shift(p.verts, -0.078), i < 3 ? 2 : 1, 1, 0.078, { ch: i < 3 ? 0.006 : 0.016, gap: 0.004 }); }); }
  for (const [a, b] of [[-0.56, -0.285], [-0.275, -0.005], [0.005, 0.275], [0.285, 0.56]] as const) for (let i = 0; i < 4; i++) {
    const t = 0.605 + i * 0.07;
    d.slab('paint', [up(t, a, 0), up(t, b, 0), up(t + 0.06, b, 0), up(t + 0.06, a, 0)], 0.035 + (i % 2) * 0.014, 0.005);
  }
  d.bb('paint', [0, 0.9, 3.235], [1.84, 0.1, 0.05], [-0.4, 0, 0], 0.01);
  for (let i = 0; i < 6; i++) d.stand([-0.78 + i * 0.312, 0.915, 3.262], [0, 0.39, 0.92], () => { d.turned('paint', [[0.045, 0], [0.045, 0.01], [0.03, 0.014], [0, 0.016]], [0, 0, 0], [-Q, 0, 0], 12); }, UP);
  d.wire('paint', [[-0.03, 0.92, 3.26], [-0.03, 0.96, 3.3], [0.03, 0.96, 3.3], [0.03, 0.92, 3.26]], 0.012, 5);
  d.both(() => {
    facets(d, [[[0, 0.86, 3.2], [0.95, 0.86, 3.2]], [[0, 0.87, 3.3], [0.96, 0.87, 3.3]], [[0, 0.83, 3.38], [0.97, 0.835, 3.37]]]);
    facets(d, [[[0.008, 0.78, 3.2], [1.0, 0.78, 3.2]], [[0.008, 0.55, 3.14], [1.02, 0.56, 3.13]], [[0.008, 0.31, 3.02], [1.03, 0.33, 3.01]]]);
    d.bar('paint', [0.02, 0.77, 3.22], [1.0, 0.77, 3.22], 0.02, 0.07).bolts([0.1, 0.8, 3.22], [0.92, 0.8, 3.22], 5, 0.013);
    for (const x of [0.15, 0.5, 0.85]) d.bar('paint', [x, 0.8, 3.02], [x, 0.79, 3.2], 0.05, 0.03);
    gloomLamp(d, [0.92, 1.38, 1.86], 0.03, true);
  });
  gloomLamp(d, [-0.77, 1.16, 2.93], 0.095, true); gloomLamp(d, [0.77, 1.16, 2.93], 0.095, false);
  lipguard(d);
}
function deck(d: Detailer) {
  d.both(() => {
    d.block('paint', [1.425, 1.08, -0.62], [0.68, 0.32, 5.14], { ch: 0.03 });
    for (const [z, l] of [[1.45, 0.86], [0.52, 0.9], [-0.42, 0.9], [-1.36, 0.9]] as const) {
      d.bricks([[1.13, 1.398, z + l / 2], [1.72, 1.398, z + l / 2], [1.72, 1.398, z - l / 2], [1.13, 1.398, z - l / 2]], 2, 3, 0.045, { ch: 0.008, gap: 0.02 });
      d.bar('dark', [1.12, 1.45, z], [1.73, 1.45, z], 0.035, 0.01);
    }
    d.well([0.52, TOP, -2.85], 0.8, 0.54, 8, { ribs: 2, depth: 0.16, tilt: Math.PI - 1.1, slat: 0.06 });
    d.cover([0.5, TOP, -2.12], 0.86, 0.72).handle([0.5, TOP + 0.016, -1.9], 0.16, 0.035);
    hinge(d, [0.5, TOP + 0.014, -2.52], 0.24);
  });
  d.well([0, TOP, -1.6], 1.24, 0.3, 5, { ribs: 5, depth: 0.14, tilt: Math.PI - 1.0, slat: 0.06 });
  hatch(d, [0, TOP - 0.005, 1.72], 0.24, { h: 0.03, hinge: Q });
  for (const [x, a] of [[-0.24, -0.35], [0, 0], [0.24, 0.35]] as const) scope(d, [x, TOP - 0.075, 2.08 - Math.abs(x) * 0.15], a, 0.2, 0.085);
  towRope(d, [[-0.95, TOP + 0.02, -1.32], [-0.4, TOP + 0.02, -1.36], [0.35, TOP + 0.02, -1.36], [0.95, TOP + 0.02, -1.32]], 0.016);
}
function rear(d: Detailer, of: Plates) {
  for (const s of ['l', 'r']) for (const id of ['skirt_front', 'skirt']) d.slab('paint', of.get(`${id}_${s}`)!.verts, 0.034, 0);
  sawSkirt(d, of, { x: 1.78, joints: T80_SKIRT, seam: 1.09, hem: 0.72, tip: 0.4, notch: 0.5, slots: true });
  screen(d, of, 'slat_hull', [-1.36, -1.7, -2.12]); screen(d, of, 'slat_low', [-2.65, -3.13]);
  d.both(() => {
    facets(d, [[[1.09, 1.5, -3.18], [1.795, 1.5, -3.18]], [[1.09, 1.42, -3.36], [1.795, 1.42, -3.36]], [[1.2, 1.1, -3.4], [1.795, 1.1, -3.4]], [[1.3, 0.76, -3.36], [1.795, 0.76, -3.36]]]);
    facets(d, [[[1.795, 1.5, -3.18], [1.795, 1.42, -3.36], [1.795, 1.1, -3.4]], [[1.795, 1.02, -3.24], [1.795, 0.9, -3.3], [1.795, 0.76, -3.36]]]);
    d.block('paint', [1.425, 1.36, -2.86], [0.72, 0.14, 0.72], { ch: 0.02 });
    d.bb('paint', [1.8, 1.42, -2.55], [0.04, 0.05, 0.16], 0.008);
    for (const x of [0.42, 1.12]) {
      d.prism('paint', [[-3.3, 1.42], [-3.3, 1.18], [-3.5, 1.2], [-3.84, 1.36], [-3.84, 1.46], [-3.74, 1.42], [-3.62, 1.35], [-3.5, 1.35], [-3.4, 1.4]], x, 0.05, 0.008);
      d.bar('paint', [x, 1.02, -3.34], [x, 1.18, -3.9], 0.05, 0.04).bar('paint', [x, 0.98, -3.34], [x, 0.9, -3.86], 0.045, 0.035);
    }
    for (const x of [0.8, 0.95]) d.bb('paint', [x, 1.02, -3.4], [0.05, 0.26, 0.16], 0.012);
    d.bb('paint', [0.72, 0.68, -3.26], [0.1, 0.22, 0.16], 0.02).rod('steel', [0.64, 0.66, -3.32], [0.8, 0.66, -3.32], 0.03, 8);
    d.rod('paint', [1.55, 1.36, -3.36], [1.55, 1.36, -3.44], 0.04, 10).rod('redlamp', [1.55, 1.36, -3.44], [1.55, 1.36, -3.45], 0.032, 10);
  });
  d.bb('paint', [0, 1.14, -3.42], [0.74, 0.34, 0.16], 0.014).stand([0, 1.14, -3.502], [0, 0, -1], () => { d.well([0, 0, 0], 0.64, 0.26, 5, { depth: 0.004, tilt: 0.8, floor: 'black', slat: 0.05, mat: 'dark', ribs: 4 }); }, UP);
  d.turned('base', [[0, -1.7], [0.106, -1.7], [0.112, -0.9], [0.104, 0.1], [0.112, 0.8], [0.106, 1.7], [0, 1.7]], [0, 0.96, -3.6], [0, Q, 0], 14);
  for (const x of [-1.0, 1.0]) d.turned('dark', [[0.112, -0.02], [0.12, -0.02], [0.12, 0.02], [0.112, 0.02]], [x, 0.96, -3.6], [0, Q, 0], 14);
  rack(d, -3.95, 1.43, 1.13, 1.5, 0, 4, 5); rack(d, -3.92, 1.43, 0.8, 1.08, 0.12, 4, 4);
}
function brim(d: Detailer, of: Plates) {
  for (const s of ['l', 'r'] as const) {
    drawWedges(d, of, s, 4, true);
    const k = s === 'l' ? 1 : -1, [a, b] = T80_LIP.map((v): V3 => [v[0] * k, v[1], v[2]]) as [V3, V3];
    for (let i = 0; i < 4; i++) {
      const [p, q] = [line3(a, b, (i + 0.02) / 4), line3(a, b, (i + 0.98) / 4)], out: V3 = [k * 0.71, 0, 0.704];
      d.bar('paint', p, q, 0.03, 0.05);
      for (const t of [0.1, 0.9]) { const c = line3(p, q, t); d.stand([c[0] + out[0] * 0.015, c[1], c[2] + out[2] * 0.015], out, () => { d.nut([0, 0, 0], 0.017, 0.02); }, UP); }
      const h = line3(p, q, 0.5); d.wire('paint', [[h[0] + out[2] * 0.06, h[1] + 0.02, h[2] - k * out[0] * 0.06], [h[0], h[1] + 0.07, h[2]], [h[0] - out[2] * 0.06, h[1] + 0.02, h[2] + k * out[0] * 0.06]], 0.009, 5, 1);
    }
    for (let i = 0; i < 5; i++) rowBox(d, of.get(`era_side_${i}_${s}`)!, k as 1 | -1);
  }
  d.both(() => {
    for (const z of [-0.2, -0.5, -0.9, -1.3]) d.bar('paint', [0.95, 0.5, z], [1.6 + (z + 0.2) * 0.42, 0.5, z], 0.05, 0.05);
    for (const [x, z] of [[1.42, 0.24], [1.14, 0.52], [0.86, 0.8]] as const) d.bar('paint', [x * 0.76, 0.42, z * 0.76], [x, 0.42, z], 0.04, 0.18);
    launchers(d, [1.4, 0.64, -0.1], 0.6, [[-0.065, 0, 0], [0.065, 0, 0]], { r: 0.05, len: 0.2, pitch: 0.4, cap: 'black' });
  });
}
function turret(d: Detailer, of: Plates) {
  d.on('turret');
  castDome(d, T80_CAST);
  brim(d, of);
  d.place([0.49, 0.42, 1.3], [0.12, 0.08, 0], () => { d.bb('paint', [0, 0, 0], [0.33, 0.32, 0.3], 0.02); for (const x of [-0.12, 0.12]) d.nut([x, 0.16, 0.08], 0.016); });
  d.bb('cast', [0.5, 0.36, 0.98], [0.2, 0.2, 0.5], 0.02);
  d.bricks([[-0.42, 0.72, 0.36], [0.42, 0.72, 0.36], [0.42, 0.775, 0.02], [-0.42, 0.775, 0.02]], 5, 2, 0.05, { ch: 0.01, gap: 0.014 });
  d.bricks([[-0.16, 0.76, 0], [0.4, 0.76, 0], [0.4, 0.76, -0.42], [-0.16, 0.76, -0.42]], 3, 2, 0.045, { ch: 0.01, gap: 0.014 });
  sosnaShut(d, [0.65, 0.73, -0.26], 0.37);
  d.block('paint', [0.37, 0.76, -0.08], [0.16, 0.14, 0.22], { ch: 0.014 });
  headlamp(d, [1.03, 0.95, -0.12], 0.08); d.rod('paint', [1.03, 0.72, -0.16], [1.03, 0.88, -0.16], 0.02, 8);
  hatch(d, [0.56, 0.735, -0.78], 0.24, { h: 0.045 });
  d.vase('paint', [[0.5, -0.12], [0.48, 0], [0.42, 0.03], [0, 0.031]], [-0.61, 0.76, -0.52], 28);
  nsvt(d, [-0.61, 0.8, -0.52]);
  d.place([-0.88, 1.02, -0.24], () => { d.block('paint', [0, 0, 0], [0.2, 0.33, 0.36], { ch: 0.014 }); for (let i = 0; i < 5; i++) d.bx('paint', [0, 0.06 + i * 0.05, 0.182], [0.16, 0.014, 0.012]); });
  d.wire('paint', [[-0.2, 0.7, -1.1], [-0.3, 0.86, -1.22], [-0.52, 1.1, -1.36], [-0.54, 1.27, -1.4]], 0.024, 7).wire('paint', [[-0.72, 0.68, -1.0], [-0.72, 0.9, -1.2], [-0.6, 1.12, -1.38], [-0.54, 1.27, -1.4]], 0.024, 7);
  for (const y of [1.3, 1.37]) for (const z of [-1.5, -1.4, -1.3]) d.turned('paint', [[0, -0.14], [0.034, -0.14], [0.034, -0.05], [0.04, -0.045], [0.04, 0.045], [0.034, 0.05], [0.034, 0.14], [0, 0.14]], [-0.54, y, z], [0, Q, 0], 10);
  const plan: [number, number][] = [[1.0, -1.3], [0.96, -1.9], [0.62, -2.44], [-0.8, -2.44], [-1.0, -1.9], [-0.98, -1.3]], ring = (y: number, k: number): V3[] => plan.map(([x, z]) => [x * k, y, -1.7 + (z + 1.7) * k]);
  facets(d, [ring(0.18, 0.92), ring(0.36, 0.95), ring(0.38, 1), ring(0.6, 1), ring(0.65, 0.96), ring(0.652, 0.01)], 'paint', true); facets(d, [ring(0.18, 0.92), ring(0.18, 0.01)], 'paint', true);
  for (const x of [-0.6, -0.1, 0.4]) d.bb('paint', [x, 0.5, -2.445], [0.12, 0.06, 0.03], 0.008);
  ringCage(d, T80_CAGE, 0.5, 6);
  d.both(() => { d.bar('paint', [0.6, 0.55, -2.4], [0.56, 0.55, -2.86], 0.03, 0.03); });
  stepMast(d, [0.25, 0.7, -1.12], { tall: 0.88, bare: true }); whip(d, [0, 0.66, -1.34], 2.5, 0.011);
  headlamp(d, [0.27, 1.03, -1.34], 0.07, [0, 2.4, 0]); d.rod('paint', [0.27, 0.66, -1.32], [0.27, 0.97, -1.32], 0.02, 8);
  sleeve(d);
  barrel2a46(d, [2.85, 3.75], 0.95);
}
export function t80bvm(def: GroundDef): VehicleModel {
  let shell = def.plates.filter((p) => p.material !== 'era' && !/^(turret_(?!floor)|mantlet)/.test(p.id));
  for (const x of [[0.12, 0.92], [-0.92, -0.12]] as [number, number][]) shell = opened(shell, 'hull_deck_2', { x, z: [-3.12, -2.58] });
  const d = model().plates(opened(shell, 'hull_deck_2', { x: [-0.62, 0.62], z: [-1.75, -1.45] })), of = new Map(def.plates.map((p) => [p.id, p]));
  d.welds(def.plates, /^hull_(deck|rear)/, 0.028);
  d.on('hull');
  front(d, of); deck(d); rear(d, of);
  turret(d, of);
  return { groups: d.build(), reactive: d.reactive, stains: [[0, 1.15, -3.6, 0.95], [0, 1.71, 6.1, 0.65], [0, 1.4, -2.5, -0.6]], running: gear80() };
}
