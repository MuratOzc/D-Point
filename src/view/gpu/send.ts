import * as THREE from 'three';
import { drop } from './drop.ts';

/** Sends one rectangle of a texture's own data to the graphics card. `needsUpdate` sends all of it, and `copyTextureToTexture` of three asks the driver for its state and so waits for every picture still in the queue. */
export function send(r: THREE.WebGLRenderer, t: THREE.DataTexture, x: number, y: number, w: number, h: number, mips = false): void {
  const gl = r.getContext() as WebGL2RenderingContext, { data, width } = t.image as unknown as { data: ArrayBufferView; width: number };
  const format = t.format === THREE.RedFormat ? gl.RED : t.format === THREE.RedIntegerFormat ? gl.RED_INTEGER : t.format === THREE.RGIntegerFormat ? gl.RG_INTEGER : gl.RGBA, type = t.type === THREE.FloatType ? gl.FLOAT : t.type === THREE.UnsignedIntType ? gl.UNSIGNED_INT : t.type === THREE.UnsignedShortType ? gl.UNSIGNED_SHORT : gl.UNSIGNED_BYTE;
  r.initTexture(t);
  r.state.activeTexture(gl.TEXTURE0);
  r.state.bindTexture(gl.TEXTURE_2D, (r.properties.get(t) as { __webglTexture: WebGLTexture }).__webglTexture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.pixelStorei(gl.UNPACK_ROW_LENGTH, width);
  gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x);
  gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, format, type, data);
  gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
  gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
  gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
  if (mips) gl.generateMipmap(gl.TEXTURE_2D);
  r.state.unbindTexture();
}
/** Resolves when the graphics card has done all it was given. Sending more to a card that lags behind stops the page until it has caught up. */
export async function caughtUp(r: THREE.WebGLRenderer): Promise<void> {
  const gl = r.getContext() as WebGL2RenderingContext, mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), late = performance.now() + 5000;
  if (!mark) return;
  gl.flush();
  while (!document.hidden && !gl.isContextLost() && performance.now() < late && gl.getSyncParameter(mark, gl.SYNC_STATUS) !== gl.SIGNALED) await new Promise((f) => { setTimeout(f, 4); });
  gl.deleteSync(mark);
}
export function letGo(a: THREE.BufferAttribute): void { a.onUpload(function (this: THREE.BufferAttribute) { this.array = new Uint8Array(0); }); }
/** Like `letGo`, for numbers that no other shape shares. */
export function giveBack(a: THREE.BufferAttribute): void { a.onUpload(function (this: THREE.BufferAttribute) { drop(this.array); this.array = new Uint8Array(0); }); }
export class Lines {
  private readonly t: THREE.DataTexture;
  private readonly width: number;
  private readonly marks: Uint8Array;
  private any = false;
  constructor(t: THREE.DataTexture) { const { width, height } = t.image as { width: number; height: number }; this.t = t; this.width = width; this.marks = new Uint8Array(height); t.needsUpdate = true; }
  touch(at: number) { this.marks[Math.floor(at / this.width)] = 1; this.any = true; }
  send(r: THREE.WebGLRenderer) {
    if (!this.any) return;
    this.any = false;
    const { marks } = this;
    for (let a = 0; a < marks.length; a++) {
      if (!marks[a]) continue;
      let b = a;
      while (b < marks.length && marks[b]) marks[b++] = 0;
      send(r, this.t, 0, a, this.width, b - a);
      a = b;
    }
  }
}
