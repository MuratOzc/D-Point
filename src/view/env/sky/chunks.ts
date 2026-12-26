import * as THREE from 'three';
import { AIR_GLSL, atmo } from '../air.ts';

/** Must stay typed arrays: UniformsUtils.clone keeps them by reference, which is how every material shares them. */
export const CSM_VEC4 = 7;
export const csm = new Float32Array(CSM_VEC4 * 4);

export const sunShadowMap: { value: THREE.Texture | null } = { value: null };
export const lightMap: { value: THREE.Texture | null } = { value: null };
export const lightBox = { value: new THREE.Vector4() };
export const lightPlane = { value: 1000 };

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

const FOG_PARS_VERTEX = /* glsl */ `
#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vFogRel;
  #ifdef HD_LITE
    varying vec3 vFogLeft, vFogGlow;
    ${AIR_GLSL}
  #endif
#endif`;
const FOG_VERTEX = /* glsl */ `
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogRel = mvPosition.xyz * mat3( viewMatrix );
  #ifdef HD_LITE
    vFogLeft = exp( - hdDepth( vFogRel, cameraPosition.y ) );
    vFogGlow = hdInscatter( normalize( vFogRel ) ) * ( 1.0 - vFogLeft );
  #endif
#endif`;
const FOG_PARS_FRAGMENT = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying vec3 vFogRel;
  #ifdef HD_LITE
    varying vec3 vFogLeft, vFogGlow;
  #endif
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
  ${AIR_GLSL}
  #ifdef HD_SUN
    ${OPEN_GLSL}
    vec4 hdOpen = vec4( 1.0, 0.0, 0.0, 1.0 );
    #undef airWet
    #undef airPuddles
    #undef airCover
    #undef airRain
    #define airWet ( uAtmo[ 8 ].x * hdOpen.w )
    #define airPuddles ( uAtmo[ 8 ].y * hdOpen.w )
    #define airCover ( uAtmo[ 8 ].z * hdOpen.w )
    #define airRain ( uAtmo[ 8 ].w * hdOpen.w )
  #endif
#endif`;
/** Must come before the first chunk that reads `airWet`, `airCover` or skylight. */
const OPEN_HERE = /* glsl */ `
#if defined( HD_SUN ) && defined( USE_FOG ) && !defined( HD_LITE )
  if ( uOpen[ 1 ].z > 0.0 || uOpen[ 3 ].z > 0.0 ) {
    vec3 flat_ = cross( dFdx( vFogRel ), dFdy( vFogRel ) );
    hdOpen = hdOpenAt( vFogRel + cameraPosition, flat_ / max( length( flat_ ), 1e-12 ) - 0.5 * normalize( vFogRel ) );
  }
#endif`;
const OPEN_LIGHT = /* glsl */ `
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
const FOG_FRAGMENT = /* glsl */ `
#ifdef USE_FOG
  if ( uAtmo[0].y > 0.0 ) {
    #ifdef FOG_ADDITIVE
      gl_FragColor.rgb *= exp( - hdDepth( vFogRel, cameraPosition.y ) );
    #else
      #ifdef PREMULTIPLIED_ALPHA
        vec3 fogT = exp( - hdDepth( vFogRel, cameraPosition.y ) );
        gl_FragColor.rgb = gl_FragColor.rgb * fogT + hdInscatter( normalize( vFogRel ) ) * ( 1.0 - fogT ) * gl_FragColor.a;
      #elif defined( HD_LITE )
        gl_FragColor.rgb = gl_FragColor.rgb * vFogLeft + vFogGlow;
      #else
        gl_FragColor.rgb = hdFog( gl_FragColor.rgb, vFogRel, cameraPosition.y );
      #endif
    #endif
  } else {
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
    #else
      float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
    #endif
    #ifdef FOG_ADDITIVE
      gl_FragColor.rgb *= 1.0 - fogFactor;
    #else
      gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
    #endif
  }
#endif`;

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
const CSM_PARS = /* glsl */ `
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
        #define HT( ox, oy, w ) { vec2 u = b + vec2( ox, oy ); s += ( w ) * texture( hdSunMap, vec3( u * inv, z + dot( u - p, slope ) * texel ) ); }
        HT( o0.x, o0.y, w0.x * w0.y ) HT( o1.x, o0.y, 7.0 * w0.y ) HT( o2.x, o0.y, w2.x * w0.y )
        HT( o0.x, o1.y, w0.x * 7.0 ) HT( o1.x, o1.y, 49.0 ) HT( o2.x, o1.y, w2.x * 7.0 )
        HT( o0.x, o2.y, w0.x * w2.y ) HT( o1.x, o2.y, 7.0 * w2.y ) HT( o2.x, o2.y, w2.x * w2.y )
        return s / 144.0;
      #elif HD_SUN == 1
        vec2 w0 = 3.0 - 2.0 * st, w1 = 1.0 + 2.0 * st;
        vec2 o0 = ( 2.0 - st ) / w0 - 1.0, o1 = st / w1 + 1.0;
        float s = 0.0;
        #define HT( ox, oy, w ) { vec2 u = b + vec2( ox, oy ); s += ( w ) * texture( hdSunMap, vec3( u * inv, z + dot( u - p, slope ) * texel ) ); }
        HT( o0.x, o0.y, w0.x * w0.y ) HT( o1.x, o0.y, w1.x * w0.y ) HT( o0.x, o1.y, w0.x * w1.y ) HT( o1.x, o1.y, w1.x * w1.y )
        return s / 16.0;
      #else
        return texture( hdSunMap, vec3( p * inv, z ) );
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
        return texture( hdSunMap, vec3( ( q + vec2( 0.5 + x, 0.5 ) ) * uCsm[ 6 ].yz, c.z - bias ) );
      }
    #else
      ${cascadeWalk('hdCascades', '', 'hdTap( q, tile, c.z - bias, slope, k.w )')}
    #endif
    float hdSunShadow( vec3 c, vec3 wn, vec3 wp, vec3 sun ) {
      return hdCascades( c, wn ) * hdFarSun( wp, sun );
    }
  #endif
#endif`;
const CSM_LEGACY = /* glsl */ `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  float hdPacked( sampler2D map, vec2 q, vec2 tile, float z ) {
    vec2 inv = uCsm[ 6 ].yz * uCsm[ 6 ].w, p = ( q + 0.5 + tile ) / uCsm[ 6 ].w - 0.5, f = fract( p );
    vec2 a = ( floor( p ) + 0.5 ) * inv, b = a + inv;
    return mix( mix( texture2DCompare( map, a, z ), texture2DCompare( map, vec2( b.x, a.y ), z ), f.x ),
      mix( texture2DCompare( map, vec2( a.x, b.y ), z ), texture2DCompare( map, b, z ), f.x ), f.y );
  }
  ${cascadeWalk('hdCascadesPacked', 'sampler2D map,', 'hdPacked( map, q, tile, c.z - bias )')}
#endif`;

const WET = /* glsl */ `
#if defined( HD_WET ) && defined( USE_FOG )
{
  float wet = airWet;
  if ( wet > 0.003 ) {
    vec3 wp = vFogRel + cameraPosition, gn = inverseTransformDirection( nonPerturbedNormal, viewMatrix );
    float up = smoothstep( 0.2, 0.95, gn.y );
    diffuseColor.rgb *= mix( 1.0, 0.56, wet * ( 1.0 - metalnessFactor ) );
    roughnessFactor = mix( roughnessFactor, max( roughnessFactor * mix( 0.72, 0.62, up ), 0.16 ), wet );
    #ifdef HD_PUDDLES
      vec2 pq = wp.xz * 0.16;
      float puddle = smoothstep( 0.60, 0.72, hdNoise( pq ) * 0.65 + hdNoise( pq * 3.1 + 7.0 ) * 0.35 ) * smoothstep( 0.992, 0.9993, gn.y ) * airPuddles;
      float near = 1.0 - smoothstep( 25.0, 60.0, length( vFogRel ) );
      vec3 fn = gn;
      if ( near * puddle > 0.0 ) {
        vec2 rp = wp.xz * 3.0, cell = floor( rp );
        vec3 h = hdHash3( cell );
        float t = fract( uAtmo[ 6 ].x * 1.4 + h.z ), r = length( rp - cell - 0.3 - 0.4 * h.xy );
        float ring = step( h.x, airRain * 1.4 ) * sin( ( r - t * 0.45 ) * 42.0 ) * smoothstep( 0.09, 0.0, abs( r - t * 0.45 ) ) * ( 1.0 - t );
        fn.xz += normalize( rp - cell - 0.3 - 0.4 * h.xy + 1e-4 ) * ring * 0.35 * near;
      }
      diffuseColor.rgb *= mix( 1.0, 0.45, puddle );
      roughnessFactor = mix( roughnessFactor, 0.06, puddle );
      normal = normalize( mix( normal, ( viewMatrix * vec4( normalize( fn ), 0.0 ) ).xyz, puddle ) );
    #endif
  }
}
#endif
#if defined( HD_SNOW ) && defined( USE_FOG )
#ifndef HD_BARE
#define HD_BARE 0.0
#endif
if ( airCover > 0.003 ) {
  vec3 wp = vFogRel + cameraPosition, gn = inverseTransformDirection( nonPerturbedNormal, viewMatrix ), sn = inverseTransformDirection( normal, viewMatrix );
  #ifdef HD_LITE
  float lie = smoothstep( 0.36, 0.72, sn.y * 0.55 + gn.y * 0.45 + ( airCover - 1.0 ) * 0.32 ) * smoothstep( 0.0, 0.3, airCover ) * ( 1.0 - HD_BARE );
  #else
  float grain = hdValue( wp.xz * 2.3 + wp.y ) * 0.6 + hdValue( wp.xz * 9.1 - wp.y * 3.0 ) * 0.4;
  float lie = smoothstep( 0.42, 0.72, sn.y * 0.55 + gn.y * 0.45 + ( grain - 0.5 ) * 0.34 + ( airCover - 1.0 ) * 0.32 ) * smoothstep( 0.0, 0.3, airCover ) * ( 1.0 - HD_BARE );
  #endif
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.70, 0.74, 0.80 ), lie );
  roughnessFactor = mix( roughnessFactor, 0.82, lie );
  metalnessFactor *= 1.0 - lie;
  #ifndef HD_LITE
  normal = normalize( mix( normal, nonPerturbedNormal, lie * 0.7 ) );
  #endif
}
#endif
`;
const WET_PARS = /* glsl */ `
#ifdef HD_SNOW
  float hdValue( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); vec4 h = fract( sin( vec4( 0.0, 1.0, 57.0, 58.0 ) + dot( i, vec2( 1.0, 57.0 ) ) ) * 43758.5453 );
    return mix( mix( h.x, h.y, f.x ), mix( h.z, h.w, f.x ), f.y ); }
#endif
#ifdef HD_PUDDLES
  vec3 hdHash3( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * vec3( 0.1031, 0.1030, 0.0973 ) ); q += dot( q, q.yxz + 33.33 ); return fract( ( q.xxy + q.yzz ) * q.zyx ); }
  float hdNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( hdHash3( i ).x, hdHash3( i + vec2( 1, 0 ) ).x, f.x ), mix( hdHash3( i + vec2( 0, 1 ) ).x, hdHash3( i + 1.0 ).x, f.x ), f.y ); }
#endif`;

const LITE = /* glsl */ `
#ifdef HD_LITE
  void RE_Direct_Lite( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
    vec3 light = saturate( dot( geometryNormal, directLight.direction ) ) * RECIPROCAL_PI * directLight.color;
    reflectedLight.directDiffuse += light * material.diffuseColor;
    if ( material.roughness > 0.8 ) return;
    vec3 h = normalize( directLight.direction + geometryViewDir );
    float a = material.roughness * material.roughness, nh = saturate( dot( geometryNormal, h ) ), lh = saturate( dot( directLight.direction, h ) ), d = nh * nh * ( a * a - 1.0 ) + 1.00001;
    reflectedLight.directSpecular += light * material.specularColor * ( a * a / ( d * d * max( 0.1, lh * lh ) * ( a * 4.0 + 2.0 ) ) );
  }
  void RE_IndirectSpecular_Lite( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
    vec2 k = DFGApprox( geometryNormal, geometryViewDir, material.roughness );
    reflectedLight.indirectSpecular += radiance * ( material.specularColor * k.x + k.y );
    reflectedLight.indirectDiffuse += irradiance * RECIPROCAL_PI * material.diffuseColor;
  }
  #define RE_Direct_Physical RE_Direct_Lite
  #undef RE_IndirectSpecular
  #define RE_IndirectSpecular RE_IndirectSpecular_Lite
#endif`;

const swap = (src: string, from: string, to: string) => {
  if (!src.includes(from)) throw new Error(`three.js shader chunk changed: ${from.slice(0, 60)}`);
  return src.replace(from, to);
};

let installed = false;
/** Must run before any material compiles. */
export function installChunks(): void {
  if (installed) return;
  installed = true;
  const c = THREE.ShaderChunk as unknown as Record<string, string>;
  c.fog_pars_vertex = FOG_PARS_VERTEX;
  c.fog_vertex = FOG_VERTEX;
  c.fog_pars_fragment = FOG_PARS_FRAGMENT;
  c.fog_fragment = FOG_FRAGMENT;
  c.shadowmap_pars_fragment = swap(
    `${CSM_PARS}\n${c.shadowmap_pars_fragment}`,
    'float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {',
    `${CSM_LEGACY}
	float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
		#if NUM_DIR_LIGHT_SHADOWS > 0
		if ( shadowRadius < 0.0 ) return hdCascadesPacked( shadowMap, shadowCoord.xyz, cross( uCsm[ 4 ].xyz, uCsm[ 5 ].xyz ) );
		#endif`,
  );
  const call = 'getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] )';
  const line = `directLight.color *= ( directLight.visible && receiveShadow ) ? ${call} : 1.0;`;
  c.lights_fragment_begin = swap(c.lights_fragment_begin, line, `
		#if defined( HD_SUN ) && defined( USE_FOG )
			#ifdef HD_BACKLIT
				if ( receiveShadow ) directLight.color *= hdSunShadow( vDirectionalShadowCoord[ i ].xyz, inverseTransformDirection( nonPerturbedNormal, viewMatrix ), vFogRel + cameraPosition, cross( uCsm[ 4 ].xyz, uCsm[ 5 ].xyz ) );
			#else
				if ( receiveShadow && dot( geometryNormal, directLight.direction ) > 0.0 ) directLight.color *= hdSunShadow( vDirectionalShadowCoord[ i ].xyz, inverseTransformDirection( nonPerturbedNormal, viewMatrix ), vFogRel + cameraPosition, cross( uCsm[ 4 ].xyz, uCsm[ 5 ].xyz ) );
			#endif
		#else
			${line}
		#endif`);
  c.lights_fragment_begin = swap(c.lights_fragment_begin, 'getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
		#if defined( HD_SUN ) && defined( USE_FOG ) && ( !defined( USE_SHADOWMAP ) || NUM_DIR_LIGHT_SHADOWS == 0 )
			#ifdef HD_BACKLIT
				directLight.color *= hdFarSun( vFogRel + cameraPosition, airSunDir );
			#else
				if ( dot( geometryNormal, directLight.direction ) > 0.0 ) directLight.color *= hdFarSun( vFogRel + cameraPosition, airSunDir );
			#endif
		#endif`);
  const lamp = 'getPointLightInfo( pointLight, geometryPosition, directLight );', [sun, lamps] = c.lights_fragment_begin.split(lamp) as [string, string];
  c.lights_fragment_begin = `${sun}${lamp}${swap(lamps, 'RE_Direct( directLight,', 'if ( directLight.visible ) RE_Direct( directLight,')}`;
  c.lights_fragment_maps = swap(c.lights_fragment_maps, 'iblIrradiance += getIBLIrradiance( geometryNormal );', `
		#ifdef USE_FOG
			if ( uAtmo[ 0 ].y == 0.0 ) iblIrradiance += getIBLIrradiance( geometryNormal );
		#else
			iblIrradiance += getIBLIrradiance( geometryNormal );
		#endif`);
  c.lights_fragment_maps = swap(c.lights_fragment_maps, 'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', `
		#if defined( HD_LITE ) && defined( USE_FOG )
			radiance += airSky * RECIPROCAL_PI * envMapIntensity * mix( 0.3, 1.1, smoothstep( - 0.3, 0.5, dot( reflect( - geometryViewDir, geometryNormal ), viewMatrix[ 1 ].xyz ) ) );
		#else
			radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
		#endif`);
  c.lights_fragment_maps += OPEN_LIGHT;
  c.clipping_planes_fragment += OPEN_HERE;
  c.lights_physical_fragment = `${WET}\n${c.lights_physical_fragment}`;
  c.lights_physical_pars_fragment = `${WET_PARS}\n${c.lights_physical_pars_fragment}\n${LITE}`;

  (THREE.UniformsLib.fog as Record<string, THREE.IUniform>).uAtmo = { value: atmo };
  (THREE.UniformsLib.lights as Record<string, THREE.IUniform>).uCsm = { value: csm };
  for (const s of Object.values(THREE.ShaderLib)) {
    const u = s.uniforms as Record<string, THREE.IUniform>;
    if (u.fogColor) u.uAtmo = { value: atmo };
    if (u.directionalLights) u.uCsm = { value: csm };
  }
}

const patched = new WeakSet<THREE.Material>();
export function adoptMaterial(m: THREE.Material, taps: number, snow: boolean, lite: boolean): void {
  const lit = (m as THREE.MeshStandardMaterial).isMeshStandardMaterial || (m as THREE.MeshLambertMaterial).isMeshLambertMaterial
    || (m as THREE.MeshPhongMaterial).isMeshPhongMaterial || (m as THREE.MeshToonMaterial).isMeshToonMaterial || (m as THREE.ShaderMaterial).lights === true;
  const d = (m.defines ??= {}) as Record<string, unknown>;
  const want: Record<string, unknown> = {};
  if (m.blending === THREE.AdditiveBlending || 'FOG_ADDITIVE' in d) want.FOG_ADDITIVE = d.FOG_ADDITIVE ?? '';
  if (lit) {
    want.HD_SUN = taps;
    if (lite) want.HD_LITE = '';
    if (!m.userData.dry) want.HD_WET = '';
    if (snow && !m.userData.dry) want.HD_SNOW = '';
    if (m.userData.puddles && !lite) want.HD_PUDDLES = '';
    if (m.userData.backlit) want.HD_BACKLIT = '';
  }
  let dirty = false;
  for (const k of ['FOG_ADDITIVE', 'HD_SUN', 'HD_LITE', 'HD_WET', 'HD_SNOW', 'HD_PUDDLES', 'HD_BACKLIT']) {
    if (d[k] === want[k]) continue;
    dirty = true;
    if (k in want) d[k] = want[k]; else delete d[k];
  }
  if (lit && !patched.has(m)) {
    patched.add(m);
    dirty = true;
    const compile = m.onBeforeCompile, key = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey : null;
    m.onBeforeCompile = (s, r) => {
      compile.call(m, s, r);
      Object.assign(s.uniforms, { hdSunMap: sunShadowMap, hdLightMap: lightMap, hdLightBox: lightBox, hdLightPlane: lightPlane, hdOpenMap: openMap, uOpen: { value: openBox } });
    };
    m.customProgramCacheKey = () => `${key ? key.call(m) : compile.toString()}|hd`;
  }
  if (dirty) m.needsUpdate = true;
}
