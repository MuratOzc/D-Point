import type { Pt } from './grid.ts';

export interface FieldInfo { id: number; edge: number; kind: 0 | 1 | 2 | 3 | 4; }
export class Fields {
  readonly angle: number;
  readonly rowH: number;
  private readonly c: number;
  private readonly s: number;
  private readonly seed: number;
  constructor(angle: number, seed: number, rowH = 178) {
    this.angle = angle;
    this.rowH = rowH;
    this.c = Math.cos(angle);
    this.s = Math.sin(angle);
    this.seed = seed;
  }
  toUV(x: number, z: number): [number, number] {
    const a = x * this.c + z * this.s, b = -x * this.s + z * this.c;
    return [a + 20 * Math.sin(b / 290 + 1), b + 24 * Math.sin(a / 400 + 2)];
  }
  toWorld(u: number, v: number): Pt {
    let a = u, b = v;
    for (let k = 0; k < 6; k++) { const na = u - 20 * Math.sin(b / 290 + 1); b = v - 24 * Math.sin(a / 400 + 2); a = na; }
    return { x: a * this.c - b * this.s, z: a * this.s + b * this.c };
  }
  hash(a: number, b: number, k: number) {
    let h = Math.imul(a + 71, 0x27d4eb2d) ^ Math.imul(b + 137, 0x165667b1) ^ Math.imul(this.seed + k * 101, 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h ^= h >>> 13;
    return (h >>> 0) / 4294967296;
  }
  colW(row: number) { return (0.84 + 0.5 * this.hash(row, 0, 1)) * this.rowH; }
  colOff(row: number) { return this.hash(row, 0, 2) * 1.35 * this.rowH; }
  at(x: number, z: number): FieldInfo {
    const [u, v] = this.toUV(x, z), row = Math.floor(v / this.rowH), w = this.colW(row), uu = u + this.colOff(row), col = Math.floor(uu / w);
    const fv = v - row * this.rowH, fu = uu - col * w, k = this.hash(row, col, 3);
    return { id: this.hash(row, col, 4), edge: Math.min(fv, this.rowH - fv, fu, w - fu), kind: k < 0.3 ? 0 : k < 0.5 ? 1 : k < 0.68 ? 2 : k < 0.9 ? 3 : 4 };
  }
}
