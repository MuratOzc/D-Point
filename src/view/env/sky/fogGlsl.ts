import { AIR_GLSL } from '../air.ts';
import { OPEN_GLSL } from './skylight.ts';
import { HULL_GLSL } from './hulls.ts';

export const FOG_PARS_VERTEX = /* glsl */ `
#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vFogRel;
  #ifdef HD_LITE
    varying vec3 vFogLeft, vFogGlow;
    ${AIR_GLSL}
  #endif
#endif`;
export const FOG_VERTEX = /* glsl */ `
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogRel = mvPosition.xyz * mat3( viewMatrix );
  #ifdef HD_LITE
    vFogLeft = exp( - hdDepth( vFogRel, cameraPosition.y ) );
    vFogGlow = hdInscatter( normalize( vFogRel ) ) * ( 1.0 - vFogLeft );
  #endif
#endif`;
export const FOG_PARS_FRAGMENT = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying vec3 vFogRel;
  #ifdef HD_LITE
    varying vec3 vFogLeft, vFogGlow;
  #endif
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
  ${AIR_GLSL}
  #ifdef HD_SUN
    ${OPEN_GLSL}
    ${HULL_GLSL}
    vec4 hdOpen = vec4( 1.0, 0.0, 0.0, 1.0 );
    #undef airWet
    #undef airPuddles
    #undef airCover
    #undef airRain
    #define airWet ( uAtmo[ 8 ].x * hdOpen.w )
    #define airPuddles ( uAtmo[ 8 ].y * hdOpen.w )
    #define airCover ( uAtmo[ 8 ].z * hdOpen.w )
    #define airRain ( uAtmo[ 8 ].w * hdOpen.w )
  #endif
#endif`;
export const FOG_FRAGMENT = /* glsl */ `
#ifdef USE_FOG
  if ( uAtmo[0].y > 0.0 ) {
    #ifdef FOG_ADDITIVE
      gl_FragColor.rgb *= exp( - hdDepth( vFogRel, cameraPosition.y ) );
    #else
      #ifdef PREMULTIPLIED_ALPHA
        vec3 fogT = exp( - hdDepth( vFogRel, cameraPosition.y ) );
        gl_FragColor.rgb = gl_FragColor.rgb * fogT + hdInscatter( normalize( vFogRel ) ) * ( 1.0 - fogT ) * gl_FragColor.a;
      #elif defined( HD_LITE )
        gl_FragColor.rgb = gl_FragColor.rgb * vFogLeft + vFogGlow;
      #else
        gl_FragColor.rgb = hdFog( gl_FragColor.rgb, vFogRel, cameraPosition.y );
      #endif
    #endif
  } else {
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
    #else
      float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
    #endif
    #ifdef FOG_ADDITIVE
      gl_FragColor.rgb *= 1.0 - fogFactor;
    #else
      gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
    #endif
  }
#endif`;
