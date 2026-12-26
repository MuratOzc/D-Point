import { FARM_CELL, FARM_HALF, FARM_SIDE, HEDGED, TRACKED } from '../../../world/terrain/farm.ts';

const f = (v: number) => v.toFixed(3);

// The same formula as the class Farm in world/terrain/farm.ts: the plots inside and outside the border must meet.
export const farmGlsl = (seed: number): string => /* glsl */ `
uniform highp sampler2D tFarm;
struct Tilth { float edge, kind, id, turned; vec2 rims; vec4 way; };
float plotHash( float a, float b, int k ) {
  uint h = uint( int( a ) + 71 ) * 0x27d4eb2du ^ uint( int( b ) + 137 ) * 0x165667b1u ^ uint( ${seed} + k * 101 ) * 0x9e3779b1u;
  h = ( h ^ ( h >> 15 ) ) * 0x85ebca6bu;
  h ^= h >> 13;
  return float( h >> 8 ) / 16777216.0;
}
float kindOf( float k ) { return k < 0.27 ? 0.0 : k < 0.44 ? 1.0 : k < 0.62 ? 2.0 : k < 0.9 ? 3.0 : 4.0; }
bool kept( float row, float col, bool home ) { float q = plotHash( row, col, 3 ); return q >= ( home ? 0.5 : 0.68 ) && q < 0.9; }
Tilth tilthAt( vec2 p, float foot, float wave ) {
  vec2 b = vec2( p.x + 58.0 * sin( p.y / 230.0 + 0.7 ) + 22.0 * sin( p.y / 83.0 + 2.0 ), p.y + 52.0 * sin( p.x / 260.0 + 1.9 ) + 20.0 * sin( p.x / 91.0 ) );
  ivec2 c = ivec2( floor( ( b + ${f(FARM_HALF)} ) / ${f(FARM_CELL)} ) );
  vec4 s[ 9 ];
  float d[ 9 ], best = 1e12, rim = 1e6;
  int own = 4;
  for ( int i = 0; i < 9; i ++ ) {
    s[ i ] = texelFetch( tFarm, clamp( c + ivec2( i % 3 - 1, i / 3 - 1 ), ivec2( 0 ), ivec2( ${FARM_SIDE - 1} ) ), 0 );
    d[ i ] = dot( b - s[ i ].xy, b - s[ i ].xy );
    if ( d[ i ] < best ) { best = d[ i ]; own = i; }
  }
  vec4 o = s[ own ];
  bool home = o.w < 0.0;
  vec2 other = o.xy;
  for ( int i = 0; i < 9; i ++ ) {
    if ( i == own || ( home && s[ i ].w < 0.0 ) || s[ i ].xy == o.xy ) continue;
    float e = ( d[ i ] - best ) / ( 2.0 * distance( s[ i ].xy, o.xy ) );
    if ( e < rim ) { rim = e; other = s[ i ].xy; }
  }
  ivec2 at = clamp( c + ivec2( own % 3 - 1, own / 3 - 1 ), ivec2( 0 ), ivec2( ${FARM_SIDE - 1} ) );
  vec4 way = home ? vec4( uField.xy, 0.0, 0.0 ) : vec4( cos( o.z ), sin( o.z ), o.xy );
  vec2 g = p - way.zw, a = vec2( g.x * way.x + g.y * way.y, - g.x * way.y + g.y * way.x ), q = vec2( a.x + 20.0 * sin( a.y / 290.0 + 1.0 ), a.y + 24.0 * sin( a.x / 400.0 + 2.0 ) );
  float H = abs( o.w ), line = floor( q.y / H ), shift = home ? 0.0 : float( at.y * ${FARM_SIDE} + at.x + 1 ) * 97.0, row = line + shift, h1 = plotHash( row, 0.0, 1 );
  float w = ( home ? 0.84 + 0.5 * h1 : 0.8 + 1.7 * h1 * h1 ) * H, u = q.x + plotHash( row, 0.0, 2 ) * 1.35 * H, col = floor( u / w ), fv = q.y - line * H, fu = u - col * w, pair = floor( col / 2.0 ) * 2.0;
  bool mine = kept( row, col, home ), one = ! mine && ! kept( row, pair, home ) && ! kept( row, pair + 1.0, home ) && plotHash( row, pair, 31 ) < 0.3, across = plotHash( row, col, 11 ) < 0.5;
  float ends = one ? ( col == pair ? fu : w - fu ) : min( fu, w - fu ), edge = min( rim, min( min( fv, H - fv ), ends ) ), kind, id, turned;
  if ( one ) {
    kind = plotHash( row, pair, 40 );
    kind = kindOf( kind >= 0.62 && kind < 0.9 ? kind - 0.62 : kind );
    id = plotHash( row, pair, 4 ); turned = 0.0;
  } else if ( mine && ( home || plotHash( row, col, 32 ) < 0.45 ) ) {
    kind = plotHash( row, col, 3 ) < 0.68 ? 2.0 : 3.0; id = plotHash( row, col, 4 ); turned = step( 0.5, fract( id * 7.31 ) );
  } else {
    bool halves = plotHash( row, col, 3 ) < 0.5;
    float side = across ? fv / H : fu / w, n = 2.0 + floor( 4.0 * plotHash( row, col, 33 ) ), cut = across ? 0.46 : 0.54, part = halves ? step( cut, side ) : floor( side * n );
    float split = halves ? abs( side - cut ) : min( part > 0.0 ? side - part / n : 1.0, part < n - 1.0 ? ( part + 1.0 ) / n - side : 1.0 );
    kind = kindOf( plotHash( row, col, 40 + int( part ) ) ); id = plotHash( row, col, 48 + int( part ) ); turned = across ? 0.0 : 1.0;
    if ( home && kind == 3.0 ) id = id < 0.5 ? 0.31 + 0.32 * id : 0.52 + 0.22 * id;
    edge = min( edge, split * ( across ? H : w ) );
  }
  bool low = fv < H * 0.5, left = fu < w * 0.5;
  float rv = low ? row : row + 1.0, cu = left ? col : col + 1.0, dv = low ? fv : H - fv, du = one && ( left ? col != pair : col == pair ) && ! home ? 1e3 : left ? fu : w - fu;
  float track = step( plotHash( rv, 3.0, 17 ), ${f(TRACKED)} ), hv = step( plotHash( rv, floor( q.x / 240.0 ), 7 ), ${f(HEDGED)} ) * ( 1.0 - track ), hu = step( plotHash( row, cu, 9 ), ${f(HEDGED)} ), seam = plotHash( floor( other.x + o.x ), floor( other.y + o.y ), 19 );
  vec2 rims = vec2( max( max( hv * wideLine( dv + wave, 1.5, foot ), hu * wideLine( du + wave, 1.5, foot ) ), step( 0.35, seam ) * step( seam, 0.85 ) * wideLine( rim + wave, 1.7, foot ) ), max( track * wideLine( dv + wave * 0.4, 1.9, foot ), step( seam, 0.35 ) * wideLine( rim + wave * 0.4, 1.9, foot ) ) );
  return Tilth( edge, kind, id, turned, rims, way );
}
`;
