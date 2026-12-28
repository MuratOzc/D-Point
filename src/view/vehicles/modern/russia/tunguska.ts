import type { GroundDef } from '../../../../core/types/vehicles.ts';
import { TUNGUSKA } from '../../../../content/modern/russia/tunguska.ts';
import type { PartGeo, VehicleModel } from '../../kit.ts';
import { model, opened } from '../detail.ts';
import { roadWheel, sprocket, trackGear } from '../running.ts';
import { tungHull } from './tunghull.ts';
import { searchRadar, tungTurret } from './tungturret.ts';

const Q = Math.PI / 2, W = TUNGUSKA.ws, PITCH = 0.15;

function link(): PartGeo {
  const d = model(), w = 0.49;
  d.bx('track', [0, 0.002, 0], [w * 0.84, 0.026, PITCH * 0.78]);
  d.both(() => {
    d.block('track', [w * 0.455, -0.026, 0], [0.05, 0.05, PITCH * 0.94], { top: [0.044, PITCH * 0.8], ch: 0, edge: 0.6 });
    d.block('track', [0.075, 0.014, 0], [0.026, 0.085, PITCH * 0.5], { top: [0.016, PITCH * 0.24], ch: 0, edge: 0.7 });
    d.block('track', [w * 0.2, -0.008, 0.03], [w * 0.34, 0.03, 0.022], { rot: [Math.PI, 0.16, 0], ch: 0, edge: 0.7 });
  });
  d.block('track', [0, -0.008, -0.04], [w * 0.8, 0.026, 0.022], { rot: [Math.PI, 0, 0], ch: 0, edge: 0.7 });
  return d.parts();
}

export function tunguska(def: GroundDef): VehicleModel {
  const shell = opened(def.plates, 'hull_deck_2', { x: [0.75, 1.35], z: [-2.67, -1.21] });
  const d = model().plates(shell);
  d.welds(def.plates, /^(hull_(deck|rear|ufp|shelf|nose|side|cheek)|turret_(roof|rear|side|corner|front|bevel))/, 0.024, 0.016);
  tungHull(d);
  tungTurret(d);
  d.on('hull');
  for (const [s, y, z, h] of [[1, 1.44, 0.74, 0.17], [-1, 1.53, 0.45, 0.22]] as const) d.place([s * (W + 0.004), y, z], [0, s * Q, 0], () => { d.digits('209', h, 'white'); });
  return {
    groups: d.build(), nodes: [searchRadar()], stains: [[-0.9, 1.42, -4.05, 0.7], [1.05, 1.93, -1.94, 0.6], [W, 1.41, -1.93, 0.5], [0, 1.5, 3.5, -0.4]],
    running: {
      ...trackGear({
        r: 0.315, z: [2.28, 1.31, 0.34, -0.64, -1.59, -2.5], wheel: roadWheel({ r: 0.315, w: 0.36, gap: 0.09, tyre: 0.05, hub: 0.075, dish: 0.07, bolts: 8 }),
        idler: { y: 0.84, z: 3.0, r: 0.31 }, idlerGeo: roadWheel({ r: 0.31, w: 0.36, gap: 0.09, tyre: 0.03, hub: 0.075, dish: 0.05, bolts: 8, seg: 20 }),
        sprocket: { y: 0.8, z: -3.23, r: 0.304 }, sprocketGeo: sprocket(0.304, 0.46, 14, 0.1),
        rollers: { y: 0.99, z: [1.61, -0.29, -2.11], r: 0.08, w: 0.2 }, link: { w: 0.49, pitch: PITCH, pads: 1, cast: true }, arm: { from: [0.15, 0.38], dx: -0.22, w: 0.07, r: 0.05 },
      }),
      linkGeo: link(),
    },
  };
}
