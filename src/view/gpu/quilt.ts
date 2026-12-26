export type Way = 'keep' | 'across' | 'up' | 'shift' | 'turn' | 'courses';
const WAYS: readonly Way[] = ['keep', 'across', 'up', 'shift', 'turn', 'courses'];
export const wayList = (ways: readonly Way[]): string => `int[ ${ways.length} ]( ${ways.map((w) => WAYS.indexOf(w)).join(', ')} )`;

/** Reads a repeated picture in irregular patches, each with a shift (and turn) of its own. Most pixels lie in one patch and need one read. */
export const QUILT_GLSL = /* glsl */ `
struct Quilt { int n; vec3 w; vec4 a, b, c; };
vec2 quiltRot( vec2 p, vec2 a ) { return vec2( p.x * a.x - p.y * a.y, p.x * a.y + p.y * a.x ); }
/** Shift of a patch, then cosine and sine of its turn. */
vec4 quiltHash( ivec2 p ) {
  uint n = uint( p.x + 32768 ) * 1597334677u ^ uint( p.y + 32768 ) * 3812015801u;
  n = ( n ^ ( n >> 15 ) ) * 2246822519u;
  n ^= n >> 13;
  vec4 h = vec4( uvec4( n, n >> 8, n >> 16, n >> 24 ) & 255u ) / 255.0;
  return vec4( h.xy, normalize( h.zw - 0.5 ) );
}
Quilt quilt( vec2 p, float size, float seam ) {
  vec2 q = p / size, s = vec2( q.x - q.y * 0.57735, q.y * 1.1547 ), i = floor( s ), f = s - i;
  bool up = f.x + f.y > 1.0;
  vec3 w = up ? vec3( f.x + f.y - 1.0, 1.0 - f.x, 1.0 - f.y ) : vec3( 1.0 - f.x - f.y, f.x, f.y );
  w = max( vec3( 0.0 ), w - max( w.x, max( w.y, w.z ) ) + seam );
  ivec2 c = ivec2( i );
  vec4 h1 = quiltHash( up ? c + 1 : c ), h2 = quiltHash( up ? c + ivec2( 0, 1 ) : c + ivec2( 1, 0 ) ), h3 = quiltHash( up ? c + ivec2( 1, 0 ) : c + ivec2( 0, 1 ) );
  Quilt o = Quilt( int( w.x > 0.0 ) + int( w.y > 0.0 ) + int( w.z > 0.0 ), w, h1, h2, h3 );
  if ( o.w.y <= 0.0 ) { o.w.yz = o.w.zy; o.b = o.c; }
  if ( o.w.x <= 0.0 ) { o.w.xyz = o.w.yzx; o.a = o.b; o.b = o.c; }
  return o;
}
/** The cheap way: every pixel belongs to one patch only, so a read stays one read. */
vec4 quiltPiece( vec2 p, float size ) {
  vec2 q = p / size, s = vec2( q.x - q.y * 0.57735, q.y * 1.1547 ), i = floor( s ), f = s - i;
  bool up = f.x + f.y > 1.0;
  vec3 w = up ? vec3( f.x + f.y - 1.0, 1.0 - f.y, 1.0 - f.x ) : vec3( 1.0 - f.x - f.y, f.x, f.y );
  ivec2 c = ivec2( i ), own = up ? ivec2( 1, 1 ) : ivec2( 0, 0 );
  if ( w.y > w.x && w.y >= w.z ) own = ivec2( 1, 0 );
  else if ( w.z > w.x ) own = ivec2( 0, 1 );
  return quiltHash( c + own );
}
/** Shift along the courses of paving that changes only in the three joints given, so no stone is cut. */
float quiltCourse( float v, vec3 joints ) {
  float row = floor( v );
  return fract( ( row * 3.0 + dot( step( joints, vec3( v - row ) ), vec3( 1.0 ) ) ) * 0.618034 );
}
struct Tap { vec2 uv, dx, dy, turn; };
Tap quiltTap( vec4 h, int way, vec2 uv, vec2 dx, vec2 dy ) {
  Tap o = Tap( uv, dx, dy, vec2( 1.0, 0.0 ) );
  if ( way == 4 ) o = Tap( quiltRot( uv, h.zw ), quiltRot( dx, h.zw ), quiltRot( dy, h.zw ), h.zw );
  if ( way > 0 && way < 5 ) o.uv += h.xy * vec2( way != 2, way != 1 );
  return o;
}
vec4 quilted( highp sampler2DArray color, float layer, vec4 piece, int way, vec2 uv, vec2 dx, vec2 dy ) {
  Tap t = quiltTap( piece, way, uv, dx, dy );
  return textureGrad( color, vec3( t.uv, layer ), t.dx, t.dy );
}
/** Colour and slope together; the slope lies in alpha and green. */
vec4 quilted( highp sampler2DArray color, highp sampler2DArray normal, float layer, Quilt q, int way, vec2 uv, vec2 dx, vec2 dy, out vec4 n ) {
  vec4 c = vec4( 0.0 );
  n = vec4( 0.0 );
  float sum = 0.0;
  for ( int i = 0; i < q.n; i ++ ) {
    Tap t = quiltTap( i == 0 ? q.a : i == 1 ? q.b : q.c, way, uv, dx, dy );
    vec4 one = textureGrad( color, vec3( t.uv, layer ), t.dx, t.dy ), two = textureGrad( normal, vec3( t.uv, layer ), t.dx, t.dy );
    two.ag = quiltRot( two.ag - 0.5, vec2( t.turn.x, - t.turn.y ) ) + 0.5;
    float w = ( i == 0 ? q.w.x : i == 1 ? q.w.y : q.w.z ) * exp2( 6.0 * ( one.a + one.g ) );
    c += one * w; n += two * w; sum += w;
    if ( way == 0 || way == 5 ) break;
  }
  n /= sum;
  return c / sum;
}
vec4 quilted( highp sampler2DArray color, highp sampler2DArray normal, float layer, vec4 piece, int way, vec2 uv, vec2 dx, vec2 dy, out vec4 n ) {
  Tap t = quiltTap( piece, way, uv, dx, dy );
  n = textureGrad( normal, vec3( t.uv, layer ), t.dx, t.dy );
  n.ag = quiltRot( n.ag - 0.5, vec2( t.turn.x, - t.turn.y ) ) + 0.5;
  return textureGrad( color, vec3( t.uv, layer ), t.dx, t.dy );
}
`;
