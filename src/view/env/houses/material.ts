import * as THREE from 'three';
import { grainMap } from '../../gpu/grain.ts';
import { after, patchMaterial } from '../patch.ts';
import { DITHER_GLSL } from '../plants/foliageMaterial.ts';
import { VARY, shade } from './facade.ts';
import { HOLE_GLSL } from './holes.ts';
import { MOVE, PARS, STATE } from './state.ts';
import { LAYER_NAMES, LAYER_SIZES } from './surfaces.ts';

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

function fade(s: THREE.WebGLProgramParametersWithUniforms) {
  s.fragmentShader = s.fragmentShader.replace('void main() {', `flat varying float vFade;\n${DITHER_GLSL}\nvoid main() {\n  if ( faded( vFade ) ) discard;`);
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
