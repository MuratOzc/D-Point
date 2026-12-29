import * as THREE from 'three';
import { handheld } from '../../core/handheld.ts';
import { grainMap } from './grain.ts';
import { linked } from './linked.ts';
import { breathe } from './pieces.ts';
import { TIERS, type QualityTier, type Step } from './quality.ts';

const WORK = /* glsl */ `
precision highp sampler3D;
varying vec2 vUv;uniform sampler3D tGrain;uniform float seed;
void main(){
  vec3 p=vec3(vUv*7.,seed),a=vec3(0.);
  for(int i=0;i<48;i++){a+=textureLod(tGrain,p*(1.+float(i)*.07),0.).r*vec3(.4,.3,.2);p=p.yzx*mat3(.8,.6,0.,-.6,.8,0.,0.,0.,1.)+sin(a.zxy*1.7+p)*.31;a=fract(a+sqrt(abs(p))*.13);}
  gl_FragColor=vec4(a,1.);
}`;
const SIDE = 1024, BLOCK_MS = 8, SLOW_MS = 35, ALL_MS = 300;

async function probe(r: THREE.WebGLRenderer, live: () => boolean): Promise<number | null> {
  const rt = new THREE.WebGLRenderTarget(SIDE, SIDE, { depthBuffer: false }), px = new Uint8Array(4), scene = new THREE.Scene(), cam = new THREE.Camera();
  const mat = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: WORK, uniforms: { tGrain: grainMap, seed: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const into = <T>(f: () => T): T => {
    const old = r.getRenderTarget(), shadow = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    r.setRenderTarget(rt);
    try { return f(); } finally { r.setRenderTarget(old); r.shadowMap.autoUpdate = shadow; }
  };
  const run = (n: number) => into(() => {
    const t = performance.now();
    for (let i = 0; i < n; i++) { mat.uniforms.seed.value = i * 0.37; r.render(scene, cam); }
    r.readRenderTargetPixels(rt, 0, 0, 1, 1, px);
    return (performance.now() - t) / n;
  });
  const share = (side: number) => { rt.viewport.set(0, 0, side, side); rt.scissor.copy(rt.viewport); return (SIDE / side) ** 2; };
  try {
    await linked(r, into(() => r.compile(scene, cam)));
    let whole = share(SIDE / 4);
    for (let i = 0; i < 2; i++) { if (!live()) return null; run(1); await breathe(); }
    const small = run(1) * whole;
    whole = share(small > SLOW_MS ? SIDE / 4 : SIDE);
    await breathe();
    if (!live()) return null;
    run(1);
    await breathe();
    if (!live()) return null;
    const n = Math.max(1, Math.min(24, Math.round(BLOCK_MS / run(1))));
    let best = Infinity, spent = 0;
    for (let i = 0; i < 10 && (i < 2 || spent < ALL_MS); i++) {
      await breathe();
      if (!live()) return null;
      const ms = run(n);
      best = Math.min(best, ms);
      spent += ms * n;
    }
    return best * whole;
  } finally {
    mesh.geometry.dispose();
    mat.dispose();
    rt.dispose();
  }
}

const COST: [QualityTier, number][] = [['ultra', 20], ['high', 11], ['medium', 0.3], ['low', 0]];
export const lower = (t: QualityTier): QualityTier => TIERS[Math.max(0, TIERS.indexOf(t) - 1)];

export class Adviser {
  private ms: number | null = null;
  private most: QualityTier = 'ultra';
  private asking: Promise<void> | null = null;
  private readonly r: THREE.WebGLRenderer;
  readonly card: string;
  constructor(r: THREE.WebGLRenderer) {
    const gl = r.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
    this.r = r;
    this.card = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  }
  /** The browser draws on the processor. */
  get software(): boolean { return /swiftshader|llvmpipe|software|basic render/i.test(this.card); }
  private get given(): boolean { return handheld() || this.software; }
  get knows(): boolean { return this.ms !== null || this.given; }
  /** A busy card looks slower than it is, never faster: of several tests the best one counts. */
  measure(live: () => boolean, again = false): Promise<void> {
    const gl = this.r.getContext(), there = () => live() && !gl.isContextLost();
    if ((again ? this.given : this.knows) || !there()) return Promise.resolve();
    return this.asking ??= probe(this.r, there).then((ms) => { if (ms !== null && !gl.isContextLost()) this.ms = Math.min(ms, this.ms ?? Infinity); }, () => {}).finally(() => { this.asking = null; });
  }
  tooMuch(t: QualityTier): QualityTier { return this.most = lower(t); }
  get step(): Step {
    if (handheld()) return 'phone';
    const own = this.card;
    if (this.software) return 'low';
    const small = /intel(?!.*\barc\b)|uhd|iris|mali|adreno|vega \d\b|radeon\(tm\) graphics|radeon graphics/i.test(own), cap = (t: QualityTier) => TIERS[Math.min(TIERS.indexOf(t), TIERS.indexOf(this.most), small ? 1 : 3)];
    if (this.ms === null) return cap('high');
    const area = (innerWidth * innerHeight * Math.min(devicePixelRatio, 2) ** 2) / (1920 * 1080);
    for (const [tier, cost] of COST) if (tier === 'low' || this.ms * cost * (0.4 + 0.6 * Math.max(0.6, area)) < (tier === 'ultra' ? 9 : 17)) return cap(tier);
    return 'low';
  }
}
