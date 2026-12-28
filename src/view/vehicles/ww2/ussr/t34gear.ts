import * as THREE from 'three';
import type { PartGeo, RunningGear } from '../../kit.ts';
import { part, swingArm, t34Link } from '../running.ts';
import type { Shop } from '../shop.ts';

const HALF = Math.PI / 2, WHEELS = [1.93, 0.99, -0.02, -0.9, -1.81], R = 0.415, AXLE = 0.472;
type Holes = [n: number, at: number, r: number, phase: number][];

function plateDisc(s: Shop, x: number, out: number, bore: number, holes: Holes, seg: number) {
  const shape = new THREE.Shape().absarc(0, 0, out, 0, Math.PI * 2, false) as THREE.Shape;
  shape.holes.push(new THREE.Path().absarc(0, 0, bore, 0, Math.PI * 2, true));
  for (const [n, at, r, phase] of holes) for (let i = 0; i < n; i++) {
    const a = phase + (i / n) * Math.PI * 2;
    shape.holes.push(new THREE.Path().absarc(Math.cos(a) * at, Math.sin(a) * at, r, 0, Math.PI * 2, true));
  }
  s.at([x, 0, 0], [0, HALF, 0], () => { s.add(s.g, 'base', new THREE.ShapeGeometry(shape, seg)); });
}
const inner = (s: Shop, mat: 'rubber' | 'steel', r: number, tyre: number, x0: number, x1: number) => {
  s.spin(mat, [[r - tyre, x0], [r, x0], [r, x1], [r - tyre, x1]], 20);
  s.spin('base', [[0.05, x0 + 0.03], [r - tyre, x0 + 0.004]], 14).spin('base', [[r - tyre, x1 - 0.02], [0.08, x1 - 0.04]], 14);
};

const wheel = (): PartGeo => part((s) => {
  const ri = R - 0.058;
  inner(s, 'rubber', R, 0.058, -0.21, -0.05);
  s.spin('rubber', [[ri, 0.05], [R, 0.05], [R, 0.196], [R - 0.014, 0.21], [ri, 0.21]], 28);
  s.spin('base', [[ri + 0.001, 0.206], [ri - 0.02, 0.208], [ri - 0.026, 0.15]], 28).spin('dark', [[ri, 0.1], [0.08, 0.1]], 14);
  plateDisc(s, 0.152, ri - 0.024, 0.1, [[12, 0.272, 0.052, Math.PI / 12], [12, 0.175, 0.02, Math.PI / 12]], 5);
  s.spokes(12, () => { s.block('base', [0.168, 0.225, 0], [0.04, 0.22, 0.018], 'XZz'); });
  s.spin('base', [[0.124, 0.15], [0.122, 0.186], [0.1, 0.19], [0.096, 0.215], [0.078, 0.24], [0.045, 0.254], [0, 0.258]], 20);
  s.spokes(6, () => { s.stud([0.188, 0.111, 0], [1, 0, 0], 0.012, 0.01, 'base'); });
});
const idler = (r: number): PartGeo => part((s) => {
  inner(s, 'steel', r, 0.03, -0.2, -0.06);
  s.spin('steel', [[r - 0.03, 0.06], [r, 0.06], [r, 0.2], [r - 0.03, 0.2]], 26);
  s.spin('base', [[r - 0.03, 0.196], [r - 0.034, 0.15]], 26).spin('dark', [[r - 0.03, 0.09], [0.06, 0.09]], 14);
  plateDisc(s, 0.15, r - 0.03, 0.07, [[10, 0.165, 0.034, Math.PI / 10]], 5);
  s.spokes(10, () => { s.block('base', [0.168, 0.15, 0], [0.04, 0.13, 0.018], 'XZz'); });
  s.spin('base', [[0.098, 0.15], [0.094, 0.19], [0.075, 0.2], [0.066, 0.222], [0, 0.23]], 18);
  s.spokes(6, () => { s.stud([0.192, 0.084, 0], [1, 0, 0], 0.011, 0.01, 'base'); });
});
const sprocket = (r: number): PartGeo => part((s) => {
  inner(s, 'steel', r, 0.03, -0.205, -0.075);
  s.spin('steel', [[r - 0.022, 0.075], [r, 0.075], [r, 0.205], [r - 0.022, 0.205]], 32);
  s.spin('base', [[r - 0.022, 0.203], [r - 0.026, 0.19]], 32).spin('dark', [[r - 0.03, 0.1], [0.06, 0.1]], 14);
  plateDisc(s, 0.19, r - 0.022, 0.08, [[6, 0.188, 0.06, 0]], 9);
  s.spokes(6, () => {
    s.spin('base', [[0.07, 0.19], [0.07, 0.198], [0.06, 0.198], [0.06, 0.15]], 12, [0, 0.188, 0]);
    s.rod('steel', [-0.1, r - 0.075, 0], [0.1, r - 0.075, 0], 0.042, 8);
  });
  s.spokes(6, () => { s.block('base', [0.196, 0.15, 0], [0.026, 0.12, 0.03], 'XZz').bolt([0.19, r - 0.055, 0], [1, 0, 0], 0.026, 0.02, 'base'); }, Math.PI / 6);
  s.spin('base', [[0.098, 0.19], [0.096, 0.222], [0.074, 0.23], [0.066, 0.258], [0.04, 0.27], [0, 0.272]], 20);
  s.spokes(6, () => { s.stud([0.224, 0.084, 0], [1, 0, 0], 0.012, 0.01, 'base'); });
});

export const t34Running = (): RunningGear => ({
  roadWheels: WHEELS.map((z) => ({ y: AXLE, z, r: R })),
  arms: [{ spots: WHEELS.map((z) => ({ y: AXLE, z, r: R, dx: -0.265 })), geo: swingArm([0.17, -0.24], 0.08, 0.11), from: [0.17, -0.24] }],
  idler: { y: 0.67, z: 2.64, r: 0.25 }, sprocket: { y: 0.645, z: -2.56, r: 0.3 },
  wheelGeo: wheel(), idlerGeo: idler(0.25), sprocketGeo: sprocket(0.3),
  linkGeo: t34Link(0.5, 0.172), linkPitch: 0.344, linkOffset: 0.022, sag: 0.1, grip: 0.086,
});
