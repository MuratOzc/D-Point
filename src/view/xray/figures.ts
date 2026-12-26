import * as THREE from 'three';
import type { CrewDef, CrewRole } from '../../core/types/armour.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { Skeleton, type Hand, type Pose } from '../men/pose.ts';
import { bonesOf, dress, FACES, freeze, type Outfit } from '../men/stock.ts';
import { INK } from './palette.ts';
import { at, type Sketch } from './shapes.ts';

const hand = (a: V3, along: V3, palm: V3, around?: number): Hand => ({ at: a, along, palm, around });
const POSES: Record<CrewRole, Pose> = {
  driver: { lean: 0.02, left: hand([0.19, 0.24, 0.5], [-0.1, 0.2, 1], [-1, 0, 0], 0.014), right: hand([-0.19, 0.24, 0.5], [0.1, 0.2, 1], [1, 0, 0], 0.014), feet: [[0.15, -0.08, 0.74], [-0.15, -0.08, 0.74]] },
  gunner: { lean: 0.2, nod: 0.1, left: hand([0.17, 0.2, 0.46], [-0.2, 0.1, 1], [-0.6, -1, 0], 0.02), right: hand([-0.13, 0.36, 0.46], [0.2, 0.2, 1], [0.4, -1, 0], 0.02), feet: [[0.15, -0.36, 0.46], [-0.15, -0.36, 0.4]] },
  loader: { lean: 0.1, nod: 0.18, left: hand([0.13, 0.27, 0.42], [-0.4, 0.1, 1], [-1, 0.4, 0], 0.04), right: hand([-0.13, 0.2, 0.36], [0.4, 0.1, 1], [1, 0.4, 0], 0.04), feet: [[0.13, -0.82, 0.02], [-0.15, -0.82, -0.1]] },
  commander: { lean: 0.02, left: hand([0.2, 0.6, 0.26], [0, 1, 0.3], [0, -0.2, 1], 0.02), right: hand([-0.17, 0.1, 0.36], [0.1, -0.1, 1], [0, -1, 0]), feet: [[0.14, -0.39, 0.4], [-0.14, -0.39, 0.4]] },
  radio: { lean: 0.06, nod: 0.16, left: hand([0.17, 0.2, 0.42], [0, 0, 1], [0, -1, 0]), right: hand([-0.1, 0.26, 0.46], [0, 0.1, 1], [0, -1, 0]), feet: [[0.15, -0.28, 0.58], [-0.15, -0.28, 0.58]] },
  pilot: { lean: -0.05, left: hand([0.27, 0.16, 0.36], [0, 0.1, 1], [-1, 0, 0], 0.016), right: hand([-0.03, 0.22, 0.4], [0.3, 0.4, 1], [1, 0, 0], 0.016), feet: [[0.13, -0.06, 0.74], [-0.13, -0.06, 0.74]] },
  tailgunner: { lean: 0.12, left: hand([0.1, 0.4, 0.46], [-0.2, 0.2, 1], [-1, -0.2, 0], 0.016), right: hand([-0.1, 0.4, 0.46], [0.2, 0.2, 1], [1, -0.2, 0], 0.016), feet: [[0.17, -0.26, 0.56], [-0.17, -0.26, 0.56]] },
};
const WASH: V3[] = [[189, 184, 153], [153, 179, 199], [133, 102, 71], [237, 222, 184], [71, 69, 69], [179, 153, 107]], TROUSERS: V3 = [204, 189, 153], COAT: V3 = [255, 242, 209], SKIN: V3 = [255, 189, 140];

function outfitOf(def: VehicleDef, i: number): Outfit {
  const us = def.nation === 'USA', ru = def.nation === 'USSR' || def.nation === 'Russia';
  if (def.id === 'ka52') return 'alligator';
  if (def.era === 'modern') return def.id === 'ah64d' || (def.kind === 'ground' && !ru) ? 'apache' : def.kind === 'ground' ? 'sledge' : us ? 'jet' : 'jetGreen';
  if (def.kind === 'air') return us ? 'flyer' : ru ? 'soviet' : 'luftwaffe';
  return us ? 'american' : ru ? 'sledge' : i % 3 === 2 ? 'loader' : 'gunner';
}
export function figure(s: Sketch, def: VehicleDef, crew: CrewDef, i: number): void {
  const { role, center: c, size } = crew, face = FACES[i % FACES.length]!, sk = new Skeleton(bonesOf(face)), pose = POSES[role], from = s.geos.length;
  sk.set(pose);
  const g = freeze(dress(face, outfitOf(def, i), 1), sk.matrices).toNonIndexed(), kind = g.getAttribute('uv1'), n = kind.count, tint = new Uint8Array(n * 3);
  for (let k = 0; k < n; k++) { const u = Math.round(kind.getX(k)), q = u & 15, fold = u >> 4; tint.set(q > 7 ? SKIN : fold === 3 ? TROUSERS : fold ? COAT : WASH[q], k * 3); }
  const normal = g.getAttribute('normal'), flat = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) flat.set([normal.getX(k), normal.getY(k), normal.getZ(k)], k * 3);
  for (const a of ['uv', 'uv1', 'color']) g.deleteAttribute(a);
  g.setAttribute('normal', new THREE.BufferAttribute(flat, 3)).setAttribute('tint', new THREE.BufferAttribute(tint, 3, true)).setAttribute('part', new THREE.BufferAttribute(new Float32Array(n).fill(s.part), 1));
  s.geos.push(g);
  if (role !== 'loader') {
    const lean = pose.lean ?? 0;
    s.box(INK.darkSteel, [0, -0.135, 0.06], [0.38, 0.05, 0.38]);
    s.box(INK.darkSteel, [0, 0.27 * Math.cos(lean) + 0.02, 0.27 * Math.sin(lean) - 0.2], [0.34, 0.4, 0.045], [lean, 0, 0]);
    if (role === 'driver') for (const x of [1, -1]) s.rod(INK.steel, [0.19 * x, -0.2, 0.62], [0.19 * x, 0.32, 0.48], 0.012);
    if (role === 'pilot') s.rod(INK.steel, [-0.03, -0.12, 0.44], [-0.03, 0.28, 0.4], 0.014).rod(INK.steel, [0.27, 0.06, 0.32], [0.27, 0.19, 0.36], 0.012);
    if (role === 'tailgunner') s.rod(INK.steel, [0.14, 0.4, 0.46], [-0.14, 0.4, 0.46], 0.014);
  }
  const yaw = facing(role, c[0]), k = Math.min(1.06, Math.max(0.82, size[1] / 0.95)), top = (sk.joint('head').y + 0.2) * k;
  s.move(from, at([c[0] - Math.sin(yaw) * 0.1 * k, c[1] + size[1] / 2 - top, c[2] - Math.cos(yaw) * 0.1 * k], [0, yaw, 0], k));
}
export function facing(role: CrewRole, x: number): number {
  if (role === 'tailgunner') return Math.PI;
  if (role === 'loader') return x > 0 ? -1.0 : 1.0;
  return 0;
}
