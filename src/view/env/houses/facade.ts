import type * as THREE from 'three';
import { GRAIN_GLSL } from '../../gpu/grain.ts';
import { QUILT_GLSL, wayList } from '../../gpu/quilt.ts';
import { after } from '../patch.ts';
import { LAYER_NAMES, LAYER_WAYS } from './surfaces.ts';

export const VARY = 'varying vec3 vSuv; varying vec4 vSd; varying vec3 vSc; varying vec3 vOp; varying vec3 vOn; varying vec3 vWn; varying vec4 vRo;\n#ifndef HD_LITE\nvarying vec3 vWp;\n#endif';
const FRAG_PARS = /* glsl */`
#define HD_BARE step( vSuv.z, - 0.5 )
uniform highp sampler2DArray tSur, tSurN;
uniform float uSize[ ${LAYER_NAMES.length} ], uAt[ ${LAYER_NAMES.length} ];
uniform vec3 uEye;
${GRAIN_GLSL}
${QUILT_GLSL}
const int WAY[ ${LAYER_NAMES.length} ] = ${wayList(LAYER_WAYS)};
struct Sur { vec4 c; vec4 n; vec3 w; };
vec2 seams( vec2 p ) { return p + 0.13 * sin( p.yx * 5.3 ); }
#ifdef HD_LITE
Sur plain( vec2 uv, float l ) { return Sur( texture( tSur, vec3( uv / uSize[ int( l ) ], uAt[ int( l ) ] ) ), vec4( 0.5, 0.5, 0.86, 1.0 ), vec3( 0.0 ) ); }
Sur flat3( float l, vec2 uv ) {
  int i = int( l );
  vec2 p = uv / uSize[ i ];
  return Sur( quilted( tSur, uAt[ i ], quiltPiece( seams( p ), 0.85 ), WAY[ i ], p, dFdx( p ), dFdy( p ) ), vec4( 0.5, 0.5, 0.86, 1.0 ), vec3( 0.0 ) );
}
Sur tri3( float l, vec3 p, vec3 n ) { vec3 a = abs( n ); return plain( a.y > max( a.x, a.z ) ? p.xz : a.x > a.z ? p.zy : p.xy, l ); }
#else
Sur flat3( float l, vec2 uv ) {
  int i = int( l );
  vec2 p = uv / uSize[ i ];
  vec4 n, c = quilted( tSur, tSurN, uAt[ i ], quilt( seams( p ), 0.85, 0.12 ), WAY[ i ], p, dFdx( p ), dFdy( p ), n );
  return Sur( c, n.agrb, vec3( 0.0 ) );
}
Sur tri3( float l, vec3 p, vec3 n ) {
  vec3 w = pow( abs( n ), vec3( 5.0 ) ); w /= w.x + w.y + w.z;
  float k = 1.0 / uSize[ int( l ) ];
  l = uAt[ int( l ) ];
  vec2 a = p.zy * k, b = p.xz * k + 0.31, c = p.xy * k + 0.67;
  return Sur( texture( tSur, vec3( a, l ) ) * w.x + texture( tSur, vec3( b, l ) ) * w.y + texture( tSur, vec3( c, l ) ) * w.z,
    ( texture( tSurN, vec3( a, l ) ) * w.x + texture( tSurN, vec3( b, l ) ) * w.y + texture( tSurN, vec3( c, l ) ) * w.z ).agrb, w );
}
#endif
vec3 room( vec2 o, vec3 d, float seed ) {
  o = clamp( o, vec2( -1.85, 0.05 ), vec2( 1.85, 2.55 ) );
  vec3 lo = vec3( -1.9, 0.0, 0.0 ), hi = vec3( 1.9, 2.6, 3.2 ), inv = 1.0 / ( abs( d ) + 1e-4 ) * sign( d + 1e-5 );
  vec3 t = max( ( lo - vec3( o, 0.0 ) ) * inv, ( hi - vec3( o, 0.0 ) ) * inv );
  float m = min( t.x, min( t.y, t.z ) );
  vec3 p = vec3( o, 0.0 ) + d * m;
  vec3 wall = mix( vec3( 0.36, 0.30, 0.22 ), vec3( 0.24, 0.30, 0.28 ), fract( seed * 7.13 ) );
  vec3 c = m == t.y ? ( d.y < 0.0 ? vec3( 0.20, 0.13, 0.08 ) : vec3( 0.45, 0.43, 0.38 ) ) : wall * ( 0.9 + 0.1 * step( 0.5, fract( p.x * 4.0 + p.z * 4.0 ) ) );
  if ( m == t.z && abs( p.x - 0.7 * ( fract( seed * 3.7 ) - 0.5 ) ) < 0.45 && p.y < 2.05 ) c *= 0.35;
  return c * ( 0.055 + 0.32 * exp( - p.z * 0.9 ) ) * ( p.z < 0.02 ? 0.6 : 1.0 );
}
`;
const FRAG = /* glsl */`
  float spall = vSuv.z, bright = 0.0, relief = 0.0, sooty = 0.0, hollow = 0.0, broke = 0.0, crack = 0.0, pit = 0.0, inner = 0.0;
  #ifdef PIERCED
  if ( vHole > 0 ) {
    vec3 hn = normalize( vOn );
    float lumps = vn( vOp * 6.0 ) * 0.5 + vn( vOp * 15.0 ) * 0.3 + vn( vOp * 37.0 ) * 0.2;
    bool torn = metalish();
    Mark m = markAt( vOp, hn, torn, vWithin > 0.5, ( lumps - 0.5 ) * 0.9 );
    if ( m.kind == 2 ) {
      float r = length( m.at ), a = atan( m.at.y, m.at.x + 1e-5 ), s = m.r * 37.0 + m.layer, k = a * 1.114 + ( vn( vec3( m.at * 1.7, s ) ) - 0.5 ) * 0.9 + s;
      pit = clamp( - m.gap / m.r, 0.0, 1.0 );
      broke = smoothstep( 0.012, 0.0, m.gap );
      inner = m.layer;
      relief = - m.r * 0.5 * smoothstep( 0.0, 0.5, pit ) + broke * 0.07 * ( vn( vOp * 5.0 ) + 0.4 * vn( vOp * 12.0 ) );
      crack = ( 1.0 - smoothstep( 0.003, 0.011, abs( fract( k ) - 0.5 ) * r * 0.9 ) ) * step( m.gap, m.r * ( 0.5 + 1.7 * fract( sin( floor( k ) * 71.3 + s ) * 91.7 ) ) ) * ( 1.0 - broke );
      sooty = 0.35 * exp( - max( m.gap, 0.0 ) * 4.0 ) * lumps * ( 1.0 - broke );
    } else if ( torn ) {
      float g = m.gap + ( vn( vOp * 26.0 ) - 0.5 ) * 0.03 + ( vn( vOp * 61.0 ) - 0.5 ) * 0.02;
      if ( g < 0.0 ) { if ( m.kind == 0 ) discard; hollow = 1.0; }
      else {
        bright = 1.0 - smoothstep( 0.003, 0.01 + 0.035 * vn( vOp * 9.0 ), g );
        relief = - 0.09 * exp( - g * 8.0 );
        sooty = 0.4 * exp( - g * 5.0 ) * vn( vOp * 5.0 );
      }
    } else {
      float g = holeGap( vOp, ( vn( vOp * 4.3 ) - 0.5 ) * 0.42 + ( vn( vOp * 11.0 ) - 0.5 ) * 0.2 );
      if ( g < 0.0 ) discard;
      spall = max( spall, 1.1 - smoothstep( 0.0, 0.62, g ) * 1.1 );
    }
  }
  #endif
  float sl = floor( vSd.x + 0.5 ), under = floor( vSd.w + 0.5 ), code = floor( vSd.z + 0.5 );
  bool kit = code > 215.0 && code < 230.0, tri = code > 230.0;
  float glz = code > 205.0 && code < 215.0 ? 1.0 : 0.0;
  vec3 wn = normalize( vWn ), on = normalize( vOn );
  Sur su;
  if ( tri ) su = tri3( sl, vOp, on ); else su = flat3( sl, vSuv.xy );
  vec3 sco = su.c.rgb; vec4 sn = su.n; vec3 sw = su.w;
  float bare = 0.0, rimmed = 0.0;
  bool worn = ! kit && ! tri && glz < 0.5 && vRo.x > 0.0 && under != sl;
  if ( kit ) {
    float m = code > 222.5 ? 1.0 : ( su.c.a - 0.25 ) / 0.75;
    if ( code > 222.5 && su.c.a < 0.5 ) discard;
    glz = 1.0 - smoothstep( 0.08, 0.36, m );
    sco *= mix( vec3( 1.0 ), vSc, smoothstep( 0.55, 0.9, m ) );
  } else if ( ( spall > 0.001 || worn ) && glz < 0.5 ) {
    #ifdef HD_LITE
    float edge = spall * 1.3;
    #else
    float lost = worn ? 0.46 + 3.0 * ( vn( vOp * vec3( 0.5, 0.7, 0.5 ) + vRo.y ) * 0.58 + vn( vOp * 1.7 + vRo.y ) * 0.28 + vn( vOp * 6.3 ) * 0.10 + vn( vOp * 19.0 ) * 0.04 - 0.90 + 0.27 * vRo.x + 0.20 * exp( - max( vOp.y, 0.0 ) * 0.9 ) ) : 0.0;
    float edge = max( lost, spall * 1.3 + smoothstep( 0.0, 0.25, spall ) * ( ( vn( vOp * 2.3 ) - 0.5 ) * 0.75 + ( vn( vOp * 7.0 ) - 0.5 ) * 0.28 + ( vn( vOp * 21.0 ) - 0.5 ) * 0.10 ) );
    #endif
    bare = smoothstep( 0.47, 0.50, edge );
    rimmed = ( worn ? smoothstep( 0.27, 0.31, edge ) : smoothstep( 0.36, 0.47, edge ) ) * ( 1.0 - bare );
    if ( bare > 0.0 && under != sl ) {
      Sur co = flat3( under, vSuv.xy + 0.37 );
      sco = mix( sco * vSc, co.c.rgb * mix( 0.62, 1.0, smoothstep( 0.50, 0.66, edge ) ), bare ); sn = mix( sn, co.n, bare );
    } else sco *= vSc * mix( 1.0, 0.82, bare );
    #ifndef HD_LITE
    if ( worn ) {
      sco = mix( sco, mix( sco, vec3( 0.19, 0.17, 0.14 ), 0.7 ) * ( 0.7 + 0.6 * vn( vOp * 13.0 ) ), rimmed * 0.8 );
      sco *= 1.0 - 0.45 * bare * ( 1.0 - smoothstep( 0.50, 0.58, edge ) );
      relief -= 0.012 * rimmed + 0.035 * bare;
    } else
    #endif
    sco = mix( sco, sco * 1.18 + 0.02, rimmed );
  } else sco *= vSc;
  #ifndef HD_LITE
  if ( vRo.x > 0.0 && ! kit && glz < 0.5 ) {
    vec2 g = vSuv.xy * 5.2, cell = floor( g );
    float near = 1.0 - smoothstep( 0.18, 0.5, fwidth( g.x ) + fwidth( g.y ) );
    vec4 h = fract( sin( vec4( dot( cell, vec2( 12.99, 78.23 ) ), dot( cell, vec2( 39.35, 11.14 ) ), dot( cell, vec2( 73.16, 52.24 ) ), dot( cell, vec2( 26.65, 94.67 ) ) ) ) * 43758.55 );
    if ( near > 0.0 && h.x < vRo.x * 0.75 * smoothstep( 0.52, 0.8, vn( vOp * vec3( 0.55, 0.8, 0.55 ) + vRo.y + 17.0 ) ) ) {
      vec2 o = g - cell - 0.5 - ( h.yz - 0.5 ) * 0.5;
      float r = length( o ) / ( 0.07 + 0.17 * h.w * h.w ) + ( vn( vOp * 34.0 ) - 0.5 ) * 0.9, pit = near * ( 1.0 - smoothstep( 0.7, 1.0, r ) );
      sco = mix( sco, sco * vec3( 0.42, 0.40, 0.38 ), pit );
      sco = mix( sco, sco * 1.12 + 0.03, near * ( 1.0 - smoothstep( 1.0, 1.9, r ) ) * ( 1.0 - pit ) );
      sn.xy += normalize( o + 1e-4 ) * pit * 0.34 * smoothstep( 0.0, 0.8, r );
    }
  }
  #endif
  float sideways = 1.0 - abs( wn.y );
  #ifdef HD_LITE
  float nLow = 0.5, nMid = 0.5, streak = 0.0;
  #else
  float nLow = vn( vWp * vec3( 0.32, 0.45, 0.32 ) ), nMid = vn( vWp * vec3( 1.7, 1.1, 1.7 ) ), streak = vn( vec3( vWp.x * 2.6, vWp.y * 0.22, vWp.z * 2.6 ) );
  #endif
  float sAo = vSd.y, dirt = 0.0, moss = 0.0;
  if ( glz < 1.0 ) {
    sco *= mix( 0.84, 1.12, nLow ) * mix( 0.93, 1.05, nMid );
    sco *= 1.0 - sideways * 0.24 * smoothstep( 0.45, 0.95, streak ) * ( 0.4 + 0.6 * nLow );
    dirt = tri ? 0.0 : exp( - max( vOp.y, 0.0 ) * 1.5 ) * smoothstep( 0.15, 0.8, nMid * 0.6 + nLow * 0.6 );
    sco = mix( sco, vec3( 0.105, 0.085, 0.055 ), dirt * 0.5 );
    moss = smoothstep( 0.35, 0.85, wn.y ) * smoothstep( 0.55, 0.85, nLow * 0.65 + nMid * 0.45 ) * ( metalish() ? 0.0 : 0.38 ) * smoothstep( 0.8, 1.0, sAo );
    sco = mix( sco, vec3( 0.05, 0.06, 0.03 ) * ( 0.6 + nMid ), moss );
  }
  if ( glz > 0.0 ) {
    #ifdef HD_LITE
    vec3 seen = vec3( 0.07, 0.09, 0.10 ) + ( kit ? su.c.rgb : vec3( 0.02 ) );
    sco = mix( sco, seen, glz );
    sn.z = mix( sn.z, 0.12, glz );
    #else
    vec3 V = normalize( vWp - uEye ), T = normalize( cross( vec3( 0.0, 1.0, 0.0 ), wn + 1e-4 ) );
    vec3 rd = vec3( dot( V, T ), V.y, max( - dot( V, wn ), 0.02 ) );
    float id = fract( vRo.z * 0.618 );
    vec3 seen = sideways > 0.5 ? room( vRo.xy, rd, id ) : vec3( 0.05, 0.06, 0.06 );
    float cx = abs( vRo.x ) + 0.05 * sin( vRo.y * 3.0 + id * 9.0 );
    if ( id > 0.45 && sideways > 0.5 ) seen = mix( seen, vec3( 0.42, 0.39, 0.33 ) * ( 0.55 + 0.25 * sin( vRo.x * 46.0 ) ) * 0.6, smoothstep( 0.27, 0.29, cx ) * step( cx, 0.75 ) );
    seen += kit ? su.c.rgb : vec3( 0.05, 0.045, 0.035 ) * smoothstep( 0.5, 0.9, nMid ) * 0.5;
    sco = mix( sco, seen, glz );
    sn = mix( sn, vec4( 0.5 + ( vn( vWp * 1.9 ) - 0.5 ) * 0.03, 0.5 + ( vn( vWp * 2.3 + 5.0 ) - 0.5 ) * 0.03, kit ? sn.z : 0.05 + 0.12 * nMid, 1.0 ), glz );
    #endif
  }
  if ( broke > 0.0 ) {
    Sur co = tri3( inner, vOp, on );
    float grain = 0.55 + 0.9 * vn( vOp * 23.0 );
    sco = mix( sco, co.c.rgb * grain * mix( 1.25, 0.42, smoothstep( 0.05, 0.6, pit ) ), broke );
    sn = mix( sn, vec4( 0.5, 0.5, 0.95, 1.0 ), broke );
  }
  sco *= 1.0 - 0.8 * crack;
  sco = mix( sco * ( 1.0 - sooty ), vec3( 0.4, 0.4, 0.41 ), bright );
  if ( hollow > 0.5 ) { sco = vec3( 0.008 ); sn = vec4( 0.5, 0.5, 1.0, 1.0 ); sAo = 0.02; }
  sn.z = mix( sn.z, 0.34, bright );
  diffuseColor.rgb = sco * mix( 0.55, 1.0, sAo );`;

export function shade(s: THREE.WebGLProgramParametersWithUniforms) {
  let f = after(s.fragmentShader, 'common', `${VARY}\n${FRAG_PARS}\nbool metalish() { return vSd.z > 20.0 && vSd.z < 205.0; }`);
  f = after(f, 'map_fragment', FRAG);
  f = after(f, 'emissivemap_fragment', /* glsl */`
#ifdef USE_FOG
  if ( glz > 0.0 && vRo.w > 0.5 ) totalEmissiveRadiance += glz * ( sco + 0.03 ) * vec3( 5.2, 2.5, 0.85 ) * max( 1.0 - smoothstep( 0.03, 0.21, airSunDir.y ), airSnow * 0.8 );
#endif`);
  f = after(f, 'roughnessmap_fragment', 'roughnessFactor = clamp( mix( sn.b, 1.0, ( 1.0 - glz ) * max( dirt, moss ) * 0.7 ), 0.05, 1.0 );');
  f = after(f, 'metalnessmap_fragment', 'metalnessFactor = metalish() ? mix( saturate( vSd.z / 200.0 ) * ( 1.0 - max( dirt, moss ) ), 0.8, bright ) * ( 1.0 - max( hollow, broke ) ) : 0.0;');
  f = f.replace('#include <normal_fragment_maps>', /* glsl */`
    {
      vec3 gn = normalize( vNormal ) * faceDirection;
      vec2 nm = ( sn.xy * 2.0 - 1.0 ) * 1.2;
      nonPerturbedNormal = gn;
      #ifdef HD_LITE
      normal = gn;
      #else
      vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition );
      vec3 r1 = cross( q1, gn ), r0 = cross( gn, q0 );
      if ( tri ) {
        vec3 d = vec3( 0.0 );
        d.zy += nm * sw.x; d.xz += nm * sw.y; d.xy += nm * sw.z;
        d -= on * dot( on, d );
        vec3 o0 = dFdx( vOp ), o1 = dFdy( vOp );
        float det = dot( q0, r1 );
        normal = normalize( gn + ( r1 * dot( o0, d ) + r0 * dot( o1, d ) ) / ( abs( det ) < 1e-9 ? 1e-9 : det ) );
      } else {
        vec2 st0 = dFdx( vSuv.xy ), st1 = dFdy( vSuv.xy );
        vec3 T = r1 * st0.x + r0 * st1.x, B = r1 * st0.y + r0 * st1.y;
        float dt = max( dot( T, T ), dot( B, B ) );
        normal = normalize( gn + ( T * nm.x + B * nm.y ) * inversesqrt( max( dt, 1e-24 ) ) );
      }
      if ( relief != 0.0 ) {
        float det = dot( q0, r1 );
        vec3 bent = abs( det ) * normal - sign( det ) * ( dFdx( relief ) * r1 + dFdy( relief ) * r0 );
        if ( dot( bent, bent ) > 1e-24 ) normal = normalize( bent );
      }
      #endif
    }`);
  f = after(f, 'aomap_fragment', 'reflectedLight.indirectDiffuse *= sAo; reflectedLight.indirectSpecular *= mix( sAo * mix( 0.4, 1.0, metalnessFactor + ( 1.0 - roughnessFactor ) * 0.7 ), 1.0 - smoothstep( 0.75, 0.95, roughnessFactor ), glz );');
  s.fragmentShader = f;
}
