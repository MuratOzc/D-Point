import * as THREE from 'three';
import { occlusion } from '../gpu/occlusion.ts';
import { TILES, type TileName } from './bake.ts';
import { FIRE_RAMP, FX_PARS, HAZE, MAX_LIGHTS, OUT, SUN_GLSL, guard, mainView, premultiplied, rand, type FxUniforms } from './common.ts';
import { LowRes } from './lowres.ts';
import { SHADE_GLSL } from './shade.ts';

export const LIT = 0, GLOW = 1, STREAK = 2, BURNER = 3;
const S = 48, O = 20;
const enum_ = {
  x: 0, y: 1, z: 2, vx: 3, vy: 4, vz: 5, age: 6, life: 7, s0: 8, s1: 9, gk: 10, rot: 11, spin: 12, drag: 13, ay: 14, wind: 15, turb: 16,
  r0: 17, g0: 18, b0: 19, r1: 20, g1: 21, b1: 22, alpha: 23, fin: 24, fout: 25, heat: 26, cool: 27, type: 28, tile: 29, tn: 30, fps: 31, f0: 32,
  ax: 33, ay2: 34, az: 35, mode: 36, stretch: 37, soft: 38, floor: 39, gy: 40, prio: 41, seed: 42, opac: 43, shade: 44, gain: 45, bounce: 46, ease: 47,
} as const;
const F = enum_;

const VERT = /* glsl */ `
uniform vec3 uSunDir;
${HAZE}${SHADE_GLSL}${SUN_GLSL}
attribute vec4 iA,iB,iC,iD,iE;
varying vec2 vUv,vSun; varying vec3 vL; varying float vZ; flat varying vec3 vExtra,vT,vI; flat varying vec4 vC,vD,vE;
uniform vec4 uLPos[${MAX_LIGHTS}]; uniform vec3 uLCol[${MAX_LIGHTS}]; uniform vec2 uRes;
void main(){
  vec3 wp=iA.xyz,toC=cameraPosition-wp; float dist=max(length(toC),.01); vec3 f=toC/dist;
  vec3 camUp=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  vec3 r=normalize(cross(normalize(mix(vec3(0.,1.,0.),camUp,smoothstep(.9,.99,abs(f.y)))),f)),u=cross(f,r);
  float al=length(iB.xyz),size=iA.w,px=dist*2./(projectionMatrix[1][1]*uRes.y);
  vC=iC;
  if(iE.x>.5&&iE.x<2.5){float want=max(size,px*iE.w); vC.rgb*=mix(1.,size/want,.62); size=want;}
  vec3 off;
  if(al>1e-4){
    vec3 a=iB.xyz/al,p=a-f*dot(a,f); float lp=length(p);
    if(lp>1e-3){u=p/lp; r=cross(u,f);}
    if(iB.w>3.1416)r=-r;
    float L=iE.x>1.5?al*lp+size:mix(size,al,lp);
    off=u*position.y*L+r*position.x*size;
  }else{
    float c=cos(iB.w),s=sin(iB.w); vec3 r2=r*c+u*s; u=u*c-r*s; r=r2;
    off=(r*position.x+u*position.y)*size;
  }
  vL=vec3(dot(uSunDir,r),dot(uSunDir,u),dot(uSunDir,f));
  vExtra=vec3(0.); vSun=vec2(1.);
  if(iE.x<.5){
    float t=max(0.,shadeTau(wp+off*.55)-spriteTau(iC.a,iE.z)*.3);
    vSun=vec2(shadeLight(t*.85)*sunAt(wp+off*.4,size),(.46+.54*exp(-.3*t))*hdDay(wp,vec3(0.)));
  }
  if(iE.x<.5)for(int i=0;i<${MAX_LIGHTS};i++){vec3 d=uLPos[i].xyz-wp; float q=dot(d,d); vExtra+=uLCol[i]/(q+size*size*.6+2.)*smoothstep(uLPos[i].w*uLPos[i].w,0.,q);}
  vec4 mv=viewMatrix*vec4(wp+off,1.);
  vUv=position.xy*.5+.5; vD=iD; vE=iE; vZ=-mv.z; haze(-toC,vT,vI);
  gl_Position=projectionMatrix*mv;
}`;
const FRAG = /* glsl */ `
precision highp sampler2DArray;
${FX_PARS}${FIRE_RAMP}
uniform sampler2DArray uAtlasA,uAtlasB,uFlow;
varying vec2 vUv,vSun; varying vec3 vL; varying float vZ; flat varying vec3 vExtra,vT,vI; flat varying vec4 vC,vD,vE;
#ifdef LOW
layout(location=1) out highp vec4 oVeil;
#else
uniform sampler2D uVeilZ; uniform float uVeilOn;
#endif
// Motion can point past the border of a film, where its neighbour bleeds in.
float inside(vec2 u){vec3 e=smoothstep(vec3(.008,.008,.012),vec3(.05,.05,.06),vec3(u.x,1.-u.x,1.-u.y));return e.x*e.y*e.z*step(0.,u.y);}
vec4 cubic(sampler2DArray s,vec3 u){
  vec2 n=vec2(textureSize(s,0).xy),p=u.xy*n-.5,f=fract(p),i=p-f,g=1.-f,w0=g*g*g/6.,w1=(4.-6.*f*f+3.*f*f*f)/6.,w3=f*f*f/6.,a=w0+w1,b=1.-a;
  vec4 at=vec4(i-.5+w1/a,i+1.5+w3/b)/n.xyxy;
  return (textureLod(s,vec3(at.xy,u.z),0.)*a.x+textureLod(s,vec3(at.zy,u.z),0.)*b.x)*a.y+(textureLod(s,vec3(at.xw,u.z),0.)*a.x+textureLod(s,vec3(at.zw,u.z),0.)*b.x)*b.y;
}
void main(){
  vec4 o; vec2 q=vUv*2.-1.; float keen=outline(vT); float texel=max(fwidth(vUv.x),fwidth(vUv.y))*float(textureSize(uAtlasB,0).x);
  if(vE.x<.5){
    #ifdef LITE_FX
    vec2 go=(texture(uFlow,vec3(vUv,vD.x)).rg-.502)*.5; vec3 u0=vec3(vUv-go*vD.z,vD.x),u1=vec3(vUv+go*(1.-vD.z),vD.y);
    vec4 b0=texture(uAtlasB,u0),b1=texture(uAtlasB,u1);
    #else
    bool big=texel<.4; vec2 go=((big?cubic(uFlow,vec3(vUv,vD.x)):texture(uFlow,vec3(vUv,vD.x))).rg-.502)*.5; vec3 u0=vec3(vUv-go*vD.z,vD.x),u1=vec3(vUv+go*(1.-vD.z),vD.y);
    vec4 b0=big?cubic(uAtlasB,u0):texture(uAtlasB,u0),b1=big?cubic(uAtlasB,u1):texture(uAtlasB,u1);
    #endif
    b0.ba*=inside(u0.xy); b1.ba*=inside(u1.xy); vec4 b=mix(b0,b1,vD.z);
    float cut=.04+(1.-min(vC.a,1.))*.27, al=clamp((b.a-cut)/(1.-cut),0.,1.);
    al=1.-pow(1.-min(al,.999),max(vC.a,.35))*1.; al*=min(1.,vC.a*1.9);
    al*=softFade(vZ,vE.y)*smoothstep(.25,min(vE.y*1.4,3.)+.3,vZ);
    if(al<.008)discard;
    vec4 a=mix(texture(uAtlasA,u0),texture(uAtlasA,u1),vD.z);
    vec3 l=normalize(vL),w=l*l;
    float sun=w.x*(l.x>0.?a.r:a.g)+w.y*(l.y>0.?a.b:a.a)+w.z*(l.z>0.?b.r:b.g);
    float back=max(-l.z,0.); sun*=1.+back*back*back*1.3*(1.-b.a*.9);
    vec3 sky=mix(vec3(dot(uSky,vec3(.3,.55,.15))),uSky,.45*vSun.y*vSun.y),amb=(sky*(a.b*.5+(a.r+a.g+b.r)*.14)+uGround*a.a*.42)*mix(vec3(1.05,1.,.94),vec3(1.),smoothstep(.4,.95,vSun.y));
    vec3 c=vC.rgb*((uSunCol*sun*.6*vSun.x+amb*vSun.y)*vE.w+min(vExtra,vec3(4.))*(.35+.65*b.r)*(1.-.8*min(vD.w,1.)));
    float h=b.b*vD.w;
    vec3 e=mix(fireRamp(vD.w*exp(-dot(q,q)*3.)*.7)*.3,fireRamp(h),keen);
    if(uThermal>.5){c=vec3(dot(c,vec3(.25)));al*=.5;e=vec3(min(dot(e,vec3(.5)),3.));}
    o=vec4((c*vE.z+e)*al,al*vE.z);
  }else if(vE.x<1.5){
    float r=dot(q,q); if(r>1.)discard;
    float g=(exp(-r*5.)*.55+.45*exp(-r*38.)*keen)*(1.-r); g*=g*.3+.7;
    o=vec4(vC.rgb*g*vC.a*softFade(vZ,vE.y),0.);
  }else if(vE.x<2.5){
    float x=q.x*q.x,cap=smoothstep(1.,.985,q.y)*smoothstep(-1.,-.7,q.y);
    float tail=mix(1.,pow(max(vUv.y,0.),1.5),vE.z);
    o=vec4((vC.rgb*exp(-x*5.)+vec3(dot(vC.rgb,vec3(.4)))*exp(-x*26.)*.4)*(1.-x)*cap*tail*vC.a*keen,0.);
  }else{
    float y=1.-vUv.y, wd=(.36+.12*sin(y*9.))*sqrt(max(1.-y,0.))+.05, x=abs(q.x)/wd;
    float core=exp(-x*x*2.2), k=y*vE.w, dia=pow(.5+.5*cos(k*6.2831),6.)*exp(-y*2.2)*smoothstep(.06,.12,y);
    float n=texture(uAtlasB,vec3(vec2(q.x*.3+.5,fract(y*.4-uTime*3.)),float(${TILES.wisp.at + 2}))).a;
    vec3 c=mix(vec3(.55,.62,1.2),vC.rgb,smoothstep(0.,.35,y))*core*(1.-y)*(.65+.6*n)+vec3(1.7,1.35,1.1)*dia*core*core*1.6;
    o=vec4(c*vC.a*softFade(vZ,vE.y)*keen,0.);
  }
  gl_FragColor=vec4(o.rgb*vT+vI*o.a,o.a);
#ifdef LOW
  oVeil=vec4(vZ*o.a,0.,0.,o.a);
#else
  if(uVeilOn>.5){vec2 p=gl_FragCoord.xy/uRes; vec2 v=texture(uVeilZ,p).ra; gl_FragColor*=1.-v.y*smoothstep(-1.5,1.5,vZ-v.x/max(v.y,1e-3));}
#endif
  ${OUT}
}`;

class Batch {
  readonly gpu: Float32Array;
  readonly mesh: THREE.Mesh;
  n = 0;
  private readonly buf: THREE.InstancedInterleavedBuffer;
  constructor(max: number, material: THREE.ShaderMaterial) {
    this.gpu = new Float32Array(max * O);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.buf = new THREE.InstancedInterleavedBuffer(this.gpu, O, 1);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    ['iA', 'iB', 'iC', 'iD', 'iE'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
  }
  send() {
    this.buf.clearUpdateRanges();
    if (this.n) { this.buf.addUpdateRange(0, this.n * O); this.buf.needsUpdate = true; }
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

export class Sprites {
  get mesh(): THREE.Mesh { return this.fine.mesh; }
  get overlay(): THREE.Mesh { return this.low.mesh; }
  readonly max: number;
  count = 0;
  private readonly d: Float32Array;
  private readonly now: Float32Array;
  private readonly nowMax = 2400;
  private nowN = 0;
  private readonly keys: Uint16Array;
  private readonly order: Uint16Array;
  private readonly tmp: Uint16Array;
  private readonly hist = new Uint32Array(256);
  private readonly fine: Batch;
  private readonly bulk: Batch;
  private readonly low: LowRes;
  readonly scene = new THREE.Scene();
  private readonly lowScale: number;
  private readonly roomy: number;
  private readonly u: FxUniforms;
  private readonly veilOn = { value: 0 };
  private readonly veilZ = { value: null as THREE.Texture | null };
  private crowded = false;
  private o = 0;
  private victim = 0;
  drawn = 0;
  cover = 0;
  readonly heart = new THREE.Vector3();
  gaps: readonly { x: number; z: number; r: number; age: number }[] = [];
  spread = 0;
  weight = 0;
  readonly wind = new THREE.Vector3();

  constructor(max: number, u: FxUniforms, roomy: number, lowScale: number, lite = false) {
    this.max = max;
    this.u = u;
    this.roomy = roomy;
    this.lowScale = lowScale;
    this.d = new Float32Array(max * S);
    this.now = new Float32Array(this.nowMax * O);
    const total = max + this.nowMax;
    this.keys = new Uint16Array(total);
    this.order = new Uint16Array(total);
    this.tmp = new Uint16Array(total);
    this.low = new LowRes(u, 29.5, { outputs: 2 });
    this.fine = new Batch(total, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...u, uVeilOn: this.veilOn, uVeilZ: this.veilZ }, ...(lite ? { defines: { LITE_FX: 1 } } : {}), ...premultiplied, side: THREE.DoubleSide }));
    this.bulk = new Batch(total, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...u, uLow: this.low.size }, defines: lite ? { LOW: 1, LITE_FX: 1 } : { LOW: 1 }, ...premultiplied, side: THREE.DoubleSide, depthTest: false }));
    this.fine.mesh.renderOrder = 30;
    this.scene.add(this.bulk.mesh);
    guard(this.fine.mesh, () => this.fine.n);
  }

  add(type: number, x: number, y: number, z: number, life: number, prio = 1) {
    const d = this.d;
    let i = this.count;
    if (i < this.max) this.count++;
    else {
      i = -1;
      for (let k = 0; k < 12; k++) {
        this.victim = (this.victim + 7919) % this.max;
        if (d[this.victim * S + F.prio] <= prio) { i = this.victim; break; }
      }
      if (i < 0) i = this.max - 1;
    }
    const o = (this.o = i * S);
    d.fill(0, o, o + S);
    d[o] = x; d[o + 1] = y; d[o + 2] = z;
    d[o + F.life] = life;
    d[o + F.type] = type;
    d[o + F.s0] = d[o + F.s1] = 1;
    d[o + F.gk] = 1.5;
    d[o + F.rot] = Math.random() * 6.283;
    d[o + F.r0] = d[o + F.g0] = d[o + F.b0] = d[o + F.r1] = d[o + F.g1] = d[o + F.b1] = 1;
    d[o + F.alpha] = d[o + F.opac] = d[o + F.shade] = d[o + F.gain] = 1;
    d[o + F.fin] = 0.02; d[o + F.fout] = 0.5;
    d[o + F.wind] = 1;
    d[o + F.soft] = 1;
    d[o + F.prio] = prio;
    d[o + F.seed] = Math.random() * 100;
    d[o + F.gy] = -1e9;
    return this;
  }
  vel(x: number, y: number, z: number) { const o = this.o, d = this.d; d[o + 3] = x; d[o + 4] = y; d[o + 5] = z; return this; }
  size(a: number, b = a, k = 1.5) { const o = this.o, d = this.d; d[o + F.s0] = a; d[o + F.s1] = b; d[o + F.gk] = k; d[o + F.soft] = Math.max(0.12, b * 0.55); return this; }
  move(drag: number, ay = 0, wind = 1, turb = 0) { const o = this.o, d = this.d; d[o + F.drag] = drag; d[o + F.ay] = ay; d[o + F.wind] = wind; d[o + F.turb] = turb; return this; }
  rgb(r: number, g: number, b: number, v = 0) {
    const o = this.o, d = this.d, k = v ? 1 + (Math.random() * 2 - 1) * v : 1;
    d[o + F.r0] = d[o + F.r1] = r * k; d[o + F.g0] = d[o + F.g1] = g * k; d[o + F.b0] = d[o + F.b1] = b * k;
    return this;
  }
  rgbEnd(r: number, g: number, b: number) { const o = this.o, d = this.d; d[o + F.r1] = r; d[o + F.g1] = g; d[o + F.b1] = b; return this; }
  fade(alpha: number, fin = 0.02, fout = 0.5) { const o = this.o, d = this.d; d[o + F.alpha] = alpha; d[o + F.fin] = fin; d[o + F.fout] = fout; return this; }
  fire(heat: number, cool: number, opac = 1) { const o = this.o, d = this.d; d[o + F.heat] = heat; d[o + F.cool] = cool; d[o + F.opac] = opac; return this; }
  tile(name: TileName, fps = 0, f0 = 0) { const o = this.o, d = this.d, t = TILES[name]; d[o + F.tile] = t.at; d[o + F.tn] = t.n; d[o + F.ease] = t.ease; d[o + F.fps] = fps; d[o + F.f0] = f0; return this; }
  still(name: TileName) { return this.tile(name, 1e-6, Math.floor(Math.random() * TILES[name].n)); }
  spin(w: number, rot = rand(0, 6.283)) { this.d[this.o + F.spin] = w; this.d[this.o + F.rot] = rot; return this; }
  along(x: number, y: number, z: number, aspect = 1) { const o = this.o, d = this.d, l = Math.hypot(x, y, z) || 1; d[o + F.mode] = 1; d[o + F.ax] = x / l; d[o + F.ay2] = y / l; d[o + F.az] = z / l; d[o + F.stretch] = aspect; return this; }
  streak(shutter: number) { this.d[this.o + F.mode] = 2; this.d[this.o + F.stretch] = shutter; return this; }
  ground(gy: number, bounce = 0) { const o = this.o, d = this.d; d[o + F.floor] = 1; d[o + F.gy] = gy; d[o + F.bounce] = bounce; return this; }
  delay(s: number) { this.d[this.o + F.age] = -s; return this; }
  soft(m: number) { this.d[this.o + F.soft] = m; return this; }
  shade(k: number) { this.d[this.o + F.shade] = k; return this; }

  private rec(type: number, x: number, y: number, z: number, size: number) {
    if (this.nowN >= this.nowMax) this.nowN = this.nowMax - 1;
    const o = this.nowN++ * O, n = this.now;
    n[o] = x; n[o + 1] = y; n[o + 2] = z; n[o + 3] = size;
    n[o + 4] = n[o + 5] = n[o + 6] = n[o + 7] = 0;
    n[o + 16] = type;
    return o;
  }
  glowNow(x: number, y: number, z: number, size: number, r: number, g: number, b: number, k: number, minPx = 1.5, soft = size) {
    const o = this.rec(GLOW, x, y, z, size), n = this.now;
    n[o + 8] = r; n[o + 9] = g; n[o + 10] = b; n[o + 11] = k; n[o + 17] = soft; n[o + 18] = 1; n[o + 19] = minPx;
  }
  beamNow(hx: number, hy: number, hz: number, tx: number, ty: number, tz: number, width: number, r: number, g: number, b: number, k: number, taper = 1, minPx = 1.3) {
    const o = this.rec(STREAK, (hx + tx) / 2, (hy + ty) / 2, (hz + tz) / 2, width), n = this.now;
    n[o + 4] = (hx - tx) / 2; n[o + 5] = (hy - ty) / 2; n[o + 6] = (hz - tz) / 2;
    n[o + 8] = r; n[o + 9] = g; n[o + 10] = b; n[o + 11] = k; n[o + 17] = 0.2; n[o + 18] = taper; n[o + 19] = minPx;
  }
  burnerNow(x: number, y: number, z: number, dx: number, dy: number, dz: number, len: number, width: number, r: number, g: number, b: number, k: number, diamonds: number) {
    const o = this.rec(BURNER, x + (dx * len) / 2, y + (dy * len) / 2, z + (dz * len) / 2, width), n = this.now;
    n[o + 4] = (-dx * len) / 2; n[o + 5] = (-dy * len) / 2; n[o + 6] = (-dz * len) / 2;
    n[o + 8] = r; n[o + 9] = g; n[o + 10] = b; n[o + 11] = k; n[o + 17] = 0.3; n[o + 18] = 1; n[o + 19] = diamonds;
  }
  puffNow(name: TileName, frame: number, x: number, y: number, z: number, size: number, rot: number, r: number, g: number, b: number, alpha: number, soft: number, shade = 1) {
    const o = this.rec(LIT, x, y, z, size), n = this.now, t = TILES[name];
    n[o + 7] = rot;
    n[o + 8] = r; n[o + 9] = g; n[o + 10] = b; n[o + 11] = alpha;
    const w = ((frame % (2 * t.n - 2)) + 2 * t.n - 2) % (2 * t.n - 2), f = w > t.n - 1 ? 2 * t.n - 2 - w : w, i = Math.min(Math.floor(f), t.n - 2);
    n[o + 12] = t.at + i; n[o + 13] = t.at + i + 1; n[o + 14] = f - i; n[o + 15] = 0;
    n[o + 17] = soft; n[o + 18] = 1; n[o + 19] = shade;
  }

  blowAway(x: number, z: number, arrival: (distM: number) => number) {
    const d = this.d;
    for (let o = 0; o < this.count * S; o += S) d[o + F.life] = Math.min(d[o + F.life], d[o + F.age] + 0.2 + arrival(Math.hypot(d[o] - x, d[o + 2] - z)));
  }
  update(dt: number, time: number) {
    const d = this.d, wx = this.wind.x, wz = this.wind.z;
    for (let i = 0; i < this.count; i++) {
      const o = i * S;
      const age = (d[o + F.age] += dt);
      if (age < 0) continue;
      if (age >= d[o + F.life]) {
        const last = --this.count;
        if (last !== i) d.copyWithin(o, last * S, last * S + S);
        i--;
        continue;
      }
      const k = d[o + F.drag] * dt, a = k / (1 + k), w = d[o + F.wind], tb = d[o + F.turb];
      d[o + 3] += (wx * w - d[o + 3]) * a;
      d[o + 4] += -d[o + 4] * a + d[o + F.ay] * dt;
      d[o + 5] += (wz * w - d[o + 5]) * a;
      if (tb > 0) {
        const s = d[o + F.seed];
        d[o + 3] += Math.sin(d[o + 1] * 0.21 + time * 0.9 + s) * tb * dt;
        d[o + 4] += Math.sin(d[o] * 0.17 + time * 1.1 + s * 1.7) * tb * 0.5 * dt;
        d[o + 5] += Math.cos(d[o + 1] * 0.19 + time * 0.8 + s * 2.3) * tb * dt;
      }
      d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt;
      d[o + F.rot] += d[o + F.spin] * dt;
      if (d[o + F.floor] && d[o + 1] < d[o + F.gy] && d[o + 4] < 0) {
        const b = d[o + F.bounce];
        d[o + 1] = d[o + F.gy];
        d[o + 4] *= -b; d[o + 3] *= 0.5 + b * 0.4; d[o + 5] *= 0.5 + b * 0.4;
      }
    }
  }

  private key(m: ArrayLike<number>, aspect: number, focal: number, x: number, y: number, z: number, size: number) {
    const ex = x - m[12], ey = y - m[13], ez = z - m[14], depth = -(ex * m[8] + ey * m[9] + ez * m[10]), r = size * 1.42;
    if (depth < -size) return -1;
    const reach = (Math.max(depth, 0) + r) / focal + r;
    if (Math.abs(ex * m[4] + ey * m[5] + ez * m[6]) > reach || Math.abs(ex * m[0] + ey * m[1] + ez * m[2]) > (Math.max(depth, 0) + r) * aspect / focal + r) return -1;
    return 65535 - Math.min(65535, Math.max(0, (Math.log2(ex * ex + ey * ey + ez * ez + 1e-3) + 10) * 1500));
  }
  build(cam: THREE.PerspectiveCamera) {
    const d = this.d, n = this.now, m = cam.matrixWorld.elements, cx = m[12], cy = m[13], cz = m[14], fx = -m[8], fy = -m[9], fz = -m[10];
    const keys = this.keys, order = this.order, aspect = cam.aspect, focal = cam.projectionMatrix.elements[5], tiny = 24 / Math.max(1, this.u.uRes.value.y), split = this.crowded;
    const { gaps } = this, occ = occlusion.active && occlusion.camera === cam;
    let c = 0, cover = 0, sw = 0, sx = 0, sy = 0, sz = 0, sq = 0;
    for (let i = 0; i < this.count; i++) {
      const o = i * S;
      if (d[o + F.age] < 0) continue;
      if (gaps.length && gaps.some((g) => d[o + F.age] > g.age && (d[o] - g.x) ** 2 + (d[o + 2] - g.z) ** 2 < g.r * g.r)) continue;
      const rad = d[o + F.s1] * 1.5 + 2;
      const k = this.key(m, aspect, focal, d[o], d[o + 1], d[o + 2], rad);
      if (k >= 0 && (!occ || !occlusion.isHidden(d[o], d[o + 1], d[o + 2], rad + 2.0))) { keys[c] = k; order[c++] = i; }
    }
    for (let i = 0; i < this.nowN; i++) {
      const o = i * O, k = this.key(m, aspect, focal, n[o], n[o + 1], n[o + 2], n[o + 3] + Math.abs(n[o + 4]) + Math.abs(n[o + 5]) + Math.abs(n[o + 6]) + 2);
      if (k >= 0) { keys[c] = k; order[c++] = this.max + i; }
    }
    this.radix(c);
    this.fine.n = this.bulk.n = 0;
    for (let j = 0; j < c; j++) {
      const id = order[j], one = id >= this.max, o = one ? (id - this.max) * O : id * S;
      let size: number, lit: boolean, t = 0;
      if (one) { size = n[o + 3]; lit = n[o + 16] === LIT; } else {
        t = d[o + F.age] / d[o + F.life];
        const gk = d[o + F.gk];
        size = d[o + F.s0] + (d[o + F.s1] - d[o + F.s0]) * (gk > 0 ? (1 - Math.exp(-gk * t)) / (1 - Math.exp(-gk)) : t);
        lit = d[o + F.type] === LIT;
      }
      let batch = this.fine;
      if (lit) {
        const px = one ? n[o] : d[o], py = one ? n[o + 1] : d[o + 1], pz = one ? n[o + 2] : d[o + 2], depth = Math.max(0.5, (px - cx) * fx + (py - cy) * fy + (pz - cz) * fz), h = (size * focal) / depth;
        cover += Math.min(1, h) * Math.min(1, h / aspect);
        if (split && h > tiny) batch = this.bulk;
        if (h > 0.004) {
          const w = Math.min(0.25, h * h), rx = px - cx, ry = py - cy, rz = pz - cz;
          sw += w; sx += w * rx; sy += w * ry; sz += w * rz; sq += w * (rx * rx + ry * ry + rz * rz + size * size * 2);
        }
      }
      const g = batch.gpu, q = batch.n++ * O;
      if (one) { for (let k = 0; k < O; k++) g[q + k] = n[o + k]; continue; }
      const age = d[o + F.age], type = d[o + F.type];
      g[q] = d[o]; g[q + 1] = d[o + 1]; g[q + 2] = d[o + 2]; g[q + 3] = size;
      const mode = d[o + F.mode], st = d[o + F.stretch];
      if (mode === 1) { g[q + 4] = d[o + F.ax] * size * st; g[q + 5] = d[o + F.ay2] * size * st; g[q + 6] = d[o + F.az] * size * st; }
      else if (mode === 2) { const h = Math.min(st, age) * 0.5; g[q + 4] = d[o + 3] * h; g[q + 5] = d[o + 4] * h; g[q + 6] = d[o + 5] * h; }
      else g[q + 4] = g[q + 5] = g[q + 6] = 0;
      g[q + 7] = d[o + F.rot];
      g[q + 8] = d[o + F.r0] + (d[o + F.r1] - d[o + F.r0]) * t;
      g[q + 9] = d[o + F.g0] + (d[o + F.g1] - d[o + F.g0]) * t;
      g[q + 10] = d[o + F.b0] + (d[o + F.b1] - d[o + F.b0]) * t;
      const fi = d[o + F.fin], fo = d[o + F.fout];
      let al = fi > 0 && t < fi ? t / fi : 1;
      if (t > fo) { const e = 1 - (t - fo) / (1 - fo); al *= e * e * (3 - 2 * e); }
      g[q + 11] = al * d[o + F.alpha];
      const tn = d[o + F.tn], base = d[o + F.tile], fps = d[o + F.fps];
      if (fps > 0) {
        const f = d[o + F.f0] + age * fps, i = Math.floor(f);
        g[q + 12] = base + (i % tn); g[q + 13] = base + ((i + 1) % tn); g[q + 14] = f - i;
      } else {
        const f = Math.min(d[o + F.f0] + t ** d[o + F.ease] * (tn - 1 - d[o + F.f0]), tn - 1.001), i = Math.floor(f);
        g[q + 12] = base + i; g[q + 13] = base + i + 1; g[q + 14] = f - i;
      }
      g[q + 15] = d[o + F.heat] * Math.exp(-d[o + F.cool] * age);
      g[q + 16] = type;
      g[q + 17] = d[o + F.soft];
      g[q + 18] = d[o + F.opac];
      g[q + 19] = type === LIT ? d[o + F.shade] : 1.2;
    }
    this.drawn = c;
    if (mainView.trial) for (const b of [this.fine, this.bulk]) if (!b.n) { b.gpu.fill(0, 0, O); b.n = 1; }
    this.weight = sw;
    if (sw > 0) {
      const mx = sx / sw, my = sy / sw, mz = sz / sw;
      this.heart.set(cx + mx, cy + my, cz + mz);
      this.spread = 2 * Math.sqrt(Math.max(0, sq / sw - mx * mx - my * my - mz * mz));
    }
    this.nowN = 0;
    this.cover = cover;
    this.crowded = this.u.uDepthOn.value > 0.5 && cover > this.roomy * (split ? 0.7 : 1);
    this.low.mesh.visible = this.bulk.n > 0;
    this.veilOn.value = this.bulk.n > 0 ? 1 : 0;
    this.fine.send();
    this.bulk.send();
  }
  get shapes(): THREE.Mesh[] { return [this.fine.mesh, this.bulk.mesh]; }
  get counts(): number[] { return [this.fine.n, this.bulk.n]; }
  renderLow(r: THREE.WebGLRenderer, cam: THREE.Camera) {
    if (!this.bulk.n) return;
    (this.bulk.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.bulk.n;
    this.low.draw(r, this.scene, cam, this.lowScale);
    this.veilZ.value = this.low.textures[1];
  }
  private radix(n: number) {
    const { keys, order, tmp, hist } = this, scratch = this.keyTmp;
    for (let shift = 0; shift < 16; shift += 8) {
      const ks = shift ? scratch : keys, kd = shift ? keys : scratch, os = shift ? tmp : order, od = shift ? order : tmp;
      hist.fill(0);
      for (let i = 0; i < n; i++) hist[(ks[i] >> shift) & 255]++;
      let sum = 0;
      for (let i = 0; i < 256; i++) { const h = hist[i]; hist[i] = sum; sum += h; }
      for (let i = 0; i < n; i++) { const p = hist[(ks[i] >> shift) & 255]++; kd[p] = ks[i]; od[p] = os[i]; }
    }
  }
  private readonly keyTmp = new Uint16Array(65536);
  clear() { this.count = this.nowN = 0; }
  dispose() { this.fine.dispose(); this.bulk.dispose(); this.low.dispose(); }
}
