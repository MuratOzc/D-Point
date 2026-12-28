import * as THREE from 'three';
import { DepthType, N8AOPostPass } from 'n8ao';
import { DEPTH_GLSL, lensOf, reversed } from '../gpu/depth.ts';
import type { Clouds } from '../env/sky/clouds.ts';
import { FS_VERT, FULLSCREEN } from '../env/sky/gpu.ts';
import type { Quality } from '../gpu/quality.ts';
import { Mirror } from '../gpu/mirror.ts';
import { mainView } from '../fx/common.ts';

const FRAG = /* glsl */ `${DEPTH_GLSL}
varying vec2 vUv;
uniform sampler2D aoTex,cloudTex,infoTex;uniform highp sampler2D depthTex;uniform vec2 lowSize,lens;uniform float useAo,useClouds;
void main(){
  float ao=useAo>0.?mix(1.,texture2D(aoTex,vUv).r,useAo):1.;
  vec4 c=vec4(0,0,0,1);
  if(useClouds>0.){
    float z=texelFetch(depthTex,ivec2(gl_FragCoord.xy),0).r;
    float lz=hdSky(z,lens)?60.:min(hdEyeZ(z,lens)*.001,60.);
    vec2 p=vUv*lowSize-.5,f=fract(p);ivec2 b=ivec2(floor(p)),m=ivec2(lowSize)-1;
    vec4 d,w=vec4((1.-f.x)*(1.-f.y),f.x*(1.-f.y),(1.-f.x)*f.y,f.x*f.y);
    vec2 i0=texelFetch(infoTex,clamp(b,ivec2(0),m),0).rg,i1=texelFetch(infoTex,clamp(b+ivec2(1,0),ivec2(0),m),0).rg;
    vec2 i2=texelFetch(infoTex,clamp(b+ivec2(0,1),ivec2(0),m),0).rg,i3=texelFetch(infoTex,clamp(b+ivec2(1,1),ivec2(0),m),0).rg;
    d=abs(vec4(i0.y,i1.y,i2.y,i3.y)-lz)/max(lz,.01);
    if(max(max(d.x,d.y),max(d.z,d.w))<.08)c=texture2D(cloudTex,vUv);
    else if(min(min(d.x,d.y),min(d.z,d.w))>.3&&lz<.7*min(min(i0.x,i1.x),min(i2.x,i3.x)))c=vec4(0,0,0,1);
    else{
      w=(w+.02)/(.02+d*d);
      c=(texelFetch(cloudTex,clamp(b,ivec2(0),m),0)*w.x+texelFetch(cloudTex,clamp(b+ivec2(1,0),ivec2(0),m),0)*w.y
        +texelFetch(cloudTex,clamp(b+ivec2(0,1),ivec2(0),m),0)*w.z+texelFetch(cloudTex,clamp(b+ivec2(1,1),ivec2(0),m),0)*w.w)/(w.x+w.y+w.z+w.w);
    }
  }
  if(c.a*ao>.9995&&dot(c.rgb,vec3(1))<1e-5)discard;
  gl_FragColor=vec4(c.rgb,c.a*ao);
}`;

/** Must draw after all opaque and before every other transparent object, or clouds and occlusion cover smoke and tracers. */
export class Underlay {
  readonly group = new THREE.Group();
  /** Must be null during nested renders such as reflections. */
  target: THREE.WebGLRenderTarget | null = null;
  thermal = false;
  readonly ao: N8AOPostPass | null = null;
  readonly mirror = new Mirror();
  private readonly depth: THREE.WebGLRenderTarget;
  private readonly clouds: Clouds | null;
  private readonly mat: THREE.ShaderMaterial;
  private readonly aoScene = new THREE.Scene();
  private readonly aoEye = new THREE.PerspectiveCamera();
  private readonly dummy = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });

  constructor(scene: THREE.Scene, depth: THREE.WebGLRenderTarget, clouds: Clouds | null, q: Quality, back: boolean) {
    this.depth = depth;
    this.clouds = clouds;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: FS_VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: {
        aoTex: { value: null }, cloudTex: { value: null }, infoTex: { value: null }, depthTex: { value: null }, lowSize: { value: new THREE.Vector2() }, lens: { value: new THREE.Vector2() },
        useAo: { value: 0 }, useClouds: { value: 0 },
      },
    });
    if (q.ao) {
      this.aoScene.fog = scene.fog;
      this.aoEye.matrixAutoUpdate = this.aoEye.matrixWorldAutoUpdate = false;
      const ao = this.ao = new N8AOPostPass(this.aoScene, this.aoEye, 4, 4);
      ao.autoDetectTransparency = false;
      // Set before the passes are built: the library would link them anew in the first frame of the battle.
      if (back) ao.configuration.depthBufferType = DepthType.Reverse;
      ao.setQualityMode(q.levels.ao === 'high' ? 'Medium' : 'Performance');
      Object.assign(ao.configuration, { halfRes: true, aoRadius: 2.6, distanceFalloff: 0.6, intensity: 4, denoiseRadius: 10, renderMode: 1, gammaCorrection: false });
      if (back) ao.configureDenoisePass(DepthType.Reverse, false);
      ao.renderToScreen = false;
    }
    const mesh = new THREE.Mesh(FULLSCREEN, this.mat);
    mesh.frustumCulled = false;
    mesh.onBeforeRender = (r, _s, cam) => this.prepare(r, cam as THREE.PerspectiveCamera);
    this.group.renderOrder = -1e6;
    this.group.add(mesh);
  }
  setSize(w: number, h: number) { this.mirror.setSize(w, h); this.ao?.setSize(w, h); this.clouds?.setSize(w, h); }
  private prepare(r: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera) {
    const u = this.mat.uniforms, src = this.target;
    u.useAo.value = u.useClouds.value = 0;
    if (!src || r.getRenderTarget() !== src) return;
    blitDepth(r, src, this.depth);
    const depth = mainView.depth = this.depth.depthTexture!, back = reversed(r, src), lens = lensOf(cam, back, u.lens.value as THREE.Vector2);
    u.depthTex.value = depth;
    this.mirror.keep(r, cam, src.texture, depth, lens);
    if (this.ao && !this.thermal) {
      this.look(cam, back);
      this.ao.setDepthTexture(depth);
      this.ao.render(r, this.dummy, this.dummy);
      u.aoTex.value = this.ao.outputTargetInternal.texture;
      u.useAo.value = 1;
    }
    const c = this.clouds?.render(r, cam, depth, lens, src.width, src.height);
    if (c) {
      u.cloudTex.value = c.color;
      u.infoTex.value = c.info;
      u.lowSize.value.set((c.color.image as { width: number }).width, (c.color.image as { height: number }).height);
      u.useClouds.value = 1;
    }
    r.setRenderTarget(src);
  }
  private look(cam: THREE.PerspectiveCamera, back: boolean) {
    const eye = this.aoEye, e = eye.projectionMatrix.copy(cam.projectionMatrix).elements;
    if (back) { e[10] = (-1 - e[10]) / 2; e[14] = -e[14] / 2; }
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    eye.matrixWorld.copy(cam.matrixWorld);
    eye.matrixWorldInverse.copy(cam.matrixWorldInverse);
    eye.near = cam.near;
    eye.far = cam.far;
  }
  dispose() {
    this.group.removeFromParent();
    this.mat.dispose();
    this.dummy.dispose();
    this.mirror.dispose();
    if (!this.ao) return;
    for (const v of Object.values(this.ao)) if (v && typeof v === 'object' && v !== this.aoScene && 'dispose' in v && typeof v.dispose === 'function') v.dispose();
  }
}

export function blitDepth(r: THREE.WebGLRenderer, from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget): void {
  const gl = r.getContext() as WebGL2RenderingContext;
  const fbo = (t: THREE.WebGLRenderTarget) => (r.properties.get(t) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer;
  r.setRenderTarget(to);
  r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo(from));
  r.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fbo(to));
  gl.blitFramebuffer(0, 0, from.width, from.height, 0, 0, to.width, to.height, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
  r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null as unknown as WebGLFramebuffer);
  r.setRenderTarget(from);
}
