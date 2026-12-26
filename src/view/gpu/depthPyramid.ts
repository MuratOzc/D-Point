export const W = 128, H = 72;
const L1W = 64, L1H = 36;
const L2W = 32, L2H = 18;
const L3W = 16, L3H = 9;
const L4W = 8, L4H = 5;

export class DepthPyramid {
  readonly base = new Float32Array(W * H);
  private readonly l1 = new Float32Array(L1W * L1H);
  private readonly l2 = new Float32Array(L2W * L2H);
  private readonly l3 = new Float32Array(L3W * L3H);
  private readonly l4 = new Float32Array(L4W * L4H);
  private readonly levels: readonly Float32Array[];
  private readonly ws = [W, L1W, L2W, L3W, L4W] as const;
  private readonly hs = [H, L1H, L2H, L3H, L4H] as const;

  constructor() {
    this.levels = [this.base, this.l1, this.l2, this.l3, this.l4];
  }

  build() {
    this.down(this.base, W, H, this.l1, L1W, L1H);
    this.down(this.l1, L1W, L1H, this.l2, L2W, L2H);
    this.down(this.l2, L2W, L2H, this.l3, L3W, L3H);
    this.down(this.l3, L3W, L3H, this.l4, L4W, L4H);
  }

  private down(src: Float32Array, sw: number, sh: number, dst: Float32Array, dw: number, dh: number) {
    for (let y = 0; y < dh; y++) {
      const sy0 = y * 2, sy1 = sy0 + 1 < sh ? sy0 + 1 : sh - 1;
      const r0 = sy0 * sw, r1 = sy1 * sw, dr = y * dw;
      for (let x = 0; x < dw; x++) {
        const sx0 = x * 2, sx1 = sx0 + 1 < sw ? sx0 + 1 : sw - 1;
        const a = src[r0 + sx0], b = src[r0 + sx1], c = src[r1 + sx0], d = src[r1 + sx1];
        const m1 = a > b ? a : b, m2 = c > d ? c : d;
        dst[dr + x] = m1 > m2 ? m1 : m2;
      }
    }
  }

  covers(x0: number, x1: number, y0: number, y1: number, zMin: number): boolean {
    if (x0 > x1 || y0 > y1) return false;
    const span = (x1 - x0) > (y1 - y0) ? (x1 - x0) : (y1 - y0);
    const lvl = span >= 16 ? 4 : span >= 8 ? 3 : span >= 4 ? 2 : span >= 2 ? 1 : 0;

    const buf = this.levels[lvl], lw = this.ws[lvl], lh = this.hs[lvl];
    const lx0 = x0 >> lvl, lx1 = Math.min(lw - 1, x1 >> lvl);
    const ly0 = y0 >> lvl, ly1 = Math.min(lh - 1, y1 >> lvl);
    let maxZ = 0;
    for (let ly = ly0; ly <= ly1; ly++) {
      const row = ly * lw;
      for (let lx = lx0; lx <= lx1; lx++) {
        const d = buf[row + lx];
        if (d > maxZ) maxZ = d;
      }
    }
    return zMin > maxZ;
  }

}
