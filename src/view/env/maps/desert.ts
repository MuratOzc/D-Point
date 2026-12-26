import * as THREE from 'three';
import { PLANT } from '../../../world/maps/desert/layout.ts';
import { extras } from './desert/extras.ts';
import { ARID_ART } from './desert/props.ts';
import type { MapLook } from './index.ts';

const AFTER = /* glsl */ `
{
  const vec2 W = vec2( 0.9553, 0.2955 ), S = vec2( -0.2955, 0.9553 );
  float dune = smoothstep( 0.3, 0.85, s4.r ), up = dot( P, W ), over = dot( P, S );
  if ( dune > 0.0 ) {
    float lee = smoothstep( 0.17, 0.36, dot( baseN.xz, W ) ) * dune, fade = 1.0 - smoothstep( 0.3, 1.5, gFoot );
    float ph = up * 1.55 + 2.6 * q0.r + 7.0 * q1.g + 0.12 * over, crestw = pow( 0.5 + 0.5 * sin( ph ), 2.0 );
    float strong = dune * ( 1.0 - lee ) * smoothstep( 0.35, 0.7, q1.a );
    g.n *= mix( 1.0, mix( 0.35, 1.15, q1.b ), dune );
    g.n -= W * cos( ph ) * 0.34 * strong * fade;
    g.c *= 1.0 + ( crestw - 0.45 ) * 0.16 * strong;
    g.c *= mix( vec3( 1.0 ), mix( vec3( 1.10, 1.06, 1.0 ), vec3( 0.97, 0.84, 0.69 ), smoothstep( 0.3, 0.72, q2.g * 0.7 + q1.r * 0.3 ) ), dune );
    float tongue = texture2D( tNoise, vec2( over / 5.3, up / 74.0 ) ).r;
    g.n = mix( g.n, g.n * 0.12 + S * ( tongue - 0.5 ) * 0.35, lee );
    g.c *= mix( 1.0, 0.95 + 0.2 * tongue, lee );
  } else {
    float worn = smoothstep( 0.52, 0.78, q1.b * 0.6 + q0.b * 0.4 );
    g.c = mix( g.c, g.c * vec3( 0.80, 0.75, 0.70 ), worn * ( 1.0 - litter ) );
  }
  vec2 y = P - uYard.xy;
  y = vec2( y.x * uYard.z - y.y * uYard.w, y.x * uYard.w + y.y * uYard.z );
  float yard = ( 1.0 - smoothstep( 118.0, 134.0, abs( y.x ) + 16.0 * ( q1.r - 0.5 ) ) ) * ( 1.0 - smoothstep( 98.0, 114.0, abs( y.y ) + 16.0 * ( q1.g - 0.5 ) ) ) * inside;
  if ( yard > 0.0 ) {
    vec2 slab = floor( y / 5.0 ), jt = abs( fract( y / 5.0 ) - 0.5 ), area = floor( y / 25.0 );
    float laid = step( 0.46, fract( sin( dot( area, vec2( 12.99, 78.23 ) ) ) * 43758.5 ) ) * step( 0.1, fract( sin( dot( slab, vec2( 41.3, 17.7 ) ) ) * 23421.6 ) );
    float seam = smoothstep( 0.482, 0.494, max( jt.x, jt.y ) ) * ( 1.0 - smoothstep( 0.05, 0.4, gFoot ) );
    Soil c = soil( L_TARMAC, P );
    c.c *= vec3( 2.75, 2.35, 1.85 ) * ( 0.84 + 0.3 * fract( sin( dot( slab, vec2( 9.1, 57.3 ) ) ) * 31337.7 ) ) * ( 1.0 - 0.5 * seam );
    float w = yard * laid * ( 1.0 - smoothstep( 0.46, 0.60, q0.r * 0.55 + q1.a * 0.45 ) * 0.92 );
    g.c = mix( g.c, c.c, w ); g.n = mix( g.n, c.n * 0.8, w ); g.r = mix( g.r, 0.86, w );
    float oil = smoothstep( 0.60, 0.70, q1.b * 0.55 + q0.g * 0.45 ) * yard;
    g.c = mix( g.c, g.c * vec3( 0.24, 0.20, 0.17 ), oil * 0.85 ); g.r = mix( g.r, 0.62, oil );
    g.c *= 1.0 - 0.22 * yard * smoothstep( 0.4, 0.7, q1.r );
  }
}`;

export const look: MapLook = {
  soil: {
    lush: { file: 'arid_reg.webp', mean: [0.225, 0.163, 0.11], grain: [1 / 2.1, 0.9, 0.95, 0.95], way: 'turn' },
    dry: { file: 'arid_hard.webp', mean: [0.325, 0.222, 0.132], grain: [1 / 2.6, 0.85, 0.95, 0.9], way: 'turn' },
    dirt: { file: 'arid_earth.webp', mean: [0.28, 0.19, 0.115], grain: [1 / 3.2, 0.9, 0.95, 0.9] },
    litter: { file: 'litter', mean: [0.15, 0.104, 0.056], grain: [1 / 2.4, 0.9, 0.94, 0.8] },
    mud: { file: 'arid_clay.webp', mean: [0.355, 0.272, 0.184], grain: [1 / 1.7, 1, 0.9, 0.9] },
    gravel: { file: 'arid_pebble.webp', mean: [0.25, 0.192, 0.138], grain: [1 / 1.15, 1, 0.9, 1] },
    rock: { file: 'arid_rock.webp', mean: [0.31, 0.175, 0.104], grain: [1 / 5.5, 1.2, 0.9, 1] },
    sand: { file: 'arid_sand.webp', mean: [0.44, 0.288, 0.148], grain: [1 / 2.7, 0.9, 0.96, 0.9] },
    pave: { mean: [0.33, 0.245, 0.165] },
    cobble: { mean: [0.31, 0.23, 0.155] },
  },
  glsl: {
    pars: 'uniform vec4 uYard;',
    before: /* glsl */ `if ( rimward > 1740.0 ) {
  vec4 d0 = texture2D( tNoise, P / 4100.0 + 0.37 ), d1 = texture2D( tNoise, PR / 1500.0 + 0.11 );
  float bare = smoothstep( 0.0, 0.07, d0.r * 0.55 + d1.b * 0.45 + ( q1.r - 0.5 ) * 0.05 - 0.59 - 0.05 * smoothstep( 3000.0, 6500.0, rimward ) ) * smoothstep( 1740.0, 1980.0, rimward + ( q2.r - 0.5 ) * 260.0 );
  if ( beyond > 0.0 ) {
  float crust = smoothstep( 0.54, 0.76, texture2D( tNoise, P / 2600.0 + 0.7 ).g * 0.62 + q2.b * 0.26 + ( q0.r + q1.g ) * 0.06 );
  s4.r = min( 1.0, s4.r + smoothstep( 0.08, 0.6, sf.g ) * ( 1.0 - 0.75 * crust ) * beyond );
  }
  s4.r *= 1.0 - bare;
  dry = mix( dry, 0.35 + 0.5 * q1.g, bare * 0.8 );
}`,
    after: AFTER,
  },
  wide: { from: 2130, dry: 0, lane: 2.8, laneFrom: 2130, road: 4, tone: [0.62, 0.62, 0.64], dunes: true },
  uniforms: () => ({ uYard: { value: new THREE.Vector4(PLANT.x, PLANT.z, Math.cos(PLANT.a), Math.sin(PLANT.a)) } }),
  grass: { species: 'dune', height: 0.6, density: 0.34 },
  props: ARID_ART,
  extras,
};
