import { TILES } from './bake.ts';
import { FIRE_RAMP, FX_PARS, HAZE, MAX_LIGHTS, OUT, SUN_GLSL } from './common.ts';
import { SHADE_GLSL } from './shade.ts';

export const VERT = /* glsl */ `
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
export const FRAG = /* glsl */ `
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
