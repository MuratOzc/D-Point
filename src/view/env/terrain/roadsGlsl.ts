export const ROADS = /* glsl */ `
float paved = 0.0, rut = 0.0, loose = max( smoothstep( 0.5, 0.95, s0.g ) * 0.45, smoothstep( 0.35, 0.8, s1.r ) * 0.7 ) * ( 1.0 - s4.g ) * ( 1.0 - rockK );
float roadCover = wideRoad, wheelK = 0.0, asphalt = 0.0;
vec2 wheelN = vec2( 0.0 );
vec4 rd = texture2D( tRoad, cuv );
float edge = rd.g * 15.9375 - 4.0;
#ifdef LEDGE
if ( cut ) edge = 12.0;
#endif
if ( inside > 0.5 && edge < 3.5 ) {
  vec2 rp = clamp( ( M + CORE_HALF ) / CORE_CELL, vec2( 0.0 ), vec2( CORE_N - 1.001 ) ), rf = fract( rp );
  ivec2 rb = ivec2( rp );
  vec4 k00 = texelFetch( tRoad, rb, 0 ), k10 = texelFetch( tRoad, rb + ivec2( 1, 0 ), 0 ), k01 = texelFetch( tRoad, rb + ivec2( 0, 1 ), 0 ), k11 = texelFetch( tRoad, rb + ivec2( 1, 1 ), 0 );
  vec4 kb = k10.g < k00.g ? k10 : k00, kc = k11.g < k01.g ? k11 : k01;
  kb = kc.g < kb.g ? kc : kb;
  vec4 kw = vec4( ( 1.0 - rf.x ) * ( 1.0 - rf.y ), rf.x * ( 1.0 - rf.y ), ( 1.0 - rf.x ) * rf.y, rf.x * rf.y ), kl = vec4( k00.r, k10.r, k01.r, k11.r ), ks = step( abs( vec4( k00.b, k10.b, k01.b, k11.b ) - kb.b ), vec4( 0.002 ) ) * step( abs( kl - kb.r ), vec4( CORE_CELL * 0.17 ) );
  kw *= ks;
  vec4 kj = texelFetch( tRoad, clamp( ivec2( rp + ( ( q0.ra - 0.5 ) * 3.5 + ( q1.ra - 0.5 ) * 3.0 ) / CORE_CELL + 0.5 ), ivec2( 0 ), ivec2( int( CORE_N ) - 1 ) ), 0 );
  int both = int( kj.b * 255.0 + 0.5 ) | int( kb.b * 255.0 + 0.5 );
  if ( edge < ( ( both & 1 ) == 0 ? 0.3 : -0.6 ) && kj.b > 0.0 && ( both & 2 ) == 0 && abs( kj.b - kb.b ) > 0.002 ) { kb = kj; kw = vec4( 0.0 ); }
  int cls = int( kb.b * 255.0 + 0.5 ), kind = cls >> 4;
  bool kerb = ( cls & 1 ) != 0, lines = ( cls & 4 ) != 0;
  float lat = ( dot( kw, kl ) / max( dot( kw, vec4( 1.0 ) ), 1e-4 ) * 255.0 - 128.0 ) / 15.9, wob = ( q0.r - 0.5 ) * 1.1 + ( q0.a - 0.5 ) * 0.6;
  vec2 gl = dot( ks, vec4( 1.0 ) ) > 3.5 ? vec2( kl.y + kl.w - kl.x - kl.z, kl.z + kl.w - kl.x - kl.y ) : vec2( 0.0 );
  gl = normalize( gl + 1e-5 ) * sign( lat );
  bool hard = kind >= 13;
  float al = abs( lat ), px = gFoot * 0.7, body = 1.0 - smoothstep( -0.35 - px, 0.35 + px, edge + ( kerb ? 0.0 : wob * ( hard ? 0.45 : 0.9 ) ) );
  float rutA = exp( - sq( ( al - 1.12 ) / 0.36 ) ), detail = 1.0 - smoothstep( 0.25, 1.2, gFoot );
  float middle = 1.0 - smoothstep( 0.25, 0.62, al + wob * 0.35 );
  if ( cls == 0 ) body = 0.0;
  else if ( hard ) {
    Soil v = soil( L_GRAVEL, P ); v.c *= vec3( 0.62, 0.60, 0.57 );
    lay( g, v, body * 0.98 );
    Soil c = soil( L_TARMAC, P );
    float fringe = kerb ? 0.0 : 1.0, patchy = smoothstep( 0.56, 0.60, q1.a ) * 0.35, wear = smoothstep( 0.62, 0.78, q0.b * 0.55 + q1.g * 0.45 + smoothstep( -1.3, 0.0, edge ) * 0.32 * fringe );
    c.c *= ( 1.0 - 0.28 * exp( - sq( ( al - 2.0 ) / 0.7 ) ) ) * ( 1.0 - patchy ) * ( 0.85 + 0.3 * q1.r );
    c.c = mix( c.c, v.c, smoothstep( 0.35, 0.8, q1.b ) * 0.25 );
    if ( kind == 13 ) {
      float joint = 1.0 - smoothstep( 0.03, 0.05 + px, abs( al ) );
      c.c = c.c * vec3( 2.1, 2.04, 1.88 ) * ( 1.0 - 0.5 * joint );
      wear *= 0.35;
    }
    if ( lines ) {
      float paint1 = ( 1.0 - smoothstep( 0.06, 0.08 + px, al ) ) * ( 1.0 - smoothstep( 0.03, 0.5, gFoot ) * 0.6 );
      c.c = mix( c.c, vec3( 0.50, 0.49, 0.44 ), paint1 * smoothstep( 0.42, 0.62, q0.b * 0.6 + q1.a * 0.4 ) * 0.8 );
    }
    float laid = body * mix( 1.0, 1.0 - smoothstep( -0.75 - px, -0.45 + px, edge + wob * 0.55 ), fringe ), w = laid * ( 1.0 - wear * 0.85 );
    g.c = mix( g.c, c.c, w ); g.n = mix( g.n, c.n, w ); g.r = mix( g.r, 0.80 - 0.10 * rutA, w );
    asphalt = laid * ( 1.0 - wear * 0.4 );
  } else if ( kind == 11 ) {
    Soil c = soil( L_COBBLE, P );
    c.c *= ( 0.7 + 0.5 * q1.r ) * ( 1.0 - 0.3 * smoothstep( 0.55, 0.75, q0.b ) );
    lay( g, c, body * 0.985 );
  } else if ( kind >= 8 ) {
    Soil c = soil( L_GRAVEL, P );
    if ( kind == 9 ) c.c *= vec3( 0.60, 0.55, 0.50 );
    else {
      c.c = mix( c.c * vec3( 0.80, 0.76, 0.69 ), soil( L_DIRT, P ).c * 1.35, 0.25 + 0.35 * rutA );
      c.n += gl * ( al - 1.12 ) * rutA * 0.9 * detail;
    }
    lay( g, c, body * 0.985 * ( kind == 9 ? 1.0 : 1.0 - middle * 0.55 * smoothstep( 0.4, 0.6, mott ) ) );
    if ( kind == 8 ) g.c *= 1.0 - body * rutA * 0.16;
  } else {
    Soil c = soil( L_DIRT, P );
#ifdef L_SAND
    if ( kind == 5 ) c.c *= mix( vec3( 1.0 ), uTint[ L_SAND ] / uTint[ L_DIRT ], 0.45 );
#endif
    c.c *= mix( kind == 5 ? vec3( 1.10 ) : vec3( 1.28, 1.24, 1.16 ), vec3( 0.86 ), rutA * 0.8 );
    c.n += gl * ( al - 1.12 ) * rutA * 1.9 * detail;
    lay( g, c, body * clamp( max( rutA, 0.72 - middle * 0.85 * smoothstep( 0.3, 0.6, mott + 0.12 ) ), 0.0, 1.0 ) * 0.985 );
  }
  if ( hard || kind == 11 ) { loose *= 1.0 - body; paved = body; }
  else if ( cls > 0 ) { rut = body * rutA; loose = mix( loose, 0.62 - 0.55 * rutA, body ); }
  if ( kerb && edge > -0.4 ) {
    float gutter = ( 1.0 - smoothstep( -0.32, -0.02, edge ) ) * smoothstep( -0.4, -0.3, edge ), walk = smoothstep( 0.0 - px, 0.02 + px, edge ) * ( 1.0 - smoothstep( 2.5 - px, 2.6 + px, edge + wob * 0.12 ) );
    g.c *= 1.0 - 0.25 * gutter;
#ifdef L_PAVE
    Soil c = soil( L_PAVE, P );
#else
    Soil c = soil( L_COBBLE, P );
#endif
    c.c *= 0.82 + 0.36 * q1.r;
    float stone = 1.0 - smoothstep( 0.17, 0.19 + px, edge );
    c.c = mix( c.c, vec3( 0.21, 0.205, 0.19 ) * ( 0.8 + 0.4 * q0.g ), stone * 0.85 );
    c.n *= 1.0 - 0.7 * stone;
    g.c = mix( g.c, c.c, walk ); g.n = mix( g.n, c.n, walk ); g.r = mix( g.r, c.r, walk ); g.h = mix( g.h, c.h, walk );
    body = max( body, walk ); paved = max( paved, walk ); asphalt *= 1.0 - walk;
  }
  roadCover = body;
  if ( cls != 0 && kind != 9 ) { wheelK = rutA * body; wheelN = gl * ( al - 1.12 ) * rutA * body * detail; }
  rockN *= 1.0 - body; rockK *= 1.0 - body;
}
if ( rd.a > 0.01 && inside > 0.5 ) {
  Soil c = soil( L_DIRT, P );
  float w = clamp( rd.a * 1.35 + ( mott - 0.5 ) * 0.7, 0.0, 1.0 );
  c.c *= mix( 0.95, 0.30, smoothstep( 0.45, 1.0, rd.a + ( q0.r - 0.5 ) * 0.5 ) );
  lay( g, c, smoothstep( 0.12, 0.6, w ) );
}`;

export const RUNWAYS = /* glsl */ `
for ( int k = 0; k < MAX_RUNWAYS; k ++ ) {
  if ( k >= uRunways ) break;
  vec4 at = uRunway[ k ];
  vec3 size = uRunwaySize[ k ];
  vec2 to = P - at.xy, u = vec2( to.x * at.w - to.y * at.z, to.x * at.z + to.y * at.w ), rw = abs( u );
  if ( rw.x > 260.0 || rw.y > size.x + 60.0 ) continue;
  float aa = gFoot * 0.7 + 0.05, strip = ( 1.0 - smoothstep( size.y - aa, size.y + aa, rw.x ) ) * ( 1.0 - smoothstep( size.x - aa, size.x + aa, rw.y ) ), apron = 0.0;
  if ( size.z != 0.0 ) {
    float side = u.x * sign( size.z ), off = abs( size.z );
    vec2 ap = abs( vec2( side - off, rw.y ) ) - vec2( 30.0, 215.0 ), tx = abs( vec2( side - ( size.y + off - 30.0 ) * 0.5, abs( rw.y - 190.0 ) ) ) - vec2( ( off - 30.0 - size.y ) * 0.5 + 8.0, 8.0 );
    apron = 1.0 - smoothstep( - aa, aa, min( max( ap.x, ap.y ), max( tx.x, tx.y ) ) );
  }
  float hard = max( strip, apron ), halo = ( 1.0 - smoothstep( 0.0, 26.0, max( rw.x - size.y, 0.0 ) ) ) * ( 1.0 - smoothstep( 0.0, 40.0, rw.y - size.x ) );
  g.c = mix( g.c, g.c * vec3( 1.12, 1.04, 0.86 ), halo * 0.6 );
  if ( hard <= 0.0 ) continue;
  Soil c = soil( L_TARMAC, P );
  vec2 slab = abs( fract( u / vec2( 7.5, 9.0 ) ) - 0.5 ), id = floor( u / vec2( 7.5, 9.0 ) );
  float joint = smoothstep( 0.488, 0.497, max( slab.x, slab.y ) ) * ( 1.0 - smoothstep( 0.05, 0.4, gFoot ) );
  c.c = mix( c.c, c.c * vec3( 1.9, 1.85, 1.72 ), apron * ( 1.0 - strip ) + strip * 0.35 ) * ( 0.88 + 0.22 * fract( sin( dot( id, vec2( 12.99, 78.23 ) ) ) * 43758.5 ) ) * ( 1.0 - 0.45 * joint ) * ( 0.85 + 0.3 * q1.r );
  c.c *= 1.0 - 0.38 * strip * smoothstep( 0.25, 0.8, q1.b ) * exp( - sq( ( rw.x - 3.2 ) / 3.4 ) ) * smoothstep( size.x - 420.0, size.x - 120.0, rw.y );
  float line = ( 1.0 - smoothstep( 0.45 - aa, 0.45 + aa, rw.x ) ) * step( 0.45, fract( rw.y / 60.0 ) ) * step( rw.y, size.x - 70.0 );
  line = max( line, 1.0 - smoothstep( 0.45, 0.45 + aa, abs( rw.x - size.y + 1.6 ) ) );
  line = max( line, step( size.x - 48.0, rw.y ) * step( rw.y, size.x - 12.0 ) * step( 0.5, fract( rw.x / 3.6 + 0.1 ) ) * step( rw.x, size.y - 3.0 ) * step( 2.0, rw.x ) );
  c.c = mix( c.c, vec3( 0.52, 0.51, 0.47 ), clamp( line, 0.0, 1.0 ) * strip * ( 0.35 + 0.5 * q0.b ) );
  g.c = mix( g.c, c.c, hard ); g.n = mix( g.n, c.n, hard ); g.r = mix( g.r, 0.86, hard );
  rockK *= 1.0 - hard;
  roadCover = max( roadCover, hard );
}
`;
