import * as THREE from 'three';
import type { Crater } from '../../../core/types/state.ts';
import { seams, type IceSheet } from '../../../world/terrain/ice.ts';
import { AFLOAT_M, type GameMap } from '../../../world/map.ts';

export const SPAN = 84, FINE = 16, EDGE_M = 0.6, CRACK_M = 0.35;
const N = SPAN * FINE, T = 32, TILES = N / T, TILE_M = T / FINE, WET_N = 128, NEAR = 5;
const MOST = 4, FAR = new THREE.Vector2(1e6, 1e6);
export const holes = { tIceEdge: { value: null as THREE.Texture | null }, uIceEdge: { value: Array.from({ length: MOST }, () => FAR.clone()) } };
export const HOLES_GLSL = /* glsl */ `
uniform sampler2DArray tIceEdge; uniform vec2 uIceEdge[${MOST}];
bool iceOpen(vec2 p){
  for(int i=0;i<${MOST};i++){ vec2 q=(p-uIceEdge[i])/${SPAN.toFixed(1)}+.5; if(q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.)return texture(tIceEdge,vec3(q,float(i))).r>.504; }
  return false;
}`;
interface Cache { own: Int32Array; rival: Int32Array; gap: Float32Array; seam: Uint16Array; mid: Float32Array; }

export class IceMap {
  readonly edges: THREE.DataArrayTexture;
  readonly wet: THREE.DataArrayTexture;
  readonly centres: THREE.Vector2[];
  private readonly data: Uint8Array;
  private readonly wetData: Uint8Array;
  private readonly cache = new Map<number, Cache>();
  private readonly broken: Uint8Array;
  private readonly open: Uint8Array;
  private readonly due = new Set<number>();
  private readonly fresh = new Set<number>();
  private readonly map: GameMap;
  private readonly ice: IceSheet;
  constructor(map: GameMap, ice: IceSheet) {
    this.map = map;
    this.ice = ice;
    this.centres = ice.spec.fields.map((f) => new THREE.Vector2(f.x, f.z));
    const n = this.centres.length;
    this.data = new Uint8Array(N * N * 2 * n);
    this.wetData = new Uint8Array(WET_N * WET_N * n);
    this.broken = new Uint8Array(TILES * TILES * n);
    this.open = new Uint8Array(ice.floes.length);
    this.edges = new THREE.DataArrayTexture(this.data as Uint8Array<ArrayBuffer>, N, N, n);
    this.edges.format = THREE.RGFormat;
    this.wet = new THREE.DataArrayTexture(this.wetData as Uint8Array<ArrayBuffer>, WET_N, WET_N, n);
    this.wet.format = THREE.RedFormat;
    for (const t of [this.edges, this.wet]) { t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; }
    holes.tIceEdge.value = this.edges;
    holes.uIceEdge.value.forEach((v, i) => { v.copy(this.centres[i] ?? FAR); });
    this.clear();
  }
  clear() {
    for (let i = 0; i < this.data.length; i += 2) { this.data[i] = 0; this.data[i + 1] = 0; }
    this.wetData.fill(0);
    this.broken.fill(0);
    this.open.fill(0);
    this.due.clear();
    this.fresh.clear();
    this.edges.needsUpdate = this.wet.needsUpdate = true;
  }
  field(x: number, z: number) { return this.centres.findIndex((c) => Math.abs(x - c.x) < SPAN / 2 && Math.abs(z - c.y) < SPAN / 2); }
  into(x: number, z: number) {
    const k = this.field(x, z);
    if (k < 0) return -EDGE_M;
    const c = this.centres[k], i = Math.floor((x - c.x + SPAN / 2) * FINE), j = Math.floor((z - c.y + SPAN / 2) * FINE);
    return ((this.data[(k * N * N + j * N + i) * 2] - 128) / 127) * EDGE_M;
  }
  private tiles(x: number, z: number, r: number, f: (tile: number, k: number) => void) {
    const k = this.field(x, z);
    if (k < 0) return;
    const c = this.centres[k], at = (v: number) => Math.min(TILES - 1, Math.max(0, Math.floor((v + SPAN / 2) / TILE_M)));
    for (let j = at(z - r - c.y); j <= at(z + r - c.y); j++) for (let i = at(x - r - c.x); i <= at(x + r - c.x); i++) f((k * TILES + j) * TILES + i, k);
  }
  private corner(tile: number): [x: number, z: number, first: number] {
    const i = tile % TILES, j = Math.floor(tile / TILES) % TILES, k = Math.floor(tile / (TILES * TILES)), c = this.centres[k];
    return [c.x - SPAN / 2 + i * TILE_M, c.y - SPAN / 2 + j * TILE_M, k * N * N + j * T * N + i * T];
  }
  redraw(x: number, z: number, r: number, k: number) {
    if (k >= 0) this.open[k] = 1;
    this.tiles(x, z, r + EDGE_M, (t) => { this.due.add(t); if (k >= 0) this.broken[t] = 1; });
  }
  expect(x: number, z: number, r: number) {
    let least = Infinity, next = -1;
    this.tiles(x, z, r, (t) => {
      if (this.cache.has(t)) return;
      const [x0, z0] = this.corner(t), d = Math.hypot(x0 + TILE_M / 2 - x, z0 + TILE_M / 2 - z);
      if (d < least) { least = d; next = t; }
    });
    if (next >= 0) this.known(next);
  }
  private known(tile: number) {
    let c = this.cache.get(tile);
    if (c) return c;
    const [x0, z0] = this.corner(tile);
    const own = new Int32Array(T * T), rival = new Int32Array(T * T * NEAR).fill(-1), gap = new Float32Array(T * T * NEAR), seam: number[] = [], mid: number[] = [];
    for (let j = 0, o = 0; j < T; j++) for (let i = 0; i < T; i++, o++) {
      own[o] = this.ice.floeAt(x0 + (i + 0.5) / FINE, z0 + (j + 0.5) / FINE, EDGE_M);
      let least = CRACK_M;
      for (let q = 0; q < Math.min(NEAR, seams.n); q++) { rival[o * NEAR + q] = seams.floe[q]; gap[o * NEAR + q] = seams.gap[q]; least = Math.min(least, seams.gap[q]); }
      if (least < CRACK_M) { seam.push(o); mid.push(1 - least / CRACK_M); }
    }
    c = { own, rival, gap, seam: Uint16Array.from(seam), mid: Float32Array.from(mid) };
    this.cache.set(tile, c);
    return c;
  }
  private draw(tile: number, holes: readonly Crater[]) {
    const [x0, z0, first] = this.corner(tile), { ice, map, data } = this, c = this.broken[tile] ? this.known(tile) : null, gone = (k: number) => k >= 0 && this.open[k] === 1;
    const near = holes.filter((h) => { const r = h.radius * 1.2 + EDGE_M; return h.x + r > x0 && h.x - r < x0 + TILE_M && h.z + r > z0 && h.z - r < z0 + TILE_M; });
    for (let j = 0, o = 0; j < T; j++) for (let i = 0; i < T; i++, o++) {
      const x = x0 + (i + 0.5) / FINE, z = z0 + (j + 0.5) / FINE;
      let d = -EDGE_M;
      if (c) {
        const open = gone(c.own[o]);
        let least = EDGE_M;
        for (let q = o * NEAR; q < o * NEAR + NEAR && c.rival[q] >= 0; q++) if (c.gap[q] < least && gone(c.rival[q]) !== open) least = c.gap[q];
        d = open ? least : -least;
      }
      if (near.length) d = Math.max(d, ice.depth(x, z, near));
      if (d > -EDGE_M) d = Math.min(d, (ice.y - AFLOAT_M - map.height(x, z, -Infinity)) / 1.6);
      data[(first + j * N + i) * 2] = Math.round(128 + 127 * Math.max(-1, Math.min(1, d / EDGE_M)));
    }
    this.fresh.add(tile);
  }
  work(ms: number) {
    if (!this.due.size) return;
    const end = performance.now() + ms;
    for (const t of this.due) {
      this.due.delete(t);
      this.draw(t, this.ice.holes);
      if (performance.now() > end) return;
    }
  }
  private raise(tile: number, o: number, v: number) {
    if (v <= this.data[o]) return;
    this.data[o] = v;
    this.fresh.add(tile);
  }
  crack(ax: number, az: number, bx: number, bz: number, k: number) {
    const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1e-6;
    this.tiles((ax + bx) / 2, (az + bz) / 2, Math.sqrt(l2) / 2 + CRACK_M, (t) => {
      const [x0, z0, first] = this.corner(t), lo = (a: number, b: number, c0: number) => Math.max(0, Math.floor((Math.min(a, b) - CRACK_M - c0) * FINE)), hi = (a: number, b: number, c0: number) => Math.min(T - 1, Math.ceil((Math.max(a, b) + CRACK_M - c0) * FINE));
      for (let j = lo(az, bz, z0); j <= hi(az, bz, z0); j++) for (let i = lo(ax, bx, x0); i <= hi(ax, bx, x0); i++) {
        const x = x0 + (i + 0.5) / FINE - ax, z = z0 + (j + 0.5) / FINE - az, u = Math.max(0, Math.min(1, (x * ex + z * ez) / l2)), d = Math.hypot(x - u * ex, z - u * ez) / CRACK_M;
        if (d < 1) this.raise(t, (first + j * N + i) * 2 + 1, Math.round(255 * k * (1 - d)));
      }
    });
  }
  web(x: number, z: number, r: number, k: number) {
    this.tiles(x, z, r, (t) => {
      const c = this.cache.get(t);
      if (!c) return;
      const [x0, z0, first] = this.corner(t);
      for (let s = 0; s < c.seam.length; s++) {
        const o = c.seam[s], i = o % T, j = (o - i) / T, dx = x0 + (i + 0.5) / FINE - x, dz = z0 + (j + 0.5) / FINE - z, away2 = (dx * dx + dz * dz) / (r * r);
        if (away2 < 1) this.raise(t, (first + j * N + i) * 2 + 1, Math.round(255 * k * (1 - 0.35 * away2) * c.mid[s]));
      }
    });
  }
  soak(x: number, z: number, r: number, k: number) {
    const f = this.field(x, z);
    if (f < 0) return;
    const c = this.centres[f], q = WET_N / SPAN, u = (x - c.x + SPAN / 2) * q, v = (z - c.y + SPAN / 2) * q, w = r * q;
    for (let j = Math.max(0, Math.floor(v - w)); j <= Math.min(WET_N - 1, v + w); j++) for (let i = Math.max(0, Math.floor(u - w)); i <= Math.min(WET_N - 1, u + w); i++) {
      const d = Math.hypot(i + 0.5 - u, j + 0.5 - v) / w, o = (f * WET_N + j) * WET_N + i;
      if (d < 1) this.wetData[o] = Math.max(this.wetData[o], 255 * k * (1 - d * d));
    }
    this.wet.needsUpdate = true;
  }
  send(renderer: THREE.WebGLRenderer) {
    if (!this.fresh.size) return;
    renderer.initTexture(this.edges);
    const gl = renderer.getContext() as WebGL2RenderingContext, { state } = renderer, held = renderer.properties.get(this.edges) as { __webglTexture: WebGLTexture };
    state.activeTexture(gl.TEXTURE0);
    state.bindTexture(gl.TEXTURE_2D_ARRAY, held.__webglTexture);
    for (const [p, v] of [[gl.UNPACK_FLIP_Y_WEBGL, 0], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0], [gl.UNPACK_ALIGNMENT, 1], [gl.UNPACK_ROW_LENGTH, N]] as const) gl.pixelStorei(p, v);
    for (const t of this.fresh) {
      const i = t % TILES, j = Math.floor(t / TILES) % TILES, k = Math.floor(t / (TILES * TILES));
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, i * T, j * T, k, T, T, 1, gl.RG, gl.UNSIGNED_BYTE, this.data, ((k * N + j * T) * N + i * T) * 2);
    }
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    this.fresh.clear();
  }
  dispose() {
    if (holes.tIceEdge.value === this.edges) { holes.tIceEdge.value = null; for (const v of holes.uIceEdge.value) v.copy(FAR); }
    this.edges.dispose();
    this.wet.dispose();
  }
}
