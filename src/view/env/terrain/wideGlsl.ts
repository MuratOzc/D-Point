import { WIDE, WIDE_STEP } from '../../../world/design/wide.ts';

const f = (v: number) => v.toFixed(3);

export const WIDE_PARS = /* glsl */ `
uniform sampler2D tWide;
#ifndef WIDE_FROM
#define WIDE_FROM 1e6
#endif
#ifndef RIVER_DEEP
#define RIVER_DEEP vec3( 0.020, 0.034, 0.024 )
#endif
struct Plot { float edge, kind, id, row, col, fu, fv, w; };
float wideLine( float d, float half_, float foot ) { float px = max( foot, 0.05 ); return clamp( ( half_ - d ) / px + 0.5, 0.0, 1.0 ) * min( 1.0, 2.0 * half_ / px ); }
`;

export const WIDE_TILT = /* glsl */ `
vec3 wideTilt( vec2 p, float foot, float sand ) {
#ifdef WIDE_DUNES
  if ( sand < 0.05 ) return vec3( 0.0 );
  const vec2 A = vec2( 0.9553, 0.2955 ), B = vec2( 0.6059, 0.7956 );
  vec4 m = texture2D( tNoise, p / 3440.0 ), n = texture2D( tNoise, p / 944.0 + 0.4 );
  float high = sand * clamp( 0.82 + 1.05 * ( n.b - 0.5 ), 0.12, 1.35 ), lee = 0.18 * high + 0.03, t = fract( dot( p, A ) / 172.0 + 1.05 * ( m.r - 0.5 ) + 0.4 * ( n.g - 0.5 ) ), edge = clamp( foot / 172.0, 0.012, 0.5 );
  float s = 0.11 * high - 0.62 * high * smoothstep( 1.0 - lee - edge, 1.0 - lee + edge, t ) * smoothstep( 1.0, 1.0 - 2.0 * edge, t );
  float u = fract( dot( p, B ) / 47.0 + 1.2 * ( n.r - 0.5 ) ), small = 0.055 - 0.30 * smoothstep( 0.76, 0.84, u ) * smoothstep( 1.0, 0.94, u );
  vec2 g = A * s * ( 1.0 - smoothstep( 25.0, 90.0, foot ) ) + B * small * sand * ( 1.0 - smoothstep( 6.0, 22.0, foot ) );
  return vec3( - g.x, 0.0, - g.y );
#else
  vec2 b = ( texture2D( tNoise, p / 592.0 ).rb - 0.5 ) * 0.17 * ( 1.0 - smoothstep( 20.0, 70.0, foot ) );
  return vec3( b.x, 0.0, b.y );
#endif
}
`;

// The same formula as the class Fields in world/terrain/fields.ts: the plots inside and outside the border must meet.
export const fieldsGlsl = (seed: number, rowH: number): string => /* glsl */ `
float plotHash( float a, float b, int k ) {
  uint h = uint( int( a ) + 71 ) * 0x27d4eb2du ^ uint( int( b ) + 137 ) * 0x165667b1u ^ uint( ${seed} + k * 101 ) * 0x9e3779b1u;
  h = ( h ^ ( h >> 15 ) ) * 0x85ebca6bu;
  h ^= h >> 13;
  return float( h >> 8 ) / 16777216.0;
}
Plot plotAt( vec2 p ) {
  vec2 a = vec2( p.x * uField.x + p.y * uField.y, - p.x * uField.y + p.y * uField.x );
  vec2 q = vec2( a.x + 20.0 * sin( a.y / 290.0 + 1.0 ), a.y + 24.0 * sin( a.x / 400.0 + 2.0 ) );
  const float H = ${f(rowH)};
  float row = floor( q.y / H ), w = ( 0.84 + 0.5 * plotHash( row, 0.0, 1 ) ) * H, u = q.x + plotHash( row, 0.0, 2 ) * 1.35 * H, col = floor( u / w );
  float fv = q.y - row * H, fu = u - col * w, k = plotHash( row, col, 3 );
  return Plot( min( min( fv, H - fv ), min( fu, w - fu ) ), k < 0.3 ? 0.0 : k < 0.5 ? 1.0 : k < 0.68 ? 2.0 : k < 0.9 ? 3.0 : 4.0, plotHash( row, col, 4 ), row, col, fu, fv, w );
}
vec2 plotRims( Plot o, vec2 p, float foot, float wave ) {
  const float H = ${f(rowH)};
  vec2 a = vec2( p.x * uField.x + p.y * uField.y, 0.0 );
  a.x += 20.0 * sin( ( - p.x * uField.y + p.y * uField.x ) / 290.0 + 1.0 );
  bool low = o.fv < H * 0.5, left = o.fu < o.w * 0.5;
  float dv = low ? o.fv : H - o.fv, du = left ? o.fu : o.w - o.fu, row = low ? o.row : o.row + 1.0, col = left ? o.col : o.col + 1.0;
  float hv = step( plotHash( row, floor( a.x / 240.0 ), 7 ), 0.46 ), hu = step( plotHash( o.row, col, 9 ), 0.46 ), track = step( plotHash( row, 3.0, 17 ), 0.3 );
  return vec2( max( hv * ( 1.0 - track ) * wideLine( dv + wave, 1.5, foot ), hu * wideLine( du + wave, 1.5, foot ) ), track * wideLine( dv + wave * 0.4, 1.9, foot ) );
}
`;

export const WIDE_READ = /* glsl */ `
float beyond = 1.0 - inside, rimward = max( abs( W.x ), abs( W.y ) ), wideCrop = -1.0;
vec4 wd = vec4( 1.0, 1.0, 1.0, 0.0 );
vec2 rims = vec2( 0.0 );
if ( rimward > WIDE_FROM ) wd = texture2D( tWide, ( ( W + ${f(WIDE.half)} ) / ${f(WIDE.cell)} + 0.5 ) / ${f(WIDE.n)} );
#if !defined( BAKE_GROUND ) || defined( BAKE_WHOLE )
if ( rimward > CORE_HALF - 116.0 ) baseN = normalize( baseN + wideTilt( P, gFoot, sf.g ) * smoothstep( CORE_HALF - 116.0, CORE_HALF - 10.0, rimward ) );
#endif
if ( beyond > 0.0 ) {
  float n1 = ( texture2D( tNoise, P / 296.0 + 0.13 ).b - 0.5 ) * 1.7, n2 = ( texture2D( tNoise, PR / 1200.0 + 0.57 ).r - 0.5 ) * 1.7;
  dry = clamp( dry + beyond * ( WIDE_DRY + 0.5 * n2 + 0.3 * n1 ), 0.0, 1.0 );
  tint = clamp( tint + beyond * 0.3 * n2, 0.0, 1.0 );
}
`;

export const WIDE_LINES = /* glsl */ `
float wideRoad = 0.0;
if ( rimward > WIDE_FROM ) {
  float wake = smoothstep( WIDE_FROM, WIDE_FROM + 30.0, rimward ), wobble = ( q0.r - 0.5 ) * 1.4, reach = ${f(127 * WIDE_STEP)};
  vec3 off = ( wd.rgb * 255.0 - 128.0 ) * ${f(WIDE_STEP)};
  float shoreD = off.x + wobble, bank = beyond * smoothstep( reach - 20.0, 4.0, off.x );
  if ( bank > 0.0 ) {
    g.c = mix( g.c, g.c * vec3( 0.72, 0.86, 0.66 ), bank * 0.6 );
    lay( g, soil( L_DIRT, P ), 0.8 * beyond * ( 1.0 - smoothstep( 1.0, 5.0, shoreD ) ) );
    float wet = beyond * clamp( 0.5 - shoreD / max( gFoot, 0.4 ), 0.0, 1.0 );
    g.c = mix( g.c, RIVER_DEEP, wet ); g.r = mix( g.r, 0.2, wet ); g.n *= 1.0 - wet; rockK *= 1.0 - wet;
  }
#ifdef WIDE_LANE
  float lane = wake * max( smoothstep( WIDE_LANE_FROM, WIDE_LANE_FROM + 60.0, rimward ) * wideLine( abs( off.z ) + wobble * 0.5, WIDE_LANE, gFoot ), beyond * rims.y );
  if ( lane > 0.01 ) { Soil c = soil( L_DIRT, P ); c.c *= WIDE_LANE_TONE; g.c = mix( g.c, c.c, lane * 0.8 ); g.r = mix( g.r, 0.94, lane ); g.n = mix( g.n, c.n, lane ); wideRoad = lane * 0.7; }
#endif
#ifdef WIDE_ROAD
  float verge = wake * wideLine( abs( off.y ) + wobble * 0.6, WIDE_ROAD + 1.6, gFoot );
  if ( verge > 0.01 ) {
    Soil c = soil( L_GRAVEL, P );
    c.c = mix( c.c * vec3( 0.80, 0.76, 0.69 ), soil( L_DIRT, P ).c * 1.35, 0.4 );
    g.c = mix( g.c, c.c, verge * 0.6 );
    c.c *= WIDE_ROAD_TONE;
    float lay_ = wake * wideLine( abs( off.y ) + wobble * 0.2, WIDE_ROAD, gFoot );
    g.c = mix( g.c, c.c, lay_ ); g.r = mix( g.r, 0.9, lay_ ); g.n = mix( g.n, c.n, lay_ );
    rockK *= 1.0 - lay_; wideRoad = max( wideRoad, lay_ );
  }
#endif
}
`;
