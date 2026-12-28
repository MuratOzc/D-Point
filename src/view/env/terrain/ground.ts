import * as THREE from 'three';
import { MIRROR_GLSL, mirror } from '../../gpu/mirror.ts';
import type { Layout as Whole } from './layout.ts';
import { lookOf, type MapLook } from '../maps/index.ts';
import { BAKED_GROUND_MAIN, BAKED_GROUND_PARS } from './bakedGround.ts';
import { LEDGE_PARS, LEDGE_POINT, VERTEX_PARS, boreDefines, gridDefines, wideDefines } from './grid.ts';
import { groundShader } from './shader.ts';
import { WIDE_BAKE } from './wideBake.ts';
import { soilDefines } from './soilGlsl.ts';
import { soilsOf } from './textures.ts';

export type Uniforms = Record<string, THREE.IUniform>;
type Layout = Omit<Whole, 'ledges' | 'iceFields'>;
export const POOLED = /* glsl */ `
#ifndef HD_LITE
if ( pooled > 0.02 ) {
  vec3 toEye = normalize( cameraPosition - vWp ), ray = reflect( - toEye, calm );
  ray.y = max( ray.y, 0.01 );
  vec4 seen = mirrorAt( vWp, normalize( ray ), gDist );
  reflectedLight.indirectSpecular = mix( reflectedLight.indirectSpecular, seen.rgb * ( 0.03 + 0.97 * pow( 1.0 - max( dot( calm, toEye ), 0.0 ), 5.0 ) ), seen.a * pooled );
}
#endif`;

export function groundMaterial(u: Uniforms, map: Layout | null = null, look: MapLook = lookOf(map?.id ?? 'valley'), ledge = false): THREE.MeshStandardMaterial {
  // The ground is drawn after the vehicles, and at 2.5 km the depth buffer is 1.5 m coarse: with "less or equal" it would cover far tanks.
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, depthFunc: THREE.LessDepth });
  const code = groundShader(look);
  m.userData.dry = true;
  Object.assign((m.defines ??= {}), gridDefines(map), boreDefines(map), soilDefines(soilsOf(look)), wideDefines(look), ledge ? { LEDGE: '' } : {});
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, mirror);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${ledge ? LEDGE_PARS : VERTEX_PARS}`).replace('#include <beginnormal_vertex>', ledge ? 'vec3 objectNormal = normal;' : 'vec3 objectNormal = vec3( 0.0, 1.0, 0.0 );').replace('#include <begin_vertex>', ledge ? LEDGE_POINT : 'vec3 transformed = patchPoint();\nvWp = transformed;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${code.pars}\n#ifndef HD_LITE\n${MIRROR_GLSL}\n#endif`)
      .replace('#include <map_fragment>', code.main)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = g.r;')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize( ( viewMatrix * vec4( baseN, 0.0 ) ).xyz );\nvec3 nonPerturbedNormal = normal;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( detailN, 0.0 ) ).xyz );')
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= tAO;\nreflectedLight.indirectSpecular *= tAO * tAO;${POOLED}`);
  };
  m.customProgramCacheKey = () => `terrain-ground${ledge ? '-ledge' : ''}${code.pars.length}:${code.main.length}:${look.glsl?.before ?? ''}${look.glsl?.after ?? ''}${look.glsl?.cover ?? ''}`;
  return m;
}
/** `whole`: its sheets were drawn with the map's own snow in them. */
export function bakedGroundMaterial(u: Uniforms, map: Layout | null = null, look: MapLook = lookOf(map?.id ?? 'valley'), whole = false): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, depthFunc: THREE.LessDepth });
  m.userData.dry = true;
  Object.assign((m.defines ??= {}), gridDefines(map), boreDefines(map), { WIDE_BAKE: WIDE_BAKE.toFixed(1) }, wideDefines(look), whole && look.glsl?.cover !== undefined ? { OWN_COVER: '' } : {});
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX_PARS}`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( 0.0, 1.0, 0.0 );').replace('#include <begin_vertex>', 'vec3 transformed = patchPoint();\nvWp = transformed;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${BAKED_GROUND_PARS}`)
      .replace('#include <map_fragment>', BAKED_GROUND_MAIN)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gr;')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize( ( viewMatrix * vec4( baseN, 0.0 ) ).xyz );\nvec3 nonPerturbedNormal = normal;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( detailN, 0.0 ) ).xyz );')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= tAO;\nreflectedLight.indirectSpecular *= tAO * tAO;');
  };
  m.customProgramCacheKey = () => `terrain-ground-baked${look.wide?.dunes ? '-dunes' : ''}`;
  return m;
}
export function groundDepth(u: Uniforms, map: Layout | null = null): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  Object.assign((m.defines ??= {}), gridDefines(map));
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX_PARS}`).replace('#include <begin_vertex>', 'vec3 transformed = patchPoint();');
  };
  m.customProgramCacheKey = () => 'terrain-depth';
  return m;
}
