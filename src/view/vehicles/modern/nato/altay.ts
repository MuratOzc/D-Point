import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import type { VehicleModel } from '../../kit.ts';
import { model, type Detailer } from '../detail.ts';
import { aerial, bin, cage, cleats, dome, eye, hatch, hinge, latch, launchers, lid, panorama, scope, station, tailLamp, toolset, towEye, towRope, vent } from '../fittings.ts';
import { ramp } from '../layout.ts';
import { roadWheel, sprocket, trackGear, type LinkStyle } from '../running.ts';
import { bedroll, rucksack, sack } from '../stowage.ts';

const Q = Math.PI / 2, UP: V3 = [0, 1, 0], AHEAD: V3 = [0, 0, 1], BACK: V3 = [0, 0, -1], LINK: LinkStyle = { w: 0.635, pitch: 0.183, pads: 2 };
const DECK = 1.58, ROOF = 0.92;

function akkor(d: Detailer, c: V3): void {
  d.place(c, () => {
    d.vase('paint', [[0.23, 0], [0.23, 0.04], [0.2, 0.05], [0.2, 0.17], [0.17, 0.19], [0, 0.19]], 12).boltRing([0, 0.04, 0], 0.215, 10, 0.01);
    d.block('paint', [0, 0.18, 0], [0.13, 0.25, 0.2], { ch: 0.02 }).rod('paint', [-0.17, 0.36, 0], [0.17, 0.36, 0], 0.05, 12);
    for (const x of [-0.17, 0.17]) d.turned('paint', [[0, -0.2], [0.05, -0.2], [0.062, -0.18], [0.062, 0.2], [0.07, 0.205], [0.07, 0.25], [0.055, 0.255]], [x, 0.37, 0.02], 16).turned('dark', [[0.055, 0.25], [0.05, 0.235], [0, 0.235]], [x, 0.37, 0.02], 14);
    d.wire('dark', [[0, 0.24, -0.1], [0.06, 0.2, -0.19], [0.05, 0.03, -0.25]], 0.012, 5);
  });
}
function headlights(d: Detailer, c: V3, lamps: number): void {
  d.place(c, () => {
    d.block('paint', [0, -0.07, -0.08], [0.36, 0.17, 0.24], { ch: 0.02 }).bb('dark', [0, 0.012, 0.042], [0.29, 0.11, 0.012], 0.003);
    for (let i = 0; i < lamps; i++) d.pane([(i - (lamps - 1) / 2) * 0.09, 0.012, 0.048], 0.07, 0.075, { rim: 0.007, depth: 0.012, glass: lamps > 1 ? 'lamp' : 'coat' });
  });
}

export function altay(def: GroundDef): VehicleModel {
  const d = model().plates(def.plates), ufp = ramp(1.12, 3.55, DECK, 1.6);
  d.welds(def.plates, /^(hull_(deck|rear|ufp)|turret_(roof|rear))/, 0.02);

  d.on('hull');
  d.both(() => {
    const cuts = [3.5, 3.08, 2.66, 2.24, 1.82, 1.4, 0.98, 0.56, 0.14, -0.28, -0.7, -1.15];
    d.skirt(1.9, [[3.5, 1.1], [1.6, 1.54], [-1.15, 1.54], [-1.15, 0.6], [2.95, 0.6], [3.5, 0.92]], cuts, 0.1, { bolts: 0, flap: 0.17 });
    cuts.slice(1).forEach((z, i) => {
      const m = (z + cuts[i]) / 2, top = m > 1.6 ? 1.54 - (m - 1.6) * 0.2316 : 1.54;
      d.handle([1.95, top - 0.12, m], 0.13, [0, Q, -Q], 0.028);
      d.stand([1.95, top - 0.24, m], [1, 0, 0], () => { d.nut([0, 0, 0.13], 0.017).nut([0, 0, -0.13], 0.017); }, UP);
    });
    cage(d, [1.9, 0.7, -1.2], [1.9, 0.7, -3.97], 0.8, 9, { posts: 7 });
    for (const z of [-1.4, -2.2, -3.0, -3.55]) for (const y of [1.18, 1.46]) d.bar('paint', [1.8, y, z], [1.9, y, z], 0.03, 0.02);
    cage(d, [0.55, 0.7, -3.98], [1.89, 0.7, -3.98], 0.8, 9, { posts: 4 });
    for (const x of [0.62, 1.2, 1.78]) d.bar('paint', [x, 1.18, -3.66], [x, 1.18, -3.98], 0.03, 0.02);
    d.prism('paint', [[3.3, 1.1], [3.3, ufp.y(3.3) + 0.012], [3.58, 1.15], [3.65, 1.08], [3.6, 0.86], [3.52, 0.86], [3.5, 1.1]], 1.46, 0.78, 0.012);
    d.skin('rubber', [[0.88, 3.56], [0.74, 3.58], [0.62, 3.56]].map(([y, z]): V3[] => [[1.76, y, z], [1.1, y, z]]), AHEAD, { both: true });
    headlights(d, [0.74, 1.15, 3.52], 3);
    towEye(d, [0.66, 0.84, 3.2], [0.86, 0, 0], 1.1); towEye(d, [0.7, 0.8, -3.44], [Math.PI - 0.66, 0, 0], 1.1);
    d.stand([0.98, ufp.y(3.2), 3.2], ufp.n, () => { eye(d, [0, 0, 0], Q, 1.5); });
    d.rod('dark', [1.6, ufp.y(3.0), 3.0], [1.66, ufp.y(3.0) + 0.3, 3.02], 0.009, 5).bb('paint', [1.66, ufp.y(3.0) + 0.36, 3.02], [0.13, 0.17, 0.025]).bx('lens', [1.66, ufp.y(3.0) + 0.36, 3.005], [0.11, 0.15, 0.004]);
    d.stand([1.38, ufp.y(2.42), 2.42], ufp.n, () => { d.cover([0, 0, 0], 0.62, 0.7).handle([0, 0.016, 0], 0.2, 0.035); hinge(d, [0, 0.016, -0.28], 0.4); });
    d.cover([1.55, DECK, 0.3], 0.38, 1.7).handle([1.55, DECK + 0.016, 0.3], 0.18, [0, Q, 0], 0.03);
    for (const z of [-1.75, -2.72]) d.place([0.62, DECK, z], () => { vent(d, 0.98, 0.72, 9, 0.05, { slat: 0.045, ribs: 2 }); });
    for (const z of [-1.7, -2.6]) { d.cover([1.52, DECK, z], 0.42, 0.8); hinge(d, [1.33, DECK + 0.016, z], 0.36, [0, Q, 0], 0.01); latch(d, [1.69, DECK + 0.016, z], [0, Q, 0]); }
    d.stand([1.05, 1.36, -3.665], BACK, () => { vent(d, 0.74, 0.3, 6, 0.08); }, UP);
    tailLamp(d, [1.62, 1.4, -3.69], 0.18);
    d.skin('rubber', [[1.1, -3.6], [0.88, -3.66], [0.66, -3.65]].map(([y, z]): V3[] => [[1.78, y, z], [1.1, y, z]]), BACK, { both: true });
    towRope(d, [[1.77, DECK + 0.022, 1.1], [1.78, DECK + 0.022, 0.2], [1.78, DECK + 0.022, -1.4], [1.77, DECK + 0.022, -2.9]], 0.016);
  });
  headlights(d, [0, 1.13, 3.54], 1);
  d.stand([0, ufp.y(2.37), 2.37], ufp.n, () => { lid(d, 0.34, 0.24, { arm: 1 }); });
  for (const x of [-0.22, 0, 0.22]) scope(d, [x, ufp.y(2.66), 2.66], x * -0.7, 0.19, 0.1);
  d.stand([0.62, ufp.y(2.95), 2.95], ufp.n, () => { cleats(d, 4); });
  d.stand([-0.72, ufp.y(2.72), 2.72], ufp.n, () => { toolset(d); });
  d.stand([0, 1.34, -3.66], BACK, () => { d.block('paint', [0, 0, 0], [0.62, 0.05, 0.34]); hinge(d, [0, 0.05, 0.13], 0.4); latch(d, [0.2, 0.05, -0.12]); latch(d, [-0.2, 0.05, -0.12]); }, UP);
  d.block('paint', [0, 0.6, -3.44], [0.3, 0.2, 0.24]).rod('steel', [0, 0.7, -3.54], [0, 0.7, -3.76], 0.045, 12).block('steel', [0, 0.65, -3.77], [0.17, 0.1, 0.1], { ch: 0.016 });

  d.on('turret');
  d.both(() => {
    d.stand([0.82, 0.48, 1.705], [0.24, 0.39, 0.89], () => { d.block('paint', [0, 0, 0], [0.2, 0.03, 0.09], { ch: 0.01 }).handle([0, 0.03, 0], 0.13, 0.03); }, UP);
    d.stand([1.37, 0.55, 1.285], [0.78, 0.25, 0.57], () => {
      d.block('paint', [0, 0, 0], [0.34, 0.07, 0.26], { ch: 0.016 }).bx('coat', [0, 0.072, 0], [0.24, 0.008, 0.17]);
      for (const s of [-1, 1]) d.bolts([s * 0.145, 0.07, -0.09], [s * 0.145, 0.07, 0.09], 3, 0.011);
    }, UP);
    for (const z of [0.42, -0.14]) d.stand([1.74, 0.47, z], [0.96, 0.28, 0], () => { d.handle([0, 0, 0], 0.16, [0, Q, 0], 0.035).nut([0, 0, 0.2], 0.018).nut([0, 0, -0.2], 0.018); });
    akkor(d, [1.17, ROOF, -0.98]);
    d.bar('paint', [1.32, ROOF + 0.05, -1.36], [1.32, ROOF + 0.05, -2.5], 0.1, 0.1);
    launchers(d, [1.4, ROOF + 0.12, -1.93], Q, [-0.48, -0.32, -0.16, 0, 0.16, 0.32, 0.48].map((x): [number, number, number] => [x, 0, x * 0.7]), { r: 0.042, len: 0.2, pitch: 0.55 });
    cage(d, [1.7, 0.12, -0.68], [1.7, 0.12, -2.92], 0.62, 8, { posts: 6 });
    for (const z of [-0.8, -1.5, -2.2, -2.58]) for (const y of [0.2, 0.66]) d.bar('paint', [1.46, y, z], [1.7, y, z], 0.03, 0.02);
    for (const y of [0.2, 0.66]) d.bar('paint', [1.3, y, -2.6], [1.3, y, -2.94], 0.03, 0.02);
    bin(d, [1.565, 0.14, -1.1], [0.62, 0.42, 0.18], [0, Q, 0], { latches: 2 });
    aerial(d, [1.12, ROOF, -2.58], 2.2, [0.03, 0, -0.1]);
    eye(d, [1.3, 0.905, -0.2], 0.9, 1.1); eye(d, [0.3, ROOF, -2.58], 0.5, 1.1);
    d.block('paint', [0.6, ROOF, -1.95], [0.94, 0.026, 0.94], { ch: 0.009 }).handle([0.6, ROOF + 0.026, -1.95], 0.2, 0.03);
    for (const x of [0.2, 1.0]) d.bolts([x, ROOF + 0.026, -2.35], [x, ROOF + 0.026, -1.55], 6, 0.013);
  });
  cage(d, [1.7, 0.12, -2.94], [-1.7, 0.12, -2.94], 0.62, 8, { posts: 8 });
  d.bar('paint', [-1.5, 0.13, -2.78], [1.5, 0.13, -2.78], 0.32, 0.02);
  hatch(d, [-0.64, ROOF, -0.38], 0.3, { scopes: 6, h: 0.08, arc: [-2.1, 2.1] }); hatch(d, [0.62, ROOF, -0.36], 0.28, { scopes: 3, h: 0.05, arc: [-0.8, 0.8] });
  panorama(d, [0.74, 0.885, 0.36], 0.18, 0.56, { box: true });
  station(d, [-0.08, ROOF, -1.03], 0.95);
  d.pane([-0.79, 1.0, 0.91], 0.26, 0.18, { rim: 0.022, depth: 0.05, glass: 'coat' }).pane([-0.52, 1.0, 0.91], 0.13, 0.13, { rim: 0.018, depth: 0.05 });
  d.block('paint', [-0.68, 1.15, 0.6], [0.7, 0.03, 0.72]);
  for (const x of [-1.03, -0.33]) d.bb('paint', [x, 1.0, 1.0], [0.025, 0.27, 0.3], undefined, 0.006);
  dome(d, [0.2, 0.89, 0.42], 0.08, 0.05, 'paint'); dome(d, [-0.1, ROOF, -2.56], 0.085);
  sack(d, 'canvas', [0.7, 0.145, -2.79], [0.6, 0.26, 0.24], { straps: [-0.2, 0.2] }); bedroll(d, 'tarp', [-0.5, 0.24, -2.8], 0.9, 0.1); rucksack(d, [0.1, 0.14, -2.8], [0, Math.PI, 0], 'tan');

  d.on('gun');
  d.bb('rubber', [0, 0, 0.42], [0.78, 0.6, 0.05], 0.02);
  d.block('paint', [0.13, 0.34, 0.6], [0.42, 0.2, 0.38], { ch: 0.016 }).pane([0.13, 0.445, 0.79], 0.28, 0.1, { rim: 0.018, depth: 0.03, glass: 'coat' });
  d.turned('dark', [[0.013, 0.86], [0.013, 1.06], [0, 1.06]], [0.28, 0.02, 0], 8).turned('paint', [[0.05, 0.86], [0.05, 0.94], [0.024, 0.945], [0.024, 0.9]], [0.28, 0.02, 0], 14);

  d.on('barrel');
  d.turned('paint', [[0.2, 0.84], [0.2, 1.1], [0.185, 1.13], [0.14, 1.15], [0.136, 1.42], [0.16, 1.52], [0.172, 1.6], [0.172, 2.22], [0.16, 2.3], [0.122, 2.42], [0.116, 3.3], [0.124, 3.304], [0.124, 3.36], [0.112, 3.364], [0.1, 5.1], [0.1, 5.24], [0.112, 5.245], [0.112, 5.46], [0.1, 5.5], [0.066, 5.5], [0.062, 5.49]], 28);
  d.turned('dark', [[0.062, 5.492], [0.06, 5.15], [0, 5.15]], 16);
  for (const z of [1.62, 2.2]) d.turned('dark', [[0.17, z - 0.008], [0.175, z - 0.008], [0.175, z + 0.008], [0.17, z + 0.008]], 22);
  for (const [z0, z1, r] of [[2.46, 3.26, 0.117], [3.4, 5.06, 0.105]] as const) d.bar('paint', [0, -r, z0], [0, -r, z1], 0.022, 0.012);
  d.block('paint', [0, 0.1, 5.36], [0.08, 0.06, 0.14], { ch: 0.012 });

  return {
    groups: d.build(), stains: [[1.05, 1.3, -3.85, 0.62], [-1.05, 1.3, -3.85, 0.62], [0, 1.98, 6.7, 0.6], [0, DECK, -2.7, -0.45]],
    running: trackGear({
      r: 0.33, z: [2.36, 1.58, 0.8, 0.02, -0.76, -1.54, -2.32], wheel: roadWheel({ r: 0.33, w: 0.56, gap: 0.11, tyre: 0.05, hub: 0.11, dish: 0.06, bolts: 10, seg: 20 }),
      idler: { y: 0.73, z: 3.03, r: 0.3 }, idlerGeo: roadWheel({ r: 0.3, w: 0.52, gap: 0.11, tyre: 0.03, hub: 0.09, dish: 0.06, bolts: 8, seg: 18 }),
      sprocket: { y: 0.73, z: -3.04, r: 0.32 }, sprocketGeo: sprocket(0.32, 0.6, 12),
      rollers: { y: 0.98, z: [1.97, 0.41, -1.15], r: 0.08, w: 0.4 }, link: LINK,
    }),
  };
}
