export const WET = /* glsl */ `
#if defined( HD_WET ) && defined( USE_FOG )
{
  float wet = airWet;
  if ( wet > 0.003 ) {
    vec3 wp = vFogRel + cameraPosition, gn = inverseTransformDirection( nonPerturbedNormal, viewMatrix );
    float up = smoothstep( 0.2, 0.95, gn.y );
    diffuseColor.rgb *= mix( 1.0, 0.56, wet * ( 1.0 - metalnessFactor ) );
    roughnessFactor = mix( roughnessFactor, max( roughnessFactor * mix( 0.72, 0.62, up ), 0.16 ), wet );
    #ifdef HD_PUDDLES
      vec2 pq = wp.xz * 0.16;
      float puddle = smoothstep( 0.60, 0.72, hdNoise( pq ) * 0.65 + hdNoise( pq * 3.1 + 7.0 ) * 0.35 ) * smoothstep( 0.992, 0.9993, gn.y ) * airPuddles;
      float near = 1.0 - smoothstep( 25.0, 60.0, length( vFogRel ) );
      vec3 fn = gn;
      if ( near * puddle > 0.0 ) {
        vec2 rp = wp.xz * 3.0, cell = floor( rp );
        vec3 h = hdHash3( cell );
        float t = fract( uAtmo[ 6 ].x * 1.4 + h.z ), r = length( rp - cell - 0.3 - 0.4 * h.xy );
        float ring = step( h.x, airRain * 1.4 ) * sin( ( r - t * 0.45 ) * 42.0 ) * smoothstep( 0.09, 0.0, abs( r - t * 0.45 ) ) * ( 1.0 - t );
        fn.xz += normalize( rp - cell - 0.3 - 0.4 * h.xy + 1e-4 ) * ring * 0.35 * near;
      }
      diffuseColor.rgb *= mix( 1.0, 0.45, puddle );
      roughnessFactor = mix( roughnessFactor, 0.06, puddle );
      normal = normalize( mix( normal, ( viewMatrix * vec4( normalize( fn ), 0.0 ) ).xyz, puddle ) );
    #endif
  }
}
#endif
#if defined( HD_SNOW ) && defined( USE_FOG )
#ifndef HD_BARE
#define HD_BARE 0.0
#endif
#ifndef HD_FALLEN
#define HD_FALLEN vec3( 0.655, 0.795, 0.960 )
#endif
if ( airCover > 0.003 ) {
  vec3 wp = vFogRel + cameraPosition, gn = inverseTransformDirection( nonPerturbedNormal, viewMatrix ), sn = inverseTransformDirection( normal, viewMatrix );
  #ifdef HD_LITE
  float lie = smoothstep( 0.36, 0.72, sn.y * 0.55 + gn.y * 0.45 + ( airCover - 1.0 ) * 0.32 ) * smoothstep( 0.0, 0.3, airCover ) * ( 1.0 - HD_BARE );
  #else
  float grain = hdValue( wp.xz * 2.3 + wp.y ) * 0.6 + hdValue( wp.xz * 9.1 - wp.y * 3.0 ) * 0.4;
  float lie = smoothstep( 0.42, 0.72, sn.y * 0.55 + gn.y * 0.45 + ( grain - 0.5 ) * 0.34 + ( airCover - 1.0 ) * 0.32 ) * smoothstep( 0.0, 0.3, airCover ) * ( 1.0 - HD_BARE );
  #endif
  diffuseColor.rgb = mix( diffuseColor.rgb, HD_FALLEN, lie );
  roughnessFactor = mix( roughnessFactor, 0.82, lie );
  metalnessFactor *= 1.0 - lie;
  #ifndef HD_LITE
  normal = normalize( mix( normal, nonPerturbedNormal, lie * 0.7 ) );
  #endif
}
#endif
`;
export const WET_PARS = /* glsl */ `
#ifdef HD_SNOW
  float hdValue( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); vec4 h = fract( sin( vec4( 0.0, 1.0, 57.0, 58.0 ) + dot( i, vec2( 1.0, 57.0 ) ) ) * 43758.5453 );
    return mix( mix( h.x, h.y, f.x ), mix( h.z, h.w, f.x ), f.y ); }
#endif
#ifdef HD_PUDDLES
  vec3 hdHash3( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * vec3( 0.1031, 0.1030, 0.0973 ) ); q += dot( q, q.yxz + 33.33 ); return fract( ( q.xxy + q.yzz ) * q.zyx ); }
  float hdNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( hdHash3( i ).x, hdHash3( i + vec2( 1, 0 ) ).x, f.x ), mix( hdHash3( i + vec2( 0, 1 ) ).x, hdHash3( i + 1.0 ).x, f.x ), f.y ); }
#endif`;
