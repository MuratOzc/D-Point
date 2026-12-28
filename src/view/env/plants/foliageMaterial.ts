import * as THREE from 'three';
import { AIR_GLSL, airUniform } from '../air.ts';
import type { PlantUniforms } from './treeGeom.ts';

export function patchMaterial(m: THREE.Material, key: string, f: (s: THREE.WebGLProgramParametersWithUniforms) => void): void {
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  const first = prev === THREE.Material.prototype.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { if (!first) prev.call(m, s, r); f(s); };
  m.customProgramCacheKey = () => (first ? '' : prevKey.call(m)) + key;
}
export const after = (src: string, chunk: string, code: string): string => src.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`);
export const before = (src: string, chunk: string, code: string): string => src.replace(`#include <${chunk}>`, `${code}\n#include <${chunk}>`);

export const DITHER_GLSL = /* glsl */`${AIR_GLSL}
float ign( vec2 p ) { p += 5.588238 * mod( airPlace, 24.0 ); return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
bool faded( float f ) { float n = ign( gl_FragCoord.xy ); return f < 1.5 ? n >= f : n < f - 2.0; }
`;
export const frost = (much: string): string => /* glsl */`
#if defined( HD_SNOW ) && defined( USE_FOG )
  if ( airCover > 0.003 ) {
    leafThin *= 1.0 - 0.75 * smoothstep( 0.2, 0.85, airCover );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.50, 0.58, 0.67 ) * ( 0.62 + 0.5 * smoothstep( 0.01, 0.14, diffuseColor.g ) ), smoothstep( 0.2, 0.85, airCover ) * ( ${much} ) );
  }
#endif
`;
export const TWIG_GLSL = /* glsl */`float twigCut( float level ) { return clamp( 0.45 - 0.055 * ( level - 3.0 ), 0.2, 0.45 ); }`;
export const LEAF_LIGHT_GLSL = /* glsl */`
void RE_Direct_Leaf( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  float ndl = dot( geometryNormal, directLight.direction );
  float front = saturate( ( ndl + 0.35 ) / 1.35 );
  front *= front;
  float through = pow( saturate( dot( geometryViewDir, - directLight.direction ) ), 3.0 );
  float back = ( 0.16 * saturate( 0.6 - ndl ) + 0.55 * through ) * leafThin;
  vec3 lit = directLight.color * BRDF_Lambert( material.diffuseColor );
  reflectedLight.directDiffuse += lit * ( front * mix( 0.55, 1.0, leafAo ) + back * vec3( 1.5, 1.45, 0.45 ) );
#ifndef HD_LITE
  vec3 h = normalize( directLight.direction + geometryViewDir + geometryNormal * 1e-4 );
  reflectedLight.directSpecular += directLight.color * front * 0.012 * pow( saturate( dot( geometryNormal, h ) ), 14.0 ) * leafAo;
#endif
}
`;
export const THIN = 0.25, CARD = 4;
const SWELL = 0.36;
export const CARD_GLSL = /* glsl */`
attribute vec4 aCard;
bool leafy() { return aCard.w > -0.95; }
vec3 leafCard( vec3 p, float keep ) {
  bool curtain = aCard.w < 0.0;
  float rank = curtain ? - ( aCard.w + 0.1 ) / 0.8 : aCard.w, k = clamp( ( keep * ${(1 + THIN).toFixed(3)} - rank ) / ( keep * ${THIN.toFixed(3)} ), 0.0, 1.0 ) * pow( keep, curtain ? -${(SWELL * 2).toFixed(2)} : -${SWELL.toFixed(2)} );
  return leafy() ? p + aCard.xyz * ${CARD.toFixed(1)} * ( 1.0 - k ) : p;
}
`;
export const CRUSH = 0.8;
const SLUMP = 0.3;
const WIND_PARS = /* glsl */`
${AIR_GLSL}
${CARD_GLSL}
attribute vec4 aDat;
attribute vec4 aInst;
varying vec4 vDat;
varying vec4 vFx;
varying vec2 vFuv;
varying vec3 vObj;
`;
/** Trunk sway, branch sway and leaf flutter, all in object space. Must be identical in the lit and the depth pass. aInst = fade, share of leaf cards, tint (0..255) + phase, sway; below 0 the last is the height of the break of a fallen tree. Fade between two steps is for the bark alone, the step with the smaller number draws the leaves; from 4 on everything fades. */
const WIND = /* glsl */`
{
  float phase = fract( aInst.z );
  vDat = vec4( aDat.x * 255.0, aDat.yzw ); vFuv = uv; vFx = vec4( aInst.x, floor( aInst.z ) / 255.0, phase, aInst.w ); vObj = position;
  transformed = leafCard( transformed, aInst.y );
  if ( aInst.x > 3.5 ) vFx.x -= 4.0;
  else if ( leafy() ) { if ( aInst.x > 1.5 ) transformed = position + aCard.xyz * ${CARD.toFixed(1)}; vFx.x = 1.0; }
  mat3 im = mat3( instanceMatrix );
  float s2 = max( dot( im[ 0 ], im[ 0 ] ), 1e-4 );
  float w = length( airWind );
  vec2 wd = airWind / max( w, 0.01 );
  vec3 wl = ( vec3( wd.x, 0.0, wd.y ) * im ) / sqrt( s2 );
  vec2 q = instanceMatrix[ 3 ].xz - airDrift;
  float gust = 0.6 + 0.4 * sin( dot( q, vec2( 0.052, 0.031 ) ) ) * sin( dot( q, vec2( -0.019, 0.037 ) ) + 1.0 );
  float k = min( w * 0.09, 1.3 ) * gust * ( aInst.w < 0.0 ? 0.2 : aInst.w );
  float hy = max( position.y, 0.0 );
  float bend = k * hy * hy * 0.0016;
  float ph = phase * 6.2831;
  float sway = 0.7 + 0.55 * sin( airTime * 1.15 + ph ) + 0.2 * sin( airTime * 2.7 + ph * 1.7 );
  transformed += wl * bend * sway;
  float b = aDat.z * k;
  float bp = aDat.y * 6.2831 + ph;
  transformed.y += b * 0.16 * sin( airTime * 1.9 + bp );
  transformed += wl * b * 0.13 * sin( airTime * 2.3 + bp * 1.3 );
  transformed += vec3( sin( airTime * 6.3 + bp * 5.0 + position.x * 4.0 ), sin( airTime * 7.1 + bp * 3.0 + position.z * 4.0 ), sin( airTime * 5.7 + bp * 7.0 ) ) * b * 0.022;
  if ( aInst.w < 0.0 ) {
    vec3 dn = ( vec3( 0.0, -1.0, 0.0 ) * im ) / sqrt( s2 );
    float q0 = dot( transformed.xz, dn.xz ), lying = 1.0 - smoothstep( 0.15, 0.6, dn.y * dn.y );
    transformed += dn * lying * ( min( 0.0, ( ${CRUSH.toFixed(2)} - q0 ) * 0.94 ) + max( 0.0, ( - q0 - ${SLUMP.toFixed(2)} ) * 0.86 ) );
  }
}
`;
export const LEVEL_GLSL = /* glsl */`float leafLevel() {
  vec2 a = dFdx( vFuv ), b = dFdy( vFuv );
  return 0.5 * log2( max( min( dot( a, a ), dot( b, b ) ), 1e-12 ) ) + log2( float( textureSize( tFolN, 0 ).x ) );
}`;
const ALPHA = /* glsl */`
uniform sampler2DArray tFolN;
uniform float uLeaves;
varying vec4 vDat; varying vec4 vFx; varying vec2 vFuv; varying vec3 vObj;
/** Averaged leaf masks sink below the cut-out once a whole spray is only a few texels wide. */
float leafGain( float level ) { return 1.0 + 0.4 * max( level - 5.0, 0.0 ); }
${LEVEL_GLSL}
bool belowBreak() {
  float a = atan( vObj.z, vObj.x ) + vFx.z * 6.28;
  return vFx.w < 0.0 && vObj.y + vFx.w < 0.12 * sin( a * 3.0 ) + 0.09 * sin( a * 7.0 + 1.0 ) + 0.05 * sin( a * 17.0 );
}
`;
const NONE: PlantUniforms = { tFol: { value: null }, tFolN: { value: null }, uLeaves: { value: 1 }, uNeedles: { value: 0 }, uTwigs: { value: 1 } };
/** Lit two-sided foliage plus bark, drawn from the sheets of the map; instanced. `outline` = lays down the depth alone, for a second material that then lights only what is seen. Both must stay one program, or their depths differ in the last bit. */
export function makeTreeMaterial(u: PlantUniforms = NONE, outline = false): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, side: THREE.DoubleSide, colorWrite: !outline });
  m.name = 'tree';
  m.userData.backlit = true;
  patchMaterial(m, 'tree', (s) => {
    Object.assign(s.uniforms, { uAtmo: airUniform, uOutline: { value: outline } }, u);
    s.vertexShader = after(after(s.vertexShader, 'common', WIND_PARS), 'begin_vertex', WIND);
    let f = after(s.fragmentShader, 'common', /* glsl */`uniform sampler2DArray tFol; uniform float uNeedles, uTwigs; uniform bool uOutline; float leafAo; float leafThin;\n${DITHER_GLSL}${TWIG_GLSL}${ALPHA}`);
    f = after(f, 'lights_physical_pars_fragment', /* glsl */`${LEAF_LIGHT_GLSL}
#undef RE_Direct
#define RE_Direct( a, b, c, d, e, f, g ) if ( vDat.x < uLeaves - 0.5 ) RE_Direct_Leaf( a, b, c, d, e, f, g ); else RE_Direct_Physical( a, b, c, d, e, f, g )`);
    f = after(f, 'map_fragment', /* glsl */`
      if ( faded( vFx.x ) || belowBreak() ) discard;
      vec3 at = vec3( vFuv, floor( vDat.x + 0.5 ) );
      bool leaf = at.z < uLeaves - 0.5;
      vec4 fnm = texture( tFolN, at );
#ifdef HD_LITE
      if ( leaf && fnm.z < ( at.z > uTwigs - 0.5 ? 0.3 : 0.4 ) ) discard;
#else
      if ( leaf ) {
        vec3 fx = cross( dFdx( vViewPosition ), dFdy( vViewPosition ) );
        float level = leafLevel();
        if ( at.z > uTwigs - 0.5 ) { if ( fnm.z < twigCut( level ) ) discard; }
        else if ( fnm.z * leafGain( level ) * smoothstep( 0.08, 0.55, abs( dot( fx, normalize( vViewPosition ) ) ) / max( length( fx ), 1e-12 ) ) < 0.45 ) discard;
      }
#endif
      if ( uOutline ) { gl_FragColor = vec4( 0.0 ); return; }
      vec3 fc = texture( tFol, at ).rgb;
      if ( ! leaf && vFx.w < 0.0 && ! gl_FrontFacing ) fc = vec3( 0.42, 0.28, 0.14 ) * ( 0.5 + 2.0 * fc.g );
      leafAo = vDat.w; leafThin = at.z < uNeedles - 0.5 ? 0.15 : 1.0;
      vec3 tint = leaf ? mix( vec3( 0.84, 0.95, 0.88 ), vec3( 1.16, 1.04, 0.86 ), vFx.y ) : vec3( mix( 0.85, 1.12, vFx.y ) );
      diffuseColor.rgb = fc * tint * ( leaf ? 1.0 : mix( 0.55, 1.0, vDat.w ) );
      ${frost('leaf ? mix( 0.28, 0.72, leafAo ) : 0.22')}`);
    f = f.replace('#include <normal_fragment_maps>', /* glsl */`
      vec3 gn = normalize( vNormal );
      {
        vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition );
#ifdef HD_LITE
        normal = gn;
#else
        vec2 st0 = dFdx( vFuv ), st1 = dFdy( vFuv );
        vec3 q1p = cross( q1, gn ), q0p = cross( gn, q0 );
        vec3 T = q1p * st0.x + q0p * st1.x, B = q1p * st0.y + q0p * st1.y;
        float d = max( dot( T, T ), dot( B, B ) ), sc = inversesqrt( max( d, 1e-24 ) );
        vec2 nm = fnm.xy * vec2( 2.0, -2.0 ) + vec2( -1.0, 1.0 );
        normal = normalize( gn + ( T * nm.x + B * nm.y ) * sc * ( leaf ? 1.15 : 1.1 ) );
#endif
        vec3 up = ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz, face = normalize( cross( q0, q1 ) );
        nonPerturbedNormal = leaf ? normalize( mix( gn, face * sign( dot( face, up ) ), 0.75 ) - up * ( 1.0 - leafAo ) * 0.7 ) : gn;
#ifdef HD_SNOW
        if ( leaf ) nonPerturbedNormal = normalize( nonPerturbedNormal + up * 0.75 * smoothstep( 0.45, 0.9, airCover ) );
#endif
      }
      roughnessFactor = leaf ? 0.62 : mix( 0.75, 1.0, fnm.z );`);
    f = before(f, 'lights_fragment_begin', 'nonPerturbedNormal = gn;');
    f = after(f, 'aomap_fragment', 'reflectedLight.indirectDiffuse *= leaf ? mix( 0.35, 1.0, leafAo ) : vDat.w; reflectedLight.indirectSpecular *= leafAo * leafAo * ( leaf ? 0.22 : 1.0 );');
    s.fragmentShader = f;
  });
  return m;
}
export function makeTreeDepthMaterial(u: PlantUniforms = NONE): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  patchMaterial(m, 'treeDepth', (s) => {
    Object.assign(s.uniforms, { uAtmo: airUniform, tFolN: u.tFolN, uLeaves: u.uLeaves });
    s.vertexShader = after(after(s.vertexShader, 'common', WIND_PARS), 'begin_vertex', WIND);
    s.fragmentShader = after(after(s.fragmentShader, 'common', DITHER_GLSL + ALPHA), 'map_fragment',
      `if ( faded( vFx.x ) || belowBreak() || ( vDat.x < uLeaves - 0.5 && texture( tFolN, vec3( vFuv, floor( vDat.x + 0.5 ) ) ).z * leafGain( leafLevel() ) < 0.45 ) ) discard;`);
  });
  return m;
}
