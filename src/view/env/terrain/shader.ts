import type { MapLook } from '../maps/index.ts';
import { ICE_AND_PAVING, LAYERS } from './layersGlsl.ts';
import { ROADS, RUNWAYS } from './roadsGlsl.ts';
import { SOIL_PARS } from './soilGlsl.ts';
import { WIDE_LINES, WIDE_PARS, WIDE_READ, WIDE_TILT } from './wideGlsl.ts';

const FRAME = /* glsl */ `
#ifdef BORE
{
  vec2 to = vWp.xz - BORE_AT.xy, in1 = vec2( to.x * BORE_AT.z - to.y * BORE_AT.w, abs( to.x * BORE_AT.w + to.y * BORE_AT.z ) );
  // Coarse steps of the ground far away bulge out in front of the portal.
  if ( in1.y < BORE.y && in1.x < BORE.x && vWp.y < BORE.z + BORE.w && ( in1.x > 0.0 || in1.x > -12.0 && vWp.y > BORE.z + 0.8 ) ) discard;
}
#endif
#ifdef SHEET
const bool cut = false;
vec2 P = vFrom, M = vFrom, W = vWp.xz;
#elif defined( LEDGE )
bool cut = vUp.y < 0.5;
vec2 P = cut ? vec2( vWp.x * vUp.z - vWp.z * vUp.x, vWp.y ) : vWp.xz, M = vFrom, W = vWp.xz;
#else
vec2 P = vWp.xz, M = P, W = P;
#endif
#ifdef BAKE_GROUND
gDist = uBakeDist;
gDx = vec2( uBakeTexel, 0.0 ); gDy = vec2( 0.0, uBakeTexel );
gFoot = uBakeTexel;
#else
gDist = distance( vWp, uCam );
gDx = dFdx( P ); gDy = dFdy( P );
gFoot = max( length( gDx ), length( gDy ) );
#endif
float inside = 1.0 - smoothstep( CORE_HALF - 60.0, CORE_HALF - 6.0, max( abs( W.x ), abs( W.y ) ) );
vec2 cuv = ( ( M + CORE_HALF ) / CORE_CELL + 0.5 ) / CORE_N, suv = ( ( M + CORE_HALF ) / SPLAT_CELL + 0.5 ) / SPLAT_N, fuv = ( ( W + 16384.0 ) / 32.0 + 0.5 ) / 1025.0;
#ifdef HD_LITE
vec4 nt = inside > 0.5 ? texture2D( tNorCore, cuv ) : texture2D( tNorFar, fuv );
#ifdef LEDGE
vec3 baseN = normalize( vUp );
#else
vec3 baseN = normalize( decodeN( nt ) );
#endif
#else
vec4 nc = texture2D( tNorCore, cuv ), nf = texture2D( tNorFar, fuv );
vec4 nt = mix( nf, nc, inside );
#ifdef LEDGE
vec3 baseN = normalize( vUp );
#else
vec3 baseN = normalize( mix( decodeN( nf ), decodeN( nc ), inside ) );
#endif
#endif
float open = min( 1.0, nt.b * 1.085 );
vec4 s0 = texture( tSplat, vec3( suv, 0.0 ) ) * inside, s1 = texture( tSplat, vec3( suv, 1.0 ) ) * inside, s2 = texture( tSplat, vec3( suv, 2.0 ) ), s4 = texture( tSplat, vec3( suv, 4.0 ) ) * inside;
#ifdef LEDGE
if ( cut ) { s0 = vec4( 0.0, 1.0, 0.0, 0.0 ); s1 = vec4( 0.0 ); s2 *= 0.0; s4 = vec4( 0.0 ); }
#endif
vec4 sf = max( abs( W.x ), abs( W.y ) ) < CORE_HALF - 116.0 ? vec4( 0.0 ) : texture( tSplat, vec3( ( ( W + 16384.0 ) / 32768.0 * ( SPLAT_N - 1.0 ) + 0.5 ) / SPLAT_N, 3.0 ) );
vec2 PR = rot( P, vec2( 0.8192, 0.5736 ) );
#ifdef HD_LITE
vec4 q0 = texture2D( tNoise, P / 11.3 ), q1 = texture2D( tNoise, P / 97.0 + 0.31 ), q2 = texture2D( tNoise, P / 610.0 + 0.77 );
#else
vec4 q0 = clamp( ( texture2D( tNoise, P / 9.7 ) + texture2D( tNoise, PR.yx / 14.3 ).gbar - 1.0 ) * 0.75 + 0.5, 0.0, 1.0 ), q1 = clamp( ( texture2D( tNoise, P / 83.0 + 0.31 ) + texture2D( tNoise, PR / 131.0 ).barg - 1.0 ) * 0.75 + 0.5, 0.0, 1.0 ), q2 = texture2D( tNoise, P / 610.0 + 0.77 );
#endif
cutGround( P, q0.rg - 0.5 );
float mott = q1.r * 0.6 + q0.g * 0.4, slope = 1.0 - baseN.y;
float tint = mix( sf.g, s2.r, inside ), wood = mix( sf.r, s2.b, inside ), damp = s2.g * inside;
ivec2 pc = ivec2( clamp( ( M + CORE_HALF ) / SPLAT_CELL + 0.5, vec2( 0.0 ), vec2( SPLAT_N - 1.0 ) ) );
float plot = texelFetch( tSplat, ivec3( pc, 2 ), 0 ).r;
float dry = clamp( mix( sf.b, s0.r, inside ) + ( q1.g - 0.5 ) * 0.55 + ( q0.r - 0.5 ) * 0.35, 0.0, 1.0 );
float pale = 0.0, turned = -1.0;
vec4 way = vec4( uField.xy, 0.0, 0.0 );
${WIDE_READ}`;

const STONES_AND_WOODS = /* glsl */ `
#if !defined( HD_SUN ) || HD_SUN > 0
if ( loose > 0.03 && gDist < 36.0 ) {
  stones( g, P, 0.31, loose * 0.5 * ( 1.0 - smoothstep( 18.0, 36.0, gDist ) ) );
  if ( gDist < 15.0 ) stones( g, P + 7.31, 0.12, loose * 0.8 * ( 1.0 - smoothstep( 7.0, 15.0, gDist ) ) );
}
#endif

float crown = wood * smoothstep( 900.0, 2600.0, gDist + ( 1.0 - inside ) * 1500.0 );
if ( crown > 0.01 ) {
#ifdef HD_LITE
  float clump = q1.g * 0.6 + q0.r * 0.4;
  vec3 leaf = mix( uCrown[ 0 ], uCrown[ 1 ], smoothstep( 0.25, 0.8, clump ) );
  crown *= smoothstep( 0.18, 0.5, wood + ( clump - 0.5 ) * 0.7 );
  g.c = mix( g.c, leaf, crown ); g.r = mix( g.r, 0.95, crown );
  rockK *= 1.0 - crown;
#else
  vec4 c0 = texture2D( tNoise, P / 61.0 ), c2 = texture2D( tNoise, PR.yx / 97.0 ), c1 = texture2D( tNoise, PR / 383.0 );
  float clump = clamp( ( c0.g + c2.r + c1.b - 1.5 ) * 0.62 + 0.5, 0.0, 1.0 );
  vec3 leaf = mix( uCrown[ 0 ], uCrown[ 1 ], smoothstep( 0.25, 0.8, clump ) );
  leaf = mix( leaf, uCrown[ 2 ], smoothstep( 0.4, 0.7, q2.g + smoothstep( 120.0, 420.0, vWp.y ) * 0.4 ) * 0.75 );
  crown *= smoothstep( 0.18, 0.5, wood + ( clump - 0.5 ) * 0.7 );
  g.c = mix( g.c, leaf, crown ); g.r = mix( g.r, 0.95, crown );
  g.n = mix( g.n, ( vec2( c0.r, c0.b ) + vec2( c2.b, c2.g ) - 1.0 ) * 0.9 * ( 1.0 - smoothstep( 4.0, 18.0, gFoot ) ), crown );
  rockK *= 1.0 - crown;
#endif
}
float high = ( 1.0 - inside ) * smoothstep( uSnowLine.x, uSnowLine.y, vWp.y + ( q2.b - 0.5 ) * 420.0 + ( q1.r - 0.5 ) * 160.0 ) * smoothstep( 0.42, 0.16, slope );
g.c = mix( g.c, vec3( 0.72, 0.76, 0.82 ), high );
rockK *= 1.0 - high * 0.8;
`;

const SHADE = /* glsl */ `
float shadeWood = wood * smoothstep( 260.0, 700.0, gDist ) * ( 1.0 - roadCover );
float tAO = open * mix( 1.0, 0.62, shadeWood ) * ( 0.62 + 0.38 * smoothstep( 0.0, 0.55, g.h + 0.18 * smoothstep( 20.0, 120.0, gDist ) ) );
tSun *= mix( 1.0, 0.55, shadeWood * ( 1.0 - crown ) );
float bump = 1.0 - 0.55 * smoothstep( 80.0, 900.0, gDist );
vec3 detailN = normalize( baseN + vec3( g.n.x, 0.0, g.n.y ) * bump * ( 1.0 - rockK ) + rockN * bump * rockK );
float hardG = max( max( rockK, roadCover ), s4.g );`;

const FALLEN = /* glsl */ `if ( airCover > 0.0 ) {
  float lie = smoothstep( 0.45, 0.85, baseN.y + ( q0.g - 0.5 ) * 0.12 ), deep = airCover * 1.5 - 0.35 + ( q1.g - 0.5 ) * 0.5 + ( 0.5 - g.h ) * 0.35 - roadCover * 0.35;
  float w = clamp( smoothstep( 0.0, 0.45, deep ) * lie, 0.0, 1.0 );
  g.c = mix( g.c, vec3( 0.74, 0.78, 0.84 ) * ( 0.93 + 0.1 * q0.b ), w ); g.r = mix( g.r, 0.72, w );
  detailN = normalize( mix( detailN, normalize( baseN + vec3( q0.r - 0.5, 0.0, q0.a - 0.5 ) * 0.12 ), w ) );
  hardG *= 1.0 - w;
}`;

const WETNESS = /* glsl */ `
if ( airWet > 0.0 ) {
  float up = smoothstep( 0.55, 0.98, baseN.y ), soak = airWet * ( 1.0 - crown * 0.7 );
  g.c *= mix( 1.0, mix( 0.62, 0.72, hardG ), soak );
  g.r = mix( g.r, g.r * mix( 0.80, mix( 0.42, 0.56, max( s4.g, paved ) ), hardG * up ), soak );
  float film = asphalt * soak;
  g.c *= 1.0 - 0.68 * film * ( 1.0 - smoothstep( 0.12, 0.30, g.c.g ) );
  g.r = mix( g.r, mix( 0.16, 0.40, smoothstep( 0.3, 0.7, mott ) ), film * up );
  detailN = normalize( mix( detailN, baseN, film * 0.6 ) );
}
#ifndef HD_LITE
vec3 calm = vec3( 0.0, 1.0, 0.0 );
float pooled = glaze, puddles = max( airPuddles, DAMP );
if ( puddles > 0.0 && gDist < 420.0 ) {
  float level = smoothstep( 0.985, 0.9985, baseN.y ), bowl = q1.b * 0.42 + q0.g * 0.33 + ( 1.0 - g.h ) * 0.25;
  bowl += mix( roadCover > 0.5 ? 0.05 : -0.02, -0.07, max( s4.g, paved ) ) + 0.17 * rut;
  float rise = bowl + puddles * 0.21 - 0.70, soaked = DAMP * smoothstep( -0.13, -0.01, rise ) * level * ( 1.0 - airWet ) * ( 1.0 - smoothstep( 240.0, 420.0, gDist ) );
  g.c *= 1.0 - 0.45 * soaked; g.r *= 1.0 - 0.5 * soaked;
  float pool = smoothstep( 0.0, 0.035, rise ) * level * mix( 1.0, 0.75, smoothstep( 15.0, 90.0, gDist ) ) * ( 1.0 - smoothstep( 240.0, 420.0, gDist ) );
  if ( pool > 0.0 ) {
    pooled = max( pooled, pool );
    vec3 still = vec3( 0.0, 1.0, 0.0 );
    if ( airRain > 0.02 && gDist < 45.0 ) {
      vec2 cell = P * 2.6, ic = floor( cell );
      vec3 hh = fract( sin( vec3( dot( ic, vec2( 127.1, 311.7 ) ), dot( ic, vec2( 269.5, 183.3 ) ), dot( ic, vec2( 419.2, 371.9 ) ) ) ) * 43758.5 );
      vec2 rr = cell - ic - 0.3 - 0.4 * hh.xy;
      float tt = fract( airTime * 1.4 + hh.z ), d = length( rr ), ring = sin( ( d - tt * 0.45 ) * 42.0 ) * smoothstep( 0.09, 0.0, abs( d - tt * 0.45 ) ) * ( 1.0 - tt ) * step( hh.x, airRain );
      still.xz += rr / max( d, 1e-3 ) * ring * 0.35 * ( 1.0 - smoothstep( 20.0, 45.0, gDist ) );
    }
    g.c = mix( g.c, g.c * vec3( 0.42, 0.40, 0.36 ), pool ); g.r = mix( g.r, 0.05, pool );
    calm = normalize( still );
    detailN = normalize( mix( detailN, calm, smoothstep( 0.0, 0.35, pool ) ) );
    tAO = mix( tAO, open * 0.74, pool );
  }
}
#endif
diffuseColor.rgb = clamp( g.c, 0.0, 1.0 );
`;

const ground = ({ glsl }: MapLook) => `${FRAME}
${glsl?.before ?? ''}${LAYERS}
${glsl?.after ?? ''}${ICE_AND_PAVING}${WIDE_LINES}${ROADS}${RUNWAYS}${STONES_AND_WOODS}${SHADE}
#ifndef HD_LITE
float glaze = 0.0;
#endif
${glsl?.cover ?? FALLEN}${WETNESS}`;
export const groundShader = (look: MapLook): { pars: string; main: string } => ({ pars: `const float DAMP = ${(look.damp ?? 0).toFixed(3)};\n${SOIL_PARS}\n${WIDE_PARS}${WIDE_TILT}\n${look.glsl?.pars ?? ''}`, main: ground(look) });
