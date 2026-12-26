import * as THREE from 'three';
import type { QualityTier } from '../../gpu/quality.ts';
import { lightBox, lightMap } from './sunlight.ts';
import { PERIOD, type Cloudscape } from './cloudscape.ts';
import { draw, pass, target } from './gpu.ts';

interface Heights { readonly n: number; readonly cell: number; readonly data: Float32Array; }
export interface Relief { readonly core: Heights; readonly coarse: Heights; }

const CEILING = /* glsl */ `
varying vec2 vUv;uniform highp sampler2D core,coarse;uniform vec2 half_;uniform vec3 sun;
float ground(vec2 p){
  vec2 n=p/half_.x*.5;
  return max(abs(n.x),abs(n.y))<.497?texture2D(core,n+.5).r:texture2D(coarse,clamp(p/half_.y*.5+.5,.001,.999)).r;
}
void main(){
  vec2 c=vUv*2.-1.,d=normalize(sun.xz+1e-6);
  float slope=max(sun.y,.02)/max(length(sun.xz),1e-3),near=-1e4,edge=1.5,far=-1e4,s=9.;
  for(int i=0;i<CEIL_STEPS;i++){
    float drop=s*slope,h=ground(c*half_.x+d*s)-drop;
    if(h>near){near=h;edge=1.2+s*.011;}
    far=max(far,texture2D(coarse,clamp((c*half_.y+d*(s*4.+30.))/half_.y*.5+.5,.001,.999)).r-(s*4.+30.)*slope);
    s*=CEIL_GROW;
  }
  gl_FragColor=vec4(max(near,-900.),edge,max(far,-900.),1.);
}`;
const GATHER = /* glsl */ `
varying vec2 vUv;uniform sampler2D was,next,cColA,cColB;uniform vec4 cWind;uniform float f,cBlend,rest;
void main(){
  vec4 a=mix(texture2D(was,vUv),texture2D(next,vUv),f);
  vec2 u=vUv-cWind.xy/${PERIOD.toFixed(1)};
  a.a=mix(rest,1.,mix(texture2D(cColA,u).r,texture2D(cColB,u).r,cBlend));
  gl_FragColor=a;
}`;
const CEIL_CFG: Record<QualityTier, { n: number; steps: number; grow: string; cycle: number }> = {
  low: { n: 256, steps: 32, grow: '1.225', cycle: 4 },
  medium: { n: 512, steps: 48, grow: '1.148', cycle: 2 },
  high: { n: 1024, steps: 92, grow: '1.075', cycle: 1 },
  ultra: { n: 1024, steps: 92, grow: '1.075', cycle: 1 },
};
export const lightMapPasses = (tier: QualityTier = 'high'): THREE.ShaderMaterial[] => {
  const c = CEIL_CFG[tier];
  return [pass(CEILING, {}, { CEIL_STEPS: c.steps, CEIL_GROW: c.grow }), pass(GATHER, {})];
};

const SLICES = 48;
const half = (h: Heights, skip: number) => {
  const m = Math.floor((h.n - 1) / skip) + 1, out = new Uint16Array(m * m);
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) out[j * m + i] = THREE.DataUtils.toHalfFloat(h.data[j * skip * h.n + i * skip]);
  const t = new THREE.DataTexture(out, m, m, THREE.RedFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
};

export class LightMap {
  readonly map: THREE.WebGLRenderTarget;
  private readonly gather: THREE.ShaderMaterial;
  private readonly ceiling: THREE.ShaderMaterial | null = null;
  private readonly sheets: THREE.WebGLRenderTarget[] = [];
  private readonly heights: THREE.DataTexture[] = [];
  private done = 0;
  private clock = 0;
  private readonly cycleS: number;
  constructor(tier: QualityTier, relief: Relief | null, scape: Cloudscape) {
    const cfg = CEIL_CFG[tier], n = cfg.n;
    this.cycleS = cfg.cycle;
    this.map = target(n, n, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
    this.gather = pass(GATHER, { was: { value: null }, next: { value: null }, f: { value: 0 }, cColA: scape.uniforms.cColA, cColB: scape.uniforms.cColB, cWind: scape.uniforms.cWind, cBlend: scape.uniforms.cBlend, rest: { value: 0 } });
    lightMap.value = this.map.texture;
    lightBox.value.set(0, 0, 1 / PERIOD, 0);
    if (!relief) return;
    const { core, coarse } = relief, a = ((core.n - 1) * core.cell) / 2, b = ((coarse.n - 1) * coarse.cell) / 2;
    this.heights = [half(core, 2), half(coarse, 1)];
    this.ceiling = pass(CEILING, { core: { value: this.heights[0] }, coarse: { value: this.heights[1] }, half_: { value: new THREE.Vector2(a, b) }, sun: { value: new THREE.Vector3() } }, { CEIL_STEPS: cfg.steps, CEIL_GROW: cfg.grow });
    for (let i = 0; i < 3; i++) { const t = target(n, n); t.scissorTest = true; this.sheets.push(t); }
    lightBox.value.set(0.5 / a, 0.5 / b, 1 / PERIOD, 1);
  }
  settle(r: THREE.WebGLRenderer, sun: THREE.Vector3) {
    if (!this.ceiling) return;
    for (let i = 0; i < 2; i++) { this.trace(r, sun, SLICES); this.turn(); }
    this.clock = 0;
  }
  update(r: THREE.WebGLRenderer, sun: THREE.Vector3, dt: number, rest: number) {
    const g = this.gather.uniforms;
    g.rest.value = rest;
    if (this.ceiling) {
      this.clock += dt / this.cycleS;
      if (this.clock >= 1) { this.trace(r, sun, SLICES); this.turn(); this.clock %= 1; }
      this.trace(r, sun, Math.ceil(this.clock * SLICES));
      g.was.value = this.sheets[0].texture;
      g.next.value = this.sheets[1].texture;
      g.f.value = this.clock;
    }
    draw(r, this.gather, this.map);
  }
  private trace(r: THREE.WebGLRenderer, sun: THREE.Vector3, to: number) {
    const t = this.sheets[2], h = t.height;
    if (this.done === 0) this.ceiling!.uniforms.sun.value.copy(sun);
    for (; this.done < to; this.done++) {
      const y = Math.floor((this.done * h) / SLICES);
      t.scissor.set(0, y, t.width, Math.floor(((this.done + 1) * h) / SLICES) - y);
      draw(r, this.ceiling!, t);
    }
  }
  private turn() { this.done = 0; this.sheets.push(this.sheets.shift()!); }
  dispose() {
    if (lightMap.value === this.map.texture) { lightMap.value = null; lightBox.value.set(0, 0, 0, 0); }
    for (const x of [this.map, this.gather, this.ceiling, ...this.sheets, ...this.heights]) x?.dispose();
  }
}
