import * as THREE from 'three';
import { QUARRY } from '../../../world/maps/valley/layout.ts';
import type { MapLook } from './index.ts';

export const look: MapLook = {
  soil: { pave: { mean: [0.15, 0.139, 0.12] } },
  glsl: {
    pars: 'uniform vec4 uQuarry;',
    before: 'pale = 1.0 - smoothstep( uQuarry.z * 0.75, uQuarry.z * 1.1, distance( P, uQuarry.xy ) );',
  },
  uniforms: () => ({ uQuarry: { value: new THREE.Vector4(QUARRY.x, QUARRY.z, 300, 0) } }),
};
