export const HOUSE_TEXELS = 8, STATE_W = 256, POSE_W = 64;

export const PARS = /* glsl */`
attribute vec4 aDat; attribute vec4 aTint; attribute vec4 aCell;
#ifndef USE_BATCHING
attribute float aHouse;
#endif
uniform highp sampler2D tHouse, tPose;
uniform highp usampler2D tState, tPierced;
flat varying float vFade;
flat varying int vHole;
flat varying float vWithin;
bool hShow, hMoves;
float hSpall;
vec4 hQ; vec3 hT;
uint cellState( int first, float id ) {
  if ( id > 65534.5 ) return 1u;
  if ( id > 65533.5 ) return 0u;
  int k = first + int( id );
  return texelFetch( tState, ivec2( k % ${STATE_W}, k / ${STATE_W} ), 0 ).r;
}
vec3 qrot( vec4 q, vec3 v ) { return v + 2.0 * cross( q.xyz, cross( q.xyz, v ) + q.w * v ); }
`;
/** Decides whether a vertex shows and where a falling piece has got to. The lit and the depth pass must agree. */
export const STATE = /* glsl */`
#ifdef USE_BATCHING
  int hId = int( getIndirectIndex( gl_DrawID ) );
#else
  int hId = int( aHouse );
#endif
  vec4 hInfo = texelFetch( tHouse, ivec2( 0, hId ), 0 );
  vFade = hInfo.z;
  int hAt = int( hInfo.x ) + int( aCell.x );
  vHole = aCell.x > 65533.5 ? 0 : int( texelFetch( tPierced, ivec2( hAt % ${STATE_W}, hAt / ${STATE_W} ), 0 ).r );
  {
    int first = int( hInfo.x );
    uint st = cellState( first, aCell.x ), nb = cellState( first, aCell.y );
    bool torn = st != 1u || nb != 1u;
    bool indoors = aCell.z > 3.5;
    hShow = indoors ? st != 0u : aCell.z > 2.5 ? ! torn : aCell.z > 1.5 ? st == 0u : st != 0u && ( aCell.z < 0.5 || torn );
    vWithin = indoors ? 1.0 : 0.0;
    hSpall = indoors ? ( nb == 1u || cellState( first, aCell.w ) == 1u ? - 1.0 : 0.0 ) : torn ? aCell.w * 0.001 : 0.0;
    hMoves = st > 1u && hShow;
    if ( hMoves ) {
      int k = ( int( st ) - 2 ) * 2;
      hQ = texelFetch( tPose, ivec2( k % ${POSE_W}, k / ${POSE_W} ), 0 );
      hT = texelFetch( tPose, ivec2( k % ${POSE_W} + 1, k / ${POSE_W} ), 0 ).xyz;
    }
  }
`;
export const MOVE = 'if ( hMoves ) transformed = qrot( hQ, transformed ) + hT;\nif ( ! hShow ) transformed = vec3( 0.0, -60.0, 0.0 );';
