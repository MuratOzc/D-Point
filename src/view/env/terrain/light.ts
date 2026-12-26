import type { GameMap } from '../../../world/map.ts';
import { workshop } from '../workshop.ts';
import { enc, normals, shade, type Heights, type Shade } from './shade.ts';

const SHEER = 0.9;
const bare = ({ n, cell, data }: Heights): Heights => ({ n, cell, data });
const coming = new WeakMap<GameMap, Promise<void>>(), made = new WeakMap<GameMap, Shade>();
export function loadLight(map: GameMap): Promise<void> {
  if (made.has(map)) return Promise.resolve();
  let p = coming.get(map);
  if (!p) coming.set(map, p = workshop.light(bare(map.core), bare(map.coarse)).then((s) => { made.set(map, s); }, () => {}).finally(() => { coming.delete(map); }));
  return p;
}

export class TerrainLight {
  readonly core: Uint8Array;
  readonly coarse: Uint8Array;
  private readonly map: GameMap;
  private readonly open: Float32Array;
  private readonly walled: Uint32Array;
  constructor(map: GameMap) {
    this.map = map;
    const { n } = map.core, own = made.get(map) ?? shade(map.core, map.coarse);
    made.delete(map);
    this.open = own.open;
    this.core = own.core;
    this.coarse = own.coarse;
    this.walled = this.atWalls();
    this.level(0, 0, n - 1, n - 1);
  }
  normals(i0: number, j0: number, i1: number, j1: number) {
    normals(this.map.core, this.open, this.core, i0, j0, i1, j1);
    this.level(i0, j0, i1, j1);
  }
  private atWalls(): Uint32Array {
    const { n, cell, half } = this.map.core, set = new Set<number>();
    for (const l of this.map.ledges) {
      const at = (v: number) => Math.round((v + half) / cell);
      for (let u = -l.half; u <= l.half; u += cell / 2) for (let w = -l.depth - cell; w <= cell * 1.5; w += cell / 2) {
        const i = at(l.prop.x + u * l.cos + w * l.sin), j = at(l.prop.z - u * l.sin + w * l.cos);
        if (i > 0 && j > 0 && i < n - 1 && j < n - 1) set.add(j * n + i);
      }
    }
    return Uint32Array.from(set).sort();
  }
  private level(i0: number, j0: number, i1: number, j1: number) {
    const { n, cell, half } = this.map.core, { map, core: out, walled } = this, H = (i: number, j: number) => map.height(i * cell - half, j * cell - half);
    let k = 0, end = walled.length;
    while (k < end) { const m = (k + end) >> 1; if (walled[m] < j0 * n) k = m + 1; else end = m; }
    for (; k < walled.length && walled[k] < (j1 + 1) * n; k++) {
      const o = walled[k], i = o % n, j = (o - i) / n;
      if (i < i0 || i > i1) continue;
      const y = H(i, j), near = (v: number) => (Math.abs(v - y) > SHEER ? y : v), x = (near(H(i - 1, j)) - near(H(i + 1, j))) / (2 * cell), z = (near(H(i, j - 1)) - near(H(i, j + 1))) / (2 * cell), l = 1 / Math.sqrt(x * x + z * z + 1);
      out[o * 4] = enc(x * l);
      out[o * 4 + 1] = enc(z * l);
    }
  }
}
