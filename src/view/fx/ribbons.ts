import * as THREE from 'three';
import { FIRE_RAMP, FX_PARS, HAZE, OUT, guard, premultiplied, type FxUniforms } from './common.ts';

const N = 24;
const VERT = /* glsl */ `
${HAZE}
attribute vec4 iA,iB,iT0,iT1,iS,iE; uniform float uTime; uniform vec2 uRes; uniform vec3 uSunDir; uniform vec3 uWind; uniform highp sampler3D uNoise;
varying vec2 vUv; flat varying float vS; varying float vA,vZ,vSun,vHeat,vW,vDay; varying vec3 vC,vT,vI;
void main(){
  vS=1./max(.25,iT0.w+iE.y*.45); float e=position.y*.5+.5; vec3 p=mix(iA.xyz,iB.xyz,e),t=normalize(mix(iT0.xyz,iT1.xyz,e)); float age=uTime-mix(iA.w,iB.w,e);
  float life=iE.x,k=clamp(age/life,0.,1.),grow=1.-exp(-age*iE.w);
  float w=iT0.w+iE.y*grow;
  vec3 n=texture(uNoise,p*.013+vec3(0.,age*.01,0.)).rar-.5, n2=texture(uNoise,p*.05).ara-.5;
  p+=(n*3.2+n2*1.1)*grow*iE.y*.55; p+=uWind*age*.6*(1.-exp(-age));
  vec3 toC=cameraPosition-p; float dist=length(toC); vec3 f=toC/dist,s=normalize(cross(t,f)+vec3(1e-5));
  float px=dist*2./(projectionMatrix[1][1]*uRes.y),want=max(w,px*.8);
  float endOn=abs(dot(t,f));
  vA=iS.w*(1.-k)*(1.-k*.4)*(w/want)*smoothstep(0.,min(.04*life,.12),age+.01*life)*mix(1.,.25,smoothstep(.9,1.,endOn));
  vC=iS.rgb; vDay=hdDay(p,vec3(0.)); vHeat=iE.z*exp(-age*6.); vW=want;
  vec4 mv=viewMatrix*vec4(p+s*position.x*want,1.);
  vec3 u=cross(f,s); vSun=dot(uSunDir,s)*position.x*.5+.5; vSun=mix(vSun,.5+.5*dot(uSunDir,f),.35);
  vUv=vec2(position.x,mix(iT1.w-distance(iA.xyz,iB.xyz),iT1.w,e)); vZ=-mv.z; haze(-toC,vT,vI);
  vA*=smoothstep(0.,want*2.5,vUv.y);
  gl_Position=age>life?vec4(2.,2.,2.,1.):projectionMatrix*mv;
}`;
const FRAG = /* glsl */ `
precision highp sampler3D;
${FX_PARS}${FIRE_RAMP}
uniform sampler3D uNoise;
varying vec2 vUv; flat varying float vS; varying float vA,vZ,vSun,vHeat,vW,vDay; varying vec3 vC,vT,vI;
void main(){
  float x=abs(vUv.x),v=vUv.y*vS;
  float n=texture(uNoise,vec3(vUv.x*.16,v*.10,.2)).g, m=texture(uNoise,vec3(vUv.x*.4,v*.27,.4)).b;
  float a=smoothstep(1.,.15,x+(.62-n)*1.1+(.5-m)*.45);
  a=clamp(a*vA*(.55+n*.9),0.,1.)*softFade(vZ,vW)*smoothstep(.3,2.,vZ);
  if(a<.003)discard;
  vec3 lit=vC*(uSunCol*(.18+.72*vSun*vSun)*(.75+.5*n)+(uSky*.62+uGround*.18)*vDay);
  vec3 fire=fireRamp(vHeat*(1.-x*.6)*(.6+n*.8))*outline(vT);
  if(uThermal>.5)lit=vec3(dot(lit,vec3(.2)));
  gl_FragColor=vec4(((lit+fire)*vT+vI)*a,a);
  ${OUT}
}`;
export interface TrailStyle { width: number; grow: number; rate: number; life: number; r: number; g: number; b: number; alpha: number; heat: number; step: number; }
export interface Trail { x: number; y: number; z: number; tx: number; ty: number; tz: number; at: number; dist: number; on: boolean; slot: number; gen: number; }
export const newTrail = (): Trail => ({ x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 1, at: 0, dist: 0, on: false, slot: -1, gen: 0 });

export class Ribbons {
  readonly mesh: THREE.Mesh;
  private readonly d: Float32Array;
  private readonly buf: THREE.InstancedInterleavedBuffer;
  private readonly expiry: Float32Array;
  private head = 0;
  private used = 0;
  private lo = 1e9;
  private hi = -1;
  private lastExpiry = 0;
  private readonly gens: Uint32Array;
  readonly wind = { value: new THREE.Vector3() };
  private readonly max: number;
  time = 0;
  constructor(max: number, u: FxUniforms) {
    this.max = max;
    this.d = new Float32Array(max * N).fill(-1e6);
    this.expiry = new Float32Array(max);
    this.gens = new Uint32Array(max);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.buf = new THREE.InstancedInterleavedBuffer(this.d, N, 1);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    this.buf.onUpload(() => { this.lo = 1e9; this.hi = -1; });
    ['iA', 'iB', 'iT0', 'iT1', 'iS', 'iE'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...u, uWind: this.wind }, side: THREE.DoubleSide, forceSinglePass: true, ...premultiplied }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 29;
    guard(this.mesh, () => (this.time < this.lastExpiry ? this.used : 0));
  }
  extend(t: Trail, x: number, y: number, z: number, st: TrailStyle, alpha = 1) {
    const now = this.time;
    if (!t.on) { t.on = true; t.x = x; t.y = y; t.z = z; t.at = now; t.dist = 0; t.slot = -1; t.tx = t.ty = t.tz = 0; return; }
    const dx = x - t.x, dy = y - t.y, dz = z - t.z, len = Math.hypot(dx, dy, dz);
    if (len < 0.02) return;
    const nx = dx / len, ny = dy / len, nz = dz / len;
    if (!t.tx && !t.ty && !t.tz) { t.tx = nx; t.ty = ny; t.tz = nz; }
    if (t.slot < 0 || this.gens[t.slot] !== t.gen) {
      t.slot = this.head;
      this.head = (this.head + 1) % this.max;
      this.used = Math.max(this.used, t.slot + 1);
      t.gen = ++this.gens[t.slot];
    }
    const o = t.slot * N, d = this.d;
    d[o] = t.x; d[o + 1] = t.y; d[o + 2] = t.z; d[o + 3] = t.at;
    d[o + 4] = x; d[o + 5] = y; d[o + 6] = z; d[o + 7] = now;
    d[o + 8] = t.tx; d[o + 9] = t.ty; d[o + 10] = t.tz; d[o + 11] = st.width;
    d[o + 12] = nx; d[o + 13] = ny; d[o + 14] = nz; d[o + 15] = t.dist + len;
    d[o + 16] = st.r; d[o + 17] = st.g; d[o + 18] = st.b; d[o + 19] = st.alpha * alpha;
    d[o + 20] = st.life; d[o + 21] = st.grow; d[o + 22] = st.heat; d[o + 23] = st.rate;
    this.expiry[t.slot] = now + st.life;
    this.lastExpiry = Math.max(this.lastExpiry, now + st.life);
    this.lo = Math.min(this.lo, t.slot);
    this.hi = Math.max(this.hi, t.slot);
    if (len >= st.step) { t.x = x; t.y = y; t.z = z; t.tx = nx; t.ty = ny; t.tz = nz; t.at = now; t.dist += len; t.slot = -1; }
  }
  end(t: Trail) { t.on = false; t.slot = -1; }
  sweep(x: number, z: number, r: number) {
    const { d } = this;
    for (let i = 0; i < this.used; i++) {
      const o = i * N;
      if (this.expiry[i] < this.time || (d[o + 4] - x) ** 2 + (d[o + 6] - z) ** 2 > r * r) continue;
      d[o + 20] = 1e-3;
      this.lo = Math.min(this.lo, i);
      this.hi = Math.max(this.hi, i);
    }
  }
  flush() {
    if (this.hi < 0) return;
    this.buf.clearUpdateRanges();
    this.buf.addUpdateRange(this.lo * N, (this.hi - this.lo + 1) * N);
    this.buf.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
