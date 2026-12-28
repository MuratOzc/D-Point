import * as THREE from 'three';
import { DEG, Rng, smooth } from '../../../core/math.ts';
import type { GameMap } from '../../../world/map.ts';
import { AIR_GLSL, airUniform } from '../air.ts';
import { lookOf } from '../maps/index.ts';
import { noiseTexture, soilsOf } from '../terrain/textures.ts';
import { shared } from './assets.ts';
import { PUSHES } from '../plants/trample.ts';

const N = 256, RAISED = 4096, NOISE = 128;

export const FIELD_GLSL = /* glsl */`
uniform highp sampler2D tFieldH; uniform sampler2D tFieldC, tFieldS, tFieldN, tSoilN, tTrample;
uniform vec2 uCell; uniform vec3 uLush, uDry, uTrample, uEye; uniform float uLift, uReach, uZoom, uWater; uniform vec4 uPush[ ${PUSHES} ], uAtmo[ 12 ];
${AIR_GLSL.replace(/uniform vec4 uAtmo\[\d+\];/, '')}
float gH( ivec2 c ) { return texelFetch( tFieldH, c & ${N - 1}, 0 ).r; }
vec4 gGround( vec2 p ) {
  vec2 q = p * uCell.y, f = floor( q ); ivec2 c = ivec2( f ); f = q - f;
  vec4 r = vec4( gH( c ), gH( c + ivec2( 1, 0 ) ), gH( c + ivec2( 0, 1 ) ), gH( c + ivec2( 1, 1 ) ) ), on = step( ${RAISED / 2}.0, r );
  float up = dot( on, vec4( 1.0 ) );
  r -= on * ${RAISED}.0;
  if ( up > 0.0 && up < 4.0 && max( max( r.x, r.y ), max( r.z, r.w ) ) - min( min( r.x, r.y ), min( r.z, r.w ) ) > uCell.x * 0.45 ) return vec4( 0.0, 1.0, 0.0, - 9999.0 );
  float a = r.x, b = r.y, d = r.z, e = r.w;
  return vec4( normalize( vec3( ( a - b + d - e ) * 0.5, uCell.x, ( a - d + b - e ) * 0.5 ) ), f.x > f.y ? a + f.x * ( b - a ) + f.y * ( e - b ) : a + f.y * ( d - a ) + f.x * ( e - d ) );
}
vec4 gCover( vec2 p ) { return textureLod( tFieldC, ( p * uCell.y + 0.5 ) / ${N}.0, 0.0 ); }
/** Heading of the crop rows, 0 to pi. */
float gRows( vec2 p ) { return texelFetch( tFieldS, ivec2( floor( p * uCell.y + 0.5 ) ) & ${N - 1}, 0 ).a * 3.1415927; }
float gCrop( vec2 p ) { return floor( texelFetch( tFieldC, ivec2( floor( p * uCell.y + 0.5 ) ) & ${N - 1}, 0 ).a * 25.5 + 0.5 ); }
float gHash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
vec4 gNoise( vec2 p ) { return textureLod( tFieldN, p / 32.0, 0.0 ); }
/** Mean ground colour under the grass, and how dry it is. */
vec4 gSoil( vec2 p ) {
  vec4 s = textureLod( tFieldS, ( p * uCell.y + 0.5 ) / ${N}.0, 0.0 );
  vec2 r = vec2( p.x * 0.8192 - p.y * 0.5736, p.x * 0.5736 + p.y * 0.8192 );
  vec4 q0 = clamp( ( textureLod( tSoilN, p / 9.7, 0.0 ) + textureLod( tSoilN, r.yx / 14.3, 0.0 ).gbar - 1.0 ) * 0.75 + 0.5, 0.0, 1.0 ), q1 = clamp( ( textureLod( tSoilN, p / 83.0 + 0.31, 0.0 ) + textureLod( tSoilN, r / 131.0, 0.0 ).barg - 1.0 ) * 0.75 + 0.5, 0.0, 1.0 );
  float dry = clamp( s.r + ( q1.g - 0.5 ) * 0.55 + ( q0.r - 0.5 ) * 0.35, 0.0, 1.0 );
  vec3 c = uLush * mix( vec3( 0.80, 0.94, 0.84 ), vec3( 1.22, 1.10, 0.92 ), clamp( s.g * 0.75 + ( textureLod( tSoilN, p / 610.0 + 0.77, 0.0 ).r - 0.5 ) * 0.9 + 0.1, 0.0, 1.0 ) );
  c = mix( c, uDry, smoothstep( 0.0, 1.0, clamp( ( dry * 1.71 - 0.95 ) * 2.4 + 0.5, 0.0, 1.0 ) ) ) * ( 0.80 + 0.40 * q1.b );
  return vec4( mix( c, c * vec3( 0.72, 0.86, 0.66 ), s.b * 0.6 ), dry );
}
/** xy where the plants were pushed to, z how flat they lie. */
vec3 gTrample( vec2 p ) {
  vec2 u = ( p - uTrample.xy ) * uTrample.z;
  if ( max( abs( u.x ), abs( u.y ) ) > 0.495 ) return vec3( 0.0 );
  vec4 t = textureLod( tTrample, u + 0.5, 0.0 );
  return vec3( t.xy * 2.0 - 1.0, t.a );
}
/** Lean from the wind, from rotors and from blast waves; 1 is a strong bend. */
vec2 gWind( vec2 p, float seed ) {
  float w = length( airWind ), k = min( w * 0.062, 1.1 ), gust = smoothstep( 0.2, 0.85, gNoise( ( p - airDrift ) * 0.06 ).x * 0.62 + gNoise( ( p - airDrift ) * 0.21 + 9.0 ).y * 0.38 ), f = airTime * ( 5.0 + 3.0 * seed ) + seed * 40.0;
  vec2 b = airWind / max( w, 0.01 ) * k * ( 0.22 + 1.15 * gust ) + vec2( sin( f ), cos( f * 1.13 ) ) * 0.075 * min( w * 0.2, 1.0 ) * ( 0.3 + gust );
  for ( int i = 0; i < ${PUSHES}; i ++ ) {
    vec4 q = uPush[ i ];
    if ( q.w == 0.0 ) continue;
    vec2 d = p - q.xy; float l = max( length( d ), 0.1 ), s;
    if ( q.w > 0.0 ) { s = l / q.z; s = q.w * s * exp( 1.0 - s * s ) * ( 0.75 + 0.45 * sin( airTime * 17.0 - l * 1.4 + seed * 2.0 ) ); }
    else { s = ( l - q.z ) / ( 1.0 + q.z * 0.16 ); s = - q.w * exp( - s * s ); }
    b += d / l * s;
  }
  return b;
}`;

function valueNoise() {
  const n = NOISE, rng = new Rng(5), g = Array.from({ length: 4 }, () => Array.from({ length: 32 * 32 }, () => rng.next())), d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = x >> 2, j = y >> 2, fx = (x & 3) / 4, fy = (y & 3) / 4, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    for (let c = 0; c < 4; c++) { const l = g[c], at = (a: number, b: number) => l[(b & 31) * 32 + (a & 31)]; d[(y * n + x) * 4 + c] = 255 * ((at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v); }
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
export class Field {
  readonly uniforms: Record<string, THREE.IUniform>;
  readonly reach: number;
  zoom = 1;
  lift = 0;
  readonly cell: number;
  /** Where the ground has become another since somebody last took this list. */
  readonly changed: [x: number, z: number, r: number][] = [];
  private readonly h = new Float32Array(N * N);
  private readonly c = new Uint8Array(N * N * 4);
  private readonly s = new Uint8Array(N * N * 4);
  private readonly tex: THREE.DataTexture[];
  private readonly noise = valueNoise();
  private readonly map: GameMap;
  private i0 = NaN;
  private j0 = NaN;
  constructor(map: GameMap) {
    this.map = map;
    this.cell = map.core.cell;
    this.reach = (N / 2) * this.cell - 8;
    const h = new THREE.DataTexture(this.h, N, N, THREE.RedFormat, THREE.FloatType), c = new THREE.DataTexture(this.c, N, N, THREE.RGBAFormat), s = new THREE.DataTexture(this.s, N, N, THREE.RGBAFormat);
    for (const t of [c, s]) {
      t.magFilter = t.minFilter = THREE.LinearFilter;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
    }
    this.tex = [h, c, s];
    const { slots, specs } = soilsOf(lookOf(map.id)), mean = (n: 'lush' | 'dry') => new THREE.Vector3(...specs[slots.indexOf(n)].mean);
    this.uniforms = {
      uLush: { value: mean('lush') }, uDry: { value: mean('dry') },
      tFieldH: { value: h }, tFieldC: { value: c }, tFieldS: { value: s }, tFieldN: { value: this.noise }, tSoilN: { value: noiseTexture() }, uCell: { value: new THREE.Vector2(this.cell, 1 / this.cell) },
      uEye: shared.uEye, uLift: { value: 0 }, uReach: { value: 0 }, uZoom: { value: 1 }, uWater: { value: map.waterLevel }, uAtmo: airUniform,
    };
  }
  private sample(i: number, j: number) {
    const { map, cell } = this, x = i * cell, z = j * cell, o = (j & (N - 1)) * N + (i & (N - 1)), q = o * 4, g = map.core, s = map.splat;
    const ci = i + g.half / cell, cj = j + g.half / cell, inside = ci >= 0 && cj >= 0 && ci < g.n && cj < g.n;
    const bare = inside ? g.data[cj * g.n + ci] : map.height(x, z), up = inside ? map.raised(x, z) : null;
    this.h[o] = up ? up.y + RAISED : bare;
    const crop = map.crop(x, z);
    let dry = 0.35, tint = 0.5, damp = 0;
    if (inside) {
      const k = (Math.round((cj * cell) / s.cell) * s.n + Math.round((ci * cell) / s.cell)) * 4, layer = s.n * s.n * 4;
      dry = s.data[k] / 255;
      tint = s.data[layer * 2 + k] / 255;
      damp = s.data[layer * 2 + k + 1] / 255;
    }
    this.c[q] = map.grass(up?.x ?? x, up?.z ?? z) * 255;
    this.c[q + 1] = map.forest(x, z) * 255;
    this.c[q + 3] = crop * 10;
    this.s[q] = dry * 255;
    this.s[q + 1] = tint * 255;
    this.s[q + 2] = damp * 255;
    this.s[q + 3] = crop ? (((map.rows(x, z) / Math.PI) % 1 + 1) % 1) * 255 : 0;
  }
  seenFrom(cam: THREE.PerspectiveCamera) {
    const { x, y, z } = cam.position;
    return { zoom: Math.max(0.12, Math.tan((cam.fov * DEG) / 2) / Math.tan(31 * DEG)), lift: Math.max(0, y - this.map.height(x, z, y)) };
  }
  update(cam: THREE.PerspectiveCamera) {
    const { x, z } = cam.position;
    Object.assign(this, this.seenFrom(cam));
    this.uniforms.uZoom.value = this.zoom;
    this.uniforms.uLift.value = this.lift;
    if (this.lift < this.reach) this.follow(x, z);
  }
  private flush() { for (const t of this.tex) t.needsUpdate = true; }
  private follow(x: number, z: number) {
    const i0 = Math.round(x / this.cell) - N / 2, j0 = Math.round(z / this.cell) - N / 2, { i0: a, j0: b } = this;
    if (Math.abs(i0 - a) < 3 && Math.abs(j0 - b) < 3) return;
    for (let j = j0; j < j0 + N; j++) {
      const known = j >= b && j < b + N;
      for (let i = i0; i < i0 + N; i++) if (!known || !(i >= a && i < a + N)) this.sample(i, j);
    }
    this.i0 = i0; this.j0 = j0;
    this.flush();
  }
  refresh(x: number, z: number, r: number) {
    if (Number.isNaN(this.i0)) return;
    this.changed.push([x, z, r]);
    const { cell, i0, j0 } = this;
    for (let j = Math.max(j0, Math.floor((z - r) / cell)); j <= Math.min(j0 + N - 1, Math.ceil((z + r) / cell)); j++) for (let i = Math.max(i0, Math.floor((x - r) / cell)); i <= Math.min(i0 + N - 1, Math.ceil((x + r) / cell)); i++) this.sample(i, j);
    this.flush();
  }
  grows(x: number, z: number, size: number) {
    const { cell, c } = this;
    for (let j = Math.floor(z / cell); j <= Math.ceil((z + size) / cell); j++) for (let i = Math.floor(x / cell); i <= Math.ceil((x + size) / cell); i++) {
      const q = ((j & (N - 1)) * N + (i & (N - 1))) * 4, crop = c[q + 3] / 10;
      if (c[q] > 8 || crop === 1 || crop === 2 || crop === 6) return true;
    }
    return false;
  }
  /** Whether a blade of this seed can stand there, asked as its shader asks, but on the safe side. */
  stands(x: number, z: number, seed: number, shift: number, sure: number): boolean {
    const { cell, c } = this, crop = Math.round(c[(((Math.floor((z + shift) / cell + 0.5) & (N - 1)) * N) + (Math.floor((x + shift) / cell + 0.5) & (N - 1))) * 4 + 3] / 10);
    if (crop) return crop === 1 || crop === 2 || crop === 6;
    const least = 0.1 + seed * 0.84 - sure, cover = this.mixed(c, N, x / cell, z / cell, 0);
    return cover >= least && cover * smooth(0, 0.5, cover + this.noiseAt(x * 0.43, z * 0.43, 1) * 0.6 - 0.35 + sure) >= least;
  }
  private noiseAt(x: number, z: number, k: number) { return this.mixed(this.noise.image.data as Uint8Array, NOISE, (x / 32) * NOISE - 0.5, (z / 32) * NOISE - 0.5, k); }
  private mixed(d: Uint8Array, n: number, u: number, v: number, k: number) {
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, m = n - 1, x0 = i & m, x1 = (i + 1) & m, y0 = (j & m) * n, y1 = ((j + 1) & m) * n;
    return ((d[(y0 + x0) * 4 + k] * (1 - a) + d[(y0 + x1) * 4 + k] * a) * (1 - b) + (d[(y1 + x0) * 4 + k] * (1 - a) + d[(y1 + x1) * 4 + k] * a) * b) / 255;
  }
  dispose() { for (const t of this.tex) t.dispose(); this.noise.dispose(); }
}
