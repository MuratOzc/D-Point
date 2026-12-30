import * as THREE from 'three';

const pictures = new WeakSet<THREE.WebGLRenderTarget>();
const UNITS = 100;
const plain = new WeakMap<THREE.WebGLRenderer, { setTarget: THREE.WebGLRenderer['setRenderTarget']; offset: WebGLRenderingContextBase['polygonOffset'] }>();

export const picture = <T extends THREE.WebGLRenderTarget>(t: T): T => { pictures.add(t); return t; };
export const reversed = (r: THREE.WebGLRenderer, t: THREE.WebGLRenderTarget | null): boolean => r.capabilities.reverseDepthBuffer && t !== null && pictures.has(t);

export function followTargets(r: THREE.WebGLRenderer): void {
  if (!r.capabilities.reverseDepthBuffer) return;
  const gl = r.getContext(), depth = r.state.buffers.depth, setFunc = depth.setFunc, own = plain.get(r) ?? { setTarget: r.setRenderTarget, offset: gl.polygonOffset.bind(gl) }, { setTarget, offset } = own;
  plain.set(r, own);
  let factor = 0, units = 0;
  const lay = () => { if (depth.getReversed()) offset(-factor, -units * UNITS); else offset(factor, units); };
  gl.polygonOffset = (f, u) => { factor = f; units = u; lay(); };
  depth.setFunc = (f) => { setFunc(f === THREE.EqualDepth && depth.getReversed() ? THREE.NotEqualDepth : f); };
  const turn = (on: boolean) => {
    if (depth.getReversed() === on) return;
    depth.setReversed(on);
    gl.clearDepth(on ? 0 : 1);
    lay();
  };
  r.setRenderTarget = (t, ...at) => { turn(reversed(r, t as THREE.WebGLRenderTarget | null)); setTarget.call(r, t, ...at); };
  turn(false);
}

export function nearFor(near: number, fov: number, cabin: boolean, back: boolean): number {
  if (back || cabin) return near;
  const zoom = 0.6 / Math.tan((fov * Math.PI) / 360);
  return zoom > 1.5 ? Math.max(near, Math.min(0.75, 0.25 * zoom ** 0.8)) : near;
}

export function lensOf(cam: THREE.Camera, back: boolean, into: THREE.Vector2): THREE.Vector2 {
  const a = cam.projectionMatrix.elements[10], b = cam.projectionMatrix.elements[14];
  return back ? into.set(-2 / b, (a + 1) / b) : into.set(2 / b, (a - 1) / b);
}
export const DEPTH_GLSL = /* glsl */ `
float hdEyeZ(highp float z,highp vec2 lens){return 1./(z*lens.x+lens.y);}
bool hdSky(highp float z,highp vec2 lens){return lens.x>0.?z<=0.:z>=1.;}
`;
export const REVERSED = '(projectionMatrix[3][2]>0.)';
export const KEEP_NEAR = /* glsl */ `
if(${REVERSED}){if(projectionMatrix[3][2]<.3)gl_Position.z=min(gl_Position.z,gl_Position.w);}
else if(projectionMatrix[3][2]>-.6)gl_Position.z=max(gl_Position.z,-gl_Position.w);`;
