import type { GroundDef } from '../../../../core/types/vehicles.ts';
import { shift } from '../../../../content/modern/build.ts';
import { T72_CAST } from '../../../../content/modern/russia/t72b3m.ts';
import type { VehicleModel } from '../../kit.ts';
import { model } from '../detail.ts';
import { aerial, bin, cage, eye, hatch, launchers, tailLamp, towEye, towRope } from '../fittings.ts';
import { boxRow, castDome, cupola, cut72, deck72, drawWedges, flatSkirts, gear72, guardedLamp, gun2a46, mudguard, slats, sosna, windMast } from './shared.ts';
import { sack } from '../stowage.ts';

const Q = Math.PI / 2;

export function t72b3m(def: GroundDef): VehicleModel {
  const shell = cut72(def.plates.filter((p) => p.material !== 'era' && !/^turret_(?!floor)/.test(p.id)));
  const d = model().plates(shell), of = new Map(def.plates.map((p) => [p.id, p]));
  d.welds(def.plates, /^hull_(deck|rear|ufp)/, 0.028);

  d.on('hull');
  for (let i = 0; i < 5; i++) { const p = of.get(`era_glacis_${i}`)!; d.era(p.id, () => { d.bricks(shift(p.verts, -0.068), i === 1 ? 1 : 2, i > 2 ? 1 : 2, 0.068, { bolt: 0.014, gap: 0.016 }); }); }
  d.both(() => {
    guardedLamp(d, [0.84, 1.22, 2.7], 0.08);
    for (const [z, l] of [[1.6, 0.84], [0.68, 0.94], [-0.3, 0.94]] as const) bin(d, [1.4, 1.06, z], [l, 0.27, 0.6], [0, Q, 0], { latches: 2 });
    bin(d, [1.4, 1.06, -1.28], [0.86, 0.27, 0.6], [0, Q, 0], { latches: 2 });
    d.bx('paint', [1.4, 1.05, -0.1], [0.68, 0.02, 6.2]);
    d.skin('rubber', [[[1.72, 1.04, -3.2], [1.1, 1.04, -3.2]], [[1.72, 0.8, -3.32], [1.1, 0.8, -3.32]], [[1.72, 0.56, -3.33], [1.1, 0.56, -3.33]]], [0, 0, -1], { both: true });
    d.slab('paint', of.get('skirt_l')!.verts, 0.02, 0.006);
    slats(d, of.get('slat_hull_l')!, 10, 6);
    towEye(d, [0.66, 0.7, 3.0], [1.0, 0, 0]); towEye(d, [0.72, 0.68, -3.22], [Math.PI - 0.57, 0, 0]);
    tailLamp(d, [1.42, 1.22, -3.3], 0.17);
    cage(d, [0.04, 0.78, -3.8], [1.62, 0.78, -3.8], 0.56, 8, { posts: 4 });
    for (const x of [0.24, 1.4]) d.bar('paint', [x, 1.22, -3.26], [x, 1.26, -3.78], 0.04, 0.03).bar('paint', [x, 0.92, -3.3], [x, 0.86, -3.78], 0.03, 0.025);
    d.wire('paint', [[0.3, 1.2, -3.3], [0.3, 1.52, -3.42], [0.36, 1.58, -3.44], [0.84, 1.58, -3.44], [0.9, 1.52, -3.42], [0.9, 1.2, -3.3]], 0.016, 6);
    eye(d, [0.96, 1.33, 0.4], Q, 0.9);
  });
  mudguard(d, 1.33);
  flatSkirts(d, of, 5, [0.75, 0.51]);
  deck72(d);
  towRope(d, [[-0.9, 1.34, -1.12], [-0.4, 1.34, -1.16], [0.3, 1.34, -1.16], [0.95, 1.34, -1.12]], 0.016);

  d.on('turret');
  castDome(d, T72_CAST);
  for (const s of ['l', 'r'] as const) {
    drawWedges(d, of, s, 4, true);
    boxRow(d, of.get(`era_side_a_${s}`)!, 1, 0.26);
    boxRow(d, of.get(`era_side_b_${s}`)!, 2, 0.26);
  }
  d.both(() => {
    for (const z of [-0.12, -0.48, -0.9]) d.bar('paint', [1.05, 0.4, z], [1.5, 0.4, z], 0.05, 0.05);
    cage(d, [1.44, 0.06, -1.06], [1.12, 0.06, -2.0], 0.6, 9, { posts: 3 });
    for (const [x, z] of [[1.4, -1.16], [1.14, -1.94]] as const) d.bar('paint', [x, 0.54, z], [0.8, 0.5, -1.05 + (z + 1.16) * 0.4], 0.022, 0.022);
  });
  cage(d, [-1.12, 0.06, -2.0], [1.12, 0.06, -2.0], 0.6, 9);
  launchers(d, [1.3, 0.86, 0.04], 0.55, [-0.18, -0.06, 0.06, 0.18].flatMap((x) => [[x, 0.06, x * 0.9], [x, -0.07, x * 0.9]] as [number, number, number][]), { r: 0.048, len: 0.22, pitch: 0.45 });
  d.bar('paint', [1.08, 0.6, -0.02], [1.28, 0.8, 0.0], 0.09, 0.05);
  bin(d, [0.52, 0.1, -1.6], [0.86, 0.5, 0.46], [0, Math.PI, 0], { latches: 2 }); bin(d, [-0.5, 0.1, -1.56], [0.78, 0.4, 0.4], [0, Math.PI, 0], { latches: 2 });
  sack(d, 'canvas', [-0.5, 0.5, -1.56], [0.6, 0.18, 0.28], { straps: [0] });
  d.turned('paint', [[0, -0.86], [0.1, -0.86], [0.11, -0.84], [0.11, 0.82], [0.125, 0.83], [0.125, 0.86], [0, 0.86]], [0.05, 0.84, -1.9], [0, Q, 0], 16);
  for (const x of [-0.55, 0.65]) d.bar('paint', [x, 0.75, -1.9], [x, 0.3, -1.98], 0.04, 0.03).turned('steel', [[0.112, -0.016], [0.118, -0.016], [0.118, 0.016], [0.112, 0.016]], [x, 0.84, -1.9], [0, Q, 0], 16);
  const lid = (z: number) => T72_CAST.browY + ((1.06 - z) / 0.92) * (T72_CAST.roofY - T72_CAST.browY) + 0.05;
  d.bricks([[-0.2, lid(0.84), 0.84], [-0.16, lid(0.2), 0.2], [-0.92, lid(0.2) - 0.03, 0.2], [-0.74, lid(0.84) - 0.02, 0.84]], 4, 4, 0.04, { ch: 0.008 });
  d.bricks([[0.34, lid(0.86), 0.86], [0.34, lid(0.62), 0.62], [0.12, lid(0.62), 0.62], [0.12, lid(0.86), 0.86]], 1, 2, 0.04, { ch: 0.008 });
  sosna(d, [0.6, 0.74, 0.3]);
  d.block('paint', [0.22, 0.76, 0.3], [0.26, 0.12, 0.34], { ch: 0.016 }).pane([0.22, 0.82, 0.47], 0.14, 0.07, { rim: 0.012, depth: 0.02 });
  hatch(d, [0.58, 0.775, -0.32], 0.27, { scopes: 2, h: 0.05, arc: [-0.7, 0.7] });
  cupola(d, [-0.6, 0.79, -0.3]);
  windMast(d, [0.12, 0.74, -1.02]);
  aerial(d, [-0.42, 0.64, -1.22], 2.2, [0.03, 0, -0.06]);
  gun2a46(d);

  return { groups: d.build(), reactive: d.reactive, stains: [[1.8, 1.2, -2.15, 0.85], [0, 1.68, 6.2, 0.65], [0, 1.36, -2.7, -0.6]], running: gear72() };
}
