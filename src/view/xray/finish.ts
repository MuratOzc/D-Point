import * as THREE from 'three';
import { BAD_GLSL, look } from '../gpu/look.ts';
import { blit, gpu, passMaterial, precompile } from './gpu.ts';

const hdr = (w: number, h: number, o: THREE.RenderTargetOptions = {}) =>
  new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });

const DEPTH = /* glsl */ `
uniform sampler2D tDepth; uniform mat4 uInvProj;
vec3 viewPos(vec2 uv){ float d=textureLod(tDepth,uv,0.).r; vec4 p=uInvProj*vec4(vec3(uv,d)*2.-1.,1.); return p.xyz/p.w; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }`;

const AO = /* glsl */ `
in vec2 vUv; out vec4 o; uniform vec2 uPx; uniform float uScale;${DEPTH}
void main(){
  vec3 P=viewPos(vUv);
  if(-P.z>240.){ o=vec4(1.,1e4,0.,1.); return; }
  vec3 l=viewPos(vUv-vec2(uPx.x,0.)), r=viewPos(vUv+vec2(uPx.x,0.)), b=viewPos(vUv-vec2(0.,uPx.y)), t=viewPos(vUv+vec2(0.,uPx.y));
  vec3 dx=abs(l.z-P.z)<abs(r.z-P.z)?P-l:r-P, dy=abs(b.z-P.z)<abs(t.z-P.z)?P-b:t-P;
  vec3 N=normalize(cross(dx,dy));
  float R=1.15, sum=0., phi=ign(gl_FragCoord.xy)*6.2831, rs=min(uScale*R/-P.z,.22);
  for(int i=0;i<14;i++){
    float a=(float(i)+.5)/14., ang=phi+float(i)*2.39996, k=a*a*.92+.02;
    vec2 off=vec2(cos(ang),sin(ang))*k*rs*vec2(uPx.x/uPx.y,1.);
    vec3 v=viewPos(vUv+off)-P; float vv=dot(v,v), vn=dot(v,N);
    float f=max(R*R-vv,0.)/(R*R);
    sum+=f*f*max(0.,(vn-.012-.0012*-P.z)/(sqrt(vv)+.06));
  }
  o=vec4(clamp(1.-sum*2.1/14.*1.55,0.,1.),-P.z,0.,1.);
}`;
const AO_BLUR = /* glsl */ `
in vec2 vUv; out vec4 o; uniform sampler2D tMap; uniform vec2 uDir;
void main(){
  vec4 c=texture(tMap,vUv); float s=c.r, w=1.;
  for(int i=-3;i<=3;i++){ if(i==0) continue; vec4 q=textureLod(tMap,vUv+uDir*float(i),0.); float k=exp(-abs(q.g-c.g)*18./max(c.g*.12,1.))*exp(-float(i*i)*.14); s+=q.r*k; w+=k; }
  o=vec4(s/w,c.g,0.,1.);
}`;
const BEAMS = /* glsl */ `
in vec2 vUv; out vec4 o; uniform sampler2D tSun,tNoise; uniform mat4 uSunMat,uCamWorld; uniform vec3 uSunDir; uniform float uTime,uFar,uHaze;${DEPTH}
#include <packing>
void main(){
  vec3 P=viewPos(vUv); float len=min(length(P),uFar); vec3 rd=normalize(P);
  vec3 ro=(uCamWorld*vec4(0.,0.,0.,1.)).xyz, wd=normalize((uCamWorld*vec4(rd,0.)).xyz);
  float n=26., st=len/n, t=st*ign(gl_FragCoord.xy), s=0.;
  for(int i=0;i<26;i++){
    vec3 p=ro+wd*t; vec4 q=uSunMat*vec4(p,1.); vec3 c=q.xyz/q.w;
    float lit=1.;
    if(c.x>0.&&c.x<1.&&c.y>0.&&c.y<1.) lit=step(c.z-.0008,unpackRGBAToDepth(textureLod(tSun,c.xy,0.)));
    else lit=0.;
    float dust=textureLod(tNoise,p.xz*.045+vec2(uTime*.004,p.y*.05),1.).r*.8+textureLod(tNoise,p.zy*.13+uTime*.007,1.).r*.5;
    s+=lit*(.35+dust)*st*smoothstep(1.,uFar*.42,t); t+=st;
  }
  float mu=dot(wd,uSunDir), g=.38, ph=(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5);
  s*=ph*.0078*uHaze; o=vec4(s/(1.+s*9.),-P.z,0.,1.);
}`;
const DOWN = /* glsl */ `
in vec2 vUv; out vec4 o; uniform sampler2D tMap; uniform vec2 uPx; uniform float uKnee;
vec3 f(vec2 d){ vec3 c=min(texture(tMap,vUv+d*uPx).rgb,vec3(60.)); if(uKnee>0.){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(uKnee,uKnee*2.6,l); } return c; }
void main(){ vec3 c=f(vec2(0.))*.25; c+=(f(vec2(-1,-1))+f(vec2(1,-1))+f(vec2(-1,1))+f(vec2(1,1)))*.125; c+=(f(vec2(-2,0))+f(vec2(2,0))+f(vec2(0,-2))+f(vec2(0,2)))*.0625; o=vec4(c,1.); }`;
const UP = /* glsl */ `
in vec2 vUv; out vec4 o; uniform sampler2D tMap,tBase; uniform vec2 uPx;
void main(){ vec3 c=vec3(0.); for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) c+=texture(tMap,vUv+vec2(x,y)*uPx).rgb*(x==0?2.:1.)*(y==0?2.:1.)/16.; o=vec4(texture(tBase,vUv).rgb+c*.82,1.); }`;
const FINAL = /* glsl */ `
in vec2 vUv; out vec4 o; uniform sampler2D tMap,tAo,tBeam,tBloom; uniform vec3 uSun; uniform float uExposure,uTime,uDim;${DEPTH}${BAD_GLSL}
vec2 half2(float z){ vec2 n=vec2(textureSize(tAo,0)), q=vUv*n-.5, b=floor(q), f=q-b, s=vec2(0.); float w=0.; for(int i=0;i<4;i++){ vec2 k=vec2(i&1,i>>1); ivec2 t=ivec2(clamp(b+k,vec2(0.),n-1.)); vec4 a=texelFetch(tAo,t,0); float g=(k.x>.5?f.x:1.-f.x)*(k.y>.5?f.y:1.-f.y)+.02; g/=.002+abs(a.g-z)/z; s+=g*vec2(a.r,texelFetch(tBeam,t,0).r); w+=g; } return s/w; }
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 aces(vec3 v){ v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a=v*(v+.0245786)-.000090537, b=v*(.983729*v+.4329510)+.238081; v=a/b; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.); }
void main(){
  vec3 c=texture(tMap,vUv).rgb, raw=c; vec2 hf=half2(max(-viewPos(vUv).z,.05)); float ao=${look('noao') ? '1.' : 'hf.x'}, l=dot(c,vec3(.3,.6,.1));
  c*=mix(mix(vec3(.10,.09,.085),vec3(1.),ao),vec3(1.),smoothstep(1.2,5.,l)*.6);
  ${look('nobeams') ? '' : 'c+=hf.y*uSun;'}
  ${look('nobloom') ? '' : 'c=mix(c,texture(tBloom,vUv).rgb*.34,.16);'}
  vec2 q=vUv-.5; float vig=1.-dot(q,q)*.95; c*=vig*vig*uExposure*uDim;
  c=aces(c);
  float y=dot(c,vec3(.3,.6,.1)); c=mix(vec3(y),c,1.08);
  c+=vec3(-.006,.0015,.009)*(1.-smoothstep(0.,.35,y)); c=max(c,0.);
  c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));
  c+=(h(gl_FragCoord.xy+fract(uTime)*91.)-.5)*.013;
  o=vec4(bad(c,raw),1.);
}`;

const NO_MIRROR = look('nomirror');
export interface FinishView { scene: THREE.Scene; camera: THREE.PerspectiveCamera; sun: THREE.DirectionalLight; floor: THREE.Mesh; noise: THREE.Texture; exposure: number; time: number; far: number; dim: number; haze: number; }
export class Finish {
  private w = 0;
  private h = 0;
  private main = new THREE.WebGLRenderTarget(4, 4);
  private mirror = new THREE.WebGLRenderTarget(4, 4);
  private ao: THREE.WebGLRenderTarget[] = [];
  private beam: THREE.WebGLRenderTarget[] = [];
  private down: THREE.WebGLRenderTarget[] = [];
  private up: THREE.WebGLRenderTarget[] = [];
  private readonly mirrorCam = new THREE.PerspectiveCamera();
  readonly mirrorUniforms = { tMirror: { value: null as THREE.Texture | null }, uMirrorMat: { value: new THREE.Matrix4() } };
  private readonly depthU = { tDepth: { value: null as THREE.Texture | null }, uInvProj: { value: new THREE.Matrix4() } };
  private readonly mAo = passMaterial(AO, { ...this.depthU, uPx: { value: new THREE.Vector2() }, uScale: { value: 1 } });
  private readonly mBlur = passMaterial(AO_BLUR, { tMap: { value: null }, uDir: { value: new THREE.Vector2() } });
  private readonly mBeam = passMaterial(BEAMS, { ...this.depthU, tSun: { value: null }, tNoise: { value: null }, uSunMat: { value: null }, uCamWorld: { value: null }, uSunDir: { value: new THREE.Vector3() }, uTime: { value: 0 }, uFar: { value: 40 }, uHaze: { value: 1 } });
  private readonly mDown = passMaterial(DOWN, { tMap: { value: null }, uPx: { value: new THREE.Vector2() }, uKnee: { value: 0 } });
  private readonly mUp = passMaterial(UP, { tMap: { value: null }, tBase: { value: null }, uPx: { value: new THREE.Vector2() } });
  private readonly mFinal = passMaterial(FINAL, { tMap: { value: null }, tAo: { value: null }, tBeam: { value: null }, tBloom: { value: null }, uSun: { value: new THREE.Vector3() }, uExposure: { value: 1 }, uTime: { value: 0 }, uDim: { value: 1 }, ...this.depthU });

  setSize(w: number, h: number) {
    if (w === this.w && h === this.h) return;
    this.free();
    this.w = w; this.h = h;
    const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
    this.main = hdr(w, h, { samples: look('nosmooth') ? 0 : 4, depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    this.mirror = hdr(hw, hh, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.ao = [hdr(hw, hh), hdr(hw, hh)];
    this.beam = [hdr(hw, hh), hdr(hw, hh)];
    let [x, y] = [hw, hh];
    for (let i = 0; i < 6 && Math.min(x, y) > 8; i++) {
      this.down.push(hdr(x, y));
      this.up.push(hdr(x, y));
      x = Math.ceil(x / 2); y = Math.ceil(y / 2);
    }
    this.mirrorUniforms.tMirror.value = this.mirror.texture;
  }
  ready(scene: THREE.Scene, camera: THREE.Camera, extra: THREE.Object3D): Promise<unknown> {
    return Promise.all([precompile([this.mAo, this.mBlur, this.mBeam, this.mDown, this.mUp], this.main), precompile([this.mFinal], null), precompile(scene, this.main, camera), precompile(extra, this.main, camera, scene)]);
  }
  private free() {
    this.main.depthTexture?.dispose();
    for (const t of [this.main, this.mirror, ...this.ao, ...this.beam, ...this.down, ...this.up]) t.dispose();
    this.ao = []; this.beam = []; this.down = []; this.up = [];
  }

  private reflect(v: FinishView) {
    const r = gpu(), c = v.camera, m = this.mirrorCam, e = c.matrixWorld.elements;
    const pos = new THREE.Vector3().setFromMatrixPosition(c.matrixWorld), look = new THREE.Vector3(-e[8], -e[9], -e[10]), up = new THREE.Vector3(e[4], e[5], e[6]);
    pos.y *= -1; look.y *= -1; up.y *= -1;
    m.up.copy(up);
    m.position.copy(pos);
    m.lookAt(pos.clone().add(look));
    m.projectionMatrix.copy(c.projectionMatrix);
    m.projectionMatrix.elements[8] *= -1;
    m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
    m.updateMatrixWorld();
    this.mirrorUniforms.uMirrorMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    v.floor.visible = false;
    r.setRenderTarget(this.mirror);
    r.clear(true, true, false);
    if (NO_MIRROR) { v.floor.visible = true; return; }
    r.render(v.scene, m);
    v.floor.visible = true;
  }

  render(v: FinishView) {
    const r = gpu(), { w, h } = this, hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
    v.camera.updateMatrixWorld();
    this.reflect(v);
    r.setRenderTarget(this.main);
    r.clear(true, true, false);
    r.render(v.scene, v.camera);
    this.depthU.tDepth.value = this.main.depthTexture;
    this.depthU.uInvProj.value.copy(v.camera.projectionMatrixInverse);

    this.mAo.uniforms.uPx.value.set(1 / hw, 1 / hh);
    this.mAo.uniforms.uScale.value = v.camera.projectionMatrix.elements[5] / 2;
    blit(this.mAo, this.ao[0]);
    this.blur(this.ao, hw, hh, 1);

    const b = this.mBeam.uniforms, map = v.sun.shadow.map;
    if (map) {
      b.tSun.value = map.texture; b.tNoise.value = v.noise; b.uSunMat.value = v.sun.shadow.matrix; b.uCamWorld.value = v.camera.matrixWorld;
      b.uSunDir.value.copy(v.sun.position).sub(v.sun.target.position).normalize();
      b.uTime.value = v.time; b.uFar.value = v.far; b.uHaze.value = v.haze;
      blit(this.mBeam, this.beam[0]);
      this.blur(this.beam, hw, hh, 1);
      this.blur(this.beam, hw, hh, 2);
    }

    let src = this.main.texture, sw = w, sh = h;
    this.down.forEach((t, i) => {
      this.mDown.uniforms.tMap.value = src;
      this.mDown.uniforms.uPx.value.set(1 / sw, 1 / sh);
      this.mDown.uniforms.uKnee.value = i ? 0 : 0.75;
      blit(this.mDown, t);
      src = t.texture; sw = t.width; sh = t.height;
    });
    for (let i = this.down.length - 2; i >= 0; i--) {
      this.mUp.uniforms.tMap.value = src; this.mUp.uniforms.tBase.value = this.down[i].texture;
      this.mUp.uniforms.uPx.value.set(1 / sw, 1 / sh);
      blit(this.mUp, this.up[i]);
      src = this.up[i].texture; sw = this.up[i].width; sh = this.up[i].height;
    }
    const f = this.mFinal.uniforms, k = v.sun.intensity;
    f.tMap.value = this.main.texture; f.tAo.value = this.ao[0].texture; f.tBeam.value = this.beam[0].texture; f.tBloom.value = src;
    f.uSun.value.set(v.sun.color.r * k, v.sun.color.g * k, v.sun.color.b * k);
    f.uExposure.value = v.exposure; f.uTime.value = v.time; f.uDim.value = v.dim;
    blit(this.mFinal, null, w, h);
  }
  private blur(pair: THREE.WebGLRenderTarget[], w: number, h: number, step: number) {
    const u = this.mBlur.uniforms;
    u.tMap.value = pair[0].texture; u.uDir.value.set(step / w, 0);
    blit(this.mBlur, pair[1]);
    u.tMap.value = pair[1].texture; u.uDir.value.set(0, step / h);
    blit(this.mBlur, pair[0]);
  }
  dispose() {
    this.free();
    this.w = this.h = 0;
    for (const m of [this.mAo, this.mBlur, this.mBeam, this.mDown, this.mUp, this.mFinal]) m.dispose();
  }
}
