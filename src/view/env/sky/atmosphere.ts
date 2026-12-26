import { REVERSED } from '../../gpu/depth.ts';
import * as THREE from 'three';
import { AIR_GLSL, airUniform } from '../air.ts';
import { FULLSCREEN, draw, pass, target } from './gpu.ts';

const COMMON = /* glsl */ `
#define PI 3.14159265359
const float RG=6360., RT=6460.;
uniform float turbidity;
void medium(float h,out vec3 ray,out float mie,out vec3 ext){
  ray=vec3(5.802e-3,13.558e-3,33.1e-3)*exp(-h/8.);
  mie=3.996e-3*turbidity*exp(-h/1.2);
  ext=ray+mie*1.11+vec3(.65e-3,1.881e-3,.085e-3)*max(0.,1.-abs(h-25.)/15.);
}
float sphere(vec3 o,vec3 d,float r){
  float b=dot(o,d),c=dot(o,o)-r*r,q=b*b-c;
  if(q<0.)return -1.;
  q=sqrt(q);
  return -b-q>0.?-b-q:-b+q;
}
vec2 lutUv(float r,float mu){return vec2(.5+.5*mu,(r-RG)/(RT-RG));}`;
const TRANSMITTANCE = /* glsl */ `${COMMON}
varying vec2 vUv;
void main(){
  float mu=vUv.x*2.-1.,r=mix(RG+.001,RT-.001,vUv.y);
  vec3 o=vec3(0,r,0),d=vec3(sqrt(1.-mu*mu),mu,0);
  if(sphere(o,d,RG)>0.&&mu<0.){gl_FragColor=vec4(0,0,0,1);return;}
  float L=sphere(o,d,RT),dt=L/40.;
  vec3 od=vec3(0);
  for(int i=0;i<40;i++){
    vec3 ray,ext;float mie;
    medium(length(o+d*(float(i)+.5)*dt)-RG,ray,mie,ext);
    od+=ext*dt;
  }
  gl_FragColor=vec4(exp(-od),1);
}`;
const MULTI = /* glsl */ `${COMMON}
varying vec2 vUv;uniform sampler2D trans;
void main(){
  float mu=vUv.x*2.-1.,r=mix(RG+.001,RT-.001,vUv.y);
  vec3 o=vec3(0,r,0),sun=vec3(sqrt(1.-mu*mu),mu,0);
  vec3 lum=vec3(0),fms=vec3(0);
  for(int i=0;i<8;i++)for(int j=0;j<8;j++){
    float th=PI*(float(i)+.5)/8.,ph=acos(1.-2.*(float(j)+.5)/8.);
    vec3 d=vec3(sin(ph)*cos(th*2.),cos(ph),sin(ph)*sin(th*2.));
    float g=sphere(o,d,RG),e=g>0.&&d.y<0.?g:sphere(o,d,RT),dt=e/20.;
    vec3 T=vec3(1),L=vec3(0),F=vec3(0);
    for(int k=0;k<20;k++){
      vec3 p=o+d*(float(k)+.3)*dt,ray,ext;float mie,pr=length(p);
      medium(pr-RG,ray,mie,ext);
      vec3 s=ray+mie,st=exp(-ext*dt),a=(1.-st)/ext;
      F+=T*s*a;
      L+=T*s*a*texture2D(trans,lutUv(pr,dot(p,sun)/pr)).rgb/(4.*PI);
      T*=st;
    }
    if(g>0.&&d.y<0.){vec3 p=normalize(o+d*g);L+=T*.2/PI*max(dot(p,sun),0.)*texture2D(trans,lutUv(RG+.01,dot(p,sun))).rgb;}
    lum+=L/64.;fms+=F/64.;
  }
  gl_FragColor=vec4(lum/(1.-fms),1);
}`;
const VIEW = /* glsl */ `${COMMON}
varying vec2 vUv;uniform sampler2D trans,multi;uniform float sunY,height;
void main(){
  float az=vUv.x*PI,v=vUv.y*2.-1.,el=sign(v)*v*v*PI*.5;
  vec3 o=vec3(0,RG+height,0),d=vec3(cos(el)*cos(az),sin(el),cos(el)*sin(az)),sun=vec3(sqrt(1.-sunY*sunY),sunY,0);
  float g=sphere(o,d,RG),e=d.y<0.&&g>0.?g:sphere(o,d,RT);
  float c=dot(d,sun),pr=3./(16.*PI)*(1.+c*c),k=1.64-1.6*c;
  float pm=3./(8.*PI)*(1.-.64)*(1.+c*c)/((2.+.64)*k*sqrt(k));
  vec3 T=vec3(1),L=vec3(0);float t=0.;
  for(int i=0;i<40;i++){
    float a=float(i+1)/40.,nt=e*a*a,dt=nt-t;
    vec3 p=o+d*(t+dt*.3),ray,ext;float mie,r=length(p);
    medium(max(r-RG,0.),ray,mie,ext);
    vec2 u=lutUv(r,dot(p,sun)/r);
    vec3 st=exp(-ext*dt),s=(ray*pr+mie*pm)*texture2D(trans,u).rgb+(ray+mie)*texture2D(multi,u).rgb;
    L+=T*s*(1.-st)/ext;T*=st;t=nt;
  }
  gl_FragColor=vec4(L,1);
}`;

const CIRRUS = /* glsl */ `
varying vec2 vUv;
uint mix_(uint v){v^=v>>16u;v*=0x7feb352du;v^=v>>15u;v*=0x846ca68bu;return v^(v>>16u);}
vec2 grad(ivec2 i,ivec2 p,int s){i=((i%p)+p)%p;uint h=mix_(uint(i.x)+uint(i.y)*4099u+uint(s)*917113u);float a=float(h&65535u)/65535.*6.2831853;return vec2(cos(a),sin(a));}
float noise(vec2 x,ivec2 p,int s){vec2 f=fract(x),u=f*f*f*(f*(f*6.-15.)+10.);ivec2 i=ivec2(floor(x));
  return mix(mix(dot(grad(i,p,s),f),dot(grad(i+ivec2(1,0),p,s),f-vec2(1,0)),u.x),mix(dot(grad(i+ivec2(0,1),p,s),f-vec2(0,1)),dot(grad(i+1,p,s),f-1.),u.x),u.y);}
float layer(vec2 q,ivec2 p,int s){return noise(q*vec2(p),p,s);}
void main(){
  vec2 w=vec2(layer(vUv,ivec2(3),1),layer(vUv,ivec2(3),2))*.09+vec2(layer(vUv,ivec2(9,7),3),layer(vUv,ivec2(9,7),4))*.022;
  vec2 q=vUv+w;
  float where=.5+layer(q,ivec2(3,4),5)*1.1+layer(q,ivec2(7,9),6)*.55+layer(q,ivec2(15,21),7)*.25;
  float comb=0.,a=.5;ivec2 p=ivec2(2,9);
  for(int i=0;i<5;i++){comb+=a*(1.-abs(layer(q,p,8+i))*2.6);a*=.5;p=ivec2(p.x*2+1,p.y*2+1);}
  gl_FragColor=vec4(clamp(where,0.,1.),clamp(comb*.78,0.,1.),0.,1.);
}`;
export const SKY_GLSL = /* glsl */ `
uniform sampler2D cirrusTex;uniform vec4 cirrusAt;uniform vec2 cirrusDir;uniform vec3 cirrusSun;
/** Thin enough to need no depth: a sheet 8.5 km up, seen through all other weather. */
vec3 cirrus(vec3 c,vec3 d,float y){
  float far=smoothstep(.035,.2,d.y)*smoothstep(8400.,6500.,y);
  if(far*cirrusAt.z<=0.)return c;
  vec2 p=(cirrusAt.xy+d.xz/max(d.y,.03)*(8500.-y))*cirrusAt.w;
  p=vec2(dot(p,cirrusDir),dot(p,vec2(-cirrusDir.y,cirrusDir.x)));
  vec4 a=texture2D(cirrusTex,p),b=texture2D(cirrusTex,p*1.87+.37);
  float veil=smoothstep(.95-cirrusAt.z*.75,1.65-cirrusAt.z*.5,a.r+(b.r-.5)*.3),t=veil*mix(smoothstep(.3,1.,a.g*.8+b.g*.2),1.,.25+.35*veil);
  t*=far;
  float s=max(dot(d,uAtmo[4].xyz),0.),glow=.055+.05*s*s+.3*pow(s,24.);
  return c*(1.-.3*t)+cirrusSun*glow*t;
}
uniform sampler2D skyView,panoA,panoB;uniform float skyGain,panoMix,panoOn;uniform vec3 groundRad;
vec3 skyLut(vec3 d){
  float el=asin(clamp(d.y,-1.,1.)),v=sign(el)*sqrt(abs(el)/1.5707963);
  vec2 a=normalize(d.xz+1e-6),s=normalize(uAtmo[4].xz+1e-6);
  vec3 c=texture2D(skyView,vec2(acos(clamp(dot(a,s),-1.,1.))/3.14159265,v*.5+.5)).rgb*skyGain;
  c.g-=max(c.g-(c.r+c.b)*.5,0.)*.55;
  return c;
}
vec4 pano(vec3 d){vec2 u=vec2(atan(d.z,d.x)*.15915494+.5,d.y);return mix(texture2D(panoA,u),texture2D(panoB,u),panoMix);}
/** Sky and, where nothing marches them, clouds; the haze in front of both comes last. */
vec3 skyBase(vec3 d,float y,float clouds){
  float soft=.004+.012*smoothstep(200.,2500.,y),k=smoothstep(-soft,soft*.6,d.y),reach=(y+40.)/max(-d.y,1e-4);
  vec3 up=vec3(0),dn=vec3(0);
  if(k>0.||reach>6e4){
    vec3 h=vec3(d.x,max(d.y,0.),d.z),c=cirrus(skyLut(h),h,y);
    if(clouds>0.){vec4 p=pano(h);c=c*p.a+p.rgb;}
    vec3 t=exp(-hdDepth(h*6e4,y)*mix(exp(-h.y*4.5),1.,smoothstep(.1,1.,hdOver(y))));
    up=c*t+hdInscatter(h)*(1.-t);
  }
  if(k<1.)dn=mix(hdFog(groundRad,d*min(reach,6e4),y),up,smoothstep(6e4,2.6e5,reach));
  return mix(dn,up,k);
}`;
const DOME_VERT = /* glsl */ `
varying vec3 vDir;
void main(){
  vDir=vec3(position.x/projectionMatrix[0][0],position.y/projectionMatrix[1][1],-1.)*mat3(viewMatrix);
  gl_Position=vec4(position.xy,${REVERSED}?0.:1.,1.);
}`;
const DOME = /* glsl */ `${AIR_GLSL}${SKY_GLSL}
varying vec3 vDir;uniform vec3 sunRad;
void main(){
  vec3 d=normalize(vDir);
  vec3 c=skyBase(d,cameraPosition.y,panoOn);
  float s=dot(d,uAtmo[4].xyz);
  if(d.y>-.02){
    float r=acos(clamp(s,-1.,1.))/.0062;
    float disc=1.-smoothstep(.92,1.,r);
    if(disc>0.)c+=sunRad*disc*(1.-.55*(1.-sqrt(max(1.-r*r,0.))))*exp(-hdDepth(d*6e4,cameraPosition.y))*(panoOn>0.?pano(d).a:1.);
  }
  gl_FragColor=vec4(mix(c,vec3(.018),uAtmo[6].y),1.);
}`;
const EQUIRECT = /* glsl */ `${AIR_GLSL}${SKY_GLSL}
varying vec2 vUv;uniform float eyeY;
void main(){
  float a=(vUv.x-.5)*6.2831853,e=(vUv.y-.5)*3.14159265;
  gl_FragColor=vec4(skyBase(vec3(cos(e)*cos(a),sin(e),cos(e)*sin(a)),eyeY,1.),1.);
}`;
const CAPTURE = /* glsl */ `${AIR_GLSL}${SKY_GLSL}
varying vec2 vUv;uniform float eyeY;uniform sampler2D lightMap;uniform vec3 sunAt;
void main(){
  float row=gl_FragCoord.y;
  if(row>96.){
    float i=gl_FragCoord.x-.5,near=step(i,31.),k=mod(i,32.),r=sqrt((k+.5)/32.)*mix(3200.,140.,near)*sunAt.z,a=k*2.399963;
    gl_FragColor=vec4(vec3(texture2D(lightMap,sunAt.xy+vec2(cos(a),sin(a))*r).a),1.);
    return;
  }
  float part=floor(row/32.),a=(vUv.x-.5)*6.2831853,e=(mod(row,32.)/32.-.5)*3.14159265;
  vec3 d=vec3(cos(e)*cos(a),sin(e),cos(e)*sin(a));
  if(part>1.5){gl_FragColor=vec4(skyBase(d,eyeY,1.)/skyGain,1.);return;}
  d.y=max(d.y,0.);
  vec3 c=skyLut(d);
  if(part>.5){vec4 p=pano(d);c=c*p.a+p.rgb;}
  gl_FragColor=vec4(c/skyGain,1.);
}`;

export const domeMaterial = (uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial => new THREE.ShaderMaterial({ vertexShader: DOME_VERT, fragmentShader: DOME, uniforms, depthWrite: false, fog: false, toneMapped: false });
export const skyPasses = (): THREE.ShaderMaterial[] => [CIRRUS, TRANSMITTANCE, MULTI, VIEW, EQUIRECT, CAPTURE].map((f) => pass(f, {}));

/** Must integrate the same medium as `medium()` in COMMON, or sunlight and sky colour drift apart. */
export function sunTransmittance(elevRad: number, turbidity: number, h = 0.05): THREE.Color {
  const R = 6360, T = 6460, y = R + h, s = Math.sin(elevRad), b = y * s, len = -b + Math.sqrt(b * b - y * y + T * T);
  const od = [0, 0, 0], n = 200;
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) ** 2 * len, dt = (((i + 1) / n) ** 2 - (i / n) ** 2) * len;
    const a = Math.sqrt(y * y + t * t + 2 * t * b) - R, ray = Math.exp(-a / 8), mie = 3.996e-3 * 1.11 * turbidity * Math.exp(-a / 1.2), oz = Math.max(0, 1 - Math.abs(a - 25) / 15);
    od[0] += (5.802e-3 * ray + mie + 0.65e-3 * oz) * dt;
    od[1] += (13.558e-3 * ray + mie + 1.881e-3 * oz) * dt;
    od[2] += (33.1e-3 * ray + mie + 0.085e-3 * oz) * dt;
  }
  return new THREE.Color(Math.exp(-od[0]), Math.exp(-od[1]), Math.exp(-od[2]));
}

export class Atmosphere {
  readonly dome: THREE.Mesh;
  readonly uniforms = {
    uAtmo: airUniform, skyView: { value: null as THREE.Texture | null }, skyGain: { value: 1 }, groundRad: { value: new THREE.Color() }, sunRad: { value: new THREE.Color() },
    panoA: { value: null as THREE.Texture | null }, panoB: { value: null as THREE.Texture | null }, panoMix: { value: 0 }, panoOn: { value: 0 }, eyeY: { value: 20 }, lightMap: { value: null as THREE.Texture | null }, sunAt: { value: new THREE.Vector3() },
    cirrusTex: { value: null as THREE.Texture | null }, cirrusAt: { value: new THREE.Vector4() }, cirrusDir: { value: new THREE.Vector2(1, 0) }, cirrusSun: { value: new THREE.Color() },
  };
  private readonly ice = target(1024, 1024, { type: THREE.UnsignedByteType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
  private readonly trans = target(256, 64);
  private readonly multi = target(32, 32);
  private readonly view = target(192, 256);
  private readonly u = { turbidity: { value: -1 }, trans: { value: this.trans.texture }, multi: { value: this.multi.texture }, sunY: { value: -2 }, height: { value: 0 } };
  private readonly transPass = pass(TRANSMITTANCE, this.u);
  private readonly multiPass = pass(MULTI, this.u);
  private readonly viewPass = pass(VIEW, this.u);
  private readonly equirectPass = pass(EQUIRECT, this.uniforms);
  private readonly capturePass = pass(CAPTURE, this.uniforms);

  constructor(r: THREE.WebGLRenderer) {
    const comb = pass(CIRRUS, {});
    draw(r, comb, this.ice);
    comb.dispose();
    this.uniforms.cirrusTex.value = this.ice.texture;
    this.uniforms.skyView.value = this.view.texture;
    this.dome = new THREE.Mesh(FULLSCREEN, domeMaterial(this.uniforms));
    this.dome.frustumCulled = false;
    this.dome.renderOrder = 1e6;
  }
  update(r: THREE.WebGLRenderer, sunY: number, turbidity: number, y: number) {
    const u = this.u, h = Math.max(0.02, y / 1000), thick = Math.abs(turbidity - u.turbidity.value) > 0.004;
    if (thick) {
      u.turbidity.value = turbidity;
      draw(r, this.transPass, this.trans);
      draw(r, this.multiPass, this.multi);
    }
    if (!thick && Math.abs(sunY - u.sunY.value) < 6e-5 && Math.abs(h - u.height.value) < 0.004 + h * 0.01) return;
    u.sunY.value = sunY;
    u.height.value = h;
    draw(r, this.viewPass, this.view);
  }
  equirect(r: THREE.WebGLRenderer, out: THREE.WebGLRenderTarget) { draw(r, this.equirectPass, out); }
  capture(r: THREE.WebGLRenderer, out: THREE.WebGLRenderTarget) { draw(r, this.capturePass, out); }
  dispose() {
    for (const t of [this.ice, this.trans, this.multi, this.view]) t.dispose();
    for (const m of [this.transPass, this.multiPass, this.viewPass, this.equirectPass, this.capturePass, this.dome.material as THREE.Material]) m.dispose();
  }
}
