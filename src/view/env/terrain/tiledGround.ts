import * as THREE from 'three';
import { MIRROR_GLSL, mirror } from '../../gpu/mirror.ts';
import type { MapLook } from '../maps/index.ts';
import { BORE_CUT, HEIGHT_GLSL, VERTEX_PARS, boreDefines, gridDefines, wideDefines } from './grid.ts';
import { POOLED, type Uniforms } from './ground.ts';
import type { Layout } from './layout.ts';
import { groundShader } from './shader.ts';
import { soilDefines } from './soilGlsl.ts';
import { soilsOf } from './textures.ts';
import { tileDefines } from './tiles.ts';

/** Draws the whole ground, but its light, into tiles. A tile is its place in the sheet and its place in the world. */
export function tileMaterial(u: Uniforms, map: Pick<Layout, 'core' | 'splat'>, look: MapLook): THREE.ShaderMaterial {
  const code = groundShader(look);
  return new THREE.ShaderMaterial({
    name: 'groundTiles',
    glslVersion: THREE.GLSL3,
    uniforms: { ...u, uTile: { value: 1 }, uTiles: { value: 1 }, uBakeTexel: { value: 1 }, uBakeFoot: { value: 1 }, uBakeDist: { value: 1 }, uBakeAir: { value: new THREE.Vector3() } },
    defines: { ...gridDefines(map), ...soilDefines(soilsOf(look)), ...wideDefines(look), HD_SUN: 1, BAKE_GROUND: '', BAKE_WHOLE: '' },
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
    vertexShader: /* glsl */ `
in vec4 aTile;
uniform float uTile, uTiles;
out vec2 vAt;
void main() {
  vAt = ( aTile.zw + position.xy ) * uTile;
  gl_Position = vec4( ( aTile.xy + position.xy ) / uTiles * 2.0 - 1.0, 0.0, 1.0 );
}`,
    fragmentShader: /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2DArray;
in vec2 vAt;
layout( location = 0 ) out vec4 colour;
layout( location = 1 ) out vec4 slopes;
uniform float uBakeTexel, uBakeFoot, uBakeDist;
uniform vec3 uBakeAir;
${HEIGHT_GLSL}
float cellH( ivec2 p ) { return texelFetch( tH, clamp( p, ivec2( 0 ), ivec2( int( CORE_N ) - 1 ) ), 0 ).r; }
/** The two triangles of a cell, as the ground itself is drawn. */
float gridH( vec2 p ) {
  if ( ! inCore( p ) ) return splineH( p );
  vec2 q = ( p + CORE_HALF ) / CORE_CELL, f = fract( q );
  ivec2 c = ivec2( floor( q ) );
  bool low = f.y > f.x;
  float a = cellH( c ), b = cellH( c + ( low ? ivec2( 0, 1 ) : ivec2( 1, 0 ) ) ), d = cellH( c + 1 );
  return low ? a + ( b - a ) * f.y + ( d - b ) * f.x : a + ( b - a ) * f.x + ( d - b ) * f.y;
}
${code.pars}
void main() {
  vec3 vWp = vec3( vAt.x, gridH( vAt ), vAt.y );
  float airWet = uBakeAir.x, airPuddles = uBakeAir.y, airCover = uBakeAir.z, airRain = 0.0, airTime = 0.0;
  vec4 diffuseColor = vec4( 1.0 );
  ${code.main}
  // The share of the sun goes into the colour, and back out of what the sky lights.
  colour = vec4( sqrt( diffuseColor.rgb * tSun ), clamp( g.r, 0.05, 1.0 ) );
  slopes = vec4( sign( detailN.xz ) * sqrt( abs( detailN.xz ) ) * 0.5 + 0.5, clamp( tAO / tSun, 0.0, 1.0 ), clamp( pooled, 0.0, 1.0 ) );
}`,
  });
}

const PARS = /* glsl */ `
varying vec3 vWp;
uniform vec3 uCam;
uniform highp sampler2DArray tGround;
uniform highp sampler2DArray tGroundN;
uniform highp sampler2DArray tHeld;
uniform vec3 uRings[ RINGS ];
uniform sampler2D tBaked;
uniform sampler2D tNorCore;
uniform sampler2D tNoise;
vec3 decodeN( vec2 t ) {
  vec2 e = t * 2.0 - 1.0, n = e * abs( e );
  return vec3( n.x, sqrt( max( 0.0, 1.0 - dot( n, n ) ) ), n.y );
}
/** How far inside a ring, 0 at its middle and 1 at its edge; 2 where it holds nothing. */
float ringEdge( vec2 p, int ring, float inv ) {
  vec3 at = uRings[ ring ];
  float e = max( abs( p.x - at.x ), abs( p.y - at.y ) ) * inv * 2.0;
  return at.z > 0.5 && e < 0.985 && texelFetch( tHeld, ivec3( ivec2( fract( p * inv ) * RING_SIDE ), ring ), 0 ).r > 0.5 ? e : 2.0;
}
`;
const MAIN = /* glsl */ `
${BORE_CUT}
vec2 P = vWp.xz, gDx = dFdx( P ), gDy = dFdy( P );
vec3 baseN = normalize( cross( dFdy( vWp ), dFdx( vWp ) ) );
baseN *= sign( baseN.y );
float gDist = distance( vWp, uCam ), off = max( abs( P.x - uCam.x ), abs( P.y - uCam.z ) ), fx = length( gDx ), fy = length( gDy ), foot = max( min( fx, fy ), max( fx, fy ) * 0.25 ) * exp2( airBias ), gFoot = max( fx, fy ) * exp2( airBias );
int ring = int( max( 0.0, ceil( log2( max( off / RING_FAR, foot / ( FINEST * 1.5 ) ) ) ) ) );
vec4 one, two;
float inv = 1.0 / ( RING_SPAN * exp2( float( ring ) ) ), rim = 2.0;
for ( ; ring < RINGS; ring ++, inv *= 0.5 ) { rim = ringEdge( P, ring, inv ); if ( rim < 1.0 ) break; }
if ( ring < RINGS ) {
  one = textureGrad( tGround, vec3( P * inv, float( ring ) ), gDx * inv, gDy * inv );
  two = textureGrad( tGroundN, vec3( P * inv, float( ring ) ), gDx * inv, gDy * inv );
  float next = smoothstep( 0.80, 0.98, rim );
  if ( next > 0.0 && ring + 1 < RINGS && ringEdge( P, ring + 1, inv * 0.5 ) < 1.0 ) {
    one = mix( one, textureGrad( tGround, vec3( P * inv * 0.5, float( ring + 1 ) ), gDx * inv * 0.5, gDy * inv * 0.5 ), next );
    two = mix( two, textureGrad( tGroundN, vec3( P * inv * 0.5, float( ring + 1 ) ), gDx * inv * 0.5, gDy * inv * 0.5 ), next );
  }
} else {
  one = texture2D( tBaked, ( P + CORE_HALF ) / ( 2.0 * CORE_HALF ) );
  two = texture2D( tNorCore, ( ( P + CORE_HALF ) / CORE_CELL + 0.5 ) / CORE_N );
  two = vec4( two.xy, two.b, 0.0 );
}
diffuseColor.rgb = one.rgb * one.rgb;
float gr = one.a, tAO = two.b, pooled = two.a;
vec3 detailN = decodeN( two.xy ), calm = vec3( 0.0, 1.0, 0.0 );
if ( airRain > 0.02 && pooled > 0.0 && gDist < 45.0 ) {
  vec2 cell = P * 2.6, ic = floor( cell );
  vec3 hh = fract( sin( vec3( dot( ic, vec2( 127.1, 311.7 ) ), dot( ic, vec2( 269.5, 183.3 ) ), dot( ic, vec2( 419.2, 371.9 ) ) ) ) * 43758.5 );
  vec2 rr = cell - ic - 0.3 - 0.4 * hh.xy;
  float tt = fract( airTime * 1.4 + hh.z ), d = length( rr ), ripple = sin( ( d - tt * 0.45 ) * 42.0 ) * smoothstep( 0.09, 0.0, abs( d - tt * 0.45 ) ) * ( 1.0 - tt ) * step( hh.x, airRain );
  calm = normalize( calm + vec3( rr.x, 0.0, rr.y ) / max( d, 1e-3 ) * ripple * 0.35 * ( 1.0 - smoothstep( 20.0, 45.0, gDist ) ) );
  detailN = normalize( mix( detailN, calm, smoothstep( 0.0, 0.35, pooled ) ) );
}
`;
/** The ground out of its tiles, under the light of this moment. */
export function tiledGroundMaterial(u: Uniforms, map: Pick<Layout, 'core' | 'splat' | 'bores'>, { glsl }: MapLook): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, depthFunc: THREE.LessDepth }), { pars = '', main = '' } = glsl?.live ?? {};
  m.userData.dry = true;
  Object.assign((m.defines ??= {}), gridDefines(map), boreDefines(map), tileDefines());
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, mirror);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX_PARS}`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( 0.0, 1.0, 0.0 );').replace('#include <begin_vertex>', 'vec3 transformed = patchPoint();\nvWp = transformed;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${PARS}\n${pars}\n${MIRROR_GLSL}`)
      .replace('#include <map_fragment>', MAIN + main)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gr;')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize( ( viewMatrix * vec4( baseN, 0.0 ) ).xyz );\nvec3 nonPerturbedNormal = normal;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( detailN, 0.0 ) ).xyz );')
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= tAO;\nreflectedLight.indirectSpecular *= tAO * tAO;${POOLED}`);
  };
  m.customProgramCacheKey = () => `terrain-ground-tiled${main.length}`;
  return m;
}
