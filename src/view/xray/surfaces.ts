import * as THREE from 'three';
import { blit, passMaterial } from './gpu.ts';

export const K = { paint: 0, steel: 1, plaster: 2, sheet: 3, brick: 4, wood: 5, rubber: 6, brass: 7, cloth: 8, gloss: 9, enamel: 10 } as const;

const TILE = /* glsl */ `
in vec2 vUv; out vec4 o;
float h(vec2 p,float n){ p=mod(p,n); vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p,float n){ vec2 i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h(i,n),h(i+vec2(1,0),n),f.x),mix(h(i+vec2(0,1),n),h(i+1.,n),f.x),f.y); }
float fbm(vec2 u,float n,int k){ float s=0., a=.5, w=0.; for(int i=0;i<k;i++){ s+=a*vn(u*n,n); w+=a; a*=.52; n*=2.; } return s/w; }
void main(){
  float r=fbm(vUv,4.,7), g=fbm(vUv+.37,16.,5), b=h(floor(vUv*1024.),1024.);
  vec2 w=vUv+.05*vec2(fbm(vUv+.1,6.,4),fbm(vUv+.6,6.,4));
  float c=1.-abs(fbm(w,5.,6)*2.-1.);
  o=vec4(clamp((r-.5)*1.9+.5,0.,1.),clamp((g-.5)*1.8+.5,0.,1.),b,pow(c,14.));
}`;
export function bakeNoise(): THREE.WebGLRenderTarget {
  const t = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 });
  const m = passMaterial(TILE, {});
  blit(m, t);
  m.dispose();
  return t;
}

const BUMP = /* glsl */ `
vec3 bumped(vec3 n, vec3 p, float h){ vec3 sx=dFdx(p), sy=dFdy(p), r1=cross(sy,n), r2=cross(n,sx); float det=dot(sx,r1); vec3 v=abs(det)*n-sign(det)*(dFdx(h)*r1+dFdy(h)*r2); return dot(v,v)>1e-24?normalize(v):n; }`;

export function hallMaterial(noise: THREE.Texture): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial();
  m.customProgramCacheKey = () => 'hall-1';
  m.onBeforeCompile = (s) => {
    s.uniforms.tNoise = { value: noise };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 tint; attribute float part; varying vec3 vT,vW,vWN; flat varying float vK;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvT=pow(tint,vec3(2.2)); vK=part; vW=(modelMatrix*vec4(position,1.)).xyz; vWN=mat3(modelMatrix)*normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D tNoise; varying vec3 vT,vW,vWN; flat varying float vK;${BUMP}`)
      .replace('#include <color_fragment>', `
int k=int(vK+.5); vec3 an=abs(vWN); bool flatUp=an.y>max(an.x,an.z);
vec2 q=flatUp?vW.xz:an.x>an.z?vW.zy:vW.xy;
vec2 gx=dFdx(q), gy=dFdy(q); if(length(gx)+length(gy)>.6){ gx=vec2(.02,0.); gy=vec2(0.,.02); }
vec4 n1=textureGrad(tNoise,q*.093,gx*.093,gy*.093), n2=textureGrad(tNoise,q*.41+.3,gx*.41,gy*.41), n3=textureGrad(tNoise,q*1.7+.1,gx*1.7,gy*1.7);
float px=length(gx)+length(gy), rgh=.6, met=0., hgt=0.; vec3 c=vT;
float low=smoothstep(1.1,0.,vW.y+(n2.r-.5)*.5);
float run=flatUp?.5:textureGrad(tNoise,vec2(q.x*.55,q.y*.028),vec2(gx.x*.55,gx.y*.028),vec2(gy.x*.55,gy.y*.028)).r;
if(k==0){ c*=.8+.34*n1.r; float ch=smoothstep(.72,.76,n3.g*.6+n2.r*.45); c=mix(c,vec3(.075,.05,.036),ch*.75); rgh=.42+.3*n2.r+.2*ch; met=.06; }
else if(k==1){ c*=.66+.6*n2.r; float ru=smoothstep(.6,.78,n2.g*.6+n1.r*.5); c=mix(c,vec3(.1,.047,.024),ru*.55); rgh=.3+.28*n1.r+ru*.35; met=.9-.6*ru; }
else if(k==2){ c*=.76+.4*n1.r; c*=.93+.14*n3.g; c*=1.-.4*smoothstep(.55,.85,run)*n1.r; rgh=.92; hgt=.003*n3.r; }
else if(k==3){ float a=flatUp?q.y:q.x, f=1.-smoothstep(.03,.09,px); hgt=.013*sin(a*31.4159)*f; c*=.86+.14*sin(a*31.4159)*f; c*=.72+.5*n1.r; float ru=smoothstep(.64,.86,run*.5+n2.r*.3+textureGrad(tNoise,q*.031+.4,gx*.031,gy*.031).r*.3); c=mix(c,vec3(.13,.062,.034),ru*.45); rgh=.55+.3*ru; met=.35; }
else if(k==4){
  vec2 b=q/vec2(.25,.078); float row=floor(b.y); b.x+=.5*mod(row,2.); vec2 e=abs(fract(b)-.5)*vec2(.25,.078)*2., id=floor(b);
  float f=1.-smoothstep(.012,.04,px), mo=max(smoothstep(.222,.242,e.x),smoothstep(.052,.07,e.y))*f, r=fract(sin(dot(id,vec2(12.98,78.23)))*4375.5);
  bool dado=vW.y<1.42; c=dado?vec3(.047,.077,.068):vT; if(vW.y>1.38&&vW.y<1.44) c=vec3(.02,.024,.024);
  c*=.8+.36*n1.r; c*=1.-.1*r*f; c*=1.-.42*mo; c*=1.-.55*smoothstep(.5,.82,run)*(.35+n1.r);
  float bare=smoothstep(.775,.8,n2.g*.42+n1.g*.36+n2.r*.26); c=mix(c,vec3(.2,.078,.045)*(.7+.6*r),bare*(dado?.5:.85)); hgt=-.005*mo*f+.0012*n3.r; rgh=dado?.5:.86; }
else if(k==5){ float gr=textureGrad(tNoise,vec2(q.x*.12,q.y*2.6),vec2(gx.x*.12,gx.y*2.6),vec2(gy.x*.12,gy.y*2.6)).r; c*=.62+.7*gr; c*=.85+.3*n1.r; rgh=.78; hgt=.0012*gr; }
else if(k==6){ c*=.7+.6*n2.r; rgh=.86; }
else if(k==7){ c*=.8+.35*n2.r; rgh=.2+.22*n2.r; met=1.; }
else if(k==8){ c*=.75+.5*n2.r; rgh=.97; hgt=.002*n3.r; }
else if(k==10){ c*=.86+.24*n2.r; rgh=.34+.2*n2.r; met=.08; }
else { c*=.9+.2*n2.r; rgh=.12+.15*n2.r; }
if(k!=9&&k!=7&&k!=10) c=mix(c,vec3(.115,.098,.078),low*.45*float(k!=4)+(flatUp?.3*smoothstep(.35,.7,n1.r):0.)*float(k!=3));
diffuseColor.rgb=c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(rgh,.06,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=met;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(hgt!=0.) normal=bumped(normal,-vViewPosition,hgt);');
  };
  return m;
}

export interface FloorPlan {
  bay: THREE.Vector2;
  blob: THREE.Vector4;
  marks: THREE.Vector3;
  hall: THREE.Vector2;
  mirror: number;
}
export function floorMaterial(noise: THREE.Texture, mirror: { tMirror: THREE.IUniform; uMirrorMat: THREE.IUniform }, plan: FloorPlan): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial();
  const u = { tNoise: { value: noise }, ...mirror, uBay: { value: plan.bay }, uBlob: { value: plan.blob }, uMarks: { value: plan.marks }, uHall: { value: plan.hall }, uMirror: { value: plan.mirror } };
  m.userData.uniforms = u;
  m.customProgramCacheKey = () => 'hall-floor-1';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D tNoise,tMirror; uniform mat4 uMirrorMat; uniform vec2 uBay,uHall; uniform vec4 uBlob; uniform vec3 uMarks; uniform float uMirror; varying vec3 vW;${BUMP}
float band(float d,float w,float a){ return 1.-smoothstep(w-a,w+a,abs(d)); }
float ptr(vec2 p,float g,float w,float seed,float a){
  float bend=sin(p.y*.11+seed)*.6*seed+(p.y>uBay.y?0.:0.), x=p.x-bend;
  float t=max(band(x-g,w*.5,a+.015),band(x+g,w*.5,a+.015));
  float cl=uMarks.z>.5?smoothstep(.25,.4,abs(fract(p.y/.155)-.5)*2.):.55+.45*smoothstep(.3,.6,abs(fract((x-g)/.055+.3*sin(p.y*40.))-.5)*2.);
  return t*mix(1.,cl,1.-smoothstep(.02,.06,a));
}`)
      .replace('#include <color_fragment>', `
vec2 p=vW.xz; float fw=length(fwidth(p));
vec4 n0=texture2D(tNoise,p*.021+.13), n1=texture2D(tNoise,p*.083), n2=texture2D(tNoise,p*.37+.2), n3=texture2D(tNoise,p*1.6);
vec2 sc=(p+2.)/4., id=floor(sc), ed=(.5-abs(fract(sc)-.5))*4.; float jd=min(ed.x,ed.y);
float joint=1.-smoothstep(.007,.013+fw*.7,jd), rim=1.-smoothstep(.0,.16,jd+(n2.r-.5)*.12);
float tone=fract(sin(dot(id,vec2(127.1,311.7)))*43758.5);
vec3 c=mix(vec3(.165,.157,.143),vec3(.27,.258,.235),n1.r)*(.88+.2*tone)*(.86+.28*n2.g)*(.95+.1*n3.b);
c=mix(c,c*vec3(.72,.69,.64),smoothstep(.42,.72,n0.r));
float gloss=.3+.36*smoothstep(.2,.85,n1.r*.45+n2.r*.35+n2.g*.2);
float crack=smoothstep(.45,.9,texture2D(tNoise,p*.05+.61).a)*smoothstep(.45,.62,n0.g);
float oil=smoothstep(.6,.69,texture2D(tNoise,p*.13+.71).r*.72+n2.r*.3)*(.35+.65*(1.-smoothstep(.4,1.6,length(p/uBay))));
c*=1.-.62*oil; gloss=mix(gloss,.9,oil*.7);
vec2 lane=vec2(p.x,p.y-uBay.y*.3);
float wear=smoothstep(.2,.62,n2.r*.6+n1.g*.45), tr=ptr(p,uMarks.x,uMarks.y,0.,fw)*wear*.62;
tr=max(tr,ptr(p+vec2(.35,3.),uMarks.x,uMarks.y,1.3,fw)*wear*.4*smoothstep(-uBay.y,uBay.y*1.2,p.y));
tr=max(tr,ptr(p-vec2(.9,1.),uMarks.x*.86,uMarks.y*.7,-2.1,fw)*wear*.3*smoothstep(uBay.y*.3,uBay.y*1.4,p.y));
tr*=smoothstep(-uBay.y*1.1,-uBay.y*.7,p.y);
c=mix(c,vec3(.026,.024,.022),tr); gloss*=1.-tr*.5;
vec2 a=abs(p); float bx=max(a.x-uBay.x,a.y-uBay.y), aa=fw*.7+.002;
float keep=smoothstep(.3,.42,n2.r*.62+n3.g*.42)*(1.-tr*.8);
float ln=band(bx,.055,aa);
vec3 yel=vec3(.46,.31,.035), wht=vec3(.5,.49,.45);
c=mix(c,yel*(.7+.5*n2.g),ln*keep*.92);
float walk=max(band(a.x-(uHall.x-3.1),.05,aa),band(a.x-(uHall.x-1.9),.05,aa)*0.);
c=mix(c,wht*(.7+.5*n2.g),walk*keep*.75);
float hz=(1.-smoothstep(.34,.34+aa,abs(p.y-(uHall.y-1.7))))*step(a.x,uHall.x-3.4), st=smoothstep(-aa*2.,aa*2.,abs(fract((p.x+p.y)/.72)-.5)*.72-.18);
c=mix(c,mix(vec3(.02),yel,st)*(.7+.5*n2.g),hz*keep*.9);
joint*=clamp(.022/max(fw,.001),0.,1.); c*=1.-.72*joint; c*=1.-.28*rim*n2.r; c=mix(c,vec3(.035,.032,.03),crack*.6);
gloss*=1.-.8*joint;
float wall=min(uHall.x-a.x,uHall.y-a.y); c*=.62+.38*smoothstep(0.,1.3,wall+n2.r*.5);
float edge=length(max(abs(p)-uBlob.xy+uBlob.w,0.)), occl=1.-uBlob.z*(1.-smoothstep(0.,uBlob.w*2.2,edge));
float rgh=mix(.62,.2,gloss);
diffuseColor.rgb=c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rgh;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=0.;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=bumped(normal,-vViewPosition,(.0011*n2.r+.0004*n3.r*(1.-smoothstep(.01,.04,fw)))*(1.2-gloss)-.004*joint);')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=occl*occl; reflectedLight.indirectSpecular*=.12*occl;')
      .replace('#include <opaque_fragment>', `
if(uMirror>0.){
  vec4 mp=uMirrorMat*vec4(vW,1.); vec2 mu=mp.xy/mp.w+(vec2(n2.r,n2.g)-.5)*.006*vec2(.6,1.8)+(vec2(n3.r,n3.g)-.5)*.004;
  float lod=mix(5.,1.3,gloss)+.35; vec2 sp=vec2(exp2(lod))/vec2(textureSize(tMirror,0))*.75;
  vec3 mr=textureLod(tMirror,mu,lod).rgb*.4;
  mr+=(textureLod(tMirror,mu+vec2(sp.x,sp.y*1.7),lod).rgb+textureLod(tMirror,mu+vec2(-sp.x,sp.y*1.7),lod).rgb+textureLod(tMirror,mu+vec2(sp.x,-sp.y*1.7),lod).rgb+textureLod(tMirror,mu-vec2(sp.x,sp.y*1.7),lod).rgb)*.15;
  float nv=clamp(dot(normalize(vViewPosition),normalize(nonPerturbedNormal)),0.,1.), fr=.03+.62*pow(1.-nv,4.);
  outgoingLight+=min(mr,vec3(9.))*fr*mix(.3,1.,gloss)*(1.-.8*tr)*(1.-joint)*uMirror;
}
#include <opaque_fragment>`);
  };
  return m;
}

export function daylightMaterial(noise: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, toneMapped: false, uniforms: { tNoise: { value: noise } },
    vertexShader: 'in vec3 tint; in float part; out vec3 vT,vW,vN; out float vB; void main(){ vT=pow(tint,vec3(2.2)); vB=part; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normal; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: /* glsl */ `
in vec3 vT,vW,vN; in float vB; out vec4 o; uniform sampler2D tNoise;
void main(){
  vec3 a=abs(vN); vec2 q=a.y>max(a.x,a.z)?vW.xz:a.x>a.z?vW.zy:vW.xy; vec3 c=vT*abs(vB);
  if(vB<0.){
    float y=vW.y+.25*texture(tNoise,vec2(vW.x*.013,.2)).r, tree=1.6+2.4*texture(tNoise,vec2(vW.x*.03,.5)).r+.7*texture(tNoise,vec2(vW.x*.21,.1)).g;
    vec3 sky=mix(vec3(1.,.93,.82),vec3(.55,.72,1.),smoothstep(1.,14.,y))*abs(vB), wood=mix(vec3(.42,.46,.4),vec3(.3,.34,.27),texture(tNoise,vW.xy*.1).r)*abs(vB)*.5;
    c=y<.9?vec3(.62,.58,.5)*abs(vB)*.7*(.8+.4*texture(tNoise,vec2(vW.x*.05,y*.9)).r):mix(wood,sky,smoothstep(tree-.15,tree+.15,y));
  } else {
    vec2 id=floor(q/vec2(.58,.6)); float r=fract(sin(dot(id,vec2(41.3,289.1)))*4758.5);
    c*=.72+.4*texture(tNoise,q*.07).r; c*=r>.95?1.2:r<.04?.45:.9+.16*r;
    if(a.y<.5){ float t=2.6+vW.y*.0+3.4*texture(tNoise,vec2((vW.x+vW.z)*.021,.31)).r+.8*texture(tNoise,vec2((vW.x+vW.z)*.16,vW.y*.05)).g; c*=mix(vec3(.44,.5,.42),vec3(1.),smoothstep(t-.7,t+.9,vW.y)); }
  }
  o=vec4(c,1.);
}` });
}

export function moteMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { uTime: { value: 0 }, uPx: { value: 1 }, uBox: { value: new THREE.Vector3(20, 7, 20) }, tSun: { value: null }, uSunMat: { value: new THREE.Matrix4() }, uSun: { value: new THREE.Vector3(1, 1, 1) } },
    vertexShader: /* glsl */ `
#include <common>
#include <packing>
uniform float uTime,uPx; uniform vec3 uBox; uniform sampler2D tSun; uniform mat4 uSunMat; out float vA;
void main(){
  vec3 s=position, p=s*uBox; float t=uTime;
  p+=vec3(sin(t*.11+s.y*40.),sin(t*.07+s.x*31.)*.6-mod(t*.012+s.z,1.)*.4,cos(t*.09+s.z*37.))*.5;
  vec4 q=uSunMat*vec4(p,1.); vec3 c=q.xyz/q.w;
  float lit=c.z-.001<unpackRGBAToDepth(textureLod(tSun,c.xy,0.))?1.:0.;
  vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v;
  float d=-v.z, tw=.5+.5*sin(t*(.5+fract(s.x*91.))+s.y*200.);
  gl_PointSize=clamp(uPx*.006/max(d,.4),1.,uPx*.006); vA=lit*tw*clamp(uPx*.006/max(d,.4),0.,1.)*smoothstep(1.2,2.6,d);
}`,
    fragmentShader: 'in float vA; out vec4 o; uniform vec3 uSun; void main(){ float r=length(gl_PointCoord-.5)*2.; o=vec4(uSun*vA*exp(-r*r*3.)*.09,1.); }',
  });
}
