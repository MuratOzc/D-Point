import { Matrix4 } from 'three';
import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { shift } from '../../../../content/modern/build.ts';
import { SKIRT } from '../../../../content/modern/russia/t72.ts';
import type { VehicleModel } from '../../kit.ts';
import { model } from '../detail.ts';
import { towRope } from '../fittings.ts';
import { gear90 } from './gear.ts';
import { cut72, deck72, drums, screen, snout, tailguard } from './hull72.ts';
import { facets, gloomLamp, hood, lids, noseWork, rack, sawSkirt } from './parts.ts';
import { turret90 } from './t90turret.ts';

const MIRROR = new Matrix4().makeScale(-1, 1, 1);

export function t90m(def: GroundDef): VehicleModel {
  const d = model().plates(cut72(def.plates.filter((p) => p.material !== 'era'))), of = new Map(def.plates.map((p) => [p.id, p]));
  d.welds(def.plates, /^hull_(deck|rear)/, 0.028);

  d.on('hull');
  for (let i = 0; i < 5; i++) { const p = of.get(`era_glacis_${i}`)!; d.era(p.id, () => { d.bricks(shift(p.verts, -0.068), i < 3 ? 2 : 1, 1, 0.068, { mat: 'grip', gap: 0.004, ch: i < 3 ? 0.006 : 0.014 }); }); }
  const up = (t: number, x: number, h: number): V3 => [x, 0.8 + 0.52 * t + 0.921 * h, 2.98 - 1.23 * t + 0.389 * h];
  for (const [a, b] of [[-0.5, -0.26], [-0.25, -0.005], [0.005, 0.25], [0.26, 0.5]] as const) for (let i = 0; i < 4; i++) {
    const t = 0.585 + i * 0.05;
    d.slab('paint', [up(t, a, 0), up(t, b, 0), up(t + 0.042, b, 0), up(t + 0.042, a, 0)], 0.03 + (i % 2) * 0.012, 0.004);
  }
  noseWork(d, { y: 0.865, z: 3.05, half: 0.88 });
  snout(d, { deck: 1.42 });
  gloomLamp(d, [-0.77, 1.17, 2.86], 0.095, true); gloomLamp(d, [0.77, 1.17, 2.86], 0.095, false);
  deck72(d);
  d.both(() => {
    d.block('paint', [1.425, 1.06, -0.42], [0.68, 0.36, 4.66], { ch: 0.03 });
    lids(d, 1.4, 1.418, [[1.45, 0.8], [0.6, 0.8], [-0.25, 0.8], [-1.1, 0.8]], 0.54);
    d.rod('dark', [0.92, 1.37, 1.72], [0.92, 1.37, 1.86], 0.045, 10).rod('lens', [0.92, 1.37, 1.86], [0.92, 1.37, 1.865], 0.036, 10).post('paint', [0.92, 1.24, 1.79], 0.03, 0.1, 8);
    d.wire('steel', [[0.86, 1.1, -3.3], [0.95, 0.96, -3.42], [1.0, 0.72, -3.4], [0.9, 0.66, -3.3]], 0.022, 6);
    for (const x of [0.25, 0.62]) d.bb('paint', [x, 0.95, -3.31], [0.16, 0.3, 0.07], 0.012);
  });
  for (const s of ['l', 'r']) for (const id of ['skirt_front', 'skirt', 'skirt_rear']) { const p = of.get(`${id}_${s}`)!; d.slab('paint', shift(p.verts, 0), 0.034, 0); }
  sawSkirt(d, of, { x: SKIRT.x, from: SKIRT.z, step: SKIRT.step, n: SKIRT.n, seam: 1.05, hem: 0.69, tip: 0.41, notch: 0.54 });
  d.both(() => { d.prism('paint', [[-0.744, 0.69], [-0.744, 0.54], [-1.04, 0.42], [-1.38, 0.59], [-1.38, 0.69]], SKIRT.x + 0.012, 0.034, 0); });
  screen(d, of, 'slat_hull', [-1.44, -1.8, -2.14, -2.42]); screen(d, of, 'slat_low', [-2.95, -3.4]);
  hood(d, -2.3, 1.46, 1.84);
  facets(d, [[[1.09, 1.48, -2.74], [1.7, 1.48, -2.74], [1.78, 1.4, -2.74], [1.78, 1.04, -2.74]], [[1.09, 1.48, -4.05], [1.7, 1.48, -4.05], [1.78, 1.4, -4.05], [1.78, 1.0, -4.05]], [[1.12, 1.42, -4.12], [1.66, 1.42, -4.12], [1.74, 1.36, -4.12], [1.74, 1.02, -4.12]], [[1.12, 1.16, -4.12], [1.3, 1.0, -4.12], [1.5, 1.0, -4.12], [1.74, 1.0, -4.12]]]);
  facets(d, [[[1.09, 1.48, -3.3], [1.09, 1.48, -4.05], [1.12, 1.42, -4.12]], [[1.09, 1.16, -3.3], [1.09, 1.16, -4.05], [1.12, 1.16, -4.12]], [[1.78, 1.04, -3.3], [1.78, 1.0, -4.05], [1.74, 1.0, -4.12]]]);
  for (const z of [-3.62, -3.8, -3.98]) d.bb('paint', [1.83, 1.12, z], [0.06, 0.13, 0.12], 0.012);
  d.within(MIRROR, () => { tailguard(d, 1.42, -3.66); d.rod('paint', [1.4, 1.36, -3.5], [1.4, 1.36, -3.62], 0.045, 10).rod('redlamp', [1.4, 1.36, -3.62], [1.4, 1.36, -3.63], 0.036, 10); });
  drums(d, 1.46, -3.95, 0.295, 0.9);
  rack(d, -3.75, 1.22, 0.61, 0.98, 0.08, 4);
  for (const x of [-0.9, -0.3, 0.3, 0.9]) d.bar('paint', [x, 0.86, -3.28], [x, 0.9, -3.74], 0.035, 0.03);
  towRope(d, [[-0.9, 1.34, -1.2], [-0.4, 1.34, -1.24], [0.3, 1.34, -1.24], [0.95, 1.34, -1.2]], 0.016);

  turret90(d, of);
  return { groups: d.build(), reactive: d.reactive, stains: [[1.9, 1.15, -2.3, 0.85], [0, 1.68, 6.2, 0.65], [0, 1.36, -2.7, -0.6], [0.6, 1.5, -3.9, -0.45]], running: gear90() };
}
