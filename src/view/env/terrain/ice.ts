import * as THREE from 'three';
import { ORDER } from '../order.ts';
import { Rng, clamp, smooth } from '../../../core/math.ts';
import type { Crater, VehicleState } from '../../../core/types/state.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { getDef } from '../../../content/index.ts';
import { rim, type Floe, type IceSheet } from '../../../world/terrain/ice.ts';
import { AFLOAT_M, type GameMap } from '../../../world/map.ts';
import { EDGE_M, IceMap, SPAN } from './iceMap.ts';
import { Plates, areaOf, shatter, type Outline } from './plates.ts';
import { noiseTexture } from './textures.ts';

const BOARD = 0.13;
const OVERLAP = 3.5, CELL = 2;
const f = (v: number) => v.toFixed(4);

const PARS = (fields: number) => /* glsl */ `
#define ICE_FIELDS ${fields}
uniform sampler2DArray tIce, tWet;
uniform vec2 uIceAt[ ICE_FIELDS ];
float iceLayer = 0.0;
vec2 iceUv( vec2 p ) { return ( p - uIceAt[ int( iceLayer ) ] ) / ${f(SPAN)} + 0.5; }
void iceField( vec2 p ) { for ( int i = 0; i < ICE_FIELDS; i ++ ) if ( max( abs( p.x - uIceAt[ i ].x ), abs( p.y - uIceAt[ i ].y ) ) < ${f(SPAN / 2)} ) iceLayer = float( i ); }
float iceHole( vec2 p ) { return ( texture( tIce, vec3( iceUv( p ), iceLayer ) ).r * 255.0 - 128.0 ) / 127.0 * ${f(EDGE_M)} + ( texture2D( tNoise, p / 1.3 ).r - 0.5 ) * 0.07; }
`;
const HEAD = /* glsl */ `
iceField( vFrom );
float iceD = -1.0, iceDown = -1.0;
vec2 iceTo = vec2( 0.0 );
if ( vIce.x < 0.5 ) {
  iceD = iceHole( vFrom );
  if ( iceD > 0.0 ) {
    vec3 ray = normalize( vWp - cameraPosition );
    if ( ray.y > -0.004 ) discard;
    vec2 run = ray.xz / - ray.y;
    float steep = max( length( run ), 1e-3 ), s = 0.0, d = iceD;
    for ( int i = 0; i < 9; i ++ ) {
      s += max( d, 0.008 ) / steep;
      if ( s > ${f(BOARD)} ) discard;
      d = iceHole( vFrom + run * s );
      if ( d < 0.006 ) break;
    }
    if ( d > 0.05 ) discard;
    vec2 at = vFrom + run * s;
    iceTo = vec2( iceHole( at + vec2( 0.09, 0.0 ) ) - iceHole( at - vec2( 0.09, 0.0 ) ), iceHole( at + vec2( 0.0, 0.09 ) ) - iceHole( at - vec2( 0.0, 0.09 ) ) );
    iceDown = s / 0.3;
  }
}
`;
const TAIL = /* glsl */ `
{
  float grain = texture2D( tNoise, P / 0.61 + vWp.y * 1.7 ).g, chip = texture2D( tNoise, P / 2.3 + vWp.y * 0.6 ).r;
  if ( vIce.x > 1.5 || iceDown >= 0.0 ) {
    bool under = vIce.x > 2.5;
    float t = under ? 1.0 : iceDown >= 0.0 ? iceDown : vIce.z;
    g.c = mix( mix( vec3( 0.70, 0.76, 0.80 ), vec3( 0.34, 0.52, 0.56 ), smoothstep( 0.04, 0.34, t + ( chip - 0.5 ) * 0.3 ) ), vec3( 0.13, 0.27, 0.30 ), smoothstep( 0.35, 1.0, t ) );
    g.c *= 0.78 + 0.44 * grain;
    if ( under ) g.c *= 0.55;
    g.r = under ? 0.12 : mix( 0.55, 0.22, smoothstep( 0.0, 0.4, t ) );
    vec3 face = iceDown >= 0.0 ? normalize( vec3( iceTo.x, 0.05, iceTo.y ) + 1e-4 ) : baseN;
    detailN = normalize( face + ( vec3( grain, chip, texture2D( tNoise, P / 0.83 + 0.4 ).b ) - 0.5 ) * ( under ? 0.25 : 0.75 ) );
    tAO = open * ( iceDown >= 0.0 ? 0.85 : 0.95 );
  } else {
    float crack = texture( tIce, vec3( iceUv( P ), iceLayer ) ).g, wet = texture( tWet, vec3( iceUv( P ), iceLayer ) ).r, near = 1.0 - smoothstep( 0.03, 0.22, gFoot );
    float line = smoothstep( 0.82, 0.93, crack + ( chip - 0.5 ) * 0.06 ) * near, veil = smoothstep( 0.35, 1.0, crack + ( chip - 0.5 ) * 0.5 ) * mix( 1.0, near, 0.5 );
    g.c = mix( g.c, vec3( 0.55, 0.64, 0.69 ), line * ( 0.68 + 0.24 * grain ) + veil * veil * 0.16 );
    g.r = mix( g.r, 0.42, line );
    float lip = vIce.x < 0.5 ? smoothstep( -0.20 - 0.16 * chip, -0.01, iceD ) : 1.0 - smoothstep( 0.0, 0.10 + 0.12 * chip, vIce.z );
    g.c = mix( g.c, vec3( 0.66, 0.73, 0.77 ) * ( 0.85 + 0.3 * grain ), lip * ( 0.45 + 0.5 * grain ) );
    g.r = mix( g.r, 0.5, lip * 0.7 );
    float soak = smoothstep( 0.30, 0.62, wet + ( q0.b - 0.5 ) * 0.55 + ( chip - 0.5 ) * 0.18 + line * 0.1 ) * ( 1.0 - 0.7 * lip );
    g.c = mix( g.c, g.c * vec3( 0.26, 0.34, 0.39 ) + vec3( 0.002, 0.005, 0.007 ), soak );
    g.c = mix( g.c, vec3( 0.42, 0.51, 0.56 ), smoothstep( 0.55, 1.0, 4.0 * soak * ( 1.0 - soak ) ) * near * 0.42 );
    g.r = mix( g.r, 0.07, soak );
    detailN = normalize( mix( detailN, baseN + vec3( grain - 0.5, 0.0, chip - 0.5 ) * 0.04, soak * 0.9 ) );
    if ( vIce.x < 0.5 ) detailN = normalize( detailN + vec3( grain - 0.5, 0.0, chip - 0.5 ) * 0.5 * lip );
  }
  diffuseColor.rgb = clamp( g.c, 0.0, 0.9 );
}
`;
const TURN = /* glsl */ `
vIce = aIce;
if ( aIce.y > -0.5 ) {
  int row = int( aIce.y + 0.5 );
  vec4 q = texelFetch( tPose, ivec2( 0, row ), 0 ), t = texelFetch( tPose, ivec2( 1, row ), 0 );
  transformed = ( transformed + 2.0 * cross( q.xyz, cross( q.xyz, transformed ) + q.w * transformed ) ) * t.w + t.xyz;
  vUp = vUp + 2.0 * cross( q.xyz, cross( q.xyz, vUp ) + q.w * vUp );
  vWp = transformed;
}
`;
const WATER = /* glsl */ `
{
  iceField( P );
  float d = iceHole( P );
  if ( d < -0.4 ) discard;
  float fine = texture2D( tNoise, P / 1.7 + uTime * 0.004 ).g * 0.6 + texture2D( tNoise, P / 0.71 + 0.3 ).r * 0.4, drifts = texture2D( tNoise, P / 6.7 + 0.2 + uTime * 0.002 ).b;
  float slush = smoothstep( 0.60, 0.74, fine * 0.62 + 0.30 * exp( - max( d, 0.0 ) / 0.28 ) + 0.42 * drifts );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.004, 0.010, 0.013 ), 0.75 ) + vec3( 0.018, 0.060, 0.066 ) * exp( - max( d, 0.0 ) / 0.17 );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.40, 0.48, 0.52 ) * ( 0.6 + 0.8 * fine ), slush * 0.8 );
  waterN = normalize( waterN + vec3( fine - 0.5, 0.0, drifts - 0.5 ) * 0.5 * slush );
  foam = max( foam, slush * 0.75 );
  diffuseColor.a = 1.0;
}
`;
type Uniforms = Record<string, THREE.IUniform>;
function extend(m: THREE.MeshStandardMaterial, name: string, u: Uniforms, edit: (s: { vertexShader: string; fragmentShader: string }) => void) {
  const compile = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => { edit(s); compile.call(m, s, r); Object.assign(s.uniforms, u); };
  m.customProgramCacheKey = () => `${name}${key}`;
  return m;
}

export function iceGround(m: THREE.MeshStandardMaterial, fields: number, u: Uniforms): THREE.MeshStandardMaterial {
  Object.assign((m.defines ??= {}), { SHEET: '' });
  return extend(m, 'ice-sheet', u, (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aIce;\nvarying vec3 vIce;\nuniform highp sampler2D tPose;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${TURN}`);
    s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\nvarying vec3 vIce;\n${PARS(fields)}`).replace('#include <map_fragment>', `${HEAD}\n#include <map_fragment>\n${TAIL}`);
  });
}
export function iceWater(m: THREE.MeshStandardMaterial, fields: number, u: Uniforms): THREE.MeshStandardMaterial {
  return extend(m, 'ice-water', u, (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\nuniform sampler2D tNoise;\n${PARS(fields)}`).replace('#include <map_fragment>', `#include <map_fragment>\n${WATER}`);
  });
}

const AT_ONCE = 3;

interface Run { x: number; z: number; a: number; left: number; long: number; speed: number; wait: number; k: number; twigs: number; rng: Rng; }
interface Load { x: number; z: number; at: number; next: number; seen: number; }
export type IceSound = (at: V3, stage: 'crack' | 'break' | 'hole', power: number) => void;

export class IceView {
  static water(ice: IceSheet, k: THREE.Vector3): Uniforms { return { uLevel: { value: ice.y - BOARD }, uWaterK: { value: new THREE.Vector3(k.x, k.y * 0.4, k.z) } }; }
  readonly group = new THREE.Group();
  onSound: IceSound | null = null;
  private readonly map: GameMap;
  private readonly ice: IceSheet;
  private readonly art: IceMap;
  private readonly plates: Plates;
  private readonly meshes: THREE.Mesh[] = [];
  private readonly runs: Run[] = [];
  private readonly loads = new Map<number, Load>();
  private readonly gone = new Set<Floe>();
  private readonly falling: [k: number, floe: Floe][] = [];
  private holes = 0;
  private size = 0;
  private time = 0;
  private met = false;
  constructor(map: GameMap, ice: IceSheet, ground: THREE.MeshStandardMaterial, water: THREE.MeshStandardMaterial) {
    this.map = map;
    this.ice = ice;
    this.art = new IceMap(map, ice);
    const pose = { value: null as THREE.Texture | null }, u: Uniforms = { tIce: { value: this.art.edges }, tWet: { value: this.art.wet }, uIceAt: { value: this.art.centres }, tPose: pose };
    iceGround(ground, this.art.centres.length, u);
    iceWater(water, this.art.centres.length, { ...u, tNoise: { value: noiseTexture() } });
    this.plates = new Plates(this.art, ground, pose, ice.y, ice.y - BOARD);
    const sheet = new THREE.Mesh(this.sheet(), ground), pool = new THREE.Mesh(this.pool(), water);
    sheet.name = 'ice';
    pool.name = 'ice water';
    pool.renderOrder = ORDER.water;
    sheet.renderOrder = this.plates.mesh.renderOrder = ORDER.ground;
    sheet.onBeforeRender = (r) => { this.art.send(r); };
    for (const m of [sheet, pool]) { m.receiveShadow = true; m.frustumCulled = false; this.meshes.push(m); }
    this.group.add(sheet, this.plates.mesh, pool);
  }
  private sheet() {
    const pos: number[] = [], from: number[] = [], index: number[] = [], { inside } = this.ice.spec, g = new THREE.BufferGeometry();
    for (const c of this.art.centres) for (let z = c.y - SPAN / 2; z < c.y + SPAN / 2; z += CELL) for (let x = c.x - SPAN / 2; x < c.x + SPAN / 2; x += CELL) {
      const at = [[x, z], [x + CELL, z], [x, z + CELL], [x + CELL, z + CELL]] as const;
      if (!at.some(([a, b]) => inside(a, b) > -OVERLAP)) continue;
      const o = pos.length / 3;
      for (const [a, b] of at) { pos.push(a, this.ice.y, b); from.push(a, b); }
      index.push(o, o + 2, o + 3, o, o + 3, o + 1);
    }
    const n = pos.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [0, 1, 0]).flat(), 3));
    g.setAttribute('aFrom', new THREE.Float32BufferAttribute(from, 2));
    g.setAttribute('aIce', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [0, -1, 0]).flat(), 3));
    g.setIndex(index);
    return g;
  }
  private pool() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 32, 0, 0, 0, 0, 32, 32, 0, 32], 3));
    g.setAttribute('aNode', new THREE.InstancedBufferAttribute(new Float32Array(this.art.centres.flatMap((c) => [c.x - SPAN / 2, c.y - SPAN / 2, SPAN, 0])), 4));
    g.setIndex([0, 2, 3, 0, 3, 1]);
    g.instanceCount = this.art.centres.length;
    return g;
  }
  private deep(x: number, z: number) { return this.ice.y - this.map.height(x, z, -Infinity) > AFLOAT_M; }
  private outline(k: number, f0: Floe): Outline {
    const own = (x: number, z: number) => this.ice.floeAt(x, z) === k && this.deep(x, z) && this.ice.depth(x, z) < 0, { pts } = f0;
    let x = 0, z = 0, n = 0;
    for (let i = 0; i < pts.length; i += 2) if (own(pts[i], pts[i + 1])) { x += pts[i]; z += pts[i + 1]; n++; }
    if (!n) return [];
    x /= n; z /= n;
    if (!own(x, z)) return [];
    return Array.from({ length: 18 }, (_, i) => {
      const a = (i / 18) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      let lo = 0, hi = 0.25;
      while (hi < 6 && own(x + c * hi, z + s * hi)) { lo = hi; hi += 0.25; }
      for (let t = 0; t < 4; t++) { const m = (lo + hi) / 2; if (own(x + c * m, z + s * m)) lo = m; else hi = m; }
      return [x + c * lo, z + s * lo] as [number, number];
    });
  }
  private drop(k: number, f0: Floe, old: boolean) {
    const rng = new Rng(k * 7919 + 11), o = this.outline(k, f0);
    if (areaOf(o) < 0.05) return;
    const hull = this.nearest(f0.prop!.x, f0.prop!.z);
    for (const q of shatter(o, rng, () => (rng.chance(0.3) ? rng.range(3, 7) : rng.range(0.25, 2.2)))) {
      const area = areaOf(q);
      if (area < 1.4 && rng.chance(0.3)) { this.crumbs(q, rng, old); continue; }
      const p = this.plates.add(q, this.ice.thick * rng.range(0.8, 1.05), rng);
      if (!p) continue;
      if (old) { this.plates.rest(p, rng); continue; }
      const dx = p.p.x - hull.x, dz = p.p.z - hull.z, l = Math.hypot(dx, dz) || 1, near = clamp(1.4 - l / 6, 0.15, 1), small = 1 / (0.4 + p.r);
      p.w.set((-dz / l) * near * small * rng.range(0.5, 1.5), rng.range(-0.3, 0.3), (dx / l) * near * small * rng.range(0.5, 1.5));
      p.v.set((dx / l) * 0.3 * near, -0.5 * near, (dz / l) * 0.3 * near);
      if (p.r < 0.75 && rng.chance(0.55)) p.w.multiplyScalar(rng.range(2, 3.6));
    }
    if (rng.chance(0.6)) this.split(f0.prop!.x, f0.prop!.z, rng.range(0, 6.28), rng.range(3, 11), 0.97, rng, old);
  }
  private nearest(x: number, z: number) {
    let best = Infinity, out = { x: x + 1, z };
    for (const l of this.loads.values()) { const d = Math.hypot(l.x - x, l.z - z); if (d < best) { best = d; out = l; } }
    return out;
  }
  private crumbs(o: Outline, rng: Rng, old: boolean, spread = 0.5) {
    const [x, z] = [o.reduce((s, q) => s + q[0], 0) / o.length, o.reduce((s, q) => s + q[1], 0) / o.length], r = Math.sqrt(areaOf(o));
    for (let i = 2 + rng.int(4); i > 0; i--) {
      const p = this.chunk(x + rng.range(-r, r) * spread, z + rng.range(-r, r) * spread, rng.range(0.07, 0.26), rng);
      if (!p) continue;
      if (old) this.plates.rest(p, rng); else { p.v.set(rng.range(-0.5, 0.5), rng.range(-0.6, 0.8), rng.range(-0.5, 0.5)); p.w.set(rng.range(-3, 3), rng.range(-1, 1), rng.range(-3, 3)); }
    }
  }
  private chunk(x: number, z: number, r: number, rng: Rng) {
    const n = 5 + rng.int(3), turn = rng.range(0, 6.28);
    return this.plates.add(Array.from({ length: n }, (_, i) => { const a = turn + ((i + rng.range(-0.25, 0.25)) / n) * Math.PI * 2, q = r * rng.range(0.7, 1.15); return [x + Math.cos(a) * q, z + Math.sin(a) * q] as [number, number]; }), Math.min(this.ice.thick, r * rng.range(0.7, 1.3)), rng);
  }
  private burst(h: Crater, old: boolean) {
    const rng = new Rng(Math.round(h.x * 10) * 31 + Math.round(h.z * 10) * 17 + 5), R = h.radius, n = Math.min(110, Math.round(9 + 7 * R + 1.1 * R * R));
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, 6.28), d = Math.sqrt(rng.next()) * R * 0.92, x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d, size = Math.min(1.5, rng.range(0.07, 0.2) + 0.16 * R * rng.next() ** 2);
      if (!this.deep(x, z)) continue;
      const p = this.chunk(x, z, size, rng);
      if (!p) continue;
      if (old) { this.plates.rest(p, rng); continue; }
      const up = (2.2 + 2.6 * Math.sqrt(R)) * rng.range(0.3, 1) / (1 + size * 1.5), out = (0.8 + 1.1 * Math.sqrt(R)) * rng.range(0.2, 1.1) / (1 + size);
      p.v.set(Math.cos(a) * out, up, Math.sin(a) * out);
      p.w.set(rng.range(-6, 6), rng.range(-2, 2), rng.range(-6, 6)).multiplyScalar(1 / (1 + 2 * size));
    }
    const rays = 7 + rng.int(5) + Math.min(6, Math.round(R));
    for (let i = 0; i < rays; i++) {
      const a = ((i + rng.range(-0.3, 0.3)) / rays) * Math.PI * 2, r = rim(h, a) * 0.98;
      this.split(h.x + Math.cos(a) * r, h.z + Math.sin(a) * r, a, (1.2 + 2.4 * R) * rng.range(0.4, 1.5), 1, rng, old);
    }
    for (const q of [1.35, 1.8]) if (R > 0.6) for (let i = 0, a = rng.range(0, 6.28); i < 3; i++) {
      const to = a + rng.range(0.5, 1.4);
      for (let t = a; t < to; t += 0.12) { const u = R * q * (1 + 0.05 * Math.sin(t * 7)), w = R * q * (1 + 0.05 * Math.sin((t + 0.12) * 7)); this.art.crack(h.x + Math.cos(t) * u, h.z + Math.sin(t) * u, h.x + Math.cos(t + 0.12) * w, h.z + Math.sin(t + 0.12) * w, 0.93); }
      a = to + rng.range(0.4, 1.4);
    }
    this.art.soak(h.x, h.z, R * 1.7 + 1.2, 0.85);
  }
  private split(x: number, z: number, a: number, long: number, k: number, rng: Rng, old: boolean) {
    const run: Run = { x, z, a, left: long, long, speed: 26 + 40 * rng.next(), wait: 0, k, twigs: long > 5 ? 2 : long > 2.5 ? 1 : 0, rng: new Rng(rng.int(1e9)) };
    if (old) while (this.creep(run, 0.4)); else this.runs.push(run);
  }
  private creep(r: Run, step: number) {
    const { rng } = r;
    r.a += rng.range(-0.05, 0.05) + (rng.chance(0.07) ? rng.range(-0.6, 0.6) : 0);
    const a = r.a + rng.range(-0.55, 0.55) * rng.next(), l = step * rng.range(0.35, 1.65), x = r.x + Math.cos(a) * l, z = r.z + Math.sin(a) * l;
    if (this.art.into(x, z) > 0.1 || this.ice.spec.inside(x, z) < -OVERLAP + 1) return false;
    this.art.crack(r.x, r.z, x, z, r.k * (0.87 + 0.13 * smooth(0, 0.7, r.left / r.long)));
    r.x = x; r.z = z; r.left -= step;
    if (r.twigs > 0 && rng.chance(0.09)) { r.twigs--; this.runs.push({ ...r, a: r.a + (rng.chance(0.5) ? 1 : -1) * rng.range(0.45, 1), left: r.left * 0.5, long: r.left * 0.5, k: r.k * 0.96, twigs: 0, rng: new Rng(rng.int(1e9)) }); }
    return r.left > 0;
  }
  private grow(dt: number, all: boolean) {
    for (let i = 0; i < this.runs.length; i++) {
      const r = this.runs[i];
      let far = all ? Infinity : r.speed * dt;
      if (!all && (r.wait -= dt) > 0) continue;
      let on = true;
      while (on && far > 0) { on = this.creep(r, 0.4); far -= 0.4; }
      if (!all && r.rng.chance(0.08)) r.wait = r.rng.range(0.03, 0.22);
      if (!on) { this.runs.splice(i, 1); i--; }
    }
  }
  private strain(vehicles: Iterable<VehicleState>) {
    const { ice, art, time } = this;
    for (const v of vehicles) {
      const { x, y, z } = v.pos;
      if (Math.abs(y - ice.y) > 1.6 || art.field(x, z) < 0) continue;
      const def = getDef(v.defId), load = def.kind === 'ground' ? def.massT / ice.crushT : 0;
      if (load < 0.55) continue;
      let l = this.loads.get(v.id);
      const on = !!this.map.deckAt(x, z, ice.y)?.floe;
      if (!l) { if (!on) continue; this.loads.set(v.id, (l = { x, z, at: time, next: time, seen: time })); }
      const drove = Math.hypot(x - l.x, z - l.z), k = clamp((time - l.at) / 0.9, 0, 1), heavy = load >= 1;
      l.seen = time;
      if (heavy && on) {
        l.x = x; l.z = z;
        art.expect(x, z, 7);
        art.web(x, z, 1.5 + 4.5 * k, 0.78 + 0.2 * k);
        art.soak(x, z, 2.6 + 4 * k, 0.45 + 0.5 * k);
      }
      if (!on || time < l.next || (!heavy && drove < 2.5)) continue;
      l.x = x; l.z = z;
      l.next = time + (heavy ? 0.13 : 0.5);
      const rng = new Rng(Math.floor(Math.random() * 1e9)), a = rng.range(0, 6.28), r = rng.range(0.8, def.dims[2] / 2);
      this.split(x + Math.cos(a) * r, z + Math.sin(a) * r, a + rng.range(-0.4, 0.4), heavy ? rng.range(9, 28) : rng.range(1.5, 7) * load, heavy ? rng.range(0.94, 1) : 0.92, rng, false);
      if (heavy || rng.chance(0.4)) this.onSound?.([x, ice.y, z], 'crack', heavy ? 0.5 + 0.5 * k : 0.3 * load);
    }
    for (const [id, l] of this.loads) if (time - l.seen > 1.5) this.loads.delete(id);
  }
  private forget() {
    this.gone.clear();
    this.falling.length = 0;
    this.runs.length = 0;
    this.loads.clear();
    this.holes = this.size = 0;
    this.met = false;
    this.art.clear();
    this.plates.clear();
  }
  private follow() {
    const { ice, map } = this, old = !this.met;
    if (ice.holes.length < this.holes) this.forget();
    for (; this.holes < ice.holes.length; this.holes++) {
      const h = ice.holes[this.holes];
      this.art.redraw(h.x, h.z, h.radius * 1.2, -1);
      this.burst(h, old);
      if (!old) this.onSound?.([h.x, ice.y, h.z], 'hole', clamp(h.radius / 6, 0.1, 1));
    }
    if (map.fell !== this.size) {
      if (map.fell < this.size) { this.forget(); this.follow(); return; }
      this.size = map.fell;
      const fresh: [number, Floe][] = [];
      ice.floes.forEach((q, k) => { if (q.prop && !this.gone.has(q) && map.fallen(q.prop.id)) { this.gone.add(q); fresh.push([k, q]); } });
      this.falling.push(...fresh);
      if (fresh.length && !old) { const p = fresh[0]![1].prop!; this.onSound?.([p.x, ice.y, p.z], 'break', clamp(fresh.length / 8, 0.3, 1)); }
    }
    for (const [k, q] of this.falling.splice(0, old ? Infinity : AT_ONCE)) {
      const p = q.prop!;
      this.art.redraw(p.x, p.z, Math.max(p.half[0], p.half[2]), k);
      if (old) this.art.soak(p.x, p.z, 4.2, 0.8);
      this.drop(k, q, old);
    }
    this.met = true;
  }
  update(camera: THREE.Camera, dt: number, vehicles: Iterable<VehicleState>) {
    this.time += dt;
    const first = !this.met, list = [...vehicles];
    this.follow();
    this.strain(list);
    this.grow(dt, first);
    this.art.work(first ? Infinity : 2);
    this.plates.update(camera.position, dt, list);
  }
  dispose() {
    for (const m of this.meshes) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    this.plates.dispose();
    this.art.dispose();
  }
}
