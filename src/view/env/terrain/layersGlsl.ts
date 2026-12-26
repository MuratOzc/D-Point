export const LAYERS = /* glsl */ `
Soil g = soil( L_LUSH, P );
g.c *= mix( vec3( 0.80, 0.94, 0.84 ), vec3( 1.22, 1.10, 0.92 ), clamp( tint * 0.75 + ( q2.r - 0.5 ) * 0.9 + 0.1, 0.0, 1.0 ) );
if ( dry > 0.03 ) lay( g, soil( L_DRY, P ), dry * 0.9 );
g.c *= 0.80 + 0.40 * q1.b;
g.c = mix( g.c, g.c * vec3( 0.72, 0.86, 0.66 ), damp * 0.6 );
g.c *= 1.0 - 0.45 * s2.a * ( 1.0 - smoothstep( 12.0, 70.0, gDist ) );

if ( s1.b > 0.02 ) {
  float w = smoothstep( 0.42, 0.58, s1.b + ( q0.r - 0.5 ) * 0.3 );
  vec2 o = P - way.zw, a = vec2( o.x * way.x + o.y * way.y, - o.x * way.y + o.y * way.x );
  vec2 fp = vec2( a.x + 20.0 * sin( a.y / 290.0 + 1.0 ), a.y + 24.0 * sin( a.x / 400.0 + 2.0 ) );
  float across = ( turned < 0.0 ? fract( plot * 7.31 ) : turned ) > 0.5 ? fp.x : fp.y, row = 0.5 + 0.5 * cos( across * 9.6 + ( q0.g - 0.5 ) * 0.9 ), lane = smoothstep( 0.06, 0.0, abs( fract( across / 18.0 ) - 0.5 ) - 0.012 );
  float fade = 1.0 - smoothstep( 0.12, 0.42, gFoot );
  Soil c = soil( L_DRY, P * 1.25, gDx * 1.25, gDy * 1.25 );
  int crop = wideCrop >= 0.0 ? int( wideCrop ) : int( texelFetch( tSplat, ivec3( pc, 4 ), 0 ).a * 255.0 / CROP_STEP + 0.5 );
  vec3 kind = CROP_COLOR[ min( crop, 8 ) ];
  if ( crop == LAVENDER ) kind = mix( vec3( 0.19, 0.15, 0.095 ), kind, smoothstep( 35.0, 130.0, gDist ) );
  c.c = kind * ( 0.55 + 0.9 * dot( c.c / uTint[ L_DRY ], vec3( 0.333 ) ) * 0.5 ) * ( 0.86 + 0.28 * q1.r ) * mix( 0.93, 0.76 + 0.34 * row, fade );
  c.c *= 1.0 - 0.22 * lane * ( 1.0 - smoothstep( 1.0, 5.0, gFoot ) );
  c.h = mix( c.h, row, 0.5 ); c.r = 0.9;
  g.c = mix( g.c, c.c, w ); g.n = mix( g.n, c.n * 0.7, w ); g.r = mix( g.r, c.r, w ); g.h = mix( g.h, c.h, w );
}
if ( s1.g > 0.02 ) {
  vec2 o = P - way.zw, a = vec2( o.x * way.x + o.y * way.y, - o.x * way.y + o.y * way.x );
  vec2 fp = vec2( a.x + 20.0 * sin( a.y / 290.0 + 1.0 ), a.y + 24.0 * sin( a.x / 400.0 + 2.0 ) );
  bool turn = ( turned < 0.0 ? fract( plot * 7.31 ) : turned ) > 0.5;
  vec2 t = turn ? fp.yx : fp;
  vec2 ca = way.xy;
  vec2 dx = vec2( dot( gDx, ca ), dot( gDx, vec2( - ca.y, ca.x ) ) ), dy = vec2( dot( gDy, ca ), dot( gDy, vec2( - ca.y, ca.x ) ) );
  if ( turn ) { dx = dx.yx; dy = dy.yx; }
  Soil c = soil( L_FURROW, t, dx, dy );
  if ( turn ) c.n = c.n.yx;
  c.n = vec2( dot( c.n, vec2( ca.x, - ca.y ) ), dot( c.n, vec2( ca.y, ca.x ) ) );
  c.c *= 0.75 + 0.5 * q1.g;
  float w = smoothstep( 0.42, 0.58, s1.g + ( q0.r - 0.5 ) * 0.35 );
  g.c = mix( g.c, c.c, w ); g.n = mix( g.n, c.n, w ); g.r = mix( g.r, 0.95, w ); g.h = mix( g.h, c.h, w );
}
float litter = max( s0.b, sf.r * ( 1.0 - inside ) * 0.9 );
if ( litter > 0.02 ) lay( g, soil( L_LITTER, P ), litter * ( 0.75 + 0.4 * mott ) );
if ( s0.g > 0.02 ) lay( g, soil( L_DIRT, P ), clamp( s0.g + ( mott - 0.5 ) * 0.45, 0.0, 1.0 ) );
if ( s1.r > 0.02 ) {
  Soil c = soil( L_GRAVEL, P );
  c.c *= mix( vec3( 0.74, 0.72, 0.70 ), vec3( 1.12, 1.06, 0.95 ), pale ) * ( 0.82 + 0.36 * q1.r );
  c.c = mix( c.c, c.c * vec3( 0.80, 0.70, 0.58 ), smoothstep( 0.45, 0.72, q1.g ) * 0.6 );
  lay( g, c, clamp( s1.r * 1.25 + ( mott - 0.5 ) * 0.5, 0.0, 1.0 ) );
}
#ifdef L_SAND
if ( s4.r > 0.02 ) {
  float w = clamp( s4.r * 1.1 + ( mott - 0.5 ) * 0.4, 0.0, 1.0 ), deep = smoothstep( 0.6, 0.95, w );
  Soil c = soil( L_SAND, P );
  c.c = mix( uTint[ L_SAND ] * ( 0.86 + 0.2 * q0.b ), c.c, 0.25 + 0.75 * deep ); c.n *= 0.2 + 0.8 * deep; c.h = mix( 0.5, c.h, deep );
  lay( g, c, w );
}
#endif
if ( s0.a > 0.02 ) { Soil c = soil( L_MUD, P ); c.r = mix( 0.72, 0.46, q0.b ); lay( g, c, clamp( s0.a + ( mott - 0.5 ) * 0.3, 0.0, 1.0 ) ); }

float rock = max( s1.a, sf.a * ( 1.0 - inside ) ) + smoothstep( 0.20, 0.34, slope + ( mott - 0.5 ) * 0.12 - damp * 0.16 );
rock = clamp( rock, 0.0, 1.0 );
#ifdef LEDGE
if ( cut ) rock = 0.0;
#endif
vec3 rockN = vec3( 0.0 );
float rockK = 0.0;
if ( rock > 0.02 ) {
#ifdef HD_LITE
  Soil c = soil( L_ROCK, P );
  c.c *= ( 0.8 + 0.4 * q1.r ) * mix( vec3( 1.0 ), vec3( 1.55, 1.42, 1.18 ), pale );
  rockK = clamp( rock * 1.4 - 0.15, 0.0, 1.0 );
  g.c = mix( g.c, c.c, rockK ); g.r = mix( g.r, 0.86, rockK ); g.h = mix( g.h, c.h, rockK );
#else
  vec3 bw = pow( abs( baseN ), vec3( 5.0 ) );
#if defined( HD_SUN ) && HD_SUN == 0
  bw = step( max( bw.x, max( bw.y, bw.z ) ), bw );
#endif
  bw /= bw.x + bw.y + bw.z;
  vec3 dpx = dFdx( vWp ), dpy = dFdy( vWp ), acc = vec3( 0.0 );
  float rh = 0.0;
  if ( bw.x > 0.03 ) { cutGround( vWp.zy, q0.rg - 0.5 ); Soil c = soil( L_ROCK, vWp.zy, dpx.zy, dpy.zy ); acc += c.c * bw.x; rockN += vec3( 0.0, c.n.y, c.n.x ) * bw.x; rh += c.h * bw.x; }
  if ( bw.y > 0.03 ) { if ( bw.x > 0.03 ) cutGround( vWp.xz, q0.rg - 0.5 ); Soil c = soil( L_ROCK, vWp.xz, dpx.xz, dpy.xz ); acc += c.c * bw.y; rockN += vec3( c.n.x, 0.0, c.n.y ) * bw.y; rh += c.h * bw.y; }
  if ( bw.z > 0.03 ) { cutGround( vWp.xy, q0.rg - 0.5 ); Soil c = soil( L_ROCK, vWp.xy, dpx.xy, dpy.xy ); acc += c.c * bw.z; rockN += vec3( c.n.x, c.n.y, 0.0 ) * bw.z; rh += c.h * bw.z; }
  if ( max( bw.x, bw.z ) > 0.03 ) cutGround( P, q0.rg - 0.5 );
  float strata = texture2D( tNoise, vec2( vWp.y / 34.0 + q1.r * 0.05, 0.37 ) ).r;
  acc *= ( 0.72 + 0.56 * strata ) * mix( vec3( 1.0 ), vec3( 1.55, 1.42, 1.18 ), pale );
  Soil c; c.c = acc; c.n = vec2( 0.0 ); c.r = 0.86; c.h = rh;
  rockK = clamp( ( rock * 1.9 - 0.95 + ( rh - g.h ) * 0.5 ) * 2.2 + 0.5, 0.0, 1.0 );
  rockK = mix( rockK, rock, clamp( gFoot * 0.4, 0.0, 1.0 ) );
  g.c = mix( g.c, c.c, rockK ); g.n *= 1.0 - rockK; g.r = mix( g.r, c.r, rockK ); g.h = mix( g.h, rh, rockK );
#endif
}
`;

export const ICE_AND_PAVING = /* glsl */ `
#ifdef L_ICE
if ( s4.b > 0.02 ) {
  Soil c = soil( L_ICE, P );
  float w = smoothstep( 0.4, 0.6, s4.b + ( q0.r - 0.5 ) * 0.25 );
  g.c = mix( g.c, c.c, w ); g.n = mix( g.n, c.n * 0.35, w ); g.r = mix( g.r, c.r, w ); g.h = mix( g.h, 0.8, w );
  rockK *= 1.0 - w;
}
#endif
#ifdef L_PAVE
if ( s4.g > 0.02 ) {
  Soil c = soil( L_PAVE, P );
  c.c *= 0.82 + 0.36 * q1.r;
  lay( g, c, clamp( s4.g * 1.3 + ( mott - 0.5 ) * 0.25, 0.0, 1.0 ) );
}
#endif
`;
