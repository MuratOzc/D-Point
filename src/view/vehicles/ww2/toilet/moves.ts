import * as THREE from 'three';
import { clamp, damp, smooth } from '../../../../core/math.ts';
import { asset } from '../../../../core/files.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import type { VehicleState } from '../../../../core/types/state.ts';
import { after, patchMaterial } from '../../../env/patch.ts';
import { known, named } from '../../made/known.ts';
import type { AnimatedNode, MovingParts, VehicleModel } from '../../model.ts';

export interface Moving { lid: AnimatedNode; handle: AnimatedNode; head: AnimatedNode; eyes: AnimatedNode[]; tilt: number; }
interface Bend { uJaw: { value: number }; uLid: { value: number }; uRoot: { value: THREE.Matrix4 }; }
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), _p = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _m = new THREE.Matrix4(), _w = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1);
const JAW = 0.8, STARE = 0.62;
const camera = { at: new THREE.Vector3(), seen: false }, clock = { value: 0 };

export const toiletMoves = known('toiletMoves', (m: Moving) => ({ nodes }: MovingParts): ReturnType<NonNullable<VehicleModel['animate']>> => {
  const objOf = (n: AnimatedNode) => nodes.find((x) => x.def === n)!.obj, [lid, handle, head] = [m.lid, m.handle, m.head].map(objOf), eyes = m.eyes.map((n) => ({ obj: objOf(n), n, look: new THREE.Quaternion() }));
  const bend: Bend = { uJaw: { value: 0 }, uLid: { value: 0 }, uRoot: { value: new THREE.Matrix4() } }, at = new THREE.Vector3(), turn = new THREE.Quaternion(), fly = { on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler() };
  for (const o of head.children) if (o instanceof THREE.Mesh) {
    o.customDepthMaterial = depthOf(o.userData.mat as string);
    const give = (mat: THREE.Material) => { const to = mat.userData.bend as Bend | undefined; if (to) { to.uJaw.value = bend.uJaw.value; to.uLid.value = bend.uLid.value; to.uRoot.value.copy(bend.uRoot.value); } };
    o.onBeforeRender = (_a, _b, _c, _g, mat) => { give(mat); };
    o.onBeforeShadow = (_a, _b, _c, _s, _g, mat) => { give(mat); };
  }
  for (const { obj } of eyes) for (const o of obj.children) o.onBeforeRender = (_r1, _s, cam) => { camera.at.setFromMatrixPosition(cam.matrixWorld); camera.seen = true; };
  let time = Math.random() * 40, phase = 0, amp = 0, shot = 9, was = 0, speed = 0, still = 0, tilt = 0, tiltTo = 0, nextTilt = 3, twitch = 9, nextTwitch = 2, blink = 9, nextBlink = 11, jolt = 0;
  return (s: VehicleState, dt: number) => {
    time += dt; shot += dt; twitch += dt; blink += dt;
    clock.value = time % 1000;
    const reload = s.weapons?.[0]?.reload ?? 0;
    if (s.alive && reload > was + 0.3) shot = 0;
    was = reload;
    speed = damp(speed, s.alive ? Math.abs(s.trackL + s.trackR) / 2 : 0, 4, dt);
    still = speed < 0.6 && s.alive ? still + dt : 0;
    phase += dt * Math.min(1.5 + speed * 0.5, 9);
    if ((nextTwitch -= dt) <= 0) { nextTwitch = 1.6 + Math.random() * 6; twitch = 0; jolt = (Math.random() - 0.5) * 0.16; }
    if ((nextBlink -= dt) <= 0) { nextBlink = 14 + Math.random() * 12; blink = 0; }
    if ((nextTilt -= dt) <= 0) { nextTilt = 4 + Math.random() * 7; tiltTo = still > 1.5 ? (Math.random() < 0.3 ? 0 : (Math.random() < 0.5 ? -1 : 1) * (0.14 + 0.2 * Math.random())) : 0; }
    if (still < 0.4) tiltTo = 0;
    tilt = damp(tilt, tiltTo, still < 0.4 ? 5 : 1.3, dt);
    const calm = smooth(0.25, 1.2, shot), kick = Math.min(1, shot / 0.035) * Math.exp(-shot * 4.6), gape = shot < 0.3 ? Math.min(1, shot / 0.03 + 0.4) : 1 - smooth(0.3, 1.25, shot);
    amp = damp(amp, s.alive ? 0.035 + Math.min(0.1, speed * 0.007) : 0, 3, dt);
    const sway = amp * calm, slack = s.alive ? 0 : 1, jerk = twitch < 0.3 && s.alive ? Math.sin((twitch / 0.3) * Math.PI * 3) * (1 - twitch / 0.3) * jolt : 0;
    at.set(Math.sin(phase * 0.5) * sway * 1.4, Math.sin(phase) * sway + kick * 0.16, -kick * 0.6 + Math.cos(phase) * sway * 0.4);
    turn.setFromEuler(_e.set(-kick * 0.3 + Math.sin(phase + 0.9) * sway * 0.5 + jerk * 0.5, Math.sin(phase * 0.5 + 0.4) * sway * 0.5 + jerk, Math.sin(phase * 0.5 + 0.8) * sway * 0.9 + tilt * calm + slack * 0.16 + jerk * 0.6));
    head.position.copy(at);
    head.quaternion.copy(turn);
    bend.uJaw.value = Math.max(gape * JAW, slack * 0.5) + (s.alive ? 0.012 * Math.sin(time * 1.3) + Math.max(0, jerk) * 0.3 : 0);
    bend.uLid.value = slack ? 0.25 : Math.max(0, blink < 1.5 ? Math.sin((blink / 1.5) * Math.PI) ** 1.4 : 0) - 0.12 * gape;
    const pitch = s.alive ? s.gunPitch : 0;
    _m.compose(_p.set(0, 0, 0), _q.setFromAxisAngle(X, -pitch), ONE).multiply(_w.compose(at, turn, ONE));
    bend.uRoot.value.copy(_m).invert();

    head.updateWorldMatrix(true, false);
    for (const [i, { obj, n, look }] of eyes.entries()) {
      _p.set(...n.pivot);
      let far = 0;
      if (s.alive && camera.seen) {
        _w.copy(head.matrixWorld).invert();
        _d.copy(camera.at).applyMatrix4(_w).sub(_p).normalize();
        far = Math.acos(clamp(_d.z, -1, 1));
        if (far > STARE) _d.set(0, 0, 1);
      } else _d.set((i ? 1 : -1) * 0.35 * slack, slack * 0.4, 1).normalize();
      _q.setFromEuler(_e.set(-Math.asin(clamp(_d.y, -1, 1)), Math.atan2(_d.x, _d.z), 0));
      look.slerp(_q, 1 - Math.exp(-26 * dt));
      obj.position.copy(_p).applyQuaternion(turn).add(at);
      obj.quaternion.copy(turn).multiply(look).multiply(_r.setFromEuler(_e.set((Math.sin(time * 31 + i) * 0.4 + Math.sin(time * 7.3)) * 0.008, Math.sin(time * 23) * 0.007, 0)));
    }

    const push = shot > 0.25 && shot < 1.1 ? Math.sin(((shot - 0.25) / 0.85) * Math.PI) : 0;
    handle.quaternion.setFromAxisAngle(X, push * 0.85);
    if (s.alive) {
      fly.on = false;
      lid.position.set(...(m.lid.pivot as V3));
      lid.quaternion.setFromAxisAngle(X, -m.tilt - Math.exp(-shot * 4) * 0.1 * Math.abs(Math.sin(shot * 22)) + Math.sin(time * 27) * Math.min(0.02, speed * 0.0012));
      return;
    }
    if (!fly.on) { fly.on = true; fly.p.set(...(m.lid.pivot as V3)); const k = Math.sin(s.id * 7.3); fly.v.set(2.6 * (k < 0 ? -1 : 1), 13 + 2 * k, -4.5); fly.r.set(-m.tilt, 0, 0); }
    if (fly.v.lengthSq() > 0) {
      const step = Math.min(dt, 0.05);
      fly.v.y -= 9.81 * step;
      fly.p.addScaledVector(fly.v, step);
      fly.r.x -= 5.2 * step;
      fly.r.y += 2.1 * step;
      if (fly.p.y < 0.22 && fly.v.y < 0) { fly.p.y = 0.22; fly.v.set(0, 0, 0); fly.r.set(-Math.PI / 2, 0.7, 0); }
    }
    lid.position.copy(fly.p);
    lid.quaternion.setFromAxisAngle(Y, fly.r.y).multiply(_q.setFromAxisAngle(X, fly.r.x));
  };
});

const HINGE: V3 = [0, 0.6512, 0.0592], EYE: V3 = [0.4736, 1.036, 0.962];
const v3 = (v: V3) => `vec3(${v.map((q) => q.toFixed(4)).join()})`;
const MAPPED = `
#ifdef USE_MAP
vMapUv=store;
#endif
#ifdef USE_NORMALMAP
vNormalMapUv=store;
#endif
#ifdef USE_ROUGHNESSMAP
vRoughnessMapUv=store;
#endif
#ifdef USE_AOMAP
vAoMapUv=store;
#endif`;
const BEND = /* glsl */`
#ifdef LIDDED
varying float vShut;
#endif
attribute vec3 pull;attribute vec2 store;uniform float uJaw,uLid;uniform mat4 uRoot;
vec3 tipX(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c);}
vec3 bendAt(vec3 p,float at){
  float lid=abs(pull.z);if(lid>0.001){vec3 e=${v3(EYE)}*vec3(sign(pull.z),1.,1.)*at;p=tipX(p-e,lid*uLid*1.12)*(1.+.13*lid*max(uLid,0.)*at)+e;}
  if(pull.x>0.001){vec3 h=${v3(HINGE)}*at;p=tipX(p-h,pull.x*uJaw)+h-vec3(0.,pull.x*uJaw*.34,0.)*at;}
  return mix((uRoot*vec4(p,at)).xyz,p,pull.y);
}`;
function bendable<T extends THREE.Material>(m: T, extra?: (s: THREE.WebGLProgramParametersWithUniforms) => void, key = ''): T {
  const bend: Bend = { uJaw: { value: 0 }, uLid: { value: 0 }, uRoot: { value: new THREE.Matrix4() } };
  m.userData.bend = bend;
  patchMaterial(m, `bend${key}`, (s) => {
    Object.assign(s.uniforms, bend);
    s.vertexShader = after(after(after(s.vertexShader.replace('#include <common>', `#include <common>\n${BEND}`), 'uv_vertex', MAPPED), 'beginnormal_vertex', 'objectNormal=normalize(bendAt(objectNormal,0.));'), 'begin_vertex', 'transformed=bendAt(transformed,1.);\n#ifdef LIDDED\nvShut=smoothstep(.02,.3,abs(pull.z))*smoothstep(.0,.35,uLid);\n#endif');
    extra?.(s);
  });
  return m;
}
const pictures = new Map<string, THREE.Texture>();
function picture(name: string, colour = false): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  let t = pictures.get(name);
  if (!t) {
    pictures.set(name, t = new THREE.TextureLoader().load(asset(`vehicles/toilet_${name}.webp`)));
    t.wrapS = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (colour) t.colorSpace = THREE.SRGBColorSpace;
  }
  return t;
}
const depths = new Map<string, THREE.Material>();
function depthOf(key: string): THREE.Material {
  let d = depths.get(key);
  if (!d) depths.set(key, d = bendable(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: key === 'hair' ? picture('hair') : null, alphaTest: key === 'hair' ? 0.5 : 0, side: key === 'hair' ? THREE.DoubleSide : THREE.FrontSide }), undefined, 'depth'));
  return d;
}

const SOFT = /* glsl */`
void RE_Direct_Skin(const in IncidentLight l,const in vec3 gp,const in vec3 gn,const in vec3 gv,const in vec3 gc,const in PhysicalMaterial m,inout ReflectedLight r){
  RE_Direct_Physical(l,gp,gn,gv,gc,m,r);
  float nl=dot(gn,l.direction);vec3 w=vec3(.2,.075,.045),soft=clamp((nl+w)/((1.+w)*(1.+w)),0.,1.)-clamp(nl,0.,1.);
  r.directDiffuse+=max(soft,vec3(-.2))*l.color*BRDF_Lambert(m.diffuseColor);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Skin`;
const NOISE = /* glsl */`
float tH(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float tN(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(tH(i),tH(i+vec3(1,0,0)),f.x),mix(tH(i+vec3(0,1,0)),tH(i+vec3(1,1,0)),f.x),f.y),mix(mix(tH(i+vec3(0,0,1)),tH(i+vec3(1,0,1)),f.x),mix(tH(i+vec3(0,1,1)),tH(i+vec3(1,1,1)),f.x),f.y),f.z);}
float tF(vec3 p){return tN(p)*.5+tN(p*2.03+3.1)*.27+tN(p*4.1+7.7)*.15+tN(p*8.3)*.08;}`;
function grimy<T extends THREE.Material>(m: T, key: string, color: string, rough: string, normal = ''): T {
  patchMaterial(m, `wc${key}`, (s) => {
    s.uniforms.uClock = clock;
    s.vertexShader = after(s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;'), 'begin_vertex', 'vAt=transformed;');
    s.fragmentShader = after(after(after(s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt;uniform float uClock;${NOISE}`), 'color_fragment', color), 'roughnessmap_fragment', rough), 'normal_fragment_maps', normal);
  });
  return m;
}
const LIME = /* glsl */`{vec3 q=vAt;float in_=1.-smoothstep(.82,1.02,length((q.xz-vec2(0.,.55))/vec2(1.12,1.5)));in_*=step(q.y,1.8)*step(.9,q.y);
 float ring=exp(-pow((q.y-1.56-.02*tF(q*3.))/.035,2.))+.5*exp(-pow((q.y-1.64)/.02,2.));float run=smoothstep(.52,.8,tF(vec3(atan(q.x,q.z-.55)*9.,q.y*1.2,2.)))*smoothstep(1.82,1.55,q.y);
 float foot=smoothstep(.55,.12,q.y+.25*(tF(q*2.6)-.5))*(.35+.65*tF(q*7.));float spot=smoothstep(.66,.76,tF(q*5.3))*.16;
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.25,.10),clamp(in_*(ring*.55+run*.42),0.,.75));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.18,.12),clamp(foot*.5+spot,0.,.7));}`;
const LIME_ROUGH = /* glsl */`{float g=tF(vAt*2.3);roughnessFactor=clamp(roughnessFactor+.16*smoothstep(.45,.75,g)+.35*smoothstep(.5,.1,vAt.y),.04,1.);}`;
const PRINTS = /* glsl */`{float a=tF(vAt*6.),b=smoothstep(.55,.72,tN(vAt*13.));float w=sin(dot(vAt,vec3(210.,170.,190.))+18.*tN(vAt*9.))*.5+.5;roughnessFactor=clamp(roughnessFactor+.2*smoothstep(.4,.7,a)+b*(.12+.2*w),.03,1.);}`;
const WAVES = /* glsl */`{vec2 q=vAt.xz-vec2(0.,.55);float t=uClock,r=length(q),a=atan(q.y,q.x);vec3 e=vec3(.03,0.,0.);
#define WV(p) (tF(vec3((p)*3.2,t*.55))*.10+tN(vec3((p)*8.,t*1.2))*.025+sin(length(p)*16.-t*3.4+2.*atan((p).y,(p).x))*.010)
 vec2 g=vec2(WV(q+e.xy)-WV(q-e.xy),WV(q+e.yx)-WV(q-e.yx))/.06;normal=normalize(normal-(viewMatrix*vec4(g.x,0.,g.y,0.)).xyz*1.3);}`;

type Look = readonly [color: number, rough: number, coat: number, metal?: number];
const LOOKS = {
  porcelain: [0xe4e6e3, 0.07, 1], seat: [0xdcded8, 0.22, 0.8], chrome: [0xd2d6da, 0.05, 0.4, 1], pool: [0x3c6a63, 0.03, 1], paper: [0xe0dbcf, 0.95, 0.02], roll: [0x8d6a46, 0.9, 0.02],
  flesh: [0xf6f0dc, 1, 0.2], gob: [0xffffff, 0.2, 1], hair: [0xffffff, 0.5, 0.02], bristle: [0xffffff, 0.45, 0.1], eye: [0xffffff, 0.12, 1],
} satisfies Record<string, Look>;
const SOOT = new THREE.Color(0x4a4038);
export const toiletMaterials = named<NonNullable<VehicleModel['materials']>>('toiletMaterials', (_, wreck) => Object.fromEntries((Object.entries(LOOKS) as [string, Look][]).map(([key, [color, roughness, clearcoat, metalness = 0]]) => {
  const c = new THREE.Color(color), ware = key === 'porcelain' || key === 'seat';
  if (wreck) c.lerp(SOOT, ware ? 0.25 : key === 'flesh' ? 0.3 : 0.15);
  const m = new THREE.MeshPhysicalMaterial({ color: c, roughness: clamp(roughness + (wreck && ware ? 0.2 : 0), 0, 1), metalness, clearcoat, clearcoatRoughness: key === 'flesh' ? 0.38 : key === 'gob' ? 0.12 : 0.05 });
  if (key === 'flesh') { Object.assign(m, { map: picture('skin', true), normalMap: picture('skin_n'), roughnessMap: picture('skin_r'), aoMap: picture('skin_r') }); m.normalScale.set(1.25, 1.25); m.defines = { ...m.defines, LIDDED: '', HD_BACKLIT: '' }; return [key, bendable(m, (s) => { s.fragmentShader = after(after(after(s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShut;'), 'lights_physical_pars_fragment', SOFT), 'map_fragment', 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.175,.125)*(.75+.5*diffuseColor.r),vShut*.9);'), 'aomap_fragment', ''); }, 'skin')]; }
  if (key === 'gob') { m.vertexColors = true; return [key, bendable(m, (s) => { s.fragmentShader = after(s.fragmentShader, 'aomap_fragment', 'reflectedLight.indirectDiffuse*=.42;reflectedLight.indirectSpecular*=.3;clearcoatSpecularIndirect*=.3;'); }, 'gob')]; }
  if (key === 'hair' || key === 'bristle') { m.specularIntensity = 0.35; m.clearcoat = 0; }
  if (key === 'bristle') { Object.assign(m, { vertexColors: true, side: THREE.DoubleSide }); return [key, bendable(m)]; }
  if (key === 'hair') { Object.assign(m, { vertexColors: true, side: THREE.DoubleSide, map: picture('hair'), alphaTest: 0.42 }); return [key, bendable(m)]; }
  if (key === 'eye') { m.map = picture('eye', true); m.clearcoat = 0.45; m.specularIntensity = 0.4; patchMaterial(m, 'eye', (s) => { s.vertexShader = after(s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 store;'), 'uv_vertex', MAPPED); }); return [key, m]; }
  if (ware) return [key, grimy(m, key, key === 'seat' ? LIME.replace('in_*=', 'in_*=0.*') : LIME, LIME_ROUGH)];
  if (key === 'chrome') return [key, grimy(m, 'chrome', '', PRINTS)];
  if (key === 'pool') return [key, grimy(m, 'pool', 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.22,.20,.08),.55*tF(vAt*2.+vec3(0.,uClock*.05,0.)));', '', WAVES)];
  return [key, m];
})));
