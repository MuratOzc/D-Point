import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { centroid, polyNormal } from '../../../../content/blueprint.ts';
import type { VehicleModel } from '../../kit.ts';
import { model, type Detailer } from '../detail.ts';
import { aerial, eye, hatch, hinge, latch, machineGun, vent } from '../fittings.ts';
import { across, mid3, sub3, unit3 } from '../soup.ts';
import { bedroll } from '../stowage.ts';
import { leo2Gear } from './leo2gear.ts';
import { leo2Hull } from './leo2hull.ts';

const Q = Math.PI / 2, UP: V3 = [0, 1, 0], BACK: V3 = [0, 0, -1], ROOF = 0.85;

function periscope(d: Detailer): void {
  d.place([-0.22, ROOF, -1.25], () => {
    d.vase('paint', [[0.25, 0], [0.25, 0.03], [0.215, 0.045], [0.215, 0.2], [0.2, 0.225], [0, 0.225]], 24).boltRing([0, 0.03, 0], 0.235, 10, 0.011).vase('dark', [[0.218, 0.13], [0.218, 0.145]], 20);
    d.bb('dark', [0, 0.35, 0], [0.27, 0.25, 0.3], 0.025).pane([0, 0.35, 0.15], 0.17, 0.18, { mat: 'dark', rim: 0.02, depth: 0.02, glass: 'coat' }).both(() => { d.bb('dark', [0.145, 0.34, 0.03], [0.03, 0.2, 0.22], 0.008); });
  });
}
function gunnerSight(d: Detailer): void {
  d.bb('paint', [-0.68, 0.87, 0.56], [0.6, 0.15, 0.6], 0.012).bb('paint', [-0.68, 0.95, 0.56], [0.64, 0.02, 0.66], 0.006);
  d.pane([-0.76, 0.875, 0.86], 0.3, 0.1, { mat: 'dark', rim: 0.018, depth: 0.03, glass: 'coat' }).bb('dark', [-0.46, 0.875, 0.87], [0.12, 0.13, 0.03], 0.004);
  for (const [x, a] of [[-1.02, 0.25], [-0.36, -0.25]] as const) d.bb('paint', [x, 0.87, 0.99], [0.034, 0.17, 0.26], [0, a, 0], 0.006);
}
const PLAN: [x: number, z: number][] = [[1.262, -2.5], [1.262, -3.52], [1.18, -3.68], [1.02, -3.73], [-1.02, -3.73], [-1.18, -3.68], [-1.262, -3.52], [-1.262, -2.5]];
const lidY = (z: number) => ROOF + (z + 2.5) * 0.09;
function rack(d: Detailer): void {
  const LOW = 0.23, END = -3.73, ring = (y: (z: number) => number, by = 0, pts = PLAN): V3[] => pts.map(([x, z]): V3 => [x + Math.sign(x) * by, y(z), z - (z < -3.6 ? by : 0)]);
  d.skin('paint', [ring(() => LOW + 0.05, -0.04), ring(() => LOW + 0.09), ring(lidY)], BACK);
  d.slab('paint', ring(() => LOW + 0.05, -0.04).reverse(), 0.02, 0).slab('paint', ring((z) => lidY(z) - 0.012, 0.014).reverse(), 0.045, 0.01);
  const face = (x: number, y: number, fn: () => void) => d.stand([x, y, END], BACK, fn, UP);
  face(0.72, 0.51, () => { d.block('paint', [0, 0, 0], [0.62, 0.04, 0.37], { ch: 0.012 }).handle([0, 0.04, -0.02], 0.24, 0.045); for (const x of [-0.2, 0.2]) latch(d, [x, 0.04, 0.14], [0, 0, 0], 1.3); });
  face(0.06, 0.51, () => { vent(d, 0.56, 0.32, 9, 0.035, { slat: 0.034, ribs: 0 }); });
  face(-0.44, 0.49, () => { d.block('paint', [0, 0, 0], [0.3, 0.1, 0.36], { ch: 0.012 }).block('paint', [0, 0.1, 0.13], [0.31, 0.012, 0.1], { ch: 0.004 }); });
  const wrap: [number, number][] = [[-0.68, END], ...PLAN.slice(4, 7), [-1.262, -2.62]];
  d.skin('dark', [ring(() => 0.34, 0.006, wrap), ring(() => 0.69, 0.006, wrap)], [-1, 0, -0.5]);
  for (let i = 0; i < 9; i++) d.skin('paint', [0, 0.024].map((q) => ring(() => 0.334 + i * 0.041 + q, 0.018, wrap)), [-1, 0, -0.5]);
  for (const y of [0.32, 0.7]) d.wire('paint', ring(() => y, 0.012, wrap), 0.018, 5, 1);
  for (const [x, z] of [[-0.68, END - 0.012], [-1.274, -2.62], [-1.274, -3.1]] as const) d.bar('paint', [x, 0.31, z], [x, 0.71, z], 0.034, 0.034, [0, 0, 1]);
  for (const x of [-0.6, 0.6]) d.place([x, lidY(-3.1) + 0.034, -3.1], [-0.09, 0, 0], () => { d.cover([0, 0, 0], 1.02, 0.86).handle([0, 0.016, -0.2], 0.2); });
}
function sides(d: Detailer): void {
  const wall = (y: number, z: number, fn: () => void) => d.stand([1.3 - (0.85 - z) * 0.0232, y, z], [1, 0, -0.0232], fn, UP);
  wall(0.44, -1.86, () => { d.bb('paint', [0, 0.05, 0], [1.42, 0.03, 0.04], 0.006); for (const x of [-0.6, 0, 0.6]) d.bb('paint', [x, 0.025, -0.06], [0.05, 0.05, 0.12], 0.006); });
  const pot = (y: number, z: number) => d.place([1.33 - (0.85 - z) * 0.0232, y, z], [0, 0.55, 0], () => {
    d.bb('paint', [0, 0.02, 0], [0.05, 0.16, 0.05], 0.006);
    d.place([0.05, 0.08, 0], [-0.75, 0, 0], () => { d.turned('paint', [[0, -0.09], [0.04, -0.09], [0.046, -0.07], [0.046, 0.02], [0.038, 0.03], [0.038, 0.13], [0.043, 0.135], [0.043, 0.16], [0.03, 0.165], [0, 0.165]], 10).turned('dark', [[0.047, -0.015], [0.047, 0.0]], 10); });
  });
  for (let i = 0; i < 6; i++) pot(0.52, -1.26 - i * 0.228);
  pot(0.3, -2.1); pot(0.3, -2.35);
  aerial(d, [0.99, ROOF, -2.62], 2.3, [0.03, 0, -0.1]);
  d.block('paint', [0.99, ROOF - 0.1, -2.62], [0.16, 0.1, 0.16]);
  eye(d, [1.1, 0.85, -1.2], 0, 1.1); eye(d, [0.98, 0.765, 1.12], 0.9, 1.1);
  d.rod('paint', [1.41, 0.45, 0.85], [1.45, 0.45, 0.85], 0.01, 5).rod('paint', [1.43, 0.45, 0.35], [1.47, 0.45, 0.35], 0.01, 5).rod('paint', [1.44, 0.45, 0.92], [1.48, 0.45, 0.22], 0.014, 6);
  d.block('paint', [1.19, 0.4, -0.5], [0.13, 0.05, 0.06]).block('paint', [1.19, 0.68, -0.5], [0.13, 0.05, 0.06]);
}

export function leopard2a7(def: GroundDef): VehicleModel {
  const d = model().plates(def.plates), plate = (id: string) => def.plates.find((p) => p.id.startsWith(id))!;
  d.welds(def.plates, /^(hull_(deck|rear|ufp)|turret_(roof|rear|side|corner))/, 0.03);
  leo2Hull(d);

  d.on('turret');
  for (const s of ['l', 'r']) {
    for (const f of ['up', 'low']) {
      const p = plate(`wedge_${f}_${s}`).verts, n = polyNormal(p), c = centroid(p), low = [...p].sort((a, b) => Math.abs(a[1] - 0.47) - Math.abs(b[1] - 0.47)).slice(0, 2) as [V3, V3], up = mid3(low[0], low[1], 0.5), into = unit3(sub3(c, up));
      d.panel('paint', p, 0.02, { inset: 0.012, ch: 0.008 });
      for (let i = 0; i < 6; i++) { const at = mid3(low[0], low[1], 0.09 + i * 0.164); d.stand(across(at, n, 0.02, into, 0.075), n, () => { d.vase('paint', [[0.028, 0], [0.028, 0.006], [0, 0.006]], 10).nut([0, 0.006, 0], 0.014); }); if (i % 2) d.stand(across(at, n, 0.02, into, f === 'up' ? 0.38 : 0.45), n, () => { d.nut([0, 0, 0], 0.014); }); }
    }
    const [a, b] = [[0.44, 0.47, 2.32], [1.35, 0.47, 1.56]].map(([x, y, z]): V3 => [s === 'l' ? x! : -x!, y!, z!]) as [V3, V3];
    d.bar('paint', a, b, 0.05, 0.034);
  }
  d.both(() => { sides(d); });
  for (const p of def.plates) if (p.id.startsWith('module_side')) { d.panel('paint', p.verts, 0.016, { inset: 0.01, ch: 0.006 }); const n = polyNormal(p.verts), c = centroid(p.verts); for (const v of p.verts) d.stand(across(mid3(v, c, 0.13), n, 0.016, n, 0), n, () => { d.nut([0, 0, 0], 0.015); }, UP); }
  d.both(() => { d.bar('dark', [1.396, 0.12, 0.75], [1.396, 0.775, 0.75], 0.012, 0.02, [1, 0, 0]); });
  for (const s of [1, -1]) d.place([s * 1.436, 0.62, 0.2], [0, s * (Q - 0.078), 0], () => { d.digits('31', 0.2, 'white'); });
  hatch(d, [-0.64, ROOF, -0.58], 0.3, { scopes: 6, h: 0.08, arc: [-2.1, 2.1] }); hatch(d, [0.62, ROOF, -0.58], 0.28, { scopes: 2, h: 0.05, arc: [-0.8, 0.8] });
  periscope(d); gunnerSight(d); rack(d);
  d.hoop('dark', [0.62, ROOF + 0.075, -0.58], 0.37, 0.016, 26);
  d.place([0.3, ROOF + 0.07, -0.36], () => { d.post('dark', [0, 0, 0], 0.024, 0.14, 8).bb('dark', [0, 0.16, 0], [0.07, 0.06, 0.12], 0.006); }).place([0.3, ROOF + 0.27, -0.26], [0, -0.05, 0], () => { machineGun(d, 0.62, { box: 1, jacket: true }); });
  for (const x of [0.42, 0.93]) { d.block('paint', [x, ROOF, -1.9], [0.48, 0.02, 1.16], { ch: 0.008 }); for (const s of [-1, 1]) d.bolts([x + s * 0.2, ROOF + 0.02, -2.42], [x + s * 0.2, ROOF + 0.02, -1.38], 5, 0.013); }
  d.cover([-0.72, ROOF, -2.02], 0.94, 0.8).handle([-0.72, ROOF + 0.016, -1.8], 0.2).handle([-0.72, ROOF + 0.016, -2.24], 0.2); hinge(d, [-0.72, ROOF + 0.016, -1.66], 0.5); latch(d, [-0.4, ROOF + 0.016, -2.36]);
  bedroll(d, 'net', [0.0, ROOF, -2.35], 0.5, 0.06, { rot: [0, Q, 0] });
  d.coat(plate('turret_roof_front'), [[0.2, 1.1], [0.95, 1.1], [1.2, 0.8], [1.2, 0.0], [0.2, 0.0]]).coat(plate('turret_roof_front'), [[-0.26, 1.1], [0.14, 1.1], [0.14, 0.0], [-0.26, 0.0]]);

  d.on('gun');
  d.stand([0, 0.21, 1.177], [0, 0.867, 0.498], () => { d.block('paint', [0, 0, 0], [0.62, 0.018, 0.3]).bolts([-0.26, 0.018, 0.1], [0.26, 0.018, 0.1], 5, 0.014).bolts([-0.26, 0.018, -0.1], [0.26, 0.018, -0.1], 5, 0.014); });
  d.rod('dark', [0.28, 0.1, 1.3], [0.28, 0.1, 1.42], 0.03, 10);

  d.on('barrel');
  d.turned('paint', [[0.15, 1.0], [0.15, 1.5], [0.17, 1.54], [0.185, 1.58], [0.19, 1.66], [0.19, 2.04], [0.172, 2.16], [0.136, 2.22], [0.13, 2.28], [0.118, 2.285], [0.112, 3.24], [0.12, 3.245], [0.12, 3.31], [0.108, 3.315], [0.102, 4.98], [0.122, 4.985], [0.124, 5.1], [0.106, 5.12], [0.1, 5.14], [0.098, 5.43], [0.092, 5.45], [0.064, 5.45], [0.06, 5.44]], 28);
  d.turned('dark', [[0.0605, 5.445], [0.06, 5.1], [0, 5.1]], 16);
  d.turned('dark', [[0.187, 1.67], [0.192, 1.67], [0.192, 1.684], [0.187, 1.684]], 22);
  for (const [z0, z1, r] of [[2.42, 3.2, 0.117], [3.36, 4.94, 0.107]] as const) d.bar('paint', [0, -r, z0], [0, -r, z1], 0.022, 0.012);

  return { groups: d.build(), stains: [[1.0, 1.05, -4.0, 0.5], [-1.0, 1.05, -4.0, 0.5], [0, 2.0, 6.95, 0.6], [0, 1.78, -3.06, -0.45]], running: leo2Gear() };
}
