import * as THREE from 'three';
import { DEPTH_GLSL } from '../../gpu/depth.ts';
import type { WeatherNow, WeatherPlan } from '../../../core/types/weather.ts';
import { ENOUGH, type QualityTier } from '../../gpu/quality.ts';
import { smooth } from '../../../core/math.ts';
import { wallLeft } from '../../../world/weather.ts';
import { AIR_GLSL, airUniform } from '../air.ts';
import { RESOLVE, RESOLVE_SHARED } from './cloudBlend.ts';
import { CLOUD_SPACE, Cloudscape, DETAIL_SCALE, scapePasses } from './cloudscape.ts';
import { FS_VERT, draw, pass, target } from './gpu.ts';

const MARCH = /* glsl */ `${CLOUD_SPACE}
precision highp sampler3D;
uniform sampler3D cVolA,cVolB,cDet;uniform sampler2D cColA,cColB;uniform float cBlend;
/** bottom, top, sigma, erosion | offset xz, wind xz */
uniform vec4 cBox,cWind;
uniform vec3 cSun,cTop,cBottom;
/** rain curtains, their reach above the uniform rain, dust wall strength, height of the wall | wall normal xz, distance passed */
uniform vec4 cFall;uniform vec4 cFront;
/** NEAR lies beyond the outside view of the largest aircraft: inside a cloud pilots still see their own. */
const float FAR=42000.,NEAR=120.;
#ifdef NO_HAZE
#define AIRLIGHT(d,y) vec3(1)
#else
#define AIRLIGHT(d,y) exp(-hdDepth(d,y))
#endif
float hg(float c,float g){float k=1.+g*g-2.*g*c;return (1.-g*g)/(k*sqrt(k));}
vec4 vol(vec3 u){return mix(textureLod(cVolA,u,0.),textureLod(cVolB,u,0.),cBlend);}
float erode(vec3 p,float t){
  float high=smoothstep(3600.,4500.,p.y);
  p.y-=airTime*3.1;
  float n=textureLod(cDet,p.xzy/${DETAIL_SCALE},0.).r;
  if(t<9000.)n=mix(n,textureLod(cDet,p.xzy/${DETAIL_SCALE}*4.3+.3,0.).r,.38*(1.-smoothstep(5000.,9000.,t)));
  n=mix(n,.58,.75*smoothstep(4500.,15000.,t));
  return cBox.w*(1.07-.95*n)*(1.-.75*high);
}
vec4 cloudLayer(vec3 ro,vec3 rd,float tMax,float jit,out float depth){
  depth=tMax;
  float inv=1./(abs(rd.y)<1e-4?1e-4:rd.y),a=(cBox.x-ro.y)*inv,b=(cBox.y-ro.y)*inv;
  float t0=max(min(a,b),NEAR),t1=min(max(a,b),min(tMax,FAR));
  if(t1<=t0||t0>FAR*.95)return vec4(0,0,0,1);
  float c=dot(rd,airSunDir);
  float p0=mix(hg(c,.8),hg(c,-.25),.42)+hg(c,.9)*.03,p1=mix(hg(c,.42),hg(c,-.12),.45);
  float T=1.,ds=0.,ws=0.;vec3 L=vec3(0);
  vec3 cDeep=mix(cSun,dot(cSun,vec3(.3,.59,.11))*vec3(.88,1.,1.13),.8);
  float t=t0,big=clamp(t*.05+45.,45.,650.);
  t+=big*jit;
  int miss=-1;
  for(int i=0;i<CLOUD_STEPS;i++){
    if(t>=t1)break;
    big=clamp(t*.05+45.,45.,650.);
    vec3 p=ro+rd*t;p.xz-=cWind.xy;
    vec3 u=vec3(p.xz/C_PERIOD,cloudS(p.y));
    vec4 v=vol(u);
    if(miss<0){
      if(v.r<.004){t+=big;continue;}
      miss=0;t=max(t-big*.85,t0)+big*.15*jit;continue;
    }
    float dt=min(big*.15*(1.+float(i)*.02),t1-t),d=v.r;
    d=d>.004?clamp((d-erode(p,t))/(1.-cBox.w*.5),0.,1.)*smoothstep(.05,.24,d):0.;
    if(d<.003){if(++miss>6){miss=-1;t+=big*.5;}else t+=dt;continue;}
    miss=0;
    float od=-log(max(v.g,.004))/.12,up=v.b,dn=v.a;
    #ifdef CLOUD_RELIEF
    vec3 q=p+airSunDir*55.;
    od=od*.8+max(vol(vec3(q.xz/C_PERIOD,cloudS(q.y))).r-erode(q,t),0.)*cBox.z*90.;
    #endif
    // Pockets high in the base let more light through than the lumps that hang from it.
    float hollow=mix(.3,1.75,smoothstep(cBox.x+120.,cBox.x+760.,p.y));
    float powder=1.-.6*exp(-d*12.)*(1.-.8*max(c,0.));
    vec3 s=(cSun*(p0*exp(-od)+.6*p1*exp(-od*.3))+cDeep*(.27*exp(-od*.09)+.03*hollow*exp(-od*.02)))*powder*(1./12.566)*CLOUD_GAIN
      +cTop*(.05*hollow+.95*up)+cBottom*(.1+.9*dn)*hollow;
    s+=airFlash*pow(max(dot(rd,uAtmo[7].xyz),0.),6.)*vec3(.6,.66,.85)*1.6*(.3+.7*dn);
    float st=exp(-d*cBox.z*dt);
    L+=T*(1.-st)*s;
    ds+=t*T*(1.-st);ws+=T*(1.-st);
    T*=st;
    if(T<.01){T=0.;break;}
    t+=dt;
  }
  if(ws<=0.)return vec4(0,0,0,1);
  depth=ds/ws;
  float fade=1.-smoothstep(FAR*.5,FAR*.9,depth);
  vec3 ft=AIRLIGHT(rd*depth,ro.y);
  T=mix(1.,T,fade);
  L=(L*ft*fade+hdInscatter(rd)*(1.-ft)*(1.-T));
  return vec4(L,T);
}
/** Rain that falls elsewhere, seen as leaning grey curtains under the clouds. */
void curtains(inout vec4 o,vec3 ro,vec3 rd,float tMax,float jit,inout float depth){
  float top=cBox.x+300.,far=min(tMax,19000.);
  if(rd.y>1e-4)far=min(far,(top-ro.y)/rd.y);
  if(ro.y>top||far<500.)return;
  float T=1.,t=400.,od=0.,mean=0.;
  for(int i=0;i<14;i++){
    float a=(float(i)+jit)/14.,n=400.+(far-400.)*a*a,dt=(far-400.)*2.*a/14.;
    vec3 p=ro+rd*n;
    float drop=top-p.y;
    vec2 q=p.xz-cWind.xy+cWind.zw*drop*.13;
    vec2 u=q/C_PERIOD;
    float r=mix(textureLod(cColA,u,0.).g,textureLod(cColB,u,0.).g,cBlend);
    if(r>.01){
      float veil=textureLod(cDet,vec3(q/2300.,.2+p.y/26000.),0.).r*.65+textureLod(cDet,vec3(q/760.,.7+p.y/17000.),0.).g*.35;
      float s=max(r*smoothstep(.5,.66,veil)*1.8-cFall.y,0.)*smoothstep(-60.,700.,drop)*4.2e-4*smoothstep(900.,3200.,n)*dt;
      od+=s;mean+=n*s;
    }
  }
  od*=cFall.x;
  if(od<1e-3)return;
  mean=mean*cFall.x/od;
  T=exp(-od);
  vec3 ft=AIRLIGHT(rd*mean,ro.y),c=(cBottom*.6+cTop*.06)*ft+hdInscatter(rd)*(1.-ft);
  float lit=pow(max(dot(rd,airSunDir),0.),8.);
  c=mix(c,hdInscatter(rd),.3+.5*lit);
  o.rgb=o.rgb*T+c*(1.-T);
  o.a*=T;
  depth=min(depth,mix(mean,depth,T));
}
/** A front of dust as high as a hill, rolling in behind its plane. */
void wall(inout vec4 o,vec3 ro,vec3 rd,float tMax,float jit,inout float depth){
  float run=dot(rd.xz,cFront.xy),gone=cFront.z-dot(ro.xz,cFront.xy),t=0.;
  if(gone<-250.){if(run>-1e-3)return;t=(gone+250.)/run;}
  float end=min(tMax,16000.);
  if(rd.y>1e-3)end=min(end,(cFall.w*1.5-ro.y)/rd.y);
  if(t>=end)return;
  float T=1.,dt=clamp((end-t)/20.,24.,130.);vec3 L=vec3(0);
  float c=dot(rd,airSunDir),ph=.6+.75*hg(c,.5);
  t+=dt*jit;
  float first=t;
  for(int i=0;i<22;i++){
    if(t>end||T<.02)break;
    vec3 p=ro+rd*t;
    float s=cFront.z-dot(p.xz,cFront.xy);
    vec2 q=p.xz-cFront.xy*cFront.z*.8;
    float l=textureLod(cDet,vec3(q/1900.,p.y/2100.-airTime*.004),0.).r*.6+textureLod(cDet,vec3(q/610.,p.y/700.-airTime*.013),0.).r*.4;
    if(t<2600.)l+=(textureLod(cDet,vec3(q/173.,p.y/210.-airTime*.03),0.).r-.5)*.5*(1.-t/2600.);
    float roof=cFall.w*(.55+.75*l)*smoothstep(-260.,420.,s);
    float d=smoothstep(-40.,mix(150.,90.,min(t/1500.,1.)),s+(l-.55)*620.)*smoothstep(0.,260.,roof-p.y);
    if(d>0.){
      float st=exp(-d*.011*dt),deep=exp(-max(roof-p.y,0.)*.0032);
      vec3 k=vec3(.80,.60,.40)*(airSun*ph*.17*(.18+.82*deep)+airSky*(.16+.2*deep));
      L+=T*(1.-st)*k;T*=st;
    }
    t+=dt;dt*=1.07;
  }
  T=mix(1.,T,cFall.z);
  if(T>.995)return;
  vec3 ft=AIRLIGHT(rd*first,ro.y);
  L=L*cFall.z*ft+hdInscatter(rd)*(1.-ft)*(1.-T);
  o.rgb=o.rgb*T+L;
  o.a*=T;
  depth=min(depth,mix(first,depth,T));
}
vec4 cloudMarch(vec3 ro,vec3 rd,float tMax,float jit,out float depth){
  vec4 o=cloudLayer(ro,rd,tMax,jit,depth);
  if(cFall.x>0.)curtains(o,ro,rd,tMax,jit,depth);
  if(cFall.z>0.)wall(o,ro,rd,tMax,jit,depth);
  #ifdef NO_HAZE
  return o;
  #else
  return vec4(mix(o.rgb,vec3(.026)*(1.-o.a),uAtmo[6].y),o.a);
  #endif
}`;

const LIVE = /* glsl */ `${DEPTH_GLSL}
${AIR_GLSL}${MARCH}
layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;
in vec2 vUv;
uniform highp sampler2D depthTex;uniform vec2 full;uniform vec4 proj;uniform mat4 camWorld;uniform vec3 eye;uniform float frame,texScale;
/** Which pixel of each square is marched this time, and the size of the whole sheet. */
uniform vec4 turn;
void main(){
  vec2 at=floor(gl_FragCoord.xy)*CLOUD_SHARE+turn.xy+.5;
  ivec2 fp=ivec2(min(at*texScale,full-1.));
  float z=texelFetch(depthTex,fp,0).r;
  vec2 ndc=at/turn.zw*2.-1.;
  vec3 v=vec3(ndc*proj.xy,-1.);
  float lz=hdSky(z,proj.zw)?1e6:hdEyeZ(z,proj.zw);
  float k=length(v),tMax=lz*k;
  if(tMax<3.){o0=vec4(0.,0.,0.,1.);o1=vec4(tMax*.001,lz*.001,0.,1.);return;}
  vec3 rd=normalize(mat3(camWorld)*v);
  float ign=fract(52.9829189*fract(dot(at,vec2(.06711056,.00583715)))+frame*.61803399);
  float d;
  o0=cloudMarch(eye,rd,tMax,ign,d);
  o1=vec4(min(d,6e4)*.001,min(lz,6e4)*.001,0.,1.);
}`;
const PANORAMA = /* glsl */ `${AIR_GLSL}${MARCH}
varying vec2 vUv;uniform vec3 eye;
void main(){
  float a=(vUv.x-.5)*6.2831853,y=vUv.y,d;
  vec3 rd=vec3(vec2(cos(a),sin(a))*sqrt(max(1.-y*y,0.)),y);
  gl_FragColor=cloudMarch(vec3(eye.x,20.,eye.z),rd.xzy,1e6,.5,d);
}`;

const DETAILS: Record<QualityTier, { steps: number; scale: number; pano: number; share: number }> = { low: { steps: 40, scale: 0.33, pano: 60, share: 1 }, medium: { steps: 48, scale: 0.36, pano: 60, share: 2 }, high: { steps: 96, scale: 0.55, pano: 90, share: 1 }, ultra: { steps: 140, scale: 0.55, pano: 90, share: 1 } };
const TURNS = [[0, 0], [1, 1], [1, 0], [0, 1]] as const;
const defines = (steps: number): Record<string, unknown> => ({ CLOUD_STEPS: steps, CLOUD_GAIN: '5.4', ...(steps > 60 ? { CLOUD_RELIEF: '' } : {}) });
const panoDefines = (steps: number) => ({ ...defines(steps), NO_HAZE: '' });
const marcher = ({ steps, share }: { steps: number; share: number }, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FS_VERT, fragmentShader: LIVE, defines: { ...defines(steps), CLOUD_SHARE: share.toFixed(1) }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms });
const blender = (share: number, uniforms: Record<string, THREE.IUniform>) => (share === 1 ? pass(RESOLVE, uniforms) : Object.assign(pass(RESOLVE_SHARED, uniforms), { glslVersion: THREE.GLSL3 }));
export const cloudPasses = (t: QualityTier, live: boolean): THREE.ShaderMaterial[] => [...scapePasses(), pass(PANORAMA, {}, panoDefines(DETAILS[t].pano)), ...(live ? [marcher(DETAILS[t], {}), blender(DETAILS[t].share, {})] : [])];

const SLICES = 32;
class Panorama {
  readonly from: { value: THREE.Texture | null } = { value: null };
  readonly to: { value: THREE.Texture | null } = { value: null };
  private readonly sheets: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private readonly mat: THREE.ShaderMaterial;
  private done = 0;
  constructor(w: number, h: number, steps: number, uniforms: Record<string, THREE.IUniform>) {
    const sheet = () => { const t = target(w, h, { wrapS: THREE.RepeatWrapping }); t.scissorTest = true; return t; };
    this.sheets = [sheet(), sheet(), sheet()];
    this.mat = pass(PANORAMA, uniforms, panoDefines(steps));
    this.show();
  }
  private show() { this.from.value = this.sheets[0].texture; this.to.value = this.sheets[1].texture; }
  draw(r: THREE.WebGLRenderer, share: number) {
    const t = this.sheets[2], w = t.width / SLICES;
    for (const end = Math.min(SLICES, Math.ceil(share * SLICES)); this.done < end; this.done++) {
      t.scissor.set(this.done * w, 0, w, t.height);
      draw(r, this.mat, t);
    }
  }
  turn() {
    this.done = 0;
    this.sheets.push(this.sheets.shift()!);
    this.show();
  }
  dispose() { for (const s of this.sheets) s.dispose(); this.mat.dispose(); }
}

export const fallOf = (p: WeatherPlan, w: WeatherNow): [curtains: number, here: number, wall: number] => {
  const wet = Math.max(w.rain, w.snow);
  return [smooth(0.38, 0.55, w.clouds) * Math.max(smooth(0.2, 0.42, w.storm), smooth(0, 0.12, wet)), wet, Math.max(0, wallLeft(p, w) - w.dust) * smooth(-9000, -6500, w.front)];
};

export class Clouds {
  readonly scape: Cloudscape;
  readonly pano: Panorama;
  readonly live: boolean;
  readonly light = { sun: new THREE.Color(), top: new THREE.Color(), bottom: new THREE.Color() };
  private readonly plan: WeatherPlan;
  private readonly fall = new THREE.Vector4();
  private readonly front = new THREE.Vector4();
  private readonly eye = { value: new THREE.Vector3() };
  private readonly march: THREE.ShaderMaterial | null = null;
  private readonly resolve: THREE.ShaderMaterial | null = null;
  private raw: THREE.WebGLRenderTarget | null = null;
  private hist: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] | null = null;
  private readonly prevVP = new THREE.Matrix4();
  private readonly prevOffset = new THREE.Vector2();
  private readonly scale: number;
  private readonly share: number;
  private frame = 0;
  private fresh = true;

  constructor(r: THREE.WebGLRenderer, plan: WeatherPlan, tier: QualityTier, live: boolean) {
    this.live = live;
    this.plan = plan;
    const q = DETAILS[tier];
    this.scale = q.scale;
    this.share = q.share;
    this.scape = new Cloudscape(r, plan, tier);
    const a = (plan.keys.at(-1)!.dirDeg * Math.PI) / 180;
    this.front.set(Math.sin(a), -Math.cos(a), 0, 0);
    const shared = { uAtmo: airUniform, ...this.scape.uniforms, cSun: { value: this.light.sun }, cTop: { value: this.light.top }, cBottom: { value: this.light.bottom }, cFall: { value: this.fall }, cFront: { value: this.front } };
    const pw = !live ? (tier === 'low' ? 512 : 1024) : tier === 'medium' ? 512 : 768;
    const ph = !live ? (tier === 'low' ? 160 : 320) : tier === 'medium' ? 160 : 256;
    this.pano = new Panorama(pw, ph, q.pano, { ...shared, eye: this.eye });
    if (!live) return;
    const seen = { depthTex: { value: null }, full: { value: new THREE.Vector2() }, texScale: { value: 1 }, turn: { value: new THREE.Vector4() } }, view = { proj: { value: new THREE.Vector4() }, camWorld: { value: new THREE.Matrix4() }, eye: this.eye };
    this.march = marcher(q, { ...shared, ...view, ...seen, frame: { value: 0 } });
    this.resolve = blender(q.share, { ...view, ...seen, was: { value: null }, cur: { value: null }, info: { value: null }, hist: { value: null }, px: { value: new THREE.Vector2() }, prevVP: { value: this.prevVP }, drift: { value: new THREE.Vector2() }, keep: { value: 0 } });
  }
  update(r: THREE.WebGLRenderer, w: WeatherNow, eye: THREE.Vector3) {
    this.eye.value.copy(eye);
    this.scape.update(r, w.age, w);
    this.fall.set(...fallOf(this.plan, w), 950);
    this.front.z = w.front;
  }
  setSize(w: number, h: number) {
    if (!this.live) return;
    const { share } = this, k = Math.min(this.scale, ENOUGH / w), cw = Math.max(1, Math.ceil(w * k / share)) * share, ch = Math.max(1, Math.ceil(h * k / share)) * share;
    if (this.hist?.[0].width === cw && this.hist[0].height === ch) return;
    this.freeTargets();
    const pair = (tw: number, th: number) => { const t = target(tw, th, { count: 2 }); t.textures[1].minFilter = t.textures[1].magFilter = THREE.NearestFilter; return t; };
    this.raw = pair(cw / share, ch / share);
    this.hist = share === 1 ? [target(cw, ch), target(cw, ch)] : [pair(cw, ch), pair(cw, ch)];
    (this.march!.uniforms.turn.value as THREE.Vector4).set(0, 0, cw, ch);
    this.march!.uniforms.texScale.value = w / cw;
    this.fresh = true;
  }
  render(r: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera, depth: THREE.Texture, lens: THREE.Vector2, w: number, h: number) {
    if (!this.march || !this.resolve) return null;
    this.setSize(w, h);
    const raw = this.raw!, hist = this.hist!, u = this.march.uniforms, p = cam.projectionMatrix.elements, drift = this.resolve.uniforms.drift.value as THREE.Vector2;
    u.proj.value.set(1 / p[0], 1 / p[5], lens.x, lens.y);
    u.camWorld.value.copy(cam.matrixWorld);
    this.eye.value.setFromMatrixPosition(cam.matrixWorld);
    u.depthTex.value = depth;
    u.full.value.set(w, h);
    const [tx, ty] = TURNS[this.share === 1 ? 0 : this.frame % 4], turn = u.turn.value as THREE.Vector4;
    turn.x = tx; turn.y = ty;
    u.frame.value = this.frame++ % 64;
    draw(r, this.march, raw);
    const v = this.resolve.uniforms;
    v.cur.value = raw.textures[0]; v.info.value = raw.textures[1]; v.hist.value = hist[0].texture; v.was.value = hist[0].textures[1] ?? null;
    v.px.value.set(1 / raw.width, 1 / raw.height);
    drift.copy(this.scape.offset).sub(this.prevOffset);
    if (Math.abs(drift.x) + Math.abs(drift.y) > 500) drift.set(0, 0);
    v.keep.value = this.fresh ? 0 : 0.9;
    draw(r, this.resolve, hist[1]);
    this.hist = [hist[1], hist[0]];
    this.prevOffset.copy(this.scape.offset);
    this.prevVP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.fresh = false;
    return { color: this.hist[0].texture, info: this.hist[0].textures[1] ?? raw.textures[1] };
  }
  private freeTargets() {
    this.raw?.dispose();
    this.hist?.forEach((t) => t.dispose());
    this.raw = this.hist = null;
  }
  dispose() {
    this.freeTargets();
    this.scape.dispose();
    this.pano.dispose();
    for (const m of [this.march, this.resolve]) m?.dispose();
  }
}
