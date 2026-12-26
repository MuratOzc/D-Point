import * as THREE from 'three';
import type { GameMap } from '../../../world/map.ts';
import type { MapLook } from '../maps/index.ts';
import { HEIGHT_GLSL, gridDefines } from './grid.ts';
import { groundShader } from './shader.ts';
import { soilDefines } from './soilGlsl.ts';
import { soilsOf } from './textures.ts';

export const BAKED_GROUND_PARS = /* glsl */ `
varying vec3 vWp;
uniform sampler2D tNorCore;
uniform sampler2D tNorFar;
uniform sampler2D tBakedMid;
uniform sampler2D tBaked;
uniform sampler2D tBakedFar;
uniform sampler2D tNoise;
uniform sampler2D tRoad;
uniform vec4 uMidBake;
vec3 decodeN( vec4 t ) {
  vec2 e = t.xy * 2.0 - 1.0, n = e * abs( e );
  return vec3( n.x, sqrt( max( 0.0, 1.0 - dot( n, n ) ) ), n.y );
}
`;

export const BAKED_GROUND_MAIN = /* glsl */ `
vec2 W = vWp.xz;
float inside = 1.0 - smoothstep( CORE_HALF - 60.0, CORE_HALF - 6.0, max( abs( W.x ), abs( W.y ) ) );
vec2 cuv = ( ( W + CORE_HALF ) / CORE_CELL + 0.5 ) / CORE_N, fuv = ( ( W + 16384.0 ) / 32.0 + 0.5 ) / 1025.0;
vec2 muv = ( W - uMidBake.xy ) * uMidBake.z + 0.5;
vec2 buv = ( W + CORE_HALF ) / ( 2.0 * CORE_HALF ), bfu = ( W + 16384.0 ) / 32768.0;
vec4 nt = inside > 0.5 ? texture2D( tNorCore, cuv ) : texture2D( tNorFar, fuv );
vec3 baseN = normalize( decodeN( nt ) );
vec4 bk = uMidBake.z > 0.0 && max( abs( muv.x - 0.5 ), abs( muv.y - 0.5 ) ) < 0.495 ? texture2D( tBakedMid, muv )
  : inside > 0.5 ? texture2D( tBaked, buv ) : texture2D( tBakedFar, bfu );
vec3 gc = bk.rgb * bk.rgb;
float gr = bk.a;
float open = min( 1.0, nt.b * 1.085 );
float tAO = open * 0.92;
vec3 detailN = baseN;
if ( airCover > 0.0 ) {
  vec4 q0 = texture2D( tNoise, W / 11.3 ), q1 = texture2D( tNoise, W / 97.0 + 0.31 );
  float lie = smoothstep( 0.45, 0.85, baseN.y + ( q0.g - 0.5 ) * 0.12 ), deep = airCover * 1.5 - 0.35 + ( q1.g - 0.5 ) * 0.5;
  float w = clamp( smoothstep( 0.0, 0.45, deep ) * lie, 0.0, 1.0 );
  gc = mix( gc, vec3( 0.74, 0.78, 0.84 ) * ( 0.93 + 0.1 * q0.b ), w );
  gr = mix( gr, 0.72, w );
}
if ( airWet > 0.0 ) {
  float up = smoothstep( 0.55, 0.98, baseN.y );
  gc *= mix( 1.0, 0.67, airWet );
  gr = mix( gr, gr * mix( 0.80, 0.50, up ), airWet );
  vec4 rd = texture2D( tRoad, cuv );
  float film = airWet * inside * smoothstep( 0.76, 0.81, rd.b ) * ( 1.0 - smoothstep( -0.35, 0.35, rd.g * 15.9375 - 4.0 ) );
  gc *= 1.0 - 0.66 * film * ( 1.0 - smoothstep( 0.12, 0.30, gc.g ) );
  gr = mix( gr, 0.28, film * up );
}
diffuseColor.rgb = gc;
`;

export function bakeGroundMaterial(u: Record<string, THREE.IUniform>, map: GameMap, look: MapLook): THREE.ShaderMaterial {
  const code = groundShader(look);
  return new THREE.ShaderMaterial({
    uniforms: { ...u, uBakeCenter: { value: new THREE.Vector2() }, uBakeHalf: { value: map.core.half }, uBakeTexel: { value: (2 * map.core.half) / 2048 }, uBakeDist: { value: 120.0 } },
    defines: { ...gridDefines(map), ...soilDefines(soilsOf(look).slots), HD_LITE: '', HD_SUN: 0, BAKE_GROUND: '' },
    depthTest: false,
    depthWrite: false,
    vertexShader: /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4( position.xy, 0.0, 1.0 );
}`,
    fragmentShader: /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2DArray;
varying vec2 vUv;
uniform vec2 uBakeCenter;
uniform float uBakeHalf, uBakeTexel, uBakeDist;
${HEIGHT_GLSL}
float gridH( vec2 p ) { return inCore( p ) ? texelFetch( tH, ivec2( ( p + CORE_HALF ) / CORE_CELL + 0.5 ), 0 ).r : splineH( p ); }
${code.pars}
void main() {
  vec2 P0 = uBakeCenter + ( vUv * 2.0 - 1.0 ) * uBakeHalf;
  vec3 vWp = vec3( P0.x, gridH( P0 ), P0.y );
  float airWet = 0.0, airPuddles = 0.0, airCover = 0.0, airRain = 0.0;
  vec4 diffuseColor = vec4( 1.0 );
  ${code.main}
  gl_FragColor = vec4( sqrt( clamp( diffuseColor.rgb, 0.0, 1.0 ) ), clamp( g.r, 0.05, 1.0 ) );
}`,
  });
}
