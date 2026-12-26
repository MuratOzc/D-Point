import * as THREE from 'three';
import { lookAt } from '../gpu/look.ts';

let shared: THREE.WebGLRenderer | null = null;
let told: ((back: boolean) => void) | null = null, resting = false;
const demands = new Map<object, [number, number]>();

export function gpu(): THREE.WebGLRenderer {
  if (!shared) {
    shared = new THREE.WebGLRenderer({ antialias: false, alpha: true, depth: false, stencil: false, powerPreference: 'high-performance' });
    shared.debug.checkShaderErrors = import.meta.env.DEV;
    shared.setPixelRatio(1);
    shared.setSize(4, 4, false);
    shared.autoClear = false;
    shared.setClearColor(0x000000, 0);
    shared.shadowMap.enabled = true;
    shared.shadowMap.type = THREE.PCFShadowMap;
    lookAt(shared);
    shared.toneMapping = THREE.NoToneMapping;
    shared.info.autoReset = false;
    shared.domElement.addEventListener('webglcontextlost', () => { told?.(false); });
    shared.domElement.addEventListener('webglcontextrestored', () => { told?.(true); });
  }
  return shared;
}

export function hearGpu(f: (back: boolean) => void): void { told = f; }
export function restGpu(on: boolean): void { resting = on; }
/** Nothing can be drawn at present. */
export const gpuOut = (): boolean => resting || shared?.getContext().isContextLost() === true;

export function reserve(owner: object, w: number, h: number): void {
  if (w > 0) demands.set(owner, [w, h]); else demands.delete(owner);
  let mw = 4, mh = 4;
  for (const [dw, dh] of demands.values()) { mw = Math.max(mw, dw); mh = Math.max(mh, dh); }
  const c = gpu().domElement;
  if (c.width !== mw || c.height !== mh) gpu().setSize(mw, mh, false);
}

/** Copies the bottom-left w x h of the shared buffer. Must run in the same task as the render that filled it. */
export function present(ctx: CanvasRenderingContext2D, w: number, h: number, dw: number, dh: number): void {
  if (gpuOut()) return;
  const c = gpu().domElement;
  ctx.drawImage(c, 0, c.height - h, w, h, 0, 0, dw, dh);
}

const idle: (() => void)[] = [];
let pumping = false, hushed = false;
const later = (f: () => void) => {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(f, { timeout: 1500 }); else setTimeout(f, 60);
};
function pump(): void {
  if (hushed) { pumping = false; return; }
  const job = idle.shift();
  if (!job) { pumping = false; return; }
  job();
  later(pump);
}
export function whenIdle(job: () => void): void {
  idle.push(job);
  wake();
}
function wake() {
  if (pumping || hushed || !idle.length) return;
  pumping = true;
  later(pump);
}
export function hush(on: boolean): void {
  if (on === hushed) return;
  hushed = on;
  wake();
}

const tri = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const quadCam = new THREE.Camera();
const quadScene = new THREE.Scene();
const quad = new THREE.Mesh(tri, new THREE.Material());
quad.frustumCulled = false;
quadScene.add(quad);
export const FULLSCREEN_VS = 'out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
export function blit(mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null, w = 0, h = 0): void {
  const r = gpu();
  quad.material = mat;
  r.setRenderTarget(target);
  if (!target) r.setViewport(0, 0, w, h);
  r.render(quadScene, quadCam);
}
async function linked(r: THREE.WebGLRenderer, left: Set<THREE.Material>) {
  for (;;) {
    for (const m of left) if ((r.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram?.isReady() !== false) left.delete(m);
    if (!left.size) return;
    await new Promise((f) => { setTimeout(f, 10); });
  }
}
export function precompile(what: THREE.Object3D | THREE.Material[], target: THREE.WebGLRenderTarget | null, camera: THREE.Camera = quadCam, into: THREE.Scene | null = null): Promise<unknown> {
  const r = gpu();
  if (gpuOut()) return Promise.resolve();
  let o = what as THREE.Object3D;
  if (Array.isArray(what)) { o = new THREE.Scene(); for (const m of what) o.add(new THREE.Mesh(tri, m)); }
  r.setRenderTarget(target);
  // `compileAsync` of three never answers once a lost card has taken its programs away.
  const left = r.compile(o, camera, into as THREE.Scene);
  r.setRenderTarget(null);
  return linked(r, left);
}
export function passMaterial(fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: Partial<THREE.ShaderMaterialParameters> = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULLSCREEN_VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
}
