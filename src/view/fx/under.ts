import * as THREE from 'three';
import type { VehicleState } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import { FX_PARS, HAZE, OUT, SUN_GLSL, guard, premultiplied, type FxUniforms } from './common.ts';
import { groundOf, type FxStage } from './stage.ts';

const FROM_M = 160, FULL_M = 380, MAX = 64, W = 16;
const VERT = /* glsl */ `
attribute vec4 iP,iQ,iH,iT; flat varying vec4 vP,vQ,vH,vT; flat varying vec3 vSun,vLo,vHi; flat varying float vWide; varying vec3 vW; varying float vZ;
uniform vec3 uSunDir;
vec3 rot(vec3 v,vec4 q){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
void main(){
  vP=iP; vQ=iQ; vH=iH; vT=iT; vSun=rot(uSunDir,vec4(-iQ.xyz,iQ.w)); vWide=2.+.0013*iH.w;
  vec2 fall=-vSun.xz*min(iH.y/max(vSun.y,.05),14./max(length(vSun.xz),1e-3)),h=iH.xz+vWide;
  vLo=vec3(min(vec2(0.),fall)-h,-2.).xzy; vHi=vec3(max(vec2(0.),fall)+h,1.5).xzy;
  vW=iP.xyz+rot(mix(vLo,vHi,position+.5),iQ); vZ=-(viewMatrix*vec4(vW,1.)).z;
  gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);
}`;
const FRAG = /* glsl */ `
${HAZE}${FX_PARS}
flat varying vec4 vP,vQ,vH,vT; flat varying vec3 vSun,vLo,vHi; flat varying float vWide; varying vec3 vW; varying float vZ;
${SUN_GLSL}
vec3 rot(vec3 v,vec4 q){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
float hides(vec3 p,vec3 lo,vec3 hi,float soft){
  vec3 d=vSun+step(abs(vSun),vec3(1e-4))*1e-4,a=(lo-p)/d,b=(hi-p)/d,n=min(a,b),f=max(a,b);
  float t0=max(max(n.x,n.y),n.z),t1=min(min(f.x,f.y),f.z);
  return smoothstep(-soft,soft,t1-max(t0,0.));
}
void main(){
  if(uDepthOn<.5||uThermal>.5)discard;
  vec3 at=cameraPosition+(vW-cameraPosition)*(sceneZ()/max(vZ,1e-3)),p=rot(at-vP.xyz,vec4(-vQ.xyz,vQ.w));
  if(any(lessThan(p,vLo))||any(greaterThan(p,vHi)))discard;
  float low=1.-smoothstep(.35,1.25,p.y);
  #ifdef SOFT_UNDER
  float d0=length(max(abs(p.xz)-vH.xz*.86,0.)), contact=1.-smoothstep(0.,.65+.001*vH.w,d0);
  vec2 sunOff=-vSun.xz*min(vH.y*.42/max(vSun.y,.25),1.8);
  float d1=length(max(abs(p.xz-sunOff*.55)-vH.xz*.78,0.)), cast_=1.-smoothstep(0.,1.25+.0015*vH.w,d1);
  float open=1.-.68*contact*contact*low, shut=.62*cast_*cast_*low;
  #else
  float near=1.-min(1.,1./vWide*length(max(abs(p.xz)-vH.xz,0.))),px=length(fwidth(at));
  float open=1.-.74*near*near*low,soft=.12+.4*min(px,3.);
  float shut=max(hides(p,vec3(-vH.x,.3,-vH.z),vec3(vH.x,vH.y*.58,vH.z),soft),hides(p,vec3(-vT.x,vH.y*.5,vT.y-vT.z),vec3(vT.x,vH.y,vT.y+vT.z),soft))*low;
  #endif
  vec3 sun=uSunCol*max(uSunDir.y,.08)*sunAt(at,.3),sky=uSky*.9*hdDay(at,vec3(0.,1.,0.)),left=(sky*open+sun*(1.-shut)*mix(1.,open,.5))/max(sky+sun,vec3(1e-5));
  float least=min(min(left.r,left.g),left.b),a=(1.-least)*vP.w;
  if(a<.01)discard;
  vec3 T,I; haze(at-cameraPosition,T,I);
  gl_FragColor=vec4(I*a+T*(left-least)*(sky+sun)*vT.w*vP.w,a);
  ${OUT}
}`;

/** The same on every quality level, or low would hide tanks that ultra shows. */
export class UnderShade {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly d = new Float32Array(MAX * W);
  private readonly buf: THREE.InstancedInterleavedBuffer;
  private readonly allDist: boolean;
  private n = 0;
  constructor(u: FxUniforms, allDist = false) {
    this.allDist = allDist;
    const box = new THREE.BoxGeometry(1, 1, 1), g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', box.getAttribute('position'));
    g.setIndex(box.index);
    this.buf = new THREE.InstancedInterleavedBuffer(this.d, W, 1);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    ['iP', 'iQ', 'iH', 'iT'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, ...(allDist ? { defines: { SOFT_UNDER: 1 } } : {}), side: THREE.BackSide, ...premultiplied, depthTest: false }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    guard(this.mesh, () => (u.uDepthOn.value > 0.5 ? this.n : 0));
  }
  update(s: FxStage, cam: THREE.PerspectiveCamera, vehicles: ReadonlyMap<number, VehicleState>) {
    const zoom = 0.6 / Math.tan((cam.fov * Math.PI) / 360);
    this.n = 0;
    for (const v of vehicles.values()) {
      const def = getDef(v.defId), d = v.pos.distanceTo(s.cam) / zoom, k = this.allDist ? 1 : Math.min(1, (d - FROM_M) / (FULL_M - FROM_M));
      if (k <= 0 || !v.alive || def.kind !== 'ground' || !v.grounded || this.n >= MAX) continue;
      const [w, h, l] = def.dims, t = def.turret.pivot, [r, g, b] = groundOf(s, s.map.surface(v.pos.x, v.pos.z)).dust;
      this.d.set([v.pos.x, v.pos.y, v.pos.z, k, v.quat.x, v.quat.y, v.quat.z, v.quat.w, w / 2, h, l / 2, d, w * 0.28, t[2], l * 0.17, 0.25 * (r + g + b)], this.n++ * W);
    }
    if (this.n) this.buf.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
