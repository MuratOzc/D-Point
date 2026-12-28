import { QUAY_FLOOR, QUAY_PARS } from './coast/ground.ts';
import { life } from './coast/life.ts';
import type { WaterLook } from '../terrain/water.ts';
import { fieldsGlsl } from '../terrain/wideGlsl.ts';
import type { MapLook } from './index.ts';

const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const lee = (x: number, z: number) => 0.86 * smooth(-1115, -1060, x) * smooth(-285, -235, z) * (1 - smooth(120, 235, z - 0.35 * (x + 900)));
const WATER = { shallow: [0.040, 0.092, 0.074], deep: [0.007, 0.020, 0.020], clarity: 4, swell: 0.5, swellDir: [0.97, 0.24], chop: 0.8, foam: 1, storm: 4.2, lee } satisfies Partial<WaterLook>;
const BEYOND = /* glsl */ `
if ( beyond > 0.0 && wd.a > 0.02 ) {
  Plot o = plotAt( P );
  float sown = step( plotHash( o.row, o.col, 6 ), 0.55 ), calm = 1.0 - smoothstep( 45.0, 150.0, gFoot ), k = beyond * calm * smoothstep( 0.35, 0.6, wd.a + ( q0.g - 0.5 ) * 0.2 ) * smoothstep( 2.0, 4.5, o.edge );
  if ( sown > 0.5 && inside < 0.5 ) {
    if ( o.id < 0.24 ) { s0.g = min( 1.0, s0.g + 0.85 * k ); dry *= 1.0 - k; }
    else { s1.b = min( 1.0, s1.b + k ); plot = o.id; wideCrop = o.id < 0.46 ? 2.0 : o.id < 0.64 ? 1.0 : o.id < 0.72 ? 7.0 : o.id < 0.88 ? 6.0 : 5.0; }
  }
  rims = plotRims( o, P, gFoot, ( q0.r - 0.5 ) * 1.2 ) * smoothstep( 0.4, 0.6, wd.a );
}`;
const ROWS_BEYOND = /* glsl */ `
if ( beyond > 0.0 && wd.a > 0.02 && inside < 0.5 && wideCrop < 0.0 && s0.g > 0.5 ) {
  float vines = smoothstep( 0.35, 0.65, 0.5 + 0.5 * sin( dot( P, uField.xy ) * 2.2 ) );
  g.c = mix( g.c, uCrown[ 1 ], beyond * 0.6 * mix( vines, 0.45, smoothstep( 0.6, 1.6, gFoot ) ) * smoothstep( 0.5, 0.8, s0.g ) );
}
if ( rims.x > 0.01 ) g.c = mix( g.c, mix( uCrown[ 0 ], uCrown[ 1 ], q0.b ), beyond * rims.x * smoothstep( 0.40, 0.56, q1.a * 0.5 + q0.a * 0.5 ) * 0.9 );`;
export const look: MapLook = {
  soil: { sand: {}, pave: {}, lush: { mean: [0.135, 0.125, 0.05] }, litter: { mean: [0.135, 0.108, 0.062], grain: [1 / 2.4, 0.9, 0.94, 0.35] } },
  wide: { from: 1240, dry: 0, lane: 2.3, road: 3.6, tone: [0.72, 0.72, 0.74] },
  glsl: { pars: `${QUAY_PARS}${fieldsGlsl(7, 132)}`, before: BEYOND, after: `${QUAY_FLOOR}${ROWS_BEYOND}` },
  water: WATER,
  extras: life(WATER),
  tint: { crag: [1.6, 1.62, 1.58] },
  grass: { species: 'macchia', height: 0.8, density: 0.6 },
  props: {
  },
};
