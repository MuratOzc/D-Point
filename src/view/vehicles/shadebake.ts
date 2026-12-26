import * as THREE from 'three';
import type { V3 } from '../../core/types/ids.ts';

export interface AOVolume { tex: THREE.Data3DTexture; min: THREE.Vector3; inv: THREE.Vector3; }
export const blankAO = ((): AOVolume => {
  const tex = new THREE.Data3DTexture(new Uint8Array([255]), 1, 1, 1);
  tex.format = THREE.RedFormat;
  tex.needsUpdate = true;
  return { tex, min: new THREE.Vector3(), inv: new THREE.Vector3(1, 1, 1) };
})();

const AO_CELL = 0.07;
export function volumeOf(cells: Uint8Array<ArrayBuffer>, size: V3, min: V3): AOVolume {
  const tex = new THREE.Data3DTexture(cells, ...size);
  tex.format = THREE.RedFormat;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return { tex, min: new THREE.Vector3(...min), inv: new THREE.Vector3(1 / (size[0] * AO_CELL), 1 / (size[1] * AO_CELL), 1 / (size[2] * AO_CELL)) };
}
export function bakeAO(list: { geo: THREE.BufferGeometry; m?: THREE.Matrix4 }[], floorY: number): AOVolume {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const soups = list.map(({ geo, m }) => {
    const p = geo.getAttribute('position').array, ix = geo.index?.array, n = ix ? ix.length : p.length / 3, e = m?.elements, out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const k = (ix ? ix[i] : i) * 3, x = p[k], y = p[k + 1], z = p[k + 2];
      for (let q = 0; q < 3; q++) {
        const v = e ? e[q] * x + e[4 + q] * y + e[8 + q] * z + e[12 + q] : q === 0 ? x : q === 1 ? y : z;
        out[i * 3 + q] = v;
        if (v < lo[q]) lo[q] = v;
        if (v > hi[q]) hi[q] = v;
      }
    }
    return out;
  });
  const C = AO_CELL, REACH = 9, PAD = REACH + 1, [x0, y0, z0] = lo.map((v) => v - C * 3) as [number, number, number];
  const [nx, ny, nz] = hi.map((v, q) => Math.ceil((v - lo[q]) / C + 6)) as [number, number, number];
  const sx = nx + PAD * 2, sy = ny + PAD * 2, sz = nz + PAD * 2, solidAt = new Uint8Array(sx * sy * sz), at = (x: number, y: number, z: number) => x + PAD + sx * (y + PAD + sy * (z + PAD));
  for (const t of soups) for (let i = 0; i < t.length; i += 9) {
    const ax = t[i], ay = t[i + 1], az = t[i + 2], ux = t[i + 3] - ax, uy = t[i + 4] - ay, uz = t[i + 5] - az, vx = t[i + 6] - ax, vy = t[i + 7] - ay, vz = t[i + 8] - az;
    const steps = Math.max(1, Math.min(80, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz)) / (C * 0.8))));
    for (let u = 0; u <= steps; u++) for (let w = 0; w <= steps - u; w++) {
      const s = u / steps, r = w / steps;
      solidAt[at(Math.floor((ax + ux * s + vx * r - x0) / C), Math.floor((ay + uy * s + vy * r - y0) / C), Math.floor((az + uz * s + vz * r - z0) / C))] = 1;
    }
  }
  let near = solidAt;
  for (const step of [1, sx, sx * sy]) {
    const wide = new Uint8Array(near.length);
    for (let i = step * 2; i < near.length - step * 2; i++) wide[i] = near[i] | near[i - step] | near[i + step] | near[i - step * 2] | near[i + step * 2];
    near = wide;
  }
  const dirs: { d: number; dy: number; w: number }[] = [];
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) dirs.push({ d: x + sx * (y + sy * z), dy: y, w: 1 + 0.35 * y });
  const total = dirs.reduce((s, d) => s + d.w, 0), floor = Math.floor((floorY - y0) / C);
  const open = new Float32Array(solidAt.length).fill(-1);
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const i = at(x, y, z);
    if (solidAt[i]) continue;
    if (!near[i]) { open[i] = 0.6; continue; }
    let sum = 0;
    for (const { d, dy, w } of dirs) {
      let free = 1;
      for (let s = 1; s <= REACH; s++) {
        if (y + dy * s < floor) { free = 0.25 + 0.05 * s; break; }
        if (solidAt[i + d * s]) { free = (s - 1) / 12; break; }
      }
      sum += free * w;
    }
    open[i] = sum / total;
  }
  const around = dirs.map((d) => d.d), out = new Uint8Array(nx * ny * nz);
  for (let z = 0, o = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, o++) {
    const i = at(x, y, z), own = open[i];
    let s = own >= 0 ? own * 6 : 0, n = own >= 0 ? 6 : 0;
    for (const d of around) { const v = open[i + d]; if (v >= 0) { s += v; n++; } }
    out[o] = Math.round(255 * Math.min(1, n ? s / n : 0.2));
  }
  return volumeOf(out, [nx, ny, nz], [x0, y0, z0]);
}
