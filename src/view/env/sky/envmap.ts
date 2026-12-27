import * as THREE from 'three';
import type { Atmosphere } from './atmosphere.ts';
import { draw, pass, target } from './gpu.ts';

interface Filter {
  readonly _pingPongRenderTarget: THREE.WebGLRenderTarget | null;
  _allocateTargets(): THREE.WebGLRenderTarget;
  _textureToCubeUV(t: THREE.Texture, out: THREE.WebGLRenderTarget): void;
  _blur(t: THREE.WebGLRenderTarget, from: number, to: number, sigma: number, pole: THREE.Vector3): void;
  _lodPlanes: unknown[]; _sigmas: number[];
  _setSize(side: number): void;
  readonly _blurMaterial: THREE.ShaderMaterial; readonly _equirectMaterial: THREE.ShaderMaterial;
}
const COPY = /* glsl */ `varying vec2 vUv;uniform sampler2D src;void main(){gl_FragColor=texture2D(src,vUv);}`;
const WIDE = 1024;
export function envPasses(r: THREE.WebGLRenderer): THREE.ShaderMaterial[] {
  const gen = new THREE.PMREMGenerator(r), f = gen as unknown as Filter;
  gen.compileEquirectangularShader();
  f._setSize(WIDE / 4);
  f._allocateTargets();
  return [pass(COPY, {}), f._equirectMaterial, f._blurMaterial];
}
const PHI = (1 + Math.sqrt(5)) / 2, INV = 1 / PHI;
const POLES = [[-PHI, INV, 0], [PHI, INV, 0], [-INV, 0, PHI], [INV, 0, PHI], [0, PHI, -INV], [0, PHI, INV], [-1, 1, -1], [1, 1, -1], [-1, 1, 1], [1, 1, 1]].map((v) => new THREE.Vector3(...v));

export class EnvMap {
  /** Stays the same object: a new texture would make three look up the program of every material again. */
  readonly texture: THREE.Texture;
  private readonly gen: THREE.PMREMGenerator;
  private readonly front: THREE.WebGLRenderTarget;
  private readonly back: THREE.WebGLRenderTarget;
  private readonly flat = target(WIDE, WIDE / 2, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  private readonly copy = pass(COPY, { src: { value: null } });
  private readonly seldom: boolean;
  private step = 0;
  /** `seldom`: only `rebuild` is used, and between two of them the sheets it works on are given back. */
  constructor(r: THREE.WebGLRenderer, sky: Atmosphere, seldom: boolean) {
    this.seldom = seldom;
    this.gen = new THREE.PMREMGenerator(r);
    sky.equirect(r, this.flat);
    this.front = this.gen.fromEquirectangular(this.flat.texture);
    this.back = (this.gen as unknown as Filter)._allocateTargets();
    this.copy.uniforms.src.value = this.back.texture;
    this.texture = this.front.texture;
  }
  get steps(): number { return (this.gen as unknown as Filter)._lodPlanes.length + 2; }
  advance(r: THREE.WebGLRenderer, sky: Atmosphere) {
    const f = this.gen as unknown as Filter, i = this.step, n = f._lodPlanes.length, old = r.getRenderTarget(), auto = r.autoClear;
    r.autoClear = false;
    if (i === 0) sky.equirect(r, this.flat);
    else if (i === 1) f._textureToCubeUV(this.flat.texture, this.back);
    else if (i <= n) f._blur(this.back, i - 2, i - 1, Math.sqrt(f._sigmas[i - 1] ** 2 - f._sigmas[i - 2] ** 2), POLES[(n - i) % POLES.length]);
    else draw(r, this.copy, this.front);
    r.setRenderTarget(old);
    r.autoClear = auto;
    this.step = (i + 1) % (n + 2);
    return this.step === 0;
  }
  rebuild(r: THREE.WebGLRenderer, sky: Atmosphere) { this.step = 0; while (!this.advance(r, sky)); if (this.seldom) this.rest(); }
  private rest() { for (const x of [this.back, this.flat, (this.gen as unknown as Filter)._pingPongRenderTarget]) x?.dispose(); }
  dispose() {
    this.gen.dispose();
    for (const x of [this.front, this.back, this.flat, this.copy]) x.dispose();
  }
}
