import { ClearPass, Pass, SMAAEffect, type SMAAPreset } from 'postprocessing';
import * as THREE from 'three';
import { draw, pass } from '../env/sky/gpu.ts';

/** Ten bits per colour for pictures that are graded already: half the memory of the bright ones, and finer than the screen. */
export function tenBits(t: THREE.Texture): void {
  t.type = 'UNSIGNED_INT_2_10_10_10_REV' as unknown as THREE.TextureDataType;
  t.internalFormat = 'RGB10_A2';
}

const BLEND = /* glsl */ `
varying vec2 vUv;uniform sampler2D src,weights;uniform vec2 px;
void main(){
  vec4 a=vec4(texture2D(weights,vUv+vec2(px.x,0.)).a,texture2D(weights,vUv+vec2(0.,px.y)).g,texture2D(weights,vUv).br);
  if(dot(a,vec4(1.))<1e-5){gl_FragColor=texture2D(src,vUv);return;}
  bool h=max(a.x,a.z)>max(a.y,a.w);
  vec4 o=h?vec4(a.x,0.,-a.z,0.):vec4(0.,a.y,0.,-a.w);
  vec2 w=h?a.xz:a.yw;
  w/=w.x+w.y;
  gl_FragColor=w.x*texture2D(src,vUv+o.xy*px)+w.y*texture2D(src,vUv+o.zw*px);
}`;

/** Smooths the edges. The first step leaves the pixels that lie on one in a depth buffer, so the costly second step runs for no others. */
export class SmoothPass extends Pass {
  readonly sheet = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  private readonly effect: { edgeDetectionMaterial: THREE.ShaderMaterial & { setSize(w: number, h: number): void }; weightsMaterial: THREE.ShaderMaterial & { setSize(w: number, h: number): void }; dispose(): void };
  private readonly edges: THREE.WebGLRenderTarget;
  private readonly weights: THREE.WebGLRenderTarget;
  private readonly clearEdges = new ClearPass(true, true, false);
  private readonly clearWeights = new ClearPass(true, false, false);
  private readonly blend: THREE.ShaderMaterial;
  constructor(preset: SMAAPreset) {
    super('SmoothPass');
    this.needsSwap = false;
    const effect = this.effect = new SMAAEffect({ preset }) as unknown as SmoothPass['effect'], { edgeDetectionMaterial: edge, weightsMaterial: weigh } = effect;
    const depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedShortType);
    this.edges = new THREE.WebGLRenderTarget(1, 1, { depthTexture });
    this.weights = new THREE.WebGLRenderTarget(1, 1, { depthTexture });
    for (const [m, z, func] of [[edge, '0.0', THREE.AlwaysDepth], [weigh, '0.5', THREE.GreaterDepth]] as const) {
      m.vertexShader = m.vertexShader.replace('position.xy,1.0,1.0', `position.xy,${z},1.0`);
      Object.assign(m, { depthTest: true, depthWrite: m === edge, depthFunc: func });
    }
    for (const c of [this.clearEdges, this.clearWeights]) Object.assign(c, { overrideClearColor: new THREE.Color(0), overrideClearAlpha: 0 });
    tenBits(this.sheet.texture);
    this.blend = pass(BLEND, { src: { value: null }, weights: { value: this.weights.texture }, px: { value: new THREE.Vector2() } });
  }
  override setSize(w: number, h: number): void {
    for (const x of [this.sheet, this.edges, this.weights, this.effect.edgeDetectionMaterial, this.effect.weightsMaterial]) x.setSize(w, h);
    this.blend.uniforms.px.value.set(1 / w, 1 / h);
  }
  override render(r: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget): void {
    const { edgeDetectionMaterial: edge, weightsMaterial: weigh } = this.effect;
    r.state.buffers.depth.setMask(true);
    this.clearEdges.render(r, this.edges, null);
    this.clearWeights.render(r, this.weights, null);
    edge.uniforms.inputBuffer.value = input.texture;
    draw(r, edge, this.edges);
    weigh.uniforms.inputBuffer.value = this.edges.texture;
    draw(r, weigh, this.weights);
    this.blend.uniforms.src.value = input.texture;
    draw(r, this.blend, this.sheet);
  }
  override dispose(): void {
    for (const x of [this.sheet, this.edges, this.weights, this.blend, this.effect, this.effect.edgeDetectionMaterial, this.effect.weightsMaterial]) x.dispose();
  }
}
