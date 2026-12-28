import * as THREE from 'three';

/** Must stay typed arrays: UniformsUtils.clone keeps them by reference, which is how every material shares them. */
export const CSM_VEC4 = 7;
export const csm = new Float32Array(CSM_VEC4 * 4);

export const sunShadowMap: { value: THREE.Texture | null } = { value: null };
export const lightMap: { value: THREE.Texture | null } = { value: null };
export const lightBox = { value: new THREE.Vector4() };
export const lightPlane = { value: 1000 };

const cascadeWalk = (name: string, args: string, call: string) => /* glsl */ `
float ${name}( ${args} vec3 c, vec3 wn ) {
  vec3 ax = uCsm[ 4 ].xyz, ay = uCsm[ 5 ].xyz, az = cross( ax, ay );
  vec3 ln = vec3( dot( wn, ax ), dot( wn, ay ), max( dot( wn, az ), 0.02 ) );
  vec2 slope = clamp( ln.xy / ln.z, vec2( -5.0 ), vec2( 5.0 ) ) * uCsm[ 4 ].w;
  float shade = 1.0, left = 1.0;
  int n = int( uCsm[ 6 ].x );
  for ( int i = 0; i < 4; i ++ ) {
    if ( i >= n || left <= 0.0 ) break;
    vec4 k = uCsm[ i ];
    vec2 q = ( c.xy - k.xy ) * k.z;
    float m = max( abs( q.x ), abs( q.y ) );
    if ( m >= 0.492 ) continue;
    float w = left * ( 1.0 - smoothstep( 0.36, 0.49, m ) );
    vec2 tile = vec2( float( i & 1 ), float( i >> 1 ) );
    float bias = k.w * ( 0.6 * ( abs( slope.x ) + abs( slope.y ) ) + 0.5 * uCsm[ 4 ].w );
    float s = ${call};
    shade -= w * ( 1.0 - s );
    left -= w;
  }
  return shade;
}`;

export const FAR_SUN = /* glsl */ `
    uniform sampler2D hdLightMap;
    uniform vec4 hdLightBox;
    uniform float hdLightPlane;
    float hdFarSun( vec3 wp, vec3 sun ) {
      float s = 1.0;
      if ( hdLightBox.z > 0.0 ) {
        float t = texture2D( hdLightMap, ( wp.xz + sun.xz / max( sun.y, 0.05 ) * ( hdLightPlane - wp.y ) ) * hdLightBox.z ).a;
        s = mix( 0.015 + 0.985 * t, 1.0, smoothstep( hdLightPlane - 100.0, hdLightPlane + 900.0, wp.y ) );
      }
      if ( hdLightBox.w > 0.0 ) {
        vec2 n = wp.xz * hdLightBox.x;
        float inside = 1.0 - smoothstep( 0.47, 0.495, max( abs( n.x ), abs( n.y ) ) );
        #ifdef HD_LITE
        if ( inside > 0.5 ) {
          vec2 a = texture2D( hdLightMap, clamp( n, - 0.499, 0.499 ) + 0.5 ).rg;
          s *= smoothstep( - 1.0, 1.0, ( wp.y - a.x + 0.7 ) / max( a.y, 1.0 ) );
        } else {
          vec2 f = clamp( wp.xz * hdLightBox.y, - 0.499, 0.499 ) + 0.5;
          s *= smoothstep( - 14.0, 14.0, wp.y - texture2D( hdLightMap, f ).b + 6.0 );
        }
        #else
        if ( inside >= 0.999 ) {
          vec2 a = texture2D( hdLightMap, clamp( n, - 0.499, 0.499 ) + 0.5 ).rg;
          s *= smoothstep( - 1.0, 1.0, ( wp.y - a.x + 0.7 ) / max( a.y, 1.0 ) );
        } else if ( inside <= 0.001 ) {
          vec2 f = clamp( wp.xz * hdLightBox.y, - 0.499, 0.499 ) + 0.5;
          s *= smoothstep( - 14.0, 14.0, wp.y - texture2D( hdLightMap, f ).b + 6.0 );
        } else {
          vec2 f = clamp( wp.xz * hdLightBox.y, - 0.499, 0.499 ) + 0.5;
          vec2 a = texture2D( hdLightMap, clamp( n, - 0.499, 0.499 ) + 0.5 ).rg;
          float near = smoothstep( - 1.0, 1.0, ( wp.y - a.x + 0.7 ) / max( a.y, 1.0 ) ), far = smoothstep( - 14.0, 14.0, wp.y - texture2D( hdLightMap, f ).b + 6.0 );
          s *= mix( far, near, inside );
        }
        #endif
      }
      return s;
    }
`;
export const CSM_PARS = /* glsl */ `
#ifdef HD_SUN
  uniform vec4 uCsm[ ${CSM_VEC4} ];
  ${FAR_SUN}
#endif
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  #ifndef HD_SUN
    uniform vec4 uCsm[ ${CSM_VEC4} ];
  #endif
  #ifdef HD_SUN
    uniform highp sampler2DShadow hdSunMap;
    float hdTap( vec2 q, vec2 tile, float z, vec2 slope, float texel ) {
      vec2 p = ( q + 0.5 + tile ) / uCsm[ 6 ].w;
      vec2 b = floor( p + 0.5 ), st = p + 0.5 - b;
      b -= 0.5;
      vec2 inv = uCsm[ 6 ].yz * uCsm[ 6 ].w;
      #if HD_SUN > 1
        vec2 w0 = 4.0 - 3.0 * st, w2 = 1.0 + 3.0 * st;
        vec2 o0 = ( 3.0 - 2.0 * st ) / w0 - 2.0, o1 = ( 3.0 + st ) / 7.0, o2 = st / w2 + 2.0;
        float s = 0.0;
        #define HT( ox, oy, w ) { vec2 u = b + vec2( ox, oy ); s += ( w ) * textureLod( hdSunMap, vec3( u * inv, z + dot( u - p, slope ) * texel ), 0.0 ); }
        HT( o0.x, o0.y, w0.x * w0.y ) HT( o1.x, o0.y, 7.0 * w0.y ) HT( o2.x, o0.y, w2.x * w0.y )
        HT( o0.x, o1.y, w0.x * 7.0 ) HT( o1.x, o1.y, 49.0 ) HT( o2.x, o1.y, w2.x * 7.0 )
        HT( o0.x, o2.y, w0.x * w2.y ) HT( o1.x, o2.y, 7.0 * w2.y ) HT( o2.x, o2.y, w2.x * w2.y )
        return s / 144.0;
      #elif HD_SUN == 1
        vec2 w0 = 3.0 - 2.0 * st, w1 = 1.0 + 2.0 * st;
        vec2 o0 = ( 2.0 - st ) / w0 - 1.0, o1 = st / w1 + 1.0;
        float s = 0.0;
        #define HT( ox, oy, w ) { vec2 u = b + vec2( ox, oy ); s += ( w ) * textureLod( hdSunMap, vec3( u * inv, z + dot( u - p, slope ) * texel ), 0.0 ); }
        HT( o0.x, o0.y, w0.x * w0.y ) HT( o1.x, o0.y, w1.x * w0.y ) HT( o0.x, o1.y, w0.x * w1.y ) HT( o1.x, o1.y, w1.x * w1.y )
        return s / 16.0;
      #else
        return textureLod( hdSunMap, vec3( p * inv, z ), 0.0 );
      #endif
    }
    #if defined( HD_LITE ) && HD_SUN == 0
      /** For two cascades side by side: one tap in the nearer that holds the point. */
      float hdCascades( vec3 c, vec3 wn ) {
        vec3 az = cross( uCsm[ 4 ].xyz, uCsm[ 5 ].xyz );
        vec4 k = uCsm[ 0 ];
        vec2 q = ( c.xy - k.xy ) * k.z;
        float x = 0.0;
        if ( max( abs( q.x ), abs( q.y ) ) > 0.49 ) {
          k = uCsm[ 1 ];
          q = ( c.xy - k.xy ) * k.z;
          x = 1.0;
          if ( max( abs( q.x ), abs( q.y ) ) > 0.49 ) return 1.0;
        }
        float up = max( dot( wn, az ), 0.1 ), bias = k.w * uCsm[ 4 ].w * ( 0.5 + 0.85 * sqrt( max( 1.0 - up * up, 0.0 ) ) / up );
        return textureLod( hdSunMap, vec3( ( q + vec2( 0.5 + x, 0.5 ) ) * uCsm[ 6 ].yz, c.z - bias ), 0.0 );
      }
    #else
      ${cascadeWalk('hdCascades', '', 'hdTap( q, tile, c.z - bias, slope, k.w )')}
    #endif
    float hdSunShadow( vec3 c, vec3 wn, vec3 wp, vec3 sun ) {
      return hdCascades( c, wn ) * hdFarSun( wp, sun );
    }
  #endif
#endif`;
export const CSM_LEGACY = /* glsl */ `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  float hdPacked( sampler2D map, vec2 q, vec2 tile, float z ) {
    vec2 inv = uCsm[ 6 ].yz * uCsm[ 6 ].w, p = ( q + 0.5 + tile ) / uCsm[ 6 ].w - 0.5, f = fract( p );
    vec2 a = ( floor( p ) + 0.5 ) * inv, b = a + inv;
    return mix( mix( texture2DCompare( map, a, z ), texture2DCompare( map, vec2( b.x, a.y ), z ), f.x ),
      mix( texture2DCompare( map, vec2( a.x, b.y ), z ), texture2DCompare( map, b, z ), f.x ), f.y );
  }
  ${cascadeWalk('hdCascadesPacked', 'sampler2D map,', 'hdPacked( map, q, tile, c.z - bias )')}
#endif`;
