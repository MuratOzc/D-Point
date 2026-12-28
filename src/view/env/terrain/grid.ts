import { CROPS, CROP_STEP } from '../../../world/terrain/ground.ts';
import type { V3 } from '../../../core/types/ids.ts';
import type { MapLook } from '../maps/index.ts';
import type { Layout } from './layout.ts';

export function gridDefines(map: Pick<Layout, 'core' | 'splat'> | null): Record<string, string> {
  const { half, n, cell } = map?.core ?? { half: 2176, n: 2177, cell: 2 }, s = map?.splat ?? { n: 1089, cell: 4 };
  const f = (v: number) => v.toFixed(1);
  return { CORE_HALF: f(half), CORE_N: f(n), CORE_CELL: f(cell), SPLAT_N: f(s.n), SPLAT_CELL: f(s.cell), CROP_STEP: f(CROP_STEP), LAVENDER: String(CROPS.indexOf('lavender')) };
}
export function boreDefines(map: Pick<Layout, 'bores'> | null): Record<string, string> {
  const b = map?.bores[0], v = (...n: number[]) => `vec4( ${n.map((q) => q.toFixed(4)).join(', ')} )`;
  return b ? { BORE_AT: v(b.x, b.z, Math.cos(b.yaw), Math.sin(b.yaw)), BORE: v(b.length, b.half, b.y, b.high) } : {};
}
export const BORE_CUT = /* glsl */ `
#ifdef BORE
{
  vec2 to = vWp.xz - BORE_AT.xy, in1 = vec2( to.x * BORE_AT.z - to.y * BORE_AT.w, abs( to.x * BORE_AT.w + to.y * BORE_AT.z ) );
  // Coarse steps of the ground far away bulge out in front of the portal.
  if ( in1.y < BORE.y && in1.x < BORE.x && vWp.y < BORE.z + BORE.w && ( in1.x > 0.0 || in1.x > -12.0 && vWp.y > BORE.z + 0.8 ) ) discard;
}
#endif`;
export function wideDefines({ wide: w }: MapLook): Record<string, string> {
  if (!w) return { WIDE_DRY: '0.0' };
  const v = (c: V3) => `vec3( ${c.map((q) => q.toFixed(4)).join(', ')} )`, at = (n: number) => n.toFixed(2);
  return { WIDE_FROM: at(w.from), WIDE_DRY: `( ${at(w.dry)} )`, ...(w.lane ? { WIDE_LANE: at(w.lane), WIDE_LANE_FROM: at(w.laneFrom ?? 1960), WIDE_LANE_TONE: v(w.laneTone ?? [1.28, 1.24, 1.16]) } : {}), ...(w.road ? { WIDE_ROAD: at(w.road), WIDE_ROAD_TONE: v(w.tone ?? [1, 1, 1]) } : {}), ...(w.dunes ? { WIDE_DUNES: '' } : {}), ...(w.deep ? { RIVER_DEEP: v(w.deep) } : {}) };
}
export const HEIGHT_GLSL = /* glsl */ `
uniform highp sampler2D tH;
uniform highp sampler2D tC;
const float FAR_HALF = 16384.0, FAR_N = 1025.0;
float splineH( vec2 p ) {
#ifdef HD_LITE
  vec2 uv = ( clamp( ( p + FAR_HALF ) / 32.0, vec2( 0.0 ), vec2( FAR_N - 1.0 ) ) + 0.5 ) / FAR_N;
  return textureLod( tC, uv, 0.0 ).r;
#else
  vec2 f = clamp( ( p + FAR_HALF ) / 32.0, vec2( 0.0 ), vec2( FAR_N - 1.001 ) ), b = floor( f ), u = f - b;
  vec2 u2 = u * u, u3 = u2 * u;
  vec2 w0 = ( 1.0 - 3.0 * u + 3.0 * u2 - u3 ) / 6.0, w1 = ( 4.0 - 6.0 * u2 + 3.0 * u3 ) / 6.0, w3 = u3 / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3, a = ( b - 0.5 + w1 / g0 ) / FAR_N, c = ( b + 1.5 + w3 / g1 ) / FAR_N;
  return ( textureLod( tC, a, 0.0 ).r * g0.x + textureLod( tC, vec2( c.x, a.y ), 0.0 ).r * g1.x ) * g0.y
    + ( textureLod( tC, vec2( a.x, c.y ), 0.0 ).r * g0.x + textureLod( tC, c, 0.0 ).r * g1.x ) * g1.y;
#endif
}
bool inCore( vec2 p ) { return max( abs( p.x ), abs( p.y ) ) <= CORE_HALF + 0.01; }
`;

export const VERTEX_PARS = /* glsl */ `
attribute vec4 aNode;
uniform vec3 uCam;
uniform float uReach;
varying vec3 vWp;
${HEIGHT_GLSL}
float gridH( vec2 p ) { return inCore( p ) ? texelFetch( tH, ivec2( ( p + CORE_HALF ) / CORE_CELL + 0.5 ), 0 ).r : splineH( p ); }
/** Odd vertices slide onto the parent level's edges before that level takes over, so neighbours always meet. */
vec3 patchPoint() {
  float s = aNode.z / 32.0;
  vec2 p = aNode.xy + position.xz * s, o = mod( position.xz, 2.0 ) * s;
  float h = gridH( p ), m = clamp( ( distance( vec3( p.x, h, p.y ), uCam ) / ( uReach * aNode.z ) - 0.74 ) / 0.22, 0.0, 1.0 );
  if ( m > 0.0 && o.x + o.y > 0.0 ) h = mix( h, 0.5 * ( gridH( p - o ) + gridH( p + o ) ), m );
  return vec3( p.x, h, p.y );
}
`;

export const LEDGE_PARS = /* glsl */ `
attribute vec2 aFrom;
varying vec3 vWp, vUp;
varying vec2 vFrom;
`;
export const LEDGE_POINT = 'vec3 transformed = position;\nvWp = transformed;\nvUp = normal;\nvFrom = aFrom;';
