import * as THREE from 'three';

const geometry = new THREE.BufferGeometry();
geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
const mesh = new THREE.Mesh(geometry);
mesh.frustumCulled = false;
const scene = new THREE.Scene();
scene.matrixWorldAutoUpdate = false;
scene.add(mesh);
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

export const FULLSCREEN = geometry;
export const FS_VERT = /* glsl */ 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

export function pass(fragmentShader: string, uniforms: Record<string, THREE.IUniform>, defines: Record<string, unknown> = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
}
export function draw(r: THREE.WebGLRenderer, m: THREE.Material, target: THREE.WebGLRenderTarget | null, layer = 0): void {
  const old = r.getRenderTarget(), face = r.getActiveCubeFace(), auto = r.autoClear;
  r.autoClear = false;
  mesh.material = m;
  r.setRenderTarget(target, layer);
  r.render(scene, camera);
  r.setRenderTarget(old, face);
  r.autoClear = auto;
}
export const target = (w: number, h: number, o: THREE.RenderTargetOptions = {}): THREE.WebGLRenderTarget =>
  new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, ...o });
