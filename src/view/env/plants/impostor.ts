import * as THREE from 'three';
import { frost, CARD_GLSL, DITHER_GLSL, LEVEL_GLSL, TWIG_GLSL, LEAF_LIGHT_GLSL, after, before, patchMaterial } from './foliageMaterial.ts';
import { phone } from '../../gpu/phone.ts';
import type { PlantUniforms } from './treeGeom.ts';

const YAWS = 8, ELEVS = [0, 24, 50, 80].map((d) => (d * Math.PI) / 180), TILE = 128, PHONE_TILE = 96, MARGIN = 0.94;
const ELEV_GLSL = `const float EL[4] = float[4]( ${ELEVS.map((e) => e.toFixed(5)).join(', ')} );`;

const BAKE_VERT = /* glsl */`
uniform vec4 uBound; uniform float uKeep;
${CARD_GLSL}
attribute vec4 aDat;
varying vec4 vDat; varying vec2 vFuv; varying vec3 vN; varying vec2 vT;
${ELEV_GLSL}
void main() {
  int i = gl_InstanceID % ${YAWS}, j = gl_InstanceID / ${YAWS};
  float a = float( i ) * 6.2831853 / ${YAWS}.0, e = EL[ j ];
  vec3 c = vec3( sin( a ) * cos( e ), sin( e ), cos( a ) * cos( e ) ), r = vec3( cos( a ), 0.0, - sin( a ) ), u = cross( c, r );
  vec3 p = ( leafCard( position, uKeep ) - uBound.xyz ) / uBound.w;
  vT = vec2( dot( p, r ), dot( p, u ) ) * ${MARGIN};
  vec2 tile = ( vec2( float( i ), float( j ) ) + vT * 0.5 + 0.5 ) / vec2( ${YAWS}.0, 4.0 );
  gl_Position = vec4( tile * 2.0 - 1.0, - dot( p, c ) * 0.9, 1.0 );
  vDat = vec4( aDat.x * 255.0, aDat.yzw ); vFuv = uv; vN = normal;
}`;
const BAKE_FRAG = /* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray tFol, tFolN; uniform float uPass, uLeaves, uTwigs, uCut;
${TWIG_GLSL}
varying vec4 vDat; varying vec2 vFuv; varying vec3 vN; varying vec2 vT;
${LEVEL_GLSL}
void main() {
  if ( max( abs( vT.x ), abs( vT.y ) ) > 0.995 ) discard;
  float layer = floor( vDat.x + 0.5 );
  bool leaf = layer < uLeaves - 0.5;
  vec3 c = texture( tFol, vec3( vFuv, layer ) ).rgb, n = texture( tFolN, vec3( vFuv, layer ) ).xyz;
  if ( leaf && n.z < ( layer > uTwigs - 0.5 ? twigCut( leafLevel() ) : uCut ) ) discard;
  if ( uPass < 0.5 ) gl_FragColor = vec4( sqrt( c * ( leaf ? 1.0 : mix( 0.55, 1.0, vDat.w ) ) ), 1.0 );
  else {
    vec2 nm = n.xy * vec2( 2.0, -2.0 ) + vec2( -1.0, 1.0 );
    gl_FragColor = vec4( normalize( vN + vec3( nm.x, nm.y, - nm.x ) * 0.75 + vec3( 0.0, 1e-3, 0.0 ) ) * 0.5 + 0.5, leaf ? mix( 0.15, 1.0, vDat.w * vDat.w ) : 0.0 );
  }
}`;

export const bakeMaterial = (): THREE.ShaderMaterial => new THREE.ShaderMaterial({ vertexShader: BAKE_VERT, fragmentShader: BAKE_FRAG, side: THREE.DoubleSide });
export interface ImpostorSource { geometry: THREE.BufferGeometry; keep: number; cut: number; center: THREE.Vector3; radius: number; }

export class ImpostorAtlas {
  readonly color: THREE.WebGLArrayRenderTarget;
  readonly normal: THREE.WebGLArrayRenderTarget;
  private readonly sources: ImpostorSource[];
  constructor(sources: ImpostorSource[]) {
    this.sources = sources;
    const make = (tile: number) => {
      const t = new THREE.WebGLArrayRenderTarget(YAWS * tile, 4 * tile, Math.max(1, sources.length));
      t.texture.minFilter = THREE.LinearMipmapLinearFilter;
      t.texture.magFilter = THREE.LinearFilter;
      t.texture.generateMipmaps = false;
      t.texture.anisotropy = 4;
      return t;
    };
    const tile = phone.on ? PHONE_TILE : TILE;
    this.color = make(tile);
    this.normal = make(tile / 2);
  }
  bake(renderer: THREE.WebGLRenderer, plants: PlantUniforms) {
    const mat = bakeMaterial();
    mat.uniforms = { ...plants, uPass: { value: 0 }, uKeep: { value: 1 }, uCut: { value: 0 }, uBound: { value: new THREE.Vector4() } };
    const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(), mesh = new THREE.Mesh(new THREE.InstancedBufferGeometry(), mat);
    mesh.frustumCulled = false;
    scene.add(mesh);
    const keep = { rt: renderer.getRenderTarget(), face: renderer.getActiveCubeFace(), mip: renderer.getActiveMipmapLevel(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), auto: renderer.shadowMap.autoUpdate, clear: renderer.autoClear, tone: renderer.toneMapping };
    renderer.shadowMap.autoUpdate = false;
    renderer.autoClear = true;
    renderer.toneMapping = THREE.NoToneMapping;
    const geos: THREE.InstancedBufferGeometry[] = [];
    this.sources.forEach((s, layer) => {
      const g = new THREE.InstancedBufferGeometry();
      g.setIndex(s.geometry.index);
      for (const k of ['position', 'normal', 'uv', 'aDat', 'aCard']) g.setAttribute(k, s.geometry.getAttribute(k));
      g.instanceCount = YAWS * ELEVS.length;
      geos.push(g);
      mesh.geometry = g;
      mat.uniforms.uKeep.value = s.keep;
      mat.uniforms.uCut.value = s.cut;
      mat.uniforms.uBound.value.set(s.center.x, s.center.y, s.center.z, s.radius);
      for (const [pass, rt] of [[0, this.color], [1, this.normal]] as const) {
        mat.uniforms.uPass.value = pass;
        renderer.setClearColor(0, 0);
        rt.texture.generateMipmaps = layer === this.sources.length - 1;
        renderer.setRenderTarget(rt, layer);
        renderer.render(scene, cam);
      }
    });
    renderer.setRenderTarget(keep.rt, keep.face, keep.mip);
    renderer.setClearColor(keep.color, keep.alpha);
    renderer.shadowMap.autoUpdate = keep.auto;
    renderer.autoClear = keep.clear;
    renderer.toneMapping = keep.tone;
    for (const g of geos) g.dispose();
    mat.dispose();
  }
  dispose(): void { this.color.dispose(); this.normal.dispose(); }
}

const PARS = /* glsl */`
attribute vec4 iPos;
attribute vec4 iDat;
varying vec2 vQ; varying vec4 vFx; varying vec4 vTile; varying vec2 vMix; varying vec2 vRot;
${ELEV_GLSL}
`;
const VERT = /* glsl */`
vec3 imR, imU, imC;
{
  imC = normalize( cameraPosition - iPos.xyz );
  float el = clamp( asin( clamp( imC.y, -1.0, 1.0 ) ), 0.0, 1.45 ), aw = atan( imC.x, imC.z + 1e-6 );
  imR = vec3( cos( aw ), 0.0, - sin( aw ) );
  imC = vec3( sin( aw ) * cos( el ), sin( el ), cos( aw ) * cos( el ) );
  imU = cross( imC, imR );
  float fa = mod( ( aw - iDat.y ) / 6.2831853, 1.0 ) * ${YAWS}.0, i0 = floor( fa );
  int j = el < EL[ 1 ] ? 0 : el < EL[ 2 ] ? 1 : 2;
  float fe = clamp( ( el - EL[ j ] ) / ( EL[ j + 1 ] - EL[ j ] ), 0.0, 1.0 );
  vTile = vec4( mod( i0, ${YAWS}.0 ), mod( i0 + 1.0, ${YAWS}.0 ), float( j ), iDat.x );
  vMix = vec2( smoothstep( 0.2, 0.8, fa - i0 ), smoothstep( 0.2, 0.8, fe ) );
  vQ = position.xy;
  vRot = vec2( cos( iDat.y ), sin( iDat.y ) );
  vFx = vec4( iDat.w, floor( iDat.z ) / 255.0, fract( iDat.z ), 0.0 );
}`;
const FRAG_PARS = /* glsl */`
varying vec2 vQ; varying vec4 vFx; varying vec4 vTile; varying vec2 vMix; varying vec2 vRot;
uniform sampler2DArray tImC, tImN;
float leafAo; float leafThin;
${DITHER_GLSL}
vec3 imUv( float i, float j ) { return vec3( ( vec2( i, j ) + clamp( vQ * 0.5 + 0.5, 0.004, 0.996 ) ) / vec2( ${YAWS}.0, 4.0 ), vTile.w ); }
vec4 imTex( sampler2DArray t ) {
  vec2 dx = dFdx( vQ ) * 0.5 / vec2( ${YAWS}.0, 4.0 ), dy = dFdy( vQ ) * 0.5 / vec2( ${YAWS}.0, 4.0 );
#ifdef HD_LITE
  float pick = ign( gl_FragCoord.xy );
  return textureGrad( t, imUv( vMix.x > pick ? vTile.y : vTile.x, vMix.y > pick ? vTile.z + 1.0 : vTile.z ), dx, dy );
#endif
  vec4 a = mix( textureGrad( t, imUv( vTile.x, vTile.z ), dx, dy ), textureGrad( t, imUv( vTile.y, vTile.z ), dx, dy ), vMix.x );
  if ( vMix.y > 0.01 ) a = mix( a, mix( textureGrad( t, imUv( vTile.x, vTile.z + 1.0 ), dx, dy ), textureGrad( t, imUv( vTile.y, vTile.z + 1.0 ), dx, dy ), vMix.x ), vMix.y );
  return a;
}
`;
type Sheets = Record<'color' | 'normal', { texture: THREE.Texture }>;
export function makeImpostorMaterial(atlas: Sheets): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  m.name = 'treeImpostor';
  m.userData.backlit = true;
  patchMaterial(m, 'impostor', (s) => {
    Object.assign(s.uniforms, { tImC: { value: atlas.color.texture }, tImN: { value: atlas.normal.texture } });
    let v = after(s.vertexShader, 'common', PARS);
    v = v.replace('#include <beginnormal_vertex>', `${VERT}\nvec3 objectNormal = imC;`);
    v = v.replace('#include <begin_vertex>', 'vec3 transformed = iPos.xyz + ( imR * position.x + imU * position.y ) * iPos.w;');
    s.vertexShader = v;
    let f = after(s.fragmentShader, 'common', FRAG_PARS);
    f = after(f, 'lights_physical_pars_fragment', /* glsl */`${LEAF_LIGHT_GLSL}
vec3 crownN;
void RE_Direct_Crown( in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  directLight.color *= mix( vFx.z, 1.0, smoothstep( -0.2, 0.8, dot( crownN, directLight.direction ) ) );
  RE_Direct_Leaf( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Crown`);
    f = after(f, 'map_fragment', /* glsl */`
      if ( faded( vFx.x ) ) discard;
      vec4 ic = imTex( tImC );
      if ( ic.a < 0.42 ) discard;
      float cov = 1.0 / max( ic.a, 0.05 );
      vec4 inr = imTex( tImN ) * cov;
      ic.rgb *= cov;
      bool needles = abs( fract( vTile.w ) - 0.25 ) < 0.1;
      leafAo = inr.a; float bark = 1.0 - smoothstep( 0.04, 0.14, leafAo ); leafAo = mix( leafAo, 0.7, bark ); leafThin = ( needles ? 0.15 : 1.0 ) * ( 1.0 - bark );
      diffuseColor.rgb = 0.86 * ic.rgb * ic.rgb * mix( vec3( 0.84, 0.95, 0.88 ), vec3( 1.16, 1.04, 0.86 ), vFx.y );
      ${frost('mix( 0.28, 0.72, leafAo ) * ( 1.0 - bark * 0.6 )')}`);
    f = f.replace('#include <normal_fragment_maps>', /* glsl */`
      vec3 ln = inr.xyz * 2.0 - 1.0;
      ln = vec3( ln.x * vRot.x + ln.z * vRot.y, ln.y, - ln.x * vRot.y + ln.z * vRot.x );
      normal = normalize( ( viewMatrix * vec4( ln, 0.0 ) ).xyz + vec3( 0.0, 0.0, 1e-3 ) );
      crownN = normal;
      nonPerturbedNormal = normalize( mix( normal, ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz, ( needles ? 0.3 : 0.75 ) * leafAo ) );`);
    f = before(f, 'lights_fragment_begin', 'nonPerturbedNormal = crownN;');
    f = after(f, 'aomap_fragment', 'reflectedLight.indirectDiffuse *= mix( 0.35, 1.0, leafAo ); reflectedLight.indirectSpecular *= leafAo * leafAo * 0.22;');
    s.fragmentShader = f;
  });
  return m;
}
export function makeImpostorDepthMaterial(atlas: Sheets): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  patchMaterial(m, 'impostorDepth', (s) => {
    s.uniforms.tImC = { value: atlas.color.texture };
    s.vertexShader = after(s.vertexShader, 'common', PARS).replace('#include <begin_vertex>', `
      vec3 toCam = vec3( viewMatrix[ 0 ][ 2 ], viewMatrix[ 1 ][ 2 ], viewMatrix[ 2 ][ 2 ] );
      ${VERT.replace('normalize( cameraPosition - iPos.xyz )', 'toCam')}
      vec3 transformed = iPos.xyz + ( imR * position.x + imU * position.y ) * iPos.w - toCam * iPos.w * 0.45;`);
    s.fragmentShader = after(after(s.fragmentShader, 'common', `varying vec2 vQ; varying vec4 vFx; varying vec4 vTile; varying vec2 vMix; varying vec2 vRot; uniform sampler2DArray tImC;
      ${DITHER_GLSL}
      vec3 imUv( float i, float j ) { return vec3( ( vec2( i, j ) + clamp( vQ * 0.5 + 0.5, 0.004, 0.996 ) ) / vec2( ${YAWS}.0, 4.0 ), vTile.w ); }`), 'map_fragment',
      'if ( faded( vFx.x ) || texture( tImC, imUv( vMix.x > 0.5 ? vTile.y : vTile.x, vMix.y > 0.5 ? vTile.z + 1.0 : vTile.z ) ).a < 0.4 ) discard;');
  });
  return m;
}
const QUAD = new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3);
export function impostorGeometry(pos: Float32Array, dat: Float32Array): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', QUAD);
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('iPos', new THREE.InstancedBufferAttribute(pos, 4));
  g.setAttribute('iDat', new THREE.InstancedBufferAttribute(dat, 4));
  g.instanceCount = pos.length / 4;
  return g;
}
export const impostorHalf = (r: number): number => r / MARGIN;
