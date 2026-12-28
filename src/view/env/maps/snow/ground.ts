import { tracks } from '../../plants/trample.ts';
import type { MapLook } from '../index.ts';

const shared = /* glsl */ `
uniform sampler2D tTrample;
uniform vec3 uTrample;
float trackAt( vec2 u ) { return smoothstep( 0.52, 0.92, texture2D( tTrample, u ).a ); }
vec4 cellHash( vec2 c ) {
  uvec2 u = uvec2( ivec2( c ) + 1048576 );
  uint n = u.x * 1597334677u ^ u.y * 3812015801u;
  n = ( n ^ ( n >> 15 ) ) * 2246822519u;
  n ^= n >> 13;
  return vec4( uvec4( n, n >> 8, n >> 16, n >> 24 ) & 255u ) / 255.0;
}
`;
/** What changes with the vehicles and the eye: fresh tracks, and the glitter of the snow. */
const moving = (colour: string, rough: string, soft: string, snow: string, chance: string) => /* glsl */ `
  if ( uTrample.z > 0.0 && gDist < 110.0 ) {
    vec2 tu = ( P - uTrample.xy ) * uTrample.z + 0.5;
    float soft = ${soft};
    if ( soft > 0.03 && max( abs( tu.x - 0.5 ), abs( tu.y - 0.5 ) ) < 0.492 ) {
      if ( gDist < 60.0 ) {
        vec2 go = - toCam.xz / max( toCam.y, 0.22 ) * 0.055 * uTrample.z;
        for ( int i = 0; i < 4; i ++ ) { if ( float( i ) * 0.25 >= trackAt( tu ) ) break; tu += go; }
      }
      float one = 0.2 * uTrample.z, m = trackAt( tu ), wide = texture2D( tTrample, tu ).a;
      vec2 dent = vec2( trackAt( tu + vec2( one, 0.0 ) ) - trackAt( tu - vec2( one, 0.0 ) ), trackAt( tu + vec2( 0.0, one ) ) - trackAt( tu - vec2( 0.0, one ) ) ), stir = ${chance};
      float belly = smoothstep( 0.1, 0.45, wide ) * ( 1.0 - m );
      ${colour} *= mix( vec3( 1.0 ), vec3( 0.70, 0.77, 0.87 ), m * soft ) * ( 1.0 - 0.05 * belly * soft );
      ${rough} = mix( ${rough}, 0.6, m * soft );
      detailN = normalize( detailN * mix( 1.0, 0.8, m ) + vec3( dent.x, 0.0, dent.y ) * 0.62 * soft + vec3( stir.x, 0.0, stir.y ) * 0.25 * belly * soft );
      tAO *= 1.0 - 0.30 * m * soft;
    }
  }
#if !defined( HD_SUN ) || HD_SUN > 0
  float snowy = ${snow};
  if ( gDist < 140.0 && snowy > 0.3 && airSunDir.y > 0.0 ) {
    float s = exp2( floor( log2( max( gFoot, 0.003 ) * 1.3 ) ) );
    vec4 h = cellHash( floor( P / s ) );
    vec3 half1 = normalize( toCam + airSunDir );
    float turn = fract( h.x * 13.0 + dot( half1, ( h.yzx - 0.5 ) * 60.0 ) );
    float glint = step( 0.965, h.w ) * step( 0.82, turn ) * snowy * ( 1.0 - smoothstep( 50.0, 140.0, gDist ) );
    detailN = normalize( mix( detailN, half1, glint * 0.96 ) );
    ${rough} = mix( ${rough}, 0.2, glint );
  }
#endif
`;
const pars = /* glsl */ `${shared}
const vec2 BLOW = vec2( 0.35, 0.9367 );
vec2 blown( vec2 p ) { return vec2( dot( p, BLOW ), dot( p, vec2( BLOW.y, - BLOW.x ) ) ); }
float dunes( vec2 q ) { return texture2D( tNoise, q / vec2( 190.0, 74.0 ) ).r * 1.15; }
float ribs( vec2 q ) { float a = 1.0 - abs( 2.0 * texture2D( tNoise, q / vec2( 41.0, 12.5 ) + 0.31 ).g - 1.0 ); return a * a * 0.11; }
vec4 craterAt( vec2 p ) {
  vec2 c = floor( p / 38.0 );
  vec4 h = cellHash( c );
  vec2 to = p - ( c + 0.25 + 0.5 * h.xy ) * 38.0;
  float r = 1.3 + 3.2 * h.z * h.z, d = length( to ) / r;
  return h.w > 0.42 || d > 3.2 ? vec4( 0.0 ) : vec4( d, to / max( length( to ), 0.01 ), 1.0 );
}
float keepB, keepT;
vec3 oldTrack( vec2 p, vec2 a, vec2 b, vec2 w, float c, float gauge, float wide, float blur ) {
  float u = p.x / a.x + w.x * sin( p.y / b.x ), v = p.y / a.y + w.y * sin( p.x / b.y );
  vec2 s = vec2( cos( u ) / a.x + cos( v ) * w.y * cos( p.x / b.y ) / b.y, cos( u ) * w.x * cos( p.y / b.x ) / b.x + cos( v ) / a.y );
  float l = max( length( s ), 1e-5 ), h = ( sin( u ) + sin( v ) ) / c, d = ( fract( h ) - 0.5 ) * c / l, t = ( abs( d ) - gauge ) / wide, e = abs( t ), f = blur / wide, k = smoothstep( 0.006, 0.012, l );
  float lip = smoothstep( 0.6, 0.95, e ) * ( 1.0 - smoothstep( 0.95, 1.6, e ) ) / ( 1.0 + 2.0 * f );
  return vec3( ( 1.0 - smoothstep( 0.7 - 0.3 * f, 1.0 + f, e ) ) / ( 1.0 + f ), s / l * lip * sign( t ) * sign( d ) ) * k;
}
`;
const before = /* glsl */ `
keepB = q1.b; keepT = q2.r;
q1.b = 0.5; q2.r = 0.5; tint = 0.1; damp *= 0.3;
`;
const after = /* glsl */ `
q1.b = keepB; q2.r = keepT;
`;
const cover = /* glsl */ `
#ifdef HD_LITE
{
  float iceK = smoothstep( 0.25, 0.75, s4.b + ( q0.r - 0.5 ) * 0.12 ) * ( 1.0 - roadCover );
  float bareK = inside < 0.5 ? max( rockK, smoothstep( 0.20, 0.34, slope + ( q2.g - 0.5 ) * 0.16 + ( q1.g - 0.5 ) * 0.14 ) ) : rockK;
  float farK = smoothstep( 500.0, 1500.0, gDist ), farRock = farK * bareK;
  if ( farRock > 0.01 ) g.c = mix( g.c, vec3( 0.150, 0.157, 0.170 ) * ( 0.8 + 0.4 * q1.r ), farRock );
  float worn = smoothstep( 0.34, 0.86, s0.g + ( q0.b - 0.5 ) * 0.35 + ( q1.a - 0.5 ) * 0.40 ) * ( 1.0 - iceK ) * ( 1.0 - 0.6 * smoothstep( 0.85, 1.0, airCover ) ), packK = max( roadCover, worn * 0.92 );
  float thick = airCover * 0.85 - 0.10 + ( ( q1.g - 0.5 ) * 0.6 + ( 0.5 - g.h ) * 0.5 ) * ( 1.0 - 0.8 * iceK ) - roadCover * 0.6 - iceK * 0.95 + ( 1.0 - max( max( s0.g, s1.r ), max( s0.a, s0.b ) ) ) * ( 1.0 - roadCover ) * ( 1.0 - iceK ) - wood * inside * 0.25 - worn * 1.35;
  float w = smoothstep( 0.0, 0.32, thick ) * ( 1.0 - bareK ) * ( 1.0 - crown * 0.75 );
  if ( iceK > 0.0 ) { g.c = mix( g.c, vec3( 0.050, 0.092, 0.112 ), 0.88 * iceK ); g.r = mix( g.r, 0.28, iceK ); }
  if ( packK > 0.0 ) {
    float k = packK * 0.7;
    g.c = mix( g.c * 0.9, vec3( 0.48, 0.50, 0.53 ) * ( 0.85 + 0.3 * q0.b ), k );
    g.r = mix( g.r, 0.72, k );
    hardG *= 1.0 - k;
  }
  vec3 fresh = vec3( 0.655, 0.795, 0.960 ) * ( 0.95 + 0.10 * q0.b ) * mix( vec3( 0.93, 0.955, 0.99 ), vec3( 1.02, 1.01, 1.0 ), q1.r );
  g.c = mix( g.c, fresh, w ); g.r = mix( g.r, 0.78, w );
  if ( roadCover > 0.02 ) {
    float near1 = 1.0 - smoothstep( 0.10, 0.45, gFoot ), groove = 0.5 + 0.5 * cos( edge * 5.2 + ( q0.r - 0.5 ) * 2.6 + ( q1.g - 0.5 ) * 7.0 ), sunk = max( wheelK, mix( 0.5, groove * groove * 0.8, near1 ) );
    float slop = roadCover * ( 1.0 - 0.45 * smoothstep( 0.85, 1.0, airCover ) ) * smoothstep( 0.28, 0.60, sunk * 0.55 + q0.b * 0.25 + q1.a * 0.32 + 0.10 );
    g.c = mix( g.c, mix( vec3( 0.150, 0.130, 0.112 ), vec3( 0.074, 0.062, 0.052 ), sunk ) * ( 0.75 + 0.5 * q0.g ), slop * 0.9 );
  }
  hardG *= 1.0 - w;
  if ( uTrample.z > 0.0 && gDist < 90.0 ) {
    vec2 tu = ( P - uTrample.xy ) * uTrample.z + 0.5;
    float soft = ( 1.0 - bareK ) * ( 1.0 - iceK * 0.9 ) * ( 1.0 - roadCover * 0.7 );
    if ( soft > 0.03 && max( abs( tu.x - 0.5 ), abs( tu.y - 0.5 ) ) < 0.492 ) {
      float m = trackAt( tu );
      g.c *= mix( vec3( 1.0 ), vec3( 0.70, 0.77, 0.87 ), m * soft );
      tAO *= 1.0 - 0.25 * m * soft;
    }
  }
}
#else
vec3 toCam = normalize( uCam - vWp );
vec2 bq = blown( P );
float iceK = smoothstep( 0.20, 0.80, s4.b + ( q0.r - 0.5 ) * 0.08 + ( q1.r - 0.5 ) * 0.20 ) * ( 1.0 - roadCover ), bareK = rockK;
{
  float duneH = dunes( bq ), ribH = ribs( bq ), away = 1.0 - smoothstep( 350.0, 1300.0, gDist ), thinK = smoothstep( 0.55, 0.85, s2.g ) * iceK;
  vec4 broad = ( texture2D( tNoise, PR / 613.0 ) + texture2D( tNoise, P / 271.0 + 0.17 ) ) * 0.5;
  float farK = smoothstep( 500.0, 1500.0, gDist );
  vec4 n1 = mix( q1, broad, farK ), n2 = mix( q2, broad.barg, farK );
  float shelf = texture2D( tNoise, vec2( vWp.y / 71.0 + n1.r * 0.35, 0.11 ) ).g - 0.5;
  float cliff = smoothstep( 0.20, 0.34, slope + ( n2.g - 0.5 ) * 0.16 + ( n1.g - 0.5 ) * 0.14 + shelf * 0.14 );
  if ( inside < 0.5 ) bareK = max( bareK, cliff );
  float ledge = smoothstep( 0.66, 0.86, detailN.y + ( q0.g - 0.5 ) * 0.34 + ( n1.a - 0.5 ) * 0.24 + shelf * 0.22 + airCover * 0.05 );
  float farRock = farK * bareK, gully = 0.0;
  vec3 facet = vec3( 0.0 );
  if ( farRock > 0.01 ) {
    vec4 a1 = texture2D( tNoise, P / 227.0 + 0.23 ), a2 = vec4( 0.0 );
    vec2 fall = baseN.xz / max( length( baseN.xz ), 0.01 ) * 24.0;
    for ( int i = -2; i < 3; i ++ ) a2 += texture2D( tNoise, ( P + fall * float( i ) ).yx / 97.0 + 0.4 );
    a2 = ( a2 / 5.0 - 0.5 ) * 1.7 + 0.5;
    float tier = texture2D( tNoise, vec2( vWp.y / 97.0 + a1.b * 0.8, 0.63 ) ).r, crag = ( a1.r - 0.5 ) * 1.1 + ( a2.g - 0.5 ) * 0.9 + ( tier - 0.5 ) * 0.7;
    gully = smoothstep( 0.04, 0.20, crag + ( baseN.y - 0.74 ) * 0.7 ) * farK;
    facet = vec3( a1.g - 0.5, ( a2.r - 0.5 ) * 0.6, a2.b - 0.5 ) * 1.7 * farRock;
    g.c = mix( g.c, vec3( 0.150, 0.157, 0.170 ) * ( 0.70 + 0.9 * smoothstep( -0.35, 0.25, crag - 0.4 * ( tier - 0.5 ) ) ), farRock );
  }
  float lie = max( max( 1.0 - bareK, ledge ), gully );
  float thick = airCover * 0.85 - 0.10 + ( ( n1.g - 0.5 ) * 0.6 + ( 0.5 - g.h ) * 0.5 ) * ( 1.0 - 0.8 * iceK ) - roadCover * 0.6 - iceK * 0.95;
  thick += ( 1.0 - max( max( s0.g, s1.r ), max( s0.a, s0.b ) ) ) * ( 1.0 - roadCover ) * ( 1.0 - iceK );
  float worn = smoothstep( 0.34, 0.86, s0.g + ( q0.b - 0.5 ) * 0.35 + ( q1.a - 0.5 ) * 0.40 ) * ( 1.0 - iceK ) * ( 1.0 - 0.6 * smoothstep( 0.85, 1.0, airCover ) ), packK = max( roadCover, worn * 0.92 );
  thick -= wood * inside * 0.25 + thinK * 0.5 + worn * 1.35;
  float scour = smoothstep( 0.68, 0.79, texture2D( tNoise, bq / vec2( 540.0, 190.0 ) + 0.53 ).g * 0.66 + q1.r * 0.20 + q0.b * 0.14 ) * inside * smoothstep( 2.0, 3.0, vWp.y ) * ( 1.0 - wood ) * ( 1.0 - iceK ) * ( 1.0 - roadCover ) * ( 1.0 - bareK );
  if ( scour > 0.01 ) {
    Soil turf = soil( L_DIRT, P );
    g.c = mix( g.c, turf.c * vec3( 0.95, 0.89, 0.75 ), scour ); g.r = mix( g.r, turf.r, scour ); g.h = mix( g.h, turf.h, scour );
    thick -= scour * 1.95;
  }
  float w = smoothstep( 0.0, 0.32, thick ) * lie * ( 1.0 - crown * 0.75 );

  if ( iceK > 0.0 ) {
    g.c = mix( g.c, vec3( 0.050, 0.092, 0.112 ), 0.88 * iceK );
    float cr = min( abs( texture2D( tNoise, P / 173.0 ).a - 0.5 ), abs( texture2D( tNoise, PR / 97.0 + 0.4 ).r - 0.5 ) * 1.5 ), px = min( gFoot * 0.012, 0.2 );
    float crack = 1.0 - smoothstep( 0.0015, 0.006 + px, cr ), haze = 1.0 - smoothstep( 0.0, 0.06, cr );
    g.c = mix( g.c, g.c * 1.5 + vec3( 0.10, 0.14, 0.16 ), ( crack * 0.8 + haze * 0.22 ) * iceK * ( 1.0 - 0.6 * thinK ) );
    g.c *= 1.0 - 0.3 * thinK;
    g.r = mix( g.r, 0.5, crack * iceK );
    float film = smoothstep( 0.42, 0.95, texture2D( tNoise, bq / vec2( 310.0, 120.0 ) ).b * 0.68 + texture2D( tNoise, bq / vec2( 97.0, 26.0 ) + 0.3 ).r * 0.22 + q1.g * 0.06 + ( 1.0 - iceK ) * 0.45 ) * ( 1.0 - 0.75 * thinK );
    g.c = mix( g.c, vec3( 0.50, 0.57, 0.65 ), film * iceK * 0.72 ); g.r = mix( mix( g.r, 0.10, 0.85 * iceK * ( 1.0 - crack ) ), 0.7, film * iceK );
    detailN = normalize( mix( detailN, baseN + vec3( q0.g - 0.5, 0.0, q0.a - 0.5 ) * 0.03, iceK * 0.92 ) );
    glaze = iceK * ( 1.0 - film ) * ( 1.0 - 0.6 * crack );
  }
  if ( packK > 0.0 ) {
    Soil pk = soil( L_COBBLE, P );
    float grit = smoothstep( 0.40, 0.75, q1.a * 0.55 + q0.b * 0.45 + wheelK * 0.22 - airCover * 0.12 );
    pk.c *= mix( vec3( 1.06, 1.08, 1.10 ), vec3( 0.78, 0.71, 0.63 ), grit * 0.8 ) * ( 1.0 - 0.22 * wheelK );
    pk.r = mix( pk.r, 0.42, wheelK * 0.7 );
    float show = smoothstep( 0.60, 0.80, q0.g * 0.4 + q1.r * 0.6 + wheelK * 0.24 + ( worn - roadCover ) * 0.07 - airCover * 0.10 ), k = packK * ( 1.0 - 0.8 * show );
    vec3 rn = normalize( baseN + vec3( pk.n.x + wheelN.x * 2.2, 0.0, pk.n.y + wheelN.y * 2.2 ) * bump );
    g.c = mix( g.c * 0.9, pk.c, k ); g.r = mix( g.r, pk.r, k ); g.h = mix( g.h, pk.h, k );
    detailN = normalize( mix( detailN, mix( rn, detailN, 0.45 ), k ) );
    hardG *= 1.0 - k;
    float dust = smoothstep( 0.35, 0.05, s2.r ) * inside, saw = smoothstep( 0.62, 0.92, s2.r ) * inside * packK, lies = smoothstep( 0.35, 0.65, q0.a * 0.5 + q1.g * 0.5 );
    g.c *= mix( vec3( 1.0 ), vec3( 0.60, 0.57, 0.56 ), dust * packK * ( 0.4 + 0.6 * lies ) );
    g.c = mix( g.c, vec3( 0.40, 0.275, 0.135 ) * ( 0.75 + 0.5 * q0.b ), saw * lies * 0.8 );
    g.r = mix( g.r, 0.95, saw * lies );
    if ( gDist < 400.0 ) {
      float pool = texture2D( tNoise, P / 23.0 + 0.47 ).g * 0.6 + q0.r * 0.15 + q1.g * 0.25 + wheelK * 0.07, iced = smoothstep( 0.60, 0.635, pool ) * packK * smoothstep( 0.985, 0.996, baseN.y ) * ( 1.0 - smoothstep( 250.0, 400.0, gDist ) );
      g.c = mix( g.c, mix( vec3( 0.42, 0.49, 0.55 ), vec3( 0.085, 0.115, 0.130 ), smoothstep( 0.61, 0.69, pool ) * ( 0.55 + 0.45 * q0.a ) ), iced );
      g.r = mix( g.r, 0.11, iced );
      detailN = normalize( mix( detailN, baseN, iced * 0.92 ) );
      w *= 1.0 - iced;
    }
    float churn = roadCover * ( 1.0 - 0.45 * smoothstep( 0.85, 1.0, airCover ) );
    if ( churn > 0.02 ) {
      vec2 cell = vec2( 1.0 / CORE_N, 0.0 );
      vec2 out1 = vec2( texture2D( tRoad, cuv + cell.xy ).g - texture2D( tRoad, cuv - cell.xy ).g, texture2D( tRoad, cuv + cell.yx ).g - texture2D( tRoad, cuv - cell.yx ).g );
      out1 /= max( length( out1 ), 1e-3 );
      float lane = edge * 5.2 + ( q0.r - 0.5 ) * 2.6 + ( q1.g - 0.5 ) * 7.0, groove = 0.5 + 0.5 * cos( lane ), near1 = 1.0 - smoothstep( 0.10, 0.45, gFoot );
      float sunk = max( wheelK, groove * groove * 0.75 * near1 + 0.35 * ( 1.0 - near1 ) );
      float slop = churn * smoothstep( 0.30, 0.62, sunk * 0.55 + q0.b * 0.25 + q1.a * 0.32 + 0.10 );
      Soil mire = soil( L_MUD, P );
      g.c = mix( g.c, mire.c * mix( vec3( 0.62, 0.56, 0.50 ), vec3( 0.36, 0.31, 0.27 ), sunk ), slop * 0.92 );
      g.r = mix( g.r, mix( 0.86, 0.38, sunk * smoothstep( 0.45, 0.7, q0.g ) ), slop );
      detailN = normalize( detailN + ( vec3( out1.x, 0.0, out1.y ) * sin( lane ) * 0.55 * near1 + vec3( mire.n.x, 0.0, mire.n.y ) * bump ) * churn );
      tAO *= 1.0 - 0.28 * sunk * slop;
      w *= 1.0 - slop;
    }
  }

  vec3 fresh = vec3( 0.655, 0.795, 0.960 ) * ( 0.95 + 0.10 * q0.b ) * mix( vec3( 0.93, 0.96, 0.995 ), vec3( 1.03, 1.02, 1.0 ), smoothstep( 0.30, 0.72, mix( 0.55, duneH / 1.15 + ( ribH - 0.04 ) * 2.0, away ) ) );
  float calm = mix( 0.35, 1.0, smoothstep( 0.35, 0.65, q2.a * 0.5 + q1.r * 0.5 ) ), form = w * calm * away * ( 1.0 - 0.7 * roadCover ) * ( 1.0 - 0.55 * iceK ) * ( 1.0 - 0.5 * s0.g );
  float e = max( 0.16, gFoot );
  vec2 sn = - vec2( dunes( bq + vec2( e, 0.0 ) ) - duneH, dunes( bq + vec2( 0.0, e ) ) - duneH ) / e;
#if !defined( HD_SUN ) || HD_SUN > 0
  if ( gDist < 420.0 ) sn -= vec2( ribs( bq + vec2( e, 0.0 ) ) - ribH, ribs( bq + vec2( 0.0, e ) ) - ribH ) / e * ( 1.0 - smoothstep( 200.0, 420.0, gDist ) );
#endif
  vec2 pn = ( BLOW * sn.x + vec2( BLOW.y, - BLOW.x ) * sn.y ) * form * 0.95;
  vec3 snowN = normalize( baseN + vec3( pn.x + g.n.x * 0.45, 0.0, pn.y + g.n.y * 0.45 ) );
  g.c = mix( g.c, fresh, w ); g.r = mix( g.r, 0.78, w );
  detailN = normalize( mix( mix( detailN, snowN, w ), baseN, farK * 0.7 ) + facet * ( 1.0 - 0.5 * w ) );
  hardG *= 1.0 - w;
  float snowK = max( w, roadCover * 0.5 );
  float open2 = inside * ( 1.0 - bareK ) * ( 1.0 - iceK ) * ( 1.0 - roadCover ) * step( 2.2, vWp.y ) * ( 1.0 - smoothstep( 500.0, 900.0, gDist ) );
  vec4 pit = open2 > 0.05 ? craterAt( P ) : vec4( 0.0 );
  if ( pit.w > 0.5 ) {
    float d = pit.x + ( q0.r - 0.5 ) * 0.7 + ( q0.b - 0.5 ) * 0.5, burnt = ( 1.0 - smoothstep( 0.7, 1.25, d ) ) * open2, spray = ( 1.0 - smoothstep( 0.9, 2.9, d ) ) * smoothstep( 0.42, 0.62, q0.g * 0.6 + q0.a * 0.4 + 0.12 / max( d, 0.4 ) ) * open2;
    g.c = mix( g.c, vec3( 0.060, 0.050, 0.042 ) * ( 0.7 + 0.6 * q0.b ), max( burnt, spray * 0.75 ) );
    g.r = mix( g.r, 0.9, max( burnt, spray ) );
    detailN = normalize( detailN - vec3( pit.y, 0.0, pit.z ) * ( smoothstep( 0.1, 0.6, d ) * ( 1.0 - smoothstep( 0.75, 1.0, d ) ) - 0.6 * smoothstep( 0.95, 1.15, d ) * ( 1.0 - smoothstep( 1.2, 1.7, d ) ) ) * 0.75 * open2 );
    tAO *= 1.0 - 0.35 * burnt;
    snowK *= 1.0 - burnt;
  }

  if ( gDist < 420.0 && inside > 0.5 && w > 0.2 ) {
    vec4 gone = texture2D( tNoise, P / 163.0 + 0.6 );
    float far1 = 1.0 - smoothstep( 180.0, 420.0, gDist ), b = min( gFoot * 0.5, 2.0 ), jag = ( q0.g - 0.5 ) * 0.5, open1 = w * far1 * ( 1.0 - 0.9 * wood ) * ( 1.0 - 0.8 * iceK ) * ( 1.0 - roadCover );
    vec3 tank = oldTrack( P + jag, vec2( 43.0, 39.0 ), vec2( 71.0, 97.0 ), vec2( 1.3, 0.9 ), 1.25, 1.30, 0.36, b ) * smoothstep( 0.32, 0.44, gone.r );
    vec3 two = oldTrack( PR + jag, vec2( 53.0, 61.0 ), vec2( 89.0, 67.0 ), vec2( 0.8, 1.4 ), 1.7, 1.15, 0.30, b ) * smoothstep( 0.36, 0.48, gone.g );
    vec3 sled = oldTrack( P.yx + jag * 0.4, vec2( 31.0, 37.0 ), vec2( 59.0, 83.0 ), vec2( 1.1, 0.7 ), 1.4, 0.44, 0.10, b ) * smoothstep( 0.36, 0.48, gone.b );
    float m = max( max( tank.x, two.x * 0.85 ), sled.x * 0.7 ) * open1;
    vec2 tilt = ( tank.yz + rot( two.yz, vec2( 0.8192, - 0.5736 ) ) + sled.zy * 0.6 ) * open1;
    g.c *= mix( vec3( 1.0 ), vec3( 0.50, 0.60, 0.76 ), m );
    g.r = mix( g.r, 0.62, m );
    detailN = normalize( detailN - vec3( tilt.x, 0.0, tilt.y ) * 1.1 + vec3( q0.a - 0.5, 0.0, q0.g - 0.5 ) * 0.3 * m );
    tAO *= 1.0 - 0.25 * m;
  }

#ifndef BAKE_WHOLE
${moving('g.c', 'g.r', '( 1.0 - bareK ) * ( 1.0 - iceK * 0.9 ) * ( 1.0 - roadCover * 0.7 )', 'snowK', 'q0.ag - 0.5')}#endif
}
#endif
`;

/** The tiles tell the snow from ice, rock and road by how bright and how rough it is. */
const live = /* glsl */ `{
  vec3 toCam = normalize( uCam - vWp );
  float white = smoothstep( 0.22, 0.50, diffuseColor.g ) * ( 1.0 - pooled );
  ${moving('diffuseColor.rgb', 'gr', 'white', 'smoothstep( 0.40, 0.60, diffuseColor.g ) * smoothstep( 0.55, 0.70, gr )', 'texture2D( tNoise, P / 9.7 ).ag - 0.5')}
}
`;

export const GROUND: Pick<MapLook, 'soil' | 'glsl' | 'uniforms'> = {
  soil: {
    lush: { file: 'snow_soft.webp', mean: [0.76, 0.735, 0.91], grain: [1 / 2.7, 0.55, 0.8, 0.6], way: 'shift' },
    dry: { file: 'snow_wind.webp', mean: [0.64, 0.69, 0.75], grain: [1 / 3.1, 0.8, 0.72, 0.7], way: 'shift' },
    dirt: { file: 'snow_dirt.webp', mean: [0.34, 0.335, 0.335], grain: [1 / 2.9, 0.9, 0.85, 1] },
    litter: { file: 'snow_wood.webp', mean: [0.40, 0.41, 0.42], grain: [1 / 2.6, 0.9, 0.88, 1], way: 'shift' },
    mud: { file: 'snow_dirt.webp', mean: [0.22, 0.225, 0.235], grain: [1 / 2.4, 0.8, 0.5, 1] },
    gravel: { mean: [0.17, 0.168, 0.165] },
    rock: { file: 'snow_rock.webp', mean: [0.105, 0.108, 0.114], grain: [1 / 8, 1.25, 0.86, 1], way: 'shift' },
    cobble: { file: 'snow_steps.webp', mean: [0.50, 0.53, 0.575], grain: [1 / 2.6, 0.85, 0.7, 0.9], way: 'turn' },
    ice: { file: 'snow_ice.webp', mean: [0.075, 0.125, 0.155], grain: [1 / 7, 0.18, 0.2, 0.9] },
  },
  glsl: { pars, before, after, cover, live: { pars: shared, main: live } },
  uniforms: () => ({ ...tracks }),
};
