import * as THREE from 'three';
import { KEEP_NEAR } from '../gpu/depth.ts';
import type { AirId } from '../../core/types/ids.ts';
import { sunInside } from '../vehicles/air/interior.ts';
import { sunMap } from '../vehicles/air/sunmap.ts';
import { thermalUniform } from '../vehicles/kit.ts';
import { sheets } from './stock.ts';

const made = new Map<AirId | '', THREE.MeshStandardMaterial>();
export function menMaterial(cabin?: AirId): THREE.MeshStandardMaterial {
  const had = made.get(cabin ?? '');
  if (had) return had;
  const m = makeMenMaterial(cabin);
  made.set(cabin ?? '', m);
  return m;
}
export function makeMenMaterial(cabin?: AirId): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.userData.dry = true;
  m.customProgramCacheKey = () => (cabin ? 'men-cabin-1' : 'men-1');
  m.onBeforeCompile = (p) => {
    Object.assign(p.uniforms, sheets, { thermal: thermalUniform });
    if (cabin) sunInside(p, sunMap(cabin));
    p.vertexShader = p.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 uv1; varying vec2 vSheet,vKind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSheet=uv; vKind=uv1;');
    if (cabin) p.vertexShader = p.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>${KEEP_NEAR}`);
    p.fragmentShader = p.fragmentShader
      .replace('#include <common>', `#include <common>
uniform mediump sampler2DArray tFace,tFold,tStuff,tStuffForm; uniform float thermal; varying vec2 vSheet,vKind;${cabin ? ' uniform float uCabinBounce,uCabinLow;' : ''}`)
      .replace('#include <color_fragment>', `
int kind=int(vKind.x+.5), stuff=kind&15, fold=kind>>4;
bool flesh=stuff>7;
vec2 fine=vSheet*(flesh?26.:vKind.y);
vec4 fs=fold>0?texture(tFold,vec3(vSheet,float(fold-1))):vec4(.5,.5,.5,1.), sf=texture(tStuffForm,vec3(fine,flesh?2.:float(stuff))), ss=flesh?texture(tFace,vec3(vSheet,float(stuff-8))):texture(tStuff,vec3(fine,float(stuff)));
vec3 pc=flesh?ss.rgb*vColor.rgb:ss.rgb*2.*pow(max(vColor.rgb,0.),vec3(2.2))*(.55+.9*fs.b);
bool eye=flesh&&vSheet.x>.56&&vSheet.y>.26;
float shine=ss.a, hollow=pow(max(vColor.a,0.),1.7)*fs.a;
vec2 slope=(fs.xy*2.-1.)+(sf.xy*2.-1.)*(eye?0.:flesh?.22:.8);
if(flesh&&!eye) pc=mix(pc,pc*vec3(1.02,.84,.76),.5*(1.-hollow));
diffuseColor=vec4(pc,1.);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(shine,.08,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=stuff==1?.85:0.;')
      .replace('#include <normal_fragment_maps>', `
{
  vec3 q0=dFdx(-vViewPosition), q1=dFdy(-vViewPosition), n1=cross(q1,normal), n0=cross(normal,q0);
  vec2 s0=dFdx(vSheet), s1=dFdy(vSheet);
  vec3 tx=n1*s0.x+n0*s1.x, ty=n1*s0.y+n0*s1.y;
  float size=max(dot(tx,tx),dot(ty,ty));
  if(size>0.){ size=inversesqrt(size); normal=normalize(normal*sqrt(max(.05,1.-dot(slope,slope)))+(tx*slope.x+ty*slope.y)*size); }
}`)
      .replace('#include <aomap_fragment>', `
{
  float deep=hollow${cabin ? '*mix(.42,.80,uCabinLow)' : ''}, nv=saturate(dot(geometryNormal,geometryViewDir));
  reflectedLight.indirectDiffuse*=deep;
#if NUM_DIR_LIGHTS > 0
  if(flesh&&!eye){ float d=dot(nonPerturbedNormal,directionalLights[0].direction); reflectedLight.indirectDiffuse+=directionalLights[0].color*${cabin ? '.06' : '.08'}*hollow*smoothstep(-.35,.1,d)*smoothstep(.55,.1,d)*vec3(.62,.16,.08)*diffuseColor.rgb; }
#endif
${cabin ? `#ifdef HD_SUN
  reflectedLight.indirectDiffuse+=directionalLights[0].color*hdFarSun(vFogRel+cameraPosition,cross(uCsm[4].xyz,uCsm[5].xyz))*uCabinBounce*.7*sqrt(hollow+.03)*BRDF_Lambert(material.diffuseColor);
#endif` : ''}
  reflectedLight.indirectSpecular*=saturate(pow(nv+deep,exp2(-16.*material.roughness-1.))-1.+deep)*(eye?1.6:${cabin ? '.6' : '1.'});
  reflectedLight.directSpecular*=mix(.4,1.,hollow);
}`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(flesh?2.45:2.2+.1*fs.b),thermal);');
  };
  return m;
}
