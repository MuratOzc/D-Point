import * as THREE from 'three';
import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { ringOf } from '../../../../content/ww2/shape.ts';
import { PZ6, TIGER_CUPOLA, TIGER_TURRET } from '../../../../content/ww2/germany/tiger1.ts';
import type { VehicleModel } from '../../kit.ts';
import { brake, mg34Barrel, paste } from '../german.ts';
import { crossBars, digits, stamp } from '../marks.ts';
import { castSkin, lidSkin, Shop, smoothRing } from '../shop.ts';
import { castCupola } from './castcupola.ts';
import { cast } from './pz5gear.ts';
import { rounded, slabOf, upright } from './pz5hull.ts';
import { TIGER_LINK, tigerGear } from './tigergear.ts';
import { tigerHull } from './tigerhull.ts';

const HALF = Math.PI / 2, TOP = 0.815;
const onWall = (z: number): [x: number, turn: number] => {
  const p = TIGER_TURRET[0]!.pts, i = Math.max(0, p.findIndex((q, k) => k + 1 < p.length && q[1] >= z && p[k + 1]![1] <= z)), [a, b] = [p[i]!, p[i + 1]!];
  return [a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]), Math.atan2(b[0] - a[0], a[1] - b[1])];
};
/** Puts y outward and z up on the left wall of the turret. */
const wallAt = (s: Shop, y: number, z: number, f: () => void) => {
  const [x, a] = onWall(z), out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), up = new THREE.Vector3(0, 1, 0);
  s.under(new THREE.Matrix4().makeBasis(out.clone().cross(up), out, up).setPosition(x, y, z), f);
};
const plan = (s: Shop, geo: THREE.BufferGeometry, y: number) => { s.add(s.g, 'paint', geo, upright.clone().multiply(new THREE.Matrix4().makeScale(1, -1, 1)).setPosition(0, y, 0)); };

function bin(s: Shop) {
  const arc: [number, number][] = [[0.35, -1.06], [0, -1.12], [-0.35, -1.06]];
  plan(s, slabOf([[-0.64, -0.96], [-0.72, -1.36], [-0.42, -1.5], [0, -1.55], [0.42, -1.5], [0.72, -1.36], [0.64, -0.96], ...arc], 0.62), 0.14);
  for (const k of [1, -1]) {
    plan(s, slabOf(([[0.02, -1.13], [0.02, -1.565], [0.43, -1.515], [0.735, -1.37], [0.68, -1.06], [0.4, -1.08]] as [number, number][]).map(([x, z]): [number, number] => [x * k, z]), 0.034), 0.762);
    s.slab('steel', [k * 0.3, 0.7, -1.53], [0.05, 0.12, 0.02], [0, k * 0.12, 0], 0);
    for (const x of [0.12, 0.5]) s.rod('paint', [k * x - 0.05, 0.8, -1.12], [k * x + 0.05, 0.8, -1.12], 0.018, 7);
  }
}

function turret(s: Shop) {
  const [lo, hi] = TIGER_TURRET.map(ringOf) as [V3[], V3[]], n = lo.length;
  const a = smoothRing(lo, 3, [0, n - 1]), b = smoothRing(hi, 3, [0, n - 1]), skin = castSkin([a, b], 1, 1);
  s.add('turret', 'zimm', skin).add('turret', 'paint', lidSkin(b));
  for (let i = 0; i < b.length; i += 2) s.weld(b[i]!, b[(i + 2) % b.length]!, 0.01);
  s.turn('dark', [[0.9, -0.004], [0.9, 0.045]], 34);
  castCupola(s, TIGER_CUPOLA, 0.93);
  bin(s);

  s.at([-0.65, TOP, -0.1], [0, 0, 0], () => {
    plan(s, slabOf(rounded(-0.33, 0.33, -0.255, 0.255, 0.09, 4), 0.02), 0);
    plan(s, slabOf(rounded(-0.285, 0.285, -0.21, 0.21, 0.08, 4), 0.022), 0.02);
    for (const x of [-0.1, 0.1]) s.slab('cast', [x, 0.05, 0.13], [0.05, 0.026, 0.26], 0.008).rod('cast', [x - 0.05, 0.034, 0.26], [x + 0.05, 0.034, 0.26], 0.034, 9);
    s.handle([-0.08, 0.04, -0.13], [0.08, 0.04, -0.13], [0, 1, 0], 0.04, 0.012);
  }, [0.9, 1, 1]);
  s.turn('cast', [[0.17, 0], [0.165, 0.02], [0.13, 0.024], [0.128, 0.095], [0.15, 0.1], [0.15, 0.125], [0, 0.13]], 24, [-0.04, TOP, 0.0]);
  for (let i = 0; i < 6; i++) s.stud([-0.04 + Math.cos(i * 1.047) * 0.12, TOP + 0.127, Math.sin(i * 1.047) * 0.12], [0, 1, 0], 0.014, 0.012);
  s.at([-0.52, 0.78, 0.5], [0.16, 0, 0], () => { s.scope([0, 0.005, 0], 0, [0.21, 0.085, 0.15], 'cast'); });
  s.turn('cast', [[0.13, 0], [0.127, 0.022], [0.11, 0.028], [0, 0.03]], 20, [-0.56, TOP, -0.62]).turn('dark', [[0.05, 0.031], [0, 0.031]], 10, [-0.56, TOP, -0.62]);

  s.both(() => {
    wallAt(s, 0.36, 1.1, () => { s.turn('cast', [[0.085, -0.01], [0.082, 0.03], [0.055, 0.05], [0.05, 0.12], [0.066, 0.125], [0.066, 0.15], [0, 0.155]], 18); });
    wallAt(s, 0.46, 0.57, () => {
      s.turn('zimm', [[0.105, 0], [0.1, 0.01], [0, 0.01]], 22).slab('dark', [0, 0.008, 0], [0.13, 0.012, 0.018], 0);
      s.add('turret', 'weld', new THREE.TorusGeometry(0.108, 0.011, 5, 22).rotateX(HALF));
    });
    s.weld(lo[0]!, hi[0]!, 0.013);
  });
  s.at([0, 0, 0], [0, 0, 0], () => {
    wallAt(s, 0.41, -0.74, () => {
      s.turn('paint', [[0.255, -0.03], [0.255, 0.02], [0.245, 0.028], [0, 0.03]], 34).add('turret', 'weld', new THREE.TorusGeometry(0.262, 0.012, 5, 30).rotateX(HALF));
      s.slab('cast', [0, 0.05, -0.17], [0.14, 0.05, 0.2], 0.02).slab('cast', [0, 0.035, -0.3], [0.22, 0.08, 0.1], 0.02);
    });
    for (const z of [-0.21, -0.35]) spare(s, z);
  }, [-1, 1, 1]);
  for (const z of [0.27, 0.13, -0.01]) spare(s, z);
  for (const k of [1, -1]) {
    const z = k > 0 ? -0.43 : 0.16, [x, turn] = onWall(z), out: V3 = [k * Math.cos(turn), 0, Math.sin(turn)];
    stamp(s, 'black', digits('332', 0.27), [k * x, 0.42, z], out, [out[2], 0, -out[0]], skin);
  }
}
function spare(s: Shop, z: number) {
  wallAt(s, 0.41, z, () => {
    s.at([0, 0.045, 0], [0, HALF, 0], () => { cast(s, true, TIGER_LINK); }, [0.9, 1, 1]);
    for (const k of [1, -1]) s.slab('paint', [0, 0.04, k * 0.335], [0.034, 0.09, 0.034], 0);
  });
}

function mantlet(): THREE.BufferGeometry {
  const face: [number, number][] = [[-0.265, 0.12], [-0.265, 0.25], [-0.205, 0.35], [0.205, 0.35], [0.265, 0.25], [0.265, 0.12]];
  const row = (x: number, k: number, dz: number): V3[] => face.map(([y, z]): V3 => [x, y * k, Math.max(0.12, z - dz)]), rows = [row(-0.78, 0.93, 0.1), row(-0.72, 1, 0), row(0.72, 1, 0), row(0.78, 0.93, 0.1)], pos: number[] = [];
  const quad = (a: V3, b: V3, c: V3, d: V3) => { for (const p of [a, b, c, a, c, d]) pos.push(...p); };
  for (let r = 0; r + 1 < rows.length; r++) for (let i = 0; i < face.length; i++) { const j = (i + 1) % face.length; quad(rows[r]![i]!, rows[r + 1]![i]!, rows[r + 1]![j]!, rows[r]![j]!); }
  for (const [q, back] of [[rows[0]!, false], [rows[3]!, true]] as const) for (let i = 1; i + 1 < q.length; i++) pos.push(...q[0]!, ...(back ? q[i + 1]! : q[i]!), ...(back ? q[i]! : q[i + 1]!));
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function gun(s: Shop, muzzle: number): void {
  s.into('gun', () => {
    s.at([0.05, 0, 0], () => {
      s.add('gun', 'cast', mantlet());
      for (const k of [1, -1]) s.slab('cast', [k * 0.655, 0, 0.35], [0.19, 0.42, 0.07], 0.034);
      for (const x of [0.36, 0.45]) s.lathe('gun', 'dark', [[0.017, 0.353], [0, 0.353]], [x, 0.085, 0], 10);
      s.lathe('gun', 'cast', [[0.05, 0.34], [0.046, 0.37], [0.026, 0.374]], [-0.49, 0.08, 0], 14);
      mg34Barrel(s, [-0.49, 0.08, 0.34], [0, 0, 1], 0.12);
    });
    s.at([0, 0, 0], [0, 0, 0], () => { s.lathe('gun', 'cast', [[0.36, 0.34], [0.345, 0.375], [0.28, 0.42]], 32); }, [1, 0.735, 1]);
    s.lathe('gun', 'cast', [[0.275, 0.36], [0.205, 0.415], [0.2, 0.425], [0.2, 0.49], [0.182, 0.5], [0.178, 0.57], [0.163, 0.59], [0.163, 1.31], [0.152, 1.33], [0.11, 1.332]], 32);
    for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.39; s.bolt([Math.cos(a) * 0.222, Math.sin(a) * 0.205, 0.405], [0, 0, 1], 0.028, 0.034, 'cast'); }
  });
  const thick = (z: number) => 0.09 + ((0.08 - 0.09) * (z - 2.16)) / (muzzle - 0.5 - 2.16);
  s.lathe('barrel', 'paint', [[0.118, 1.2], [0.116, 2.08], [0.112, 2.11], [0.094, 2.14], [0.09, 2.16], [0.08, muzzle - 0.52], [0.086, muzzle - 0.5], [0.086, muzzle - 0.42]], 28);
  for (let i = 0; i < 7; i++) { const z = muzzle - 0.72 - i * 0.055; s.lathe('barrel', 'white', [[thick(z) + 0.0015, z - 0.011], [thick(z) + 0.0015, z + 0.011]], 22); }
  brake(s, muzzle, 0.112, 0.044, 0.48);
}

export function buildTiger(def: GroundDef): VehicleModel {
  const s = new Shop(), marks = crossBars(0.34), { w } = PZ6;
  s.plates(def.plates, paste);
  tigerHull(s);
  for (const k of [1, -1]) for (const c of ['black', 'white'] as const) stamp(s, c, marks[c], [k * w, 1.62, -0.75], [k, 0, 0], [0, 0, -k]);
  s.into('turret', () => { turret(s); });
  gun(s, def.gun.barrelLength);
  return { groups: s.build(), stains: [[0.375, 1.95, -3.1, 0.42], [-0.375, 1.95, -3.1, 0.42], [0, 2.18, 5.0, 0.34], [0.3, 1.82, -2.5, -0.3]], running: tigerGear() };
}
