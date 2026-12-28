import { extras } from './city/extras.ts';
import { farmGlsl } from '../terrain/farmGlsl.ts';
import type { MapLook } from './index.ts';

const BEYOND = /* glsl */ `
float built = 0.0;
if ( beyond > 0.0 ) {
  float r = length( P ) + ( q2.r - 0.5 ) * 520.0;
  vec4 p1 = ( texture2D( tNoise, P / 328.0 + 0.7 ) - 0.5 ) * 1.7, p2 = ( texture2D( tNoise, PR / 184.0 ) - 0.5 ) * 1.7;
  built = beyond * ( 1.0 - smoothstep( 1250.0, 1750.0, r ) );
  float yards = beyond * 0.4 * ( 1.0 - smoothstep( 1500.0, 3300.0, r ) ) * smoothstep( -0.1, 0.4, p1.a );
  s0.g = min( 1.0, s0.g + max( 0.62 * built, yards ) );
  s0.b = min( 1.0, s0.b + built * clamp( 0.2 + 0.9 * p2.r + 0.5 * p1.g, 0.0, 0.8 ) );
  s1.r = min( 1.0, s1.r + built * 0.7 * smoothstep( 0.15, 0.5, - p2.r ) );
  if ( wd.a > 0.02 ) {
    Tilth o = tilthAt( P, gFoot, ( q0.r - 0.5 ) * 1.2 );
    float calm = 1.0 - smoothstep( 45.0, 150.0, gFoot ), k = beyond * calm * smoothstep( 0.35, 0.6, wd.a ) * smoothstep( 1.2, 3.5, o.edge );
    tint = mix( tint, o.id, beyond * wd.a * calm );
    if ( o.kind == 1.0 ) dry = mix( dry, 0.95, k );
    else if ( o.kind == 0.0 ) dry = mix( dry, 0.15, k * 0.8 );
    else if ( o.kind == 2.0 ) { s0.g = min( 1.0, s0.g + k * 0.9 ); }
    else if ( o.kind == 3.0 && inside < 0.5 ) { s1.b = min( 1.0, s1.b + k ); wideCrop = o.id < 0.6 ? 2.0 : o.id < 0.8 ? 3.0 : 4.0; }
    if ( inside < 0.5 ) { plot = o.id; way = o.way; turned = o.turned; }
    rims = o.rims * smoothstep( 0.4, 0.6, wd.a );
  }
}`;
const STREETS_BEYOND = /* glsl */ `
float town = smoothstep( 690.0, 1000.0, rimward + ( q2.g - 0.5 ) * 260.0 ) * ( 1.0 - smoothstep( 1250.0, 1750.0, length( P ) + ( q2.r - 0.5 ) * 520.0 ) );
if ( town > 0.02 ) {
  float dust = ( 1.0 - smoothstep( 900.0, 1330.0, rimward + ( q2.b - 0.5 ) * 300.0 ) ) * beyond;
  g.c = mix( g.c, uTint[ L_PAVE ] * ( 1.1 + 0.4 * q0.r ), 0.55 * dust * smoothstep( 0.60, 0.68, q1.g * 0.55 + texture2D( tNoise, PR / 180.0 ).b * 0.45 ) );
  vec2 lot = abs( fract( vec2( P.x - 14.0 * sin( P.y / 160.0 ) + 1500.0, P.y - 12.0 * sin( P.x / 190.0 ) + 1469.0 ) / vec2( 80.0, 62.0 ) + 0.5 ) - 0.5 ) * vec2( 80.0, 62.0 );
  float street = town * wideLine( min( lot.x, lot.y ), 3.4, gFoot );
  g.c = mix( g.c, vec3( 0.105, 0.101, 0.095 ) * ( 0.8 + 0.4 * q1.r ), street * 0.75 );
}
if ( rims.x > 0.01 ) g.c = mix( g.c, mix( uCrown[ 0 ], uCrown[ 1 ], q0.b ), beyond * rims.x * smoothstep( 0.24, 0.42, q1.a * 0.5 + q0.a * 0.5 ) * 0.9 );`;

export const look: MapLook = {
  soil: {
    pave: { mean: [0.165, 0.161, 0.153] }, cobble: { mean: [0.135, 0.131, 0.122] }, dirt: { mean: [0.148, 0.138, 0.121] }, gravel: { mean: [0.182, 0.175, 0.162] }, lush: { mean: [0.08, 0.086, 0.042] }, dry: { mean: [0.138, 0.126, 0.088] },
    litter: { file: 'city_rubble.webp', mean: [0.19, 0.147, 0.124], grain: [1 / 4, 1, 0.9, 1] },
    furrow: { file: 'gravel', mean: [0.088, 0.085, 0.081], grain: [1 / 2.4, 0.9, 0.86, 1], way: 'turn' },
  },
  wide: { from: 640, dry: -0.05, lane: 2.6, laneFrom: 700, laneTone: [0.8, 0.76, 0.72], road: 5, tone: [0.55, 0.55, 0.56], deep: [0.018, 0.024, 0.02] },
  glsl: { pars: farmGlsl(21), before: BEYOND, after: STREETS_BEYOND },
  crown: [[0.05, 0.043, 0.028], [0.13, 0.1, 0.055], [0.045, 0.05, 0.03]],
  damp: 0.9,
  water: { shallow: [0.055, 0.062, 0.042], deep: [0.018, 0.024, 0.02], clarity: 0.9, swell: 0, chop: 0.25, foam: 0.1 },
  grass: { species: 'steppe', height: 0.7, density: 0.7, low: [0.036, 0.038, 0.016], tip: [0.098, 0.098, 0.044], dryLow: [0.06, 0.05, 0.024], dryTip: [0.15, 0.125, 0.066], reeds: false },
  extras,
};
