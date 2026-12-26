import * as THREE from 'three';
import type { AirDef, VehicleDef } from '../../../core/types/vehicles.ts';
import type { AirId } from '../../../core/types/ids.ts';
import { AIR_TRAITS } from '../../../content/traits.ts';
import { AIR_GLSL, airUniform } from '../../env/air.ts';
import { GRAIN_GLSL, grainMap } from '../../gpu/grain.ts';
import { thermalUniform } from '../kit.ts';
import { noScars, SCAR_GLSL } from '../scars.ts';
import { cabinOf, HANDS } from './cabin.ts';
import { CABINS, sunInside } from './interior.ts';
import { airMarks, airSkin, loadAirSkin } from './skins.ts';
import { sunMap } from './sunmap.ts';
import { SHEETS } from './sheets.ts';

const SURFACES = 10;

const SKIN = /* glsl */ `
vec3 dpx=dFdx(vObj), dpy=dFdy(vObj), tilt=vec3(0.), oN=normalize(vObjN);
float foot=max(length(dpx),length(dpy))+1e-5, joint=0., shine=uPlain.x, tin=uPlain.y;
vec3 pc=cPlain;
int sf=int(vSurf+.5);
if(sf>0){
  int v=abs(oN.x)>=abs(oN.y)?0:oN.y>0.?1:2, at=(sf-1)*3;
  vec3 ch=uChart[at+v];
  if(ch.z==0.) ch=uChart[at+(v==0?(oN.y>0.?1:2):0)];
  float axis=abs(ch.z);
  vec3 q=axis>2.5?vec3(0.,1.,0.):vec3(axis>1.5||vObj.x>=0.?1.:-1.,0.,0.);
  vec2 w=vec2(vObj.z,dot(vObj,q)), a=vec2(dpx.z,dot(dpx,q)), b=vec2(dpy.z,dot(dpy,q));
  if(ch.z<0.){ w=w.yx; a=a.yx; b=b.yx; }
  w=w*uSheet.x+ch.xy; a*=uSheet.x; b*=uSheet.x;
  vec4 sk=textureGrad(tSkin,w,a,b);
  vec3 fo=textureGrad(tForm,w,a,b).xyz;
  pc=sk.rgb;
  joint=(1.-smoothstep(.0021,.0021+foot,sk.a*uSheet.y))*clamp(.0075/foot,.0,1.);
  tilt=(vec3(0.,0.,1.)*(fo.x-.5)+q*(fo.y-.5))*.5;
  tin=1.-step(.5,fo.z);
  shine=clamp((fo.z-.54*step(.5,fo.z))/.46,0.,1.);
}
pc=mix(pc,vTint.rgb,vTint.a); shine=mix(shine,.5,vTint.a); tin*=1.-vTint.a;
#ifdef INK
vec4 ink=texture2D(artMap,vArt.xy); if(ink.a<.01&&vArt.z<.5) discard;
pc=mix(pc,ink.rgb,ink.a); shine=mix(shine,.55,ink.a); tin*=1.-ink.a*.94;
#endif
pc*=mix(1.,.84,tin); shine=mix(shine,shine*.8+.14,tin);
pc*=1.-joint*.62; shine=mix(shine,.85,joint*.6);
pc*=mix(1.,.72,airWet*(1.-tin)); shine=mix(shine,min(shine,.28),airWet*.75);
float close=clamp(.02/foot-1.,0.,1.);
if(close>0.){ float g=vn(vObj*210.)-.5; pc*=1.+g*.05*close; shine+=g*.09*close; }
if(burnt>0.){
  float eaten=fbm(vObj*.95+3.), ash=smoothstep(.3,.8,fbm(vObj*vec3(7.,7.,2.4)+11.)+oN.y*.12);
#if defined(WRECK)||defined(INK)
  vec3 rib=abs(fract(vObj/.46)-.5)*.46;
  if(sf>0&&eaten>.56&&max(rib.z,abs(oN.y)>.6?rib.x:0.)<.2) discard;
#endif
  pc=mix(vec3(.014,.013,.012),vec3(.085,.08,.074),ash*smoothstep(.55,.35,eaten));
#ifdef DOUBLE_SIDED
  if(!gl_FrontFacing) pc=vec3(.008);
#endif
  shine=.95; tin=0.;
}`;

const SCARRED = /* glsl */ `
Scar sc=scarAt(vObj,oN);
if(scarSet.x>.5){
  pc=mix(pc,vec3(.0135,.0122,.0113),sc.soot*.9); shine=mix(shine,.95,sc.soot); tin*=1.-sc.soot;
  pc=mix(pc,vec3(.20,.205,.15),sc.flake*.7*(1.-tin)); pc=mix(pc,vec3(.62,.62,.61),sc.bare*(1.-.7*burnt)); shine=mix(shine,.4,sc.bare); tin=mix(tin,.85*(1.-burnt),sc.bare);
  pc*=1.-.97*sc.hole; shine=mix(shine,1.,sc.hole); tin*=1.-sc.hole;
  totalEmissiveRadiance+=scarGlow(sc.heat);
}`;

export function skinMaterial(def: AirDef, wreck: boolean, scars = noScars): THREE.MeshStandardMaterial {
  const [color, rough, metal] = AIR_TRAITS[def.id].plain, sheet = SHEETS[def.id], from = airSkin(def.id);
  const chart = Array.from({ length: SURFACES * 3 }, (_, i) => new THREE.Vector3(...[0, 1, 2].map((k) => sheet.charts[i * 3 + k] ?? 0)));
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1 });
  if (wreck) Object.assign(m, { side: THREE.DoubleSide, defines: { ...m.defines, WRECK: '' } });
  const u = {
    cPlain: { value: new THREE.Color(color) }, uPlain: { value: new THREE.Vector2(rough, metal) }, uChart: { value: chart }, uSheet: { value: new THREE.Vector2(sheet.scale, sheet.reach) },
    burnt: { value: wreck ? 1 : 0 }, thermal: thermalUniform, artMap: { value: null as THREE.Texture | null }, scars: { value: scars.scars.value }, scarSet: { value: scars.scarSet.value },
  };
  Object.assign(m.userData, { uniforms: u, dry: true });
  m.customProgramCacheKey = () => 'air-skin-8';
  m.onBeforeCompile = (p) => {
    Object.assign(p.uniforms, u, { tSkin: from.skin, tForm: from.form, tGrain: grainMap, uAtmo: airUniform });
    p.vertexShader = p.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float surf; attribute vec4 tint; attribute vec3 hpos; flat varying float vSurf; varying vec3 vObj; varying vec3 vObjN; varying vec4 vTint;\n#ifdef INK\nattribute vec3 art; varying vec3 vArt;\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf=surf; vObj=hpos; vObjN=normal; vTint=tint;\n#ifdef INK\nvArt=art;\n#endif');
    p.fragmentShader = p.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D tSkin,tForm; uniform vec3 uChart[${SURFACES * 3}]; uniform vec2 uSheet,uPlain; uniform vec3 cPlain; uniform float burnt,thermal; uniform mat3 normalMatrix;
flat varying float vSurf; varying vec3 vObj; varying vec3 vObjN; varying vec4 vTint;
#ifdef INK
uniform sampler2D artMap; varying vec3 vArt;
#endif
${AIR_GLSL}${GRAIN_GLSL}${SCAR_GLSL}`)
      .replace('#include <color_fragment>', `${SKIN}${SCARRED}\ndiffuseColor.rgb=pc;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(shine,.14,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=tin;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+normalMatrix*(tilt+sc.tilt));')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.directSpecular/=1.+reflectedLight.directSpecular*.45*tin;')
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(1.96+.3*(1.-dot(pc,vec3(.33)))*step(1.,vSurf)+burnt*.6+.6*sc.heat),thermal);`);
  };
  void loadAirSkin(def.id).catch((e: unknown) => { console.error(e); });
  return m;
}


function fittings() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.05 });
  m.customProgramCacheKey = () => 'air-fittings-2';
  m.onBeforeCompile = (p) => {
    p.uniforms.thermal = thermalUniform;
    p.fragmentShader = p.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float thermal;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.05,mix(.38,.7,smoothstep(.6,.9,vColor.a)),smoothstep(.1,.4,vColor.a));')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vColor.a>.75?.04:vColor.a>.25?.85:.3;')
      .replace('#include <opaque_fragment>', 'diffuseColor.a=1.;\n#include <opaque_fragment>\ngl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(1.86+.6*max(step(abs(vColor.a-.6),.03),step(abs(vColor.a-.95),.02))),thermal);');
  };
  return m;
}
function flame() {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending, fog: false });
  m.customProgramCacheKey = () => 'air-flame';
  m.onBeforeCompile = (p) => {
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOut,vEye;').replace('#include <project_vertex>', '#include <project_vertex>\nvOut=normalMatrix*normal; vEye=mvPosition.xyz;');
    p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOut,vEye;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat through=abs(dot(normalize(vOut),normalize(vEye))); diffuseColor.rgb*=through*through;');
  };
  return m;
}
function markings() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6 });
  m.customProgramCacheKey = () => 'air-marks';
  m.onBeforeCompile = (p) => {
    Object.assign(p.uniforms, { tMarks: airMarks(), thermal: thermalUniform });
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 muv; varying vec2 vMuv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMuv=muv;');
    p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tMarks; uniform float thermal; varying vec2 vMuv;')
      .replace('#include <color_fragment>', 'vec4 mk=texture2D(tMarks,vMuv); diffuseColor=vec4(mk.rgb,mk.a*(1.-thermal)*.96); if(diffuseColor.a<.01) discard;');
  };
  return m;
}

function glazing(color: number, opacity: number) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.04, metalness: 0, transparent: true, opacity, depthWrite: false, envMapIntensity: 1.5 });
  m.customProgramCacheKey = () => 'air-glass-2';
  m.onBeforeCompile = (p) => {
    p.uniforms.thermal = thermalUniform;
    p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nuniform float thermal;').replace('#include <opaque_fragment>', `vec3 shineBack=reflectedLight.directSpecular+reflectedLight.indirectSpecular;
float edge=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),3.), thick=opacity+edge*.3;
diffuseColor.a=clamp(thick+max(shineBack.r,max(shineBack.g,shineBack.b))*.8,0.,1.);
outgoingLight=((reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)*thick+shineBack)/diffuseColor.a;
#include <opaque_fragment>
gl_FragColor=mix(gl_FragColor,vec4(vec3(1.86),1.),thermal);`);
  };
  return m;
}
export function instrumentMaterial(id: AirId): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0, emissive: 0xffffff }), c = cabinOf(id);
  m.userData.dry = true;
  m.customProgramCacheKey = () => (CABINS.has(id) ? 'air-instruments-cabin' : 'air-instruments');
  m.onBeforeCompile = (p) => {
    if (CABINS.has(id)) sunInside(p, sunMap(id));
    Object.assign(p.uniforms, { uTurn: c.turns, tFaces: c.faces, tScreens: c.screens, uBall: c.ball });
    p.vertexShader = p.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec2 iuv; attribute vec4 tone,hand; uniform float uTurn[${HANDS}]; varying vec2 vIuv; varying vec4 vTone;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vIuv=iuv; vTone=tone;
if(tone.w==1.||tone.w==5.){ float a=-uTurn[int(hand.x+.5)]; vec3 q=position-hand.yzw, k=normal; transformed=hand.yzw+q*cos(a)+cross(k,q)*sin(a)+k*dot(k,q)*(1.-cos(a)); }`);
    p.fragmentShader = p.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tFaces,tScreens; uniform vec2 uBall; varying vec2 vIuv; varying vec4 vTone;')
      .replace('#include <color_fragment>', `vec3 ic=vTone.rgb, lamp; int ik=int(vTone.w+.5);
if(ik==0||ik==5) ic=texture2D(tFaces,vIuv).rgb;
else if(ik==2){
  float cr=cos(uBall.y), sr=sin(uBall.y), px=fwidth(vIuv.y)*1.2; vec2 q=vec2(cr*vIuv.x-sr*vIuv.y,sr*vIuv.x+cr*vIuv.y);
  float up=q.y*42.+uBall.x*57.29578, w=px*42., ten=abs(fract(up/10.+.5)-.5)*10., wide=mod(floor(up/10.+.5),2.)==0.?.34:.2;
  ic=mix(vec3(.16,.075,.03),vTone.rgb,smoothstep(-w,w,up));
  ic=mix(ic,vec3(.85),max(1.-smoothstep(w*.7,w*1.6,abs(up)),(1.-smoothstep(w*.5,w*1.3,ten))*step(abs(q.x),wide)*step(abs(up),75.)));
}
lamp=ic*.2;
if(ik==4){ lamp=texture2D(tScreens,vIuv).rgb*1.15; ic=vec3(.012); }
diffuseColor.rgb=ic;`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=lamp;');
  };
  return m;
}

export function airMaterials(vehicle: VehicleDef, wreck: boolean): Record<string, THREE.Material> {
  const paint = skinMaterial(vehicle as AirDef, wreck);
  if (wreck) {
    const char = new THREE.MeshStandardMaterial({ color: 0x17130f, roughness: 0.96, metalness: 0.15 });
    const none = new THREE.MeshBasicMaterial({ visible: false });
    return { paint, clear: char, decal: char, mark: none, glow: char, blur: none, burn: none, inst: char };
  }
  const [tint, opacity] = AIR_TRAITS[(vehicle as AirDef).id].glass;
  const all = {
    paint,
    clear: glazing(tint, opacity),
    decal: fittings(),
    mark: markings(),
    inst: instrumentMaterial((vehicle as AirDef).id),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    blur: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }),
    burn: flame(),
  };
  // The shared weather would wet the cabin from inside and settle snow on wings at 500 km/h.
  for (const m of Object.values(all)) m.userData.dry = true;
  return all;
}
