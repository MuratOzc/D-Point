import type { ArmorPlate } from '../../../../core/types/armour.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { mirror } from '../../../../content/blueprint.ts';
import { at, solid } from '../../../../content/modern/build.ts';
import type { RunningGear } from '../../kit.ts';
import type { Detailer } from '../detail.ts';
import { hinge, latch, scope, towEye, towRope, vent } from '../fittings.ts';
import { ramp } from '../layout.ts';
import { roller } from '../running.ts';
import { dishWheel, LEO2_LINK, padLink, ringSprocket, spots } from './leo2gear.ts';

const Q = Math.PI / 2, UP: V3 = [0, 1, 0], AHEAD: V3 = [0, 0, 1], BACK: V3 = [0, 0, -1], OUT: V3 = [1, 0, 0];
const DECK = 1.58, REAR = -3.7, SCREEN = -4.42, SIDE = 2.1, top = ramp(1.39, 3.08, DECK, 1.5), nose = ramp(1.1, 3.6, 1.39, 3.08);
const fenderY = (z: number): number => 1.31 + (3.61 - z) * 0.129;

export function altayFenders(): ArmorPlate[] {
  const mm = 5;
  return solid('fender_back', 'hull', [1.4, 1.2, 3.1], [
    { id: 'top', at: [[0, 1.44, 2.6], [1, 1.44, 2.6], [0, 1.31, 3.61]], mm }, { id: 'out', at: at(0, 1.86), mm }, { id: 'in', at: at(0, 0.98), mm }, { id: 'under', at: at(1, 1.12), mm }, { id: 'rear', at: at(2, 2.6), mm }, { id: 'front', at: at(2, 3.36), mm },
  ]).flatMap((p) => [p, mirror(p)]);
}
export function slats(d: Detailer, a: V3, b: V3, h: number, rows: number, posts: number): void {
  const at = (k: number, y: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + y, a[2] + (b[2] - a[2]) * k];
  for (let i = 0; i < rows; i++) d.bar('paint', at(0, (h * i) / (rows - 1)), at(1, (h * i) / (rows - 1)), 0.03, 0.018);
  for (let i = 0; i < posts; i++) d.bar('paint', at(i / (posts - 1), -0.012), at(i / (posts - 1), h + 0.012), 0.026, 0.02, a[2] === b[2] ? AHEAD : [1, 0, 0]);
}
function fenderNose(d: Detailer): void {
  const turn = 0.24, edge = (inset: number, y: (z: number) => number): V3[] => {
    const r = turn - inset, x = 1.95 - turn, z = 3.64 - turn, arc = Array.from({ length: 7 }, (_, i): [number, number] => { const a = (i / 6) * Q; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; });
    return [[1.95 - inset, 3.3] as const, ...arc, [0.98, 3.64 - inset] as const].map(([px, pz]): V3 => [px, y(pz), pz]);
  };
  d.skin('paint', [edge(0, () => 1.17), edge(0, (z) => fenderY(z) - 0.09), edge(0.025, (z) => fenderY(z) - 0.03), edge(0.09, fenderY)], [0.6, 0.4, 0.6]);
  d.slab('paint', [...edge(0.09, fenderY), [0.98, fenderY(3.3), 3.3]].reverse() as V3[], 0.02, 0);
  d.skin('rubber', [edge(0.03, () => 1.04), edge(0.012, () => 1.175)], [0.7, 0, 0.7], { both: true });
  d.slab('dark', [...edge(0.02, () => 1.17), [0.98, 1.17, 3.3]] as V3[], 0.01, 0);
}
function lamps(d: Detailer, c: V3): void {
  d.place(c, () => {
    d.prism('paint', [[-0.34, 0.12], [0.05, 0.12], [0.08, 0.09], [0.08, -0.08], [-0.1, -0.1]], 0, 0.44, 0.014).pane([0, 0.005, 0.081], 0.34, 0.11, { rim: 0.022, depth: 0.03, glass: 'dark' });
    for (const x of [-0.08, 0.08]) d.turned('steel', [[0.05, 0.09], [0.05, 0.1], [0.044, 0.1], [0.036, 0.088]], [x, 0.005, 0], 16).turned('lamp', [[0.044, 0.094], [0, 0.1]], [x, 0.005, 0], 16);
  });
}
function lug(d: Detailer, c: V3, s = 1): void {
  d.place(c, () => { d.prism('paint', [[-0.15 * s, -0.03], [0.15 * s, -0.03], [0.05 * s, 0.13 * s], [-0.05 * s, 0.13 * s]], 0, 0.045, 0.008).turned('dark', [[0, -0.0235], [0.03 * s, -0.0235], [0.03 * s, 0.0235], [0, 0.0235]], [0, 0.07 * s, 0], [0, Q, 0], 12); });
}
function bow(d: Detailer): void {
  fenderNose(d); lamps(d, [0.72, 1.2, 3.43]);
  towEye(d, [0.73, 0.86, 3.44], [0.72, 0, 0], 1.35);
  lug(d, [1.03, top.y(3.0), 3.0]);
  d.bar('paint', [1.02, top.y(2.84) + 0.02, 2.84], [0.98, top.y(1.98) + 0.02, 1.98], 0.05, 0.05).bar('paint', [0.98, top.y(1.98) + 0.02, 1.98], [1.7, 1.55, 1.98], 0.05, 0.05);
  for (const [x0, x1, z0, z1] of [[0.42, 0.9, 2.94, 2.04], [0.44, 0.7, 1.9, 1.62]] as const) d.slab('grip', [[x0, top.y(z0) + 0.006, z0], [x1, top.y(z0) + 0.006, z0], [x1, top.y(z1) + 0.006, z1], [x0, top.y(z1) + 0.006, z1]], 0.012, 0);
  for (const [z, l] of [[2.25, 0.4], [2.72, 0.36]] as const) d.place([1.42, top.y(z), z], [0.12, 0, 0], () => { d.cover([0, 0, 0], 0.46, l, 0.02).handle([0, 0.02, 0], 0.2, 0.035); hinge(d, [0, 0.02, -l * 0.45], 0.36); });
  for (let k = 0; k < 6; k++) d.block('track', [0.82 + k * 0.165, top.y(1.74) - 0.004, 1.74], [0.145, 0.075, 0.3], { ch: 0.012 }).block('rubber', [0.82 + k * 0.165, top.y(1.74) + 0.07, 1.74], [0.09, 0.016, 0.2], { ch: 0.004 });
  d.bar('paint', [0.75, top.y(1.74) + 0.075, 1.74], [1.72, top.y(1.74) + 0.075, 1.74], 0.03, 0.03);
  d.stand([1.78, 1.42, 2.82], [0, 0.99, 0.12], () => { d.vase('paint', [[0.045, 0], [0.045, 0.035]], 12).vase('lamp', [[0.036, 0.035], [0.036, 0.075], [0, 0.085]], 12); });
}
function flank(d: Detailer): void {
  const cuts = [3.35, 2.05, 1.28, 0.95, 0.62, 0.29, -0.04, -0.37, -0.7];
  d.skirt(1.9, [[3.35, 1.36], [1.28, 1.6], [-0.7, 1.6], [-0.7, 0.97], [2.9, 0.97], [3.35, 1.1]], cuts, 0.1, { bolts: 0 });
  for (const z of cuts.slice(1, -1)) for (const y of [1.03, 1.17, 1.32, 1.46]) d.stand([1.95, y, z + 0.04], OUT, () => { d.nut([0, 0, 0], 0.011); }, UP);
  for (const z of [2.6, 1.65, 1.1, 0.45, -0.2]) d.bb('paint', [1.88, z > 1.28 ? 1.6 - (z - 1.28) * 0.116 : 1.6, z], [0.1, 0.022, 0.16], 0.006);
  for (const z of [2.3, -0.5]) d.wire('dark', [[1.9, 1.0, z + 0.15], [1.92, 0.8, z + 0.13], [1.92, 0.8, z - 0.13], [1.9, 1.0, z - 0.15]], 0.014, 5, 1).bb('dark', [1.92, 0.8, z], [0.06, 0.024, 0.24], 0.004);
  slats(d, [SIDE, 0.99, SCREEN], [SIDE, 0.99, -1.62], 0.71, 10, 6); slats(d, [SIDE, 0.99, -1.62], [SIDE, 0.99, -0.72], 0.631, 9, 3);
  d.bar('paint', [SIDE, 1.7, -1.62], [SIDE, 1.625, -0.72], 0.045, 0.014).bar('paint', [1.9, 1.06, -0.66], [SIDE + 0.01, 1.06, -0.73], 0.035, 0.025).bar('paint', [1.9, 1.52, -0.66], [SIDE + 0.01, 1.52, -0.73], 0.035, 0.025);
  for (const z of [-1.3, -2.4, -3.5]) for (const y of [1.12, 1.55]) d.bar('paint', [1.8, y, z], [SIDE - 0.01, y, z], 0.035, 0.025);
  for (const x of [1.7, 0.5]) for (const y of [1.1, 1.62]) d.bar('paint', [x, y, REAR], [x, y, SCREEN], 0.035, 0.025);
  for (const z of [-1.35, -2.05, -2.75, -3.35]) d.stand([1.82, 1.36, z], OUT, () => { d.cover([0, 0, 0], 0.4, 0.62, 0.05).handle([0, 0.05, 0.12], 0.14, 0.03); }, AHEAD);
}
function stern(d: Detailer): void {
  towEye(d, [0.76, 0.78, -3.5], [Math.PI - 0.5, 0, 0], 1.35); lug(d, [0.72, 1.6, -3.55], 0.8);
  for (const z of [-2.0, -2.95]) d.place([0.56, DECK, z], () => { vent(d, 0.96, 0.8, 9, 0.06, { slat: 0.05, ribs: 2 }); });
  for (const z of [-1.7, -2.55]) { d.cover([1.36, DECK, z], 0.36, 0.7); hinge(d, [1.19, DECK + 0.016, z], 0.36, [0, Q, 0], 0.01); }
  for (let k = 0; k < 9; k++) d.block('track', [1.7, DECK, -1.55 - k * 0.2], [0.22, 0.075, 0.17], { ch: 0.014 });
  d.bar('paint', [1.6, DECK + 0.08, -1.45], [1.6, DECK + 0.08, -3.25], 0.02, 0.02);
  d.prism('paint', [[REAR + 0.02, 1.46], [REAR - 0.05, 1.46], [REAR - 0.12, 1.36], [REAR - 0.12, 1.0], [REAR - 0.17, 0.96], [REAR - 0.17, 0.9], [REAR + 0.02, 0.9]], 0.46, 0.07, 0.01).rod('steel', [0.39, 1.4, REAR - 0.08], [0.53, 1.4, REAR - 0.08], 0.03, 8);
  d.stand([1.42, 1.18, REAR], BACK, () => { d.cover([0, 0, 0], 0.62, 0.34, 0.04); }, UP);
  d.bb('dark', [1.36, 1.61, REAR - 0.05], [0.46, 0.15, 0.16], 0.012);
  for (const x of [1.22, 1.36, 1.5]) d.pane([x, 1.61, REAR - 0.13], 0.11, 0.095, { rot: [0, Math.PI, 0], rim: 0.008, depth: 0.014, glass: x > 1.45 ? 'lamp' : 'redlamp' });
  towRope(d, [[1.52, DECK + 0.02, -1.0], [1.54, DECK + 0.02, -1.6], [1.54, DECK + 0.02, -2.6], [1.45, DECK + 0.02, -3.45]], 0.016);
}
export function altayHull(d: Detailer): void {
  d.both(() => { bow(d); flank(d); stern(d); });
  slats(d, [-SIDE, 0.99, SCREEN], [SIDE, 0.99, SCREEN], 0.71, 10, 8);
  for (const y of [0.985, 1.46, 1.705]) d.bar('paint', [-SIDE, y, SCREEN], [SIDE, y, SCREEN], 0.05, 0.022);
  for (const x of [-0.86, -0.82, 0.82, 0.86]) d.bar('paint', [x, 0.97, SCREEN - 0.02], [x, 1.72, SCREEN - 0.02], 0.02, 0.03, AHEAD);
  d.prism('paint', [[3.1, 1.4], [3.4, 1.4], [3.44, 1.36], [3.4, 1.18], [3.3, 1.18]], 0, 0.36, 0.014).pane([0, 1.28, 3.425], 0.24, 0.1, { rim: 0.02, depth: 0.03, glass: 'coat' });
  for (const x of [-0.4, -0.2, 0.2, 0.4]) d.stand([x, nose.y(3.52), 3.52], nose.n, () => { d.nut([0, 0, 0], 0.018); });
  d.prism('paint', [[1.5, 1.57], [1.92, 1.5], [1.9, 1.62], [1.8, 1.67], [1.5, 1.67]], 0, 0.66, 0.014);
  for (const [x, w] of [[-0.27, 0.14], [0, 0.34], [0.27, 0.14]] as const) scope(d, [x, 1.565, 1.88], x * -0.9, w, 0.1);
  d.stand([0, 1.14, REAR], BACK, () => { vent(d, 1.94, 0.4, 7, 0.08, { slat: 0.07, ribs: 4, mat: 'dark' }); }, UP);
  d.turned('paint', [[0.13, -0.12], [0.17, -0.1], [0.17, 0.12], [0.15, 0.2], [0.1, 0.26], [0, 0.28]], [1.0, 1.47, REAR - 0.04], [-0.1, Math.PI - 0.5, 0], 20).turned('dark', [[0.09, 0], [0.09, 0.02], [0, 0.02]], [1.12, 1.45, REAR - 0.24], [0.5, Math.PI - 0.5, 0], 14);
  d.stand([0, 0.74, -3.56], BACK, () => { d.block('paint', [0, 0, 0], [0.26, 0.05, 0.24]); }, UP);
  d.rod('steel', [0, 0.74, -3.58], [0, 0.74, -3.8], 0.045, 12).block('steel', [0, 0.69, -3.82], [0.17, 0.1, 0.1], { ch: 0.016 });
  d.block('paint', [-0.5, DECK, -3.58], [0.28, 0.13, 0.18], { ch: 0.02 }).pane([-0.5, DECK + 0.07, -3.67], 0.17, 0.06, { rot: [0, Math.PI, 0], rim: 0.012, depth: 0.02, glass: 'coat' });
  d.stand([0, 1.47, REAR], BACK, () => { d.block('paint', [0, 0, 0], [0.5, 0.04, 0.14]); latch(d, [0.18, 0.04, 0]); latch(d, [-0.18, 0.04, 0]); }, UP);
}
export const altayGear = (): RunningGear => ({
  roadWheels: spots([2.28, 1.5, 0.73, -0.05, -0.82, -1.6, -2.38], 0.425, 0.33),
  wheelGeo: dishWheel({ r: 0.33, w: 0.54, gap: 0.11, tyre: 0.05, hub: 0.07, deep: 0.12, bolts: 10, ring: 0.14, cap: 0.08, seg: 21 }),
  sprocket: { y: 0.79, z: -3.1, r: 0.3064 }, sprocketGeo: ringSprocket(0.335, 0.6, 12, { spokes: 8, hub: 0.17 }),
  idler: { y: 0.8, z: 3.12, r: 0.3 }, idlerGeo: dishWheel({ r: 0.3, w: 0.52, gap: 0.11, tyre: 0.028, hub: 0.07, deep: 0.08, bolts: 8, ring: 0.14, cap: 0.05, seg: 18 }),
  rollers: spots([1.9, 0.34, -1.2], 0.98, 0.08), rollerGeo: roller(0.08, 0.4),
  linkGeo: padLink(LEO2_LINK.w, LEO2_LINK.pitch, { pad: [0.255, 0.155, 0.024], low: 0.05 }), linkPitch: LEO2_LINK.pitch, linkOffset: 0.045, sag: 0.03, grip: LEO2_LINK.pitch / 2,
});
