import { RAILTUNNEL } from '../../props/highland.ts';
import { URBAN } from '../../props/urban.ts';
import { SPUR, TUNNEL, VIADUCT } from './layout.ts';
import type { Placer } from './placer.ts';

const PI = Math.PI;

export function viaduct(place: Placer) {
  const { s } = place, v = VIADUCT, n = Math.round((v.x1 - v.x0) / v.piece);
  for (let k = 0; k <= n; k++) {
    const x = v.x0 + k * v.piece, foot = Math.min(s.t.at(x, v.z), s.t.at(x, v.z + 3), s.t.at(x, v.z - 3)) - 1.5, top = v.y - 2.6;
    if (top - foot < 5) continue;
    s.add({ kind: 'stonepier', x, z: v.z, yaw: 0, y: foot, half: [k % 5 === 0 ? 2.5 : 1.7, (top - foot) / 2, k % 5 === 0 ? 4.3 : 3.7], variant: k % 5 === 0 ? 1 : 0 });
    s.mark(x, v.z, 0, 3, 5);
  }
  RAILTUNNEL.forEach(({ half, at: [along, up, out], turn, slope }, variant) => {
    const x = TUNNEL.x - out, z = TUNNEL.z + along, yaw = turn - PI / 2;
    s.add({ kind: 'railtunnel', x, z, yaw, y: SPUR.y + up, half, variant, slope });
    s.mark(x, z, yaw, half[0], half[2]);
  });
  s.add({ kind: 'signal', x: TUNNEL.x - 24, z: TUNNEL.z + 4.2, yaw: -PI / 2, ...URBAN.signal, variant: 0 });
}
