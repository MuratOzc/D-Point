import * as THREE from 'three';
import type { V3 } from '../../../../core/types/ids.ts';
import { M24_BOW, m24Half, m24Slant } from '../../../../content/ww2/usa/m24hull.ts';
import type { Shop } from '../shop.ts';
import { m24Link } from './m24gear.ts';

const B = M24_BOW, FENDER = 1.25, RIM = 1.5, HALF = Math.PI / 2, SHEET = 0.034, CUT = 1.1;
export const M24_GLACIS = Math.atan2(B.brow - B.edge, B.nose - B.browZ);
export const m24GlacisY = (z: number, ahead = 0): number => B.edge + (B.nose + ahead - z) * Math.tan(M24_GLACIS);

export type Plane = readonly [V3, V3, V3];
/** Builds on a slanted plate: x and z are places in the vehicle, up is the outer side of the plate. */
export function onPlane(s: Shop, [a, b, c]: Plane, x: number, z: number, f: () => void): void {
  const A = new THREE.Vector3(...a), n = new THREE.Vector3(...b).sub(A).cross(new THREE.Vector3(...c).sub(A)).normalize();
  if (n.y < 0) n.negate();
  const y = A.y - ((x - A.x) * n.x + (z - A.z) * n.z) / n.y;
  s.under(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n), new THREE.Vector3(1, 1, 1)), f);
}

export function m24Shield(s: Shop, a: number, o: { ribs: number[]; seams: number[]; tail?: number }): void {
  const t = o.tail ?? 0, [f, r] = [2.2 + a, -2.15 - a + t], root = m24Half(FENDER) - 0.02, y = FENDER;
  s.leaf('paint', [[root, y, f - 0.18], [CUT, y, f], [RIM, y, f], [RIM, y, r], [root, y, r]], SHEET, 0.008);
  const [front, rear] = [[[y, f], [1.135, f + 0.24], [0.985, f + 0.36]], [[y, r], [1.053, r - 0.235], [0.893, r - 0.272]]] as [number, number][][];
  for (const [e, k] of [[front, 1], [rear, -1]] as const) {
    const root = k > 0 ? CUT : m24Half(FENDER) - 0.02;
    for (let i = 0; i < 2; i++) {
      const [p, q] = [e[i]!, e[i + 1]!], quad: V3[] = [[root, p[0], p[1]], [root, q[0], q[1]], [RIM, q[0], q[1]], [RIM, p[0], p[1]]];
      s.leaf('paint', k > 0 ? quad : quad.reverse(), SHEET, 0.008);
    }
    const [y1, z1] = e[1]!, n: V3 = [0, 0.25, k];
    s.slab('paint', [(root + RIM) / 2, y1 - 0.022, z1 + k * 0.006], [RIM - root, 0.05, 0.02], [k * -0.25, 0, 0], 0.004).bolts([root + 0.06, y1 - 0.02, z1 + k * 0.016], [RIM - 0.06, y1 - 0.02, z1 + k * 0.016], 3, n, 0.014);
  }
  const [A, B0, C, D, E]: V3[] = [[m24Half(y) - 0.02, y, f - 0.18], [m24Half(0.99) - 0.01, 0.99, 2.5 + a], [CUT, front[2]![0], front[2]![1]], [CUT, front[1]![0], front[1]![1]], [CUT, y, f]];
  s.leaf('paint', [A!, B0!, D!, E!], 0.02, 0.008).leaf('paint', [B0!, C!, D!], 0.02, 0.008);
  const outline: [number, number][] = [...front, [0.775, f + 0.05], [0.866, 0.92 + a], [0.857, -0.93 - a + t], [0.697, r], rear[2]!, rear[1]!, rear[0]!];
  s.leaf('paint', outline.map(([h, z]): V3 => [RIM, h, z]), SHEET, 0.008);
  s.block('paint', [RIM + 0.006, y - 0.03, (f + r) / 2], [0.012, 0.075, f - r], 'XYy', { Y: 0.5 }).bolts([RIM + 0.012, y - 0.03, f - 0.08], [RIM + 0.012, y - 0.03, r + 0.08], Math.round((f - r) / 0.27), [1, 0, 0], 0.012);
  for (const z of o.seams) s.block('paint', [RIM + 0.003, 1.03, z], [0.006, 0.33, 0.02], 'XZz').bolts([RIM + 0.004, 1.13, z + 0.03], [RIM + 0.004, 0.93, z + 0.03], 3, [1, 0, 0], 0.01);
  for (const z of o.ribs) s.leaf('paint', [[root - 0.02, y, z], [RIM - 0.08, y, z], [RIM - 0.08, y + 0.02, z], [root + 0.02, y + 0.13, z]], SHEET);
}

const LID: [number, number][] = [[0.34, 0.04], [0.27, 0.21], [0.12, 0.275], [-0.1, 0.24], [-0.25, 0.16], [-0.345, 0.09], [-0.34, 0.03], [-0.24, -0.03], [-0.2, -0.17], [-0.09, -0.265], [0.12, -0.25], [0.28, -0.14]];
const lid = (k: number, y: number, h: number): THREE.BufferGeometry => {
  const shape = new THREE.Shape(new THREE.SplineCurve([...LID, LID[0]!].map(([x, z]) => new THREE.Vector2(x * k, z * k))).getPoints(22));
  return new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1, curveSegments: 1 }).rotateX(HALF).translate(0, y, 0);
};
function hatch(s: Shop) {
  s.add('hull', 'cast', lid(1.03, 0.012, 0.012)).add('hull', 'paint', lid(0.97, 0.05, 0.03));
  s.turn('cast', [[0.145, 0.055], [0.145, 0.075], [0.125, 0.082], [0.12, 0.066], [0, 0.066]], 24, [0, 0, 0.03]).scope([0, 0.06, 0.03], 0, [0.18, 0.06, 0.09]);
  s.path('paint', [[-0.12, 0.07, 0.13], [-0.12, 0.15, 0.14], [0.12, 0.15, 0.14], [0.12, 0.07, 0.13]], 0.01, 5, 0.1, 2).slab('cast', [-0.31, 0.062, 0.06], [0.06, 0.03, 0.05], 0.01);
}

function lamp(s: Shop) {
  s.slab('paint', [0, 0, 0.02], [0.2, 0.014, 0.06], [M24_GLACIS, 0, 0], 0.004).rod('paint', [0, -0.03, 0.02], [0, 0.03, 0.02], 0.016, 7).lamp([0, 0.08, 0.02], 0.07);
  const w = 0.15;
  s.path('paint', [[-w, 0.02, 0], [-w, -0.03, 0.09], [-w, 0.17, 0.1], [w, 0.17, 0.1], [w, -0.03, 0.09], [w, 0.02, 0]], 0.011, 6, 0.12, 4);
}

export function m24Front(s: Shop, ahead: number, o: { corners?: boolean; lift?: number; lampX?: number } = {}): void {
  const { edge, nose, brow, browZ, roof, apex, apexZ, roofZ } = B, z = (v: number) => v + ahead, slant = m24Slant(ahead);
  s.weld([-m24Half(edge), edge, z(nose) + 0.003], [m24Half(edge), edge, z(nose) + 0.003], 0.013).weld([-apex, roof, z(apexZ)], [apex, roof, z(apexZ)], 0.01);
  s.turn('cast', [[0.135, 0], [0.13, 0.035], [0.1, 0.055], [0, 0.062]], 24, [0, roof, z(1.36)]);
  s.both((k) => {
    s.weld([m24Half(edge), edge, z(nose)], [m24Half(brow), brow, z(browZ)], 0.012).weld([m24Half(brow), brow, z(browZ)], [apex, roof, z(apexZ)], 0.01).weld([m24Half(brow), brow, z(browZ)], [m24Half(roof), roof, z(roofZ)], 0.011);
    const lz = z(2.17) - (o.lift ?? 0);
    s.at([k > 0 ? (o.lampX ?? 0.7) : 0.9, m24GlacisY(lz, ahead) , lz], () => { lamp(s); });
    s.eye([0.9, m24GlacisY(z(1.83), ahead) + 0.02, z(1.83)], [M24_GLACIS, 0, 0], 0.055, 0.017);
    s.at([0.59, 0.62, z(2.12)], [Math.PI / 4, 0, 0], () => { s.slab('cast', [0, 0, 0.03], [0.045, 0.19, 0.13], 0.02).shackle([0, -0.04, 0.07], [0, 0, 0], 1.05); });
    s.handle([0.66, 0.86, z(2.36)], [0.86, 0.86, z(2.36)], [0, -0.7, 0.7], 0.07, 0.012);
    if (o.corners) s.at([0.81, 0.8, z(2.306)], [0.795, 0, 0], () => {
      for (const y of [0.13, 0, -0.13]) s.slab('cast', [0, y, 0.022], [0.2, 0.12, 0.045], 0.012).bolts([-0.07, y, 0.045], [0.07, y, 0.045], 3, [0, 0, 1], 0.016, 0.016);
    });
    onPlane(s, slant, 0.58, z(1.36), () => { hatch(s); });
    onPlane(s, slant, 0.72, z(1.01), () => {
      s.turn('paint', [[0.11, -0.03], [0.105, 0.03], [0.08, 0.05], [0, 0.055]], 20);
      s.path('paint', [[0, 0.05, 0], [-0.03, 0.085, 0.1], [-0.06, 0.07, 0.23]], 0.036, 8, 0.3, 3);
    });
  });
}
const shoe = m24Link();
export function m24Shoes(s: Shop, c: V3, n: number, rot: V3 = [0, 0, 0]): void {
  s.at(c, rot, () => {
    for (let i = 0; i < n; i++) s.at([0, 0.03, (i - (n - 1) / 2) * 0.15], [Math.PI, 0, 0.02 * (i % 2)], () => { for (const [mat, g] of shoe) s.add('hull', mat, g); });
    s.block('paint', [0, 0.075, 0], [0.04, 0.012, n * 0.15 + 0.06], 'XxYZz');
  });
}
