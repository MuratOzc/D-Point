import * as THREE from 'three';
import type { GameMap } from '../../world/map.ts';
import type { Quality } from '../gpu/quality.ts';
import { air } from '../env/air.ts';
import { FIRE_RAMP, FX_PARS, HAZE, mainView, rand, srand, type FxUniforms } from './common.ts';
import type { Distort } from './distort.ts';
import type { FlashLights } from './lights.ts';
import { FULL_VERT, LowRes, fullTriangle } from './lowres.ts';
import { nukeAt } from '../../battle/explosions.ts';
import type { Sprites } from './sprites.ts';

const LAND_M = 9000, LAND_N = 96, FLOOR_M = -160, CHAR_M = 820, COLS = 8, LIFE_S = 480;
const FIELD = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uNoise; uniform sampler2D uLand; uniform float uT; uniform vec4 uShape,uStem,uLife; uniform vec3 uCond; uniform vec2 uBox;
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float land(vec2 p){return textureLod(uLand,p*${(1 / LAND_M).toFixed(8)}+.5,0.).r;}
float capD,stemD,core,lowD;
// Turns the noise grid out of sight; three steps along x stay a whole number of periods, which closes the ring in capN.
const mat3 TILT=mat3(1.,2.,2.,2.,1.,-2.,2.,-2.,1.)/3.;
vec3 lean(vec3 p){float h=clamp(p.y/max(uShape.x,1.),0.,1.4);return vec3(p.x-uLife.y*h*h,p.y,p.z-uLife.z*h*h);}
void shape(vec3 p){
  float H=uShape.x,R=uShape.y,r=uShape.z,l=length(p.xz); vec2 q=vec2(l-R,p.y-H);
  float tor=length(q*vec2(1.,1.1))-r;
  vec3 e=vec3(p.x,p.y-H-r*.1,p.z)/vec3(R+r*.62,r*1.04,R+r*.62);
  float dome=max((length(e)-1.)*r,(H-r*.35)-p.y);
  capD=smin(tor,dome,r*.4); core=length(q)/r;
  float h=clamp(p.y/max(H,1.),0.,1.2); vec2 b=(vec2(textureLod(uNoise,vec3(.17,p.y*.00016-uT*.004,.4),0.).r,textureLod(uNoise,vec3(.63,p.y*.00016-uT*.004,.8),0.).r)-.5)*uStem.x*3.2*h*(1.-h*.7);
  stemD=max(length(p.xz-b)-uStem.x*(1.+1.5*exp(-h*9.)+.8*smoothstep(.45,1.,h)),p.y-min(H,uStem.w));
  float x=l/(uStem.y*(.78+.5*textureLod(uNoise,vec3(p.xz/max(l,1.)*.31,.55),0.).r)); lowD=max(p.y-(p.y<900.?land(p.xz):0.)-uStem.z*((.34+.4*x*x)*sqrt(max(1.02-x*x*x*x,0.))+1.8*exp(-x*8.)),(x-1.)*uStem.y*.5);
}
float nz(vec3 c,int o,out float raw){
  c=TILT*c;
  float n=textureLod(uNoise,c,0.).g; raw=n;
  if(o>0){n=n*.68+textureLod(uNoise,c*2.+.31,0.).b*.32+.01;}
  if(o>1){n+=(textureLod(uNoise,c*5.+.7,0.).b-.42)*.22+(textureLod(uNoise,c*13.,0.).b-.42)*.1;}
  return n;
}
float capN(vec3 p,int o,out float raw){
  float H=uShape.x,R=uShape.y,r=uShape.z,l=length(p.xz),w=smoothstep(.12,.5,l/max(R+r*.4,1.)),n0=0.,n1=0.,r0=0.,r1=0.;
  if(w>.01){vec2 q=vec2(l-R,p.y-H); float c=cos(uShape.w),s=sin(uShape.w); n1=nz(vec3(atan(p.z,p.x)*.477465,vec2(c*q.x-s*q.y,s*q.x+c*q.y)/(r*3.1)),o,r1);}
  if(w<.99)n0=nz(vec3(p.x,p.y-H-uT*9.,p.z)/(r*3.1),o,r0);
  raw=mix(r0,r1,w); return mix(n0,n1,w);
}
float stemN(vec3 p,int o,out float raw){
  float a=p.y*.0011-uT*.04,c=cos(a),s=sin(a);
  return nz(vec3((c*p.x-s*p.z)/(uStem.x*5.2),(p.y-uT*46.*exp(-uT*.02))/(uStem.x*11.),(s*p.x+c*p.z)/(uStem.x*5.2)),o,raw);
}
float lowN(vec3 p,int o,out float raw){
  float l=length(p.xz); vec2 d=p.xz/max(l,1.); vec3 c=vec3(p.xz-d*uT*9.,p.y*1.6-uT*5.)/(uStem.z*9.);
  float n=textureLod(uNoise,c,0.).r; raw=n;
  if(o>0)n=n*.55+textureLod(uNoise,c*2.3+.4,0.).g*.3+textureLod(uNoise,vec3(d*1.4,l/(uStem.z*30.)-uT*.01),0.).b*.17;
  if(o>1)n+=(textureLod(uNoise,c*6.+.2,0.).b-.42)*.34+(textureLod(uNoise,c*17.+.6,0.).b-.42)*.16;
  return n;
}
/** Extinction per metre; the parts blend by how near each is. */
float dens(vec3 p,int o,out float raw,out float cap){
  shape(p); float r=uShape.z,k=smoothstep(-.12*r,.12*r,min(stemD,lowD)-capD),d=0.,n,q; raw=.5; cap=k;
  if(min(capD,min(stemD,lowD))>r*.5)return 0.;
  if(k>.01&&capD<r*.5){n=capN(p,o,q)+(textureLod(uNoise,TILT*p/(r*9.)+.13,0.).r-.5)*.5;d=k*clamp((-capD/r+(n-.52)*1.05-uLife.x*.9)*9.,0.,1.)/(r*.05);raw=q;}
  if(k<.99&&stemD<uStem.x*1.2){n=stemN(p,o,q);d+=(1.-k)*clamp((-stemD/uStem.x*.75+(n-.5)*2.5-uLife.x*1.4)*3.4,0.,1.)*uCond.z/(uStem.x*.17);if(k<.5)raw=mix(q,n,.6);}
  if(k<.99&&lowD<uStem.z*1.2){n=lowN(p,o,q);d+=(1.-k)*clamp((-lowD/uStem.z+.1+(n-.5)*2.7-uLife.x*1.5)*2.2,0.,1.)*uCond.z/(uStem.z*mix(.4,1.4,smoothstep(20.,140.,uT)));if(k<.5&&stemD>lowD)raw=mix(q,n,.75);}
  return d;
}`;
const LIGHT = /* glsl */ `
uniform vec3 uSunDir; uniform vec3 uGrid; varying vec2 vUv;
${FIELD}
void main(){
  vec2 cols=vec2(${COLS}.,uGrid.y/${COLS}.),c=vUv*cols,i=floor(c); float k=i.y*${COLS}.+i.x,q,cap;
  vec3 p=vec3((fract(c).x*2.-1.)*uBox.x,mix((${FLOOR_M}.),uBox.y,(k+.5)/uGrid.y),(fract(c).y*2.-1.)*uBox.x);
  float r=uShape.z,tau=0.,s=r*.16,at=0.;
  for(int j=0;j<11;j++){tau+=dens(p+uSunDir*(at+s*.5),0,q,cap)*s;at+=s;s*=1.28;}
  float sky=0.;
  for(int d=0;d<4;d++){
    float a=float(d)*2.094+.4,e=0.; vec3 v=d==3?vec3(0.,1.,0.):vec3(cos(a)*.8,.6,sin(a)*.8);
    for(int j=0;j<4;j++){float f=r*(.14+.3*float(j)*(1.+.35*float(j)));e+=dens(p+v*f,0,q,cap)*r*(.2+.3*float(j));}
    sky+=exp(-e*.12)*.7+.3*exp(-e*.03);
  }
  gl_FragColor=vec4(exp(-tau*.42)*.8+exp(-tau*.08)*.2,sky*.25,0.,1.);
}`;
const MARCH = /* glsl */ `
${FX_PARS}${FIRE_RAMP}${HAZE}
vec4 hazed(vec4 c,vec3 rel){vec3 T,I;haze(rel,T,I);return vec4(c.rgb*T+I*c.a,c.a);}
varying vec2 vUv; uniform vec3 uO,uGrid; uniform mat4 uCamW; uniform vec2 uTan; uniform vec3 uHeat,uShock; uniform sampler2D uLit;
${FIELD}
vec2 litSlice(vec2 q,float k){vec2 g=vec2(${COLS}.,uGrid.y/${COLS}.);return textureLod(uLit,(vec2(mod(k,${COLS}.),floor(k/${COLS}.))+clamp(q,.5/uGrid.x,1.-.5/uGrid.x))/g,0.).rg;}
vec2 lit(vec3 p){
  vec2 q=p.xz/uBox.x*.5+.5; float k=(p.y-(${FLOOR_M}.))/(uBox.y-(${FLOOR_M}.))*uGrid.y-.5;
  if(k>uGrid.y||max(abs(q.x-.5),abs(q.y-.5))>.5)return vec2(1.);
  k=clamp(k,0.,uGrid.y-1.001); return mix(litSlice(q,floor(k)),litSlice(q,floor(k)+1.),fract(k));
}
vec4 acc=vec4(0.); float mean=0.,mw=0.;
void put(vec4 g,float h){float m=mw>0.?mean/mw:1e9; if(h<m)acc=g+acc*(1.-g.a); else acc+=g*(1.-acc.a);}
void main(){
  vec3 rd=normalize(mat3(uCamW)*vec3((vUv*2.-1.)*uTan,-1.)), ro=cameraPosition-uO;
  vec3 fwd=-uCamW[2].xyz; float cosv=dot(rd,fwd);
  ivec2 fp=ivec2(vUv*uRes); float z=texelFetch(uDepth,fp,0).r, sceneT=uDepthOn>.5?hdEyeZ(z,uLens)/cosv:1e6; if(hdSky(z,uLens))sceneT=1e6;
  float H=uShape.x,r=uShape.z,rad=max(uShape.y+r*1.6,uStem.y*1.08)+length(uLife.yz)*1.3,top=H+r*1.6,T=1.;
  float a=dot(rd.xz,rd.xz),b=dot(ro.xz,rd.xz),c=dot(ro.xz,ro.xz)-rad*rad,disc=b*b-a*c,t0=1e9,t1=-1.;
  if(disc>0.){float s=sqrt(disc);t0=(-b-s)/a;t1=(-b+s)/a;float y0=((${FLOOR_M}.)-ro.y)/rd.y,y1=(top-ro.y)/rd.y;t0=max(max(t0,min(y0,y1)),0.);t1=min(min(t1,max(y0,y1)),sceneT);}
  float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),ds=r*.05,t=t0+jit*ds,st=0.,fine=0.,young=exp(-uT/16.);
  float veil=smoothstep(11.,17.,uT)*smoothstep(52.,30.,uT),bell=smoothstep(9.,15.,uT)*smoothstep(60.,34.,uT);
  vec3 white=uSunCol*.62+uSky*.85,sky=mix(vec3(dot(uSky,vec3(.3,.55,.15))),uSky,.5);
  if(t1>t0)for(int i=0;i<STEPS;i++){
    if(t>t1||T<.015)break;
    vec3 p=lean(ro+rd*t); float raw,k,d=dens(p,1,raw,k),env=min(capD,min(stemD,lowD)),cD=capD,sD=stemD,lD=lowD,co=core,mist=0.;
    if(veil>0.&&p.y>H){vec3 v=TILT*vec3(p.x,p.y*.57-uT*.048*r,p.z)/(r*4.);float w=textureLod(uNoise,v,0.).r*.66+textureLod(uNoise,v*2.7+.37,0.).r*.34;mist+=veil*.26*smoothstep(.02,.16,cD/r)*smoothstep(.36,.2,cD/r+(w-.5)*.5)*smoothstep(.45,.95,(p.y-H)/r)*smoothstep(.42,.66,w);};
    if(bell>0.&&p.y<H){
      float u=textureLod(uNoise,TILT*vec3(p.x,p.y*1.5+uT*.06*r,p.z)/(r*3.),0.).r,q=clamp((H-r*(.2+u*.7)-p.y)/(r*1.25),0.,1.),w=abs(length(p.xz)-uStem.x*(1.5+3.1*q*q))-uStem.x*.16;
      if(q>0.&&q<1.){env=min(env,w);mist+=bell*.34*smoothstep(uStem.x*.22,-uStem.x*.1,w)*smoothstep(0.,.2,q)*smoothstep(1.,.75,q)*smoothstep(.42,.64,u);}
    }
    if(d<=0.&&mist<=.002){if(fine>0.){fine-=st;t+=st;}else{st=0.;t+=max(env*.62-r*.12,ds*.8);}continue;}
    if(st==0.){st=ds*.3;fine=ds*.8;t-=ds*.8*jit;continue;}
    fine=0.;
    if(d>0.)d=dens(p,2,raw,k);
    if(mist>.002){float al=1.-exp(-mist*st/(r*.12)); acc.rgb+=T*al*white; acc.a+=T*al; mean+=T*al*t; mw+=T*al; T*=1.-al;}
    if(d>0.){
      float al=1.-exp(-d*st),q,kk,ls=mix(uStem.x*.8,r,k);
      float near=dens(p+uSunDir*ls*.06,1,q,kk)*ls*.07+dens(p+uSunDir*ls*.19,0,q,kk)*ls*.14; vec2 L=lit(p+uSunDir*ls*.34),S=lit(p+vec3(0.,ls*.12,0.));
      float sun=(exp(-near*.75)*.82+exp(-near*.12)*.18)*L.x, hgt=clamp((p.y-H)/r*.5+.5,0.,1.),ao=smoothstep(-.34,.14,(raw-.5)+cD/r*.25*k);
      vec3 crust=mix(vec3(.4,.37,.34),vec3(.17,.105,.07),clamp(young*2.6-.35,0.,1.)*mix(1.,.35,smoothstep(.45,.62,raw)));
      vec3 alb=mix(mix(vec3(.34,.275,.21),vec3(.42,.375,.325),smoothstep(0.,.8,p.y/H)),crust,k);
      vec3 amb=sky*(.14+.9*S.y)*mix(.3,1.,ao)+uGround*(1.-hgt)*(.25+.35*S.y);
      float phase=1.+.8*pow(max(dot(rd,uSunDir),0.),6.); sun*=.72+.55*smoothstep(-.2,.3,raw-.42);
      vec3 li=alb*(uSunCol*sun*phase*mix(.45,1.,ao)+amb);
      float ho=uHeat.x*(1.15-co*.62+(.44-raw)*4.6+cD/r*-.9*k); ho*=mix(smoothstep(.55,1.,p.y/H)*.8,1.,k);
      li+=fireRamp(clamp(ho,0.,2.6));
      li+=uHeat.y*vec3(1.,.34,.09)*exp(-co*2.1)*mix(.3,1.,1.-hgt)*alb*k;
      li+=uHeat.z*vec3(1.,.42,.14)*alb*exp(-max(H-p.y,0.)/(r*1.5))*(1.-k)*.6;
      acc.rgb+=T*al*li; acc.a+=T*al; mean+=T*al*t; mw+=T*al; T*=1.-al;
    }
    t+=st; st=min(st*1.22,ds*(1.+.6*smoothstep(float(STEPS)*.45,float(STEPS)*.8,float(i))));
  }
  if(mw>0.)acc=hazed(acc,rd*mean/mw);
  if(sceneT<9e5){
    vec3 p=ro+rd*sceneT,T1,I1; float l=length(p.xz); haze(rd*sceneT,T1,I1);
    float tau=0.,q,kk,hs=(H-r-p.y)/uSunDir.y,hw=2.*r/uSunDir.y;
    if(uSunDir.y>.08)for(int j=0;j<6;j++)tau+=dens(lean(p+uSunDir*(hs+hw*(float(j)+jit)/6.)),0,q,kk)*hw/6.;
    float burnt=smoothstep(1.,.45,l/(${CHAR_M}.*(.75+.5*textureLod(uNoise,vec3(p.xz*.0011,.2),0.).r)))*smoothstep(.2,1.2,uT)*.8;
    float dark=1.-(1.-burnt)*(1.-(1.-exp(-tau*.5))*.62); acc.a+=(1.-acc.a)*dark*T1.g;
    float bh=(uShock.y-l)/(uShock.y*.42+160.);
    if(uShock.x>.01&&bh>0.){
      vec2 dr=p.xz/max(l,1.); float n=textureLod(uNoise,vec3(dr*2.6,l*.0012-uT*.12),0.).g*.65+textureLod(uNoise,vec3(p.xz*.0032-dr*uT*.22,uT*.05),0.).b*.5;
      float al=uShock.x*smoothstep(0.,.09,bh+(n-.5)*.12)*exp(-bh*2.4)*smoothstep(.22,.72,n)*.8;
      acc+=hazed(vec4(vec3(.36,.295,.215)*(uSunCol*.5+uSky*.7+uHeat.z*vec3(.5,.24,.10)*.09)*(.6+.5*n)*al,al),rd*sceneT)*(1.-acc.a);
    }
  }
  if(uShock.x>.01){
    float w=uShock.z*3.2+120.,Ri=max(uShock.y-w,0.),D=b*b-a*(dot(ro.xz,ro.xz)-uShock.y*uShock.y),E=b*b-a*(dot(ro.xz,ro.xz)-Ri*Ri);
    if(D>0.){
      float s=sqrt(D),o0=(-b-s)/a,o1=(-b+s)/a,m0=-b/a,m1=m0; if(E>0.){float e=sqrt(E);m0=(-b-e)/a;m1=(-b+e)/a;}
      for(int g=1;g>=0;g--){
        float h0=max(g==0?o0:m1,0.),h1=min(g==0?m0:o1,sceneT); if(h1<=h0)continue;
        vec3 mid=ro+rd*mix(h0,h1,.5); float gy=land(mid.xz),ya=(gy-60.-ro.y)/rd.y,yb=(gy+uShock.z*2.6-ro.y)/rd.y; h0=max(h0,min(ya,yb)); h1=min(h1,max(ya,yb)); if(h1<=h0)continue;
        float st=(h1-h0)/9.,Q=1.; vec3 col=vec3(0.);
        for(int i=0;i<9;i++){
          vec3 p=ro+rd*(h0+st*(float(i)+jit)); float l=length(p.xz),x=(l-Ri)/(uShock.y-Ri),y=(p.y-land(p.xz))/uShock.z; vec2 dr=p.xz/l; x+=.1*max(y,0.)*max(y,0.);
          float n=textureLod(uNoise,vec3(dr*3.1,y*.2-uT*.13),0.).r*.55+textureLod(uNoise,vec3(p.xz*.0021-dr*uT*.16,y*.35-uT*.2),0.).g*.45+(textureLod(uNoise,vec3(p.xz*.009,y*1.3-uT*.4),0.).b-.42)*.3;
          float d=clamp((smoothstep(0.,.8,x)*smoothstep(1.,.9,x)*1.3-y*.75+(n-.5)*2.6)*1.5,0.,1.)*smoothstep(1.,.93,x)*step(0.,x)*smoothstep(2.6,1.5,y),al=1.-exp(-d*uShock.x*st/(uShock.z*.8));
          col+=Q*al*vec3(.36,.295,.215)*(uSunCol*(.25+.5*clamp(y*.7,0.,1.)+(n-.45)*.9)+uSky*(.55+.3*y)+uHeat.z*vec3(.5,.24,.1)*.09); Q*=1.-al;
        }
        put(hazed(vec4(max(col,0.),1.-Q),rd*mix(h0,h1,.5)),mix(h0,h1,.5));
      }
    }
  }
  if(uCond.x>.01){
    vec3 cc=ro-vec3(0.,uCond.y*.1,0.);float R=uCond.y,Ri=R*.66,B=dot(cc,rd),C=dot(cc,cc),D=B*B-C+R*R,E=B*B-C+Ri*Ri;
    if(D>0.){
      float s=sqrt(D),e=E>0.?sqrt(E):0.;
      for(int g=1;g>=0;g--){
        float h0=max(g==0?-B-s:-B+e,0.),h1=min(g==0?-B-e:-B+s,sceneT); if(h1<=h0)continue;
        float st=(h1-h0)/7.,tau=0.,lum=0.;
        for(int i=0;i<7;i++){
          vec3 p=cc+rd*(h0+st*(float(i)+jit)); float x=(length(p)-Ri)/(R-Ri),y=p.y/R,n=textureLod(uNoise,vec3(p.xz*.00009,p.y*.00085),0.).r,m=textureLod(uNoise,vec3(p.xz*.0005,p.y*.0014+uT*.02),0.).g;
          float band=smoothstep(.36,.62,n+(m-.5)*.35+.34*exp(-(uT-1.)*.8)),d=clamp(x*(1.-x)*4.,0.,1.)*band*smoothstep(.02,.22,y+(m-.5)*.12); tau+=d*st; lum+=d*st*(.62+.38*m+.2*y);
        }
        float al=1.-exp(-tau*uCond.x*1.5/(R-Ri)),h=mix(h0,h1,.5); put(hazed(vec4(white*(tau>0.?lum/tau:0.)*al,al),rd*h),h);
      }
    }
  }
  if(uThermal>.5)acc.rgb=vec3(min(dot(acc.rgb,vec3(.3)),3.));
  gl_FragColor=acc;
}`;
export class NukeFx {
  private readonly low: LowRes;
  private readonly lit: THREE.WebGLRenderTarget;
  private readonly dim: THREE.Scene;
  private readonly land = new THREE.DataTexture(new Uint16Array(LAND_N * LAND_N), LAND_N, LAND_N, THREE.RedFormat, THREE.HalfFloatType);
  t = -1;
  flash = 0;
  readonly origin = new THREE.Vector3();
  private readonly own = {
    uO: { value: this.origin }, uT: { value: 0 }, uCamW: { value: new THREE.Matrix4() }, uTan: { value: new THREE.Vector2() }, uShape: { value: new THREE.Vector4() }, uStem: { value: new THREE.Vector4() },
    uHeat: { value: new THREE.Vector3() }, uCond: { value: new THREE.Vector3() }, uShock: { value: new THREE.Vector3() }, uLife: { value: new THREE.Vector4() }, uBox: { value: new THREE.Vector2(1, 1) }, uGrid: { value: new THREE.Vector3() }, uLand: { value: this.land }, uLit: { value: null as THREE.Texture | null },
  };
  readonly scene = new THREE.Scene();
  get passes(): THREE.Object3D[] { return [this.scene, this.dim]; }
  private readonly cam = new THREE.Camera();
  private readonly scale: number;
  private readonly map: GameMap;
  private shockHit = false;
  private emit = 0;
  constructor(map: GameMap, q: Quality, u: FxUniforms) {
    this.map = map;
    this.scale = q.tier === 'low' ? 0.28 : q.tier === 'medium' ? 0.36 : q.tier === 'high' ? 0.42 : 0.5;
    this.low = new LowRes(u, 26, { smooth: true });
    const [side, levels] = { low: [32, 24], medium: [40, 32], high: [56, 40], ultra: [72, 48] }[q.tier], pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.Mesh => {
      const m = new THREE.Mesh(fullTriangle(), new THREE.ShaderMaterial({ vertexShader: FULL_VERT, fragmentShader, uniforms, defines: { STEPS: { low: 64, medium: 88, high: 128, ultra: 160 }[q.tier] }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false }));
      m.frustumCulled = false;
      return m;
    };
    this.own.uGrid.value.set(side, levels, 0);
    this.lit = new THREE.WebGLRenderTarget(side * COLS, side * levels / COLS, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.own.uLit.value = this.lit.texture;
    this.land.minFilter = this.land.magFilter = THREE.LinearFilter;
    this.dim = new THREE.Scene().add(pass(LIGHT, { ...u, ...this.own, uLit: { value: null } }));
    this.scene.add(pass(MARCH, { ...u, ...this.own, uLow: this.low.size }));
  }
  get mesh(): THREE.Mesh { return this.low.mesh; }
  detonate(x: number, z: number) {
    this.origin.set(x, this.map.height(x, z), z);
    const d = this.land.image.data as unknown as Uint16Array;
    for (let i = 0; i < d.length; i++) d[i] = THREE.DataUtils.toHalfFloat(this.map.height(x + (((i % LAND_N) + 0.5) / LAND_N - 0.5) * LAND_M, z + ((Math.floor(i / LAND_N) + 0.5) / LAND_N - 0.5) * LAND_M) - this.origin.y);
    this.land.needsUpdate = true;
    this.t = 0;
    this.shockHit = false;
    this.emit = 0;
  }

  update(dt: number, cam: THREE.PerspectiveCamera, sp: Sprites, dist: Distort, lights: FlashLights, kick: (a: number) => void) {
    if (this.t > LIFE_S) this.t = -1;
    this.mesh.visible = this.t >= 0 || mainView.trial;
    this.flash = 0;
    if (this.t < 0) return;
    const t = (this.t += dt), o = this.origin, c = cam.position;
    const { heightM: H, ringM: R, rollM: r, shockM: rs } = nukeAt(t);
    this.own.uT.value = t;
    this.own.uShape.value.set(H, R, r, 7.5 * (1 - Math.exp(-t / 17)) + t * 0.045);
    const grow = 1 - Math.exp(-Math.max(t - 0.6, 0) / 9), stem = this.own.uStem.value.set(80 + 85 * grow + 55 * (1 - Math.exp(-t / 60)), 240 + 1150 * (1 - Math.exp(-t / 15)) + t * 1.6, 60 + 100 * (1 - Math.exp(-t / 16)), Math.max(1, (t - 0.8) * 190));
    const blown = 90 * (1 - Math.exp(-t / 90)), gone = Math.max(0, t - 170) / (LIFE_S - 170);
    this.own.uLife.value.set(gone ** 1.3, air.wind.x * blown, air.wind.y * blown, 0);
    this.own.uBox.value.set(Math.max(R + r * 1.7, stem.y * 1.1), H + r * 1.7);
    this.own.uHeat.value.set(1.75 * Math.exp(-t / 5.5) + 0.62 * Math.exp(-t / 24), 9 * Math.exp(-t / 15), 6 * Math.exp(-t / 9));
    const ct = t - 0.9;
    this.own.uCond.value.set(ct > 0 && ct < 6 ? Math.min(1, ct * 1.8) * (1 - ct / 6) ** 1.4 : 0, 380 + Math.max(ct, 0) * 330, Math.min(1, Math.max(0, t - 0.5) * 0.7));
    cam.getWorldDirection(_f);
    _d.copy(o).sub(c);
    _d.y += H;
    const range = _d.length(), facing = Math.max(0, _f.dot(_d) / range);
    this.flash = t < 0.3 ? 1 : Math.min(1, Math.exp(-(t - 0.3) * 1.35) * (0.62 + 0.38 * facing));
    const li = 5.5e7 * Math.exp(-t * 1.1) + 7e6 * Math.exp(-t / 9);
    lights.beacon(o.x, o.y + H, o.z, li, 1, t < 2 ? 0.86 : 0.5, t < 2 ? 0.7 : 0.2);

    const prev = nukeAt(Math.max(0, t - dt)).shockM, here = Math.hypot(c.x - o.x, c.z - o.z);
    if (t < 9) dist.ring(o.x, o.y, o.z, rs * 1.25, 0.5 * (1 - t / 9));
    if (!this.shockHit && rs > here) {
      this.shockHit = true;
      kick(1.6);
      const nx = (c.x - o.x) / Math.max(here, 1), nz = (c.z - o.z) / Math.max(here, 1);
      if (c.y - this.map.height(c.x, c.z) < 60) for (let i = 0; i < 46; i++) {
        const a = rand(-50, 50), b = rand(-46, 6), x = c.x + nx * b - nz * a, z = c.z + nz * b + nx * a;
        sp.add(0, x, this.map.height(x, z) + rand(0.5, 6), z, rand(1.6, 4), 3).vel(nx * rand(45, 100), rand(1, 7), nz * rand(45, 100)).size(rand(3, 6), rand(9, 17)).move(1.1, 0.5, 1, 6).rgb(0.36, 0.295, 0.215, 0.15).fade(0.5, 0.05, 0.35).tile(i & 1 ? 'wisp' : 'wisp2').spin(srand() * 0.8);
      }
    }
    if (this.shockHit) kick(0.35 * Math.exp(-(t - here / 350) / 5));
    this.own.uShock.value.set(Math.min(1, t * 2) * Math.exp(-Math.max(0, t - 3) * 0.13) * Math.min(1, Math.max(0, (22 - t) / 6)), rs, 55 + rs * 0.018);
    if (t < 14 && dt > 0 && Math.abs(rs - here) < 700 && c.y - this.map.height(c.x, c.z) < 400) {
      this.emit += dt * 170;
      const toCam = Math.atan2(c.z - o.z, c.x - o.x);
      while (this.emit > 1) {
        this.emit--;
        const a = toCam + srand() * Math.min(3, 520 / Math.max(rs, 1)), q = prev + (rs - prev) * Math.random() - 14, x = o.x + Math.cos(a) * q, z = o.z + Math.sin(a) * q, v = 150 * Math.exp(-t * 0.22), big = 16 + rs * 0.011;
        sp.add(0, x, this.map.height(x, z) + big * 0.35, z, rand(5, 11), 2).vel(Math.cos(a) * v, rand(3, 11), Math.sin(a) * v).size(big * 0.8, big * rand(1.8, 3), 3).move(0.75, 0.6, 1, 2).rgb(0.36, 0.295, 0.215, 0.12).fade(0.7 * Math.exp(-t * 0.06), 0.03, 0.3).tile(Math.random() < 0.5 ? 'wisp2' : 'wisp').spin(srand() * 0.25);
      }
    }
  }
  render(r: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera) {
    if (this.t < 0 && !mainView.trial) return;
    const prev = r.getRenderTarget(), shadow = r.shadowMap.autoUpdate, auto = r.autoClear;
    r.shadowMap.autoUpdate = r.autoClear = false;
    r.setRenderTarget(this.lit);
    r.render(this.dim, this.cam);
    r.setRenderTarget(prev);
    r.shadowMap.autoUpdate = shadow;
    r.autoClear = auto;
    this.own.uCamW.value.copy(cam.matrixWorld);
    this.own.uTan.value.set(1 / cam.projectionMatrix.elements[0], 1 / cam.projectionMatrix.elements[5]);
    this.cam.position.copy(cam.position);
    this.cam.updateMatrixWorld();
    this.low.draw(r, this.scene, this.cam, this.scale, this.t < 0);
  }
  dispose() {
    for (const { children } of [this.scene, this.dim]) for (const m of children as THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]) { m.geometry.dispose(); m.material.dispose(); }
    this.low.dispose(); this.lit.dispose(); this.land.dispose();
  }
}
const _f = new THREE.Vector3(), _d = new THREE.Vector3();
