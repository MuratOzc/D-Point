import * as THREE from 'three';
import { QUARRY } from '../../../world/maps/valley/layout.ts';
import { farmGlsl } from '../terrain/farmGlsl.ts';
import type { MapLook } from './index.ts';

const SEED = 44;
const FIELDS_BEYOND = /* glsl */ `
if ( beyond > 0.0 && wd.a > 0.02 ) {
  Tilth o = tilthAt( P, gFoot, ( q0.r - 0.5 ) * 1.2 );
  float farm = wd.a, calm = 1.0 - smoothstep( 50.0, 170.0, gFoot ), k = beyond * calm * smoothstep( 0.35, 0.6, farm + ( q0.g - 0.5 ) * 0.2 ) * smoothstep( 1.2, 3.5, o.edge );
  tint = mix( tint, o.id, beyond * farm * calm );
  if ( o.kind == 1.0 ) dry = mix( dry, 0.95, k );
  else if ( o.kind == 0.0 ) dry = mix( dry, 0.1, k * 0.8 );
  else if ( o.kind == 2.0 ) s1.g = min( 1.0, s1.g + k );
  else if ( o.kind == 3.0 && inside < 0.5 ) { s1.b = min( 1.0, s1.b + k ); wideCrop = o.id < 0.3 ? 1.0 : o.id < 0.48 ? 2.0 : o.id < 0.62 ? 6.0 : o.id < 0.76 ? 3.0 : o.id < 0.9 ? 4.0 : 5.0; }
  if ( inside < 0.5 ) { plot = o.id; way = o.way; turned = o.turned; }
  rims = o.rims * smoothstep( 0.4, 0.6, farm );
}`;
const HEDGES_BEYOND = /* glsl */ `
if ( rims.x > 0.01 ) { float w = beyond * rims.x * smoothstep( 0.24, 0.42, q1.a * 0.5 + q0.a * 0.5 ); g.c = mix( g.c, mix( uCrown[ 0 ], uCrown[ 1 ], q0.b ), w * 0.9 ); }`;

export const look: MapLook = {
  soil: { pave: { mean: [0.15, 0.139, 0.12] } },
  wide: { from: 1660, dry: -0.02, lane: 2.3, road: 3.1, tone: [1, 1, 1] },
  glsl: {
    pars: `uniform vec4 uQuarry;\n${farmGlsl(SEED)}`,
    before: `pale = 1.0 - smoothstep( uQuarry.z * 0.75, uQuarry.z * 1.1, distance( P, uQuarry.xy ) );${FIELDS_BEYOND}`,
    after: HEDGES_BEYOND,
  },
  uniforms: () => ({ uQuarry: { value: new THREE.Vector4(QUARRY.x, QUARRY.z, 300, 0) } }),
};
