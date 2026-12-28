import { Rng } from '../../../core/math.ts';
import { alongX, local, type Pt } from '../../terrain/grid.ts';
import { PAVEMENT, type Road } from '../../design/plan.ts';
import type { Scatter } from '../../design/scatter.ts';
import { inPark } from './cover.ts';
import { H, TINTS, skinFrom, type HouseId, type Tints } from './houses.ts';
import { SQUARE, STATION, TAG, WORKS, type Layout } from './layout.ts';

type Mix = readonly [whole: number, hurt: number, stub: number, gap: number];
interface Row {
  road: Road;
  side: 1 | -1;
  from: number;
  to: number;
  tints: Tints;
  whole: readonly HouseId[];
  hurt: readonly HouseId[];
  mix: Mix;
  set?: number;
}
export interface Gap { x: number; z: number; yaw: number; width: number; walls: boolean; }
export interface Stand { id: HouseId; x: number; z: number; yaw: number; }

const measure = (pts: readonly Pt[]) => { const at = [0]; for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z)); return at; };
const point = (pts: readonly Pt[], at: readonly number[], s: number): Pt => {
  let i = 1;
  while (i < pts.length - 1 && at[i] < s) i++;
  const a = pts[i - 1], b = pts[i], t = (s - at[i - 1]) / Math.max(1e-6, at[i] - at[i - 1]);
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
};

export class Town {
  readonly stands: Stand[] = [];
  readonly gaps: Gap[] = [];
  private readonly s: Scatter;
  private readonly L: Layout;
  private k = 0;
  private readonly dice = new Rng(4719);
  constructor(s: Scatter, L: Layout) { this.s = s; this.L = L; }

  put(id: HouseId, x: number, z: number, yaw: number, tints: Tints, o: { gap?: number; margin?: number; level?: number } = {}) {
    const shape = H[id];
    if (!this.s.building(shape, x, z, yaw, { gap: PAVEMENT, margin: 0, soft: 6, ...o, skin: skinFrom(tints, this.k++), rubble: shape.lost.length > 0 })) return false;
    this.stands.push({ id, x, z, yaw });
    return true;
  }
  private row(r: Row) {
    const pts = r.road.pts, at = measure(pts), len = at[at.length - 1], end = r.to < 0 ? len + r.to : r.to, base = r.road.width / 2 + PAVEMENT + 0.5 + (r.set ?? 0), lists = [r.whole, r.hurt], used = [0, 0, 0, 0], next = [this.k, this.k + 1], sum = r.mix.reduce((a, v) => a + v, 0);
    let s = r.from < 0 ? len + r.from : r.from, run = 0.001;
    for (let tries = 0; s < end && tries < 300; tries++) {
      let pick = 0, want = -Infinity;
      for (let c = 0; c < 4; c++) { const lack = (r.mix[c] / sum) * run - used[c] + (r.mix[c] / sum) * 9 + this.dice.range(-4, 4); if (r.mix[c] > 0 && lack > want) { want = lack; pick = c; } }
      if (pick > 1) { const w = Math.min(this.dice.range(11, 19), end - s); if (w < 5) break; this.gap(pts, at, s, w, base, r.side, pick === 2); s += w; run += w; used[pick] += w; continue; }
      const list = lists[pick], id = list[next[pick]++ % list.length], h = H[id].half, w = h[0] * 2;
      if (s + w > end) { if (end - s < 9) break; used[pick] += 4; continue; }
      const a = point(pts, at, s), b = point(pts, at, s + w), m = point(pts, at, s + w / 2), dir = alongX(b.x - a.x, b.z - a.z), sag = ((m.x - (a.x + b.x) / 2) * Math.sin(dir) + (m.z - (a.z + b.z) / 2) * Math.cos(dir)) * r.side, c = local((a.x + b.x) / 2, (a.z + b.z) / 2, dir, 0, r.side * (base + Math.max(0, sag) + h[2]));
      if (!this.put(id, c.x, c.z, r.side > 0 ? dir + Math.PI : dir, r.tints)) { s += 3; continue; }
      s += w + 1; run += w + 1; used[pick] += w + 1;
    }
  }
  private gap(pts: readonly Pt[], at: readonly number[], s: number, width: number, base: number, side: 1 | -1, walls: boolean) {
    const a = point(pts, at, s), b = point(pts, at, s + width), dir = alongX(b.x - a.x, b.z - a.z), c = local((a.x + b.x) / 2, (a.z + b.z) / 2, dir, 0, side * (base + 6));
    this.gaps.push({ x: c.x, z: c.z, yaw: side > 0 ? dir + Math.PI : dir, width, walls });
    this.mound(c.x, c.z, dir, width / 2 + 2, 7, this.dice.range(0.5, 1.9));
  }

  private mound(x: number, z: number, yaw: number, hx: number, hz: number, h: number) {
    const { t } = this.s, p = this.dice.range(0, 9);
    t.rect(x, z, yaw, hx, hz, 0.1, (y, _out, u, v, o) => {
      const k = Math.max(0, 1 - Math.hypot(u / hx, v / hz)), e = t.roadMap[o * 4 + 1] / 16 - 4;
      if (k > 0.04 && e > PAVEMENT) t.tag[o] = TAG.rubble;
      return y + h * Math.min(1, k * 1.8) * Math.max(0, Math.min(1, (e - PAVEMENT) / 3)) * (0.82 + 0.18 * Math.sin(u * 0.9 + p) * Math.cos(v * 1.1 + p));
    });
  }
  build() {
    this.station();
    this.works();
    this.square();
    this.forecourt();
    this.depots();
    this.rows();
    this.courts();
    this.craters();
  }
  private courts() {
    const { s, dice, L } = this, free = (x: number, z: number, yaw: number, w: number) => [-1, 0, 1].every((e) => [-7, 0, 7].every((v) => { const p = local(x, z, yaw, (e * w) / 2, v); return s.t.edge(p.x, p.z) > PAVEMENT + 3 && !s.taken(p.x, p.z); }));
    for (let k = 0; k < 900; k++) {
      const x = dice.range(-610, 455), z = dice.range(-560, 560), width = dice.range(12, 24), yaw = dice.range(-0.25, 0.25) + (dice.int(4) * Math.PI) / 2;
      if (inPark(x, z) > 0 || Math.abs(L.canal.off(x, z)) < 40 || Math.hypot(x - SQUARE.x, z - SQUARE.z) < 66 || (x > 344 && Math.abs(z - STATION.z) < 92) || (Math.abs(x - WORKS.x) < 104 && Math.abs(z - WORKS.z) < 122)) continue;
      if (L.yards.some((p) => Math.hypot(p.x - x, p.z - z) < 78) || this.gaps.some((g) => Math.hypot(g.x - x, g.z - z) < (g.width + width) / 2 + 9) || !free(x, z, yaw, width)) continue;
      this.gaps.push({ x, z, yaw, width, walls: dice.chance(0.72) });
      this.mound(x, z, yaw, width / 2 + 2, 8, dice.range(0.5, 1.7));
    }
  }
  private craters(): void {
    const { s, dice, L } = this, { t } = s, spots: Pt[] = [];
    const dig = (x: number, z: number, r: number): void => {
      if (t.edge(x, z) < r + PAVEMENT + 0.6 || Math.abs(L.canal.off(x, z)) < L.canal.half(z) + 8 || [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([a, b]) => s.taken(x + a, z + b)) || spots.some((p) => Math.hypot(p.x - x, p.z - z) < 9) || L.yards.some((p) => Math.hypot(p.x - x, p.z - z) < 62)) return;
      spots.push({ x, z });
      t.rect(x, z, 0, r * 1.5, r * 1.5, 0.1, (y, _out, u, v, o) => {
        const d = Math.hypot(u, v) / r;
        if (d < 1.12) t.tag[o] = TAG.crater;
        return y + r * (d < 1 ? -0.24 * (1 - d * d) : 0) + r * 0.055 * Math.exp(-(((d - 1.08) / 0.2) ** 2));
      });
    };
    for (const [p, n, reach] of [[SQUARE, 16, 50], [{ x: STATION.x - 56, z: STATION.z }, 14, 62], [WORKS, 22, 105]] as const) for (let k = 0; k < n; k++) { const a = dice.range(0, 6.28), d = reach * Math.sqrt(dice.next()); dig(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d, dice.range(1.7, 3.6)); }
    for (let k = 0; k < 420; k++) dig(dice.range(-600, 600), dice.range(-560, 560), dice.range(1.8, 4.6));
  }
  private station() {
    const { x, z } = STATION, q = Math.PI / 2, t = TINTS.bahn, level = this.s.t.height(x, z);
    this.put('shedD', x, z, q, t, { gap: -9, level });
    this.put('headN', x - 28.5, z - 25, -q, t, { gap: -9, level });
    this.put('headS', x - 28.5, z + 25, -q, t, { gap: -9, level });
    this.put('clock', x - 27, z - 48, -q, t, { gap: -9 });
    this.put('storeR', x - 30, z + 104, -q, TINTS.brick, { gap: 0 });
    this.put('hallS', 522, -58, q, TINTS.brick, { gap: 0 });
    this.put('storeR', 524, 92, q, TINTS.brick, { gap: 0 });
    this.put('hallS', 528, 166, q, TINTS.brick, { gap: 0 });
    this.put('store26', 528, -150, q, TINTS.brick, { gap: 0 });
    this.put('watertower', 512, 28, 0, TINTS.brick, { gap: 0 });
  }
  private depots(): void {
    const pairs: readonly (readonly [HouseId, HouseId])[] = [['store26', 'shed'], ['hallS', 'storeR'], ['shed', 'hallS']];
    for (const team of ['blue', 'red'] as const) this.s.plan.spawns[team].ground.forEach((p, i) => pairs[i].forEach((id, k) => {
      const e = k ? 1 : -1, c = local(p.x, p.z, p.yaw, e * (56 + H[id].half[2]), team === 'blue' ? -14 : -18);
      this.put(id, c.x, c.z, p.yaw - (e * Math.PI) / 2, TINTS.brick, { gap: 1 });
    }));
  }
  private works() {
    const t = TINTS.brick, g = { gap: 0 };
    this.put('casting', -474, -50, 0, t, g);
    this.put('rolling', -446, 74, 0, t, g);
    this.put('boiler', -396, -50, 0, t, g);
    this.put('chimneyA', -416, -72, 0, t, g);
    this.put('chimneyB', -384, -74, 0, t, g);
    this.put('tenC', -366, 40, 0, t, g);
    this.put('furnace', -517, -88, Math.PI / 2, t, g);
    this.put('gasholder', -438, 192, 0.1, t, g);
    this.put('pipes', -424, -22, 0.06, t, g);
    this.put('pipes', -424, 45, -0.05, t, g);
    this.put('hallS', -488, 128, 0.12, t, g);
    this.put('shed', -520, 74, 1.4, t, g);
    this.put('storeR', -400, 128, -0.1, t, g);
    this.put('shed', -520, -20, Math.PI / 2, t, g);
    this.put('shed', -462, -108, 0.1, t, g);
  }
  private square() {
    const t = TINTS.bahn;
    this.put('steeple', 76, -44, -0.5, t, { gap: 1 });
    this.put('nave', 98, -58, -0.5, t, { gap: 1 });
    this.put('bazaar', -26, 24, Math.PI / 2 + 0.05, t, { gap: 1 });
    this.put('hotel', -4, -62, 0.35, t, { gap: 1 });
    this.put('bank', 76, 40, Math.PI + 0.35, t, { gap: 1 });
    const g = TINTS.grand, W = Math.PI / 2;
    this.put('grandCut', -36, -41, W + 0.12, g, { gap: 0.5 });
    this.put('grandR1', 1, 64, Math.PI - 0.06, g, { gap: 0.5 });
    this.put('frontA', 73, -24, -W + 0.2, g, { gap: 0.5 });
    this.put('cornerR', 88, 21, Math.PI - 0.1, t, { gap: 0.5 });
  }
  private forecourt() {
    const t = TINTS.grand;
    for (const [e, ids] of [[-1, ['grandR1', 'grandSide']], [1, ['grandCut', 'corner']]] as const) {
      const yaw = e > 0 ? Math.PI : 0, z = STATION.z + e * 72;
      ids.forEach((id, k) => { this.put(id, STATION.x - 82 + k * 23, z + e * H[id].half[2], yaw, t, { gap: 0.5 }); });
    }
  }
  private rows() {
    const q = this.L.streets, T = TINTS, both = (r: Omit<Row, 'side'>, other: Partial<Row> = {}): Row[] => [{ ...r, side: 1 }, { ...r, side: -1, ...other }];
    const list = (...h: HouseId[]): readonly HouseId[] => h, GAB = list('gabA', 'gabB', 'gabC'), GAB_R = list('gabR1', 'gabR2'), TEN = list('tenA', 'tenB', 'tenC'), STORE = list('tenB', 'store26', 'tenA', 'hallS');
    const GRAND = list('grandA', 'lodgeB', 'grandB', 'lodgeC', 'lodgeA'), GRAND_R = list('grandR1', 'lodgeR3', 'grandCut', 'frontA', 'grandR2', 'lodgeR2', 'lodgeR1', 'frontC'), BURNT = list('lodgeR1', 'lodgeR2', 'frontC', 'lodgeR3');
    const TEN_R = list('tenR1', 'tenR2', 'tenR1', 'frontB', 'tenR2'), STORE_R = list('storeR', 'tenR2', 'tenR1', 'storeR', 'frontB', 'tenR2'), VILLA = list('villa', 'house'), VILLA_R = list('houseR');
    const rows: Row[] = [
      ...both({ road: q.alleeS, from: 290, to: -66, tints: T.grand, whole: GRAND, hurt: GRAND_R, mix: [2.6, 3.8, 1.2, 0.4] }),
      ...both({ road: q.alleeN, from: 60, to: -290, tints: T.grand, whole: GRAND, hurt: GRAND_R, mix: [2.6, 3.8, 1.2, 0.4] }),
      ...both({ road: q.alleeS, from: 62, to: 288, tints: T.grand, whole: ['lodgeA', 'lodgeB'], hurt: BURNT, mix: [1.3, 3.4, 2.6, 0.7] }),
      ...both({ road: q.alleeN, from: -288, to: -62, tints: T.grand, whole: ['lodgeB', 'lodgeA'], hurt: BURNT, mix: [1.3, 3.4, 2.6, 0.7] }),
      ...both({ road: q.bahnE, from: 72, to: -30, tints: T.bahn, whole: ['corner', 'lodgeB', 'lodgeC'], hurt: ['grandCut', 'lodgeR1', 'cornerR', 'frontC', 'lodgeR2'], mix: [2.4, 3.8, 1.4, 0.5] }),
      ...both({ road: q.bahnW, from: 24, to: -62, tints: T.bahn, whole: ['tenB', 'corner', 'tenA'], hurt: ['lodgeR2', 'tenR1', 'cornerR', 'frontB', 'tenCut'], mix: [1.8, 3.8, 2, 0.6] }),
      ...both({ road: q.huetten, from: 340, to: -340, tints: T.brick, whole: TEN, hurt: ['tenR1', 'frontB', 'tenCut', 'tenR2'], mix: [1.1, 2.8, 3.5, 0.9] }),
      ...both({ road: q.huetten, from: 70, to: 336, tints: T.brick, whole: TEN, hurt: TEN_R, mix: [0.6, 2, 4.4, 1] }),
      ...both({ road: q.huetten, from: -336, to: -70, tints: T.brick, whole: TEN, hurt: TEN_R, mix: [0.6, 2, 4.4, 1] }),
      ...both({ road: q.ring, from: 340, to: -340, tints: T.brick, whole: STORE, hurt: STORE_R, mix: [1.1, 2.8, 3.5, 0.9] }),
      ...both({ road: q.ring, from: 70, to: 336, tints: T.brick, whole: STORE, hurt: STORE_R, mix: [0.6, 2, 4.4, 1] }),
      ...both({ road: q.ring, from: -336, to: -70, tints: T.brick, whole: STORE, hurt: STORE_R, mix: [0.6, 2, 4.4, 1] }),
      ...both({ road: q.buch, from: 30, to: -20, tints: T.old, whole: GAB, hurt: GAB_R, mix: [3.4, 3, 1.2, 0.4] }),
      { road: q.quayE, side: 1, from: 20, to: -20, tints: T.quay, whole: [...GAB, 'store26'], hurt: [...GAB_R, 'frontC', 'storeR'], mix: [1.4, 2.5, 3.2, 0.9] },
      { road: q.quayW, side: -1, from: 20, to: -20, tints: T.quay, whole: ['store26', ...GAB], hurt: [...GAB_R, 'storeR', 'frontB'], mix: [1.4, 2.5, 3.2, 0.9] },
      ...both({ road: q.gerber, from: 20, to: -36, tints: T.old, whole: [...GAB, 'tenC'], hurt: [...GAB_R, 'tenR2'], mix: [1.4, 2.4, 3.4, 0.9] }),
      ...both({ road: q.gerberN, from: 30, to: -20, tints: T.old, whole: [...GAB, 'tenC'], hurt: [...GAB_R, 'tenR2'], mix: [1.4, 2.4, 3.4, 0.9] }),
      ...both({ road: q.crossS, from: 20, to: -20, tints: T.old, whole: ['lodgeB', 'tenB'], hurt: ['frontC', 'tenR1', 'lodgeR3', 'frontB'], mix: [1, 2.6, 3.3, 0.9] }),
      ...both({ road: q.crossN, from: 20, to: -20, tints: T.old, whole: ['tenB', 'lodgeB'], hurt: ['frontB', 'lodgeR3', 'tenR1', 'frontC'], mix: [1, 2.6, 3.3, 0.9] }),
      ...both({ road: q.post, from: 24, to: -16, tints: T.bahn, whole: ['lodgeB'], hurt: ['lodgeR3', 'tenR2', 'frontC'], mix: [1.4, 2.8, 2.4, 0.8] }),
      ...both({ road: q.parkN, from: 40, to: -24, tints: T.villa, set: 4, whole: VILLA, hurt: ['houseR', 'lodgeR2'], mix: [1, 2, 0.6, 6] }, { set: 9 }),
      ...both({ road: q.parkE, from: 24, to: -20, tints: T.villa, set: 5, whole: VILLA, hurt: VILLA_R, mix: [0.6, 1.2, 2, 5] }),
      ...both({ road: q.garden, from: 20, to: -20, tints: T.villa, set: 5, whole: VILLA, hurt: VILLA_R, mix: [0.6, 1.2, 2, 5] }),
      ...both({ road: q.mill, from: 20, to: -20, tints: T.villa, set: 5, whole: VILLA, hurt: VILLA_R, mix: [0.6, 1.2, 2, 5] }),
      ...both({ road: q.farS, from: 20, to: -20, tints: T.slab, set: 2, whole: ['slab'], hurt: ['slabR', 'houseR'], mix: [0, 0.8, 4, 4] }),
      ...both({ road: q.farN, from: 20, to: -20, tints: T.slab, set: 2, whole: ['slab'], hurt: ['houseR', 'slabR'], mix: [0, 0.8, 4, 4] }),
      ...both({ road: q.dock, from: 16, to: -16, tints: T.brick, whole: ['shed', 'hallS'], hurt: ['storeR'], mix: [0.8, 0.5, 2, 5] }),
      ...both({ road: q.dockN, from: 16, to: -16, tints: T.brick, whole: ['hallS', 'shed'], hurt: ['storeR'], mix: [0.8, 0.5, 2, 5] }),
    ];
    for (const r of rows) this.row(r);
  }
}
