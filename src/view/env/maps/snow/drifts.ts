import * as THREE from 'three';
import { Crowd } from '../../../gpu/crowd.ts';
import { smooth } from '../../../../core/math.ts';
import type { MapProp } from '../../../../world/types.ts';
import type { GameMap } from '../../../../world/map.ts';
import { choose } from '../../../../world/props/models.ts';
import type { Deck } from '../../../../world/design/scatter.ts';
import type { Quality } from '../../../gpu/quality.ts';
import { hash01 } from '../../plants/forest.ts';
import { DITHER_GLSL, after, patchMaterial } from '../../plants/foliageMaterial.ts';

const BLOW = [0.35, 0.9367] as const;
const HALF = 1700, SINK = 0.07;
const TAU = Math.PI * 2;
const BALLAST = 1.75, RUNOUT = 7;
type Point = readonly [x: number, z: number, high: number, light: number];
/** The land itself: snow must not reach up to a bridge that passes above it. */
const ground = (map: GameMap, x: number, z: number) => map.height(x, z, -Infinity);
const gust = (x: number, z: number) => 0.5 + 0.27 * Math.sin(x * 0.83 + z * 0.41) + 0.23 * Math.sin(x * 0.29 - z * 0.71 + 1.7);

interface Cell { pos: number[]; nor: number[]; lit: number[]; idx: number[]; on: Deck | null; }
class Patches {
  readonly cells = new Map<number, Cell>();
  private readonly map: GameMap;
  private readonly size: number;
  private deck: Deck | null = null;
  constructor(map: GameMap, size: number) { this.map = map; this.size = size; }
  private floor(x: number, z: number) { return this.deck ? this.map.height(x, z) : ground(this.map, x, z); }
  private cell(x: number, z: number) {
    const { deck } = this, key = deck ? -1 - deck.prop.id : Math.floor((x + HALF) / this.size) * 1000 + Math.floor((z + HALF) / this.size);
    let c = this.cells.get(key);
    if (!c) this.cells.set(key, (c = { pos: [], nor: [], lit: [], idx: [], on: deck }));
    return c;
  }
  net(nu: number, nv: number, ring: boolean, f: (i: number, j: number) => Point): void {
    const { map } = this, pts: number[][] = [];
    let most = 0;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const [x, z, h, l] = f(i, j), way = !this.deck && map.surface(x, z) === 'road' ? 0 : h;
      most = Math.max(most, way);
      pts.push([x, this.floor(x, z) + (way > 0.02 ? way : -SINK), z, way, l]);
    }
    if (most < 0.08) return;
    const c = this.cell(pts[0][0], pts[0][2]), first = c.pos.length / 3, at = (i: number, j: number): number[] => pts[j * nu + (ring ? (i + nu) % nu : Math.min(nu - 1, Math.max(0, i)))];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const p = at(i, j), a = at(i - 1, j), b = at(i + 1, j), d = at(i, Math.max(0, j - 1)), e = at(i, Math.min(nv - 1, j + 1));
      let n: [number, number, number];
      if (p[3] > 0.02) {
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = e[0] - d[0], vy = e[1] - d[1], vz = e[2] - d[2];
        n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
        if (n[1] < 0) n = [-n[0], -n[1], -n[2]];
      } else n = [this.floor(p[0] - 1, p[2]) - this.floor(p[0] + 1, p[2]), 2, this.floor(p[0], p[2] - 1) - this.floor(p[0], p[2] + 1)];
      const l = Math.hypot(...n) || 1;
      c.pos.push(p[0], p[1], p[2]);
      c.nor.push(n[0] / l, n[1] / l, n[2] / l);
      c.lit.push(p[4], 0, Math.min(1, p[3] / 0.14), 0);
    }
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < (ring ? nu : nu - 1); i++) {
      const a = j * nu + i, b = j * nu + ((i + 1) % nu), q = a + nu, r = b + nu, [pa, pb, pq] = [pts[a], pts[b], pts[q]];
      const up = (pb[2] - pa[2]) * (pq[0] - pa[0]) - (pb[0] - pa[0]) * (pq[2] - pa[2]) > 0;
      if (Math.max(pts[a][3], pts[b][3], pts[q][3], pts[r][3]) < 0.02) continue;
      for (const k of up ? [a, b, r, a, r, q] : [a, r, b, a, q, r]) c.idx.push(first + k);
    }
  }
  bank(x: number, z: number, u: readonly [number, number], n: readonly [number, number], length: number, high: number, low: (s: number) => number, round: readonly [boolean, boolean] = [false, false]) {
    const lee = n[0] * BLOW[0] + n[1] * BLOW[1], a = Math.min(1.1, high * (0.24 + 0.34 * Math.max(0, lee) + 0.12 * Math.max(0, -lee))), long = 2.6 + 2.6 * Math.max(0, lee), nu = Math.max(3, Math.min(12, Math.round(length / 1.7) + 1));
    this.net(nu, 4, false, (i, j) => {
      const s = (length * i) / (nu - 1), wx = x + u[0] * s, wz = z + u[1] * s, h = a * low(s) * (0.45 + 0.95 * gust(wx, wz)), out = [-0.12, 0.3, 0.62, 1][j] * Math.max(0.5, h * long);
      const past = Math.max(0, out) * 0.8 * ((round[1] ? smooth(1.3, 0, length - s) : 0) - (round[0] ? smooth(1.3, 0, s) : 0));
      return [wx + n[0] * out + u[0] * past, wz + n[1] * out + u[1] * past, h * [1, 0.62, 0.2, 0][j], j ? 1 : 0.8];
    });
  }
  tail(x: number, z: number, r: number, high: number, seed: number) {
    const H = (u: number, v: number) => ground(this.map, x + u, z + v), nu = 9, a = Math.min(0.9, high * 0.42);
    if (Math.hypot(H(3, 0) - H(-3, 0), H(0, 3) - H(0, -3)) > 3.6) return;
    this.net(nu, 3, true, (i, j) => {
      const t = (i / nu) * TAU, dx = Math.cos(t), dz = Math.sin(t), lee = dx * BLOW[0] + dz * BLOW[1], behind = Math.max(0, lee) ** 3, d = r * 0.72 + [0, 0.42, 1][j] * (0.45 + 0.3 * r + behind * r * (2.1 + hash01(seed, i))), h = a * (0.35 + 0.65 * Math.max(behind, Math.max(0, -lee) * 0.55));
      return [x + dx * d, z + dz * d, h * [1, 0.5, 0][j], j ? 1 : 0.82];
    });
  }
  grave(p: MapProp) {
    const { v } = choose(p), k = p.half[0] / 0.42, c = Math.cos(p.yaw), s = Math.sin(p.yaw), at = (u: number, w: number): [number, number] => [p.x + (u * c + w * s) * k, p.z + (w * c - u * s) * k];
    const round = (w: number, hx: number, hz: number, wide: number, high: number, seed: number) => this.net(16, 4, true, (i, j) => {
      const t = ((i + 0.5) / 16) * TAU, cs = Math.cos(t), sn = Math.sin(t), q = Math.max(Math.abs(cs), Math.abs(sn)), e = [-0.05, 0.28, 0.6, 1.1][j] * wide * (1 + 0.22 * Math.sin(2 * t + p.id + seed) + 0.12 * Math.sin(5 * t + p.id * 3)), [x, z] = at((cs / q) * hx + cs * e, w + (sn / q) * hz + sn * e);
      return [x, z, high * (0.55 + 0.45 * gust(x * 2.3, z * 2.3)) * [1, 0.58, 0.22, 0][j], j ? 1 : 0.82];
    });
    if (v < 3) { round(0.98, 0.47, 0.84, 0.42, 0.11, 0); if (v === 1) round(0, 0.26, 0.18, 0.4, 0.17, 40); else round(-0.02, 0.44, 0.12, 0.4, 0.2, 40); return; }
    this.net(14, 5, true, (i, j) => {
      const t = (i / 14) * TAU, d = [0.08, 0.42, 0.7, 0.96, 1.25][j] * (1 + 0.07 * Math.sin(3 * t + p.id)), [x, z] = at(Math.cos(t) * 0.6 * d, 0.96 + Math.sin(t) * 0.98 * d);
      return [x, z, 0.24 * [1, 0.88, 0.52, 0.17, 0][j], 1];
    });
    round(0, 0.3, 0.1, 0.42, 0.26, 40);
  }
  bridge(d: Deck, ends: readonly [boolean, boolean]) {
    const c = Math.cos(d.yaw), s = Math.sin(d.yaw), l = d.length / 2, from = -l - (ends[0] ? RUNOUT : 0), to = l + (ends[1] ? RUNOUT : 0), nu = Math.round((to - from) / 0.9) + 1, wall = d.width / 2;
    this.deck = d;
    for (const e of [-1, 1]) this.net(nu, 6, false, (i, j) => {
      const u = from + ((to - from) * i) / (nu - 1), out = Math.max(0, Math.abs(u) - l) / RUNOUT, wide = Math.sqrt(out), v = [wall + 1.7 * wide, wall - 0.45 + 1.3 * wide, wall - 1.1, BALLAST + 0.5, BALLAST + 0.1, BALLAST - 0.35][j] + (j > 3 ? 0.5 * (gust(u * 1.9, e * 7) - 0.4) : 0), x = d.x + u * c + e * v * s, z = d.z - u * s + e * v * c, lee = Math.max(0, -e * (s * BLOW[0] + c * BLOW[1]));
      const g = gust(x, z), h = [0.17 + (0.1 + 0.24 * lee) * g, 0.1 + (0.08 + 0.2 * lee) * g, 0.07 + 0.09 * g, 0.07 + 0.06 * g, 0.05 + 0.08 * gust(x * 2.9 + 4, z * 2.9), 0][j];
      return [x, z, h * (1 - out) * (out > 0 && !j ? 0 : 1), j || out > 0 ? 1 : 0.8];
    });
    this.deck = null;
  }
  stone(x: number, z: number, r: number, seed: number) {
    const c = this.cell(x, z), first = c.pos.length / 3, y = ground(this.map, x, z), turn = hash01(seed, 20) * TAU, flat = 0.6 + 0.4 * hash01(seed, 21);
    for (let j = 0; j < 3; j++) for (let i = 0; i < (j < 2 ? 6 : 1); i++) {
      const a = (i / 6) * TAU + hash01(seed, i) * 0.7, w = r * [1, 0.72, 0.16][j] * (0.75 + 0.5 * hash01(seed, 6 + i + j * 6)), dx = Math.cos(a) * w, dz = Math.sin(a) * w * flat;
      c.pos.push(x + dx * Math.cos(turn) - dz * Math.sin(turn), y + r * [-0.35, 0.42, 0.66][j] * (j ? 0.8 + 0.4 * hash01(seed, 19 - i) : 1), z + dx * Math.sin(turn) + dz * Math.cos(turn));
      c.nor.push(0, 1, 0);
      c.lit.push(j ? 1 : 0.55, 1, 1, 0);
    }
    for (let i = 0; i < 6; i++) { const k = (i + 1) % 6; c.idx.push(...[i, i + 6, k, k, i + 6, k + 6, i + 6, 12, k + 6].map((v) => first + v)); }
  }
  lump(x: number, z: number, r: number, high: number, seed: number) {
    this.net(5, 3, true, (i, j) => {
      const t = ((i + hash01(seed, 9)) / 5) * TAU, d = r * [0.05, 0.55, 1][j] * (0.75 + 0.5 * hash01(seed, i));
      return [x + Math.cos(t) * d, z + Math.sin(t) * d, high * [1, 0.72, 0][j], 1];
    });
  }
  dune(x: number, z: number, wide: number, deep: number, high: number, seed: number) {
    const nu = 8, [bx, bz] = BLOW;
    this.net(nu, 4, false, (i, j) => {
      const u = (i / (nu - 1)) * 2 - 1, body = Math.max(0, 1 - u * u) ** 0.8, along = (u * u * 0.75 + 0.12 * Math.sin(u * 5 + seed)) * deep + [-1, -0.42, 0, 0.3][j] * deep * (0.25 + 0.75 * body), side = u * wide * 0.5;
      return [x + bx * along + bz * side, z + bz * along - bx * side, high * body * [0, 0.6, 1, 0][j], 1];
    });
  }
}

function gather(map: GameMap): readonly [broad: Patches, fine: Patches] {
  const out = new Patches(map, 160), fine = new Patches(map, 80), ends = new Map<string, number>(), key = (x: number, z: number) => `${Math.round(x)},${Math.round(z)}`;
  const corner = (x: number, z: number) => { let n = 0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) n += ends.get(key(x + i, z + j)) ?? 0; return n; };
  const axes = (yaw: number): [[number, number], [number, number]] => { const c = Math.cos(yaw), s = Math.sin(yaw); return [[c, -s], [s, c]]; };
  const rows = map.props.filter((p) => !p.part && (p.kind === 'wall' || p.kind === 'fence'));
  for (const p of rows) { const [u] = axes(p.yaw); for (const e of [-1, 1]) { const k = key(p.x + u[0] * p.half[0] * e, p.z + u[1] * p.half[0] * e); ends.set(k, (ends.get(k) ?? 0) + 1); } }
  for (const p of rows) {
    const [u, v] = axes(p.yaw), l = p.half[0] * 2, open = [-1, 1].map((e) => corner(p.x + u[0] * p.half[0] * e, p.z + u[1] * p.half[0] * e) < 2);
    const low = (s: number) => (open[0] && s < 0.1 ? 0 : 1) * (open[1] && s > l - 0.1 ? 0 : 1);
    for (const e of [-1, 1] as const) {
      const n: [number, number] = [v[0] * e, v[1] * e];
      if (p.kind === 'fence' && n[0] * BLOW[0] + n[1] * BLOW[1] < 0.25) continue;
      out.bank(p.x - u[0] * p.half[0] + n[0] * p.half[2] * 0.6, p.z - u[1] * p.half[0] + n[1] * p.half[2] * 0.6, u, n, l, p.half[1] * (p.kind === 'fence' ? 0.8 : 1.5), low);
    }
  }
  for (const b of map.buildings ?? []) {
    const [u, v] = axes(b.yaw), turn = ([x, z]: readonly [number, number]): [number, number] => [x * u[0] + z * v[0], x * u[1] + z * v[1]];
    for (const w of b.shape.walls) {
      if (w.inner || w.bend || w.length < 1.2) continue;
      const turned = (x: number, z: number, e: number) => b.shape.walls.some((q) => q !== w && !q.inner && !q.bend && (q.n[0] * w.u[0] + q.n[1] * w.u[1]) * e > 0.5 && [0, q.length].some((s) => Math.hypot(q.o[0] + q.u[0] * s - x, q.o[1] + q.u[1] * s - z) < 0.6));
      const round = [turned(w.o[0], w.o[1], -1), turned(w.o[0] + w.u[0] * w.length, w.o[1] + w.u[1] * w.length, 1)] as const;
      const o = turn(w.o), doors = w.openings.filter((q) => q.y0 < 0.3 && q.storey === 0);
      out.bank(b.x + o[0], b.z + o[1], turn(w.u), turn(w.n), w.length, 1.5, (s) => doors.reduce((a, q) => a * smooth(0.2, 1.4, Math.max(q.s0 - s, s - q.s1)), smooth(-1, 1.2, Math.min(s, w.length - s))), round);
    }
  }
  for (const p of map.props) {
    if (p.part) continue;
    const r = Math.max(p.half[0], p.half[2]);
    if (p.kind === 'rock' ? r > 0.7 : p.kind === 'hulk' || p.kind === 'haystack' || p.kind === 'logstack' || p.kind === 'boards') out.tail(p.x, p.z, r * (p.kind === 'rock' ? 0.95 : 0.8), p.half[1] * (p.kind === 'rock' ? 1.3 : 0.9), p.id);
  }
  for (const p of map.props) if (p.kind === 'grave') fine.grave(p);
  const arches = map.decks.filter((d) => d.prop.kind === 'stonearch'), next = (d: Deck, e: number) => { const x = d.x + e * (d.length / 2 + 1) * Math.cos(d.yaw), z = d.z - e * (d.length / 2 + 1) * Math.sin(d.yaw); return !arches.some((o) => o !== d && Math.hypot(o.x - x, o.z - z) < o.length / 2); };
  for (const d of arches) out.bridge(d, [next(d, -1), next(d, 1)]);
  const solid = new Set<string>(), block = (x: number, z: number) => `${Math.floor(x / 6)},${Math.floor(z / 6)}`;
  for (const p of map.props) if (!p.deck) solid.add(block(p.x, p.z));
  const step = 30, n = Math.floor(HALF / step);
  for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) {
    const h = (k: number) => hash01(i * 4099 + j, k), x = (i + h(0)) * step, z = (j + h(1)) * step, y = ground(map, x, z), many = gust(x * 0.031, z * 0.031);
    if (h(2) > many * 1.15 || y < map.waterLevel - 0.5 || map.forest(x, z) > 0.35 || Math.hypot(ground(map, x + 4, z) - y, ground(map, x, z + 4) - y) > 0.9) continue;
    const wide = 6 + 11 * h(3);
    let free = true;
    for (let k = -2; k < 3 && free; k++) for (let q = -1; q < 2 && free; q++) { const sx = x + k * wide * 0.27, sz = z + q * 5; free = !solid.has(block(sx, sz)) && !map.road(sx, sz) && Math.abs(ground(map, sx, sz) - y) < 2.5; }
    if (!free) continue;
    out.dune(x, z, wide, 3.2 + 3.4 * h(4), 0.22 + 0.32 * h(5), h(6) * TAU);
    if (h(7) < 0.6) for (let k = 0, n = 1 + Math.floor(h(8) * 3.5); k < n; k++) {
      const id = (i * 4099 + j) * 7 + k, a = hash01(id, 30) * TAU, d = k * (0.9 + hash01(id, 31)), r = (k ? 0.25 : 0.5) + 0.5 * hash01(id, 32) ** 2, sx = x - BLOW[0] * 3 + Math.cos(a) * d, sz = z - BLOW[1] * 3 + Math.sin(a) * d;
      (r > 0.5 ? out : fine).stone(sx, sz, r, id);
      if (!k) out.tail(sx, sz, r, r, id);
    }
  }
  for (const p of map.props) {
    if (p.kind !== 'spruce' && p.kind !== 'pine') continue;
    const h = (k: number) => hash01(p.id, k), n = Math.floor(h(40) * 1.9);
    for (let k = 0; k < n; k++) { const a = h(41 + k) * TAU, d = 0.9 + 2.1 * h(44 + k); fine.lump(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, 0.35 + 0.6 * h(47 + k), 0.12 + 0.22 * h(50 + k), p.id * 3 + k); }
  }
  return [out, fine];
}

function snowMaterial(far: { value: THREE.Vector2 }) {
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.655, 0.700, 0.760), roughness: 0.78, metalness: 0 });
  m.name = 'drift';
  patchMaterial(m, m.name, (s) => {
    s.uniforms.uFar = far;
    s.vertexShader = after(after(s.vertexShader, 'common', 'attribute vec4 aLit; varying vec3 vLit; varying vec3 vAt; varying float vShown; uniform vec2 uFar;'), 'begin_vertex', 'vLit = aLit.xyz; vAt = position; vShown = 1.0 - smoothstep( 0.65, 0.98, distance( position.xz, cameraPosition.xz ) / ( aLit.w > 0.5 ? uFar.y : uFar.x ) );');
    let f = after(s.fragmentShader, 'common', /* glsl */`
#define HD_BARE 1.0
varying vec3 vLit; varying vec3 vAt; varying float vShown;
${DITHER_GLSL}
float dh( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float dn( vec2 p ) { vec2 i = floor( p ), f = p - i; f *= f * ( 3.0 - 2.0 * f ); return mix( mix( dh( i ), dh( i + vec2( 1, 0 ) ), f.x ), mix( dh( i + vec2( 0, 1 ) ), dh( i + vec2( 1, 1 ) ), f.x ), f.y ); }`);
    f = after(f, 'map_fragment', /* glsl */`
      if ( faded( vShown ) ) discard;
      if ( vLit.z < 0.5 && vLit.z < 0.5 * ( dn( vAt.xz * 1.9 ) * 0.62 + dn( vAt.xz * 9.0 ) * 0.38 ) ) discard;
      vec3 face = normalize( cross( dFdx( vAt ), dFdy( vAt ) ) );
      face *= sign( dot( face, cameraPosition - vAt ) );
      float bare = vLit.y * ( 1.0 - smoothstep( 0.62, 0.86, face.y + 0.25 * dn( vAt.xz * 5.0 ) ) );
      vec2 along = vec2( dot( vAt.xz, vec2( 0.35, 0.9367 ) ), dot( vAt.xz, vec2( 0.9367, -0.35 ) ) );
      float blot = dn( along * vec2( 0.28, 0.75 ) ) * 0.6 + dn( along * vec2( 1.3, 3.1 ) ) * 0.4;
      diffuseColor.rgb = mix( diffuseColor.rgb * mix( vec3( 0.84, 0.90, 0.98 ), vec3( 1.03, 1.02, 1.0 ), smoothstep( 0.2, 0.75, blot ) ) * mix( vec3( 0.70, 0.80, 0.94 ), vec3( 1.0 ), vLit.x ), vec3( 0.105, 0.108, 0.114 ) * ( 0.7 + 0.7 * dn( vAt.xz * 7.0 + vAt.y * 9.0 ) ), bare );`);
    f = after(f, 'normal_fragment_maps', /* glsl */`
      if ( vLit.y > 0.5 ) normal = normalize( ( viewMatrix * vec4( face, 0.0 ) ).xyz );
      float dw = 1.0 - smoothstep( 25.0, 70.0, length( vViewPosition ) );
      if ( dw * ( 1.0 - bare ) > 0.0 ) {
        vec2 q = along * vec2( 1.1, 3.6 );
        float a = dn( q ) + 0.4 * dn( q * 3.7 ), b = dn( q + vec2( 0.16, 0.0 ) ) + 0.4 * dn( ( q + vec2( 0.16, 0.0 ) ) * 3.7 ), c = dn( q + vec2( 0.0, 0.16 ) ) + 0.4 * dn( ( q + vec2( 0.0, 0.16 ) ) * 3.7 );
        normal = normalize( normal + ( viewMatrix * vec4( vec3( 0.35, 0.0, 0.9367 ) * ( a - b ) + vec3( 0.9367, 0.0, -0.35 ) * ( a - c ), 0.0 ) ).xyz * 0.55 * dw );
      }`);
    s.fragmentShader = after(f, 'aomap_fragment', 'float skyPart = mix( 0.5, 0.78, vLit.x );\nreflectedLight.indirectDiffuse *= skyPart;\nreflectedLight.indirectSpecular *= skyPart * skyPart;');
  });
  return m;
}

export class Drifts {
  readonly mesh: Crowd;
  private readonly at: { x: number; z: number; r: number; fine: boolean; on: Deck | null }[] = [];
  private readonly map: GameMap;
  private readonly reach: THREE.Vector2;
  private readonly far = { value: new THREE.Vector2() };
  constructor(map: GameMap, q: Quality) {
    this.map = map;
    const k = q.tier === 'low' ? 0.45 : q.tier === 'medium' ? 0.7 : 1, cells = gather(map).flatMap((p, i) => [...p.cells.values()].map((c) => ({ ...c, fine: i }))), points = cells.reduce((a, c) => a + c.pos.length / 3, 0), index = cells.reduce((a, c) => a + c.idx.length, 0);
    this.reach = new THREE.Vector2(850, 190).multiplyScalar(k);
    this.mesh = new Crowd(cells.length, points, index, snowMaterial(this.far));
    this.mesh.receiveShadow = true;
    for (const c of cells) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(c.pos), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(c.nor.map((v) => Math.round(v * 127))), 3, true));
      g.setAttribute('aLit', new THREE.BufferAttribute(new Uint8Array(c.lit.map((v, i) => Math.round((i % 4 === 3 ? c.fine : v) * 255))), 4, true));
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(c.idx), 1));
      g.computeBoundingSphere();
      this.mesh.addInstance(this.mesh.addGeometry(g));
      const { center: { x, z }, radius: r } = g.boundingSphere!;
      this.at.push({ x, z, r, fine: c.fine === 1, on: c.on });
      g.dispose();
    }
  }
  update(camera: THREE.PerspectiveCamera) {
    const zoom = Math.tan((62 * Math.PI) / 360) / Math.tan((camera.fov * Math.PI) / 360);
    const { x: broad, y: fine } = this.far.value.copy(this.reach).multiplyScalar(Math.max(1, zoom));
    this.at.forEach((c, i) => this.mesh.setVisibleAt(i, !(c.on && this.map.fallen(c.on.prop.id)) && Math.hypot(c.x - camera.position.x, c.z - camera.position.z) < (c.fine ? fine : broad) + c.r));
  }
  dispose() { this.mesh.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
