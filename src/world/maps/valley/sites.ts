import { levelPlot, trackFrom } from '../../design/graveyard.ts';
import { alongX, type Pt } from '../../terrain/grid.ts';
import type { Frame } from '../../design/scatter.ts';
import { classic } from '../../structures/index.ts';
import { ORCHARD, VINES, YARD } from './land.ts';
import { QUARRY, RUNWAY } from './layout.ts';
import type { Placer } from './placer.ts';
import { FARM, LONE, PIT, RUINS } from './shapes.ts';

const HALF = Math.PI / 2;
export class Sites {
  private readonly p: Placer;
  constructor(p: Placer) { this.p = p; }
  build() {
    const { s, L } = this.p;
    for (const q of L.pits) s.mark(q.x, q.z, q.yaw, 9, 5.5);
    for (const pts of L.trenches) for (const q of pts) s.mark(q.x, q.z, 0, 6, 6);
    this.mill();
    this.quarry();
    this.hilltop();
    this.airfields();
    for (const e of [1, -1]) {
      this.camp(e);
      ([[-330, 742, 0], [212, 742, 1], [-1085, 660, 2], [505, 560, 3], [1330, 820, 1], [-1480, 380, 2], [-420, 1180, 0], [880, 1130, 3], [330, 330, 2]] as const).forEach(([x, z, style], k) => this.farm(x, z * e, e > 0 ? style : ((style + 1 + (k & 1)) % 4)));
      this.chapel(-560, 420 * e);
      this.windmill(395, 830 * e);
      for (const [x, z] of [[-150, 330], [330, 210], [-455, 640], [760, 700], [-1150, 380], [600, 1010]] as const) this.orchard(x, z * e);
      for (const [x, z] of [[-300, 480], [450, 470], [1130, 640]] as const) this.vineyard(x, z * e);
      for (const [x, z] of [[-560, 1010], [170, 1010], [1010, 1000], [-1330, 900]] as const) this.battery(x, z * e, e);
      for (const [x, z] of [[-60, 760], [690, 840], [-820, 960]] as const) this.bivouac(x, z * e);
    }
  }
  private yard(x: number, z: number, hx: number, hz: number, r = 60) {
    const { p } = this, q = p.spot(x, z, hx, hz, r);
    if (!q) return null;
    const f = p.s.frame(q.x, q.z, q.yaw);
    p.s.t.pad(q.x, q.z, q.yaw, hx - 2, hz - 2, 13);
    p.tag(f, hx, hz, YARD);
    return f;
  }
  private litter(f: Frame, hx: number, hz: number) {
    const { p } = this, rng = p.s.rng, at = (): [number, number, number] => [rng.range(-0.85, 0.85) * hx, rng.range(-0.8, 0.9) * hz, rng.range(0, 6.28)];
    const bits = ['cart', 'tractor', 'implement', 'implement', 'haystack', 'woodpile', 'trough', 'well', 'barrel', 'barrel', 'woodpile'] as const;
    for (const k of bits) if (rng.chance(0.8)) for (let n = 0; n < 5; n++) { const [u, v, t] = at(); if (f.thing(k, u, v, k === 'woodpile' || k === 'trough' ? Math.round(t) * HALF : t)) break; }
    for (let k = 0; k < 7; k++) { const [u, v, t] = at(), q = f.at(u, v); if (rng.chance(0.6)) p.hay(q.x, q.z, t, rng.int(2)); else p.crate(q.x, q.z); }
  }
  private farm(x: number, z: number, style: number) {
    const { p } = this, rng = p.s.rng, f = this.yard(x, z, 23, 19) ?? this.yard(x, z, 19, 16, 90);
    if (!f) return;
    if (style === 0) {
      p.house(f, FARM.long(), 0, -12, 0);
      p.house(f, FARM.barn(), -16, 3, HALF);
      p.house(f, FARM.timber(), 16, 4, -HALF);
      p.house(f, FARM.sty(), 16, -11, -HALF);
    } else if (style === 1) {
      p.house(f, FARM.cottage(), -11, -12, 0);
      p.house(f, FARM.barn(), 9, -11, 0);
      p.house(f, FARM.open(), 16, 6, -HALF);
      p.house(f, LONE.hut(), -18, 4, HALF);
    } else if (style === 2) {
      p.house(f, FARM.ruin(), 6, -11, 0);
      p.house(f, RUINS[2](), -13, -10, 0);
      p.house(f, FARM.timber(), -15, 6, HALF);
      f.thing('hulk', 13, 6, rng.range(0, 6));
    } else {
      p.house(f, FARM.timber(), -12, -12, 0);
      p.house(f, FARM.cottage(), 8, -12, 0);
      p.house(f, FARM.dovecote(), 17, -2, -HALF);
      p.house(f, FARM.sty(), -17, 5, HALF);
    }
    this.litter(f, 20, 16);
    f.thing('gate', 0, 19, 0);
    p.fence(f, 23, 19, style === 2 ? 'wall' : style === 3 ? 'hedge' : rng.chance(0.5) ? 'wall' : 'fence', style === 2 ? 0.6 : 0.93, 3.2);
    for (let k = 0; k < 9; k++) { const a = rng.range(0, 6.283), q = f.at(Math.cos(a) * rng.range(26, 34), Math.sin(a) * rng.range(22, 30)); p.tree(style === 2 ? 'deadtree' : rng.pick(['apple', 'linden', 'oak', 'apple', 'poplar'] as const), q.x, q.z, rng.range(0.8, 1.1)); }
  }
  private mill() {
    const { p } = this, { s, L } = p, rng = s.rng, f = s.frame(L.mill.x, L.mill.z, 0), c = s.frame(0, 0, 0);
    p.house(f, classic('house', 7, [6.5, 5.2, 5.2]), 0, 0, -HALF, { margin: 2, soft: 7, shore: 0 });
    p.tag(s.frame(-690, 0, 0), 62, 48, YARD);
    p.house(c, FARM.long(), -664, -37, 0.1);
    p.house(c, FARM.barn(), -656, 39, Math.PI + 0.08);
    p.house(c, FARM.timber(), -734, 45, HALF + 0.1);
    p.house(c, FARM.sty(), -628, -33, -HALF);
    p.house(c, FARM.dovecote(), -634, 44, 0);
    p.house(c, FARM.cottage(), -748, -49, 0.3);
    p.house(c, FARM.open(), -700, 58, Math.PI);
    p.house(c, LONE.hut(), -716, -52, 0.2);
    this.litter(s.frame(-690, 2, 0), 44, 38);
    this.litter(s.frame(-668, 0, 0), 30, 30);
    for (const e of [1, -1]) {
      c.thing('barricade', -646, 7.2 * e, HALF, { gap: 0.8 });
      c.thing('sandbags', -640, 8.2 * e, HALF, { variant: 1, gap: 0.8 });
      c.thing('fieldgun', -634, 11 * e, 0.3 * e);
      c.thing('hulk', -722, 24 * e, rng.range(0, 6), { variant: e > 0 ? 0 : 2 });
      c.thing('lorry', -676, 21 * e, rng.range(0, 6));
      p.line([{ x: -612, z: -14 * e }, { x: -606, z: -60 * e }, { x: -676, z: -66 * e }, { x: -742, z: -72 * e }], 'wall', 0.86);
      for (const [x, z] of [[-622, 22], [-672, 60], [-712, 68], [-640, 62], [-606, 34]] as const) p.tree(rng.chance(0.5) ? 'linden' : 'willow', x + rng.range(-3, 3), z * e, rng.range(0.85, 1.1));
    }
    this.jetty(L.river.half(-52), -52, 1);
    this.jetty(L.river.half(64), 64, 1);
  }
  private jetty(half: number, z: number, side: 1 | -1) {
    const { s, L } = this.p, sl = L.river.slope(z), yaw = Math.atan2(sl, 1), f = s.frame(L.river.x(z), z, yaw);
    const q = f.at(side * (half - 1), 0);
    s.add({ kind: 'pier', x: q.x, z: q.z, yaw, half: [5, 0.3, 1.1], y: 0.35, crushT: 8, hp: 0.6 });
    s.mark(q.x, q.z, yaw, 6, 2);
    for (const v of [5, -6]) f.thing('boat', side * (half + 5), v, HALF + s.rng.range(-0.5, 0.5), { shore: 0.5 });
  }
  private quarry() {
    const { p } = this, { s } = p, rng = s.rng, c = s.frame(0, 0, 0), D = s.frame(QUARRY.x, QUARRY.z, 0);
    p.house(c, PIT.shed(), 716, 44, Math.PI, { soft: 7 });
    p.house(c, PIT.shed(), 702, -62, 0, { soft: 7 });
    p.house(c, PIT.crusher(), 838, -44, -HALF, { soft: 7 });
    p.house(c, PIT.bunker(), 846, -16, HALF);
    p.house(c, PIT.bunker(), 846, 4, HALF);
    p.house(c, PIT.office(), 672, 36, -HALF);
    p.house(c, PIT.office(), 668, -52, -HALF);
    p.house(c, LONE.station(), 776, -84, 0);
    p.house(c, FARM.open(), 752, 92, Math.PI);
    p.house(c, LONE.hut(), 800, 42, 0);
    c.thing('conveyor', 832, -26, HALF, { gap: 1 });
    c.thing('conveyor', 834, 14, 0.2);
    c.thing('shovel', 866, 40, 0.6);
    c.thing('shovel', 858, -64, -0.4);
    for (let k = 0; k < 4; k++) c.thing('wagon', 752 + k * 9.4, 75.2 - k * 1.2, 0.13, { variant: k % 3, gap: 0.6 });
    for (const [x, z, k] of [[770, 26, 0], [812, -58, 1], [756, -50, 2], [736, 22, 1], [690, 16, 0]] as const) c.thing('lorry', x, z, rng.range(0, 6.28), { variant: k });
    for (const [x, z] of [[786, -30], [728, -40]] as const) c.thing('hulk', x, z, rng.range(0, 6));
    for (let k = 0; k < 26; k++) { const a = rng.range(0, 6.283), r = rng.range(48, 108); D.thing('spoil', Math.cos(a) * r, Math.sin(a) * r, rng.range(0, 3), { gap: 1.5, scale: rng.range(0.7, 1.35) }); }
    for (const [u, v, n] of [[-52, 26, 3], [-34, -30, 4], [-78, -22, 3], [-20, 34, 3], [-60, 48, 2]] as const) for (let k = 0; k < n; k++) D.thing('spoil', u + rng.range(-7, 7), v + rng.range(-6, 6), rng.range(0, 3), { gap: 1.2, scale: rng.range(0.6, 1.1) });
    for (let k = 0; k < 64; k++) {
      const a = rng.range(0, 6.283), r = rng.range(14, 106), x = 770 + Math.cos(a) * r, z = -6 + Math.sin(a) * r, q = rng.range(0.6, 1.2), n = rng.next();
      if (n < 0.3) p.crate(x, z);
      else if (n < 0.5) c.thing('barrel', x, z);
      else if (s.claim(x, z, 0, q + 0.4, q + 0.4, { margin: 0.3 })) p.rock(x, z, q);
    }
    for (const e of [1, -1]) for (const [u, v] of [[660, 9], [660, 15], [664, 22]] as const) c.thing('sandbags', u, v * e, HALF, { variant: 1 });
  }
  private hilltop() {
    const { p } = this, c = p.s.frame(0, 0, 0), bunker = (x: number, z: number, turn: number) => {
      if (!p.house(c, classic('bunker', 0, [4.6, 1.4, 3.6]), x, z, turn, { margin: 2, soft: 7 })) return;
      const f = c.sub(x, z, turn);
      for (const u of [-6.5, -3.3, 3.3, 6.5]) f.thing('sandbags', u, 6.4, 0, { variant: Math.abs(u) > 4 ? 0 : 1 });
      f.thing('barrel', -5.6, -3);
      f.thing('barrel', -5.4, -3.8);
    };
    bunker(1172, 34, -HALF);
    bunker(1168, -38, -HALF);
    for (const e of [1, -1]) {
      bunker(118, 860 * e, e > 0 ? Math.PI : 0);
      bunker(-1262, 175 * e, HALF);
    }
  }
  private chapel(x: number, z: number) {
    const { p } = this, q = p.spot(x, z, 9, 12, 70);
    if (!q) return;
    const f = p.s.frame(q.x, q.z, q.yaw), plot = { ...q, hx: 9, hz: 12 };
    levelPlot(p.s.t, plot);
    if (!p.house(f, LONE.chapel(), 0, 0)) return;
    p.fence(f, 9, 12, 'wall', 1, 2.4);
    trackFrom(p.s, plot);
    for (const u of [-6, 6]) for (let k = 0; k < 4; k++) f.thing('grave', u + p.s.rng.range(-0.15, 0.15), -8 + k * 3.4, 0, { force: true, margin: 0 });
    for (const [u, v] of [[-13, 10], [13, 10], [-12, -14]] as const) { const t = f.at(u, v); p.tree('linden', t.x, t.z, p.s.rng.range(0.95, 1.25)); }
  }
  private windmill(x: number, z: number) {
    const { p } = this, q = p.spot(x, z, 9, 9, 70, 0.2);
    if (!q) return;
    const f = p.s.frame(q.x, q.z, q.yaw);
    if (!p.house(f, LONE.windmill(), 0, 0, 0, { margin: 2 })) return;
    const sails = f.at(0, 4.6);
    p.s.claim(sails.x, sails.z, f.yaw, 8.2, 1.2, { force: true, shore: 0 });
    p.house(f, FARM.sty(), 10.5, -2, -HALF);
    f.thing('cart', -7, 8.4, 0.4);
    for (let k = 0; k < 5; k++) { const c = f.at(-6 + p.s.rng.range(-2, 2), -3 + p.s.rng.range(-3, 3)); p.crate(c.x, c.z); }
  }
  private orchard(x: number, z: number) {
    const { p } = this, { s } = p, rng = s.rng, hx = 24, hz = 19, q = p.spot(x, z, hx, hz, 90, 0.2) ?? p.spot(x, z, 18, 15, 120, 0.22);
    if (!q) return;
    const f = s.frame(q.x, q.z, q.yaw);
    p.tag(f, hx, hz, ORCHARD);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) if (!rng.chance(0.1)) { const t = f.at((i - 3.5) * 6.1 + rng.range(-0.4, 0.4), (j - 2.5) * 6.1 + rng.range(-0.4, 0.4)); p.tree('apple', t.x, t.z, rng.range(0.85, 1.2)); }
    f.thing('cart', 0, 0, rng.range(0, 6));
    for (let k = 0; k < 4; k++) { const c = f.at(rng.range(-18, 18), rng.range(-14, 14)); p.crate(c.x, c.z); }
    f.thing('gate', 0, hz + 2, 0);
    p.fence(f, hx + 1, hz + 2, rng.chance(0.55) ? 'hedge' : 'fence', 0.9, 2.6);
  }
  private vineyard(x: number, z: number) {
    const { p } = this, { s } = p, rng = s.rng, q = p.spot(x, z, 25, 16, 110, 0.3);
    if (!q) return;
    const f = s.frame(q.x, q.z, q.yaw), yaw = q.yaw;
    p.tag(f, 26, 17, VINES);
    p.house(f, LONE.hut(), -20, 21, 0, { soft: 4 });
    for (let j = 0; j < 13; j++) for (let i = 0; i < 8; i++) {
      if (rng.chance(0.05)) continue;
      const t = f.at((i - 3.5) * 6.05, (j - 6) * 2.6);
      if (!s.claim(t.x, t.z, yaw, 2.8, 0.3, { margin: 0 })) continue;
      s.plant('vine', t.x, t.z, { yaw });
    }
    f.thing('cart', 28.5, 0, HALF, { variant: 0 });
    for (const v of [-6, 4]) f.thing('barrel', -28, v, 0, { variant: 3 });
  }
  private battery(x: number, z: number, e: number) {
    const { p } = this, { s } = p, rng = s.rng, q = p.spot(x, z, 22, 8, 70, 0.2, e > 0 ? Math.PI : 0);
    if (!q) return;
    const f = s.frame(q.x, q.z, q.yaw);
    for (const u of [-15, 0, 15]) {
      f.thing('fieldgun', u, 0, -HALF + rng.range(-0.1, 0.1));
      for (const [a, b, t] of [[-2.2, 3.6, 0], [2.2, 3.6, 0], [-4, 1.4, HALF], [4, 1.4, HALF]] as const) f.thing('sandbags', u + a, b, t, { variant: rng.int(2) });
      for (let k = 0; k < 3; k++) { const c = f.at(u + rng.range(-3, 3), -rng.range(3.4, 6)); p.crate(c.x, c.z); }
    }
    f.thing('lorry', rng.range(-8, 8), -11, rng.range(-0.3, 0.3));
    f.thing('tent', 14, -13, 0);
  }
  private bivouac(x: number, z: number) {
    const { p } = this, rng = p.s.rng, q = p.spot(x, z, 12, 10, 70, 0.16);
    if (!q) return;
    const f = p.s.frame(q.x, q.z, q.yaw);
    for (const [u, v] of [[-8, -6], [0, -7], [8, -6]] as const) f.thing('tent', u, v, HALF + rng.range(-0.15, 0.15));
    f.thing('lorry', -8, 5, rng.range(-0.3, 0.3), { variant: rng.int(2) });
    f.thing('hulk', 9, 5, rng.range(0, 6), { variant: 2 });
    for (let k = 0; k < 7; k++) { const c = f.at(rng.range(-9, 9), rng.range(-2, 7)); if (rng.chance(0.5)) p.crate(c.x, c.z); else p.s.thing('barrel', c.x, c.z); }
  }
  private camp(e: number) {
    const { p } = this, { s } = p, rng = s.rng, c = s.frame(0, 0, 0), side = e > 0 ? 'blue' : 'red';
    p.house(c, classic('hangar', 1, [9, 3.6, 6]), 24, 1700 * e, HALF, { margin: 2 });
    p.house(c, FARM.timber(), 76, 1712 * e, -HALF);
    p.house(c, classic('tower', 1, [2.2, 5.5, 2.2]), 66, 1734 * e, 0);
    for (const g of s.plan.spawns[side].ground) {
      const f = s.frame(g.x, g.z, e > 0 ? 0 : Math.PI);
      for (const u of [-16, -8, 0, 8, 16]) f.thing('tent', u, 52 + rng.range(-1, 1), HALF);
      for (const u of [-28, 28]) f.thing('lorry', u, 48, HALF + rng.range(-0.2, 0.2), { variant: rng.int(2) });
      for (let k = 0; k < 8; k++) { const a = rng.range(-0.8, 0.8) + HALF, r = rng.range(46, 62), t = f.at(Math.cos(a) * r, Math.sin(a) * r); if (k < 5) p.crate(t.x, t.z); else s.thing('barrel', t.x, t.z); }
    }
  }
  private airfields() {
    const { p } = this, { s } = p, rng = s.rng;
    for (const e of [1, -1]) {
      const c = s.frame(148, RUNWAY.z * e, 0), g = { gap: 0, soft: undefined };
      for (let k = 0; k < 4; k++) p.house(c, k & 1 ? PIT.shed() : classic('hangar', 0, [17, 6.5, 14]), 0, (k - 1.5) * 62, -HALF, g);
      p.house(c, classic('tower', 0, [4, 9, 4]), -30, 170 * e, -HALF, g);
      p.house(c, FARM.long(), 4, 205 * e, -HALF, g);
      for (let k = 0; k < 3; k++) p.house(c, classic('silo', 2, [3.4, 3.6, 3.4]), 48, -40 * e + (k - 1) * 9, 0, g);
      for (let k = 0; k < 14; k++) s.add({ kind: 'crate', x: 116 + rng.range(0, 10), z: c.z + rng.range(-130, 130), yaw: rng.range(0, 3), half: [0.8, 0.8, 0.8], crushT: 4, hp: 0.5, variant: rng.int(4) });
      for (let k = 0; k < 5; k++) { c.thing('lorry', -27, (k - 2) * 31 + 4, HALF + rng.range(-0.1, 0.1), { variant: rng.int(2) }); c.thing('tent', 34, (k - 2) * 12 + 90 * e, 0); c.thing('barrel', -24, (k - 2) * 31 - 5); }
    }
  }
  front() {
    const { p } = this, { s, L } = p, rng = s.rng, set = (kind: 'sandbags' | 'barrel' | 'teeth', q: Pt, yaw: number, variant: number) => { s.add({ kind, x: q.x, z: q.z, yaw, half: kind === 'sandbags' ? [1.6, 0.5, 0.42] : [0.3, 0.45, 0.3], crushT: kind === 'sandbags' ? 16 : 2, hp: 0.6, variant }); };
    for (const q of L.pits) {
      const f = s.frame(q.x, q.z, q.yaw);
      for (const v of [-4.9, 4.9]) for (const u of [-1.6, 1.8]) set('sandbags', f.at(u, v), q.yaw, rng.int(3));
      set('barrel', f.at(-5.5, 4.2), 0, rng.int(4));
    }
    for (const pts of L.trenches) for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1], b = pts[k], yaw = alongX(b.x - a.x, b.z - a.z), f = s.frame((a.x + b.x) / 2, (a.z + b.z) / 2, yaw);
      for (const u of [-1.8, 1.8]) if (rng.chance(0.75)) set('sandbags', f.at(u, 3.4 * (a.z > 0 ? -1 : 1)), yaw, rng.int(2));
      if (rng.chance(0.4)) { const c = f.at(rng.range(-3, 3), 5 * (a.z > 0 ? 1 : -1)); s.add({ kind: 'crate', x: c.x, z: c.z, yaw, half: [0.6, 0.6, 0.6], crushT: 4, hp: 0.45, variant: rng.int(4) }); }
    }
    for (const c of L.shelled) {
      const things = ['hulk', 'hulk', 'lorry', 'fieldgun', 'sandbags', 'sandbags', 'cart', 'car'] as const;
      s.around(c.x, c.z, c.r * 0.9, 13, (x, z, yaw, k) => {
        const kind = things[k];
        if (kind) s.thing(kind, x, z, yaw, { gap: 1.5, ...(kind === 'lorry' ? { variant: 2 } : kind === 'car' ? { variant: 4 } : {}) });
        else if (k < 11) p.tree('deadtree', x, z, rng.range(0.8, 1.2));
        else if (s.claim(x, z, yaw, 3.2, 0.5)) s.plant('log', x, z, { yaw });
      });
    }
  }
}
