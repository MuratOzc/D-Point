import type { V3 } from '../../../../core/types/ids.ts';
import { M24_BOW, M24_TRACK, m24Half } from '../../../../content/ww2/usa/m24hull.ts';
import type { RunningGear } from '../../kit.ts';
import { guardedLamp } from '../american.ts';
import { row, spareLink, sprocket, steelLink, swingArm, twinWheel, type LinkOptions } from '../running.ts';
import type { Shop } from '../shop.ts';

const B = M24_BOW, FENDER = 1.25, RIM = 1.5;
export const M24_GLACIS = Math.atan2(B.brow - B.edge, B.nose - B.browZ), M24_BROW = Math.atan2(B.roof - B.brow, B.browZ - B.roofZ);
export const m24GlacisY = (z: number, ahead = 0): number => B.edge + (B.nose + ahead - z) * Math.tan(M24_GLACIS);
export const M24_LINK: LinkOptions = { w: M24_TRACK, pitch: 0.1397, horns: [0], hornH: 0.09, hornW: 0.06, bars: 'double', lugs: 5 };

export interface M24Gear { ahead: number; step: number; rollers: number[] }
const AXLE = 0.387, R = 0.324, PIVOT: [number, number] = [0.13, 0.33], SPROCKET = { y: 0.75, z: 2.13, r: 0.263 }, IDLER = { y: 0.71, z: -2.08, r: 0.285 };
const wheelZ = (g: M24Gear) => row(5, 0.026 + g.step * 2, g.step, AXLE, R).map((w) => w.z);

export function m24Running(g: M24Gear): RunningGear {
  const z0 = 0.026 + g.step * 2;
  return {
    roadWheels: row(5, z0, g.step, AXLE, R), wheelGeo: twinWheel(R, 0.115, 0.075, { hub: 0.1, tyre: 0.05, bolts: 10, ribs: 0, cap: 0.05, seg: 28 }),
    sprocket: { ...SPROCKET, z: SPROCKET.z + g.ahead }, sprocketGeo: sprocket({ r: 0.262, tip: 0.324, n: 13, x: 0.165, w: 0.032, hub: 0.11, holes: 8, bolts: 12, cap: 0.05, out: 0.185 }),
    idler: { ...IDLER, z: IDLER.z - g.ahead }, idlerGeo: twinWheel(IDLER.r, 0.105, 0.075, { hub: 0.09, tyre: 0.04, bolts: 8, ribs: 0, cap: 0.045, seg: 26 }),
    rollers: g.rollers.map((z) => ({ y: 0.9, z, r: 0.115 })), rollerGeo: twinWheel(0.115, 0.09, 0.075, { hub: 0.05, tyre: 0.03, bolts: 0, cap: 0.02, seg: 13 }),
    arms: [{ spots: row(5, z0, g.step, AXLE, R, -0.22), geo: swingArm(PIVOT, 0.075, 0.11, 0.08), from: PIVOT }],
    linkGeo: steelLink(M24_LINK), linkPitch: M24_LINK.pitch, linkOffset: 0.026, sag: 0.04,
  };
}
export function m24Suspension(s: Shop, g: M24Gear): void {
  const zs = wheelZ(g), at = (y: number, z: number): V3 => [m24Half(y), y, z];
  for (const [i, z] of zs.entries()) {
    s.spin('base', [[0.115, 0], [0.11, 0.06], [0.07, 0.08], [0, 0.08]], 16, at(AXLE + PIVOT[0], z + PIVOT[1]));
    if (i !== 2) { const k = i < 2 ? -1 : 1; s.rod('base', [1.03, 0.62, z + k * 0.08], [1.03, 0.92, z + k * 0.27], 0.036, 9).rod('steel', [1.03, 0.5, z + k * 0.01], [1.03, 0.62, z + k * 0.08], 0.02, 7).slab('base', [1.0, 0.94, z + k * 0.28], [0.12, 0.09, 0.09], 0.015); }
    s.slab('base', [0.98, 0.79, z + 0.03], [0.14, 0.09, 0.1], 0.015);
  }
  for (const z of g.rollers) s.slab('base', [1.03, 0.9, z], [0.16, 0.08, 0.09], 0.015);
  s.spin('cast', [[0.25, 0], [0.24, 0.05], [0.16, 0.09], [0, 0.09]], 22, at(SPROCKET.y, SPROCKET.z + g.ahead)).slab('cast', [0.96, 0.66, IDLER.z - g.ahead + 0.16], [0.1, 0.12, 0.36], [0.2, 0, 0], 0.03);
}
export function m24Shield(s: Shop, a: number, ribs: number[], seams: number[]): void {
  const [f, r] = [2.14 + a, -2.22 - a], root = m24Half(FENDER) - 0.01, y = FENDER;
  s.slab('paint', [(root + RIM) / 2, y - 0.005, (f + r) / 2], [RIM - root, 0.01, f - r]);
  for (const [e, k] of [[f, 1], [r, -1]] as const) {
    const flap: V3[] = [[root, y, e], [root, y - 0.19, e + k * 0.29], [RIM, y - 0.19, e + k * 0.29], [RIM, y, e]], tip: V3[] = [[root, y - 0.19, e + k * 0.29], [root, y - 0.283, e + k * 0.35], [RIM, y - 0.283, e + k * 0.35], [RIM, y - 0.19, e + k * 0.29]];
    for (const p of [flap, tip]) s.leaf('paint', k > 0 ? p : [...p].reverse(), 0.008);
    s.bolts([root + 0.06, y - 0.17, e + k * 0.262], [RIM - 0.06, y - 0.17, e + k * 0.262], 4, [0, 0.8, k * 0.55], 0.011);
  }
  const lower: [number, number][] = [[r - 0.31, y - 0.275], [r - 0.04, 0.77], [-0.99 - a, 0.91], [0.95 + a, 0.91], [f + 0.06, 0.757], [f + 0.35, y - 0.283]];
  s.leaf('paint', [[f, y], [f + 0.29, y - 0.19], ...[...lower].reverse(), [r - 0.29, y - 0.19], [r, y]].map(([z, h]): V3 => [RIM, h, z]), 0.008);
  s.block('paint', [RIM + 0.006, y - 0.035, (f + r) / 2], [0.01, 0.07, f - r], 'XYy', { Y: 0.5 }).bolts([RIM + 0.012, y - 0.035, f - 0.08], [RIM + 0.012, y - 0.035, r + 0.08], Math.round((f - r) / 0.36), [1, 0, 0], 0.011);
  for (const z of seams) { s.block('paint', [RIM + 0.005, 1.05, z], [0.01, 0.28, 0.05], 'XZz').bolts([RIM + 0.01, 1.14, z], [RIM + 0.01, 0.95, z], 3, [1, 0, 0], 0.01); }
  for (let z = f - 0.25; z > r; z -= 0.66) s.block('paint', [RIM + 0.012, 1.16, z], [0.012, 0.16, 0.035], 'XZzy').stud([RIM + 0.018, 1.11, z], [1, 0, 0], 0.01, 0.008);
  for (const z of ribs) s.leaf('paint', [[root, y, z], [RIM - 0.03, y, z], [RIM - 0.03, y + 0.02, z], [root + 0.035, y + 0.15, z]], 0.01);
}
export function m24Front(s: Shop, ahead: number, open = false): void {
  const { edge, nose, brow, browZ, roof, roofZ } = B, z = (v: number) => v + ahead;
  s.weld([-m24Half(edge), edge, z(nose) + 0.003], [m24Half(edge), edge, z(nose) + 0.003], 0.013).weld([-m24Half(brow), brow + 0.003, z(browZ)], [m24Half(brow), brow + 0.003, z(browZ)], 0.011);
  s.both((k) => {
    s.weld([m24Half(edge), edge, z(nose)], [m24Half(brow), brow, z(browZ)], 0.012).weld([m24Half(brow), brow, z(browZ)], [m24Half(roof), roof, z(roofZ)], 0.011);
    guardedLamp(s, [0.87, m24GlacisY(z(2.14), ahead), z(2.14)], M24_GLACIS, k > 0);
    s.eye([0.93, m24GlacisY(z(1.82), ahead) + 0.02, z(1.82)], [M24_GLACIS, 0, 0], 0.045, 0.015);
    s.at([0.55, 0.62, z(2.12)], [Math.PI / 4, 0, 0], () => { s.slab('cast', [0, 0, 0.02], [0.1, 0.17, 0.09], 0.02).shackle([0, -0.03, 0.06], [0, 0, 0], 1.05); });
    s.handle([0.66, 0.84, z(2.34)], [0.86, 0.84, z(2.34)], [0, -0.7, 0.7], 0.07, 0.011);
    s.at([0.53, brow + (browZ - 1.3) * Math.tan(M24_BROW), z(1.3)], [M24_BROW, 0, 0], () => {
      s.turn('dark', [[0.31, 0], [0.31, 0.006], [0, 0.006]], 26);
      const away = open && k > 0;
      s.at(away ? [0.44, 0.02, -0.06] : [0, 0, 0], [0, away ? 0.5 : 0, 0], () => { hatch(s); });
      s.path('paint', [[0.1, 0.05, -0.2], [0.26, 0.07, -0.3], [away ? 0.4 : 0.34, 0.02, -0.38]], 0.028, 7).turn('paint', [[0.06, -0.01], [0.055, 0.05], [0, 0.06]], 14, [0.34, 0, -0.38]);
    });
  });
}
function hatch(s: Shop) {
  s.turn('cast', [[0.292, 0], [0.292, 0.025], [0.27, 0.045], [0.16, 0.06], [0, 0.062]], 30).turn('paint', [[0.13, 0.055], [0.13, 0.075], [0.115, 0.082], [0, 0.082]], 20, [0, 0, 0.06]);
  s.scope([0, 0.078, 0.07], 0, [0.17, 0.06, 0.1]).handle([-0.17, 0.052, -0.13], [-0.03, 0.055, -0.16], [0, 1, 0], 0.03);
}
export function m24Shoes(s: Shop, c: V3, n: number, rot: V3 = [0, 0, 0]): void {
  s.at(c, rot, () => { for (let i = 0; i < n; i++) s.at([0, 0.03, (i - (n - 1) / 2) * 0.15], [Math.PI, 0, 0.02 * (i % 2)], () => { spareLink(s, { ...M24_LINK, spare: true }); }); s.block('paint', [0, 0.075, 0], [0.04, 0.012, n * 0.15 + 0.06], 'XxYZz'); });
}
