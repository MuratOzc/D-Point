import { levelPlot, trackFrom, type Plot } from '../../design/graveyard.ts';
import type { Frame } from '../../design/scatter.ts';
import { classic, type BuildingShape } from '../../structures/index.ts';
import { GARDEN, GREEN, SQUARE } from './land.ts';
import { PLAZA } from './layout.ts';
import type { Placer } from './placer.ts';
import { FARM, LONE, RUINS, SQUARE as PUBLIC, TOWN } from './shapes.ts';

interface Lot { f: Frame; hw: number; hd: number; }
interface Row { axis: 'u' | 'v'; c: number; half: number; side: 1 | -1; from: number; to: number; fill: number; ruin: number; shapes: readonly (() => BuildingShape)[]; }
const ROW_CELLS = 6300;
const HALF = Math.PI / 2, SMALLER = [TOWN[0], TOWN[1], TOWN[3], TOWN[7], TOWN[10], TOWN[12], FARM.cottage, FARM.cottage, FARM.sty, FARM.timber] as const;

export class Town {
  private readonly p: Placer;
  private readonly f: Frame;
  private readonly lots: Lot[] = [];
  private readonly plots: Lot[] = [];
  private cells = 0;
  constructor(p: Placer) {
    const t = p.L.town;
    this.p = p;
    this.f = p.s.frame(t.x, t.z, p.s.plan.seed % 2 ? -t.a : Math.PI - t.a);
  }
  build() {
    const { p, f } = this;
    p.house(f, classic('church', 0, [6.8, 8.5, 14.5]), 33, -38, 0, { margin: 3 });
    p.house(f, PUBLIC.hall(), PLAZA.u, PLAZA.v - PLAZA.hv - 7.5, 0);
    p.house(f, PUBLIC.inn(), PLAZA.u, PLAZA.v + PLAZA.hv + 7, Math.PI);
    p.house(f, PUBLIC.school(), 33, 38, Math.PI, { margin: 3 });
    p.tag(f.sub(PLAZA.u, PLAZA.v), PLAZA.hu, PLAZA.hv, SQUARE);
    for (const e of [1, -1]) {
      p.tag(f.sub(34, 11.2 * e), 21, 4.4, SQUARE);
      p.tag(f.sub(34, 39 * e), 21, 23, GREEN);
    }
    const near = 4.25, back = 3.2;
    const each = (f: (axis: 'u' | 'v', side: 1 | -1, e: 1 | -1) => void) => { for (const side of [1, -1] as const) for (const axis of ['u', 'v'] as const) for (const e of [1, -1] as const) f(axis, side, e); };
    each((axis, side, e) => { this.row({ axis, c: 0, half: near, side, from: 8 * e, to: 82 * e, fill: 1, ruin: 0.16, shapes: TOWN }); });
    each((axis, side, e) => { this.row({ axis, c: 0, half: near, side, from: 94 * e, to: 168 * e, fill: 0.72, ruin: 0.14, shapes: TOWN }); });
    for (const g of [1, -1]) each((axis, side, e) => { this.row({ axis, c: (axis === 'u' ? 82 : 88) * e, half: back, side, from: 9 * g, to: 118 * g, fill: 0.45, ruin: 0.12, shapes: SMALLER }); });
    for (const l of this.lots) this.shed(l);
    levelPlot(p.s.t, this.yard, 5);
  }
  private row(r: Row) {
    const { p } = this, rng = p.s.rng, dir = Math.sign(r.to - r.from), end = Math.abs(r.to);
    let t = Math.abs(r.from);
    while (t < end - 7 && this.cells < ROW_CELLS) {
      const ruin = rng.chance(r.ruin), shape = (ruin ? rng.pick(RUINS) : rng.pick(r.shapes))(), [hw, , hd] = shape.half, m = (t + hw) * dir, n = r.c + r.side * (r.half + 2.5 + rng.range(0.7, 1.5) + hd);
      if (t + 2 * hw > end) break;
      const turn = r.axis === 'v' ? -r.side * HALF : r.side > 0 ? Math.PI : 0;
      if (!rng.chance(r.fill)) {
        const w = rng.range(4.8, 7), a = (t + w) * dir, b = r.c + r.side * (r.half + 3.4);
        this.plots.push({ f: this.f.sub(r.axis === 'v' ? b : a, r.axis === 'v' ? a : b, turn), hw: w, hd: 0 });
        t += 2 * w;
        continue;
      }
      const u = r.axis === 'v' ? n : m, v = r.axis === 'v' ? m : n;
      if ([-0.95, 0, 0.95].some((a) => [-0.95, 0.95].some((b) => p.use(this.f, u + (r.axis === 'u' ? a * hw : b * hd), v + (r.axis === 'v' ? a * hw : b * hd))))) { t += 2; continue; }
      if (!p.house(this.f, shape, u, v, turn, { snug: 1.1, margin: 0, gap: 2.4, soft: 4 })) { t += 2; continue; }
      this.cells += shape.cells.length;
      this.lots.push({ f: this.f.sub(u, v, turn), hw, hd });
      t += 2 * hw + (rng.chance(0.84) ? 0.3 : rng.range(2.6, 5));
    }
  }
  private shed(l: Lot) {
    const { p } = this, rng = p.s.rng, d = rng.range(6, 8.5);
    p.tag(l.f.sub(0, -l.hd - 2 - d), l.hw, d, GARDEN);
    if (rng.chance(0.3)) p.house(l.f, rng.chance(0.7) ? LONE.hut() : FARM.sty(), rng.range(-l.hw, l.hw) * 0.4, -l.hd - 2 * d + 0.5, 0, { soft: 3, gap: 2 });
  }
  dress() {
    this.square();
    this.churchyard();
    this.schoolyard();
    this.gates();
    this.streets();
    for (const l of this.lots) this.garden(l);
    for (const l of this.plots) this.plot(l);
    this.greens();
  }
  private garden(l: Lot) {
    const { p } = this, { f, hw, hd } = l, rng = p.s.rng, depth = rng.range(13, 17), kind = rng.chance(0.6) ? 'wall' : rng.chance(0.5) ? 'hedge' : 'fence';
    if (rng.chance(0.6)) f.thing('woodpile', rng.range(-0.5, 0.5) * hw, -hd - 0.9, 0, { gap: 0.6 });
    if (rng.chance(0.25)) f.thing('barrel', hw * 0.8, -hd - 0.8);
    if (rng.chance(0.14)) f.thing('well', -hw * 0.4, -hd - 5);
    if (rng.chance(0.12)) f.thing('cart', hw * 0.3, -hd - 5, rng.range(0, 3));
    p.line([f.at(-hw, -hd - 0.5), f.at(-hw, -hd - depth), f.at(hw, -hd - depth), f.at(hw, -hd - 0.5)], kind, 0.86);
    for (let k = 0; k < 3; k++) if (rng.chance(0.55)) { const q = f.at(rng.range(-0.8, 0.8) * hw, -hd - rng.range(4.5, depth - 1.5)); p.tree(rng.chance(0.8) ? 'apple' : 'birch', q.x, q.z, rng.range(0.8, 1.15)); }
    for (let k = 0; k < 2; k++) { const q = f.at(rng.range(-1, 1) * hw, -hd - rng.range(3, depth - 1)); if (rng.chance(0.4) && p.s.claim(q.x, q.z, 0, 0.8, 0.8)) p.s.plant('bush', q.x, q.z, { scale: rng.range(0.5, 0.9) }); }
  }
  private plot(l: Lot) {
    const { p } = this, { f, hw } = l, rng = p.s.rng, deep = rng.range(14, 20), kind = rng.chance(0.65) ? 'wall' : 'hedge';
    if (p.use(this.f.sub(0, 0), 0, 0) || p.use(f, 0, -deep / 2) || p.s.taken(f.at(0, -3).x, f.at(0, -3).z)) return;
    p.line([f.at(-hw, 0), f.at(hw, 0)], kind, 0.9, 2.4);
    if (!rng.chance(0.7)) return;
    p.line([f.at(hw, -0.6), f.at(hw, -deep), f.at(-hw, -deep)], kind, 0.85, 2.4);
    p.tag(f.sub(0, -deep / 2), hw - 0.6, deep / 2 - 1, GARDEN);
    for (let k = 0; k < 4; k++) if (rng.chance(0.6)) { const q = f.at(rng.range(-0.75, 0.75) * hw, -rng.range(3, deep - 2)); p.tree('apple', q.x, q.z, rng.range(0.8, 1.15)); }
    if (rng.chance(0.3)) f.thing('woodpile', 0, -deep + 2);
    if (rng.chance(0.25)) f.thing('cart', 0, -deep / 2, rng.range(0, 6));
  }
  private greens() {
    const { p, f } = this, rng = p.s.rng;
    for (let k = 0; k < 170; k++) {
      const a = rng.range(0, 6.283), r = rng.range(20, 205), q = f.at(Math.cos(a) * r, Math.sin(a) * r);
      if (p.use(f, Math.cos(a) * r, Math.sin(a) * r)) continue;
      p.tree(rng.pick(['linden', 'linden', 'oak', 'birch', 'poplar', 'apple'] as const), q.x, q.z, rng.range(0.75, 1.1), 3.4);
    }
  }
  private square() {
    const { p } = this, rng = p.s.rng, f = this.f.sub(PLAZA.u, PLAZA.v), { hu, hv } = PLAZA, tree = (u: number, v: number, k: number) => { const q = f.at(u, v); p.tree('linden', q.x, q.z, k, 1); };
    for (const e of [1, -1]) for (const u of [-0.72, -0.24, 0.24, 0.72]) tree(u * hu, e * (hv - 3), rng.range(0.62, 0.78));
    f.thing('well', hu - 5, 12.5, 0, { gap: 0.6 });
    f.thing('shrine', hu - 5, -12.5, 0, { variant: 0, scale: 1.7 });
    f.thing('hulk', -hu + 5, 13, 2.2, { variant: 1 });
    f.thing('car', -hu + 5, -13, 2.2, { variant: 4 });
    for (const e of [1, -1]) {
      const turn = e > 0 ? Math.PI : 0;
      for (const u of [-5.2, 0, 5.2]) f.thing('stall', u, e * 11, turn, { gap: 0.6 });
      for (const u of [-4, 4]) f.thing('bench', u, e * (hv - 5.4), turn);
      for (const u of [-1, 1]) f.thing('lamp', u * (hu - 1.5), e * (hv - 1.5), 0, { gap: 0.4 });
    }
    for (let k = 0; k < 14; k++) { const q = f.at(rng.range(-0.9, 0.9) * hu, rng.range(-0.8, 0.8) * hv); p.crate(q.x, q.z); }
  }
  private get yard(): Plot { const { x, z, yaw } = this.f.sub(34, -39); return { x, z, yaw, hx: 21, hz: 23 }; }
  private churchyard() {
    const { p } = this, rng = p.s.rng, f = this.f.sub(34, -39), c = this.f;
    p.fence(f, 21, 23, 'wall', 1, 4.5);
    trackFrom(p.s, this.yard);
    for (const e of [1, -1]) {
      for (let i = 0; i < 4; i++) for (let j = 0; j < 12; j++) if (!rng.chance(0.18)) c.thing('grave', 33 + e * (10.6 + i * 2.5) + rng.range(-0.15, 0.15), -59 + j * 3.1, rng.range(-0.09, 0.09), { margin: 0.1 });
      for (const v of [-17.5, -58]) { const q = c.at(33 + e * 17, v); p.tree('linden', q.x, q.z, rng.range(0.85, 1)); }
      c.thing('bench', 33 + e * 9, -21, 0);
    }
  }
  private schoolyard() {
    const { p } = this, rng = p.s.rng, f = this.f.sub(34, 39, Math.PI);
    p.fence(f, 21, 23, 'wall', 0.94, 4.5);
    for (const e of [1, -1]) {
      for (const v of [-19, -6, 7, 19]) { const q = f.at(e * 17.5, v); p.tree('linden', q.x, q.z, rng.range(0.8, 1)); }
      f.thing('bench', e * 9, 18, 0);
      f.thing('woodpile', e * 13, -20, 0);
    }
    f.thing('well', -11, 12, 0);
    f.thing('cart', 12, -8, 0.6);
  }
  private streets() {
    const { p } = this, { s, L } = p, rng = s.rng, main = L.streets.slice(0, 2), C = { x: L.town.x, z: L.town.z };
    for (const r of L.streets) {
      const big = main.includes(r);
      s.beside(r, { off: 0.6, gap: big ? 27 : 38, put: (x, z, yaw, side) => side > 0 || big ? s.thing('lamp', x, z, yaw + (side * Math.PI) / 2, { gap: 0.35, variant: big ? 0 : 1 }) !== null : false });
      s.beside(r, { off: 1.45, gap: big ? 19 : 31, put: (x, z, yaw, side) => {
        const d = Math.hypot(x - C.x, z - C.z), k = rng.next(), turn = yaw + (side > 0 ? Math.PI : 0) + rng.range(-0.05, 0.05), o = { gap: 0.4 };
        if (k < 0.24) s.thing('car', x, z, turn, { ...o, variant: d < 80 && rng.chance(0.55) ? 4 + rng.int(2) : rng.int(4) });
        else if (k < 0.32) s.thing('cart', x, z, turn, o);
        else if (k < 0.4) s.thing('bench', x, z, yaw + (side > 0 ? 0 : Math.PI), o);
        else if (k < 0.52) for (let q = 0; q < 3; q++) s.thing('barrel', x + rng.range(-0.8, 0.8), z + rng.range(-0.8, 0.8), 0, o);
        else if (k < 0.62) p.crate(x, z);
        else if (k < 0.7) s.thing('sandbags', x, z, yaw + HALF, { ...o, variant: rng.int(3) });
        else if (d > 100 && big) p.tree('linden', x, z, rng.range(0.7, 0.9), 0.8);
      } });
    }
  }
  private gates() {
    const { p, f } = this;
    for (const e of [1, -1]) for (const axis of [0, 1]) {
      const c = f.sub(0, 0, axis * HALF);
      for (const side of [1, -1]) {
        for (const d of [50, 54, 46, 58, 62, 42, 66, 38]) {
          if (!c.thing('barricade', d * e, side * 5.6, 0, { gap: 0.35, margin: 0 })) continue;
          for (const u of [d - 5, d + 5]) c.thing('sandbags', u * e, side * 5.3, 0, { gap: 0.35, margin: 0, variant: 1 });
          break;
        }
        for (const u of [152, 157]) { const q = c.at(u * e, side * 7.6); p.hedgehog(q.x, q.z); }
        c.thing('teeth', 176 * e, side * 9.5, HALF, { gap: 3.2 });
        c.thing('teeth', 176 * e, side * 15, HALF, { gap: 3.2 });
      }
      c.thing('sign', 184 * e, -e * 6.4, HALF, { variant: 1, gap: 0.6 });
      c.thing('hulk', 141 * e, e * 9.6, 0.5 + axis, { variant: axis * 2, gap: 1.2 });
    }
  }
}
