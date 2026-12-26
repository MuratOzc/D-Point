import type * as THREE from 'three';

export const OPEN_SLICES = 56, OPEN_COLS = 8;
export const openBox = new Float32Array(16);
export const openMap: { value: THREE.Texture | null } = { value: null };
const BOUNCE = 0.1;
export const OPEN_GLSL = /* glsl */ `
#ifndef HD_OPEN
#define HD_OPEN
uniform sampler2D hdOpenMap;
uniform vec4 uOpen[ 4 ];
vec4 hdOpenCell( vec2 c, float layer, float n ) {
  return textureLod( hdOpenMap, ( vec2( mod( layer, ${OPEN_COLS}.0 ), floor( layer / ${OPEN_COLS}.0 ) ) + ( mod( c, n ) + 1.0 ) / ( n + 2.0 ) ) / vec2( ${OPEN_COLS}.0, ${OPEN_SLICES / OPEN_COLS}.0 ), 0.0 );
}
float hdOpenBox( vec4 a, vec4 b, vec3 p, float left, inout vec4 sum ) {
  float h = ( p.y - a.z ) * b.x;
  vec2 d = abs( p.xz - a.xy ) * a.w / b.w;
  float k = left * ( 1.0 - smoothstep( 0.34, 0.48, max( d.x, d.y ) ) ) * smoothstep( 0.0, 1.5, h ) * ( 1.0 - smoothstep( b.z - 1.5, b.z, h ) );
  if ( k <= 0.0 ) return left;
  h = clamp( h - 0.5, 0.0, b.z - 1.001 );
  vec4 t = mix( hdOpenCell( p.xz * a.w, b.y + floor( h ), b.w ), hdOpenCell( p.xz * a.w, b.y + floor( h ) + 1.0, b.w ), fract( h ) );
  sum += k * vec4( t.r * t.r, t.gb * 2.0 - 1.0, t.a );
  return left - k;
}
#ifdef HD_LITE
vec4 hdOpenAt( vec3 p, vec3 off ) {
  vec4 a = uOpen[ 0 ], b = uOpen[ 1 ];
  p += off / a.w;
  float h = ( p.y - a.z ) * b.x;
  vec2 d = abs( p.xz - a.xy ) * a.w / b.w;
  if ( max( d.x, d.y ) > 0.46 || h < 0.0 || h >= b.z ) return vec4( 1.0, 0.0, 0.0, 1.0 );
  vec4 t = hdOpenCell( p.xz * a.w, b.y + floor( h ), b.w );
  return vec4( t.r * t.r, t.gb * 2.0 - 1.0, t.a );
}
#else
vec4 hdOpenAt( vec3 p, vec3 off ) {
  vec4 sum = vec4( 0.0 );
  float left = 1.0;
  if ( uOpen[ 1 ].z > 0.0 ) left = hdOpenBox( uOpen[ 0 ], uOpen[ 1 ], p + off / uOpen[ 0 ].w, left, sum );
  if ( left > 0.0 && uOpen[ 3 ].z > 0.0 ) left = hdOpenBox( uOpen[ 2 ], uOpen[ 3 ], p + off / uOpen[ 2 ].w, left, sum );
  return sum + left * vec4( 1.0, 0.0, 0.0, 1.0 );
}
#endif
float hdDay( vec3 p, vec3 off ) { return mix( ${BOUNCE}, 1.0, hdOpenAt( p, off ).x ); }
#endif`;

/** Must come before the first chunk that reads `airWet`, `airCover` or skylight. */
export const OPEN_HERE = /* glsl */ `
#if defined( HD_SUN ) && defined( USE_FOG ) && !defined( HD_LITE )
  if ( uOpen[ 1 ].z > 0.0 || uOpen[ 3 ].z > 0.0 ) {
    vec3 flat_ = cross( dFdx( vFogRel ), dFdy( vFogRel ) );
    hdOpen = hdOpenAt( vFogRel + cameraPosition, flat_ / max( length( flat_ ), 1e-12 ) - 0.5 * normalize( vFogRel ) );
  }
#endif`;
export const OPEN_LIGHT = /* glsl */ `
#if defined( HD_SUN ) && defined( USE_FOG ) && defined( RE_IndirectDiffuse ) && !defined( HD_LITE )
  if ( hdOpen.x < 1.0 ) {
    vec3 side = mat3( viewMatrix ) * vec3( hdOpen.y, 0.0, hdOpen.z );
    float all = hdOpen.x * ( 1.0 + 0.7 * dot( geometryNormal, side ) );
    irradiance = irradiance * all + mix( vec3( dot( airSky, vec3( 0.22, 0.71, 0.07 ) ) ), airSky, 0.3 ) * vec3( 1.06, 1.0, 0.92 ) * ( PI * ${BOUNCE} * ( 1.0 - hdOpen.x ) );
    iblIrradiance *= all;
    #ifdef RE_IndirectSpecular
      radiance *= hdOpen.x * ( 1.0 + dot( reflect( - geometryViewDir, geometryNormal ), side ) );
      clearcoatRadiance *= hdOpen.x;
    #endif
  }
#endif`;
