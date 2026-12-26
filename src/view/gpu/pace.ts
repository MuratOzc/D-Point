import * as THREE from 'three';
import { grainMap } from './grain.ts';
import { handheld } from '../../core/handheld.ts';
import { TIERS, type QualityTier, type Step } from './quality.ts';

const STEPS = [1, 0.92, 0.84, 0.76, 0.69, 0.62, 0.55] as const;
const WINDOW_MS = 500;
const ENOUGH_FPS = 60, LEAST = 440, LEAST_ON_PHONE = 0.76;

interface Timer { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number; }

export class Pace {
  off = false;
  gpuMs = 0;
  strain = 0;
  private judged = 0;
  private fixed = false;
  lines = Infinity;
  private frameMs = 1000 / 60;
  private readonly gl: WebGL2RenderingContext;
  private readonly ext: Timer | null;
  private at = 0;
  private live: WebGLQuery | null = null;
  private readonly waiting: WebGLQuery[] = [];
  private readonly seen: number[] = [];
  private busy = 0;
  private started = 0;
  private from = 0;
  private last = 0;
  private slow = 0;
  private easy = 0;
  private patience = 8;
  private grown = -1e9;
  private built = 0;
  private readonly r: THREE.WebGLRenderer;
  private readonly phone = handheld();

  constructor(r: THREE.WebGLRenderer) {
    this.r = r;
    this.gl = r.getContext() as WebGL2RenderingContext;
    this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2') as Timer | null;
  }
  hold(floor: number, cap: number) {
    const goal = floor || ENOUGH_FPS;
    this.fixed = !floor;
    if (this.fixed) this.at = 0;
    this.frameMs = 1000 / (cap ? Math.min(goal, cap) : goal);
  }
  get scale(): number { return this.off ? 1 : STEPS[this.at]; }
  /** The card could not keep up although the picture was as small as the player allows. */
  get worn(): boolean { return this.strain > 6 && (!this.fixed || this.strain > this.judged * 0.2); }
  reset() { this.at = this.slow = this.easy = this.strain = this.judged = this.from = this.last = 0; this.patience = 8; this.seen.length = 0; }
  begin() {
    this.started = performance.now();
    if (this.off || !this.ext || this.waiting.length > 3) return;
    this.live = this.gl.createQuery();
    if (this.live) this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.live);
  }
  end() {
    this.busy = performance.now() - this.started;
    if (!this.live) return;
    this.gl.endQuery(this.ext!.TIME_ELAPSED_EXT);
    this.waiting.push(this.live);
    this.live = null;
  }
  tick(now: number) {
    if (this.off) return false;
    const gap = now - this.last, { gl } = this;
    this.last = now;
    if (this.ext) {
      const upset = gl.getParameter(this.ext.GPU_DISJOINT_EXT) as boolean;
      while (this.waiting.length && gl.getQueryParameter(this.waiting[0], gl.QUERY_RESULT_AVAILABLE)) {
        const q = this.waiting.shift()!;
        if (!upset) this.seen.push((gl.getQueryParameter(q, gl.QUERY_RESULT) as number) / 1e6);
        gl.deleteQuery(q);
      }
    } else if (gap < 250) this.seen.push(gap > this.frameMs * 1.11 && this.busy > gap * 0.7 ? this.frameMs * 0.75 : gap);
    if (gap > 250 || this.building()) { this.seen.length = 0; this.from = now; }
    if (now - this.from < WINDOW_MS || this.seen.length < 8) return false;
    const list = this.seen.sort((a, b) => a - b), ms = list[(list.length * 0.6) | 0];
    this.seen.length = 0;
    this.from = now;
    this.gpuMs = this.ext ? ms : 0;
    return this.judge(this.ext ? ms : ms > this.frameMs * 1.17 ? ms : ms < this.frameMs * 1.04 ? 0 : this.frameMs * 0.75, now);
  }
  /** Phones build shaders so slowly that the frames meanwhile say nothing about the picture's size. */
  private building() {
    if (!this.phone) return false;
    const n = this.r.info.programs?.length ?? 0, more = n > this.built;
    this.built = n;
    return more;
  }
  private judge(ms: number, now: number) {
    const last = this.fixed ? 0 : STEPS.reduce((a, s, i) => (s * this.lines >= LEAST && (!this.phone || s >= LEAST_ON_PHONE) ? i : a), 0), here = STEPS[this.at], budget = this.frameMs * 0.75, over = this.frameMs * 0.852;
    this.judged += WINDOW_MS / 1000;
    if (ms > over) {
      this.easy = 0;
      this.slow++;
      if (this.at >= last) this.strain += WINDOW_MS / 1000;
      if (this.at >= last || (this.slow < 2 && (this.phone || ms < over * 1.8))) return false;
      const want = here * Math.sqrt(budget / ms);
      let to = this.at + 1;
      while (to < last && STEPS[to] > want) to++;
      if (now - this.grown < 15000) this.patience = Math.min(240, this.patience * 2);
      this.at = to;
      this.slow = 0;
      return true;
    }
    this.slow = 0;
    if (this.at === 0) return false;
    const up = STEPS[this.at - 1];
    this.easy = ms * (up / here) ** 2 < this.frameMs * 0.636 ? this.easy + 1 : 0;
    if (this.easy < this.patience * (this.ext ? 1 : 5)) return false;
    this.easy = 0;
    this.grown = now;
    this.at--;
    return true;
  }
}

const PROBE = /* glsl */ `
precision highp sampler3D;
varying vec2 vUv;uniform sampler3D tGrain;uniform float seed;
void main(){
  vec3 p=vec3(vUv*7.,seed),a=vec3(0.);
  for(int i=0;i<48;i++){a+=textureLod(tGrain,p*(1.+float(i)*.07),0.).r*vec3(.4,.3,.2);p=p.yzx*mat3(.8,.6,0.,-.6,.8,0.,0.,0.,1.)+sin(a.zxy*1.7+p)*.31;a=fract(a+sqrt(abs(p))*.13);}
  gl_FragColor=vec4(a,1.);
}`;
export function probe(r: THREE.WebGLRenderer): number {
  const rt = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false }), px = new Uint8Array(4), scene = new THREE.Scene(), cam = new THREE.Camera(), old = r.getRenderTarget();
  const mat = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: PROBE, uniforms: { tGrain: grainMap, seed: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), shadow = r.shadowMap.autoUpdate;
  mesh.frustumCulled = false;
  scene.add(mesh);
  r.shadowMap.autoUpdate = false;
  let best = Infinity;
  const t0 = performance.now(), run = (n: number) => {
    const t = performance.now();
    r.setRenderTarget(rt);
    for (let i = 0; i < n; i++) { mat.uniforms.seed.value = i * 0.37; r.render(scene, cam); }
    r.readRenderTargetPixels(rt, 0, 0, 1, 1, px);
    return (performance.now() - t) / n;
  };
  run(1);
  const once = run(2), n = Math.max(1, Math.min(24, Math.round(8 / once)));
  for (let i = 0; i < 10 && (i < 2 || performance.now() - t0 < 300); i++) best = Math.min(best, run(n));
  r.setRenderTarget(old);
  r.shadowMap.autoUpdate = shadow;
  mesh.geometry.dispose();
  mat.dispose();
  rt.dispose();
  return best;
}
export const lower = (t: QualityTier): QualityTier => TIERS[Math.max(0, TIERS.indexOf(t) - 1)];

const COST: [QualityTier, number][] = [['ultra', 28], ['high', 14], ['medium', 7.4], ['low', 0]];
export function suggest(r: THREE.WebGLRenderer): Step {
  if (handheld()) return 'phone';
  const gl = r.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info'), name = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return 'low';
  const ms = probe(r), area = (innerWidth * innerHeight * Math.min(devicePixelRatio, 2) ** 2) / (1920 * 1080), small = /intel(?!.*\barc\b)|uhd|iris|mali|adreno|vega \d\b|radeon\(tm\) graphics|radeon graphics/i.test(name);
  for (const [tier, cost] of COST) {
    const need = ms * cost * (0.4 + 0.6 * Math.max(0.6, area));
    if (tier === 'low' || need < (tier === 'ultra' ? 9 : 17)) return small && (tier === 'ultra' || tier === 'high') ? 'medium' : tier;
  }
  return 'low';
}
