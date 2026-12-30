import * as THREE from 'three';
import type { WeatherNow } from '../../../core/types/weather.ts';
import type { Rank } from '../../gpu/quality.ts';
import { AIR_GLSL, airUniform } from '../air.ts';
import { OPEN_GLSL, openBox, openMap } from './skylight.ts';

const BOX = 34;
const VERT = /* glsl */ `${AIR_GLSL}${OPEN_GLSL}
attribute vec4 seed;uniform vec3 move,rel,light;uniform vec4 form;uniform float inner;varying float vA;varying vec2 vQ;varying vec3 vC;
void main(){
  float scale=seed.w<.4?.35:1.;
  vec3 box=vec3(${BOX}.,${BOX}.*.7,${BOX}.)*scale;
  vec3 p=(fract(seed.xyz+move/box)-.5)*box;
  p+=form.w*vec3(sin(airTime*1.7+seed.x*40.),0.,cos(airTime*1.3+seed.z*40.));
  vec3 dir=normalize(rel+1e-4);
  float d=length(p),w=max(form.x*mix(.6,1.4,seed.w),d*.00062);
  float len=max(min(length(rel)*form.y,1.9)*mix(.7,1.2,seed.w),w*form.z);
  vec3 q=p-dir*len*position.y;
  q+=normalize(cross(dir,p)+1e-5)*position.x*w;
  vQ=position.xy;vC=light;
  vA=smoothstep(.5*box.x,.36*box.x,d)*smoothstep(inner,inner*2.4+.3,d)*mix(.55,1.,seed.y)*(form.x/w+.1)/(1.+max(length(rel)-40.,0.)*.04)*hdOpenAt(cameraPosition+p,vec3(0.)).w;
  gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*q,1.);
}`;
const FRAG = /* glsl */ `${AIR_GLSL}
uniform float alpha,round_;varying float vA;varying vec2 vQ;varying vec3 vC;
void main(){
  vec2 e=vec2(vQ.x,vQ.y*2.-1.);
  float line=(1.-e.x*e.x)*smoothstep(0.,.25,vQ.y)*smoothstep(1.,.6,vQ.y),dot_=smoothstep(1.,.2,length(e));
  float a=vA*mix(line,dot_,round_)*alpha*(1.-uAtmo[6].y);
  if(a<.002)discard;
  gl_FragColor=vec4(vC*(1.+airFlash*2.),a);
}`;
interface Kind { count: number; speed: number; carry: number; form: [width: number, streak: number, stretch: number, sway: number]; alpha: number; round: number; amount(w: WeatherNow): number; tint(out: THREE.Color): void; }
const u = airUniform.value;
const KINDS: Record<'rain' | 'snow' | 'dust', Kind> = {
  rain: { count: 7000, speed: 9.5, carry: 0.8, form: [0.0026, 0.026, 1, 0], alpha: 0.27, round: 0, amount: (w) => w.rain, tint: (c) => { c.setRGB(u[4], u[5], u[6]).multiplyScalar(1.5); } },
  snow: { count: 9000, speed: 1.7, carry: 0.92, form: [0.011, 0.007, 2, 0.22], alpha: 0.85, round: 1, amount: (w) => w.snow, tint: (c) => { c.setRGB(u[44] * 0.62 + u[40] * 0.12, u[45] * 0.62 + u[41] * 0.12, u[46] * 0.62 + u[42] * 0.12); } },
  dust: { count: 2600, speed: 0.4, carry: 1, form: [0.02, 0.02, 2.4, 0.3], alpha: 0.3, round: 1, amount: (w) => w.dust, tint: (c) => { c.setRGB((u[44] + u[40] * 0.3) * 0.36, (u[45] + u[41] * 0.3) * 0.27, (u[46] + u[42] * 0.3) * 0.18); } },
};
const material = (uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true });
const _v = new THREE.Vector3();

class Flakes {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly kind: Kind;
  private readonly count: number;
  private readonly last = new THREE.Vector3();
  private readonly vel = new THREE.Vector3();
  private readonly fall = new THREE.Vector3();
  constructor(kind: Kind, share: number) {
    this.kind = kind;
    const n = (this.count = Math.round(kind.count * share)), g = new THREE.InstancedBufferGeometry(), seeds = new Float32Array(n * 4);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
    this.mesh = new THREE.Mesh(g, material({
      uAtmo: airUniform, hdOpenMap: openMap, uOpen: { value: openBox }, move: { value: new THREE.Vector3() }, rel: { value: new THREE.Vector3() }, light: { value: new THREE.Color() }, inner: { value: 0.35 },
      form: { value: new THREE.Vector4(...kind.form) }, alpha: { value: kind.alpha }, round_: { value: kind.round },
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 50;
  }
  update(cam: THREE.PerspectiveCamera, dt: number, w: WeatherNow, share: number, indoors: boolean, carrierVel?: THREE.Vector3) {
    const v = this.mesh.material.uniforms, k = this.kind, move = v.move.value as THREE.Vector3, moved = _v.copy(cam.position).sub(this.last), far = moved.length();
    this.fall.set(w.wind[0] * k.carry, -k.speed, w.wind[1] * k.carry);
    if (dt > 0) {
      move.addScaledVector(this.fall, dt).sub(moved);
      if (!carrierVel) this.vel.set(0, 0, 0);
      else if (far > 50) this.vel.copy(carrierVel);
      else this.vel.lerp(carrierVel, 1 - Math.exp(-12 * dt));
      if (move.lengthSq() > 1e8) move.set(0, 0, 0);
    }
    this.last.copy(cam.position);
    (v.rel.value as THREE.Vector3).copy(this.fall).sub(this.vel);
    v.inner.value = indoors ? 1.6 : 0.35;
    k.tint(v.light.value as THREE.Color);
    this.mesh.position.copy(cam.position);
    this.mesh.geometry.instanceCount = Math.round(this.count * k.amount(w) * share);
    this.mesh.visible = this.mesh.geometry.instanceCount > 0 && cam.fov > 20;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent(); }
}
export class Fall {
  readonly group = new THREE.Group();
  private readonly all: Flakes[];
  constructor(tier: Rank, kinds: readonly ('rain' | 'snow' | 'dust')[]) {
    this.all = kinds.map((k) => new Flakes(KINDS[k], { low: 0.36, medium: 0.7, high: 1 }[tier]));
    this.group.add(...this.all.map((f) => f.mesh));
  }
  update(cam: THREE.PerspectiveCamera, dt: number, w: WeatherNow, share: number, indoors: boolean, carrierVel?: THREE.Vector3) { for (const f of this.all) f.update(cam, dt, w, share, indoors, carrierVel); }
  dispose() { for (const f of this.all) f.dispose(); }
}
export const fallPasses = (): THREE.ShaderMaterial[] => [material({})];
