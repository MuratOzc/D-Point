import * as THREE from 'three';
import { DEPTH_GLSL } from '../gpu/depth.ts';
import { ENOUGH } from '../gpu/quality.ts';
import { OUT, premultiplied, type FxUniforms } from './common.ts';

export const FULL_VERT = /* glsl */ `varying vec2 vUv; void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;
export function fullTriangle(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  return g;
}
const UPSAMPLE = /* glsl */ `${DEPTH_GLSL}
uniform sampler2D uTex; uniform highp sampler2D uDepth; uniform vec2 uLow,uRes,uLens; uniform float uDepthOn; varying vec2 vUv;
float lin(ivec2 p){float z=texelFetch(uDepth,clamp(p,ivec2(0),ivec2(uRes)-1),0).r;return hdEyeZ(z,uLens);}
void main(){
  vec2 f=vUv*uLow-.5; ivec2 b=ivec2(floor(f+.5-.5*REACH)); float z=uDepthOn>.5?lin(ivec2(gl_FragCoord.xy)):1.,ws=0.; vec4 c=vec4(0.);
  for(int j=0;j<TAPS;j++)for(int i=0;i<TAPS;i++){
    ivec2 q=b+ivec2(i,j); vec2 d=max((.5*REACH+.5)-abs(f-vec2(q)),0.); float w=d.x*d.y+1e-4; q=clamp(q,ivec2(0),ivec2(uLow)-1);
    if(uDepthOn>.5){float zi=lin(ivec2((vec2(q)+.5)/uLow*uRes));w/=.04+abs(z-zi)/z;}
    c+=texelFetch(uTex,q,0)*w; ws+=w;
  }
  gl_FragColor=c/ws;
  if(gl_FragColor.a<.002&&dot(gl_FragColor.rgb,vec3(1.))<.002)discard;
  ${OUT}
}`;

const _c = new THREE.Color();
export class LowRes {
  readonly mesh: THREE.Mesh;
  readonly size = { value: new THREE.Vector2(1, 1) };
  private rt: THREE.WebGLRenderTarget | null = null;
  private readonly tex = { value: null as THREE.Texture | null };
  private readonly u: FxUniforms;
  private readonly outputs: number;
  constructor(u: FxUniforms, order: number, { outputs = 1, smooth = false } = {}) {
    this.u = u;
    this.outputs = outputs;
    this.mesh = new THREE.Mesh(fullTriangle(), new THREE.ShaderMaterial({ vertexShader: FULL_VERT, fragmentShader: UPSAMPLE, uniforms: { ...u, uTex: this.tex, uLow: this.size }, defines: smooth ? { TAPS: 3, REACH: '2.' } : { TAPS: 2, REACH: '1.' }, depthTest: false, ...premultiplied }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
  }
  get textures(): THREE.Texture[] { return this.rt?.textures ?? []; }
  draw(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera, scale: number, wipe = false) {
    const res = this.u.uRes.value, k = Math.min(scale, ENOUGH / res.x), w = Math.max(64, Math.ceil(res.x * k)), h = Math.max(36, Math.ceil(res.y * k));
    this.rt ??= new THREE.WebGLRenderTarget(w, h, { count: this.outputs, type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.rt.setSize(w, h);
    this.size.value.set(w, h);
    const prev = r.getRenderTarget(), shadow = r.shadowMap.autoUpdate, alpha = r.getClearAlpha(), auto = r.autoClear;
    r.getClearColor(_c);
    r.shadowMap.autoUpdate = false;
    r.autoClear = true;
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(this.rt);
    r.render(scene, cam);
    if (wipe) r.clear();
    r.setRenderTarget(prev);
    r.setClearColor(_c, alpha);
    r.autoClear = auto;
    r.shadowMap.autoUpdate = shadow;
    this.tex.value = this.rt.texture;
  }
  dispose() { this.rt?.dispose(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
