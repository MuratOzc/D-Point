export class Queue {
  on = true;
  private readonly gl: WebGL2RenderingContext;
  private readonly marks: WebGLSync[] = [];
  constructor(gl: WebGL2RenderingContext) { this.gl = gl; }
  mark() {
    const s = this.gl.fenceSync(this.gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (s) this.marks.push(s);
  }
  get depth(): number {
    const { gl, marks } = this;
    while (marks.length && gl.clientWaitSync(marks[0], 0, 0) !== gl.TIMEOUT_EXPIRED) gl.deleteSync(marks.shift()!);
    return marks.length;
  }
  get full(): boolean { return this.on && this.depth > 2; }
}
