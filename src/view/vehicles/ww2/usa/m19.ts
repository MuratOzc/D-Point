import type { Seat } from '../../../men/man.ts';
import * as THREE from 'three';
import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { BOFORS_BARRELS, M19_BOXES, M19_FIN, M19_HULL, M19_SHIELD, M19_SILL } from '../../../../content/ww2/usa/m19.ts';
import { M24_BOW, m24Half } from '../../../../content/ww2/usa/m24hull.ts';
import { ringOf } from '../../../../content/ww2/shape.ts';
import type { VehicleModel } from '../../kit.ts';
import { M24_GLACIS, m24Front, m24GlacisY, m24Running, m24Shield, m24Shoes, m24Suspension, type M24Gear } from './m24hull.ts';
import { digits, stamp, star } from '../marks.ts';
import { castSkin, Shop } from '../shop.ts';
import { bag, pillow, ropeCoil } from '../stow.ts';

const HALF = Math.PI / 2, H = M19_HULL, A = H.ahead, GEAR: M24Gear = { ahead: A, step: 0.7875, rollers: [1.19, 0.4, -0.41, -1.21] };
const { roof, roofZ } = M24_BOW, FENDER = 1.25;

function front(s: Shop) {
  m24Front(s, A);
  s.at([0, m24GlacisY(2.24, A), 2.24], [M24_GLACIS, 0, 0], () => {
    s.slab('paint', [0, 0.012, 0], [1.14, 0.024, 0.8], 0.01);
    for (const z of [-0.36, 0.36]) s.bolts([-0.53, 0.024, z], [0.53, 0.024, z], 7, [0, 1, 0]);
    s.at([0.08, 0.06, 0.2], [0, HALF, 0], () => { s.tool('shovel', [0, 0, 0]); }).at([0, 0.06, 0.02], [0, -HALF, 0], () => { s.tool('pick', [0, 0, 0]); }).at([0, 0.06, -0.14], [0, HALF, 0], () => { s.tool('axe', [0, 0, 0]); }).at([0, 0.06, -0.27], [0, HALF, 0], () => { s.tool('bar', [0, 0, 0], [0, 0, 0], 0.8); });
  });
  s.cable([[0.62, 1.12, 2.44], [0.66, 1.42, 1.95], [0.4, 1.5, 1.82], [-0.4, 1.5, 1.82], [-0.66, 1.42, 1.95], [-0.62, 1.12, 2.44]], 0.014, false);
  for (const k of [1, -1]) m24Shoes(s, [k * 1.27, FENDER + 0.005, 1.95], 2);
  s.crate([1.25, FENDER, 1.42], [0.36, 0.13, 0.42]);
  ropeCoil(s, [-1.24, FENDER, 1.4], 0.17, [0, 0, 0], 2);
  s.whip([0, roof, 1.22], 1.5, 0.05);
}

function sides(s: Shop) {
  s.both((k) => {
    m24Suspension(s, GEAR);
    m24Shield(s, A, k > 0 ? [1.7, 1.12, -0.7, -1.4, -2.0] : [1.7, 1.12, -0.7, -1.4, -2.0], [1.1, -0.1, -1.2]);
    s.weld([m24Half(roof), roof, roofZ + A], [m24Half(roof), roof, H.brow], 0.011).weld([m24Half(roof), roof, H.brow], [m24Half(H.deck), H.deck, H.step], 0.011).weld([m24Half(H.deck), H.deck, H.step], [m24Half(H.deck), H.deck, H.tail], 0.01);
    s.slab('paint', [1.24, 1.42, 0.62], [0.42, 0.34, 0.74], 0.012).slab('paint', [1.24, 1.597, 0.62], [0.45, 0.018, 0.77], 0.006);
    for (const z of [0.42, 0.82]) s.slab('dark', [1.457, 1.54, z], [0.012, 0.09, 0.035]);
    s.handle([1.24, 1.605, 0.52], [1.24, 1.605, 0.72], [0, 1, 0], 0.035);
    s.path('rust', [[0.72, 1.4, 0.1], [0.8, 1.56, 0.06], [1.08, 1.5, -0.12], [1.36, 1.35, -0.42], [1.4, 1.34, -0.95]], 0.042, 9, 0.3).lathe('hull', 'dark', [[0.036, 0], [0, 0.001]], [1.4, 1.34, -0.952], [0, Math.PI, 0], 10);
  });
}

function deck(s: Shop) {
  s.at([0, roof, 0], () => {
    s.slab('paint', [0, 0.05, 0.6], [1.36, 0.1, 0.62], 0.03).louvres([0, 0.122, 0.78], 1.2, 0.2, 7, [0, 0, 0], 'paint', 0.5);
    for (const x of [-0.3, 0.3]) s.slab('paint', [x, 0.142, 0.78], [0.025, 0.014, 0.2]);
    s.both(() => { s.turn('cast', [[0.085, 0.09], [0.085, 0.13], [0.06, 0.15], [0, 0.155]], 18, [0.3, 0, 0.5]).rod('steel', [0.23, 0.16, 0.5], [0.37, 0.16, 0.5], 0.01, 5); });
  });
  const c = (H.brow + H.step) / 2, tilt = -Math.atan2(roof - H.deck, H.brow - H.step);
  s.at([0, (roof + H.deck) / 2, c], [tilt, 0, 0], () => {
    s.louvres([0, 0.014, 0], 1.24, 0.35, 11, [0, 0, 0], 'paint', 0.5);
    for (const x of [-0.31, 0, 0.31]) s.slab('paint', [x, 0.036, 0], [0.03, 0.014, 0.35]);
    s.both(() => { s.turn('cast', [[0.085, 0], [0.085, 0.045], [0.06, 0.07], [0, 0.075]], 18, [0.86, 0, 0.02]).rod('steel', [0.79, 0.08, 0.02], [0.93, 0.08, 0.02], 0.01, 5); });
  });
  for (const [z, k] of [[0.62, 1], [0.32, -1]] as const) {
    s.at([0, roof + 0.23, z], [0, k * HALF, 0], () => { bofors(s, 'hull', -1.15, 1.12, [0, 0, 0], 12); });
    for (const x of [-0.62, 0.62]) s.slab('paint', [x, roof + 0.13, z], [0.05, 0.1, 0.13], 0.01).spin('paint', [[0.075, -0.025], [0.08, -0.02], [0.08, 0.02], [0.075, 0.025]], 16, [x, roof + 0.23, z]);
  }
}
function bofors(s: Shop, group: 'hull' | 'barrel', z0: number, z1: number, c: V3 = [0, 0, 0], seg = 18) {
  s.lathe(group, 'paint', [[0, z0], [0.078, z0], [0.08, z0 + 0.12], [0.074, z0 + 0.14], [0.072, z0 + 0.34], [0.058, z0 + 0.36], [0.05, z0 + 0.38]], c, seg);
  s.lathe(group, 'paint', [[0.047, z0 + 0.36], [0.044, z0 + 0.8], [0.033, z1 - 0.36], [0.031, z1 - 0.27], [0.037, z1 - 0.265], [0.037, z1 - 0.24], [0.032, z1 - 0.23], [0.062, z1 - 0.01], [0.062, z1], [0.055, z1], [0.021, z1 - 0.2], [0, z1 - 0.2]], c, seg);
}

function rear(s: Shop) {
  const z = H.tail, top = H.deck;
  s.weld([-m24Half(top), top, z], [m24Half(top), top, z], 0.012);
  s.at([0, 0.95, z], [0, Math.PI, 0], () => {
    s.both((k) => {
      s.slab('paint', [0.38, 0.06, 0.012], [0.72, 0.68, 0.024], 0.008).bolts([0.7, 0.34, 0.024], [0.7, -0.22, 0.024], 5, [0, 0, 1]);
      for (const y of [-0.14, 0.26]) s.rod('paint', [0.745, y - 0.05, 0.03], [0.745, y + 0.05, 0.03], 0.02, 7).slab('paint', [0.65, y, 0.03], [0.18, 0.045, 0.012]);
      if (k > 0) s.rod('steel', [0.05, 0.1, 0.05], [0.26, 0.1, 0.05], 0.014, 7).turn('steel', [[0.03, 0.02], [0.03, 0.06], [0, 0.06]], 9, [0.05, 0.07, 0.03]);
      s.at([0.55, -0.38, 0.0], () => { s.slab('cast', [0, 0, 0.03], [0.1, 0.16, 0.07], 0.02).shackle([0, -0.03, 0.06], [0, 0, 0], 1.05); });
      s.lamp([0.86, 0.36, 0.07], 0.05, [0, 0, 0]).slab(k > 0 ? 'lens' : 'redlamp', [0.86, 0.36, 0.122], [0.05, 0.022, 0.006]);
    });
    s.slab('cast', [0, -0.38, 0.03], [0.3, 0.18, 0.05], 0.02).slab('steel', [0, -0.37, 0.12], [0.13, 0.11, 0.16], 0.025).rod('steel', [0, -0.46, 0.18], [0, -0.28, 0.18], 0.022, 9);
    stamp(s, 'white', digits('19', 0.13), [-0.4, 0.2, 0.027], [0, 0, 1], [1, 0, 0]);
  });
  s.both(() => {
    s.at([1.3, FENDER, z + 0.18], () => {
      s.slab('cast', [0, 0.03, 0], [0.2, 0.06, 0.26], 0.015).slab('cast', [0, 0.17, -0.02], [0.05, 0.26, 0.12], [0.1, 0, 0], 0.015);
      s.add('hull', 'cast', new THREE.TorusGeometry(0.06, 0.02, 6, 14).rotateY(HALF).translate(0, 0.35, -0.03));
    });
  });
}

function finSkin() {
  const [a, b, c, d] = M19_FIN, nu = 8, nv = 7, pos: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, bulge = Math.sin(u * Math.PI) * 0.13 * (1 - 0.6 * v) + Math.sin(v * Math.PI) * 0.06;
    const at = (k: 0 | 1 | 2) => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c[k] * u) * v;
    pos.push(at(0) + bulge * 0.6, at(1), at(2) + bulge * 0.8);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = j * (nu + 1) + i, q = p + nu + 1; idx.push(p, p + 1, q + 1, p, q + 1, q); }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const inside = (g: THREE.BufferGeometry, back: number) => {
  const o = g.toNonIndexed(), p = o.getAttribute('position') as THREE.BufferAttribute, n = o.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i += 3) { const [x, y, z] = [p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)]; p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)); p.setXYZ(i + 2, x, y, z); }
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) - n.getX(i) * back, p.getY(i) - n.getY(i) * back, p.getZ(i) - n.getZ(i) * back);
  o.computeVertexNormals();
  return o;
};

function turret(s: Shop): void {
  const [bLo, bHi] = M19_BOXES.map(ringOf) as [V3[], V3[]], [sLo, sHi] = M19_SHIELD.map(ringOf) as [V3[], V3[]], n = sLo.length, floor = -0.93;
  const drop = (p: V3, y: number): V3 => [p[0], y, p[2]], mix = (p: V3, q: V3, t: number): V3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  for (let i = 0; i < n - 1; i++) {
    const j = i + 1;
    s.leaf('paint', [drop(sLo[i]!, 0.02), drop(sLo[j]!, 0.02), sHi[j]!, sHi[i]!], 0.012, 0.012);
    s.leaf('paint', [bHi[i]!, bHi[j]!, sLo[j]!, sLo[i]!], 0.01, 0.012);
    s.rod('paint', bHi[i]!, bHi[j]!, 0.012, 5).weld(sLo[i]!, sHi[i]!, 0.009);
    if (i === 0 || i === n - 2) continue;
    const c = mix(mix(bHi[i]!, bHi[j]!, 0.5), mix(sLo[i]!, sLo[j]!, 0.5), 0.5), out = Math.atan2(bHi[i]![2] - bHi[j]![2], bHi[j]![0] - bHi[i]![0]), l = Math.hypot(bHi[i]![0] - bHi[j]![0], bHi[i]![2] - bHi[j]![2]);
    s.at(c, [0, out, 0], () => {
      s.slab('paint', [0, 0.012, 0], [l * 0.88, 0.022, 0.2]).handle([-0.05, 0.022, 0], [0.05, 0.022, 0], [0, 1, 0], 0.03);
      for (const x of [-0.3, 0.3]) s.block('dark', [x * l, -0.05, 0.15], [0.035, 0.09, 0.02], 'XxYyZz');
      s.bolts([-0.38 * l, -0.28, 0.133], [0.38 * l, -0.28, 0.133], 4, [0, 0, 1], 0.011);
    });
  }
  for (let i = 0; i < n - 1; i++) s.weld(bLo[i], bHi[i], 0.009);
  const [x0, zf] = [0.42, sLo[0][2]];
  s.leaf('paint', [[-x0, 0.02, zf], [x0, 0.02, zf], [x0, M19_SILL, zf], [-x0, M19_SILL, zf]], 0.014, 0.012);
  for (const k of [1, -1] as const) { const flap: V3[] = [[k * x0, M19_SILL, zf], [k * 0.31, M19_SILL, zf], [k * 0.31, 0.84, zf], [k * x0, 0.84, zf]]; s.leaf('paint', k > 0 ? flap : flap.reverse(), 0.01, 0.01); }
  s.add('turret', 'base', castSkin([sLo.map((p) => drop(p, 0.024)), sLo.map((p): V3 => { const l = Math.hypot(p[0], p[2]); return [(p[0] / l) * 0.95, 0.024, (p[2] / l) * 0.95]; })], 1, 1));
  s.turn('dark', [[0.95, 0.024], [0.95, floor], [0, floor]], 28);
  const skin = finSkin();
  s.both(() => {
    s.add('turret', 'paint', skin).add('turret', 'paint', inside(skin, 0.012));
    const [a, , c, d] = M19_FIN;
    s.path('paint', [a, mix(a, d, 0.5), d], 0.012, 5).rod('paint', d, c, 0.012, 5).rod('paint', [0.48, 1.25, 0.33], [0.78, 0.84, 0.0], 0.014, 6).eye([0.56, 1.1, 0.66], [-0.7, 0.5, 0], 0.035, 0.011);
    s.eye([0.98, 0.85, -0.66], [0, 0.7, 0], 0.045, 0.014);
    s.slab('base', [0.35, 0.25, 0.32], [0.07, 0.72, 0.42], 0.02).spin('steel', [[0.1, 0], [0.1, 0.03], [0.05, 0.05], [0, 0.05]], 16, [0.385, 0.6, 0.35]);
    s.turn('canvas', [[0, -0.16], [0.17, -0.16], [0.18, -0.12], [0.16, -0.09], [0, -0.08]], 16, [0.6, 0, 0.18]).rod('dark', [0.6, floor, 0.18], [0.6, -0.16, 0.18], 0.03, 7).slab('canvas', [0.6, 0.1, -0.06], [0.36, 0.26, 0.05], [-0.15, 0, 0], 0.02);
    s.slab('base', [0.68, 0.34, 0.66], [0.24, 0.22, 0.16], [0, 0.4, 0], 0.03).at([0.6, 0.38, 0.55], [0.3, 0, 0], () => { s.spin('dark', [[0.09, 0], [0.1, -0.01], [0.112, 0], [0.1, 0.01], [0.09, 0]], 18, [0.12, 0, 0]).rod('steel', [0, 0, 0], [0.13, 0, 0], 0.014, 6).rod('steel', [0.12, -0.1, 0], [0.12, 0.1, 0], 0.009, 5); });
    for (let i = 0; i < 2; i++) clip(s, [0.86, 0.15, -0.12 - i * 0.16]);
  });
  bag(s, [0, 0.38, -1.27], [0.42, 0.2, 0.2], [0, 0.05, 0], 'tarp');
  const wall = castSkin([sLo, sHi], 1, 1);
  for (const k of [1, -1]) {
    stamp(s, 'white', star(0.19), [k * 1.16, 0.6, k > 0 ? 0.2 : -0.22], [k, 0, k > 0 ? 0.2 : -0.2], [0, 0, -k], wall, 0.006);
    stamp(s, 'white', digits('42', 0.2), [k * 1.12, 0.6, k > 0 ? -0.26 : 0.24], [k, 0, k > 0 ? -0.2 : 0.2], [0, 0, -k], wall, 0.006);
  }
}
function clip(s: Shop, c: V3) {
  s.at(c, [0, HALF, 0], () => {
    for (let i = 0; i < 4; i++) s.lathe('turret', i % 2 ? 'steel' : 'dark', [[0, 0], [0.029, 0], [0.029, 0.24], [0.02, 0.28], [0.02, 0.34], [0.006, 0.41]], [(i - 1.5) * 0.062, 0, 0], [-HALF, 0, 0], 6);
    s.block('dark', [0, 0.03, 0], [0.26, 0.035, 0.066], 'XxYyZz');
  });
}

const SEATED: Seat['pose']['feet'] = [[0.15, -0.4, 0.4], [-0.15, -0.4, 0.4]], STANDING: Seat['pose']['feet'] = [[0.12, -0.78, 0.0], [-0.13, -0.78, -0.04]];
const laying = (k: number): Seat['pose'] => ({ lean: 0.04, left: { at: [k * 0.02 + 0.11, 0.42, 0.4], along: [-0.3, 0.3, 1], palm: [-0.5, -1, 0.2], around: 0.016 }, right: { at: [k * 0.02 - 0.11, 0.42, 0.4], along: [0.3, 0.3, 1], palm: [0.5, -1, 0.2], around: 0.016 }, feet: SEATED });
const MEN: readonly Seat[] = [
  { group: 'turret', tag: 'gunner', at: [0.6, -0.06, 0.16], face: 'hale', outfit: 'american', pose: laying(1), follow: (p, s) => { p.nod = (p.nod ?? 0) - s.gunPitch * 0.55; } },
  { group: 'turret', tag: 'commander', at: [-0.6, -0.06, 0.16], face: 'brandt', outfit: 'american', pose: { ...laying(-1), look: -0.3 }, follow: (p, s) => { p.nod = (p.nod ?? 0) - s.gunPitch * 0.55; } },
  { group: 'turret', tag: 'loader', at: [0.54, -0.08, -0.45], yaw: -0.75, face: 'veit', outfit: 'american', pose: { nod: 0.2, left: { at: [0.13, 0.42, 0.34], along: [-0.4, 0.2, 1], palm: [-1, 0.2, 0], around: 0.03 }, right: { at: [-0.13, 0.36, 0.36], along: [0.4, 0.2, 1], palm: [1, 0.2, 0], around: 0.03 }, feet: STANDING } },
  { group: 'turret', tag: 'loader2', at: [-0.54, -0.08, -0.45], yaw: 0.75, face: 'hale', outfit: 'americanGoggles', pose: { nod: 0.1, look: 0.3, left: { at: [0.13, 0.36, 0.36], along: [-0.4, 0.2, 1], palm: [-1, 0.2, 0], around: 0.03 }, right: { at: [-0.13, 0.42, 0.34], along: [0.4, 0.2, 1], palm: [1, 0.2, 0], around: 0.03 }, feet: STANDING } },
];

function gun(s: Shop, muzzle: number) {
  s.into('gun', () => {
    s.both(() => { s.slab('base', [0.28, -0.01, -0.05], [0.03, 0.34, 0.86], 0.02).rod('steel', [0.28, 0, 0], [0.36, 0, 0], 0.05, 12); });
    s.slab('base', [0, -0.16, 0.02], [0.56, 0.05, 0.7], 0.015).slab('base', [0, 0, 0.42], [0.56, 0.3, 0.05], 0.015);
    for (const [x] of BOFORS_BARRELS) {
      s.slab('dark', [x, 0, -0.24], [0.17, 0.24, 0.92], 0.02).slab('base', [x, 0.21, -0.18], [0.15, 0.24, 0.4], 0.0).slab('dark', [x, 0.34, -0.18], [0.11, 0.02, 0.34]);
      for (let i = 0; i < 4; i++) s.lathe('gun', i % 2 ? 'steel' : 'dark', [[0, -0.32], [0.028, -0.32], [0.028, -0.08], [0.02, -0.04], [0.02, 0.02], [0.006, 0.09]], [x, 0.38 + i * 0.045, -0.12], 8);
      s.slab('base', [x, 0.42, -0.4], [0.13, 0.2, 0.02]).slab('base', [x, -0.02, -0.72], [0.12, 0.16, 0.08], 0.02);
    }
    s.add('gun', 'canvas', pillow([0.6, 0.1, 0.24], 0.4, 0.12, 4, 12, 5), new THREE.Matrix4().makeTranslation(0, 0.1, -0.7));
    s.rod('paint', [-0.72, 0.38, 0.12], [0.72, 0.38, 0.12], 0.026, 9);
    s.both(() => {
      s.rod('paint', [0.25, 0.12, 0.12], [0.25, 0.38, 0.12], 0.022, 7);
      s.slab('dark', [0.66, 0.44, 0.1], [0.12, 0.13, 0.15], 0.02).slab('lens', [0.66, 0.53, 0.14], [0.09, 0.09, 0.006], [-0.5, 0, 0]);
    });
  });
  for (const c of BOFORS_BARRELS) bofors(s, 'barrel', 0.44, muzzle, [c[0], c[1], 0]);
}

export function buildM19(def: GroundDef): VehicleModel {
  const s = new Shop();
  s.plates(def.plates);
  front(s);
  sides(s);
  deck(s);
  rear(s);
  s.into('turret', () => { turret(s); });
  gun(s, def.gun.barrelLength);
  return {
    groups: s.build(),
    men: MEN,
    stains: [[1.4, 1.34, -1.05, 0.35], [-1.4, 1.34, -1.05, 0.35], [0, 2.0, 1.75, 0.35], [0.8, 1.5, 0.1, -0.25]],
    running: m24Running(GEAR),
  };
}
