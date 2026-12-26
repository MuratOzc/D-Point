import * as THREE from 'three';
import { GRAIN_GLSL, grainMap } from '../../gpu/grain.ts';
import { after, patchMaterial } from '../patch.ts';
import { DITHER_GLSL } from '../plants/foliageMaterial.ts';
import { FORM_GLSL } from './forms.ts';
import { LAYER_NAMES, LAYER_SIZES } from './surfaces.ts';

export const HOUSE_TEXELS = 8, STATE_W = 256, POSE_W = 64;
export const HOLE_W = 64, HOLES = 2048;
const TEETH = 7;
const fract = (v: number) => v - Math.floor(v);
/** Must give the same edge as `tornEdge` in HOLE_GLSL, or the bent tongues stand beside the hole. */
export function tornEdge(a: number, x: number, y: number, z: number): { edge: number; point: number } {
  const s = x * 3.7 + y * 5.1, w = a + 0.28 * Math.sin(2 * a + s) + 0.14 * Math.sin(3 * a + 2 * s), t = (w / (2 * Math.PI)) * TEETH + s, k = Math.floor(t + 0.5), h = fract(Math.sin((k - TEETH * Math.floor(k / TEETH)) * 12.99 + z * 7.1) * 437.585), point = Math.abs(fract(t) - 0.5) * 2;
  return { edge: 1 + 0.12 * Math.sin(2 * a + s * 1.7) + 0.08 * Math.sin(3 * a - s) - (0.08 + 0.55 * h * h) * point, point };
}
const PLATES = [0.29 / 4.2, 0.2 / 4.2];
const blank = (srgb: boolean) => {
  const t = new THREE.DataArrayTexture(new Uint8Array(LAYER_NAMES.length * 4).fill(128), 1, 1, LAYER_NAMES.length);
  t.format = THREE.RGBAFormat;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
};
export interface HouseUniforms { tSur: { value: THREE.Texture }; tSurN: { value: THREE.Texture }; uAt: { value: number[] }; tHouse: { value: THREE.DataTexture }; tState: { value: THREE.DataTexture }; tPose: { value: THREE.DataTexture }; tPierced: { value: THREE.DataTexture }; tHoles: { value: THREE.DataTexture }; uEye: { value: THREE.Vector3 }; }
export const houseUniforms = (tHouse: THREE.DataTexture | null = null, tState: THREE.DataTexture | null = null, tPose: THREE.DataTexture | null = null, tPierced: THREE.DataTexture | null = null, tHoles: THREE.DataTexture | null = null): HouseUniforms => ({ tSur: { value: blank(true) }, tSurN: { value: blank(false) }, uAt: { value: LAYER_NAMES.map(() => 0) }, tHouse: { value: tHouse! }, tState: { value: tState! }, tPose: { value: tPose! }, tPierced: { value: tPierced! }, tHoles: { value: tHoles! }, uEye: { value: new THREE.Vector3() } });

const PARS = /* glsl */`
attribute vec4 aDat; attribute vec4 aTint; attribute vec4 aCell;
#ifndef USE_BATCHING
attribute float aHouse;
#endif
uniform highp sampler2D tHouse, tPose;
uniform highp usampler2D tState, tPierced;
flat varying float vFade;
flat varying int vHole;
flat varying float vWithin;
bool hShow, hMoves;
float hSpall;
vec4 hQ; vec3 hT;
uint cellState( int first, float id ) {
  if ( id > 65534.5 ) return 1u;
  if ( id > 65533.5 ) return 0u;
  int k = first + int( id );
  return texelFetch( tState, ivec2( k % ${STATE_W}, k / ${STATE_W} ), 0 ).r;
}
vec3 qrot( vec4 q, vec3 v ) { return v + 2.0 * cross( q.xyz, cross( q.xyz, v ) + q.w * v ); }
`;
/** Decides whether a vertex shows and where a falling piece has got to. The lit and the depth pass must agree. */
const STATE = /* glsl */`
#ifdef USE_BATCHING
  int hId = int( getIndirectIndex( gl_DrawID ) );
#else
  int hId = int( aHouse );
#endif
  vec4 hInfo = texelFetch( tHouse, ivec2( 0, hId ), 0 );
  vFade = hInfo.z;
  int hAt = int( hInfo.x ) + int( aCell.x );
  vHole = aCell.x > 65533.5 ? 0 : int( texelFetch( tPierced, ivec2( hAt % ${STATE_W}, hAt / ${STATE_W} ), 0 ).r );
  {
    int first = int( hInfo.x );
    uint st = cellState( first, aCell.x ), nb = cellState( first, aCell.y );
    bool torn = st != 1u || nb != 1u;
    bool indoors = aCell.z > 3.5;
    hShow = indoors ? st != 0u : aCell.z > 2.5 ? ! torn : aCell.z > 1.5 ? st == 0u : st != 0u && ( aCell.z < 0.5 || torn );
    vWithin = indoors ? 1.0 : 0.0;
    hSpall = indoors ? ( nb == 1u || cellState( first, aCell.w ) == 1u ? - 1.0 : 0.0 ) : torn ? aCell.w * 0.001 : 0.0;
    hMoves = st > 1u && hShow;
    if ( hMoves ) {
      int k = ( int( st ) - 2 ) * 2;
      hQ = texelFetch( tPose, ivec2( k % ${POSE_W}, k / ${POSE_W} ), 0 );
      hT = texelFetch( tPose, ivec2( k % ${POSE_W} + 1, k / ${POSE_W} ), 0 ).xyz;
    }
  }
`;
const MOVE = 'if ( hMoves ) transformed = qrot( hQ, transformed ) + hT;\nif ( ! hShow ) transformed = vec3( 0.0, -60.0, 0.0 );';
const VARY = 'varying vec3 vSuv; varying vec4 vSd; varying vec3 vSc; varying vec3 vOp; varying vec3 vOn; varying vec3 vWn; varying vec4 vRo;\n#ifndef HD_LITE\nvarying vec3 vWp;\n#endif';

const HOLE_GLSL = /* glsl */`
flat varying int vHole;
flat varying float vWithin;
uniform highp sampler2D tHoles;
/** Metres from the edge of the nearest hole in this piece, below 0 inside it. */
float holeGap( vec3 p, float rough ) {
  float d = 9.0;
  for ( int k = vHole, i = 0; k > 0 && i < 10; i ++ ) {
    int o = k * 2;
    vec4 h = texelFetch( tHoles, ivec2( o % ${HOLE_W}, o / ${HOLE_W} ), 0 ), w = texelFetch( tHoles, ivec2( o % ${HOLE_W} + 1, o / ${HOLE_W} ), 0 );
    if ( w.y < 0.5 ) d = min( d, length( p - h.xyz ) - h.w + rough * min( h.w, 0.7 ) );
    k = int( w.x );
  }
  return d;
}
float tornEdge( float a, vec3 h ) {
  float s = h.x * 3.7 + h.y * 5.1, w = a + 0.28 * sin( 2.0 * a + s ) + 0.14 * sin( 3.0 * a + 2.0 * s ), t = w * ${(TEETH / (2 * Math.PI)).toFixed(6)} + s;
  float c = fract( sin( mod( floor( t + 0.5 ), ${TEETH}.0 ) * 12.99 + h.z * 7.1 ) * 437.585 );
  return 1.0 + 0.12 * sin( 2.0 * a + s * 1.7 ) + 0.08 * sin( 3.0 * a - s ) - ( 0.08 + 0.55 * c * c ) * abs( fract( t ) - 0.5 ) * 2.0;
}
struct Mark { float gap; int kind; float layer; float r; vec2 at; };
Mark markAt( vec3 p, vec3 n, bool torn, bool within, float rough ) {
  Mark m = Mark( 9.0, 0, 0.0, 1.0, vec2( 9.0 ) );
  vec3 t = abs( n.y ) > 0.95 ? vec3( 1.0, 0.0, 0.0 ) : normalize( cross( vec3( 0.0, 1.0, 0.0 ), n ) ), b = cross( n, t );
  for ( int k = vHole, i = 0; k > 0 && i < 10; i ++ ) {
    int o = k * 2;
    vec4 h = texelFetch( tHoles, ivec2( o % ${HOLE_W}, o / ${HOLE_W} ), 0 ), w = texelFetch( tHoles, ivec2( o % ${HOLE_W} + 1, o / ${HOLE_W} ), 0 );
    vec3 q = p - h.xyz;
    vec2 a = vec2( dot( q, t ), dot( q, b ) );
    float d = ( w.y > 1.5 ? length( q ) : length( a ) ) - h.w * ( torn ? tornEdge( abs( a.x ) + abs( a.y ) < 1e-4 ? 0.0 : atan( a.y, a.x ), h.xyz ) : 1.0 - rough ) - ( within ? 0.12 : 0.0 );
    if ( d < m.gap ) m = Mark( d, int( w.y + 0.5 ), w.z, h.w, a );
    k = int( w.x );
  }
  return m;
}`;
const FRAG_PARS = /* glsl */`
#define HD_BARE step( vSuv.z, - 0.5 )
uniform sampler2DArray tSur, tSurN;
uniform float uSize[ ${LAYER_NAMES.length} ], uAt[ ${LAYER_NAMES.length} ];
uniform vec3 uEye;
${GRAIN_GLSL}
struct Sur { vec4 c; vec4 n; vec3 w; };
#ifdef HD_LITE
Sur plain( vec2 uv, float l ) { return Sur( texture( tSur, vec3( uv / uSize[ int( l ) ], uAt[ int( l ) ] ) ), vec4( 0.5, 0.5, 0.86, 1.0 ), vec3( 0.0 ) ); }
Sur flat3( float l, vec2 uv ) { return plain( uv, l ); }
Sur tri3( float l, vec3 p, vec3 n ) { vec3 a = abs( n ); return plain( a.y > max( a.x, a.z ) ? p.xz : a.x > a.z ? p.zy : p.xy, l ); }
#else
Sur flat3( float l, vec2 uv ) { float k = 1.0 / uSize[ int( l ) ]; vec3 p = vec3( uv * k, uAt[ int( l ) ] ); return Sur( texture( tSur, p ), texture( tSurN, p ).agrb, vec3( 0.0 ) ); }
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
    float lost = worn ? 0.46 + 3.2 * ( vn( vOp * vec3( 0.42, 0.6, 0.42 ) + vRo.y ) * 0.74 + vn( vOp * 2.1 + vRo.y ) * 0.2 + vn( vOp * 9.0 ) * 0.06 - 0.86 + 0.3 * vRo.x + 0.1 * exp( - max( vOp.y, 0.0 ) * 1.1 ) ) : 0.0;
    float edge = max( lost, spall * 1.3 + smoothstep( 0.0, 0.25, spall ) * ( ( vn( vOp * 2.3 ) - 0.5 ) * 0.75 + ( vn( vOp * 7.0 ) - 0.5 ) * 0.28 + ( vn( vOp * 21.0 ) - 0.5 ) * 0.10 ) );
    #endif
    bare = smoothstep( 0.47, 0.50, edge );
    rimmed = smoothstep( 0.36, 0.47, edge ) * ( 1.0 - bare );
    if ( bare > 0.0 && under != sl ) {
      Sur co = flat3( under, vSuv.xy + 0.37 );
      sco = mix( sco * vSc, co.c.rgb * mix( 0.62, 1.0, smoothstep( 0.50, 0.66, edge ) ), bare ); sn = mix( sn, co.n, bare );
    } else sco *= vSc * mix( 1.0, 0.82, bare );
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

function fade(s: THREE.WebGLProgramParametersWithUniforms) {
  s.fragmentShader = s.fragmentShader.replace('void main() {', `flat varying float vFade;\n${DITHER_GLSL}\nvoid main() {\n  if ( faded( vFade ) ) discard;`);
}
function shade(s: THREE.WebGLProgramParametersWithUniforms) {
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
        normal = normalize( abs( det ) * normal - sign( det ) * ( dFdx( relief ) * r1 + dFdy( relief ) * r0 ) );
      }
      #endif
    }`);
  f = after(f, 'aomap_fragment', 'reflectedLight.indirectDiffuse *= sAo; reflectedLight.indirectSpecular *= mix( sAo * mix( 0.4, 1.0, metalnessFactor + ( 1.0 - roughnessFactor ) * 0.7 ), 1.0 - smoothstep( 0.75, 0.95, roughnessFactor ), glz );');
  s.fragmentShader = f;
}
export function makeHouseMaterial(u: HouseUniforms): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 });
  m.name = 'house';
  patchMaterial(m, m.name, (s) => {
    Object.assign(s.uniforms, u, { tGrain: grainMap, uSize: { value: LAYER_SIZES } });
    s.fragmentShader = after(s.fragmentShader, 'common', `#define PIERCED\n${HOLE_GLSL}`);
    let v = after(s.vertexShader, 'common', `${VARY}\n${PARS}`);
    v = after(v, 'batching_vertex', STATE);
    v = after(v, 'beginnormal_vertex', 'if ( hMoves ) objectNormal = qrot( hQ, objectNormal );');
    v = after(v, 'begin_vertex', /* glsl */`
{
  #ifdef USE_BATCHING
    mat4 pm = batchingMatrix;
  #else
    mat4 pm = instanceMatrix;
  #endif
  float slot = floor( aTint.w + 0.5 );
  vec4 paint = texelFetch( tHouse, ivec2( clamp( int( slot ), 1, 4 ), hId ), 0 );
  vec3 own = slot < 0.5 || slot > 5.5 ? vec3( 1.0 ) : slot > 4.5 ? mix( vec3( 1.25, 1.1, 0.8 ), vec3( 0.85, 1.1, 1.05 ), fract( hInfo.y * 0.37 ) ) : paint.rgb;
  vec3 tt = aTint.rgb / 127.5;
  bool kit = aDat.z > 215.0 && aDat.z < 230.0, glass = aDat.z > 205.0 && aDat.z < 215.0;
  vSc = kit ? own : tt * tt * own;
  vSd = vec4( aDat.x, aDat.y / 255.0, aDat.z, aDat.w );
  vRo = vec4( kit ? vec2( aTint.x / 31.875 - 4.0, aTint.y / 63.75 ) : glass ? uv : vec2( slot > 0.5 && slot < 1.5 ? paint.a : 0.0, hInfo.y ), aCell.x + hInfo.y * 13.0, 0.0 );
  vRo.w = step( fract( vRo.z * 0.377 ), hInfo.w );
  vec2 plate = slot > 5.5 ? floor( fract( hInfo.y * vec2( 0.731, 0.277 ) ) * 3.0 ) * vec2( ${PLATES.join()} ) : vec2( 0.0 );
  vSuv = vec3( kit || glass ? uv + plate : uv + fract( hInfo.y * vec2( 0.371, slot > 4.5 ? 0.0 : 0.619 ) ) * 11.0, hSpall );
  vOp = position; vOn = normal.xyz;
  ${MOVE}
  #ifndef HD_LITE
  vWp = ( modelMatrix * pm * vec4( transformed, 1.0 ) ).xyz;
  #endif
  vWn = mat3( modelMatrix ) * mat3( pm ) * objectNormal;
}`);
    s.vertexShader = v;
    shade(s);
    fade(s);
  });
  return m;
}
export function makeHouseDepthMaterial(u: HouseUniforms): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  m.name = 'houseDepth';
  patchMaterial(m, m.name, (s) => {
    Object.assign(s.uniforms, { tHouse: u.tHouse, tState: u.tState, tPose: u.tPose, tPierced: u.tPierced, tHoles: u.tHoles, tSur: u.tSur, uAt: u.uAt });
    s.vertexShader = after(after(after(s.vertexShader, 'common', `varying vec3 vCut, vAt;\n${PARS}`), 'batching_vertex', STATE), 'begin_vertex', `vAt = position;\n${MOVE}\nvCut = vec3( uv, aDat.z > 222.5 && aDat.z < 230.0 ? aDat.x : - 1.0 );`);
    s.fragmentShader = after(s.fragmentShader, 'common', `varying vec3 vCut, vAt;\n${HOLE_GLSL}\nuniform highp sampler2DArray tSur;\nuniform float uAt[ ${LAYER_NAMES.length} ];`);
    fade(s);
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'if ( vHole > 0 && holeGap( vAt, 0.0 ) < 0.0 ) discard;\nif ( vCut.z > - 0.5 && texture( tSur, vec3( vCut.xy, uAt[ int( vCut.z + 0.5 ) ] ) ).a < 0.5 ) discard;');
  });
  return m;
}

const looseUniforms = (u: HouseUniforms): object => ({ tSur: u.tSur, tSurN: u.tSurN, uAt: u.uAt, tHouse: u.tHouse, uEye: u.uEye, tGrain: grainMap, uSize: { value: LAYER_SIZES } });
export function makeChunkMaterial(u: HouseUniforms): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 });
  m.name = 'houseChunk';
  patchMaterial(m, m.name, (s) => {
    Object.assign(s.uniforms, looseUniforms(u));
    s.vertexShader = after(after(s.vertexShader, 'common', `${VARY}\nvarying vec4 vBox; varying vec3 vWide;\nuniform highp sampler2D tHouse;\n${FORM_GLSL}`), 'begin_vertex', /* glsl */`
{
  vec3 size = vec3( length( instanceMatrix[ 0 ].xyz ), length( instanceMatrix[ 1 ].xyz ), length( instanceMatrix[ 2 ].xyz ) );
  transformed = crooked( position );
  bool tongue = aForm.x > 19.5, slab = aForm.x > 1.5 && ! tongue, whole = aHue.w < - 0.5, lying = ! slab && size.y < 0.4 * min( size.x, size.z );
  bool skin = whole || tongue || ( slab ? normal.z > 0.5 : lying ? abs( normal.y ) > 0.5 : abs( normal.z ) > 0.5 );
  float code = whole ? - 1.0 - aHue.w : aHue.w, metal = floor( code / 8.0 ), slot = code - metal * 8.0;
  int house = int( abs( aLook.w ) - 0.5 );
  vec3 own = slot < 0.5 || slot > 4.5 ? vec3( 1.0 ) : texelFetch( tHouse, ivec2( int( slot ), house ), 0 ).rgb, at = transformed * size;
  float tone = mix( 0.8, 1.12, ch( 3.0 ) );
  vSc = whole ? aHue.rgb * own * tone * tone : skin ? aHue.rgb * own : vec3( tone );
  vSd = vec4( skin ? aLook.x : aLook.y, 1.0, whole ? 255.0 : skin ? metal * 2.0 : 255.0, aLook.y );
  vSuv = vec3( ( lying ? at.xz : at.xy ) + aLook.z * 7.0, slab && skin ? max( 0.0, aForm.y * 0.5 + 0.3 * ch( 81.0 ) - 0.16 ) : 0.0 );
  vRo = vec4( 0.0 );
  vBox = vec4( position.xy, aForm.y, aForm.x > 19.5 ? - 1.0 : whole ? 1.0 : 0.0 );
  if ( whole ) vBox.z = position.z; vWide = aForm.x < 0.5 ? size : vec3( 0.0 );
  vOp = at + aLook.z * vec3( 13.0, 40.0, 29.0 ); vOn = normal;
  #ifndef HD_LITE
  vWp = ( modelMatrix * instanceMatrix * vec4( transformed, 1.0 ) ).xyz;
  #endif
  vWn = mat3( modelMatrix ) * mat3( instanceMatrix ) * ( normal / ( size * size ) );
}`);
    shade(s);
    s.fragmentShader = after(s.fragmentShader, 'common', 'varying vec4 vBox; varying vec3 vWide;').replace('diffuseColor.rgb = sco * mix( 0.55, 1.0, sAo );', /* glsl */`
  if ( vBox.w < - 0.5 ) {
    bright = max( smoothstep( 0.7, 0.96, vBox.z + 0.3 * ( vn( vOp * 21.0 ) - 0.5 ) ), smoothstep( 0.86, 0.97, abs( vBox.x ) / ( 1.0 - 0.9 * pow( vBox.z, 1.6 ) ) + 0.1 * ( vn( vOp * 33.0 ) - 0.5 ) ) );
    sco = mix( sco * 0.8, vec3( 0.4, 0.4, 0.41 ), bright );
    sn.z = mix( sn.z, 0.34, bright );
  }
  #ifndef HD_LITE
  if ( vBox.w > 0.5 ) {
    float near = 1.0 - smoothstep( 14.0, 34.0, distance( vWp, uEye ) ), rough = vn( vOp * 19.0 ) * 0.6 + vn( vOp * 47.0 ) * 0.4;
    vec3 rim = ( 1.0 - abs( vBox.xyz ) ) * vWide + step( 0.5, abs( on ) ) * 9.0;
    float worn = vWide.x > 0.0 ? 1.0 - smoothstep( 0.0, 0.014, min( rim.x, min( rim.y, rim.z ) ) - 0.012 * ( rough - 0.35 ) ) : 0.0;
    sco *= 1.0 + near * ( ( rough - 0.5 ) * 0.55 - 0.5 * smoothstep( 0.6, 1.0, vn( vOp * 74.0 + 5.0 ) ) + 0.2 * worn );
    sn.xy += near * 0.34 * ( vec2( vn( vOp * 38.0 ), vn( vOp * 38.0 + 17.0 ) ) - 0.5 ) * ( 1.0 + 1.6 * worn );
  }
  #endif
  diffuseColor.rgb = sco * mix( 0.55, 1.0, sAo );`);
  });
  return m;
}
export function makeBedMaterial(u: HouseUniforms): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 });
  m.name = 'houseBed';
  patchMaterial(m, m.name, (s) => {
    Object.assign(s.uniforms, looseUniforms(u));
    s.vertexShader = after(after(s.vertexShader, 'common', `${VARY}\nattribute vec4 aBed;\nattribute vec2 aLay;\nvarying float vRim;`), 'begin_vertex', /* glsl */`
{
  vSc = aBed.rgb;
  vRim = aBed.w;
  vSd = vec4( aLay.x, 1.0, 0.0, aLay.y );
  vSuv = vec3( position.xz * 1.7, 0.26 );
  vRo = vec4( 0.0 );
  vOp = position; vOn = normal; vWn = normal;
  #ifndef HD_LITE
  vWp = position;
  #endif
}`);
    shade(s);
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vRim;\nvoid main() {\n  if ( vRim > 0.42 + 0.34 * vn( vOp * 2.7 ) + 0.34 * vn( vOp * 13.0 ) ) discard;');
  });
  return m;
}
export function makeChunkDepthMaterial(): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.name = 'houseChunkDepth';
  patchMaterial(m, m.name, (s) => { s.vertexShader = after(after(s.vertexShader, 'common', FORM_GLSL), 'begin_vertex', 'transformed = crooked( position );'); });
  return m;
}
