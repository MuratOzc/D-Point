import * as THREE from 'three';
import { letGo } from '../gpu/send.ts';

export const viewer = { pos: new THREE.Vector3(), scale: 900, slack: 1 };
export const ghost = new THREE.MeshBasicMaterial({ visible: false, side: THREE.FrontSide });
ghost.shadowSide = THREE.BackSide;

export const CELLS = [0.03, 0.085, 0.24] as const;
export function stepFor(d: number, now: number): number {
  const seen = (d * viewer.slack) / viewer.scale;
  let k = 0;
  for (let i = 0; i < CELLS.length; i++) if (seen > CELLS[i] * (now > i ? 0.9 : 1)) k = i + 1;
  return k;
}

const SHARP = new Set(['surf', 'store']);
let table = new Int32Array(1 << 18), keys = new Int32Array(0);
function group(n: number, w: number, out: Uint32Array) {
  let size = 1 << 12;
  while (size < n * 2) size <<= 1;
  if (table.length < size) table = new Int32Array(size);
  table.fill(-1, 0, size);
  const first = new Uint32Array(n);
  let made = 0;
  for (let i = 0; i < n; i++) {
    const at = i * w;
    let h = 0x811c9dc5;
    for (let k = 0; k < w; k++) { h = Math.imul(h ^ keys[at + k], 0x01000193); h ^= h >>> 15; }
    h = (h ^ (h >>> 13)) & (size - 1);
    for (;;) {
      const g = table[h];
      if (g < 0) { table[h] = made; first[made] = i; out[i] = made++; break; }
      let same = true;
      const b = first[g] * w;
      for (let k = 0; k < w; k++) if (keys[at + k] !== keys[b + k]) { same = false; break; }
      if (same) { out[i] = g; break; }
      h = (h + 1) & (size - 1);
    }
  }
  return made;
}

/** The same triangles with every corner stored once: only corners that agree to the last bit become one. */
export function weld(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const list = Object.entries(src.attributes).map(([name, a]) => { const { array: d } = a, wide = d.BYTES_PER_ELEMENT === 4; return { name, a, bits: wide ? new Int32Array(d.buffer, d.byteOffset, d.length) : d }; }), n = src.getAttribute('position').count, w = list.reduce((s, { a }) => s + a.itemSize, 0);
  if (keys.length < n * w) keys = new Int32Array(n * w);
  let column = 0;
  for (const { a, bits } of list) {
    const z = a.itemSize;
    for (let i = 0; i < n; i++) for (let q = 0; q < z; q++) keys[i * w + column + q] = bits[i * z + q];
    column += z;
  }
  const vert = new Uint32Array(n), verts = group(n, w, vert), out = new THREE.BufferGeometry();
  for (const { name, a } of list) {
    const z = a.itemSize, from = a.array, to = new (from.constructor as Float32ArrayConstructor)(verts * z);
    for (let i = 0; i < n; i++) for (let q = 0; q < z; q++) to[vert[i] * z + q] = from[i * z + q];
    out.setAttribute(name, new THREE.BufferAttribute(to, z, a.normalized));
  }
  return out.setIndex(new THREE.BufferAttribute(verts > 65535 ? vert : new Uint16Array(vert), 1));
}

const loose = new WeakSet<THREE.BufferGeometry>();
export function welded(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = weld(src);
  out.computeBoundingSphere();
  loose.add(out);
  return out;
}

/** With `each`, a corner counts once for every triangle that uses it, as if none were shared. */
export function lean(src: THREE.BufferGeometry, cell: number, each = false): THREE.BufferGeometry {
  const pos = src.getAttribute('position').array, n = pos.length / 3, index = src.index?.array, names = Object.keys(src.attributes).filter((k) => k !== 'position' && (cell === 0 || k !== 'uv')), attrs = names.map((k) => src.getAttribute(k));
  const step = cell || 1e-4, w = 1 + attrs.reduce((s, a) => s + a.itemSize, 0);
  if (keys.length < n * w) keys = new Int32Array(n * w);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) keys[i * 3 + k] = Math.round(pos[i * 3 + k] / step);
  const spot = new Uint32Array(n), spots = group(n, 3, spot), mean = new Float64Array(spots * 3), hits = new Uint32Array(spots), corners = each && index ? index : null, uses = corners ? corners.length : n;
  for (let u = 0; u < uses; u++) { const i = corners ? corners[u] : u, s = spot[i]; hits[s]++; for (let k = 0; k < 3; k++) mean[s * 3 + k] += pos[i * 3 + k]; }
  for (let i = 0; i < n; i++) keys[i * w] = spot[i];
  let column = 1;
  for (const [j, { array: from, itemSize: z }] of attrs.entries()) {
    const name = names[j], k = cell === 0 ? (name === 'normal' ? 100 : 4000) : name === 'normal' ? 1.45 : name === 'surf' ? 1 : SHARP.has(name) ? 8 : name === 'color' || name === 'tint' ? 5 : 0;
    for (let i = 0; i < n; i++) for (let q = 0; q < z; q++) keys[i * w + column + q] = Math.round(from[i * z + q] * k);
    column += z;
  }
  const vert = new Uint32Array(n), verts = group(n, w, vert), out = new THREE.BufferGeometry(), p = new Float32Array(verts * 3), count = new Uint32Array(verts);
  for (let u = 0; u < uses; u++) count[vert[corners ? corners[u] : u]]++;
  for (let i = 0; i < n; i++) { const v = vert[i], s = spot[i]; for (let k = 0; k < 3; k++) p[v * 3 + k] = mean[s * 3 + k] / hits[s]; }
  out.setAttribute('position', new THREE.BufferAttribute(p, 3));
  for (const [j, { array: from, itemSize: z }] of attrs.entries()) {
    const d = new Float32Array(verts * z);
    if (SHARP.has(names[j])) for (let i = 0; i < n; i++) for (let q = 0; q < z; q++) d[vert[i] * z + q] = from[i * z + q];
    else for (let u = 0; u < uses; u++) for (let i = corners ? corners[u] : u, q = 0, v = vert[i], c = count[v]; q < z; q++) d[v * z + q] += from[i * z + q] / c;
    if (names[j] === 'normal') for (let v = 0; v < verts; v++) { const l = Math.hypot(d[v * 3], d[v * 3 + 1], d[v * 3 + 2]) || 1; for (let q = 0; q < 3; q++) d[v * 3 + q] /= l; }
    out.setAttribute(names[j], new THREE.BufferAttribute(d, z));
  }
  const m = index ? index.length : n, idx = new Uint32Array(m), dedupe = cell > 0 && spots < 131072;
  let used = 0;
  if (dedupe && keys.length < m) keys = new Int32Array(m);
  for (let t = 0; t < m; t += 3) {
    const i = index ? index[t] : t, j = index ? index[t + 1] : t + 1, k = index ? index[t + 2] : t + 2, a = spot[i], b = spot[j], c = spot[k];
    if (a === b || b === c || a === c) continue;
    if (dedupe) {
      if (a < b && a < c) { keys[used] = a; keys[used + 1] = b; keys[used + 2] = c; }
      else if (b < c) { keys[used] = b; keys[used + 1] = c; keys[used + 2] = a; }
      else { keys[used] = c; keys[used + 1] = a; keys[used + 2] = b; }
    }
    idx[used++] = vert[i]; idx[used++] = vert[j]; idx[used++] = vert[k];
  }
  if (dedupe && used) {
    const all = used / 3, own = new Uint32Array(all);
    group(all, 3, own);
    used = 0;
    for (let t = 0, fresh = 0; t < all; t++) if (own[t] === fresh) { fresh++; for (let k = 0; k < 3; k++) idx[used++] = idx[t * 3 + k]; }
  }
  out.setIndex(new THREE.BufferAttribute(verts > 65535 ? idx.slice(0, used) : new Uint16Array(idx.subarray(0, used)), 1));
  out.boundingSphere = src.boundingSphere ?? (src.computeBoundingSphere(), src.boundingSphere);
  return out;
}

const cache = new WeakMap<THREE.BufferGeometry, (THREE.BufferGeometry | undefined)[]>();
const finest = (src: THREE.BufferGeometry) => lean(src, 0, loose.has(src));
export function shape(src: THREE.BufferGeometry, step: number): THREE.BufferGeometry {
  if (step === 0 && src.index) return src;
  let list = cache.get(src);
  if (!list) cache.set(src, list = []);
  return (list[step] ??= step === 0 ? finest(src) : lean(step === 1 && src.index ? finest(src) : shape(src, step - 1), CELLS[step - 1]));
}

export const stepsOf = (src: THREE.BufferGeometry): readonly (THREE.BufferGeometry | undefined)[] => cache.get(src) ?? [];
export function keepSteps(src: THREE.BufferGeometry, steps: readonly (THREE.BufferGeometry | undefined)[]): void { cache.set(src, [...steps]); }

export function release(g: THREE.BufferGeometry): void {
  if (!g.boundingSphere) g.computeBoundingSphere();
  for (const a of [...Object.values(g.attributes), g.index]) if (a) letGo(a as THREE.BufferAttribute);
}
export function releaseSteps(src: THREE.BufferGeometry, keep = -1): void { cache.get(src)?.forEach((g, step) => { if (g && step !== keep) release(g); }); }

function move(from: ArrayLike<number>, n: number, by: THREE.Matrix4 | THREE.Matrix3, to: Float32Array, at: number) {
  const e = by.elements;
  if (e.length === 9) for (let i = 0, end = n * 3; i < end; i += 3) {
    const x = from[i], y = from[i + 1], z = from[i + 2], a = e[0] * x + e[3] * y + e[6] * z, b = e[1] * x + e[4] * y + e[7] * z, c = e[2] * x + e[5] * y + e[8] * z, k = 1 / (Math.sqrt(a * a + b * b + c * c) || 1);
    to[at + i] = a * k; to[at + i + 1] = b * k; to[at + i + 2] = c * k;
  } else for (let i = 0, end = n * 3; i < end; i += 3) {
    const x = from[i], y = from[i + 1], z = from[i + 2];
    to[at + i] = e[0] * x + e[4] * y + e[8] * z + e[12]; to[at + i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; to[at + i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
  }
}
export interface Piece { geo: THREE.BufferGeometry; at?: THREE.Matrix4; surf?: number; color?: [number, number, number, number]; }
export function fuse(pieces: Piece[], want: Record<string, number>): THREE.BufferGeometry {
  const total = pieces.reduce((s, p) => s + p.geo.getAttribute('position').count, 0), out = new THREE.BufferGeometry(), data = Object.entries(want).map(([k, z]) => [k, z, new Float32Array(total * z)] as const), idx = new Uint32Array(pieces.reduce((s, { geo }) => s + (geo.index?.count ?? geo.getAttribute('position').count), 0));
  const nm = new THREE.Matrix3();
  let base = 0, used = 0;
  for (const { geo, at, surf, color } of pieces) {
    const n = geo.getAttribute('position').count;
    if (at) nm.getNormalMatrix(at);
    for (const [k, z, to] of data) {
      const a = geo.getAttribute(k) as THREE.BufferAttribute | undefined;
      if (k === 'surf' && surf !== undefined) to.fill(surf, base, base + n);
      else if (k === 'color' && color) for (let i = 0; i < n; i++) to.set(color, (base + i) * 4);
      else if (a && at && (k === 'position' || k === 'normal')) move(a.array, n, k === 'normal' ? nm : at, to, base * 3);
      else if (a) to.set(a.array as Float32Array, base * z);
    }
    const ix = geo.index?.array, flip = at !== undefined && at.determinant() < 0, m = ix ? ix.length : n;
    for (let i = 0; i < m; i += 3) { const [a, b, c] = ix ? [ix[i], ix[i + 1], ix[i + 2]] : [i, i + 1, i + 2]; idx[used++] = base + a; idx[used++] = base + (flip ? c : b); idx[used++] = base + (flip ? b : c); }
    base += n;
  }
  for (const [k, z, to] of data) out.setAttribute(k, new THREE.BufferAttribute(to, z));
  out.setIndex(new THREE.BufferAttribute(total > 65535 ? idx : new Uint16Array(idx), 1));
  out.computeBoundingSphere();
  return out;
}
