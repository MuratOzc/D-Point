export const HOLE_W = 64, HOLES = 2048;
const TEETH = 7;
const fract = (v: number) => v - Math.floor(v);
/** Must give the same edge as `tornEdge` in HOLE_GLSL, or the bent tongues stand beside the hole. */
export function tornEdge(a: number, x: number, y: number, z: number): { edge: number; point: number } {
  const s = x * 3.7 + y * 5.1, w = a + 0.28 * Math.sin(2 * a + s) + 0.14 * Math.sin(3 * a + 2 * s), t = (w / (2 * Math.PI)) * TEETH + s, k = Math.floor(t + 0.5), h = fract(Math.sin((k - TEETH * Math.floor(k / TEETH)) * 12.99 + z * 7.1) * 437.585), point = Math.abs(fract(t) - 0.5) * 2;
  return { edge: 1 + 0.12 * Math.sin(2 * a + s * 1.7) + 0.08 * Math.sin(3 * a - s) - (0.08 + 0.55 * h * h) * point, point };
}

export const HOLE_GLSL = /* glsl */`
flat varying int vHole;
flat varying float vWithin;
uniform highp sampler2D tHoles;
/** Metres from the edge of the nearest hole in this piece, below 0 inside it. */
float holeGap( vec3 p, float rough ) {
  float d = 9.0;
  for ( int k = vHole, i = 0; k > 0 && i < 10; i ++ ) {
    int o = k * 2;
    vec4 h = texelFetch( tHoles, ivec2( o % ${HOLE_W}, o / ${HOLE_W} ), 0 ), w = texelFetch( tHoles, ivec2( o % ${HOLE_W} + 1, o / ${HOLE_W} ), 0 );
    if ( w.y < 0.5 ) d = min( d, length( p - h.xyz ) - h.w + rough * min( h.w, 0.7 ) );
    k = int( w.x );
  }
  return d;
}
float tornEdge( float a, vec3 h ) {
  float s = h.x * 3.7 + h.y * 5.1, w = a + 0.28 * sin( 2.0 * a + s ) + 0.14 * sin( 3.0 * a + 2.0 * s ), t = w * ${(TEETH / (2 * Math.PI)).toFixed(6)} + s;
  float c = fract( sin( mod( floor( t + 0.5 ), ${TEETH}.0 ) * 12.99 + h.z * 7.1 ) * 437.585 );
  return 1.0 + 0.12 * sin( 2.0 * a + s * 1.7 ) + 0.08 * sin( 3.0 * a - s ) - ( 0.08 + 0.55 * c * c ) * abs( fract( t ) - 0.5 ) * 2.0;
}
struct Mark { float gap; int kind; float layer; float r; vec2 at; };
Mark markAt( vec3 p, vec3 n, bool torn, bool within, float rough ) {
  Mark m = Mark( 9.0, 0, 0.0, 1.0, vec2( 9.0 ) );
  vec3 t = abs( n.y ) > 0.95 ? vec3( 1.0, 0.0, 0.0 ) : normalize( cross( vec3( 0.0, 1.0, 0.0 ), n ) ), b = cross( n, t );
  for ( int k = vHole, i = 0; k > 0 && i < 10; i ++ ) {
    int o = k * 2;
    vec4 h = texelFetch( tHoles, ivec2( o % ${HOLE_W}, o / ${HOLE_W} ), 0 ), w = texelFetch( tHoles, ivec2( o % ${HOLE_W} + 1, o / ${HOLE_W} ), 0 );
    vec3 q = p - h.xyz;
    vec2 a = vec2( dot( q, t ), dot( q, b ) );
    float d = ( w.y > 1.5 ? length( q ) : length( a ) ) - h.w * ( torn ? tornEdge( abs( a.x ) + abs( a.y ) < 1e-4 ? 0.0 : atan( a.y, a.x ), h.xyz ) : 1.0 - rough ) - ( within ? 0.12 : 0.0 );
    if ( d < m.gap ) m = Mark( d, int( w.y + 0.5 ), w.z, h.w, a );
    k = int( w.x );
  }
  return m;
}`;
