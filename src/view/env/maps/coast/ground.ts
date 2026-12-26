import { BREAKWATER, MOLE_HALF, QUAYS, SOUTH_MOLE } from '../../../../world/maps/coast/layout.ts';

const f = (v: number) => v.toFixed(2), box = ([x, z, hx, hz]: readonly [number, number, number, number]) => `quayBox( P, vec4( ${f(x)}, ${f(z)}, ${f(hx)}, ${f(hz)} ) )`;
const arms = (pts: readonly { x: number; z: number }[], half: number) => pts.slice(1).map((b, i) => `quayArm( P, vec4( ${f(pts[i].x)}, ${f(pts[i].z)}, ${f(b.x)}, ${f(b.z)} ), ${f(half)} )`);
const largest = (terms: readonly string[]) => terms.reduce((a, b) => `max( ${a}, ${b} )`);

export const QUAY_PARS = /* glsl */ `
float quayBox( vec2 p, vec4 b ) { vec2 a = b.zw - abs( p - b.xy ); return min( a.x, a.y ); }
float quayArm( vec2 p, vec4 s, float half_ ) { vec2 d = s.zw - s.xy; return half_ - length( p - s.xy - d * clamp( dot( p - s.xy, d ) / dot( d, d ), 0.0, 1.0 ) ); }
vec4 quayHash( vec2 p ) { vec3 q = fract( p.xyx * vec3( 0.1031, 0.1030, 0.0973 ) ); q += dot( q, q.yzx + 33.33 ); return fract( vec4( q.xxy + q.yzz, q.x + q.y ) * vec4( q.zyx, q.z ) ); }
/** Share of a pixel that a line covers, whatever the distance. */
float quayLine( float d, float width ) { float w = max( gFoot, 0.015 ); return clamp( ( width * 0.5 + w * 0.5 - d ) / w, 0.0, 1.0 ) * min( 1.0, width / w ); }
`;

export const QUAY_FLOOR = /* glsl */ `
if ( P.x > -1125.0 && P.x < -540.0 && P.y > -285.0 && P.y < 245.0 ) {
  float arm = ${largest([...arms(BREAKWATER, MOLE_HALF), ...arms(SOUTH_MOLE, MOLE_HALF - 1.5)])}, apron = ${largest(QUAYS.map(box))}, inside_ = max( arm, apron );
  if ( inside_ > -16.0 ) {
    Soil b = soil( L_ROCK, P );
    b.c = mix( b.c * 0.8, vec3( 0.050, 0.056, 0.030 ), smoothstep( 0.9, -0.4, vWp.y ) * 0.75 );
    float bank = smoothstep( -16.0, -11.0, inside_ ) * smoothstep( 0.0, 1.2, 2.6 - vWp.y );
    g.c = mix( g.c, b.c, bank ); g.n = mix( g.n, b.n, bank ); g.r = mix( g.r, b.r, bank );
  }
  if ( inside_ > -0.6 ) {
    Soil c = soil( L_TARMAC, P );
    vec3 grit = c.c / uTint[ L_TARMAC ];
    vec2 cell = vec2( 5.5, 6.25 ), q = P / cell, id = floor( q ), jd = ( 0.5 - abs( fract( q ) - 0.5 ) ) * cell;
    vec4 h = quayHash( id );
    float flatten = 1.0 - smoothstep( 1.0, 5.0, gFoot ), j = min( jd.x, jd.y ), worn = smoothstep( 0.35, 0.75, q1.g * 0.6 + q0.r * 0.4 );
    float asphalt = smoothstep( 0.52, 0.56, q1.r + ( q0.b - 0.5 ) * 0.22 ) * step( 9.0, apron );
    vec3 slab = mix( vec3( 0.215, 0.205, 0.182 ), vec3( 0.315, 0.302, 0.272 ), mix( 0.5, h.x, flatten ) ) * ( 0.84 + 0.3 * q0.g ) * mix( vec3( 1.0 ), grit, 0.55 );
    slab *= 1.0 - 0.32 * quayLine( j, 0.5 ) * smoothstep( 0.3, 0.8, q0.b );
    slab = mix( slab, vec3( 0.045, 0.042, 0.036 ), quayLine( j, 0.05 ) * 0.9 );
    float weed = quayLine( j, 0.22 ) * smoothstep( 0.60, 0.72, q0.a * 0.5 + q1.b * 0.5 );
    slab = mix( slab, vec3( 0.075, 0.085, 0.028 ) * grit, weed );
    vec3 tar = mix( vec3( 0.070, 0.068, 0.065 ), vec3( 0.125, 0.120, 0.110 ), worn ) * grit;
    vec3 col = mix( slab, tar, asphalt );
    float oil = smoothstep( 0.66, 0.80, q0.r * 0.55 + q0.a * 0.45 ) * 0.55 + smoothstep( 0.55, 0.85, q1.a ) * 0.22;
    col *= 1.0 - oil * 0.7;
    col = mix( col, col * vec3( 1.25, 0.88, 0.62 ), smoothstep( 0.62, 0.78, q0.b * 0.5 + q1.r * 0.5 ) * 0.6 );
    float rx = min( abs( P.x + 796.0 ), abs( P.x + 785.0 ) ), onRail = step( -222.0, P.y ) * step( P.y, 214.0 ) * step( 0.0, apron );
    vec3 yellow = vec3( 0.36, 0.23, 0.035 ), white = vec3( 0.40, 0.39, 0.36 );
    float faded = smoothstep( 0.30, 0.62, q0.g * 0.6 + q1.b * 0.4 + ( c.h - 0.5 ) * 0.5 );
    col = mix( col, yellow * grit, onRail * faded * 0.75 * max( quayLine( abs( P.x + 798.2 ), 0.22 ), quayLine( abs( P.x + 782.6 ), 0.22 ) ) );
    vec2 bay = vec2( P.x + 740.0, P.y + 224.0 ), bays = step( vec2( 0.0 ), bay ) * step( bay, vec2( 128.0, 150.0 ) );
    float mark = max( quayLine( abs( mod( bay.x, 20.5 ) - 10.25 ), 0.16 ), quayLine( abs( mod( bay.y, 36.0 ) - 18.0 ), 0.16 ) );
    float lane = quayLine( abs( P.x + 757.5 ), 0.18 ) * step( 0.5, fract( P.y / 6.0 ) );
    col = mix( col, white * grit, max( bays.x * bays.y * mark, onRail * lane ) * faded * 0.7 );
    col = mix( col, vec3( 0.035 ), onRail * quayLine( rx, 0.34 ) * 0.85 );
    col = mix( col, vec3( 0.30, 0.27, 0.24 ), onRail * quayLine( rx, 0.09 ) );
    float coping = 1.0 - smoothstep( 0.95, 1.0, inside_ );
    float cut = quayLine( min( abs( inside_ - 0.98 ), min( abs( fract( P.x / 1.6 ) - 0.5 ), abs( fract( P.y / 1.6 ) - 0.5 ) ) * 1.6 + step( 0.98, inside_ ) * 9.0 ), 0.04 );
    col = mix( col, vec3( 0.33, 0.315, 0.275 ) * grit * ( 0.8 + 0.4 * q0.a ) * ( 1.0 - 0.8 * cut ), coping );
    float w = smoothstep( -0.6, 0.0, inside_ );
    g.c = mix( g.c, col, w );
    g.n = mix( g.n, c.n * mix( 0.35, 0.8, asphalt ), w );
    g.r = mix( g.r, mix( 0.80, 0.42, oil * 0.8 ), w );
    g.h = mix( g.h, 0.45 + 0.3 * q0.r - 0.3 * quayLine( j, 0.08 ), w );
    rockK *= 1.0 - w;
  }
}
`;
