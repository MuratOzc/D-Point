import type * as THREE from 'three';
import { WIDTHS } from './fine.ts';
import { partsIn, runsIn, type Side } from './sides.ts';

export const RANKS = 48;
interface MultiDraw {
  multiDrawElementsWEBGL(mode: number, counts: Int32Array, a: number, type: number, starts: Int32Array, b: number, n: number): void;
  multiDrawElementsInstancedWEBGL(mode: number, counts: Int32Array, a: number, type: number, starts: Int32Array, b: number, copies: Int32Array, c: number, n: number): void;
  multiDrawArraysWEBGL(mode: number, starts: Int32Array, a: number, counts: Int32Array, b: number, n: number): void;
  multiDrawArraysInstancedWEBGL(mode: number, starts: Int32Array, a: number, counts: Int32Array, b: number, copies: Int32Array, c: number, n: number): void;
}
interface Part { start: number; count: number; }
/** For each shape what its runs keep at each width, and how much its largest thing is stretched; for each rank the step of width. */
export interface Thinned { kept: readonly (readonly Uint32Array[] | undefined)[]; stretch: ArrayLike<number>; step: Float32Array; }
interface Calls { starts: Int32Array; counts: Int32Array; copies: Int32Array; table: Uint32Array; }

/** The table holds for each drawing call where its things begin in the same table. */
export const COPY_GLSL = /* glsl */ `
#ifdef USE_BATCHING
	float getIndirectIndex( const in int i ) { return hdListed( int( hdListed( i ) ) + gl_InstanceID ); }
#endif`;

let now: Int32Array | null = null;
const taught = new WeakSet<object>();
/** three draws a batch without copies; while a list of them is set, its call is sent with it. False where the browser cannot. */
export function copying(r: THREE.WebGLRenderer, copies: Int32Array | null): boolean {
  const x = r.extensions.get('WEBGL_multi_draw') as MultiDraw | null;
  if (!x) return false;
  now = copies;
  if (taught.has(x)) return true;
  taught.add(x);
  const elements = x.multiDrawElementsWEBGL.bind(x), arrays = x.multiDrawArraysWEBGL.bind(x);
  x.multiDrawElementsWEBGL = (mode, counts, a, type, starts, b, n) => { if (now) x.multiDrawElementsInstancedWEBGL(mode, counts, a, type, starts, b, now, 0, n); else elements(mode, counts, a, type, starts, b, n); };
  x.multiDrawArraysWEBGL = (mode, starts, a, counts, b, n) => { if (now) x.multiDrawArraysInstancedWEBGL(mode, starts, a, counts, b, now, 0, n); else arrays(mode, starts, a, counts, b, n); };
  return true;
}

/** Puts things of one shape, distance and view into one drawing call, the near ones first. */
export class Copies {
  private ids = new Uint32Array(0);
  private groupOf = new Uint32Array(0);
  private shape = new Uint32Array(0);
  private rank = new Uint8Array(0);
  private bits = new Uint32Array(0);
  private next = new Int32Array(0);
  private size = new Uint32Array(0);
  private at = new Uint32Array(0);
  private order = new Uint32Array(0);
  /** The newest group of each shape and distance; all -1 between two lists. */
  private heads = new Int32Array(0);
  private shapes = 0;
  private things = 0;
  private groups = 0;
  private calls = 0;
  private readonly tally = new Uint32Array(RANKS + 1);
  private thin: Thinned | null = null;

  begin(shapes: number, most: number, thin: Thinned | null = null) {
    this.shapes = shapes;
    this.thin = thin;
    if (this.heads.length < shapes * RANKS) this.heads = new Int32Array(shapes * RANKS).fill(-1);
    if (this.ids.length < most) {
      this.ids = new Uint32Array(most); this.groupOf = new Uint32Array(most); this.shape = new Uint32Array(most); this.rank = new Uint8Array(most); this.bits = new Uint32Array(most);
      this.next = new Int32Array(most); this.size = new Uint32Array(most); this.at = new Uint32Array(most); this.order = new Uint32Array(most);
    }
    this.things = this.groups = this.calls = 0;
    this.tally.fill(0);
  }
  add(id: number, shape: number, rank: number, bits: number, alone: boolean) {
    const key = rank * this.shapes + shape;
    let g = alone ? -1 : this.heads[key];
    while (g >= 0 && this.bits[g] !== bits) g = this.next[g];
    if (g < 0) {
      g = this.groups++;
      this.shape[g] = shape; this.rank[g] = rank; this.bits[g] = bits; this.size[g] = 0; this.next[g] = this.heads[key];
      this.heads[key] = g;
      this.calls += bits ? (this.thin?.kept[shape] ? partsIn(bits) : runsIn(bits)) : 1;
      this.tally[rank + 1]++;
    }
    this.size[g]++;
    this.groupOf[this.things] = g;
    this.ids[this.things++] = id;
  }
  /** Writes the calls and gives their number, the length of the table and the triangles of all copies but the first. */
  write({ starts, counts, copies, table }: Calls, shapes: readonly Part[], sides: readonly (readonly Side[] | undefined)[], bytes: number): { calls: number; filled: number; more: number } {
    const { tally, order, at, shape, rank, size, heads, things, groupOf, ids, thin } = this;
    for (let k = 1; k <= RANKS; k++) tally[k] += tally[k - 1];
    for (let g = 0; g < this.groups; g++) { order[tally[rank[g]]++] = g; heads[rank[g] * this.shapes + shape[g]] = -1; }
    let n = 0, base = this.calls, more = 0;
    for (let q = 0; q < this.groups; q++) {
      const g = order[q], { start, count } = shapes[shape[g]], bits = this.bits[g], many = size[g], first = n;
      const runs = thin?.kept[shape[g]], step = runs ? Math.max(0, Math.min(WIDTHS - 1, Math.floor(thin!.step[rank[g]] - thin!.stretch[shape[g]]))) : 0;
      if (!bits) { const left = runs ? runs[0][step] : count; if (left) { starts[n] = start * bytes; counts[n++] = left; } }
      else {
        const list = sides[shape[g]]!;
        for (let k = 0, on = false; k < list.length; k++) {
          const left = !(bits & (1 << k)) ? 0 : runs ? runs[k][step] : list[k].count;
          if (left && on) counts[n - 1] += left; else if (left) { starts[n] = (start + list[k].start) * bytes; counts[n++] = left; }
          on = left === list[k].count;
        }
      }
      for (let k = first; k < n; k++) { copies[k] = many; table[k] = base; more += (many - 1) * counts[k]; }
      at[g] = base;
      base += many;
    }
    for (let q = 0; q < things; q++) table[at[groupOf[q]]++] = ids[q];
    return { calls: n, filled: base, more: more / 3 };
  }
}
