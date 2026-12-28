import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import type { PartGeo, VehicleModel } from '../../kit.ts';
import { model, opened } from '../detail.ts';
import { number } from '../layout.ts';
import { sprocket, trackGear } from '../running.ts';
import { discWheel } from './bmpgear.ts';
import { flank, MESH, sprutHull } from './spruthull.ts';
import { sprutTurret } from './sprutturret.ts';

const TEETH = 15, DRIVE = 0.304;

function drive(): PartGeo {
  const d = model(), f = 0.102;
  d.stand([0, 0, 0], [1, 0, 0], () => {
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), p = (r: number, s: number): V3 => [x * r - z * s, f + 0.004 - (r > 0.155 ? 0.008 : 0.012), z * r + x * s]; d.panel('black', [p(0.13, -0.018), p(0.13, 0.018), p(0.168, 0.03), p(0.168, -0.03)], 0.01, { ch: 0 }); }
    for (let i = 0; i < TEETH; i++) { const a = ((i + 0.5) / TEETH) * Math.PI * 2; d.vase('black', [[0.02, 0.1365], [0, 0.138]], [Math.cos(a) * 0.226, 0, Math.sin(a) * 0.226], 7); }
  }, [0, 1, 0]);
  for (const [mat, geo] of sprocket(DRIVE, 0.34, TEETH, 0.09)) d.put(mat, geo);
  return d.parts();
}

export function sprutsd(def: GroundDef): VehicleModel {
  const shell = opened(def.plates.filter((p) => !/^(sight|mantlet)/.test(p.id)), 'hull_deck_2', MESH);
  const d = model().plates(shell);
  d.welds(def.plates, /^(hull_(deck|rear|ufp|beak|cheek|side)|turret_(roof|rear|cheek|side|quarter|front))/, 0.02, 0.014);
  sprutHull(d); sprutTurret(d);
  d.on('hull'); number(d, '847', 0.2, flank(1.47, -1) + 0.004, 1.47, -1.05, 0.03);
  return {
    groups: d.build(), stains: [[1.2, 1.15, -3.5, 0.6], [-1.2, 1.15, -3.5, 0.6], [0, 2.0, 6.6, 0.6], [-1, def.turret.pivot[1], -2.8, -0.5]],
    running: trackGear({
      r: 0.29, z: [1.83, 1.125, 0.41, -0.32, -1.03, -1.74, -2.44], wheel: discWheel({ r: 0.29, w: 0.2, tyre: 0.04, hub: 0.055, ribs: 10, dish: 0.024, bolts: 6, seg: 22 }),
      sprocket: { y: 0.69, z: -3.0, r: DRIVE }, sprocketGeo: drive(),
      idler: { y: 0.77, z: 2.64, r: 0.26 }, idlerGeo: discWheel({ r: 0.26, w: 0.18, tyre: 0.022, hub: 0.05, ribs: 8, dish: 0.03, bolts: 6, seg: 20 }),
      rollers: { y: 0.93, z: [1.495, 0.795, 0.05, -0.635, -1.38, -2.1], r: 0.075, w: 0.14 }, link: { w: 0.38, pitch: 0.14, pads: 1, cast: true, horn: 'twin', spread: 0.33 }, arm: { from: [0.17, 0.36], dx: -0.19, w: 0.07, r: 0.042 },
    }),
  };
}
