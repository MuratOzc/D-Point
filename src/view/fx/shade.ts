import * as THREE from 'three';
import { FX_PARS, HAZE, type FxUniforms } from './common.ts';
import { FULL_VERT, fullTriangle } from './lowres.ts';

const DEPTHS = 'vec4(1.2,3.6,9.,24.)';
export const SHADE_GLSL = /* glsl */ `
uniform highp sampler2D uShadeNear,uShadeSum; uniform vec3 uShadeX,uShadeY,uShadeZ; uniform vec4 uShadeBox; uniform float uShadeTop;
vec3 shadeAt(vec3 p){return vec3(dot(uShadeX,p)-uShadeBox.x,dot(uShadeY,p)-uShadeBox.y,dot(uShadeZ,p)-uShadeTop);}
float shadeTau(vec3 p){
  if(uShadeBox.w<.5)return 0.;
  vec3 q=shadeAt(p); vec2 uv=q.xy*uShadeBox.z,e=1.-smoothstep(vec2(.42),vec2(.49),abs(uv)); float in1=e.x*e.y;
  if(in1<=0.)return 0.;
  float d=textureLod(uShadeNear,uv+.5,0.).r-q.z;
  if(d<=0.)return 0.;
  vec4 s=textureLod(uShadeSum,uv+.5,0.),k=${DEPTHS};
  return in1*(d<k.x?s.x*d/k.x:d<k.y?mix(s.x,s.y,(d-k.x)/(k.y-k.x)):d<k.z?mix(s.y,s.z,(d-k.y)/(k.z-k.y)):mix(s.z,s.w,min((d-k.z)/(k.w-k.z),1.)));
}
float shadeLight(float tau){return .82*exp(-tau)+.18*exp(-.22*tau);}
float spriteTau(float alpha,float opac){return -log(1.-min(alpha*.9,.94)*min(1.,alpha*1.9))*opac;}`;

const SPLAT_VERT = /* glsl */ `
attribute vec4 iA,iC,iE; uniform float uShadeSize; varying vec2 vP; flat varying vec3 vS;
${SHADE_GLSL}
void main(){
  float size=iA.w*.86,texel=1.5/(uShadeBox.z*uShadeSize),r=max(size,texel),tau=spriteTau(iC.a,iE.z)*(size*size)/(r*r);
  vec3 q=shadeAt(iA.xyz);
  vP=position.xy; vS=vec3(q.z,r,tau);
  gl_Position=iE.x>.5||tau<.02?vec4(2.,2.,2.,1.):vec4((q.xy+position.xy*r)*uShadeBox.z*2.,0.,1.);
}`;
const NEAR_FRAG = /* glsl */ `varying vec2 vP; flat varying vec3 vS;
void main(){float r=dot(vP,vP); if(r>.9)discard; gl_FragColor=vec4(vS.x+vS.y*.8*sqrt(1.-r),0.,0.,1.);}`;
const SUM_FRAG = /* glsl */ `varying vec2 vP; flat varying vec3 vS; uniform highp sampler2D uNearNow;
void main(){
  float r=dot(vP,vP); if(r>1.)discard;
  float h=vS.y*.8*sqrt(1.-r)+.05,c=texelFetch(uNearNow,ivec2(gl_FragCoord.xy),0).r-vS.x; vec4 k=${DEPTHS};
  gl_FragColor=vS.z*(1.-r)*sqrt(1.-r)*vec4(smoothstep(c-h,c+h,k.x),smoothstep(c-h,c+h,k.y),smoothstep(c-h,c+h,k.z),1.);
}`;
const CAST_FRAG = /* glsl */ `
${HAZE}${FX_PARS}${SHADE_GLSL}
uniform mat4 uCamW; uniform vec2 uTan; uniform float uShare; varying vec2 vUv;
void main(){
  float z=sceneZ(); if(z>uShadeBox.w*3000.)discard;
  vec3 rel=mat3(uCamW)*vec3((vUv*2.-1.)*uTan,-1.)*z,at=cameraPosition+rel,sq=shadeAt(at); vec2 uv=sq.xy*uShadeBox.z; if(max(abs(uv.x),abs(uv.y))>.5)discard;
  if(textureLod(uShadeSum,uv+.5,5.).a<1e-5)discard;
  float light=0.,wide=max(1.3,.008/uShadeBox.z);
  for(int i=0;i<SHADE_TAPS;i++){ float k=float(i),a=k*2.39996; vec2 o=vec2(cos(a),sin(a))*sqrt((k+.5)/float(SHADE_TAPS))*wide; light+=shadeLight(shadeTau(at+uShadeX*o.x+uShadeY*o.y))/float(SHADE_TAPS); }
  if(light>.985)discard;
  vec3 T,I; haze(rel,T,I);
  gl_FragColor=vec4(mix(vec3(1.),vec3(light),uShare*T),1.);
}`;

const _c = new THREE.Color(), NOTHING = new THREE.Color(-1000, 0, 0);
export class Shade {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly scene = new THREE.Scene();
  private readonly spare: THREE.Mesh;
  get passes(): THREE.Object3D[] { return [this.scene, this.spare]; }
  private readonly near: THREE.WebGLRenderTarget;
  private readonly sum: THREE.WebGLRenderTarget;
  private readonly mats: [THREE.ShaderMaterial, THREE.ShaderMaterial];
  private readonly cam = new THREE.Camera();
  private readonly u: FxUniforms;
  private readonly size: number;
  private readonly share = { value: 0.8 };
  private readonly camW = { value: new THREE.Matrix4() };
  private readonly tan = { value: new THREE.Vector2(1, 1) };
  private half = 0;
  constructor(u: FxUniforms, size: number, shapes: readonly THREE.Mesh[], taps = 12) {
    this.u = u;
    this.size = size;
    const target = (type: THREE.TextureDataType, format: THREE.PixelFormat, mip = false) => new THREE.WebGLRenderTarget(size, size, { type, format: format as THREE.AnyPixelFormat, depthBuffer: false, generateMipmaps: mip, minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.near = target(THREE.HalfFloatType, THREE.RedFormat);
    this.sum = target(THREE.HalfFloatType, THREE.RGBAFormat, true);
    u.uShadeNear.value = this.near.texture;
    u.uShadeSum.value = this.sum.texture;
    const splat = (fragmentShader: string, blendEquation: THREE.BlendingEquation) => new THREE.ShaderMaterial({
      vertexShader: SPLAT_VERT, fragmentShader, uniforms: { uShadeX: u.uShadeX, uShadeY: u.uShadeY, uShadeZ: u.uShadeZ, uShadeBox: u.uShadeBox, uShadeTop: u.uShadeTop, uShadeSize: { value: size }, uNearNow: { value: this.near.texture } }, depthTest: false, depthWrite: false, transparent: true, toneMapped: false,
      blending: THREE.CustomBlending, blendEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide,
    });
    this.mats = [splat(NEAR_FRAG, THREE.MaxEquation), splat(SUM_FRAG, THREE.AddEquation)];
    this.spare = new THREE.Mesh(fullTriangle(), this.mats[1]);
    for (const s of shapes) { const m = new THREE.Mesh(s.geometry, this.mats[0]); m.frustumCulled = false; this.scene.add(m); }
    this.mesh = new THREE.Mesh(fullTriangle(), new THREE.ShaderMaterial({
      vertexShader: FULL_VERT, fragmentShader: CAST_FRAG, uniforms: { ...u, uCamW: this.camW, uTan: this.tan, uShare: this.share }, defines: { SHADE_TAPS: taps }, depthTest: false, depthWrite: false, transparent: true, toneMapped: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 12;
    this.mesh.visible = false;
  }

  aim(at: THREE.Vector3, reach: number, on: boolean) {
    const u = this.u, d = u.uSunDir.value, x = u.uShadeX.value.set(d.z, 0, -d.x), y = u.uShadeY.value, box = u.uShadeBox.value;
    this.mesh.visible = on && u.uThermal.value < 0.5;
    if (!on) { box.w = 0; return; }
    if (x.lengthSq() < 1e-6) x.set(1, 0, 0);
    x.normalize();
    y.crossVectors(d, x);
    u.uShadeZ.value.copy(d);
    const want = Math.min(420, Math.max(26, reach));
    if (want > this.half || want < this.half * 0.55) this.half = 26 * 1.35 ** Math.ceil(Math.log(want / 26) / Math.log(1.35));
    const texel = (this.half * 2) / this.size, snap = (v: number) => Math.round(v / texel) * texel;
    box.set(snap(at.dot(x)), snap(at.dot(y)), 1 / (this.half * 2), 1);
    u.uShadeTop.value = Math.round(at.dot(d));
    const s = u.uSunCol.value, a = u.uSky.value, sun = (s.x + s.y + s.z) * Math.max(0.25, d.y), sky = a.x + a.y + a.z;
    this.share.value = sun / Math.max(1e-6, sun + sky);
  }
  render(r: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera, counts: readonly number[]) {
    if (this.u.uShadeBox.value.w < 0.5) return;
    const e = cam.projectionMatrix.elements;
    this.camW.value.copy(cam.matrixWorld);
    this.tan.value.set(1 / e[0], 1 / e[5]);
    const prev = r.getRenderTarget(), shadow = r.shadowMap.autoUpdate, alpha = r.getClearAlpha(), auto = r.autoClear;
    r.getClearColor(_c);
    r.shadowMap.autoUpdate = false;
    r.autoClear = true;
    this.scene.children.forEach((m, i) => { ((m as THREE.Mesh).geometry as THREE.InstancedBufferGeometry).instanceCount = counts[i] ?? 0; m.visible = (counts[i] ?? 0) > 0; });
    for (const [i, rt] of [this.near, this.sum].entries()) {
      for (const m of this.scene.children) (m as THREE.Mesh).material = this.mats[i];
      if (i) r.setClearColor(0x000000, 0); else r.setClearColor(NOTHING, 1);
      r.setRenderTarget(rt);
      r.render(this.scene, this.cam);
    }
    r.setRenderTarget(prev);
    r.setClearColor(_c, alpha);
    r.autoClear = auto;
    r.shadowMap.autoUpdate = shadow;
  }
  dispose() {
    this.near.dispose();
    this.spare.geometry.dispose();
    this.sum.dispose();
    for (const m of this.mats) m.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
