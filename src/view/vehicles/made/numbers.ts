import * as THREE from 'three';

type Numbers = Float32Array | Uint16Array | Uint32Array;
/** How the numbers of the corners lie in a file: every different corner once, then for each corner its place among them. */
export interface Strip { n: number; size: number; corners: number; planes: number; at: number; }

function planesOf(codes: Int32Array): [planes: number, bytes: Uint8Array] {
  let all = 0;
  for (let i = 0; i < codes.length; i++) all |= codes[i] = (codes[i] << 1) ^ (codes[i] >> 31);
  const planes = all >>> 24 ? 4 : all >>> 16 ? 3 : all >>> 8 ? 2 : 1, n = codes.length, out = new Uint8Array(n * planes);
  for (let p = 0; p < planes; p++) for (let i = 0; i < n; i++) out[p * n + i] = codes[i] >>> (p * 8);
  return [planes, out];
}
/** Every place as its distance below the first one not used yet. */
export function packPlaces(from: ArrayLike<number>): [planes: number, bytes: Uint8Array] {
  const codes = new Int32Array(from.length);
  for (let i = 0, top = 0; i < from.length; i++) { codes[i] = top - from[i]; if (from[i] >= top) top = from[i] + 1; }
  return planesOf(codes);
}
export function packStrip(from: Float32Array, size: number): [strip: Omit<Strip, 'at'>, bytes: Uint8Array] {
  const n = from.length / size, bits = new Int32Array(from.buffer, from.byteOffset, from.length), had = new Map<string, number>(), table: number[] = [], places = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const own = bits.subarray(i * size, (i + 1) * size), key = own.join();
    let k = had.get(key);
    if (k === undefined) { had.set(key, k = had.size); table.push(...own); }
    places[i] = k;
  }
  const [planes, bytes] = packPlaces(places), corners = new Uint8Array(new Int32Array(table).buffer), out = new Uint8Array(corners.length + bytes.length);
  out.set(corners);
  out.set(bytes, corners.length);
  return [{ n, size, corners: had.size, planes }, out];
}

function code(b: Uint8Array, at: number, n: number, planes: number) {
  let v = b[at];
  if (planes > 1) v |= b[at + n] << 8;
  if (planes > 2) v |= b[at + 2 * n] << 16;
  if (planes > 3) v |= b[at + 3 * n] << 24;
  return (v >>> 1) ^ -(v & 1);
}
export function readStrip(b: Uint8Array, { n, size, corners, planes }: Strip): Float32Array {
  const table = new Float32Array(b.buffer, b.byteOffset, corners * size), at = table.byteLength, out = new Float32Array(n * size);
  for (let i = 0, o = 0, top = 0; i < n; i++) {
    const k = top - code(b, at + i, n, planes);
    if (k >= top) top = k + 1;
    for (let q = k * size, end = q + size; q < end; q++) out[o++] = table[q];
  }
  return out;
}
export function readIndex(b: Uint8Array, n: number, planes: number, large: boolean): Uint16Array | Uint32Array {
  const out = large ? new Uint32Array(n) : new Uint16Array(n);
  for (let i = 0, top = 0; i < n; i++) { const v = top - code(b, i, n, planes); out[i] = v; if (v >= top) top = v + 1; }
  return out;
}

/** Numbers that stay packed. Whoever asks gets them unpacked, and they go again when nobody holds them; what is written into them is lost. */
export class Packed extends THREE.BufferAttribute {
  private read: (() => Numbers) | null;
  constructor(count: number, size: number, read: () => Numbers) {
    super(new Float32Array(0), size);
    (this as { count: number }).count = count;
    this.read = read;
    let last: WeakRef<Numbers> | null = null;
    Object.defineProperty(this, 'array', {
      configurable: true, enumerable: true,
      get: () => { let a = last?.deref(); if (!a) last = new WeakRef(a = read()); return a; },
      set: (value: unknown) => { Object.defineProperty(this, 'array', { configurable: true, enumerable: true, writable: true, value }); this.read = null; },
    });
  }
  twin(): Packed { return new Packed(this.count, this.itemSize, this.read!); }
}
