import * as THREE from 'three';
import { KEEP_NEAR } from '../../gpu/depth.ts';
import type { AirId, V3 } from '../../../core/types/ids.ts';
import type { VehicleState } from '../../../core/types/state.ts';
import type { Body } from '../../../content/air/lines.ts';
import { Shared } from '../../../core/shared.ts';
import { AssetPack } from '../../gpu/assets.ts';
import { phone } from '../../gpu/phone.ts';
import { sunMap, type SunMap } from './sunmap.ts';

export interface CabinShape { fuselage: Body; glass: Body; panel: { o: V3; n: V3 }; roof?: { x: number[]; z: number[]; y: number[][]; panes: [number, number][][] }; }
export interface CabinDial { p: V3; r: number; }
export type CabinTeam = 'german' | 'allies' | 'usjets' | 'rujets';
export const CABINS: ReadonlyMap<AirId, CabinTeam> = new Map<AirId, CabinTeam>([
  ['fw190a8', 'german'], ['hs129', 'german'], ['bf109k', 'german'], ['he177', 'german'],
  ['il2m', 'allies'],
  ['la7', 'allies'], ['p51d', 'allies'], ['b29', 'allies'],
  ['f16c', 'usjets'],
  ['a10c', 'usjets'], ['b2', 'usjets'], ['ah64d', 'usjets'],
  ['su27', 'rujets'], ['su25', 'rujets'], ['tu160', 'rujets'], ['ka52', 'rujets'],
]);
export type CabinPose = (s: VehicleState, lever: number) => V3;
export interface CabinSpec { id: AirId; shape: CabinShape; dials: CabinDial[]; moves: Record<string, CabinPose>; reach?: number; rides?: Record<string, string>; }

const LAYERS = ['paint', 'metal', 'leather', 'cloth', 'bakelite', 'trim'] as const;
interface Stock { shapes: Map<string, THREE.BufferGeometry>; loading: Shared; }
const blank = (rgba: number[], srgb: boolean) => {
  const t = new THREE.DataArrayTexture(new Uint8Array(rgba), 1, 1, 1);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
};
interface Sheets { color: { value: THREE.Texture }; form: { value: THREE.Texture }; loading: Shared; }
const unread = (): Sheets => ({ color: { value: blank([188, 188, 188, 160], true) }, form: { value: blank([128, 128, 128, 255], false) }, loading: new Shared() });
const sheets = unread(), prints = new Map<CabinTeam, Sheets>();
const printOf = (id: AirId) => {
  const team = CABINS.get(id) ?? 'german';
  let p = prints.get(team);
  if (!p) prints.set(team, (p = unread()));
  return p;
};
const stock = new Map<AirId, Stock>();
let small = false, pack = new AssetPack();

const stockOf = (id: AirId) => {
  let s = stock.get(id);
  if (!s) stock.set(id, (s = { shapes: new Map(), loading: new Shared() }));
  return s;
};
const shapeOf = (id: AirId, part: string) => {
  const { shapes } = stockOf(id);
  let g = shapes.get(part);
  if (!g) {
    shapes.set(part, (g = new THREE.BufferGeometry()));
    // The same kinds of attributes as the real shape, or the shader would be linked a second time in the air.
    for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['uv1', 2], ['color', 4]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n), n));
    g.setIndex([0, 0, 0]);
  }
  return g;
};
async function readSheets(into: Sheets, names: readonly string[]) {
  const size = phone.on ? 256 : small ? 512 : 1024, at = (end: string) => names.map((l) => `air/cabin/${l}${end}.webp`);
  const [color, form] = await Promise.all([pack.array(at(''), { size, srgb: true }), pack.array(at('_n'), { size })]);
  into.color.value = color;
  into.form.value = form;
}
export function forgetCabins(): void {
  for (const s of [sheets, ...prints.values()]) s.loading.forget();
  pack.dispose();
  pack = new AssetPack();
}
export const cabinPictures = (): THREE.Texture[] => [sheets, ...prints.values()].flatMap((s) => [s.color.value, s.form.value]);
export function loadCabin(id: AirId, half = small): Promise<void> {
  small = half;
  const s = stockOf(id), print = printOf(id);
  const shape = () => pack.model(`air/cabin/${id}.glb`).then((m) => {
    for (const [name, part] of m.parts) {
      const from = part.lods[0][0].geometry, to = shapeOf(id, name);
      to.dispose();
      for (const [k, a] of Object.entries(from.attributes)) to.setAttribute(k, a);
      to.setIndex(from.index);
      to.computeBoundingSphere();
      to.userData.pivot = new THREE.Vector3().setFromMatrixPosition(part.matrix);
    }
  });
  return Promise.all([sheets.loading.get(() => readSheets(sheets, LAYERS)), print.loading.get(() => readSheets(print, [`print_${CABINS.get(id) ?? 'german'}`])), s.loading.get(shape)]).then(() => {});
}

export function sunInside(p: THREE.WebGLProgramParametersWithUniforms, sun: SunMap): void {
  Object.assign(p.uniforms, sun.uniforms);
  p.vertexShader = p.vertexShader
    .replace('#include <common>', '#include <common>\nuniform mat4 uCabinSun; varying vec3 vCabinSun;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvCabinSun=(uCabinSun*mvPosition).xyz;');
  p.fragmentShader = p.fragmentShader
    .replace('#include <common>', `#include <common>
uniform highp sampler2DShadow tCabinSun; uniform float uCabinTexel; varying vec3 vCabinSun;
float cabinSun(float facing){
  float f=clamp(facing,.19,1.), s=0., bias=.0006+.0021*sqrt(1.-f*f)/f*(1024.*uCabinTexel);
  float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853;
  mat2 r=mat2(cos(a),sin(a),-sin(a),cos(a));
  const vec2 k[8]=vec2[8](vec2(.13,-.35),vec2(-.53,.08),vec2(.45,.42),vec2(-.18,.77),vec2(.83,-.21),vec2(-.71,-.62),vec2(.24,-.92),vec2(-.93,.31));
  for(int i=0;i<8;i++) s+=texture(tCabinSun,vec3(vCabinSun.xy+r*k[i]*uCabinTexel*1.9,vCabinSun.z-bias));
  return s*.125;
}`)
    .replace('#include <lights_fragment_begin>', `
#ifdef HD_SUN
#define hdSunShadow(c,n,w,d) (cabinSun(dot(nonPerturbedNormal,directLight.direction))*hdFarSun(w,d))
#endif
#include <lights_fragment_begin>`);
}

export function cabinMaterial(id: AirId): THREE.MeshStandardMaterial {
  const sun = sunMap(id), letters = printOf(id), m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.userData.dry = true;
  m.customProgramCacheKey = () => 'air-cabin-6';
  m.onBeforeCompile = (p) => {
    Object.assign(p.uniforms, { tCabin: sheets.color, tCabinForm: sheets.form, tCabinPrint: letters.color, tCabinPrintForm: letters.form });
    sunInside(p, sun);
    p.vertexShader = p.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 uv1; varying vec2 vTile,vKind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTile=uv; vKind=uv1;')
      .replace('#include <project_vertex>', `#include <project_vertex>${KEEP_NEAR}`);
    p.fragmentShader = p.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform mediump sampler2DArray tCabin,tCabinForm,tCabinPrint,tCabinPrintForm; uniform float uCabinBounce,uCabinLow; varying vec2 vTile,vKind;')
      .replace('#include <color_fragment>', `
vec3 at=vec3(vTile,floor(vKind.x+.5));
float print=step(5.5,at.z);
vec4 cs=mix(texture(tCabin,at),texture(tCabinPrint,vec3(vTile,0.)),print), cf=mix(texture(tCabinForm,at),texture(tCabinPrintForm,vec3(vTile,0.)),print);
float open=mix(pow(vColor.a,1.45),.25+1.3*vColor.a,uCabinLow), bare=step(.5,at.z)*step(at.z,1.5)+print*cf.b;
vec3 tone=pow(vColor.rgb,vec3(2.2)), pc=print>.5?cs.rgb*tone:cs.rgb*2.*tone;
float worn=step(at.z,.5)*smoothstep(.50,.62,vKind.y*.62+cf.b*.42-.14), rim=step(at.z,.5)*vKind.y*.10;
pc=mix(pc*(1.+rim*2.),vec3(.36,.36,.35),worn);
float shine=mix(cs.a-rim,.42,worn); bare=mix(bare,.85,worn);
diffuseColor.rgb=pc;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(shine,.08,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=bare;')
      .replace('#include <normal_fragment_maps>', `
{
  vec3 q0=dFdx(-vViewPosition), q1=dFdy(-vViewPosition), n1=cross(q1,normal), n0=cross(normal,q0);
  vec2 s0=dFdx(vTile), s1=dFdy(vTile);
  vec3 tx=n1*s0.x+n0*s1.x, ty=n1*s0.y+n0*s1.y;
  float size=max(dot(tx,tx),dot(ty,ty));
  if(size>0.){ size=inversesqrt(size); vec2 d=(cf.xy*2.-1.)*(at.z<.5?.25-.15*worn:1.); normal=normalize(normal*sqrt(max(.05,1.-dot(d,d)))+(tx*d.x+ty*d.y)*size); }
}`)
      .replace('#include <aomap_fragment>', `
{
  float deep=open*cf.a, nv=saturate(dot(geometryNormal,geometryViewDir));
  reflectedLight.indirectDiffuse*=deep;
#ifdef HD_SUN
  reflectedLight.indirectDiffuse+=directionalLights[0].color*hdFarSun(vFogRel+cameraPosition,cross(uCsm[4].xyz,uCsm[5].xyz))*uCabinBounce*(1.-.7*open)*sqrt(deep+.03)*BRDF_Lambert(material.diffuseColor);
#endif
  reflectedLight.indirectSpecular*=saturate(pow(nv+deep,exp2(-16.*material.roughness-1.))-1.+deep)*mix(.35,1.,open);
  reflectedLight.directSpecular*=mix(.5,1.,cf.a);
}`);
  };
  return m;
}

export class Interior {
  private readonly id: AirId;
  private readonly moving: { obj: THREE.Mesh; pose: CabinPose; on?: THREE.Mesh }[] = [];
  constructor(spec: CabinSpec, into: THREE.Object3D) {
    this.id = spec.id;
    const sun = sunMap(spec.id), material = cabinMaterial(spec.id), add = (part: string): THREE.Mesh => {
      const m = new THREE.Mesh(shapeOf(spec.id, part), material);
      m.receiveShadow = true;
      m.name = `cabin ${part}`;
      into.add(m);
      return m;
    };
    const still = add('still');
    if (!small) add('still+');
    for (const [part, pose] of Object.entries(spec.moves)) this.moving.push({ obj: add(part), pose, on: this.moving.find((m) => m.obj.name === `cabin ${spec.rides?.[part]}`)?.obj });
    sun.follow(into, still, [still, ...this.moving.map((m) => m.obj)], shapeOf(spec.id, 'shade'), small ? 512 : 1024, spec.reach);
  }
  update(s: VehicleState, lever: number) {
    if (!stockOf(this.id).loading.asked) void loadCabin(this.id).catch((e: unknown) => { console.error(e); });
    for (const { obj, pose, on } of this.moving) {
      const at = obj.geometry.userData.pivot as THREE.Vector3 | undefined;
      if (at) obj.position.copy(at);
      obj.rotation.set(...pose(s, lever));
      if (!on) continue;
      if (on.geometry.userData.pivot) obj.position.sub(on.geometry.userData.pivot as THREE.Vector3).applyQuaternion(on.quaternion).add(on.position);
      obj.quaternion.premultiply(on.quaternion);
    }
  }
}
