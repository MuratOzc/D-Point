import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { VehicleModel } from '../../kit.ts';
import { model, opened } from '../detail.ts';
import { number } from '../layout.ts';
import { sprocket, trackGear } from '../running.ts';
import { discWheel, spokedWheel } from './bmpgear.ts';
import { bmpHull, GRILLES, LEAN, wallAt } from './bmphull.ts';
import { bmpTurret } from './bmpturret.ts';

export function bmp2m(def: GroundDef): VehicleModel {
  let shell = def.plates.filter((p) => p.group === 'hull');
  for (const [x, z, w, l] of GRILLES) shell = opened(shell, 'hull_deck_0', { x: [x - w / 2, x + w / 2], z: [z - l / 2, z + l / 2] });
  const d = model().plates(shell);
  d.welds(shell, /^hull_(deck|rear|ufp|side)/, 0.02, 0.013);
  bmpHull(d);
  number(d, '514', 0.2, wallAt(1.44) + 0.004, 1.44, 0.72, LEAN);
  bmpTurret(d);
  return {
    groups: d.build(), stains: [[-1.06, 1.66, 0.72, 0.45], [0, 2.0, 2.3, 0.35], [-0.3, 1.6, 0.9, -0.4]],
    running: trackGear({
      r: 0.305, z: [1.46, 0.83, 0.19, -0.475, -1.21, -1.94], wheel: discWheel({ r: 0.305, w: 0.21, tyre: 0.042, hub: 0.045, ribs: 12, bolts: 8 }),
      sprocket: { y: 0.72, z: 2.16, r: 0.26 }, sprocketGeo: sprocket(0.26, 0.29, 13, 0.08),
      idler: { y: 0.68, z: -2.68, r: 0.25 }, idlerGeo: spokedWheel({ r: 0.25, w: 0.2, rim: 0.045, hub: 0.075, spokes: 5, wide: 0.1 }),
      rollers: { y: 0.86, z: [1.14, -0.14, -1.55], r: 0.07, w: 0.16 }, link: { w: 0.3, pitch: 0.14, pads: 1, cast: true }, arm: { from: [0.13, 0.3], dx: -0.15, w: 0.07, r: 0.04 },
    }),
  };
}
