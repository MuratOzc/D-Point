import * as THREE from 'three';
import type { MapProp } from '../../world/types.ts';
import type { SurfaceKind } from '../../core/types/events.ts';
import type { V3 } from '../../core/types/ids.ts';
import { FX_PARS, HAZE, OUT, SUN_GLSL, guard, type FxUniforms } from './common.ts';

export const POCK = { stone: 0, wood: 1, tin: 2, pane: 3, burn: 4 } as const;
export type PockKind = (typeof POCK)[keyof typeof POCK];
export const pockOf = (s: SurfaceKind): PockKind | null => (s === 'brick' || s === 'concrete' || s === 'rock' || s === 'road' || s === 'ice' ? POCK.stone : s === 'wood' ? POCK.wood : s === 'metal' ? POCK.tin : s === 'glass' ? POCK.pane : null);

const VERT = /* glsl */ `
${HAZE}
attribute vec4 iP,iQ,iI; flat varying vec4 vP,vI; flat varying vec3 vN,vX,vY; varying vec3 vW,vT,vF; varying float vZ;
vec3 rot(vec3 v,vec4 q){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
void main(){
  vX=rot(vec3(1.,0.,0.),iQ); vY=rot(vec3(0.,1.,0.),iQ); vN=rot(vec3(0.,0.,1.),iQ); vP=iP; vI=iI;
  vec3 p=iP.xyz+vX*position.x*iP.w+vY*position.y*iP.w+vN*position.z*iI.w; vW=p; vZ=-(viewMatrix*vec4(p,1.)).z; haze(iP.xyz-cameraPosition,vT,vF);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const FRAG = /* glsl */ `
precision highp sampler3D;
${FX_PARS}
uniform sampler3D uNoise; flat varying vec4 vP,vI; flat varying vec3 vN,vX,vY; varying vec3 vW,vT,vF; varying float vZ;
${SUN_GLSL}
void main(){
  vec3 at=cameraPosition+(vW-cameraPosition)*(sceneZ()/max(vZ,1e-3)),o=at-vP.xyz,g=cross(dFdx(at),dFdy(at));
  float px=length(fwidth(at))/vP.w; vec2 q=vec2(dot(o,vX),dot(o,vY))/vP.w; float r=length(q);
  float on=smoothstep(vI.w,vI.w*.6,abs(dot(o,vN)))*smoothstep(.4,.75,abs(dot(g,vN))/max(length(g),1e-9));
  if(uDepthOn<.5||uThermal>.5||r>1.||on<.01) discard;
  vec2 u=q/max(r,1e-3); float seed=vI.z,e=min(px,.4);
  float ray=texture(uNoise,vec3(u*.21+seed,.31)).r-.5,lump=texture(uNoise,vec3(q*.33+seed,.7)).g-.45,grit=texture(uNoise,vec3(q*1.3+seed,.2)).b-.45;
  float k=1.,a=0.; vec2 tilt=vec2(0.);
  if(vI.x<.5){
    float j=r+ray*.34+lump*.26,bowl=1.-smoothstep(.40-e,.46+e,j),pit=1.-smoothstep(.0,.36,r),dust=1.-smoothstep(.4,.98,r+ray*.5+lump*.3);
    float crack=(1.-smoothstep(.0,.035+e,abs(fract(atan(u.y,u.x)*.955+seed*7.+lump*.25)-.5)*r))*smoothstep(.95,.35,r+ray)*step(.2,vP.w)*(1.-bowl);
    tilt=-u*sin(min(j/.46,1.)*3.14)*1.25*bowl+vec2(grit,lump)*1.2*bowl; k=mix(1.+.22*max(dust,0.),(1.32+.6*grit)*(1.-.62*pit),bowl)*(1.-.7*crack);
  }else if(vI.x<1.5){
    float w=texture(uNoise,vec3(q.x*1.7+seed,q.y*.16,.4)).b,split=1.-smoothstep(.10+.16*w-e,.20+.2*w+e,abs(q.x)+abs(q.y)*(.16+.3*w)),hole=1.-smoothstep(.12-e*.5,.17+e,r+lump*.12);
    tilt=vec2(sign(q.x)*-.9*split+(w-.5)*1.4*split,0.); k=mix(1.,1.05+1.1*w,split*.95)*(1.-.95*hole);
  }else if(vI.x<2.5){
    float hole=1.-smoothstep(.20-e,.25+e,r+lump*.08),lip=(1.-smoothstep(.33-e,.42+e,r+ray*.22))*(1.-hole),flake=1.-smoothstep(.5,.62+e,r+ray*.6+grit*.2);
    tilt=u*lip*1.3; k=mix(mix(1.,.5+.5*grit,flake*.8),1.5+grit,lip)*(1.-.97*hole);
  }else if(vI.x<3.5){
    float ang=atan(u.y,u.x),arm=abs(fract(ang*1.75+seed*9.+lump*.35)-.5)*r*1.8,line=(1.-smoothstep(.012,.03+e,arm))*smoothstep(1.,.25,r+ray*.9),ring=(1.-smoothstep(.01,.03+e,abs(r-.34-.16*ray)))*.7+(1.-smoothstep(.01,.025+e,abs(r-.62-.3*ray)))*.45,hole=1.-smoothstep(.07-e*.5,.11+e,r+lump*.05);
    a=max(line,ring*step(.1,abs(ray)+.06))*.35*(1.-hole); k=1.-max(a,hole*.95);
  }else k=1.-(1.-smoothstep(.15,.95,r+ray*.55+lump*.3))*.84;
  float sun=sunAt(at+vN*.05,.05); vec3 n=normalize(vN+vX*tilt.x+vY*tilt.y),day=hdDay(at,vN)*vec3(.9),w3=vec3(.3,.55,.15);
  float lit=dot(uSunCol,w3)*max(dot(n,uSunDir),0.)*sun+dot(mix(uGround,uSky,n.y*.5+.5)*day,w3),flat_=dot(uSunCol,w3)*max(dot(vN,uSunDir),0.)*sun+dot(mix(uGround,uSky,vN.y*.5+.5)*day,w3);
  k*=clamp(lit/max(flat_,1e-3),.35,1.7);
  float w=on*smoothstep(1.,.9,r)*dot(vT,vec3(.333)); if(abs(k-1.)*w+a<.01) discard;
  gl_FragColor=vec4(vec3(a)*uSky*day*w,mix(1.,k,w));
  ${OUT}
}`;

interface Pock { x: number; y: number; z: number; }
const MAX = 320, W = 12;
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
export class Pocks {
  readonly mesh: THREE.Mesh;
  private readonly d = new Float32Array(MAX * W);
  private readonly buf: THREE.InstancedInterleavedBuffer;
  private readonly list: (Pock | null)[] = [];
  private next = 0;
  private dirty = false;
  constructor(u: FxUniforms) {
    const box = new THREE.BoxGeometry(2, 2, 2), g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', box.getAttribute('position'));
    g.setIndex(box.index);
    this.buf = new THREE.InstancedInterleavedBuffer(this.d, W, 1);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    ['iP', 'iQ', 'iI'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, side: THREE.BackSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    guard(this.mesh, () => (u.uDepthOn.value > 0.5 ? this.list.length : 0));
  }
  add(kind: PockKind, at: V3, nor: V3, radius: number, reach: number) {
    const i = this.next;
    this.next = (i + 1) % MAX;
    this.list[i] = { x: at[0], y: at[1], z: at[2] };
    _z.set(...nor).normalize();
    _y.set(0, 1, 0).addScaledVector(_z, -_z.y);
    if (_y.lengthSq() < 0.02) _y.set(1, 0, 0).addScaledVector(_z, -_z.x);
    _q.setFromRotationMatrix(_m.makeBasis(_x.crossVectors(_y.normalize(), _z), _y, _z));
    this.d.set([at[0], at[1], at[2], radius, _q.x, _q.y, _q.z, _q.w, kind, 0, Math.random(), reach], i * W);
    this.dirty = true;
  }
  lost(p: MapProp) {
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw), hx = p.half[0] * p.scale + 0.25, hy = p.half[1] * p.scale * 2 + 0.3, hz = p.half[2] * p.scale + 0.25;
    this.drop((k) => { const dx = k.x - p.x, dz = k.z - p.z; return k.y >= p.y - 0.3 && k.y <= p.y + hy && Math.abs(dx * c - dz * s) <= hx && Math.abs(dx * s + dz * c) <= hz; });
  }
  cut(x: number, y: number, z: number, r: number) { this.drop((k) => Math.hypot(k.x - x, k.y - y, k.z - z) < r); }
  private drop(gone: (k: Pock) => boolean) {
    this.list.forEach((k, i) => {
      if (!k || !gone(k)) return;
      this.list[i] = null;
      this.d[i * W + 3] = 0;
      this.dirty = true;
    });
  }
  flush() { if (this.dirty) { this.dirty = false; this.buf.needsUpdate = true; } }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
