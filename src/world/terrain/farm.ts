import { len, type Pt } from './grid.ts';
import { Fields } from './fields.ts';

export const FARM_SIDE = 24, FARM_CELL = 700, FARM_HALF = (FARM_SIDE * FARM_CELL) / 2;
export const HEDGED = 0.46, TRACKED = 0.3;
export interface Plot { edge: number; kind: 0 | 1 | 2 | 3 | 4; id: number; turned: boolean; copse: boolean; at: number; }
export interface Parcel { row: number; col: number; u: number; v: number; w: number; h: number; angle: number; point(u: number, v: number): Pt; }

const kindOf = (k: number): Plot['kind'] => (k < 0.27 ? 0 : k < 0.44 ? 1 : k < 0.62 ? 2 : k < 0.9 ? 3 : 4);
const bent = (x: number, z: number): readonly [number, number] => [x + 58 * Math.sin(z / 230 + 0.7) + 22 * Math.sin(z / 83 + 2), z + 52 * Math.sin(x / 260 + 1.9) + 20 * Math.sin(x / 91)];

// Hedges, fences and walls inside the border stand on the lines of Fields: the home district keeps those lines, its standing crops and its ploughed plots.
export class Farm {
  readonly table = new Float32Array(FARM_SIDE * FARM_SIDE * 4);
  readonly fields: Fields;
  private readonly own: Fields[] = [];
  constructor(fields: Fields, home: number, lean: (x: number, z: number) => number) {
    this.fields = fields;
    const N = FARM_SIDE, t = this.table, H = (a: number, b: number, k: number) => fields.hash(a, b, k);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = (i + 0.5 + 0.72 * (H(i, j, 51) - 0.5)) * FARM_CELL - FARM_HALF, z = (j + 0.5 + 0.72 * (H(i, j, 52) - 0.5)) * FARM_CELL - FARM_HALF, size = H(i, j, 53);
      t.set([x, z, lean(x, z) + 0.24 * (H(i, j, 54) - 0.5), size < 0.3 ? 84 + 90 * size : size < 0.7 ? 130 + 100 * (size - 0.3) : 215 + 230 * (size - 0.7)], k * 4);
    }
    if (home) for (let a = -home; a <= home; a += 12) for (let b = -home; b <= home; b += Math.abs(a) === home ? 12 : 60) for (const [x, z] of [[a, b], [b, a]]) t[this.district(x, z).k * 4 + 3] = -fields.rowH;
    for (let k = 0; k < N * N; k++) this.own.push(this.home(k) ? fields : new Fields(t[k * 4 + 2], fields.seed, t[k * 4 + 3]));
  }
  private home(k: number) { return this.table[k * 4 + 3] < 0; }
  private district(x: number, z: number): { k: number; rim: number } {
    const N = FARM_SIDE, t = this.table, [px, pz] = bent(x, z), ci = Math.floor((px + FARM_HALF) / FARM_CELL), cj = Math.floor((pz + FARM_HALF) / FARM_CELL);
    let k = 0, best = Infinity, rim = Infinity;
    const near = (visit: (o: number, d: number) => void) => {
      for (let j = Math.max(0, cj - 1); j <= Math.min(N - 1, cj + 1); j++) for (let i = Math.max(0, ci - 1); i <= Math.min(N - 1, ci + 1); i++) { const o = j * N + i; visit(o, (px - t[o * 4]) ** 2 + (pz - t[o * 4 + 1]) ** 2); }
    };
    near((o, d) => { if (d < best) { best = d; k = o; } });
    near((o, d) => { if (o !== k && !(this.home(o) && this.home(k))) rim = Math.min(rim, (d - best) / (2 * len(t[o * 4] - t[k * 4], t[o * 4 + 1] - t[k * 4 + 1]))); });
    return { k, rim };
  }
  private wide(k: number, row: number) { const F = this.fields, h = F.hash(row, 0, 1); return this.home(k) ? F.colW(row) : (0.8 + 1.7 * h * h) * this.table[k * 4 + 3]; }
  private origin(k: number): readonly [number, number] { return this.home(k) ? [0, 0] : [this.table[k * 4], this.table[k * 4 + 1]]; }
  at(x: number, z: number): Plot {
    const { k, rim } = this.district(x, z), home = this.home(k), F = this.fields, [ox, oz] = this.origin(k), [u, v] = this.own[k].toUV(x - ox, z - oz), H = this.own[k].rowH, line = Math.floor(v / H), row = line + (home ? 0 : (k + 1) * 97);
    const w = this.wide(k, row), uu = u + F.hash(row, 0, 2) * 1.35 * H, col = Math.floor(uu / w), fv = v - line * H, fu = uu - col * w, pair = Math.floor(col / 2) * 2, kept = (c: number) => { const q = F.hash(row, c, 3); return q >= (home ? 0.5 : 0.68) && q < 0.9; };
    const copse = !home && F.hash(row, col, 27) < 0.045, own = kept(col), one = !own && !kept(pair) && !kept(pair + 1) && F.hash(row, pair, 31) < 0.3, across = F.hash(row, col, 11) < 0.5, side = across ? fv / H : fu / w, reach = across ? H : w;
    const ends = one ? (col === pair ? fu : w - fu) : Math.min(fu, w - fu), edge = Math.min(rim, fv, H - fv, ends);
    if (one) { const q = F.hash(row, pair, 40); return { edge, kind: kindOf(q >= 0.62 && q < 0.9 ? q - 0.62 : q), id: F.hash(row, pair, 4), turned: false, copse: false, at: k }; }
    if (own && (home || F.hash(row, col, 32) < 0.45)) return { edge, kind: F.hash(row, col, 3) < 0.68 ? 2 : 3, id: F.hash(row, col, 4), turned: (F.hash(row, col, 4) * 7.31) % 1 > 0.5, copse, at: k };
    const halves = F.hash(row, col, 3) < 0.5, n = 2 + Math.floor(4 * F.hash(row, col, 33)), cut = across ? 0.46 : 0.54, part = halves ? (side < cut ? 0 : 1) : Math.floor(side * n), split = halves ? Math.abs(side - cut) : Math.min(part ? side - part / n : 1, part < n - 1 ? (part + 1) / n - side : 1);
    const kind = kindOf(F.hash(row, col, 40 + part)), q = F.hash(row, col, 48 + part);
    return { edge: Math.min(edge, split * reach), kind, id: home && kind === 3 ? (q < 0.5 ? 0.31 + 0.32 * q : 0.52 + 0.22 * q) : q, turned: !across, copse, at: k };
  }
  parcels(reach: number, visit: (p: Parcel) => void): void {
    let done = false;
    for (let k = 0; k < FARM_SIDE * FARM_SIDE; k++) {
      const home = this.home(k), [ox, oz] = this.origin(k), O = this.own[k], h = O.rowH, R = home ? 4200 : FARM_CELL * 1.25;
      if ((home && done) || Math.max(Math.abs(this.table[k * 4]), Math.abs(this.table[k * 4 + 1])) > reach) continue;
      done ||= home;
      for (let line = Math.floor(-R / h); line * h < R; line++) {
        const row = line + (home ? 0 : (k + 1) * 97), w = this.wide(k, row), off = this.fields.hash(row, 0, 2) * 1.35 * h;
        for (let col = Math.floor(-R / w); col * w < R; col++) {
          const point = (u: number, v: number): Pt => { const p = O.toWorld(u, v); return { x: p.x + ox, z: p.z + oz }; }, u = col * w - off, v = line * h, c = point(u + w / 2, v + h / 2), at = this.district(c.x, c.z).k;
          if (at === k || (home && this.home(at))) visit({ row, col, u, v, w, h, angle: O.angle, point });
        }
      }
    }
  }
}

export interface Leader { off(x: number, z: number): number; reach: number; }
export function leanOf(leaders: readonly Leader[], height: (x: number, z: number) => number, loose: (x: number, z: number) => number): (x: number, z: number) => number {
  const along = (f: (x: number, z: number) => number, x: number, z: number, e: number) => Math.atan2(-(f(x + e, z) - f(x - e, z)), f(x, z + e) - f(x, z - e));
  return (x, z) => {
    const near = leaders.map((l) => ({ l, d: Math.abs(l.off(x, z)) / l.reach })).filter((q) => q.d < 1).sort((a, b) => a.d - b.d)[0];
    if (near) return along((p, q) => near.l.off(p, q), x, z, 12);
    const e = 90, steep = Math.hypot(height(x + e, z) - height(x - e, z), height(x, z + e) - height(x, z - e)) / (2 * e);
    return steep > 0.035 ? along(height, x, z, e) : loose(x, z);
  };
}
