import type { ArmorPlate } from '../../../../core/types/armour.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import type { GroundDef } from '../../../../core/types/vehicles.ts';
import { shift } from '../../../../content/modern/build.ts';
import { SKIRT } from '../../../../content/modern/russia/t72.ts';
import { T72_CAGE, T72_CAST } from '../../../../content/modern/russia/t72b3m.ts';
import type { VehicleModel } from '../../kit.ts';
import { model, type Detailer } from '../detail.ts';
import { hatch, launchers, tailLamp, towRope } from '../fittings.ts';
import { gear72 } from './gear.ts';
import { cut72, deck72, screen, snout, tailguard } from './hull72.ts';
import { barrel2a46, facets, gloomLamp, hood, lids, noseWork, rack, sawSkirt, stepMast, whip } from './parts.ts';
import { castDome, drawWedges } from './shared.ts';
import { nsvt, ringCage, rowBox, sleeve, sosnaShut } from './t72turret.ts';

type Plates = ReadonlyMap<string, ArmorPlate>;
const up = (t: number, x: number, h: number): V3 => [x, 0.8 + 0.52 * t + 0.921 * h, 2.98 - 1.23 * t + 0.389 * h];

function glacis(d: Detailer, of: Plates) {
  for (let i = 0; i < 5; i++) { const p = of.get(`era_glacis_${i}`)!; d.era(p.id, () => { d.bricks(shift(p.verts, -0.058), i < 3 ? 2 : 1, 1, 0.058, { gap: 0.008, ch: 0.008 }); }); }
  for (const x of [-0.81, -0.47, -0.145, 0.145, 0.47, 0.81]) d.stand(up(0.33, x, 0.058), [0, 0.921, 0.389], () => { d.block('paint', [0, 0, 0], [0.24, 0.014, 0.27], { ch: 0.004 }); for (const s of [-1, 1]) d.bolts([s * 0.1, 0.014, -0.11], [s * 0.1, 0.014, 0.11], 3, 0.013); });
  d.slab('paint', [up(0.565, -0.96, 0.03), up(0.565, 0.96, 0.03), up(0.575, 0.96, 0.17), up(0.575, 0.5, 0.17), up(0.575, 0.44, 0.13), up(0.575, -0.44, 0.13), up(0.575, -0.5, 0.17), up(0.575, -0.96, 0.17)], 0.035, 0.006);
  d.both(() => {
    for (const [x, t] of [[0.6, 0.7], [0.76, 0.7], [0.6, 0.8], [0.76, 0.8], [0.68, 0.9], [0.84, 0.88]] as const) d.stand(up(t, x, 0.058), [0, 0.921, 0.389], () => { d.nut([0, 0, 0], 0.03, 0.04); });
    d.stand(up(0.44, 0.67, 0.06), [0, 0.921, 0.389], () => { d.wire('paint', [[0, 0, -0.12], [0, 0.12, -0.1], [0, 0.17, 0], [0, 0.1, 0.09], [0, 0.04, 0.03]], 0.038, 7).block('paint', [0, 0, -0.08], [0.12, 0.05, 0.14], { ch: 0.01 }); });
    gloomLamp(d, [0.84, 1.2, 2.7], 0.085, false);
    d.rod('dark', [0.98, 1.35, 1.72], [0.98, 1.35, 1.86], 0.04, 10).rod('lens', [0.98, 1.35, 1.86], [0.98, 1.35, 1.865], 0.032, 10);
  });
}
function hull(d: Detailer, of: Plates) {
  d.on('hull');
  glacis(d, of);
  noseWork(d, { y: 0.845, z: 3.02, half: 0.98 });
  snout(d, { deck: 1.4, outer: 1.79, seam: true });
  deck72(d);
  d.both(() => {
    d.block('paint', [1.425, 1.06, -0.42], [0.68, 0.34, 4.66], { ch: 0.03 });
    lids(d, 1.4, 1.398, [[1.45, 0.8], [0.6, 0.8], [-0.25, 0.8], [-1.1, 0.8]], 0.54);
    d.prism('paint', [[-1.4, 1.12], [-1.4, 1.17], [-3.3, 1.2], [-3.3, 1.15]], 1.815, 0.05, 0.006);
    tailguard(d, 1.42, -3.58);
    tailLamp(d, [1.3, 1.36, -3.5], 0.14);
    for (const x of [0.25, 0.72]) d.bb('paint', [x, 0.92, -3.32], [0.2, 0.36, 0.09], 0.014).rod('paint', [x - 0.13, 1.12, -3.36], [x + 0.13, 1.12, -3.36], 0.035, 8);
    d.bb('paint', [0.95, 0.75, -3.28], [0.1, 0.34, 0.12], 0.014);
    for (const x of [0.3, 1.12]) d.bar('paint', [x, 1.2, -3.26], [x, 1.24, -3.88], 0.04, 0.035).bar('paint', [x, 0.86, -3.3], [x, 0.84, -3.8], 0.035, 0.03);
    facets(d, [[[0.03, 1.33, -3.2], [0.76, 1.33, -3.2]], [[0.03, 1.5, -3.27], [0.76, 1.5, -3.27]], [[0.1, 1.6, -3.33], [0.68, 1.6, -3.33]]]);
  });
  towRope(d, [[-0.95, 1.36, -3.42], [-0.5, 1.4, -3.4], [0, 1.4, -3.4], [0.5, 1.4, -3.4], [0.95, 1.36, -3.42]], 0.022, [0, 0, -1]);
  rack(d, -3.92, 1.37, 1.04, 1.42, 0, 4, 5); rack(d, -3.86, 1.37, 0.69, 0.98, 0.16, 4, 5);
  for (const s of ['l', 'r']) for (const id of ['skirt_front', 'skirt', 'skirt_rear']) d.slab('paint', of.get(`${id}_${s}`)!.verts, 0.034, 0);
  sawSkirt(d, of, { x: SKIRT.x, from: SKIRT.z, step: SKIRT.step, n: SKIRT.n, seam: 1.05, hem: 0.69, tip: 0.44, notch: 0.56 });
  d.both(() => { d.prism('paint', [[-0.744, 0.69], [-0.744, 0.56], [-1.04, 0.44], [-1.38, 0.59], [-1.38, 0.69]], SKIRT.x + 0.012, 0.034, 0); });
  screen(d, of, 'slat_hull', [-1.44, -1.8, -2.14, -2.42]); screen(d, of, 'slat_low', [-2.95, -3.4]);
  hood(d, -2.3, 1.46, 1.84);
}
function turret(d: Detailer, of: Plates) {
  d.on('turret');
  castDome(d, T72_CAST);
  drawWedges(d, of, 'l', 3, true); drawWedges(d, of, 'r', 4, true);
  for (const [s, n] of [['l', 3], ['r', 4]] as const) for (let i = 0; i < n; i++) rowBox(d, of.get(`era_side_${i}_${s}`)!, s === 'l' ? 1 : -1);
  for (const [x, z, a, k] of [[1.36, 0.52, 1.05, 1], [1.12, 0.86, 0.82, 1], [0.86, 1.1, 0.62, 1], [1.36, 0.52, 1.05, -1], [1.12, 0.86, 0.82, -1], [0.86, 1.1, 0.62, -1], [0.6, 1.24, 0.42, -1]] as const) for (const q of [-0.09, 0.09]) d.bar('paint', [k * (x * 0.72 + q * Math.cos(a)), 0.44, z * 0.72 - q * Math.sin(a)], [k * (x + q * Math.cos(a)), 0.44, z - q * Math.sin(a)], 0.03, 0.16);
  d.place([0.62, 0.4, 1.12], [0.35, 0.35, 0], () => { d.block('paint', [0, 0, 0], [0.3, 0.12, 0.36], { ch: 0.02 }); });
  d.both(() => { for (const z of [-0.8, -1.2]) d.bar('paint', [0.95, 0.5, z], [1.36 + (z + 0.8) * 0.4, 0.5, z], 0.05, 0.05); });
  const tubes = [0, 1, 2, 3].flatMap((i) => [-1, 1].map((k): [number, number, number] => [k * 0.066 + i * 0.03, 0.3 - i * 0.13, 0.1 * k]));
  launchers(d, [1.33, 0.44, -0.3], 0.75, tubes, { r: 0.054, len: 0.27, pitch: 0.5, cap: 'black' });
  d.bar('paint', [1.1, 0.4, -0.35], [1.32, 0.42, -0.34], 0.14, 0.2);
  const roof = (x: number, z: number, w: number, l: number, yaw: number, y = 0.78) => { d.place([x, y, z], [0.05, yaw, 0], () => { d.block('paint', [0, 0, 0], [w, 0.075, l], { top: [w * 0.94, l * 0.78], ch: 0.008 }); for (const k of [-1, 1]) d.nut([k * w * 0.38, 0.075, 0], 0.014); }); };
  roof(-1.02, -0.36, 0.42, 0.17, -0.95, 0.72); roof(-0.78, -0.06, 0.42, 0.17, -0.5, 0.74); roof(-0.38, 0.08, 0.42, 0.17, -0.1, 0.755); roof(0.12, 0.1, 0.52, 0.17, 0, 0.755);
  for (let i = 0; i < 4; i++) for (const z of [-0.12, -0.36]) d.block('paint', [-0.12 + i * 0.165, 0.785, z], [0.15, 0.04, 0.22], { ch: 0.008 });
  roof(-0.62, -1.26, 0.6, 0.18, 0.1, 0.72); roof(0.1, -1.2, 0.5, 0.18, 0, 0.74); roof(-1.08, -0.85, 0.4, 0.17, 1.35, 0.72);
  hatch(d, [0.38, 0.785, -0.72], 0.21, { h: 0.045 });
  sosnaShut(d, [0.82, 0.74, -0.5]);
  nsvt(d, [-0.62, 0.79, -0.7]);
  const plan: [number, number][] = [[1.0, -1.38], [1.02, -1.74], [0.66, -2.26], [-0.94, -2.26], [-1.08, -1.74], [-0.96, -1.38]], ring = (y: number, k: number): V3[] => plan.map(([x, z]) => [x * k, y, -1.7 + (z + 1.7) * k]);
  facets(d, [ring(0.24, 0.94), ring(0.3, 1), ring(0.7, 1), ring(0.74, 0.96), ring(0.742, 0.01)], 'paint', true); facets(d, [ring(0.24, 0.94), ring(0.24, 0.01)], 'paint', true);
  for (const x of [-0.7, -0.3, 0.1, 0.45]) d.bb('paint', [x, 0.5, -2.265], [0.05, 0.36, 0.03], 0.01);
  ringCage(d, T72_CAGE, 0.45, 6);
  d.turned('paint', [[0, -0.7], [0.135, -0.7], [0.14, -0.68], [0.14, 0.64], [0.162, 0.645], [0.162, 0.7], [0.12, 0.715], [0, 0.72]], [-0.12, 0.93, -2.18], [0, Math.PI / 2, 0], 20);
  for (const x of [-0.6, 0.35]) d.bar('paint', [x, 0.72, -2.18], [x, 0.82, -2.18], 0.05, 0.12, [0, 0, 1]);
  stepMast(d, [0.4, 0.68, -1.36], { tall: 0.88, bare: true }); whip(d, [-0.3, 0.7, -1.44], 2.5, 0.011);
  sleeve(d);
  barrel2a46(d, [2.86, 3.55], 0.95);
}
export function t72b3m(def: GroundDef): VehicleModel {
  const d = model().plates(cut72(def.plates.filter((p) => p.material !== 'era' && !/^(turret_(?!floor)|mantlet)/.test(p.id)))), of = new Map(def.plates.map((p) => [p.id, p]));
  d.welds(def.plates, /^hull_(deck|rear)/, 0.028);
  hull(d, of);
  turret(d, of);
  return { groups: d.build(), reactive: d.reactive, stains: [[1.9, 1.15, -2.3, 0.85], [0, 1.68, 6.2, 0.65], [0, 1.36, -2.7, -0.6]], running: gear72() };
}
