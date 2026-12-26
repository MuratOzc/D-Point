export interface Dirty { i0: number; j0: number; i1: number; j1: number; }

export class Halved {
  readonly n: number;
  readonly data: Uint8Array<ArrayBuffer>;
  private readonly from: Uint8Array;
  private readonly full: number;
  constructor(from: Uint8Array, full: number) {
    this.from = from;
    this.full = full;
    this.n = Math.ceil(full / 2);
    this.data = new Uint8Array(this.n * this.n * 4);
    this.draw({ i0: 0, j0: 0, i1: full - 1, j1: full - 1 });
  }
  draw(d: Dirty): Dirty {
    const { n, data, from, full } = this, out = { i0: d.i0 >> 1, j0: d.j0 >> 1, i1: d.i1 >> 1, j1: d.j1 >> 1 };
    for (let j = out.j0; j <= out.j1; j++) for (let i = out.i0; i <= out.i1; i++) {
      const a = (2 * j * full + 2 * i) * 4, right = 2 * i + 1 < full ? 4 : 0, down = 2 * j + 1 < full ? full * 4 : 0;
      for (let k = 0; k < 4; k++) data[(j * n + i) * 4 + k] = (from[a + k] + from[a + right + k] + from[a + down + k] + from[a + right + down + k] + 2) >> 2;
    }
    return out;
  }
}
