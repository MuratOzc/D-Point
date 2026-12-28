import * as THREE from 'three';
import type { VehicleState } from '../../../core/types/state.ts';
import { getDef } from '../../../content/index.ts';

const COUNT = 4, FLOATS = 12, REACH_M = 90;
export const hullBoxes = new Float32Array(COUNT * FLOATS);

const up = new THREE.Vector3(), ahead = new THREE.Vector3();
export function shelterUnder(vehicles: Iterable<VehicleState>, eye: THREE.Vector3): void {
  const near: { v: VehicleState; d: number }[] = [];
  for (const v of vehicles) {
    const d = v.pos.distanceTo(eye);
    if (d < REACH_M && getDef(v.defId).kind === 'ground') near.push({ v, d });
  }
  near.sort((a, b) => a.d - b.d);
  hullBoxes.fill(0);
  near.slice(0, COUNT).forEach(({ v, d }, i) => {
    const def = getDef(v.defId);
    if (def.kind !== 'ground') return;
    up.set(0, 1, 0).applyQuaternion(v.quat);
    ahead.set(0, 0, 1).applyQuaternion(v.quat);
    const fade = 1 - THREE.MathUtils.smoothstep(d, REACH_M * 0.7, REACH_M);
    hullBoxes.set([v.pos.x, v.pos.y, v.pos.z, fade, up.x, up.y, up.z, def.dims[0] / 2, ahead.x, ahead.y, ahead.z, def.dims[2] / 2], i * FLOATS);
  });
}

export const HULL_GLSL = /* glsl */ `
uniform vec4 uHull[ ${COUNT * 3} ];
float hdUnderHull( vec3 p ) {
  float open = 1.0;
  for ( int i = 0; i < ${COUNT}; i ++ ) {
    vec4 at = uHull[ i * 3 ], u = uHull[ i * 3 + 1 ], f = uHull[ i * 3 + 2 ];
    if ( at.w <= 0.0 ) break;
    vec3 d = p - at.xyz;
    if ( dot( d, d ) > 60.0 ) continue;
    vec2 q = abs( vec2( dot( d, cross( u.xyz, f.xyz ) ), dot( d, f.xyz ) ) ) - vec2( u.w, f.w );
    float s = length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 );
    open *= 1.0 - at.w * 0.85 * ( 1.0 - smoothstep( - 0.8, 1.5, s ) ) * ( 1.0 - smoothstep( 0.3, 1.0, dot( d, u.xyz ) ) );
  }
  return open;
}`;
export const HULL_LIGHT = /* glsl */ `
#if defined( HD_SUN ) && defined( USE_FOG ) && defined( RE_IndirectDiffuse )
  if ( uHull[ 0 ].w > 0.0 ) {
    float under = hdUnderHull( vFogRel + cameraPosition );
    #ifdef HD_LITE
      reflectedLight.directDiffuse *= under;
      reflectedLight.directSpecular *= under;
    #endif
    irradiance *= under;
    iblIrradiance *= under;
    #ifdef RE_IndirectSpecular
      radiance *= under;
      clearcoatRadiance *= under;
    #endif
  }
#endif`;
