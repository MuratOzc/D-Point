import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { shift } from '../../../../content/modern/build.ts';
import { T80_CAST } from '../../../../content/modern/russia/t80bvm.ts';
import type { VehicleModel } from '../../kit.ts';
import { model, opened } from '../detail.ts';
import { aerial, bin, cage, eye, hatch, headlamp, hinge, launchers, scope, tailLamp, towEye, towRope } from '../fittings.ts';
import { boxRow, castDome, cupola, drawWedges, flatSkirts, guardedLamp, gun2a46, mudguard, slats, sosna, windMast } from './shared.ts';
import { roadWheel, sprocket, trackGear } from '../running.ts';
import { bedroll } from '../stowage.ts';

const Q = Math.PI / 2, UP: V3 = [0, 1, 0];

export function t80bvm(def: GroundDef): VehicleModel {
  let shell = def.plates.filter((p) => p.material !== 'era' && !/^turret_(?!floor)/.test(p.id));
  for (const x of [[0.12, 0.92], [-0.92, -0.12]] as [number, number][]) shell = opened(shell, 'hull_deck_2', { x, z: [-3.12, -2.58] });
  shell = opened(shell, 'hull_deck_2', { x: [-0.62, 0.62], z: [-1.62, -1.32] });
  const d = model().plates(shell), of = new Map(def.plates.map((p) => [p.id, p])), top = 1.36;
  d.welds(def.plates, /^hull_(deck|rear|ufp)/, 0.028);

  d.on('hull');
  for (let i = 0; i < 5; i++) {
    const p = of.get(`era_glacis_${i}`)!, base = shift(p.verts, -0.078);
    d.era(p.id, () => { if (i < 3) d.bricks(base, 1, 1, 0.08, { ch: 0.012, gap: 0.004 }); else d.bricks(base, 2, 3, 0.07, { bolt: 0.012, gap: 0.02 }); });
  }
  d.both(() => {
    const k = (t: number, x: number, h: number): V3 => { const l = Math.hypot(0.46, 1.14); return [x, 0.9 + 0.46 * t + (1.14 / l) * h, 3.34 - 1.14 * t + (0.46 / l) * h]; };
    d.slab('paint', [k(0.6, 1.02, 0), k(0.97, 1.02, 0), k(0.97, 0.64, 0), k(0.6, 0.68, 0)], 0.09, 0.012);
    guardedLamp(d, [0.84, 1.29, 2.86], 0.085);
    for (const [z, l] of [[1.6, 0.9], [0.64, 0.94], [-0.34, 0.94], [-1.32, 0.94], [-2.28, 0.9]] as const) {
      d.block('paint', [1.4, 1.08, z], [0.66, 0.29, l], { ch: 0.03 });
      for (const x of [1.22, 1.4, 1.58]) d.block('paint', [x, 1.368, z], [0.07, 0.014, l * 0.8], { ch: 0.006 });
      hinge(d, [1.14, 1.37, z], 0.2, [0, 0, 0]);
    }
    d.bx('paint', [1.4, 1.06, -0.1], [0.68, 0.02, 6.2]);
    d.block('paint', [1.4, 1.08, -3.0], [0.62, 0.22, 0.5], { ch: 0.02 });
    d.skin('rubber', [[[1.72, 1.06, -3.2], [1.1, 1.06, -3.2]], [[1.72, 0.84, -3.33], [1.1, 0.84, -3.33]], [[1.72, 0.58, -3.36], [1.1, 0.58, -3.36]]], [0, 0, -1], { both: true });
    d.slab('paint', of.get('skirt_l')!.verts, 0.02, 0.006);
    slats(d, of.get('slat_hull_l')!, 9, 5);
    d.skin('paint', [[0.93, 3.42], [0.86, 3.5], [0.66, 3.5], [0.4, 3.42]].map(([y, z]): V3[] => [[1.04, y, z], [0.006, y, z]]), [0, 0, 1], { both: true });
    for (const x of [0.2, 0.52, 0.86]) d.block('paint', [x, 0.9, 3.4], [0.07, 0.035, 0.12], { ch: 0.006 }).nut([x, 0.935, 3.43], 0.014);
    towEye(d, [0.7, 0.72, 3.12], [0.9, 0, 0]); towEye(d, [0.74, 0.66, -3.28], [Math.PI - 0.5, 0, 0]);
    tailLamp(d, [1.42, 1.24, -3.3], 0.17);
    d.well([0.52, top, -2.85], 0.8, 0.54, 8, { ribs: 2, depth: 0.16, tilt: Math.PI - 1.1, slat: 0.06 });
    d.cover([0.5, top, -2.12], 0.86, 0.72).handle([0.5, top + 0.016, -1.9], 0.16, 0.035);
    hinge(d, [0.5, top + 0.014, -2.52], 0.24);
    cage(d, [0.04, 0.72, -3.84], [1.55, 0.72, -3.84], 0.6, 8, { posts: 4 });
    for (const x of [0.24, 1.34]) d.bar('paint', [x, 1.26, -3.34], [x, 1.26, -3.82], 0.04, 0.03).bar('paint', [x, 0.98, -3.36], [x, 0.8, -3.82], 0.03, 0.025);
    eye(d, [0.96, top, 0.95], Q, 0.9);
  });
  mudguard(d, 1.35);
  flatSkirts(d, of, 5, [0.79, 0.53]);
  d.well([0, top, -1.47], 1.24, 0.3, 5, { ribs: 5, depth: 0.14, tilt: Math.PI - 1.0, slat: 0.06 });
  d.bb('paint', [0, 1.14, -3.44], [1.12, 0.38, 0.22], 0.014).stand([0, 1.14, -3.552], [0, 0, -1], () => { d.well([0, 0, 0], 1.0, 0.3, 5, { depth: 0.004, tilt: 0.8, floor: 'rust', slat: 0.07, mat: 'rust', ribs: 3 }); }, UP);
  d.turned('wood', [[0, -1.1], [0.1, -1.1], [0.11, -0.6], [0.103, 0.1], [0.112, 0.6], [0.105, 1.1], [0, 1.1]], [0, 0.8, -3.52], [0, Q, 0], 13);
  for (const x of [-0.7, 0.7]) d.turned('dark', [[0.108, -0.02], [0.12, -0.02], [0.12, 0.02], [0.108, 0.02]], [x, 0.8, -3.52], [0, Q, 0], 13);
  hatch(d, [0, top - 0.005, 1.81], 0.27, { h: 0.035, hinge: Q });
  for (const [x, a] of [[-0.24, -0.35], [0, 0], [0.24, 0.35]] as const) scope(d, [x, top - 0.05, 2.21 - Math.abs(x) * 0.15], a, 0.2, 0.1);
  towRope(d, [[-0.95, top + 0.02, -1.2], [-0.4, top + 0.02, -1.22], [0.35, top + 0.02, -1.22], [0.95, top + 0.02, -1.2]], 0.016);

  d.on('turret');
  castDome(d, T80_CAST);
  for (const s of ['l', 'r'] as const) {
    drawWedges(d, of, s, 3, true);
    boxRow(d, of.get(`era_box_${s}`)!, 2, 0.26);
    boxRow(d, of.get(`era_side_a_${s}`)!, 2, 0.22);
    boxRow(d, of.get(`era_side_b_${s}`)!, 2, 0.22);
  }
  d.both(() => {
    for (const z of [0.2, -0.16]) d.bar('paint', [1.2, 0.36, z], [1.58, 0.36, z], 0.05, 0.05);
    for (const z of [-0.42, -0.75, -1.2]) d.bar('paint', [0.95, 0.4, z], [1.42, 0.4, z], 0.05, 0.04);
    launchers(d, [1.16, 0.72, -0.84], 1.15, [[-0.07, 0.05, -0.06], [0.07, 0.05, 0.06], [-0.07, -0.06, -0.06], [0.07, -0.06, 0.06]], { r: 0.045, len: 0.2, pitch: 0.5 });
    d.bar('paint', [1.0, 0.66, -0.8], [1.15, 0.7, -0.86], 0.07, 0.05);
    cage(d, [1.36, 0.08, -1.4], [1.08, 0.08, -2.16], 0.62, 9, { posts: 3 });
    for (const [x, z] of [[1.32, -1.5], [1.1, -2.1]] as const) d.bar('paint', [x, 0.56, z], [0.72, 0.5, -1.3 + (z + 1.5) * 0.4], 0.022, 0.022);
  });
  cage(d, [-1.08, 0.08, -2.16], [1.08, 0.08, -2.16], 0.62, 9);
  bin(d, [0.46, 0.12, -1.52], [0.84, 0.46, 0.46], [0, Math.PI, 0], { latches: 2 }); bin(d, [-0.46, 0.12, -1.5], [0.84, 0.4, 0.42], [0, Math.PI, 0], { latches: 2 });
  d.turned('paint', [[0, -0.7], [0.085, -0.7], [0.095, -0.68], [0.095, 0.66], [0.11, 0.67], [0.11, 0.7], [0, 0.7]], [0, 0.36, -1.94], [0, Q, 0], 14);
  bedroll(d, 'tarp', [-0.44, 0.52, -1.52], 0.7, 0.09, { ties: [-0.2, 0.2] });
  const lid = (z: number) => T80_CAST.browY + ((1.02 - z) / 0.8) * (T80_CAST.roofY - T80_CAST.browY) + 0.05;
  d.bricks([[-0.24, lid(0.84), 0.84], [-0.2, lid(0.28), 0.28], [-0.94, lid(0.28) - 0.03, 0.28], [-0.74, lid(0.84) - 0.02, 0.84]], 3, 4, 0.045, { ch: 0.008 });
  d.slab('paint', [[0.16, 0.3, 1.36], [0.5, 0.3, 1.36], [0.5, 0.68, 0.98], [0.16, 0.68, 0.98]], 0.03, 0.008);
  for (const x of [0.2, 0.46]) d.bar('paint', [x, 0.6, 1.05], [x, 0.58, 0.88], 0.03, 0.03);
  sosna(d, [0.56, 0.7, 0.42]);
  headlamp(d, [0.9, 0.86, 0.44], 0.075); d.bar('paint', [0.9, 0.8, 0.42], [0.86, 0.62, 0.36], 0.03, 0.03);
  hatch(d, [0.57, 0.735, -0.28], 0.27, { scopes: 2, h: 0.05, arc: [-0.7, 0.7] });
  cupola(d, [-0.58, 0.76, -0.3]);
  windMast(d, [0.1, 0.72, -0.95]);
  aerial(d, [0.62, 0.6, -1.16], 2.2, [0.03, 0, -0.06]);
  gun2a46(d);

  const wheel = roadWheel({ r: 0.335, w: 0.44, gap: 0.1, tyre: 0.05, hub: 0.1, dish: 0.07, bolts: 10 });
  return {
    groups: d.build(), reactive: d.reactive, stains: [[0, 1.15, -3.7, 0.95], [0, 1.71, 6.1, 0.65], [0, 1.4, -2.5, -0.6]],
    running: trackGear({
      r: 0.335, z: [2.14, 1.34, 0.47, -0.33, -1.23, -2.14], wheel,
      idler: { y: 0.72, z: 2.94, r: 0.25 }, idlerGeo: roadWheel({ r: 0.25, w: 0.4, gap: 0.12, tyre: 0.02, hub: 0.07, dish: 0.04, holes: 6, seg: 16 }),
      sprocket: { y: 0.72, z: -2.95, r: 0.283 }, sprocketGeo: sprocket(0.283, 0.54, 12, 0.1),
      rollers: { y: 0.93, z: [1.6, 0.1, -1.6], r: 0.085, w: 0.22 }, link: { w: 0.58, pitch: 0.164, pads: 2 },
    }),
  };
}
