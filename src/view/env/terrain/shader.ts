import * as THREE from 'three';
import { CROPS, CROP_STEP } from '../../../world/terrain/ground.ts';
import type { GameMap } from '../../../world/map.ts';
import type { MapLook } from '../maps/index.ts';
import { soilsOf, type SoilSlot } from './textures.ts';

export const MAX_RUNWAYS = 4;
export function gridDefines(map: Pick<GameMap, 'core' | 'splat'> | null): Record<string, string> {
  const { half, n, cell } = map?.core ?? { half: 2176, n: 2177, cell: 2 }, s = map?.splat ?? { n: 1089, cell: 4 };
  const f = (v: number) => v.toFixed(1);
  return { CORE_HALF: f(half), CORE_N: f(n), CORE_CELL: f(cell), SPLAT_N: f(s.n), SPLAT_CELL: f(s.cell), CROP_STEP: f(CROP_STEP), LAVENDER: String(CROPS.indexOf('lavender')) };
}
export function boreDefines(map: Pick<GameMap, 'bores'> | null): Record<string, string> {
  const b = map?.bores[0], v = (...n: number[]) => `vec4( ${n.map((q) => q.toFixed(4)).join(', ')} )`;
  return b ? { BORE_AT: v(b.x, b.z, Math.cos(b.yaw), Math.sin(b.yaw)), BORE: v(b.length, b.half, b.y, b.high) } : {};
}
export const HEIGHT_GLSL = /* glsl */ `
uniform highp sampler2D tH;
uniform highp sampler2D tC;
const float FAR_HALF = 16384.0, FAR_N = 1025.0;
float splineH( vec2 p ) {
#ifdef HD_LITE
  vec2 uv = ( clamp( ( p + FAR_HALF ) / 32.0, vec2( 0.0 ), vec2( FAR_N - 1.0 ) ) + 0.5 ) / FAR_N;
  return textureLod( tC, uv, 0.0 ).r;
#else
  vec2 f = clamp( ( p + FAR_HALF ) / 32.0, vec2( 0.0 ), vec2( FAR_N - 1.001 ) ), b = floor( f ), u = f - b;
  vec2 u2 = u * u, u3 = u2 * u;
  vec2 w0 = ( 1.0 - 3.0 * u + 3.0 * u2 - u3 ) / 6.0, w1 = ( 4.0 - 6.0 * u2 + 3.0 * u3 ) / 6.0, w3 = u3 / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3, a = ( b - 0.5 + w1 / g0 ) / FAR_N, c = ( b + 1.5 + w3 / g1 ) / FAR_N;
  return ( textureLod( tC, a, 0.0 ).r * g0.x + textureLod( tC, vec2( c.x, a.y ), 0.0 ).r * g1.x ) * g0.y
    + ( textureLod( tC, vec2( a.x, c.y ), 0.0 ).r * g0.x + textureLod( tC, c, 0.0 ).r * g1.x ) * g1.y;
#endif
}
bool inCore( vec2 p ) { return max( abs( p.x ), abs( p.y ) ) <= CORE_HALF + 0.01; }
`;

export const VERTEX_PARS = /* glsl */ `
attribute vec4 aNode;
uniform vec3 uCam;
uniform float uReach;
varying vec3 vWp;
${HEIGHT_GLSL}
float gridH( vec2 p ) { return inCore( p ) ? texelFetch( tH, ivec2( ( p + CORE_HALF ) / CORE_CELL + 0.5 ), 0 ).r : splineH( p ); }
/** Odd vertices slide onto the parent level's edges before that level takes over, so neighbours always meet. */
vec3 patchPoint() {
  float s = aNode.z / 32.0;
  vec2 p = aNode.xy + position.xz * s, o = mod( position.xz, 2.0 ) * s;
  float h = gridH( p ), m = clamp( ( distance( vec3( p.x, h, p.y ), uCam ) / ( uReach * aNode.z ) - 0.74 ) / 0.22, 0.0, 1.0 );
  if ( m > 0.0 && o.x + o.y > 0.0 ) h = mix( h, 0.5 * ( gridH( p - o ) + gridH( p + o ) ), m );
  return vec3( p.x, h, p.y );
}
`;

export const LEDGE_PARS = /* glsl */ `
attribute vec2 aFrom;
varying vec3 vWp, vUp;
varying vec2 vFrom;
`;
export const LEDGE_POINT = 'vec3 transformed = position;\nvWp = transformed;\nvUp = normal;\nvFrom = aFrom;';

const FRAGMENT_PARS = /* glsl */ `
#ifndef BAKE_GROUND
varying vec3 vWp;
#endif
#ifdef LEDGE
varying vec2 vFrom;
varying vec3 vUp;
#endif
uniform vec3 uCam;
uniform sampler2D tNorCore;
uniform sampler2D tNorFar;
uniform highp sampler2DArray tSplat;
uniform sampler2D tRoad;
uniform highp sampler2DArray tAlb;
uniform highp sampler2DArray tNrm;
uniform sampler2D tNoise;
uniform vec3 uTint[ SOILS ];
uniform vec4 uGrain[ SOILS ];
uniform vec4 uField;
/** x, z, sin and cos of the heading | half length, half width, offset of the apron to local +X, 0 = none. */
uniform vec4 uRunway[ MAX_RUNWAYS ];
uniform vec3 uRunwaySize[ MAX_RUNWAYS ];
uniform int uRunways;
uniform vec3 uCrown[ 3 ];
uniform vec2 uSnowLine;
struct Soil { vec3 c; vec2 n; float r; float h; };
float gDist, gFoot;
vec2 gDx, gDy;
vec3 decodeN( vec4 t ) {
  vec2 e = t.xy * 2.0 - 1.0, n = e * abs( e );
  return vec3( n.x, sqrt( max( 0.0, 1.0 - dot( n, n ) ) ), n.y );
}
float sq( float x ) { return x * x; }
vec2 rot( vec2 p, vec2 a ) { return vec2( p.x * a.x - p.y * a.y, p.x * a.y + p.y * a.x ); }
/** One layer: fine detail multiplied by a rotated, stretched copy of itself so no period survives at any distance. */
Soil soil( int l, vec2 p, vec2 dx, vec2 dy ) {
  vec4 g = uGrain[ l ];
  float k = g.x, f = k * 0.137;
  const vec2 A = vec2( 0.7986, 0.6018 );
  vec3 near = vec3( p * k, float( l ) ), far = vec3( rot( p, A ) * f + 0.37, float( l == L_FURROW ? L_DIRT : l ) );
  vec2 ndx = dx * k, ndy = dy * k, fdx = rot( dx, A ) * f, fdy = rot( dy, A ) * f;
#ifdef HD_LITE
  vec4 one = texture( tAlb, near );
  return Soil( uTint[ l ] * mix( vec3( 1.0 ), one.rgb * 4.0, g.w ) * ( 0.72 + 0.56 * smoothstep( 0.05, 0.75, one.a ) ), vec2( 0.0 ), clamp( g.z + ( 0.5 - one.a ) * 0.16, 0.05, 1.0 ), one.a );
#endif
  vec4 a = textureGrad( tAlb, near, ndx, ndy ), b = textureGrad( tAlb, far, fdx, fdy );
#if defined( HD_SUN ) && HD_SUN == 0
  vec4 n = gDist < 70.0 ? textureGrad( tNrm, near, ndx, ndy ) : vec4( 0.5 ), m = vec4( 0.5 );
#else
  vec4 n = textureGrad( tNrm, near, ndx, ndy ), m = textureGrad( tNrm, far, fdx, fdy );
#endif
  float mid = smoothstep( 6.0, 60.0, gDist );
  Soil s;
  s.c = uTint[ l ] * mix( vec3( 1.0 ), a.rgb * 4.0, g.w ) * mix( vec3( 1.0 ), b.rgb * 4.0, ( 0.35 + 0.4 * mid ) * g.w );
  s.h = mix( a.a, b.a, 0.3 + 0.3 * mid );
  vec2 dn = ( n.xy * 2.0 - 1.0 ) * g.y, dm = ( m.xy * 2.0 - 1.0 ) * g.y;
  s.n = dn + rot( dm, vec2( A.x, - A.y ) ) * ( 0.35 + 0.5 * mid );
  s.r = clamp( g.z + ( 0.5 - s.h ) * 0.16, 0.05, 1.0 );
  s.c *= 0.72 + 0.56 * smoothstep( 0.05, 0.75, s.h );
  return s;
}
Soil soil( int l, vec2 p ) { return soil( l, p, gDx, gDy ); }
/** Loose stones on a jittered grid; amount is the share of cells that hold one. */
void stones( inout Soil g, vec2 p, float size, float amount ) {
  vec2 q = p / size, f = fract( q );
  uvec2 u = uvec2( ivec2( floor( q ) ) + 65536 );
  uint n = u.x * 1597334677u ^ u.y * 3812015801u;
  n = ( n ^ ( n >> 15 ) ) * 2246822519u;
  n ^= n >> 13;
  vec4 h = vec4( uvec4( n, n >> 8, n >> 16, n >> 24 ) & 255u ) / 255.0;
  if ( h.w >= amount ) return;
  float r = mix( 0.12, 0.31, h.z * h.z ), a = h.x * 6.2832;
  vec2 d = f - 0.5 - ( h.xy - 0.5 ) * ( 0.98 - 2.6 * r ), e = vec2( d.x * cos( a ) - d.y * sin( a ), ( d.x * sin( a ) + d.y * cos( a ) ) * 1.35 );
  float l = length( e ) / r * ( 1.0 + 0.16 * sin( atan( e.y, e.x ) * 3.0 + h.x * 20.0 ) ), body = 1.0 - smoothstep( 0.82, 1.0, l );
  g.c *= 1.0 - 0.5 * ( 1.0 - body ) * ( 1.0 - smoothstep( 1.0, 1.5, l ) );
  g.c = mix( g.c, uTint[ L_GRAVEL ] * mix( 0.6, 1.25, fract( h.y * 7.3 + h.z ) ) * ( 1.1 - 0.4 * l * l ), body );
  g.n = mix( g.n, d / r * 0.85 + g.n * 0.3, body );
  g.r = mix( g.r, 0.82, body ); g.h = mix( g.h, 0.9, body );
}
/** Height-aware cover: the upper layer first fills the hollows of the lower one. */
void lay( inout Soil a, Soil b, float w ) {
  float k = smoothstep( 0.0, 1.0, clamp( ( w * 1.9 - 0.95 + ( b.h - a.h ) * 0.55 ) * 2.4 + 0.5, 0.0, 1.0 ) );
  k = w > 0.985 ? 1.0 : mix( k, w, clamp( gFoot * 1.5, 0.0, 1.0 ) );
  a.c = mix( a.c, b.c, k ); a.n = mix( a.n, b.n, k ); a.r = mix( a.r, b.r, k ); a.h = mix( a.h, b.h, k );
}
void paint( inout Soil a, vec3 c, float r, float w ) { a.c = mix( a.c, c, w ); a.r = mix( a.r, r, w ); }
/** Fields from above, in the order of CROPS in world/terrain/ground.ts. */
const vec3 CROP_COLOR[ 9 ] = vec3[ 9 ]( vec3( 0.16, 0.15, 0.07 ), vec3( 0.30, 0.215, 0.085 ), vec3( 0.245, 0.195, 0.115 ), vec3( 0.055, 0.095, 0.026 ), vec3( 0.075, 0.108, 0.030 ), vec3( 0.150, 0.140, 0.028 ), vec3( 0.330, 0.270, 0.130 ), vec3( 0.150, 0.110, 0.210 ), vec3( 0.150, 0.150, 0.070 ) );
float tSun = 1.0;
#define getDirectionalLightInfo( a, b ) getDirectionalLightInfo( a, b ); b.color *= tSun
`;

const FALLEN = /* glsl */ `if ( airCover > 0.0 ) {
  float lie = smoothstep( 0.45, 0.85, baseN.y + ( q0.g - 0.5 ) * 0.12 ), deep = airCover * 1.5 - 0.35 + ( q1.g - 0.5 ) * 0.5 + ( 0.5 - g.h ) * 0.35 - roadCover * 0.35;
  float w = clamp( smoothstep( 0.0, 0.45, deep ) * lie, 0.0, 1.0 );
  g.c = mix( g.c, vec3( 0.74, 0.78, 0.84 ) * ( 0.93 + 0.1 * q0.b ), w ); g.r = mix( g.r, 0.72, w );
  detailN = normalize( mix( detailN, normalize( baseN + vec3( q0.r - 0.5, 0.0, q0.a - 0.5 ) * 0.12 ), w ) );
  hardG *= 1.0 - w;
}`;

const ground = (look: MapLook) => /* glsl */ `
#ifdef BORE
{
  vec2 to = vWp.xz - BORE_AT.xy, in1 = vec2( to.x * BORE_AT.z - to.y * BORE_AT.w, abs( to.x * BORE_AT.w + to.y * BORE_AT.z ) );
  // Coarse steps of the ground far away bulge out in front of the portal.
  if ( in1.y < BORE.y && in1.x < BORE.x && vWp.y < BORE.z + BORE.w && ( in1.x > 0.0 || in1.x > -12.0 && vWp.y > BORE.z + 0.8 ) ) discard;
}
#endif
#ifdef SHEET
const bool cut = false;
vec2 P = vFrom, M = vFrom, W = vWp.xz;
#elif defined( LEDGE )
bool cut = vUp.y < 0.5;
vec2 P = cut ? vec2( vWp.x * vUp.z - vWp.z * vUp.x, vWp.y ) : vWp.xz, M = vFrom, W = vWp.xz;
#else
vec2 P = vWp.xz, M = P, W = P;
#endif
#ifdef BAKE_GROUND
gDist = uBakeDist;
gDx = vec2( uBakeTexel, 0.0 ); gDy = vec2( 0.0, uBakeTexel );
gFoot = uBakeTexel;
#else
gDist = distance( vWp, uCam );
gDx = dFdx( P ); gDy = dFdy( P );
gFoot = max( length( gDx ), length( gDy ) );
#endif
float inside = 1.0 - smoothstep( CORE_HALF - 60.0, CORE_HALF - 6.0, max( abs( W.x ), abs( W.y ) ) );
vec2 cuv = ( ( M + CORE_HALF ) / CORE_CELL + 0.5 ) / CORE_N, suv = ( ( M + CORE_HALF ) / SPLAT_CELL + 0.5 ) / SPLAT_N, fuv = ( ( W + 16384.0 ) / 32.0 + 0.5 ) / 1025.0;
#ifdef HD_LITE
vec4 nt = inside > 0.5 ? texture2D( tNorCore, cuv ) : texture2D( tNorFar, fuv );
#ifdef LEDGE
vec3 baseN = normalize( vUp );
#else
vec3 baseN = normalize( decodeN( nt ) );
#endif
#else
vec4 nc = texture2D( tNorCore, cuv ), nf = texture2D( tNorFar, fuv );
vec4 nt = mix( nf, nc, inside );
#ifdef LEDGE
vec3 baseN = normalize( vUp );
#else
vec3 baseN = normalize( mix( decodeN( nf ), decodeN( nc ), inside ) );
#endif
#endif
float open = min( 1.0, nt.b * 1.085 );
vec4 s0 = texture( tSplat, vec3( suv, 0.0 ) ) * inside, s1 = texture( tSplat, vec3( suv, 1.0 ) ) * inside, s2 = texture( tSplat, vec3( suv, 2.0 ) ), s4 = texture( tSplat, vec3( suv, 4.0 ) ) * inside;
#ifdef LEDGE
if ( cut ) { s0 = vec4( 0.0, 1.0, 0.0, 0.0 ); s1 = vec4( 0.0 ); s2 *= 0.0; s4 = vec4( 0.0 ); }
#endif
vec4 sf = inside > 0.99 ? vec4( 0.0 ) : texture( tSplat, vec3( ( ( W + 16384.0 ) / 32768.0 * ( SPLAT_N - 1.0 ) + 0.5 ) / SPLAT_N, 3.0 ) );
vec2 PR = rot( P, vec2( 0.8192, 0.5736 ) );
#ifdef HD_LITE
vec4 q0 = texture2D( tNoise, P / 11.3 ), q1 = texture2D( tNoise, P / 97.0 + 0.31 ), q2 = texture2D( tNoise, P / 610.0 + 0.77 );
#else
vec4 q0 = clamp( ( texture2D( tNoise, P / 9.7 ) + texture2D( tNoise, PR.yx / 14.3 ).gbar - 1.0 ) * 0.75 + 0.5, 0.0, 1.0 ), q1 = clamp( ( texture2D( tNoise, P / 83.0 + 0.31 ) + texture2D( tNoise, PR / 131.0 ).barg - 1.0 ) * 0.75 + 0.5, 0.0, 1.0 ), q2 = texture2D( tNoise, P / 610.0 + 0.77 );
#endif
float mott = q1.r * 0.6 + q0.g * 0.4, slope = 1.0 - baseN.y;
float tint = mix( sf.g, s2.r, inside ), wood = mix( sf.r, s2.b, inside ), damp = s2.g * inside;
ivec2 pc = ivec2( clamp( ( M + CORE_HALF ) / SPLAT_CELL + 0.5, vec2( 0.0 ), vec2( SPLAT_N - 1.0 ) ) );
float plot = texelFetch( tSplat, ivec3( pc, 2 ), 0 ).r;
float dry = clamp( mix( sf.b, s0.r, inside ) + ( q1.g - 0.5 ) * 0.55 + ( q0.r - 0.5 ) * 0.35, 0.0, 1.0 );
float pale = 0.0;
${look.glsl?.before ?? ''}
Soil g = soil( L_LUSH, P );
g.c *= mix( vec3( 0.80, 0.94, 0.84 ), vec3( 1.22, 1.10, 0.92 ), clamp( tint * 0.75 + ( q2.r - 0.5 ) * 0.9 + 0.1, 0.0, 1.0 ) );
if ( dry > 0.03 ) lay( g, soil( L_DRY, P ), dry * 0.9 );
g.c *= 0.80 + 0.40 * q1.b;
g.c = mix( g.c, g.c * vec3( 0.72, 0.86, 0.66 ), damp * 0.6 );
g.c *= 1.0 - 0.45 * s2.a * ( 1.0 - smoothstep( 12.0, 70.0, gDist ) );

if ( s1.b > 0.02 ) {
  float w = smoothstep( 0.42, 0.58, s1.b + ( q0.r - 0.5 ) * 0.3 );
  vec2 a = vec2( P.x * uField.x + P.y * uField.y, - P.x * uField.y + P.y * uField.x );
  vec2 fp = vec2( a.x + 20.0 * sin( a.y / 290.0 + 1.0 ), a.y + 24.0 * sin( a.x / 400.0 + 2.0 ) );
  float across = fract( plot * 7.31 ) > 0.5 ? fp.x : fp.y, row = 0.5 + 0.5 * cos( across * 9.6 + ( q0.g - 0.5 ) * 0.9 ), lane = smoothstep( 0.06, 0.0, abs( fract( across / 18.0 ) - 0.5 ) - 0.012 );
  float fade = 1.0 - smoothstep( 0.12, 0.42, gFoot );
  Soil c = soil( L_DRY, P * 1.25, gDx * 1.25, gDy * 1.25 );
  int crop = int( texelFetch( tSplat, ivec3( pc, 4 ), 0 ).a * 255.0 / CROP_STEP + 0.5 );
  vec3 kind = CROP_COLOR[ crop ];
  if ( crop == LAVENDER ) kind = mix( vec3( 0.19, 0.15, 0.095 ), kind, smoothstep( 35.0, 130.0, gDist ) );
  c.c = kind * ( 0.55 + 0.9 * dot( c.c / uTint[ L_DRY ], vec3( 0.333 ) ) * 0.5 ) * ( 0.86 + 0.28 * q1.r ) * mix( 0.93, 0.76 + 0.34 * row, fade );
  c.c *= 1.0 - 0.22 * lane * ( 1.0 - smoothstep( 1.0, 5.0, gFoot ) );
  c.h = mix( c.h, row, 0.5 ); c.r = 0.9;
  g.c = mix( g.c, c.c, w ); g.n = mix( g.n, c.n * 0.7, w ); g.r = mix( g.r, c.r, w ); g.h = mix( g.h, c.h, w );
}
if ( s1.g > 0.02 ) {
  vec2 a = vec2( P.x * uField.x + P.y * uField.y, - P.x * uField.y + P.y * uField.x );
  vec2 fp = vec2( a.x + 20.0 * sin( a.y / 290.0 + 1.0 ), a.y + 24.0 * sin( a.x / 400.0 + 2.0 ) );
  bool turn = fract( plot * 7.31 ) > 0.5;
  vec2 t = turn ? fp.yx : fp;
  vec2 ca = vec2( uField.x, uField.y );
  vec2 dx = vec2( dot( gDx, ca ), dot( gDx, vec2( - ca.y, ca.x ) ) ), dy = vec2( dot( gDy, ca ), dot( gDy, vec2( - ca.y, ca.x ) ) );
  if ( turn ) { dx = dx.yx; dy = dy.yx; }
  Soil c = soil( L_FURROW, t, dx, dy );
  if ( turn ) c.n = c.n.yx;
  c.n = vec2( dot( c.n, vec2( ca.x, - ca.y ) ), dot( c.n, vec2( ca.y, ca.x ) ) );
  c.c *= 0.75 + 0.5 * q1.g;
  float w = smoothstep( 0.42, 0.58, s1.g + ( q0.r - 0.5 ) * 0.35 );
  g.c = mix( g.c, c.c, w ); g.n = mix( g.n, c.n, w ); g.r = mix( g.r, 0.95, w ); g.h = mix( g.h, c.h, w );
}
float litter = max( s0.b, sf.r * ( 1.0 - inside ) * 0.9 );
if ( litter > 0.02 ) lay( g, soil( L_LITTER, P ), litter * ( 0.75 + 0.4 * mott ) );
if ( s0.g > 0.02 ) lay( g, soil( L_DIRT, P ), clamp( s0.g + ( mott - 0.5 ) * 0.45, 0.0, 1.0 ) );
if ( s1.r > 0.02 ) {
  Soil c = soil( L_GRAVEL, P );
  c.c *= mix( vec3( 0.74, 0.72, 0.70 ), vec3( 1.12, 1.06, 0.95 ), pale ) * ( 0.82 + 0.36 * q1.r );
  c.c = mix( c.c, c.c * vec3( 0.80, 0.70, 0.58 ), smoothstep( 0.45, 0.72, q1.g ) * 0.6 );
  lay( g, c, clamp( s1.r * 1.25 + ( mott - 0.5 ) * 0.5, 0.0, 1.0 ) );
}
#ifdef L_SAND
if ( s4.r > 0.02 ) {
  float w = clamp( s4.r * 1.1 + ( mott - 0.5 ) * 0.4, 0.0, 1.0 ), deep = smoothstep( 0.6, 0.95, w );
  Soil c = soil( L_SAND, P );
  c.c = mix( uTint[ L_SAND ] * ( 0.86 + 0.2 * q0.b ), c.c, 0.25 + 0.75 * deep ); c.n *= 0.2 + 0.8 * deep; c.h = mix( 0.5, c.h, deep );
  lay( g, c, w );
}
#endif
if ( s0.a > 0.02 ) { Soil c = soil( L_MUD, P ); c.r = mix( 0.72, 0.46, q0.b ); lay( g, c, clamp( s0.a + ( mott - 0.5 ) * 0.3, 0.0, 1.0 ) ); }

float rock = max( s1.a, sf.a * ( 1.0 - inside ) ) + smoothstep( 0.20, 0.34, slope + ( mott - 0.5 ) * 0.12 - damp * 0.16 );
rock = clamp( rock, 0.0, 1.0 );
#ifdef LEDGE
if ( cut ) rock = 0.0;
#endif
vec3 rockN = vec3( 0.0 );
float rockK = 0.0;
if ( rock > 0.02 ) {
#ifdef HD_LITE
  Soil c = soil( L_ROCK, P );
  c.c *= ( 0.8 + 0.4 * q1.r ) * mix( vec3( 1.0 ), vec3( 1.55, 1.42, 1.18 ), pale );
  rockK = clamp( rock * 1.4 - 0.15, 0.0, 1.0 );
  g.c = mix( g.c, c.c, rockK ); g.r = mix( g.r, 0.86, rockK ); g.h = mix( g.h, c.h, rockK );
#else
  vec3 bw = pow( abs( baseN ), vec3( 5.0 ) );
#if defined( HD_SUN ) && HD_SUN == 0
  bw = step( max( bw.x, max( bw.y, bw.z ) ), bw );
#endif
  bw /= bw.x + bw.y + bw.z;
  vec3 dpx = dFdx( vWp ), dpy = dFdy( vWp ), acc = vec3( 0.0 );
  float rh = 0.0;
  if ( bw.x > 0.03 ) { Soil c = soil( L_ROCK, vWp.zy, dpx.zy, dpy.zy ); acc += c.c * bw.x; rockN += vec3( 0.0, c.n.y, c.n.x ) * bw.x; rh += c.h * bw.x; }
  if ( bw.y > 0.03 ) { Soil c = soil( L_ROCK, vWp.xz, dpx.xz, dpy.xz ); acc += c.c * bw.y; rockN += vec3( c.n.x, 0.0, c.n.y ) * bw.y; rh += c.h * bw.y; }
  if ( bw.z > 0.03 ) { Soil c = soil( L_ROCK, vWp.xy, dpx.xy, dpy.xy ); acc += c.c * bw.z; rockN += vec3( c.n.x, c.n.y, 0.0 ) * bw.z; rh += c.h * bw.z; }
  float strata = texture2D( tNoise, vec2( vWp.y / 34.0 + q1.r * 0.05, 0.37 ) ).r;
  acc *= ( 0.72 + 0.56 * strata ) * mix( vec3( 1.0 ), vec3( 1.55, 1.42, 1.18 ), pale );
  Soil c; c.c = acc; c.n = vec2( 0.0 ); c.r = 0.86; c.h = rh;
  rockK = clamp( ( rock * 1.9 - 0.95 + ( rh - g.h ) * 0.5 ) * 2.2 + 0.5, 0.0, 1.0 );
  rockK = mix( rockK, rock, clamp( gFoot * 0.4, 0.0, 1.0 ) );
  g.c = mix( g.c, c.c, rockK ); g.n *= 1.0 - rockK; g.r = mix( g.r, c.r, rockK ); g.h = mix( g.h, rh, rockK );
#endif
}

${look.glsl?.after ?? ''}
#ifdef L_ICE
if ( s4.b > 0.02 ) {
  Soil c = soil( L_ICE, P );
  float w = smoothstep( 0.4, 0.6, s4.b + ( q0.r - 0.5 ) * 0.25 );
  g.c = mix( g.c, c.c, w ); g.n = mix( g.n, c.n * 0.35, w ); g.r = mix( g.r, c.r, w ); g.h = mix( g.h, 0.8, w );
  rockK *= 1.0 - w;
}
#endif
#ifdef L_PAVE
if ( s4.g > 0.02 ) {
  Soil c = soil( L_PAVE, P );
  c.c *= 0.82 + 0.36 * q1.r;
  lay( g, c, clamp( s4.g * 1.3 + ( mott - 0.5 ) * 0.25, 0.0, 1.0 ) );
}
#endif

float paved = 0.0, rut = 0.0, loose = max( smoothstep( 0.5, 0.95, s0.g ) * 0.45, smoothstep( 0.35, 0.8, s1.r ) * 0.7 ) * ( 1.0 - s4.g ) * ( 1.0 - rockK );
float roadCover = 0.0, wheelK = 0.0;
vec2 wheelN = vec2( 0.0 );
vec4 rd = texture2D( tRoad, cuv );
float edge = rd.g * 15.9375 - 4.0;
#ifdef LEDGE
if ( cut ) edge = 12.0;
#endif
if ( inside > 0.5 && edge < 3.5 ) {
  vec2 rp = clamp( ( M + CORE_HALF ) / CORE_CELL, vec2( 0.0 ), vec2( CORE_N - 1.001 ) ), rf = fract( rp );
  ivec2 rb = ivec2( rp );
  vec4 k00 = texelFetch( tRoad, rb, 0 ), k10 = texelFetch( tRoad, rb + ivec2( 1, 0 ), 0 ), k01 = texelFetch( tRoad, rb + ivec2( 0, 1 ), 0 ), k11 = texelFetch( tRoad, rb + ivec2( 1, 1 ), 0 );
  vec4 kb = k10.g < k00.g ? k10 : k00, kc = k11.g < k01.g ? k11 : k01;
  kb = kc.g < kb.g ? kc : kb;
  vec4 kw = vec4( ( 1.0 - rf.x ) * ( 1.0 - rf.y ), rf.x * ( 1.0 - rf.y ), ( 1.0 - rf.x ) * rf.y, rf.x * rf.y ), kl = vec4( k00.r, k10.r, k01.r, k11.r ), ks = step( abs( vec4( k00.b, k10.b, k01.b, k11.b ) - kb.b ), vec4( 0.002 ) ) * step( abs( kl - kb.r ), vec4( CORE_CELL * 0.17 ) );
  kw *= ks;
  vec4 kj = texelFetch( tRoad, clamp( ivec2( rp + ( ( q0.ra - 0.5 ) * 3.5 + ( q1.ra - 0.5 ) * 3.0 ) / CORE_CELL + 0.5 ), ivec2( 0 ), ivec2( int( CORE_N ) - 1 ) ), 0 );
  int both = int( kj.b * 255.0 + 0.5 ) | int( kb.b * 255.0 + 0.5 );
  if ( edge < ( ( both & 1 ) == 0 ? 0.3 : -0.6 ) && kj.b > 0.0 && ( both & 2 ) == 0 && abs( kj.b - kb.b ) > 0.002 ) { kb = kj; kw = vec4( 0.0 ); }
  int cls = int( kb.b * 255.0 + 0.5 ), kind = cls >> 4;
  bool kerb = ( cls & 1 ) != 0, lines = ( cls & 4 ) != 0;
  float lat = ( dot( kw, kl ) / max( dot( kw, vec4( 1.0 ) ), 1e-4 ) * 255.0 - 128.0 ) / 15.9, wob = ( q0.r - 0.5 ) * 1.1 + ( q0.a - 0.5 ) * 0.6;
  vec2 gl = dot( ks, vec4( 1.0 ) ) > 3.5 ? vec2( kl.y + kl.w - kl.x - kl.z, kl.z + kl.w - kl.x - kl.y ) : vec2( 0.0 );
  gl = normalize( gl + 1e-5 ) * sign( lat );
  bool hard = kind >= 13;
  float al = abs( lat ), px = gFoot * 0.7, body = 1.0 - smoothstep( -0.35 - px, 0.35 + px, edge + ( kerb ? 0.0 : wob * ( hard ? 0.45 : 0.9 ) ) );
  float rutA = exp( - sq( ( al - 1.12 ) / 0.36 ) ), detail = 1.0 - smoothstep( 0.25, 1.2, gFoot );
  float middle = 1.0 - smoothstep( 0.25, 0.62, al + wob * 0.35 );
  if ( cls == 0 ) body = 0.0;
  else if ( hard ) {
    Soil v = soil( L_GRAVEL, P ); v.c *= vec3( 0.62, 0.60, 0.57 );
    lay( g, v, body * 0.98 );
    Soil c = soil( L_TARMAC, P );
    float fringe = kerb ? 0.0 : 1.0, patchy = smoothstep( 0.56, 0.60, q1.a ) * 0.35, wear = smoothstep( 0.62, 0.78, q0.b * 0.55 + q1.g * 0.45 + smoothstep( -1.3, 0.0, edge ) * 0.32 * fringe );
    c.c *= ( 1.0 - 0.28 * exp( - sq( ( al - 2.0 ) / 0.7 ) ) ) * ( 1.0 - patchy ) * ( 0.85 + 0.3 * q1.r );
    c.c = mix( c.c, v.c, smoothstep( 0.35, 0.8, q1.b ) * 0.25 );
    if ( kind == 13 ) {
      float joint = 1.0 - smoothstep( 0.03, 0.05 + px, abs( al ) );
      c.c = c.c * vec3( 2.1, 2.04, 1.88 ) * ( 1.0 - 0.5 * joint );
      wear *= 0.35;
    }
    if ( lines ) {
      float paint1 = ( 1.0 - smoothstep( 0.06, 0.08 + px, al ) ) * ( 1.0 - smoothstep( 0.03, 0.5, gFoot ) * 0.6 );
      c.c = mix( c.c, vec3( 0.50, 0.49, 0.44 ), paint1 * smoothstep( 0.42, 0.62, q0.b * 0.6 + q1.a * 0.4 ) * 0.8 );
    }
    float w = body * mix( 1.0, 1.0 - smoothstep( -0.75 - px, -0.45 + px, edge + wob * 0.55 ), fringe ) * ( 1.0 - wear * 0.85 );
    g.c = mix( g.c, c.c, w ); g.n = mix( g.n, c.n, w ); g.r = mix( g.r, 0.80 - 0.10 * rutA, w );
  } else if ( kind == 11 ) {
    Soil c = soil( L_COBBLE, P );
    c.c *= ( 0.7 + 0.5 * q1.r ) * ( 1.0 - 0.3 * smoothstep( 0.55, 0.75, q0.b ) );
    lay( g, c, body * 0.985 );
  } else if ( kind >= 8 ) {
    Soil c = soil( L_GRAVEL, P );
    if ( kind == 9 ) c.c *= vec3( 0.60, 0.55, 0.50 );
    else {
      c.c = mix( c.c * vec3( 0.80, 0.76, 0.69 ), soil( L_DIRT, P ).c * 1.35, 0.25 + 0.35 * rutA );
      c.n += gl * ( al - 1.12 ) * rutA * 0.9 * detail;
    }
    lay( g, c, body * 0.985 * ( kind == 9 ? 1.0 : 1.0 - middle * 0.55 * smoothstep( 0.4, 0.6, mott ) ) );
    if ( kind == 8 ) g.c *= 1.0 - body * rutA * 0.16;
  } else {
    Soil c = soil( L_DIRT, P );
#ifdef L_SAND
    if ( kind == 5 ) c.c *= mix( vec3( 1.0 ), uTint[ L_SAND ] / uTint[ L_DIRT ], 0.45 );
#endif
    c.c *= mix( kind == 5 ? vec3( 1.10 ) : vec3( 1.28, 1.24, 1.16 ), vec3( 0.86 ), rutA * 0.8 );
    c.n += gl * ( al - 1.12 ) * rutA * 1.9 * detail;
    lay( g, c, body * clamp( max( rutA, 0.72 - middle * 0.85 * smoothstep( 0.3, 0.6, mott + 0.12 ) ), 0.0, 1.0 ) * 0.985 );
  }
  if ( hard || kind == 11 ) { loose *= 1.0 - body; paved = body; }
  else if ( cls > 0 ) { rut = body * rutA; loose = mix( loose, 0.62 - 0.55 * rutA, body ); }
  if ( kerb && edge > -0.4 ) {
    float gutter = ( 1.0 - smoothstep( -0.32, -0.02, edge ) ) * smoothstep( -0.4, -0.3, edge ), walk = smoothstep( 0.0 - px, 0.02 + px, edge ) * ( 1.0 - smoothstep( 2.5 - px, 2.6 + px, edge + wob * 0.12 ) );
    g.c *= 1.0 - 0.25 * gutter;
#ifdef L_PAVE
    Soil c = soil( L_PAVE, P );
#else
    Soil c = soil( L_COBBLE, P );
#endif
    c.c *= 0.82 + 0.36 * q1.r;
    float stone = 1.0 - smoothstep( 0.17, 0.19 + px, edge );
    c.c = mix( c.c, vec3( 0.21, 0.205, 0.19 ) * ( 0.8 + 0.4 * q0.g ), stone * 0.85 );
    c.n *= 1.0 - 0.7 * stone;
    g.c = mix( g.c, c.c, walk ); g.n = mix( g.n, c.n, walk ); g.r = mix( g.r, c.r, walk ); g.h = mix( g.h, c.h, walk );
    body = max( body, walk ); paved = max( paved, walk );
  }
  roadCover = body;
  if ( cls != 0 && kind != 9 ) { wheelK = rutA * body; wheelN = gl * ( al - 1.12 ) * rutA * body * detail; }
  rockN *= 1.0 - body; rockK *= 1.0 - body;
}
if ( rd.a > 0.01 && inside > 0.5 ) {
  Soil c = soil( L_DIRT, P );
  float w = clamp( rd.a * 1.35 + ( mott - 0.5 ) * 0.7, 0.0, 1.0 );
  c.c *= mix( 0.95, 0.30, smoothstep( 0.45, 1.0, rd.a + ( q0.r - 0.5 ) * 0.5 ) );
  lay( g, c, smoothstep( 0.12, 0.6, w ) );
}
for ( int k = 0; k < MAX_RUNWAYS; k ++ ) {
  if ( k >= uRunways ) break;
  vec4 at = uRunway[ k ];
  vec3 size = uRunwaySize[ k ];
  vec2 to = P - at.xy, u = vec2( to.x * at.w - to.y * at.z, to.x * at.z + to.y * at.w ), rw = abs( u );
  if ( rw.x > 260.0 || rw.y > size.x + 60.0 ) continue;
  float aa = gFoot * 0.7 + 0.05, strip = ( 1.0 - smoothstep( size.y - aa, size.y + aa, rw.x ) ) * ( 1.0 - smoothstep( size.x - aa, size.x + aa, rw.y ) ), apron = 0.0;
  if ( size.z != 0.0 ) {
    float side = u.x * sign( size.z ), off = abs( size.z );
    vec2 ap = abs( vec2( side - off, rw.y ) ) - vec2( 30.0, 215.0 ), tx = abs( vec2( side - ( size.y + off - 30.0 ) * 0.5, abs( rw.y - 190.0 ) ) ) - vec2( ( off - 30.0 - size.y ) * 0.5 + 8.0, 8.0 );
    apron = 1.0 - smoothstep( - aa, aa, min( max( ap.x, ap.y ), max( tx.x, tx.y ) ) );
  }
  float hard = max( strip, apron ), halo = ( 1.0 - smoothstep( 0.0, 26.0, max( rw.x - size.y, 0.0 ) ) ) * ( 1.0 - smoothstep( 0.0, 40.0, rw.y - size.x ) );
  g.c = mix( g.c, g.c * vec3( 1.12, 1.04, 0.86 ), halo * 0.6 );
  if ( hard <= 0.0 ) continue;
  Soil c = soil( L_TARMAC, P );
  vec2 slab = abs( fract( u / vec2( 7.5, 9.0 ) ) - 0.5 ), id = floor( u / vec2( 7.5, 9.0 ) );
  float joint = smoothstep( 0.488, 0.497, max( slab.x, slab.y ) ) * ( 1.0 - smoothstep( 0.05, 0.4, gFoot ) );
  c.c = mix( c.c, c.c * vec3( 1.9, 1.85, 1.72 ), apron * ( 1.0 - strip ) + strip * 0.35 ) * ( 0.88 + 0.22 * fract( sin( dot( id, vec2( 12.99, 78.23 ) ) ) * 43758.5 ) ) * ( 1.0 - 0.45 * joint ) * ( 0.85 + 0.3 * q1.r );
  c.c *= 1.0 - 0.38 * strip * smoothstep( 0.25, 0.8, q1.b ) * exp( - sq( ( rw.x - 3.2 ) / 3.4 ) ) * smoothstep( size.x - 420.0, size.x - 120.0, rw.y );
  float line = ( 1.0 - smoothstep( 0.45 - aa, 0.45 + aa, rw.x ) ) * step( 0.45, fract( rw.y / 60.0 ) ) * step( rw.y, size.x - 70.0 );
  line = max( line, 1.0 - smoothstep( 0.45, 0.45 + aa, abs( rw.x - size.y + 1.6 ) ) );
  line = max( line, step( size.x - 48.0, rw.y ) * step( rw.y, size.x - 12.0 ) * step( 0.5, fract( rw.x / 3.6 + 0.1 ) ) * step( rw.x, size.y - 3.0 ) * step( 2.0, rw.x ) );
  c.c = mix( c.c, vec3( 0.52, 0.51, 0.47 ), clamp( line, 0.0, 1.0 ) * strip * ( 0.35 + 0.5 * q0.b ) );
  g.c = mix( g.c, c.c, hard ); g.n = mix( g.n, c.n, hard ); g.r = mix( g.r, 0.86, hard );
  rockK *= 1.0 - hard;
  roadCover = max( roadCover, hard );
}

#if !defined( HD_SUN ) || HD_SUN > 0
if ( loose > 0.03 && gDist < 36.0 ) {
  stones( g, P, 0.31, loose * 0.5 * ( 1.0 - smoothstep( 18.0, 36.0, gDist ) ) );
  if ( gDist < 15.0 ) stones( g, P + 7.31, 0.12, loose * 0.8 * ( 1.0 - smoothstep( 7.0, 15.0, gDist ) ) );
}
#endif

float crown = wood * smoothstep( 900.0, 2600.0, gDist + ( 1.0 - inside ) * 1500.0 );
if ( crown > 0.01 ) {
#ifdef HD_LITE
  float clump = q1.g * 0.6 + q0.r * 0.4;
  vec3 leaf = mix( uCrown[ 0 ], uCrown[ 1 ], smoothstep( 0.25, 0.8, clump ) );
  crown *= smoothstep( 0.18, 0.5, wood + ( clump - 0.5 ) * 0.7 );
  g.c = mix( g.c, leaf, crown ); g.r = mix( g.r, 0.95, crown );
  rockK *= 1.0 - crown;
#else
  vec4 c0 = texture2D( tNoise, P / 61.0 ), c2 = texture2D( tNoise, PR.yx / 97.0 ), c1 = texture2D( tNoise, PR / 383.0 );
  float clump = clamp( ( c0.g + c2.r + c1.b - 1.5 ) * 0.62 + 0.5, 0.0, 1.0 );
  vec3 leaf = mix( uCrown[ 0 ], uCrown[ 1 ], smoothstep( 0.25, 0.8, clump ) );
  leaf = mix( leaf, uCrown[ 2 ], smoothstep( 0.4, 0.7, q2.g + smoothstep( 120.0, 420.0, vWp.y ) * 0.4 ) * 0.75 );
  crown *= smoothstep( 0.18, 0.5, wood + ( clump - 0.5 ) * 0.7 );
  g.c = mix( g.c, leaf, crown ); g.r = mix( g.r, 0.95, crown );
  g.n = mix( g.n, ( vec2( c0.r, c0.b ) + vec2( c2.b, c2.g ) - 1.0 ) * 0.9 * ( 1.0 - smoothstep( 4.0, 18.0, gFoot ) ), crown );
  rockK *= 1.0 - crown;
#endif
}
float high = ( 1.0 - inside ) * smoothstep( uSnowLine.x, uSnowLine.y, vWp.y + ( q2.b - 0.5 ) * 420.0 + ( q1.r - 0.5 ) * 160.0 ) * smoothstep( 0.42, 0.16, slope );
g.c = mix( g.c, vec3( 0.72, 0.76, 0.82 ), high );
rockK *= 1.0 - high * 0.8;

float shadeWood = wood * smoothstep( 260.0, 700.0, gDist ) * ( 1.0 - roadCover );
float tAO = open * mix( 1.0, 0.62, shadeWood ) * ( 0.62 + 0.38 * smoothstep( 0.0, 0.55, g.h + 0.18 * smoothstep( 20.0, 120.0, gDist ) ) );
tSun *= mix( 1.0, 0.55, shadeWood * ( 1.0 - crown ) );
float bump = 1.0 - 0.55 * smoothstep( 80.0, 900.0, gDist );
vec3 detailN = normalize( baseN + vec3( g.n.x, 0.0, g.n.y ) * bump * ( 1.0 - rockK ) + rockN * bump * rockK );
float hardG = max( max( rockK, roadCover ), s4.g );
${look.glsl?.cover ?? FALLEN}
if ( airWet > 0.0 ) {
  float up = smoothstep( 0.55, 0.98, baseN.y ), soak = airWet * ( 1.0 - crown * 0.7 );
  g.c *= mix( 1.0, mix( 0.62, 0.72, hardG ), soak );
  g.r = mix( g.r, g.r * mix( 0.80, mix( 0.42, 0.56, max( s4.g, paved ) ), hardG * up ), soak );
}
#ifndef HD_LITE
if ( airPuddles > 0.0 && gDist < 420.0 ) {
  float level = smoothstep( 0.985, 0.9985, baseN.y ), bowl = q1.b * 0.42 + q0.g * 0.33 + ( 1.0 - g.h ) * 0.25;
  bowl += mix( roadCover > 0.5 ? 0.05 : -0.02, -0.07, max( s4.g, paved ) ) + 0.17 * rut;
  float pool = smoothstep( 0.0, 0.09, bowl + airPuddles * 0.21 - 0.70 ) * level * mix( 1.0, 0.3, smoothstep( 15.0, 90.0, gDist ) ) * ( 1.0 - smoothstep( 240.0, 420.0, gDist ) );
  if ( pool > 0.0 ) {
    vec3 still = vec3( 0.0, 1.0, 0.0 );
    if ( airRain > 0.02 && gDist < 45.0 ) {
      vec2 cell = P * 2.6, ic = floor( cell );
      vec3 hh = fract( sin( vec3( dot( ic, vec2( 127.1, 311.7 ) ), dot( ic, vec2( 269.5, 183.3 ) ), dot( ic, vec2( 419.2, 371.9 ) ) ) ) * 43758.5 );
      vec2 rr = cell - ic - 0.3 - 0.4 * hh.xy;
      float tt = fract( airTime * 1.4 + hh.z ), d = length( rr ), ring = sin( ( d - tt * 0.45 ) * 42.0 ) * smoothstep( 0.09, 0.0, abs( d - tt * 0.45 ) ) * ( 1.0 - tt ) * step( hh.x, airRain );
      still.xz += rr / max( d, 1e-3 ) * ring * 0.35 * ( 1.0 - smoothstep( 20.0, 45.0, gDist ) );
    }
    g.c = mix( g.c, g.c * vec3( 0.42, 0.40, 0.36 ), pool ); g.r = mix( g.r, 0.05, pool );
    detailN = normalize( mix( detailN, normalize( still ), pool ) );
    tAO = mix( tAO, open * 0.74, pool );
  }
}
#endif
diffuseColor.rgb = clamp( g.c, 0.0, 0.9 );
`;
export const groundShader = (look: MapLook): { pars: string; main: string } => ({ pars: `${FRAGMENT_PARS}\n${look.glsl?.pars ?? ''}`, main: ground(look) });

export const BAKED_GROUND_PARS = /* glsl */ `
varying vec3 vWp;
uniform sampler2D tNorCore;
uniform sampler2D tNorFar;
uniform sampler2D tBakedMid;
uniform sampler2D tBaked;
uniform sampler2D tBakedFar;
uniform sampler2D tNoise;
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
export const soilDefines = (slots: readonly SoilSlot[]): Record<string, string | number> => ({ SOILS: slots.length, MAX_RUNWAYS, ...Object.fromEntries(slots.map((s, i) => [`L_${s.toUpperCase()}`, i])) });
