import * as THREE from 'three';
import { recipeOf, remake } from './known.ts';
import { Packed, packPlaces, packStrip, readIndex, readStrip, type Strip } from './numbers.ts';

type Plain = null | boolean | number | string | [] | [number | string];
interface Shape { attrs: Record<string, Strip>; index: { n: number; planes: number; large: boolean; at: number } | null; ball: number[] | null; box: number[] | null; }
type Entry = ['list', ...Plain[]] | ['object', Record<string, Plain>] | ['map', ...[Plain, Plain][]] | ['known', string, Plain] | ['shape', Shape] | ['bytes', number, number];
interface Head { made: Entry[]; root: Plain; }
const MAGIC = 0x31485644, HEAD_AT = 12, ODD: Readonly<Record<string, number>> = { NaN, Infinity, '-Infinity': -Infinity, '-0': -0 };

/** One file from a tree of plain values, maps, shapes, bytes and known functions. What the tree holds twice, the file holds once. */
export function pack(root: unknown): Uint8Array {
  const made: Entry[] = [], places = new Map<object, number>(), body: Uint8Array[] = [];
  let long = 0;
  const lay = (b: Uint8Array) => { const at = long, gap = -b.length & 3; body.push(b, new Uint8Array(gap)); long += b.length + gap; return at; };
  const shape = (g: THREE.BufferGeometry): Shape => {
    if (!g.boundingSphere) g.computeBoundingSphere();
    if (!g.boundingBox) g.computeBoundingBox();
    const attrs: Shape['attrs'] = {}, { center, radius } = g.boundingSphere!, { min, max } = g.boundingBox!, whole = Number.isFinite(min.x);
    for (const [name, a] of Object.entries(g.attributes)) {
      if (!(a.array instanceof Float32Array) || a.normalized) throw new Error(`${name} is no list of floats`);
      const [strip, bytes] = packStrip(a.array, a.itemSize);
      attrs[name] = { ...strip, at: lay(bytes) };
    }
    const index = g.index && (() => { const [planes, bytes] = packPlaces(g.index.array); return { n: g.index.count, planes, large: g.index.array instanceof Uint32Array, at: lay(bytes) }; })();
    return { attrs, index, ball: [...center.toArray(), radius], box: whole ? [...min.toArray(), ...max.toArray()] : null };
  };
  const entry = (it: object): Entry => {
    const recipe = recipeOf(it);
    if (recipe) return ['known', recipe[0], put(recipe[1])];
    if (it instanceof THREE.BufferGeometry) return ['shape', shape(it)];
    if (it instanceof Uint8Array) return ['bytes', lay(it), it.length];
    if (it instanceof Map) return ['map', ...[...it].map(([k, v]): [Plain, Plain] => [put(k), put(v)])];
    if (Array.isArray(it)) return ['list', ...Array.from(it, put)];
    if (Object.getPrototypeOf(it) === Object.prototype) return ['object', Object.fromEntries(Object.entries(it).map(([k, v]) => [k, put(v)]))];
    throw new Error(`no way to pack ${typeof it === 'function' ? `the function ${String(it).slice(0, 80)}` : it.constructor.name}`);
  };
  const put = (v: unknown): Plain => {
    if (v === undefined) return [];
    if (typeof v === 'number') return Number.isFinite(v) && !Object.is(v, -0) ? v : [Object.is(v, -0) ? '-0' : String(v)];
    if (v === null || typeof v === 'boolean' || typeof v === 'string') return v;
    let at = places.get(v as object);
    if (at === undefined) { const e = entry(v as object); places.set(v as object, at = made.push(e) - 1); }
    return [at];
  };
  const top = put(root), text = new TextEncoder().encode(JSON.stringify({ made, root: top } satisfies Head)), start = HEAD_AT + text.length + (-text.length & 3), out = new Uint8Array(start + long);
  new Uint32Array(out.buffer, 0, 3).set([MAGIC, text.length, start]);
  out.set(text, HEAD_AT);
  let at = start;
  for (const b of body) { out.set(b, at); at += b.length; }
  return out;
}

// These stand outside of `read`: a function made in there would keep the whole file in memory.
const strip = (b: Uint8Array, s: Strip) => new Packed(s.n, s.size, () => readStrip(b, s));
const places = (b: Uint8Array, n: number, planes: number, large: boolean) => new Packed(n, 1, () => readIndex(b, n, planes, large));

export function read(file: ArrayBuffer): unknown {
  const [magic, long, start] = file.byteLength > HEAD_AT ? new Uint32Array(file, 0, 3) : [0, 0, 0];
  if (magic !== MAGIC) throw new Error('This is no file of a vehicle');
  const { made, root } = JSON.parse(new TextDecoder().decode(new Uint8Array(file, HEAD_AT, long))) as Head, had: unknown[] = [];
  const cut = (at: number, n: number) => new Uint8Array(file.slice(start + at, start + at + n));
  const get = (v: Plain): unknown => (!Array.isArray(v) ? v : v.length === 0 ? undefined : typeof v[0] === 'string' ? ODD[v[0]] : had[v[0]]);
  const shape = ({ attrs, index, ball, box }: Shape) => {
    const g = new THREE.BufferGeometry();
    for (const [name, s] of Object.entries(attrs)) g.setAttribute(name, strip(cut(s.at, s.corners * s.size * 4 + s.n * s.planes), s));
    if (index) g.setIndex(places(cut(index.at, index.n * index.planes), index.n, index.planes, index.large));
    if (ball) g.boundingSphere = new THREE.Sphere(new THREE.Vector3().fromArray(ball), ball[3]);
    if (box) g.boundingBox = new THREE.Box3(new THREE.Vector3().fromArray(box), new THREE.Vector3().fromArray(box, 3));
    return g;
  };
  for (const e of made) {
    switch (e[0]) {
      case 'list': had.push((e.slice(1) as Plain[]).map(get)); break;
      case 'object': had.push(Object.fromEntries(Object.entries(e[1]).map(([k, v]) => [k, get(v)]))); break;
      case 'map': had.push(new Map((e.slice(1) as [Plain, Plain][]).map(([k, v]) => [get(k), get(v)]))); break;
      case 'known': had.push(remake(e[1], get(e[2]) as unknown[] | null)); break;
      case 'shape': had.push(shape(e[1])); break;
      case 'bytes': had.push(cut(e[1], e[2])); break;
    }
  }
  return get(root);
}
