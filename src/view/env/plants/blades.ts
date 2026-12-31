import * as THREE from 'three';
import { Lines, letGo } from '../../gpu/send.ts';
import type { Field } from '../props/field.ts';

export const PATCH = 8;
const WIDE = 2048, BLOCK = 64, MOST = WIDE, EDGE = 1, ACROSS = PATCH + 2 * EDGE, AT_ONCE = 40000, SURE = 0.02;

/** The blades of a patch, those that stay longest first, and how many of them each level has. */
export interface Turf { x: Float32Array; z: Float32Array; rnd: Float32Array; turn: Float32Array; rank: Float32Array; levels: readonly { from: number; steps: number; count: number }[]; }
interface Patch { key: number; x: number; z: number; at: number; level: number; used: number; counts: Int32Array; }
interface Call { d: number; at: number; n: number; steps: number; x: number; z: number; }
interface Want { turf: number; key: number; x: number; z: number; hash: number; d: number; level: number; }

export const BLADES_GLSL = /* glsl */`
uniform highp usampler2D tBlades;
/** Where the blade stands, and its rank, chance, turn and seed. */
vec2 bladeAt( int call, int k, out vec4 own ) {
  uvec2 c = texelFetch( tBlades, ivec2( call, 0 ), 0 ).rg;
  int i = int( c.x ) + k;
  uvec2 b = texelFetch( tBlades, ivec2( i % ${WIDE}, i / ${WIDE} ), 0 ).rg;
  own = vec4( float( b.y & 65535u ) / 65535.0, vec3( uvec3( b.y >> 16u, b.y >> 24u, b.x >> 24u ) & 255u ) / 255.0 );
  return ( vec2( c.y & 65535u, c.y >> 16u ) - 32768.0 ) * ${PATCH}.0 + vec2( uvec2( b.x, b.x >> 12u ) & 4095u ) * ${(ACROSS / 4095).toFixed(9)} - ${EDGE}.0;
}`;

/** Holds for every patch in view the blades that grow there, and draws them all in one go. */
export class Blades {
  readonly mesh: THREE.Mesh;
  readonly sheet: THREE.DataTexture;
  private readonly field: Field;
  private readonly turfs: readonly Turf[];
  private readonly data: Uint32Array;
  private readonly lines: Lines;
  private readonly owners: (Patch | null)[];
  private readonly patches = new Map<number, Patch>();
  private readonly starts = new Int32Array(MOST);
  private readonly counts = new Int32Array(MOST);
  private readonly strips = new Map<number, number>();
  private readonly calls: Call[] = [];
  private readonly free: Call[] = [];
  private readonly wants: Want[] = [];
  private readonly freeWants: Want[] = [];
  private readonly found: Uint32Array;
  private head = WIDE / BLOCK;
  private frame = 1;
  private spent = 0;

  constructor(field: Field, turfs: readonly Turf[], room: number, material: (sheet: THREE.Texture) => THREE.Material) {
    this.field = field;
    this.turfs = turfs;
    const rows = 1 + Math.ceil(room / WIDE);
    this.data = new Uint32Array(rows * WIDE * 2);
    this.sheet = new THREE.DataTexture(this.data, WIDE, rows, THREE.RGIntegerFormat, THREE.UnsignedIntType);
    this.sheet.internalFormat = 'RG32UI';
    this.lines = new Lines(this.sheet);
    this.owners = new Array<Patch | null>((rows * WIDE) / BLOCK).fill(null);
    this.found = new Uint32Array(2 * Math.max(...turfs.map((t) => t.rank.length)));
    this.mesh = Object.assign(new THREE.Mesh(this.strip(), material(this.sheet)), { isBatchedMesh: true, _multiDrawStarts: this.starts, _multiDrawCounts: this.counts, _multiDrawCount: 0, _multiDrawInstances: null, _matricesTexture: null, _indirectTexture: null, _colorsTexture: null, colorTexture: null });
    this.mesh.frustumCulled = false;
    this.mesh.onBeforeRender = (r) => { this.lines.send(r); };
  }
  /** For each number of steps a row of blades: the side, the height and the number of the blade. */
  private strip() {
    const most = new Map<number, number>();
    for (const { levels } of this.turfs) for (const l of levels) most.set(l.steps, Math.max(most.get(l.steps) ?? 0, l.count));
    const pos: number[] = [], own: number[] = [], idx: number[] = [], g = new THREE.BufferGeometry();
    for (const [steps, count] of most) {
      this.strips.set(steps, idx.length);
      for (let k = 0; k < count; k++) {
        const o = own.length;
        for (let n = 0; n < steps * 2 + 1; n++) { pos.push(n === steps * 2 ? 0 : (n & 1) * 2 - 1, (n >> 1) / steps, k); own.push(steps); }
        for (let n = 0; n < steps * 2 - 1; n++) idx.push(o + n, o + n + 1 + (n & 1), o + n + 2 - (n & 1));
      }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aSteps', new THREE.Float32BufferAttribute(own, 1));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);
    for (const a of [...Object.values(g.attributes), g.index!]) letGo(a as THREE.BufferAttribute);
    return g;
  }
  begin() {
    this.frame++;
    this.spent = 0;
    this.free.push(...this.calls);
    this.calls.length = 0;
    this.freeWants.push(...this.wants);
    this.wants.length = 0;
    for (const [x, z, r] of this.field.changed.splice(0)) for (const p of this.patches.values()) if (Math.abs(p.x + PATCH / 2 - x) < r + PATCH && Math.abs(p.z + PATCH / 2 - z) < r + PATCH) this.drop(p);
  }
  put(turf: number, x: number, z: number, hash: number, d: number, near: number) {
    const { levels } = this.turfs[turf], key = ((x / PATCH + 32768) * 65536 + z / PATCH + 32768) * 8 + turf;
    let level = levels.length - 1;
    while (level > 0 && near < levels[level].from) level--;
    const p = this.patches.get(key);
    if (p) p.used = this.frame;
    if (!p || level < p.level) {
      this.wants.push(Object.assign(this.freeWants.pop() ?? {} as Want, { turf, key, x, z, hash, d, level }));
      return;
    }
    this.emit(p, levels[level].steps, level, d);
  }
  private emit(p: Patch, steps: number, level: number, d: number) {
    const n = p.counts[Math.max(level, p.level)];
    if (!n) return;
    this.calls.push(Object.assign(this.free.pop() ?? {} as Call, { d, at: p.at, n, steps, x: p.x, z: p.z }));
  }
  end(): number {
    const { calls, wants, starts, counts, data, strips } = this;
    wants.sort((a, b) => a.d - b.d);
    for (const w of wants) {
      const prev = this.patches.get(w.key), { levels } = this.turfs[w.turf];
      const p = prev && this.spent >= AT_ONCE ? prev : this.grow(w.turf, w.key, w.x, w.z, w.hash, w.level, prev) ?? prev;
      if (!p) continue;
      p.used = this.frame;
      this.emit(p, levels[w.level].steps, w.level, w.d);
    }
    calls.sort((a, b) => a.d - b.d);
    const total = Math.min(calls.length, MOST);
    for (let i = 0; i < total; i++) {
      const { at, n, steps, x, z } = calls[i];
      starts[i] = strips.get(steps)! * 4;
      counts[i] = n * (steps * 2 - 1) * 3;
      data[i * 2] = at;
      data[i * 2 + 1] = (x / PATCH + 32768) | ((z / PATCH + 32768) << 16);
    }
    if (total) this.lines.touch(0);
    (this.mesh as unknown as { _multiDrawCount: number })._multiDrawCount = total;
    this.mesh.visible = total > 0;
    return total;
  }
  private grow(turf: number, key: number, x: number, z: number, hash: number, level: number, old?: Patch): Patch | undefined {
    const { field, found, data } = this, { x: bx, z: bz, rank, rnd, turn, levels } = this.turfs[turf], end = levels[level].count, counts = new Int32Array(levels.length), quarter = (hash >>> 5) & 3, round = ((hash >>> 9) & 255) / 255, shift = 0.8 * field.cell;
    let n = 0, l = levels.length - 1;
    for (let k = 0; k < end; k++) {
      while (l > level && k >= levels[l].count) counts[l--] = n;
      const a = bx[k], b = bz[k], ox = quarter === 0 ? a : quarter === 1 ? PATCH - b : quarter === 2 ? PATCH - a : b, oz = quarter === 0 ? b : quarter === 1 ? a : quarter === 2 ? PATCH - b : PATCH - a;
      let h = Math.imul(k + 1, 0x9e3779b1) ^ hash;
      h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
      const bits = (h ^ (h >>> 13)) >>> 24, seed = bits / 255;
      if (!field.stands(x + ox, z + oz, seed, (seed - 0.5) * shift, SURE)) continue;
      found[n * 2] = (Math.round(((ox + EDGE) / ACROSS) * 4095) | (Math.round(((oz + EDGE) / ACROSS) * 4095) << 12) | (bits << 24)) >>> 0;
      found[n * 2 + 1] = (Math.round(rank[k] * 65535) | (Math.round(rnd[k] * 255) << 16) | (Math.round((((turn[k] + round) % 1) + 1) % 1 * 255) << 24)) >>> 0;
      n++;
    }
    while (l >= level) counts[l--] = n;
    this.spent += end;
    const p: Patch = { key, x, z, at: 0, level, used: this.frame, counts };
    if (n && !this.place(p, n, old)) return undefined;
    if (!n && old) this.drop(old);
    data.set(found.subarray(0, n * 2), p.at * 2);
    for (let at = p.at; at < p.at + n; at += WIDE) this.lines.touch(at);
    if (n) this.lines.touch(p.at + n - 1);
    this.patches.set(key, p);
    return p;
  }
  /** Goes round the sheet and takes the place of patches out of view. */
  private place(p: Patch, n: number, old?: Patch): boolean {
    const { owners } = this, need = Math.ceil(n / BLOCK), first = WIDE / BLOCK;
    for (let tries = 0, at = this.head; tries < owners.length; ) {
      if (at + need > owners.length) { tries += owners.length - at; at = first; continue; }
      let taken = -1;
      for (let k = at; k < at + need; k++) { const o = owners[k]; if (o && o.used === this.frame && o !== old) taken = k; }
      if (taken >= 0) { tries += taken + 1 - at; at = taken + 1; continue; }
      if (old) this.drop(old);
      for (let k = at; k < at + need; k++) { const o = owners[k]; if (o) this.drop(o); owners[k] = p; }
      p.at = at * BLOCK;
      this.head = at + need;
      return true;
    }
    return false;
  }
  private drop(p: Patch) {
    this.patches.delete(p.key);
    if (p.at) for (let k = p.at / BLOCK; this.owners[k] === p; k++) this.owners[k] = null;
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.sheet.dispose(); }
}
