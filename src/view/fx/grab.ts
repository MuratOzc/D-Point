import * as THREE from 'three';
import { lensOf, reversed } from '../gpu/depth.ts';
import { mainView, type FxUniforms } from './common.ts';

type Format = 'd24' | 'd24s8' | 'd32f';
const depthTexture = (w: number, h: number, f: Format) => {
  const t = new THREE.DepthTexture(w, h, f === 'd24' ? THREE.UnsignedIntType : f === 'd24s8' ? THREE.UnsignedInt248Type : THREE.FloatType);
  t.format = f === 'd24s8' ? THREE.DepthStencilFormat : THREE.DepthFormat;
  t.minFilter = t.magFilter = THREE.NearestFilter;
  return t;
};
export class FrameGrab {
  private target: THREE.WebGLRenderTarget | null = null;
  private format: Format | null = null;
  private failed = false;
  private colorOk = true;
  private readonly size = new THREE.Vector2();
  private readonly u: FxUniforms;
  private readonly colored: boolean;
  constructor(u: FxUniforms, colored: boolean) { this.u = u; this.colored = colored; }

  get color(): THREE.Texture | null { return this.colored && this.colorOk && !this.failed ? (this.target?.texture ?? null) : null; }

  grab(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, wantColor: boolean) {
    const gl = renderer.getContext() as WebGL2RenderingContext, src = renderer.getRenderTarget();
    const size = src ? this.size.set(src.width, src.height) : renderer.getDrawingBufferSize(this.size);
    this.u.uRes.value.copy(size);
    lensOf(camera, reversed(renderer, src), this.u.uLens.value);
    this.u.uDepthOn.value = 0;
    if (this.failed) return false;
    const from = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    const type = src && this.colored ? src.texture.type : THREE.UnsignedByteType, format = this.colored ? THREE.RGBAFormat : THREE.RedFormat;
    if (!this.target || this.target.width !== size.x || this.target.height !== size.y || this.target.texture.type !== type) {
      const guess: Format[] = src?.depthTexture?.type === THREE.FloatType ? ['d32f'] : src && !src.stencilBuffer && src.depthTexture?.format !== THREE.DepthStencilFormat ? ['d24', 'd24s8', 'd32f'] : ['d24s8', 'd24', 'd32f'];
      const tryList = this.format ? [this.format, ...guess] : guess;
      this.format = null;
      for (const f of tryList) {
        this.dispose();
        const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type, format, depthTexture: depthTexture(size.x, size.y, f), depthBuffer: true, stencilBuffer: f === 'd24s8', minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
        renderer.initRenderTarget(rt);
        this.target = rt;
        while (gl.getError() !== gl.NO_ERROR);
        this.blit(renderer, gl, from, gl.DEPTH_BUFFER_BIT);
        if (gl.getError() === gl.NO_ERROR) { this.format = f; break; }
      }
      if (!this.format) { this.failed = true; this.dispose(); return false; }
      if (this.colored) this.blit(renderer, gl, from, gl.COLOR_BUFFER_BIT);
      this.colorOk = gl.getError() === gl.NO_ERROR;
    }
    const mask = (mainView.depth ? 0 : gl.DEPTH_BUFFER_BIT) | (wantColor && this.colored && this.colorOk ? gl.COLOR_BUFFER_BIT : 0);
    if (mask) this.blit(renderer, gl, from, mask);
    this.u.uDepth.value = mainView.depth ?? this.target!.depthTexture;
    this.u.uDepthOn.value = 1;
    return true;
  }
  private blit(renderer: THREE.WebGLRenderer, gl: WebGL2RenderingContext, from: WebGLFramebuffer | null, mask: number) {
    const t = this.target!, to = (renderer.properties.get(t) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
    const scissor = gl.isEnabled(gl.SCISSOR_TEST);
    if (scissor) gl.disable(gl.SCISSOR_TEST);
    gl.blitFramebuffer(0, 0, t.width, t.height, 0, 0, t.width, t.height, mask, gl.NEAREST);
    if (scissor) gl.enable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, from);
  }
  dispose() {
    this.target?.depthTexture?.dispose();
    this.target?.dispose();
    this.target = null;
  }
}
