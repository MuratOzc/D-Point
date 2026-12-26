import * as THREE from 'three';
import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import type { VehicleState } from '../../../../core/types/state.ts';
import { SAG, slump } from '../../slump.ts';
import { engine, HUB } from './nkl26engine.ts';
import { blade } from './nkl26gear.ts';
import type { Shop } from '../shop.ts';

type Section = (t: number) => { top: V3; low: V3 };
const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const soil = (z: number) => (SAG.drop - z * Math.sin(SAG.pitch)) / Math.cos(SAG.pitch);

function lath(s: Shop, a: V3, b: V3, wide: number, thick: number, roll = 0) {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), len = d.length(), up = Math.abs(d.y) > len * 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0), z = d.clone().normalize(), x = up.cross(z).normalize(), y = z.clone().cross(x);
  const g = new THREE.BoxGeometry(wide, thick, len, 1, 1, Math.max(1, Math.round(len / 0.16))), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const k = 1 - 0.32 * Math.abs(Math.sin((p.getZ(i) + a[0] * 3 + a[2] * 5) * 17)); p.setXY(i, p.getX(i) * k, p.getY(i) * k); }
  g.computeVertexNormals();
  s.add('hull', 'blond', g.rotateZ(roll), new THREE.Matrix4().makeBasis(x, y, z).setPosition(...mix(a, b, 0.5)));
}

function ribs(s: Shop, section: Section): void {
  const IN = 0.032, inset = ([x, y, z]: V3, side: number, dy = 0): V3 => [(x - IN) * side, y + dy, z];
  const posts = [1, 1.27, 1.52, 1.78, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6];
  for (const side of [1, -1]) {
    for (const [i, t] of posts.entries()) {
      const { top, low } = section(t), main = Number.isInteger(t), a = inset(low, side, 0.02), b = inset(top, side, -0.02);
      if (side < 0 && t === 3.5) { lath(s, a, mix(a, b, 0.42), 0.022, 0.026); continue; }
      if (side > 0 && t === 2.5) { lath(s, mix(a, b, 0.55), b, 0.022, 0.026); continue; }
      lath(s, a, b, main ? 0.034 : 0.022, main ? 0.042 : 0.026, i * 0.02);
    }
    const line = (k: number, from: number, to: number, w: number): void => { for (let t = from; t < to; t += 0.5) { const p = section(t), q = section(Math.min(to, t + 0.5)); lath(s, inset(mix(p.low, p.top, k), side), inset(mix(q.low, q.top, k), side), w, w); } };
    line(0.985, 1, 6, 0.034); line(0.03, 0, 6, 0.036); line(0.52, side > 0 ? 2 : 1, side > 0 ? 6 : 3.5, 0.024);
  }
  for (const t of [1, 2, 2.5, 3, 3.5, 4, 5, 6]) {
    const { top, low } = section(t), l = inset(top, 1, -0.025), r = inset(top, -1, -0.025);
    if (t === 3) { lath(s, l, [-0.05, top[1] - 0.16, top[2] - 0.05], 0.03, 0.04); lath(s, [r[0], r[1] - 0.02, r[2]], [-0.2, top[1] - 0.34, top[2] + 0.03], 0.03, 0.04); }
    else if (t === 4) lath(s, [l[0], l[1], l[2]], [r[0] + 0.05, r[1] - 0.36, r[2] + 0.1], 0.03, 0.04);
    else if (t !== 2.5 && t !== 3.5) lath(s, l, r, 0.03, 0.04);
    lath(s, inset(low, 1, 0.03), inset(low, -1, 0.03), 0.03, 0.036);
  }
  lath(s, [0.2, 0.36, 0.9], [-0.33, 0.4, 0.45], 0.05, 0.016); lath(s, [0.1, 0.37, -0.1], [0.36, 0.5, -0.42], 0.06, 0.014); lath(s, [-0.36, 0.36, -0.2], [-0.02, 0.4, 0.2], 0.045, 0.014); lath(s, [0.3, 0.35, -1.15], [-0.3, 0.39, -1.02], 0.05, 0.016);
}

function tank(s: Shop) {
  const L = 0.4, R = 0.225, N = 26, M = 10, rows: V3[][] = [];
  for (let j = 0; j <= M; j++) {
    const z = -L + (2 * L * j) / M, open = Math.max(0, 1 - Math.abs(z + 0.05) / 0.26);
    rows.push(Array.from({ length: N + 1 }, (_, i): V3 => { const a = Math.PI / 2 + 0.1 + open * 0.42 + ((Math.PI * 2 - 0.2 - open * 0.84) * i) / N, lip = Math.max(0, 1 - Math.min(i, N - i) / 3.2) * open, r = R * (1 + 0.05 * Math.sin(z * 23 + a * 3)) + lip * 0.13 * (1 + 0.5 * Math.sin(z * 40)); return [Math.cos(a) * r, Math.sin(a) * r * 0.98, z]; }));
  }
  const pos: number[] = [];
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const [a, b, c, d] = [rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]]; pos.push(...a, ...b, ...c, ...a, ...c, ...d); }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  s.at([0.02, 0.6, -0.72], [0.06, 0.05, 0.1], () => {
    s.add('hull', 'rust', g);
    for (const k of [1, -1]) s.lathe('hull', 'rust', [[0, k * L * 1.03], [R * 0.6, k * L * 1.02], [R, k * L]], N);
  });
}

function toppled(s: Shop) {
  const z = -1.4, up = 0.3;
  s.at([0.05, soil(z) + up, z], [-1.03, 0.1, 0.16], () => { s.at([0, -0.9, 1.35], () => {
    engine(s, null);
    s.at(HUB, [0, 0, 0.62], () => {
      blade(s);
      s.at([0, 0, 0], [0, 0, Math.PI], () => { blade(s, 1, 0.3); for (let i = 0; i < 5; i++) s.slab('blond', [-0.045 + i * 0.022, 0.37 + 0.035 * Math.sin(i * 2.3), 0.004 * i], [0.016, 0.11 + 0.05 * Math.sin(i * 1.7), 0.014], [0.12 * Math.sin(i * 3), 0, 0.1 * Math.cos(i * 2)], 0.002); });
      s.lathe('hull', 'blond', [[0, -0.05], [0.082, -0.05], [0.094, -0.03], [0.094, 0.03], [0.082, 0.05], [0, 0.05]], 20).lathe('hull', 'steel', [[0, -0.1], [0.024, -0.098], [0.032, -0.064], [0.076, -0.062], [0.078, -0.05]], 18);
    });
  }); });
  const at = (x: number, zz: number, up: number): V3 => [x, soil(zz) + up, zz];
  s.at(at(1.15, -2.5, 0.05), [-Math.PI / 2 - SAG.pitch, 0, 2.2], () => { blade(s); for (let i = 0; i < 4; i++) s.slab('blond', [-0.03 + i * 0.021, -0.02 - 0.04 * Math.sin(i * 1.9), 0], [0.015, 0.12, 0.013], [0, 0, 0.1 * Math.sin(i * 5)], 0.002); });
  s.path('tin', [[0.375, 0.425, -1.6], [0.62, 0.44, -1.72], at(0.98, -1.96, 0.05), at(1.36, -2.02, 0.012)], 0.0125, 8, 0.4).path('tin', [[-0.375, 0.425, -1.6], [-0.58, 0.5, -1.75], [-0.86, 0.62, -1.93], at(-1.2, -2.2, 0.05)], 0.0125, 8, 0.4);
  s.path('tin', [at(-1.06, -1.1, 0.014), at(-0.98, -1.42, 0.03), at(-1.1, -1.72, 0.014)], 0.0125, 8, 0.4);
}
export function wreckage(s: Shop, section: Section): void { ribs(s, section); tank(s); toppled(s); }

interface Foot { side: 1 | -1; end: 1 | -1; pivot: V3; }
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3();
export function lying(foot: THREE.Object3D, { side, end, pivot }: Foot, s: VehicleState, def: GroundDef): boolean {
  const off = (side > 0 ? 0 : 1) + (end > 0 ? 0 : 2) === s.id % 4, flat = off && !def.skis;
  _p.set(pivot[0] + (off ? side * (def.skis ? 0.5 : 0.62) : side * 0.05), flat ? 0.075 : pivot[1], pivot[2] + (off ? end * 0.28 : 0));
  _q.setFromEuler(_e.set(0, off ? side * end * 0.55 : side * end * 0.12, flat ? side * (Math.PI / 2) : side * -0.05, 'YXZ'));
  _m.compose(_p, _q, _s).premultiply(new THREE.Matrix4().copy(slump(s, def, s.deathCause ?? 'crew').hull).invert()).decompose(foot.position, foot.quaternion, _p);
  return off;
}
