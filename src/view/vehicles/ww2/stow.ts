import * as THREE from 'three';
import type { V3 } from '../../../core/types/ids.ts';
import { xf, type MatKey } from '../kit.ts';
import { Shop } from './shop.ts';

const HALF = Math.PI / 2, TAU = Math.PI * 2;
const dent = (x: number, y: number, z: number, k: number) => Math.sin(x * 9.1 + k * 3.7) * Math.sin(y * 11.3 + k * 1.9) * Math.sin(z * 8.3 + k * 5.1);

export function pillow([w, h, d]: V3, round = 0.35, sag = 0.12, k = 1, nx = 10, ny = 6): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], e = Math.max(0.12, round), pw = (v: number) => Math.sign(v) * Math.abs(v) ** e;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const a = (i / nx) * TAU, b = (j / ny - 0.5) * Math.PI, c = Math.cos(b) ** e;
    const x = pw(Math.cos(a)) * c, y = pw(Math.sin(b)), z = pw(Math.sin(a)) * c, f = 1 + sag * dent(x * w * 4, y, z * d * 4, k);
    pos.push((x * w * f) / 2, (Math.max(y, -0.98) * h * (y > 0 ? f : 1)) / 2, (z * d * f) / 2);
  }
  const m = nx + 1;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = j * m + i; if (j > 0) idx.push(p, p + m + 1, p + 1); if (j < ny - 1) idx.push(p, p + m, p + m + 1); }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const strap = (s: Shop, mat: MatKey, c: V3, [w, h, d]: V3, rot: V3 = [0, 0, 0]) => {
  s.at(c, rot, () => {
    s.block(mat, [0, h / 2 + 0.003, 0], [w, 0.008, d + 0.012], 'XxYZz').block(mat, [0, 0, d / 2 + 0.003], [w, h, 0.008], 'XxZ').block(mat, [0, 0, -d / 2 - 0.003], [w, h, 0.008], 'Xxz');
    s.block('dark', [0, h * 0.18, d / 2 + 0.01], [w * 1.5, 0.03, 0.01], 'XxYyZ');
  });
};
export function tarp(s: Shop, c: V3, [w, h, d]: V3, rot: V3 = [0, 0, 0], mat: MatKey = 'tarp', straps = 2): void {
  s.at(c, rot, () => {
    const n = Math.max(2, Math.round(h / 0.055));
    for (let i = 0; i < n; i++) s.add(s.g, mat, pillow([w * (1 - 0.03 * ((i * 7) % 3)), (h / n) * 1.25, d * (1 - 0.05 * ((i * 5) % 3))], 0.2, 0.1, i + w * 7, 14, 4), xf([0.012 * ((i % 3) - 1), (h * (i + 0.5)) / n, 0.01 * ((i % 2) * 2 - 1)]));
    for (let i = 0; i < straps; i++) strap(s, 'tan', [w * ((i + 0.5) / straps - 0.5) * 1.15, h / 2, 0], [0.035, h * 1.04, d]);
  });
}
export function rolled(s: Shop, c: V3, len: number, r = 0.1, rot: V3 = [0, 0, 0], mat: MatKey = 'canvas', straps = 2): void {
  s.at(c, rot, () => {
    const n = Math.max(6, Math.round(len / 0.13)), seg = 12, pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= n; i++) for (let j = 0; j <= seg; j++) {
      const x = (i / n - 0.5) * len, a = (j / seg) * TAU, tied = Math.min(1, ...Array.from({ length: straps }, (_, q) => Math.abs(x - len * ((q + 0.5) / straps - 0.5) * 1.1) / 0.1));
      const q = r * (0.86 + 0.14 * tied) * (1 + 0.05 * Math.sin(a * 3 + x * 7) + 0.03 * Math.sin(x * 31 + a)) * (i === 0 || i === n ? 0.94 : 1);
      pos.push(x, Math.sin(a) * q - 0.012 * Math.sin((i / n) * Math.PI), Math.cos(a) * q);
    }
    const m = seg + 1;
    for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const p = i * m + j; idx.push(p, p + m + 1, p + 1, p, p + m, p + m + 1); }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    s.add(s.g, mat, g);
    for (const k of [1, -1]) {
      s.add(s.g, mat, new THREE.CircleGeometry(r * 0.93, seg).rotateY(k * HALF), xf([(k * len) / 2 - k * 0.02, 0, 0]));
      s.add(s.g, 'dark', new THREE.TorusGeometry(r * 0.5, r * 0.035, 3, 10).rotateY(HALF), xf([(k * len) / 2 - k * 0.018, 0, 0]));
    }
    for (let q = 0; q < straps; q++) s.spin('tan', [[r * 0.93, -0.018], [r * 0.95, -0.016], [r * 0.95, 0.016], [r * 0.93, 0.018]], seg, [len * ((q + 0.5) / straps - 0.5) * 1.1, 0, 0]);
  });
}
export function bag(s: Shop, c: V3, size: V3, rot: V3 = [0, 0, 0], mat: MatKey = 'tan'): void {
  s.at(c, rot, () => {
    s.add(s.g, mat, pillow(size, 0.4, 0.16, size[0] * 13 + c[0]), xf([0, size[1] / 2, 0]));
    s.add(s.g, mat, pillow([size[0] * 0.92, size[1] * 0.28, size[2] * 1.04], 0.3, 0.1, 3), xf([0, size[1] * 0.86, 0.01]));
    for (const x of [-0.24, 0.24]) s.block('dark', [x * size[0], size[1] * 0.62, size[2] / 2 + 0.006], [0.022, size[1] * 0.5, 0.008], 'XxYyZ');
  });
}
export function bucket(s: Shop, c: V3, rot: V3 = [0, 0, 0], mat: MatKey = 'base'): void {
  s.at(c, rot, () => {
    s.turn(mat, [[0, 0.004], [0.095, 0.004], [0.1, 0], [0.135, 0.24], [0.142, 0.245], [0.142, 0.255], [0.13, 0.255], [0.094, 0.02], [0, 0.02]], 14);
    s.path('steel', [[-0.14, 0.235, 0], [-0.1, 0.12, 0.12], [0, 0.07, 0.16], [0.1, 0.12, 0.12], [0.14, 0.235, 0]], 0.005, 4);
  });
}
export function helmet(s: Shop, c: V3, rot: V3 = [0, 0, 0], kind: 'german' | 'us' | 'soviet' = 'german', mat: MatKey = 'base'): void {
  s.at(c, rot, () => {
    const g = new THREE.SphereGeometry(0.142, 12, 7, 0, TAU, 0, HALF), p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), low = 1 - y / 0.142, flare = kind === 'german' && low > 0.75 ? 1.12 : low > 0.92 ? 1.05 : 1, z = p.getZ(i);
      p.setXYZ(i, p.getX(i) * 0.86 * flare, y * 1.12 - (kind === 'german' && z < 0.05 ? low ** 4 * 0.05 : 0), z * 1.02 * flare);
    }
    g.computeVertexNormals();
    s.add(s.g, mat, g);
    s.path('dark', [[0.12, 0, 0.02], [0.09, -0.06, 0.1], [0, -0.08, 0.12], [-0.09, -0.06, 0.1], [-0.12, 0, 0.02]], 0.006, 4);
  });
}
export function ropeCoil(s: Shop, c: V3, r = 0.16, rot: V3 = [0, 0, 0], turns = 3, mat: MatKey = 'tan'): void {
  s.at(c, rot, () => {
    for (let i = 0; i < turns; i++) s.add(s.g, mat, new THREE.TorusGeometry(r - 0.012 * (i % 2), 0.014, 5, 18).rotateX(HALF), xf([0.006 * (i % 3), 0.014 + i * 0.022, 0.008 * ((i * 2) % 3)], [0.03 * (i - 1), i, 0]));
    for (const a of [0.4, 2.6]) s.add(s.g, mat, new THREE.TorusGeometry(0.05, 0.01, 4, 8), xf([Math.cos(a) * r, turns * 0.012 + 0.008, Math.sin(a) * r], [0, -a, 0]));
  });
}
export function log(s: Shop, a: V3, b: V3, r = 0.09): void {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], at = (t: number): V3 => [a[0] + dx * t, a[1] + dy * t, a[2] + dz * t], l = Math.hypot(dx, dy, dz);
  s.rod('wood', a, b, r, 11, r * 0.88);
  for (const t of [0.18, 0.82]) s.rod('steel', at(t - 0.018 / l), at(t + 0.018 / l), r * 1.04, 11);
}
export const clip = (s: Shop, c: V3, rot: V3 = [0, 0, 0], w = 0.06): void => {
  s.at(c, rot, () => { s.block('base', [0, 0.004, 0], [w * 1.5, 0.008, 0.032], 'XxYZz').block('base', [0, 0.022, 0], [w, 0.034, 0.024], 'XxYZz').block('steel', [w * 0.62, 0.03, 0], [0.014, 0.03, 0.012], 'XxYZz'); });
};
