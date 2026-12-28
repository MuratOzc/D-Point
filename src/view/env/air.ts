import * as THREE from 'three';

/** The state of the air, shared by every outdoor shader. `SkyView` fills it each frame; everyone else only reads. Shaders: put `AIR_GLSL` in front, add `uAtmo: airUniform`, then use the names it defines. Lit materials get it with their fog already. Must stay one typed array: UniformsUtils.clone keeps it by reference, which is how every material shares it. */
export const AIR_VEC4 = 12;
export const atmo = new Float32Array(AIR_VEC4 * 4);
/** For a picture that is gathered from several small ones: how much finer it is read, and which of them comes now. */
export const setGathered = (levels: number, place: number): void => { atmo[31] = levels; atmo[27] = place; };
export const airUniform: { value: Float32Array } = { value: atmo };

export const air = {
  /** m/s, blowing towards (x, z); and the metres it has travelled. Animate with the metres, never with time * wind. */
  wind: new THREE.Vector2(3, 1),
  drift: new THREE.Vector2(),
  wet: 0, puddles: 0, cover: 0, rain: 0, snow: 0, dust: 0,
  sunDir: new THREE.Vector3(0, 1, 0),
  sun: new THREE.Color(1, 1, 1),
  sky: new THREE.Color(0.3, 0.3, 0.3),
  flash: 0,
};

export const AIR_GLSL = /* glsl */ `
#ifndef HD_ATMO
#define HD_ATMO
uniform vec4 uAtmo[${AIR_VEC4}];
#define airSunDir uAtmo[4].xyz
#define airTime uAtmo[6].x
#define airFlash uAtmo[6].z
#define airPlace uAtmo[6].w
/** How many levels finer pictures are read, as the small picture becomes a large one. */
#define airBias uAtmo[7].w
#define airWet uAtmo[8].x
#define airPuddles uAtmo[8].y
#define airCover uAtmo[8].z
#define airRain uAtmo[8].w
#define airWind uAtmo[9].xy
#define airDrift uAtmo[9].zw
#define airSun uAtmo[10].rgb
#define airSnow uAtmo[10].w
#define airSky uAtmo[11].rgb
#define airDust uAtmo[11].w
float hdColumn(float s,float k,float y,float dy,float len){
  float t=dy*k;
  return s*exp(-max(y,-200.)*k)*len*(abs(t)>1e-3?(1.-exp(-max(t,-60.)))/t:1.-.5*t);
}
/** The 3.6 of sightRange and thermalRange in world/weather.ts is where h*h/(h+1) hides a vehicle. */
vec3 hdDepth(vec3 rel,float y){
  float len=length(rel),h=hdColumn(uAtmo[0].x,uAtmo[0].y,y,rel.y,len)+hdColumn(uAtmo[0].z,uAtmo[0].w,y,rel.y,len);
  return vec3(h*h/(h+1.))
    +uAtmo[5].rgb*hdColumn(1.,uAtmo[5].w,y,rel.y,len);
}
/** Optical depth of the haze straight up from a height. */
float hdOver(float y){return uAtmo[0].x/max(uAtmo[0].y,1e-6)*exp(-max(y,-200.)*uAtmo[0].y)+uAtmo[0].z/max(uAtmo[0].w,1e-6)*exp(-max(y,-200.)*uAtmo[0].w);}
vec3 hdInscatter(vec3 d){
  float h=max(dot(d,uAtmo[4].xyz)*.5+.5,0.);
  float h4=h*h*h*h,h16=h4*h4*h4*h4;
  vec3 c=uAtmo[1].rgb+uAtmo[2].rgb*h4+uAtmo[3].rgb*h16*h16*h16;
  return c*(1.+uAtmo[6].z*pow(max(dot(d,uAtmo[7].xyz),0.),6.));
}
/** Share of a flame or lamp that still shows its shape through air that lets this much through. It goes with the things around it, however bright it is; the rest is a glow. */
float hdSharp(vec3 t){return smoothstep(.02,.3,dot(t,vec3(.3333)));}
vec3 hdFog(vec3 col,vec3 rel,float y){
  vec3 t=exp(-hdDepth(rel,y));
  return col*t+hdInscatter(normalize(rel))*(1.-t);
}
#endif`;
