import { QUILT_GLSL, wayList } from '../../gpu/quilt.ts';
import type { Soils } from './textures.ts';

export const MAX_RUNWAYS = 4;
export const soilDefines = ({ slots, specs }: Soils): Record<string, string | number> => ({ SOILS: slots.length, SOIL_WAYS: wayList(specs.map((s) => s.way)), SOIL_JOINTS: `vec3[ ${specs.length} ]( ${specs.map((s) => `vec3( ${(s.joints ?? [1, 1, 1]).map((v) => v.toFixed(4)).join(', ')} )`).join(', ')} )`, MAX_RUNWAYS, ...Object.fromEntries(slots.map((s, i) => [`L_${s.toUpperCase()}`, i])) });

export const SOIL_PARS = /* glsl */ `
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
${QUILT_GLSL}
const int WAY[ SOILS ] = SOIL_WAYS;
const vec3 JOINTS[ SOILS ] = SOIL_JOINTS;
float gDist, gFoot;
vec2 gDx, gDy;
vec4 gPiece;
#ifndef HD_LITE
Quilt gNear;
#endif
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
  vec2 near = p * k, far = rot( p, A ) * f + 0.37, ndx = dx * k, ndy = dy * k, fdx = rot( dx, A ) * f, fdy = rot( dy, A ) * f;
  if ( WAY[ l ] == 5 ) near.x += quiltCourse( near.y, JOINTS[ l ] );
#ifdef HD_LITE
  vec4 one = quilted( tAlb, float( l ), gPiece, WAY[ l ] == 4 ? 3 : WAY[ l ], near, ndx, ndy );
  return Soil( uTint[ l ] * mix( vec3( 1.0 ), one.rgb * 4.0, g.w ) * ( 0.72 + 0.56 * smoothstep( 0.05, 0.75, one.a ) ), vec2( 0.0 ), clamp( g.z + ( 0.5 - one.a ) * 0.16, 0.05, 1.0 ), one.a );
#else
  vec4 n = vec4( 0.5 ), m = vec4( 0.5 ), a, b;
  float fl = float( l == L_FURROW ? L_DIRT : l );
#if defined( HD_SUN ) && HD_SUN == 0
  a = quilted( tAlb, tNrm, float( l ), gNear, WAY[ l ], near, ndx, ndy, n );
  if ( gDist >= 70.0 ) n = vec4( 0.5 );
  b = quilted( tAlb, fl, gPiece, 4, far, fdx, fdy );
#else
  a = quilted( tAlb, tNrm, float( l ), gNear, WAY[ l ], near, ndx, ndy, n );
  b = quilted( tAlb, tNrm, fl, gPiece, 4, far, fdx, fdy, m );
#endif
  float mid = smoothstep( 6.0, 60.0, gDist );
  Soil s;
  s.c = uTint[ l ] * mix( vec3( 1.0 ), a.rgb * 4.0, g.w ) * mix( vec3( 1.0 ), b.rgb * 4.0, ( 0.35 + 0.4 * mid ) * g.w );
  s.h = mix( a.a, b.a, 0.3 + 0.3 * mid );
  vec2 dn = ( n.ag * 2.0 - 1.0 ) * g.y, dm = ( m.ag * 2.0 - 1.0 ) * g.y;
  s.n = dn + rot( dm, vec2( A.x, - A.y ) ) * ( 0.35 + 0.5 * mid );
  s.r = clamp( g.z + ( 0.5 - s.h ) * 0.16, 0.05, 1.0 );
  s.c *= 0.72 + 0.56 * smoothstep( 0.05, 0.75, s.h );
  return s;
#endif
}
void cutGround( vec2 p, vec2 wave ) {
#ifdef HD_LITE
  gPiece = quiltPiece( p + wave * 2.4, 3.1 );
#else
  gNear = quilt( p + wave * 2.4, 3.1, 0.16 );
  gPiece = quiltPiece( p + wave * 9.0 + 5.0, 17.0 );
#endif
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
