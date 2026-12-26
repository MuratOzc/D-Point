import type * as THREE from 'three';

const PATIENCE = 6;

export class Reader {
  private readonly r: THREE.WebGLRenderer;
  private readonly gl: WebGL2RenderingContext;
  private readonly from: THREE.WebGLRenderTarget;
  private readonly to: Float32Array;
  private readonly buffer: WebGLBuffer;
  private fence: WebGLSync | null = null;
  private waited = 0;
  constructor(r: THREE.WebGLRenderer, from: THREE.WebGLRenderTarget, to: Float32Array) {
    const gl = r.getContext() as WebGL2RenderingContext;
    this.r = r; this.gl = gl; this.from = from; this.to = to;
    this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.buffer);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, to.byteLength, gl.STREAM_READ);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  }
  get busy(): boolean { return this.fence !== null; }
  ask() {
    const { r, gl, from } = this, was = r.getRenderTarget();
    r.setRenderTarget(from);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.buffer);
    gl.readPixels(0, 0, from.width, from.height, gl.RGBA, gl.FLOAT, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    r.setRenderTarget(was);
    this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    this.waited = 0;
  }
  fetch(dt: number, queued: number) {
    const { gl, fence } = this;
    if (!fence) return false;
    this.waited += dt;
    if ((queued > 0 && this.waited < PATIENCE) || gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return false;
    this.drop();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.buffer);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.to);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    return true;
  }
  drop() { this.gl.deleteSync(this.fence); this.fence = null; }
  dispose() { this.drop(); this.gl.deleteBuffer(this.buffer); }
}
