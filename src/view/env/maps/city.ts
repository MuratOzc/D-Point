import { extras } from './city/extras.ts';
import type { MapLook } from './index.ts';

export const look: MapLook = {
  soil: {
    pave: { mean: [0.165, 0.161, 0.153] }, cobble: { mean: [0.135, 0.131, 0.122] }, dirt: { mean: [0.148, 0.138, 0.121] }, gravel: { mean: [0.182, 0.175, 0.162] }, lush: { mean: [0.08, 0.086, 0.042] }, dry: { mean: [0.138, 0.126, 0.088] },
    litter: { file: 'city_rubble.webp', mean: [0.19, 0.147, 0.124], grain: [1 / 4, 1, 0.9, 1] },
    furrow: { file: 'gravel', mean: [0.088, 0.085, 0.081], grain: [1 / 2.4, 0.9, 0.86, 1], way: 'turn' },
  },
  glsl: {
    after: /* glsl */`
if ( inside < 0.999 ) {
  float beyond = ( 1.0 - inside ) * ( 1.0 - smoothstep( 1250.0, 1750.0, length( P ) + ( q2.r - 0.5 ) * 520.0 ) );
  g.c = mix( g.c, vec3( 0.14, 0.13, 0.114 ) * ( 0.62 + 0.76 * q1.r ), beyond * 0.88 );
}`,
  },
  crown: [[0.05, 0.043, 0.028], [0.13, 0.1, 0.055], [0.045, 0.05, 0.03]],
  water: { shallow: [0.055, 0.062, 0.042], deep: [0.018, 0.024, 0.02], clarity: 0.9, swell: 0, chop: 0.25, foam: 0.1 },
  grass: { species: 'steppe', height: 0.7, density: 0.7, low: [0.036, 0.038, 0.016], tip: [0.098, 0.098, 0.044], dryLow: [0.06, 0.05, 0.024], dryTip: [0.15, 0.125, 0.066], reeds: false },
  extras,
};
