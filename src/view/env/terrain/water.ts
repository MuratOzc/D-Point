import * as THREE from 'three';
import { MIRROR_GLSL, mirror } from '../../gpu/mirror.ts';
import { ORDER } from '../order.ts';
import type { V3 } from '../../../core/types/ids.ts';
import type { GameMap } from '../../../world/map.ts';
import type { Layout } from './layout.ts';
import { air } from '../air.ts';
import type { MapLook } from '../maps/index.ts';
import { HEIGHT_GLSL, gridDefines } from './grid.ts';

export interface WaterLook {
  shallow: V3; deep: V3;
  clarity: number;
  swell: number; swellDir: [number, number];
  storm?: number;
  lee?(x: number, z: number): number;
  chop: number;
  foam: number;
  bank: number;
}
const RIVER: WaterLook = { shallow: [0.088, 0.086, 0.048], deep: [0.020, 0.034, 0.024], clarity: 1.7, swell: 0, swellDir: [0, 1], chop: 1, foam: 1, bank: 40 };

const SEA: readonly (readonly [number, number, number, number])[] = [
  [0.990, 0.139, 47, 0.17], [0.921, -0.390, 33, 0.135], [0.857, 0.515, 21.7, 0.085], [0.961, -0.276, 13.1, 0.05], [0.532, -0.847, 9.1, 0.032], [0.454, 0.891, 6.3, 0.022], [0.788, 0.616, 4.1, 0.013],
];
export function swellAt(look: Pick<WaterLook, 'swell' | 'storm' | 'swellDir'>, x: number, z: number, time: number): number {
  const l = Math.hypot(...look.swellDir), dx = look.swellDir[0] / l, dz = look.swellDir[1] / l, qx = x + 5 * Math.sin(z * 0.031 + x * 0.011), qz = z + 5 * Math.sin(x * 0.027 - z * 0.017);
  let y = 0;
  SEA.forEach(([a, b, len, share], i) => {
    const ex = dx * a - dz * b, ez = dz * a + dx * b, k = (Math.PI * 2) / len, set = 0.6 + 0.4 * Math.sin(((ex * 0.8 - ez * 0.6) * x + (ex * 0.6 + ez * 0.8) * z) * k * 0.137 + i * 2.1 - time * 0.05);
    y += (Math.exp(Math.sin((ex * qx + ez * qz) * k - Math.sqrt(9.81 * k) * time) - 1) * 2 - 0.93) * share * set;
  });
  return y * swellNow(look);
}
const swellNow = (w: Pick<WaterLook, 'swell' | 'storm'>) => THREE.MathUtils.lerp(w.swell, w.storm ?? w.swell, THREE.MathUtils.smoothstep(air.wind.length(), 5, 14));

const WAVES = /* glsl */ `
uniform float uTime;
uniform vec4 uSwell;
const vec4 SEA[ ${SEA.length} ] = vec4[ ${SEA.length} ]( ${SEA.map((w) => `vec4( ${w.map((v) => v.toFixed(4)).join(', ')} )`).join(', ')} );
/** Height and slope of the swell. Waves shorter than \`foot\` metres per pixel leave the slope and are returned in \`lost\` as spread. */
vec3 swell( vec2 p, float foot, out float lost ) {
  vec3 s = vec3( 0.0 );
  vec2 d = uSwell.xy, q = p + 5.0 * vec2( sin( p.y * 0.031 + p.x * 0.011 ), sin( p.x * 0.027 - p.y * 0.017 ) );
  lost = 0.0;
  #ifdef HD_LITE
  for ( int i = 0; i < 3; i ++ ) {
  #else
  for ( int i = 0; i < ${SEA.length}; i ++ ) {
  #endif
    vec4 w = SEA[ i ];
    vec2 e = vec2( d.x * w.x - d.y * w.y, d.y * w.x + d.x * w.y ), g = vec2( e.x * 0.8 - e.y * 0.6, e.x * 0.6 + e.y * 0.8 );
    float k = 6.28318 / w.z, a = dot( e, q ) * k - sqrt( 9.81 * k ) * uTime, set = 0.6 + 0.4 * sin( dot( g, p ) * k * 0.137 + float( i ) * 2.1 - uTime * 0.05 );
    float amp = w.w * uSwell.z * set, c = exp( sin( a ) - 1.0 ) * 2.0, seen = 1.0 - smoothstep( 0.12, 0.45, foot / w.z );
    s += vec3( ( c - 0.93 ) * amp, amp * k * c * cos( a ) * e * seen );
    lost += ( amp * k * amp * k ) * 0.6 * ( 1.0 - seen * seen );
  }
  return s;
}
/** Breakers over a bed \`b\` metres deep: height, its derivative by depth, and white water. */
vec3 breaker( vec2 p, float b ) {
  float along = 0.9 * sin( dot( p, vec2( 0.021, 0.034 ) ) ) + 0.5 * sin( dot( p, vec2( -0.047, 0.071 ) ) + 1.7 ), f = fract( b * 1.05 + uTime * 0.095 + along * 0.32 );
  float up = smoothstep( 0.0, 0.26, f ), down = 1.0 - smoothstep( 0.2, 1.0, f ), h = min( 0.24 + 0.22 * uSwell.z, 0.55 * max( b, 0.0 ) ) * ( 1.0 - smoothstep( 1.4 + 0.3 * uSwell.z, 2.6 + 0.6 * uSwell.z, b ) );
  float t0 = clamp( f / 0.26, 0.0, 1.0 ), t1 = clamp( ( f - 0.2 ) / 0.8, 0.0, 1.0 ), slope = 6.0 * t0 * ( 1.0 - t0 ) / 0.26 * down * down - 12.0 * t1 * ( 1.0 - t1 ) / 0.8 * down * up;
  return vec3( h * up * down * down, h * slope * 1.05, smoothstep( 0.02, 0.12, f ) * exp( - max( f - 0.12, 0.0 ) * 3.0 ) * smoothstep( 0.03, 0.14, h ) );
}
/** The sheet of water that runs up the sand after each breaker. */
float swash( vec2 p ) {
  float along = 0.9 * sin( dot( p, vec2( 0.021, 0.034 ) ) ) + 0.5 * sin( dot( p, vec2( -0.047, 0.071 ) ) + 1.7 ), f = fract( uTime * 0.095 + along * 0.32 );
  return ( 0.10 + 0.10 * uSwell.z ) * ( smoothstep( 0.0, 0.25, f ) - smoothstep( 0.25, 1.0, f ) );
}
`;
const VERTEX = /* glsl */ `
attribute vec4 aNode;
uniform vec3 uCam;
uniform float uReach, uLevel;
uniform sampler2D tFlow;
varying vec3 vWp;
${HEIGHT_GLSL}
${WAVES}
float lift( vec2 p ) {
  float bed = inCore( p ) ? texelFetch( tH, ivec2( ( p + CORE_HALF ) / CORE_CELL + 0.5 ), 0 ).r : splineH( p );
  float b = uLevel - bed, open = 1.0, lost;
  if ( inCore( p ) ) open -= texture2D( tFlow, ( p + CORE_HALF ) / ( 2.0 * CORE_HALF ) ).b;
  float shore = 1.0 - smoothstep( 0.0, 0.9, b );
  return open * ( swell( p, 0.0, lost ).x * smoothstep( 0.2, 3.5 + 1.5 * uSwell.z, b ) + breaker( p, b ).x + swash( p ) * shore );
}
vec3 waterPoint() {
  float s = aNode.z / 32.0;
  vec2 p = aNode.xy + position.xz * s, o = mod( position.xz, 2.0 ) * s;
  float d = distance( vec3( p.x, uLevel, p.y ), uCam ), y = 0.0;
  if ( uSwell.z > 0.0 && d < 900.0 ) {
    float m = clamp( ( d / ( uReach * aNode.z ) - 0.74 ) / 0.22, 0.0, 1.0 );
    y = lift( p );
    if ( m > 0.0 && o.x + o.y > 0.0 ) y = mix( y, 0.5 * ( lift( p - o ) + lift( p + o ) ), m );
    y *= 1.0 - smoothstep( 500.0, 900.0, d );
  }
  return vec3( p.x, uLevel + y, p.y );
}
`;
const PARS = /* glsl */ `
varying vec3 vWp;
uniform float uLevel;
uniform sampler2D tWave, tNorCore, tNorFar, tFlow, tFlowFar;
uniform vec3 uShallow, uDeep, uWaterK;
${HEIGHT_GLSL}
${WAVES}
vec4 ripple( vec2 p, vec2 v, float t ) {
  float a = fract( t ), b = fract( t + 0.5 );
  return mix( texture2D( tWave, p - v * a ), texture2D( tWave, p - v * b + 0.41 ), abs( 2.0 * a - 1.0 ) );
}
`;
const SURFACE = /* glsl */ `
vec2 P = vWp.xz;
float wDist = distance( vWp, cameraPosition );
vec2 cuv = ( ( P + CORE_HALF ) / CORE_CELL + 0.5 ) / CORE_N;
bool near = max( abs( P.x ), abs( P.y ) ) < CORE_HALF - 2.0;
float bed = near ? texture2D( tH, cuv ).r : splineH( P );
float depth = max( vWp.y - bed, 0.0 );
vec4 nt = near ? texture2D( tNorCore, cuv ) : texture2D( tNorFar, ( ( P + FAR_HALF ) / 32.0 + 0.5 ) / FAR_N );
vec2 be = nt.xy * 2.0 - 1.0, bn = be * abs( be );
vec4 fl = near ? texture2D( tFlow, ( P + CORE_HALF ) / ( 2.0 * CORE_HALF ) ) : texture2D( tFlowFar, ( P + FAR_HALF ) / ( 2.0 * FAR_HALF ) );
vec2 vFlow = ( fl.xy * 255.0 - 128.0 ) / 42.0;
float speed = min( length( vFlow ), 1.0 );
vec2 drift = mix( vec2( 0.18, 0.11 ), vFlow, speed ), side = vec2( - drift.y, drift.x );
float slack = smoothstep( 0.15, 1.6, depth ), pace = mix( 0.55, 1.0, slack );
#ifdef HD_LITE
vec4 r0 = texture2D( tWave, P / 3.1 - drift * uTime * 0.14 ), r1 = texture2D( tWave, P / 11.3 + side * 0.3 - drift * uTime * 0.05 ), r2 = texture2D( tWave, P / 47.0 - drift * uTime * 0.011 );
#else
vec4 r0 = ripple( P / 3.1, drift * 0.62 * pace, uTime * 0.32 ), r1 = ripple( P / 11.3 + side * 0.3, drift * 0.34 * pace, uTime * 0.13 + 0.3 ), r2 = texture2D( tWave, P / 47.0 - drift * uTime * 0.011 );
#endif
float calm = 1.0 / ( 1.0 + wDist / 260.0 ), riffle = ( 1.0 - smoothstep( 0.35, 1.15, depth ) ) * speed;
vec2 wn = ( ( r0.xy - 0.5 ) * mix( 0.20, 0.55, riffle ) + ( r1.xy - 0.5 ) * 0.26 + ( r2.xy - 0.5 ) * 0.10 ) * mix( 0.35, 1.0, calm ) * uWaterK.y;
float steepBed = max( length( bn ), 0.012 ), shoreD = depth / steepBed, crest = 0.0, lift = 0.0, lost = 0.0;
if ( uSwell.z > 0.0 ) {
  float b = uLevel - bed, open = near ? 1.0 - fl.b : 1.0, foot = max( length( dFdx( P ) ), length( dFdy( P ) ) );
  vec3 sw = swell( P, foot, lost ), br = breaker( P, b );
  float sea = open * smoothstep( 0.2, 3.5 + 1.5 * uSwell.z, b ), gale = smoothstep( 0.9, 2.2, uSwell.z );
  wn -= sw.yz * sea;
  wn -= br.y * bn * open * ( 1.0 - smoothstep( 0.12, 0.4, steepBed ) );
  lift = sw.x / uSwell.z * sea;
  float froth = r0.a * 0.6 + r1.a * 0.5, ragged = smoothstep( 0.42, 0.62, froth );
  crest = sea * smoothstep( 0.13, 0.24, lift + ( r1.a - 0.5 ) * 0.16 + ( r2.b - 0.5 ) * 0.14 ) * gale * mix( 0.45, 1.0, ragged );
  vec2 along = vec2( dot( P, uSwell.xy ), dot( P, vec2( - uSwell.y, uSwell.x ) ) );
  crest = max( crest, sea * gale * smoothstep( 0.60, 0.80, texture2D( tWave, vec2( along.x / 173.0 - uTime * 0.006, along.y / 31.0 ) ).a * 0.62 + r1.a * 0.42 ) * 0.4 );
  float sandy = 1.0 - smoothstep( 0.14, 0.45, steepBed );
  float white = open * sandy * br.z * smoothstep( 0.62 - 0.50 * br.z, 0.86 - 0.42 * br.z, froth ) * min( uWaterK.z, 1.0 );
  crest = max( crest, white );
  wn += ( r0.xy - 0.5 ) * 1.6 * white;
  float wash = 2.2 + 3.2 * uSwell.z + 5.0 * lift * uSwell.z + 2.0 * sin( uTime * 0.7 + dot( P, vec2( 0.11, 0.07 ) ) );
  crest = max( crest, ( near ? 1.0 : 0.0 ) * mix( 0.25, 1.0, open ) * ( 1.0 - sandy ) * smoothstep( 0.30, 0.62, froth * 0.75 + 0.42 * ( 1.0 - smoothstep( 0.0, max( wash, 0.8 ), shoreD ) ) - 0.18 ) * ( 1.0 - smoothstep( 0.6, 1.5, shoreD / max( wash, 0.8 ) ) ) );
}
#ifdef USE_FOG
if ( airRain > 0.02 && wDist < 60.0 ) {
  vec2 cell = P * 2.2, ic = floor( cell );
  vec3 hh = fract( sin( vec3( dot( ic, vec2( 127.1, 311.7 ) ), dot( ic, vec2( 269.5, 183.3 ) ), dot( ic, vec2( 419.2, 371.9 ) ) ) ) * 43758.5 );
  vec2 rr = cell - ic - 0.3 - 0.4 * hh.xy;
  float tt = fract( uTime * 1.3 + hh.z ), d = length( rr );
  wn += rr / max( d, 1e-3 ) * sin( ( d - tt * 0.45 ) * 42.0 ) * smoothstep( 0.09, 0.0, abs( d - tt * 0.45 ) ) * ( 1.0 - tt ) * step( hh.x, airRain ) * 0.35 * ( 1.0 - smoothstep( 25.0, 60.0, wDist ) );
}
#endif
vec3 waterN = normalize( vec3( wn.x, 1.0, wn.y ) );
vec3 toEye = normalize( cameraPosition - vWp );
float fres = 0.02 + 0.98 * pow( 1.0 - clamp( dot( waterN, toEye ), 0.0, 1.0 ), 5.0 );
float murk = 1.0 - exp( - depth * 2.3 / uWaterK.x );
vec3 body = mix( uShallow, uDeep, smoothstep( 0.12, 1.3, depth / uWaterK.x ) );
#ifdef HD_LITE
if ( uSwell.z > 0.0 ) body *= vec3( 0.9, 1.5, 2.4 );
#endif
float lace = r0.a * 0.55 + r1.a * 0.45;
float foam = smoothstep( 0.62, 0.80, lace + 0.34 * ( 1.0 - smoothstep( 0.02, 0.30 * uWaterK.z, depth ) ) ) * ( 1.0 - smoothstep( 0.25 * uWaterK.z, 0.75 * uWaterK.z, depth ) );
foam = max( foam, riffle * smoothstep( 0.70, 0.84, r0.b * 0.5 + r1.b * 0.3 + r0.a * 0.25 ) * smoothstep( 0.18, 0.4, depth ) * 0.8 );
foam = max( foam, crest );
foam *= 1.0 - smoothstep( 250.0, 900.0, wDist ) * ( uSwell.z > 0.0 ? 0.3 : 0.7 );
body += uShallow * clamp( lift * 1.6, 0.0, 0.5 ) * min( uSwell.z, 1.0 ) * ( 1.0 - 0.65 * toEye.y );
diffuseColor.rgb = mix( body, uSwell.z > 0.0 ? vec3( 0.80, 0.82, 0.82 ) : vec3( 0.52, 0.53, 0.50 ), foam * 0.8 );
diffuseColor.a = clamp( max( 1.0 - ( 1.0 - murk ) * ( 1.0 - fres ), foam * 0.75 ), 0.0, 1.0 );
float shoreW = min( 0.03 + wDist * 0.0012, uSwell.w );
diffuseColor.a = mix( diffuseColor.a, 1.0, smoothstep( 700.0, 1500.0, wDist ) ) * smoothstep( - shoreW, shoreW, vWp.y - bed );
if ( diffuseColor.a < 0.004 ) discard;
`;

const SEEN = /* glsl */ `
#ifndef HD_LITE
if ( foam < 0.9 && wDist < 4000.0 ) {
  vec3 ray = reflect( - toEye, normalize( vec3( wn.x * 0.7, 1.0, wn.y * 0.7 ) ) );
  ray.y = max( ray.y, 0.015 );
  vec4 seen = mirrorAt( vWp, normalize( ray ), wDist );
  reflectedLight.indirectSpecular = mix( reflectedLight.indirectSpecular, seen.rgb * fres, seen.a * ( 1.0 - foam ) );
}
#else
reflectedLight.indirectSpecular += airSky * vec3( 0.55, 0.85, 1.15 ) * fres * 0.26 * ( 1.0 - foam );
#endif`;

export function waterMaterial(u: Record<string, THREE.IUniform>, map: Pick<Layout, 'core' | 'splat'> | null = null): THREE.MeshStandardMaterial {
  // Not `transparent`: clouds are composited ahead of transparent objects, so water drawn there would cover them.
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0, blending: THREE.CustomBlending, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -4 });
  m.userData.dry = true;
  Object.assign((m.defines ??= {}), gridDefines(map));
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, mirror);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX}`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( 0.0, 1.0, 0.0 );').replace('#include <begin_vertex>', 'vec3 transformed = waterPoint();\nvWp = transformed;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${PARS}\n#ifndef HD_LITE\n${MIRROR_GLSL}\n#endif`)
      .replace('#include <map_fragment>', SURFACE)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( mix( 0.045, 0.20, smoothstep( 40.0, 1400.0, wDist ) ), 0.7, foam );\nroughnessFactor = min( sqrt( roughnessFactor * roughnessFactor + sqrt( lost ) * 0.35 ), 0.8 );')
      .replace('#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( waterN, 0.0 ) ).xyz );')
      .replace('#include <aomap_fragment>', `float bankR = smoothstep( 0.34, 0.03, reflect( - toEye, waterN ).y ) * ( uSwell.z > 0.0 ? 0.35 : 1.0 );\nreflectedLight.indirectSpecular *= mix( vec3( 1.0 ), vec3( 0.34, 0.38, 0.30 ), bankR * 0.75 * ( 1.0 - smoothstep( 600.0, 2500.0, wDist ) * 0.6 ) );\n${SEEN}\nreflectedLight.directSpecular = min( reflectedLight.directSpecular, vec3( 400.0 ) );`);
  };
  m.customProgramCacheKey = () => 'terrain-water';
  return m;
}

function flowTexture(map: GameMap, half: number, lee?: WaterLook['lee']) {
  const n = 256, d = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const v = map.flow(((i + 0.5) / n) * 2 * half - half, ((j + 0.5) / n) * 2 * half - half), o = (j * n + i) * 4;
      d[o] = Math.max(0, Math.min(255, Math.round(128 + v.x * 42)));
      d[o + 1] = Math.max(0, Math.min(255, Math.round(128 + v.z * 42)));
      if (lee) d[o + 2] = Math.round(255 * lee(((i + 0.5) / n) * 2 * half - half, ((j + 0.5) / n) * 2 * half - half));
    }
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export class WaterView {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial>;
  private readonly time = { value: 0 };
  private readonly flows: THREE.DataTexture[];
  private readonly swell: THREE.Vector4;
  private readonly look: WaterLook;
  readonly uniforms: Record<string, THREE.IUniform>;
  constructor(map: GameMap, look: MapLook, geometry: THREE.InstancedBufferGeometry, shared: Record<string, THREE.IUniform>, waves: THREE.Texture) {
    const w: WaterLook = { ...RIVER, ...look.water }, l = Math.hypot(...w.swellDir) || 1;
    this.flows = [flowTexture(map, map.core.half, w.lee), flowTexture(map, map.coarse.half)];
    this.swell = new THREE.Vector4(w.swellDir[0] / l, w.swellDir[1] / l, w.swell, w.bank);
    this.look = w;
    this.uniforms = {
      ...shared, uTime: this.time, uLevel: { value: map.waterLevel }, tWave: { value: waves }, tFlow: { value: this.flows[0] }, tFlowFar: { value: this.flows[1] },
      uShallow: { value: new THREE.Vector3(...w.shallow) }, uDeep: { value: new THREE.Vector3(...w.deep) }, uWaterK: { value: new THREE.Vector3(w.clarity, w.chop, w.foam) },
      uSwell: { value: this.swell },
    };
    this.mesh = new THREE.Mesh(geometry, waterMaterial(this.uniforms, map));
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = ORDER.water;
    this.mesh.name = 'water';
  }
  update(dt: number, patches: number) {
    this.time.value = (this.time.value + dt) % 1000;
    this.swell.z = swellNow(this.look);
    this.mesh.geometry.instanceCount = patches;
    this.mesh.visible = patches > 0;
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    for (const t of this.flows) t.dispose();
  }
}
