export const ETC2_MAIN = /* glsl */`
const ivec2 STEPS[ 8 ] = ivec2[ 8 ]( ivec2( 2, 8 ), ivec2( 5, 17 ), ivec2( 9, 29 ), ivec2( 13, 42 ), ivec2( 18, 60 ), ivec2( 24, 80 ), ivec2( 33, 106 ), ivec2( 47, 183 ) );
const uint TABLES[ 5 ] = uint[ 5 ]( 0u, 2u, 8u, 13u, 15u );
const ivec4 DOWN[ 5 ] = ivec4[ 5 ]( ivec4( -3, -6, -9, -15 ), ivec4( -2, -5, -8, -13 ), ivec4( -2, -6, -8, -10 ), ivec4( -1, -2, -3, -10 ), ivec4( -3, -5, -7, -9 ) );
const ivec4 UP[ 5 ] = ivec4[ 5 ]( ivec4( 2, 5, 8, 14 ), ivec4( 1, 4, 7, 12 ), ivec4( 1, 5, 7, 9 ), ivec4( 0, 1, 2, 9 ), ivec4( 2, 4, 6, 8 ) );
float s[ 16 ];
uint turned( uint v ) { return v << 24 | ( v & 0xff00u ) << 8 | ( v >> 8 & 0xff00u ) | v >> 24; }
bool second( int i, bool flip ) { return ( flip ? i >> 2 : i & 3 ) > 1; }
float fit( vec3 base, bool flip, bool half2, out uint table, out uint high, out uint low ) {
  vec3 weight = uSrgb ? vec3( 0.6, 1.0, 0.5 ) : vec3( 0.02, 1.0, 0.02 );
  float least = 1e9;
  for ( int t = 0; t < 8; t ++ ) {
    float off = 0.0; uint h = 0u, l = 0u;
    for ( int i = 0; i < 16; i ++ ) {
      if ( second( i, flip ) != half2 ) continue;
      float close = 1e9; uint best = 0u;
      for ( uint k = 0u; k < 4u; k ++ ) {
        int step1 = ( k & 1u ) == 0u ? STEPS[ t ].x : STEPS[ t ].y;
        vec3 d = ( clamp( base + float( k > 1u ? - step1 : step1 ), 0.0, 255.0 ) - q[ i ] ) * weight;
        float e = dot( d, d );
        if ( e < close ) { close = e; best = k; }
      }
      off += close;
      int at = ( i & 3 ) * 4 + ( i >> 2 );
      h |= ( best >> 1 ) << at; l |= ( best & 1u ) << at;
    }
    if ( off < least ) { least = off; table = uint( t ); high = h; low = l; }
  }
  return least;
}
uvec2 colour() {
  float least = 1e9; uvec2 made = uvec2( 0u );
  for ( int f = 0; f < 2; f ++ ) {
    bool flip = f == 1;
    vec3 one = vec3( 0.0 ), two = vec3( 0.0 );
    for ( int i = 0; i < 16; i ++ ) if ( second( i, flip ) ) two += q[ i ] / 8.0; else one += q[ i ] / 8.0;
    ivec3 a = ivec3( one * 31.0 / 255.0 + 0.5 ), b = ivec3( two * 31.0 / 255.0 + 0.5 ), d = b - a;
    bool near = all( greaterThanEqual( d, ivec3( -4 ) ) ) && all( lessThanEqual( d, ivec3( 3 ) ) );
    uint head;
    vec3 ca, cb;
    if ( near ) {
      uvec3 ua = uvec3( a ), ud = uvec3( d & 7 );
      head = ua.r << 27 | ud.r << 24 | ua.g << 19 | ud.g << 16 | ua.b << 11 | ud.b << 8 | 2u;
      ca = vec3( a << 3 | a >> 2 ); cb = vec3( b << 3 | b >> 2 );
    } else {
      a = ivec3( one * 15.0 / 255.0 + 0.5 ); b = ivec3( two * 15.0 / 255.0 + 0.5 );
      uvec3 ua = uvec3( a ), ub = uvec3( b );
      head = ua.r << 28 | ub.r << 24 | ua.g << 20 | ub.g << 16 | ua.b << 12 | ub.b << 8;
      ca = vec3( a * 17 ); cb = vec3( b * 17 );
    }
    uint ta, tb, ha, hb, la, lb;
    float off = fit( ca, flip, false, ta, ha, la ) + fit( cb, flip, true, tb, hb, lb );
    if ( off < least ) { least = off; made = uvec2( head | ta << 5 | tb << 2 | uint( f ), ( ha | hb ) << 16 | la | lb ); }
  }
  return made;
}
uvec2 opacity() {
  float hi = 0.0, lo = 255.0, least = 1e9; uvec2 made = uvec2( 0u );
  for ( int i = 0; i < 16; i ++ ) { hi = max( hi, s[ i ] ); lo = min( lo, s[ i ] ); }
  for ( int t = 0; t < 5; t ++ ) {
    float top = float( UP[ t ].w ), low = float( DOWN[ t ].w ), m = clamp( ceil( ( hi - lo ) / ( top - low ) - 0.2 ), 1.0, 15.0 ), base = clamp( floor( ( hi + lo - m * ( top + low ) ) / 2.0 + 0.5 ), 0.0, 255.0 ), off = 0.0;
    uvec2 bits = uvec2( 0u );
    for ( int i = 0; i < 16; i ++ ) {
      float close = 1e9; uint best = 0u;
      for ( int k = 0; k < 8; k ++ ) {
        float e = abs( clamp( base + m * float( k < 4 ? DOWN[ t ][ k ] : UP[ t ][ k - 4 ] ), 0.0, 255.0 ) - s[ i ] );
        if ( e < close ) { close = e; best = uint( k ); }
      }
      off += close * close;
      int at = 45 - 3 * ( ( i & 3 ) * 4 + ( i >> 2 ) );
      if ( at >= 32 ) bits.x |= best << ( at - 32 ); else { bits.y |= best << at; if ( at > 29 ) bits.x |= best >> ( 32 - at ); }
    }
    if ( off < least ) { least = off; made = uvec2( uint( base ) << 24 | uint( m ) << 20 | TABLES[ t ] << 16 | bits.x, bits.y ); }
  }
  return made;
}
void main() {
  ivec2 o = ( ivec2( gl_FragCoord.xy ) - uAt ) * 4;
  for ( int i = 0; i < 16; i ++ ) { vec4 c = clamp( texel( o + ivec2( i & 3, i >> 2 ) ), 0.0, 1.0 ) * 255.0; q[ i ] = c.rgb; s[ i ] = c.a; }
  uvec2 a = opacity(), c = colour();
  block = uvec4( turned( a.x ), turned( a.y ), turned( c.x ), turned( c.y ) );
}`;
