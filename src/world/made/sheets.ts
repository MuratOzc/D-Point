export type Cells = Uint8Array<ArrayBuffer> | Float32Array<ArrayBuffer> | Float64Array<ArrayBuffer>;
export interface Sheet {
  name: string;
  cells: 'u8' | 'f32' | 'f64';
  length: number;
  group: number;
  row: number;
  planes: number;
  up: number[];
  steps?: number;
  first?: number;
}
export interface Head { print: string; sheets: Sheet[]; }

export const MAGIC = 0x314d5044, HEAD_AT = 8;
const ARRAYS = { u8: Uint8Array, f32: Float32Array, f64: Float64Array };
export const guess = (left: number, above: number, corner: number, i: number, j: number): number => (i && j ? left + above - corner : i ? left : above);

function raise(h: Float32Array, { row: n, steps, first }: Sheet) {
  const rest = new Uint16Array(h.buffer), k = 1 / steps!;
  let above = new Int32Array(n), own = new Int32Array(n);
  for (let j = 0, o = 0; o < h.length; j++) {
    for (let i = 0; i < n; i++, o++) {
      const r = rest[o * 2], left = i ? own[i - 1] : 0, base = o ? guess(left, above[i], i ? above[i - 1] : 0, i, j) : first!;
      own[i] = base + ((r >>> 1) ^ -(r & 1));
      h[o] = own[i] * k;
    }
    [above, own] = [own, above];
  }
}

export class Unpacker {
  head: Head | null = null;
  readonly sheets: Record<string, Cells> = {};
  private start = new Uint8Array(HEAD_AT);
  private at = 0;
  private sheet = 0;
  private plane = 0;
  private group = 0;
  private got = 0;
  private all = 1;
  get part(): number { return this.head ? this.got / this.all : 0; }
  push(b: Uint8Array): void {
    let from = 0;
    while (!this.head && from < b.length) from = this.begin(b, from);
    while (this.head && this.sheet < this.head.sheets.length && from < b.length) from = this.fill(b, from, this.head.sheets[this.sheet]);
  }
  done(): Head {
    if (!this.head || this.sheet < this.head.sheets.length) throw new Error('The file of the map is cut short');
    return this.head;
  }
  private begin(b: Uint8Array, from: number) {
    const n = Math.min(this.start.length - this.at, b.length - from);
    this.start.set(b.subarray(from, from + n), this.at);
    this.at += n;
    if (this.at < this.start.length) return from + n;
    if (this.at === HEAD_AT) {
      const v = new DataView(this.start.buffer);
      if (v.getUint32(0, true) !== MAGIC) throw new Error('This is no file of a map');
      const long = new Uint8Array(HEAD_AT + v.getUint32(4, true));
      long.set(this.start);
      this.start = long;
    } else {
      this.head = JSON.parse(new TextDecoder().decode(this.start.subarray(HEAD_AT))) as Head;
      this.all = this.head.sheets.reduce((n, s) => n + s.planes * (s.length * ARRAYS[s.cells].BYTES_PER_ELEMENT) / s.group, 0);
    }
    return from + n;
  }
  private fill(b: Uint8Array, from: number, s: Sheet) {
    const a = (this.sheets[s.name] ??= new ARRAYS[s.cells](s.length)), to = new Uint8Array(a.buffer), groups = to.length / s.group, n = Math.min(groups - this.group, b.length - from), up = s.up.includes(this.plane), back = s.row * s.group;
    if (s.group === 1 && !up) to.set(b.subarray(from, from + n), this.group);
    else for (let k = from, end = from + n, o = this.group * s.group + this.plane; k < end; k++, o += s.group) to[o] = up && o >= back ? b[k] + to[o - back] : b[k];
    this.group += n;
    this.got += n;
    if (this.group === groups) {
      this.group = 0;
      if (++this.plane === s.planes) {
        if (s.steps) raise(a as Float32Array, s);
        this.plane = 0;
        this.sheet++;
      }
    }
    return from + n;
  }
}
