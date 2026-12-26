import * as THREE from 'three';
import { blit, gpu, passMaterial, precompile } from './gpu.ts';
import { INK } from './palette.ts';
import { MAX_PARTS } from './shapes.ts';

const rgb = (hex: number) => new THREE.Vector3((hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);

const view = {
  uCam: { value: new THREE.Vector3() },
  uKey: { value: new THREE.Vector3(0.4, 0.8, 0.45).normalize() },
  uA: { value: new THREE.Vector3() },
  uB: { value: new THREE.Vector3() },
  uCut: { value: 0 },
  uHatch: { value: 7 },
  uParts: { value: [] as THREE.Vector4[] },
};

const VERT = /* glsl */ `
out vec3 vP; out vec3 vN; out float vZ;
void place(vec3 p, vec3 n){
  vec4 q=vec4(p,1.); mat3 r=mat3(1.);
#ifdef USE_INSTANCING
  q=instanceMatrix*q; r=mat3(instanceMatrix);
#endif
  vec4 w=modelMatrix*q; vP=w.xyz; vN=mat3(modelMatrix)*r*n;
  vec4 v=viewMatrix*w; vZ=-v.z; gl_Position=projectionMatrix*v;
}`;

const shellMats = new Map<string, THREE.ShaderMaterial>();
const SHELL_TONE: Record<string, number> = { paint: 0.62, dark: 0.32, steel: 0.72, rubber: 0.2, glass: 0.95, clear: 0.95, canvas: 0.55, wood: 0.5, light: 0.9, decal: 0.7 };
export function shellMaterial(key: string): THREE.ShaderMaterial {
  let m = shellMats.get(key);
  if (!m) {
    m = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { ...view, uTone: { value: SHELL_TONE[key] ?? 0.6 } },
      vertexShader: `${VERT} void main(){ place(position,normal); }`,
      fragmentShader: /* glsl */ `
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
in vec3 vP; in vec3 vN; in float vZ;
uniform vec3 uCam,uKey,uA,uB; uniform float uCut,uTone;
void main(){
  float band=0.;
  if(uCut>.001){
    vec3 u=normalize(vP-uCam), v=uB-uA, w=uCam-uA;
    float b=dot(u,v), c=max(dot(v,v),1e-5), d=dot(u,w), e=dot(v,w), den=max(c-b*b,1e-5);
    float s=clamp((e-b*d)/den,0.,1.);
    vec3 q=uA+v*s; float t=dot(q-uCam,u);
    float r=length(uCam+u*t-q)+.05*sin(vP.x*5.+vP.y*7.)+.04*sin(vP.z*6.1-vP.y*4.);
    if(distance(vP,uCam)<t-.03){
      if(r<uCut) discard;
      band=1.-smoothstep(uCut+.05,uCut+.09,r);
    }
  }
  vec3 n=normalize(vN); float inside=0.;
  if(!gl_FrontFacing){ n=-n; inside=1.; }
  float d=dot(n,uKey)*.5+.5;
  o0=vec4(clamp(.15+d*.85,0.,1.)*(.45+.8*uTone),inside,band,1.);
  o1=vec4((viewMatrix*vec4(n,0.)).xy*.5+.5,vZ,1.);
}`,
    });
    shellMats.set(key, m);
  }
  return m;
}

export const inkMaterial = new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, side: THREE.DoubleSide, toneMapped: false,
  uniforms: { ...view, uDamaged: { value: rgb(INK.damaged) }, uDead: { value: rgb(INK.destroyed) } },
  vertexShader: `${VERT}
in vec3 tint; in float part; out vec3 vC; flat out vec4 vS;
uniform vec4 uParts[${MAX_PARTS}];
void main(){ place(position,normal); vC=tint; vS=uParts[int(part+.5)]; if(vS.w>.5) gl_Position=vec4(2.,2.,2.,1.); }`,
  fragmentShader: /* glsl */ `
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
in vec3 vP; in vec3 vN; in float vZ; in vec3 vC; flat in vec4 vS;
uniform vec3 uCam,uKey,uDamaged,uDead; uniform float uHatch;
void main(){
  vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n;
  vec3 V=normalize(uCam-vP);
  float d=dot(n,uKey)*.5+.5;
  float t=.36+.34*smoothstep(.34,.44,d)+.3*smoothstep(.64,.76,d);
  t=mix(t,d,.35);
  float dmg=vS.x, dead=smoothstep(.75,.95,dmg), hurt=smoothstep(.1,.4,dmg);
  float g=dot(vC,vec3(.3,.59,.11));
  vec3 base=mix(vC,vec3(g)*vec3(.62,.7,.76),vS.z*.75);
  base*=1.-vS.z*.35;
  base=mix(base,uDamaged*(.65+.5*g),hurt);
  base=mix(base,uDead*(.7+.45*g),dead);
  vec3 c=mix(base*vec3(.2,.24,.32),base,t);
  c+=pow(1.-abs(dot(n,V)),3.)*.16*base;
  float h=abs(fract((gl_FragCoord.x+gl_FragCoord.y)/uHatch)-.5)*2.;
  c*=1.-dead*.5*smoothstep(.62,.8,h);
  c=mix(c,vec3(1.,.93,.8),clamp(vS.y,0.,1.)*.85);
  o0=vec4(c,1.);
  o1=vec4((viewMatrix*vec4(n,0.)).xy*.5+.5,vZ,1.);
}`,
});

const COMPOSITE = /* glsl */ `
in vec2 vUv; out vec4 outC;
uniform sampler2D tI0,tI1,tS0,tS1; uniform vec2 uSize; uniform float uFine,uLine,uShell,uSheet,uVeil,uReveal,uGround,uFade,uCell,uLead,uCrease,uBias,uRim;
uniform vec3 uCam,uInk,uPaper; uniform mat4 uInv; uniform vec4 uBlob;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec4 nrm(vec4 g){ return g.a>.01?vec4(g.xyz/g.a,g.a):vec4(.5,.5,4000.,0.); }
float edge(sampler2D g, vec2 uv, float w, vec4 c, float crease, out float sil){
  float e=0., gap=0.; sil=0.;
  vec2 px=w/uSize;
  for(int i=0;i<4;i++){
    vec2 o=(i==0?vec2(1.,0.):i==1?vec2(0.,1.):i==2?vec2(.707,.707):vec2(.707,-.707))*px;
    vec4 a=nrm(texture(g,uv+o)), b=nrm(texture(g,uv-o));
    float cov=max(abs(a.a-c.a),abs(b.a-c.a));
    float z=min(c.z,min(a.z,b.z));
    float k=abs(1./a.z+1./b.z-2./c.z)*c.z*c.z;
    float dz=smoothstep(.006*z,.014*z,k)*step(.5,min(a.a,b.a));
    float dn=smoothstep(.17,.4,distance(a.xy,b.xy))*step(.5,min(a.a,b.a));
    sil=max(sil,smoothstep(.2,.7,cov)); gap=max(gap,dz);
    e=max(e,dn);
  }
  sil=max(sil,gap*mix(.72,1.,crease));
  return max(e*crease,sil);
}
void main(){
  vec2 uv=vUv, p=uv*uSize;
  vec4 s0=texture(tS0,uv), i0=texture(tI0,uv), s1=nrm(texture(tS1,uv)), i1=nrm(texture(tI1,uv));
  float silS,silI; float eS=edge(tS1,uv,uLine,s1,uCrease,silS), eI=edge(tI1,uv,uLine*.8,i1,.8,silI);
  float sweep=uv.x*.72+(1.-uv.y)*.28+(hash(floor(p/uFine/3.))-.5)*.03;
  float inkOn=smoothstep(0.,.05,uReveal*1.32-.02-sweep), washOn=smoothstep(0.,.16,uReveal*1.32-.18-sweep);
  vec2 q=(uv-.5)*vec2(uSize.x/uSize.y,1.);
  float vig=1.-smoothstep(.3,1.05,length(q*vec2(.8,1.)));
  vec4 near=uInv*vec4(uv*2.-1.,-1.,1.), far=uInv*vec4(uv*2.-1.,1.,1.);
  vec3 ro=near.xyz/near.w, rd=normalize(far.xyz/far.w-ro);
  vec3 bg=uPaper*(.72+.5*vig)+(hash(floor(p/uFine))-.5)*.012;
  float ba=max(uSheet,uVeil*smoothstep(.0,.75,vig));
  if(uGround>0.&&rd.y<-.01){
    vec3 g=ro+rd*(-ro.y/rd.y);
    float dist=length(g.xz-uBlob.xy), fade=1.-smoothstep(uCell*4.,uCell*9.,dist);
    vec2 f=abs(fract(g.xz/uCell)-.5)*uCell, fw=fwidth(g.xz)*uLine*.5;
    vec2 near2=uCell*.5-f; float minor=max(1.-smoothstep(fw.x*.6,fw.x*1.5,near2.x),1.-smoothstep(fw.y*.6,fw.y*1.5,near2.y));
    vec2 e2=abs(g.xz-uBlob.xy)/uBlob.zw; float blob=1.-smoothstep(.55,1.35,length(pow(e2,vec2(2.))));
    float lift=minor*fade*.2*uGround*inkOn;
    bg=mix(bg,uPaper*.25,blob*.75*washOn); ba=max(ba,blob*.5*uGround*washOn);
    bg=mix(bg,uInk,lift); ba=max(ba,lift);
  }
  vec3 c=bg; float a=ba;
  float hatch=smoothstep(.45,.75,abs(fract((p.x-p.y)/uCell2())-.5)*2.);
  float tone=s0.a>.01?s0.r/s0.a:0.;
  float inside=s0.a>.01?s0.g/s0.a:0., band=s0.a>.01?s0.b/s0.a:0.;
  float front=step(s1.z+uBias,i1.z+.01);
  vec3 skin=mix(uPaper*1.05,vec3(.47,.555,.6),tone*.95);
  vec3 wall=mix(uPaper*1.25,vec3(.36,.41,.43),tone*.8);
  vec3 body=mix(skin,wall,step(.5,inside));
  float sa=s0.a*washOn;
  if(front<.5){ c=mix(c,body,sa*.96); a=max(a,sa*.96); }
  float ia=i0.a*washOn;
  if(ia>.0){ c=mix(c,i0.rgb/max(i0.a,.01),ia); a=max(a,ia); }
  float il=eI*max(ia,.0);
  c=mix(c,mix(uPaper*.45,uInk,uRim*silI),il*.8*(1.-silI*.25*(1.-uRim)));
  if(front>.5){
    float open=step(.5,inside);
    float k=sa*mix(uShell,.96,open);
    c=mix(c,body,k); a=max(a,mix(k,1.,ia));
    float dash=step(.42,fract((p.x+p.y*.6)/(uLine*6.5)));
    c=mix(c,uInk,silI*i0.a*(1.-open)*dash*.42*inkOn);
  }
  c=mix(c,uInk,band*hatch*s0.a*.75*inkOn);
  float ink=eS*(front>.5?1.:1.-ia)*mix(.95,.4,step(.5,inside)*(1.-silS));
  ink*=inkOn;
  float lead=(1.-smoothstep(0.,.035,abs(uReveal*1.32-.02-sweep)))*uLead;
  ink=clamp(ink+lead*eS,0.,1.);
  c=mix(c,uInk,ink); a=max(a,ink);
  a*=uFade;
  outC=vec4(c*a,a);
}`.replace('uCell2()', '(uLine*4.6)');

const SHRINK = /* glsl */ `
in vec2 vUv; out vec4 outC; uniform sampler2D tMap; uniform vec2 uSize;
void main(){
  vec4 s=vec4(0.);
  for(int y=0;y<4;y++) for(int x=0;x<4;x++) s+=texture(tMap,vUv+(vec2(x,y)-1.5)*.25/uSize);
  outC=s/16.;
}`;
const OVER = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, transparent: true } as const;

export interface DraftOptions {
  shell: number;
  sheet: number;
  veil: number;
  ground: number;
  reveal: number;
  fade: number;
  cut: number;
  a: THREE.Vector3;
  b: THREE.Vector3;
  blob: THREE.Vector4;
  cell: number;
  line: number;
  crease: number;
  bias: number;
  rim: number;
}
export const DRAFT_DEFAULTS: DraftOptions = {
  shell: 0.6, sheet: 0, veil: 0.4, ground: 1, reveal: 1, fade: 1, cut: 0, a: new THREE.Vector3(), b: new THREE.Vector3(), blob: new THREE.Vector4(0, 0, 2, 4), cell: 1, line: 1.4, crease: 0.62, bias: 0, rim: 0,
};
export interface Draftable { readonly shell: THREE.Scene; readonly inner: THREE.Scene; readonly parts: THREE.Vector4[]; }

const target = () => {
  const t = new THREE.WebGLRenderTarget(4, 4, { count: 2, samples: 4, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  t.textures[1].type = THREE.HalfFloatType;
  return t;
};

export class Drafting {
  private readonly inner = target();
  private readonly outer = target();
  private readonly sheet = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  private readonly mat: THREE.ShaderMaterial;
  private readonly shrink: THREE.ShaderMaterial;
  private w = 4;
  private h = 4;
  private fine = 1;
  constructor() {
    const [i0, i1] = this.inner.textures, [s0, s1] = this.outer.textures;
    this.mat = passMaterial(COMPOSITE, {
      tI0: { value: i0 }, tI1: { value: i1 }, tS0: { value: s0 }, tS1: { value: s1 }, uSize: { value: new THREE.Vector2() },
      uFine: { value: 1 }, uLine: { value: 1 }, uShell: { value: 0 }, uSheet: { value: 0 }, uVeil: { value: 0 }, uReveal: { value: 1 }, uGround: { value: 1 }, uFade: { value: 1 }, uCell: { value: 1 }, uLead: { value: 0 }, uCrease: { value: 1 }, uBias: { value: 0 }, uRim: { value: 0 },
      uCam: view.uCam, uInk: { value: rgb(INK.line) }, uPaper: { value: rgb(INK.paper) }, uInv: { value: new THREE.Matrix4() }, uBlob: { value: new THREE.Vector4() },
    }, OVER);
    this.shrink = passMaterial(SHRINK, { tMap: { value: this.sheet.texture }, uSize: { value: new THREE.Vector2() } }, OVER);
  }
  setSize(w: number, h: number, fine = 1) {
    if (w === this.w && h === this.h && fine === this.fine) return;
    this.w = w; this.h = h; this.fine = fine;
    const samples = fine > 1 ? 0 : 4;
    for (const t of [this.inner, this.outer]) {
      if (t.samples !== samples) { t.samples = samples; t.dispose(); }
      t.setSize(w * fine, h * fine);
    }
    if (fine > 1) this.sheet.setSize(w * fine, h * fine); else this.sheet.setSize(4, 4);
  }
  ready(s: Draftable, camera: THREE.Camera, top: THREE.Scene | null = null): Promise<unknown> {
    return Promise.all([...(top ? [precompile(top, this.sheet, camera), precompile([this.mat], this.sheet)] : []), precompile(s.inner, this.inner, camera), precompile(s.shell, this.outer, camera), precompile([this.mat, this.shrink], null)]);
  }
  render(s: Draftable, camera: THREE.PerspectiveCamera, o: DraftOptions, out: THREE.WebGLRenderTarget | null = null, top: THREE.Scene | null = null) {
    const r = gpu(), u = this.mat.uniforms, { w, h, fine } = this, line = o.line * fine;
    camera.updateMatrixWorld();
    view.uCam.value.setFromMatrixPosition(camera.matrixWorld);
    view.uKey.value.set(-0.35, 0.72, 0.6).transformDirection(camera.matrixWorld);
    view.uA.value.copy(o.a);
    view.uB.value.copy(o.b);
    view.uCut.value = o.cut;
    view.uHatch.value = line * 4.6;
    view.uParts.value = s.parts;
    for (const [t, scene] of [[this.inner, s.inner], [this.outer, s.shell]] as const) {
      r.setRenderTarget(t);
      r.clear(true, true, false);
      r.render(scene, camera);
    }
    u.uSize.value.set(w * fine, h * fine);
    u.uFine.value = fine; u.uLine.value = line; u.uCrease.value = o.crease; u.uShell.value = o.shell; u.uSheet.value = o.sheet; u.uVeil.value = o.veil; u.uReveal.value = o.reveal;
    u.uBias.value = o.bias; u.uRim.value = o.rim; u.uGround.value = o.ground; u.uFade.value = o.fade; u.uCell.value = o.cell; u.uLead.value = o.reveal < 1 ? 1 : 0;
    u.uBlob.value.copy(o.blob);
    u.uInv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    const page = fine > 1 ? this.sheet : out;
    if (fine > 1) { r.setRenderTarget(page); r.clear(true, false, false); }
    blit(this.mat, page, w, h);
    if (top) r.render(top, camera);
    if (fine === 1) return;
    this.shrink.uniforms.uSize.value.set(w, h);
    blit(this.shrink, out, w, h);
  }
  dispose() { for (const x of [this.inner, this.outer, this.sheet, this.mat, this.shrink]) x.dispose(); }
}
