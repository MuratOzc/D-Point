import * as THREE from 'three';
import { DEPTH_GLSL } from '../gpu/depth.ts';
import { AIR_GLSL, atmo } from '../env/air.ts';
import { csm, CSM_VEC4, FAR_SUN, lightBox, lightMap, lightPlane, sunShadowMap } from '../env/sky/sunlight.ts';
import { OPEN_GLSL, openBox, openMap } from '../env/sky/skylight.ts';
import { thermalUniform } from '../vehicles/kit.ts';

type U<T> = { value: T };
export interface FxUniforms {
  [k: string]: THREE.IUniform;
  uSunDir: U<THREE.Vector3>; uSunCol: U<THREE.Vector3>; uSky: U<THREE.Vector3>; uGround: U<THREE.Vector3>;
  uFogCol: U<THREE.Vector3>; uFogDen: U<number>; uAtmo: U<Float32Array>; uTime: U<number>; uThermal: U<number>;
  uDepth: U<THREE.Texture | null>; uDepthOn: U<number>; uRes: U<THREE.Vector2>; uLens: U<THREE.Vector2>;
  uLPos: U<THREE.Vector4[]>; uLCol: U<THREE.Vector3[]>;
  uAtlasA: U<THREE.Texture | null>; uAtlasB: U<THREE.Texture | null>; uFlow: U<THREE.Texture | null>; uNoise: U<THREE.Texture | null>;
  uShadeNear: U<THREE.Texture | null>; uShadeSum: U<THREE.Texture | null>; uShadeX: U<THREE.Vector3>; uShadeY: U<THREE.Vector3>; uShadeZ: U<THREE.Vector3>; uShadeBox: U<THREE.Vector4>; uShadeTop: U<number>;
  uCsm: U<Float32Array>; uSunMap: U<THREE.Texture | null>; uSunM: U<THREE.Matrix4>; uSunOn: U<number>;
}
export const MAX_LIGHTS = 4;
export function makeUniforms(): FxUniforms {
  return {
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Vector3(1, 1, 1) }, uSky: { value: new THREE.Vector3(0.3, 0.4, 0.5) }, uGround: { value: new THREE.Vector3(0.1, 0.1, 0.08) },
    uFogCol: { value: new THREE.Vector3(0.6, 0.7, 0.8) }, uFogDen: { value: 0 }, uAtmo: { value: atmo }, uTime: { value: 0 }, uThermal: thermalUniform,
    uDepth: { value: null }, uDepthOn: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uLens: { value: new THREE.Vector2(-10, 10) },
    uLPos: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4(0, 0, 0, 1)) }, uLCol: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3()) },
    uAtlasA: { value: null }, uAtlasB: { value: null }, uFlow: { value: null }, uNoise: { value: null },
    uShadeNear: { value: null }, uShadeSum: { value: null }, uShadeX: { value: new THREE.Vector3(1, 0, 0) }, uShadeY: { value: new THREE.Vector3(0, 0, 1) }, uShadeZ: { value: new THREE.Vector3(0, 1, 0) }, uShadeBox: { value: new THREE.Vector4() }, uShadeTop: { value: 0 },
    uCsm: { value: csm }, uSunMap: sunShadowMap, uSunM: { value: new THREE.Matrix4() }, uSunOn: { value: 0 }, hdLightMap: lightMap, hdLightBox: lightBox, hdLightPlane: lightPlane, hdOpenMap: openMap, uOpen: { value: openBox },
  };
}

export const HAZE = /* glsl */ `
uniform vec3 uFogCol; uniform float uFogDen;
${AIR_GLSL}${OPEN_GLSL}
void haze(vec3 rel,out vec3 T,out vec3 I){
  if(uAtmo[0].y>0.){T=exp(-hdDepth(rel,cameraPosition.y));I=hdInscatter(normalize(rel))*(1.-T);}
  else{float d=length(rel);T=vec3(exp(-uFogDen*uFogDen*d*d));I=uFogCol*(1.-T);}
}`;
export const FX_PARS = /* glsl */ `${DEPTH_GLSL}
uniform vec3 uSunDir,uSunCol,uSky,uGround; uniform float uTime,uThermal,uDepthOn;
uniform highp sampler2D uDepth; uniform vec2 uRes,uLens;
#ifdef LOW
uniform vec2 uLow;
#define DEPTH_AT ivec2(gl_FragCoord.xy/uLow*uRes)
#else
#define DEPTH_AT ivec2(gl_FragCoord.xy)
#endif
float sceneZ(){float z=texelFetch(uDepth,DEPTH_AT,0).r;return hdEyeZ(z,uLens);}
// Same curve as hdSharp in env/air.ts.
float outline(vec3 t){return smoothstep(.02,.3,dot(t,vec3(.3333)));}
float softFade(float viewZ,float soft){return uDepthOn>.5?clamp((sceneZ()-viewZ)/soft,0.,1.):1.;}
`;
export const SUN_GLSL = /* glsl */ `
uniform highp sampler2DShadow uSunMap; uniform vec4 uCsm[${CSM_VEC4}]; uniform mat4 uSunM; uniform float uSunOn;
${FAR_SUN}${OPEN_GLSL}
float sunAt(vec3 p,float size){
  float far=hdFarSun(p,uSunDir);
  if(uSunOn<.5)return far;
  vec3 c=(uSunM*vec4(p,1.)).xyz;
  for(int i=0;i<int(uCsm[6].x);i++){
    vec4 k=uCsm[i]; vec2 q=(c.xy-k.xy)*k.z; float r=min(size*.6*k.z,.03);
    if(max(abs(q.x),abs(q.y))>.49-r)continue;
    vec2 t=q+.5+vec2(float(i&1),float(i>>1)),s=uCsm[6].yz; float z=c.z-uCsm[4].w*.4;
    return far*(texture(uSunMap,vec3(t*s,z))+texture(uSunMap,vec3((t+vec2(r,r*.4))*s,z))+texture(uSunMap,vec3((t+vec2(-r*.4,r))*s,z))+texture(uSunMap,vec3((t-vec2(r,r*.4))*s,z))+texture(uSunMap,vec3((t+vec2(r*.4,-r))*s,z)))*.2;
  }
  return far;
}`;
export const FIRE_RAMP = /* glsl */ `
vec3 fireRamp(float t){
  vec3 c=mix(vec3(1.,.15,.015),vec3(1.,.3,.04),smoothstep(.12,.45,t));
  c=mix(c,vec3(1.,.55,.2),smoothstep(.45,.95,t));
  c=mix(c,vec3(1.,.83,.6),smoothstep(.95,1.7,t));
  return c*t*t*(1.7+5.2*t)*smoothstep(.06,.3,t);
}`;
export const OUT = /* glsl */ `
#include <tonemapping_fragment>
#include <colorspace_fragment>`;

export const premultiplied = {
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
} as const;

/** `trial`: every layer draws one piece without size, because the driver finishes a shader only at its first draw into a target. */
export const mainView = { camera: null as THREE.Camera | null, trial: false, depth: null as THREE.Texture | null };
// Probe and override-material passes would misread the instance layout, so every fx mesh needs this.
export function guard(mesh: THREE.Mesh, count: () => number): void {
  const g = mesh.geometry as THREE.InstancedBufferGeometry;
  mesh.onBeforeRender = (_r, scene, camera) => { g.instanceCount = (scene as THREE.Scene).overrideMaterial || camera !== mainView.camera ? 0 : Math.max(count(), +mainView.trial); };
}
export const rand = (a = 0, b = 1): number => a + (b - a) * Math.random();
export const srand = (): number => Math.random() * 2 - 1;
