import type { MapProp } from '../../types.ts';
import type { Pt } from '../../terrain/grid.ts';
import type { PlantKind } from '../../props/plants.ts';
import type { Frame, Scatter } from '../../design/scatter.ts';
import { skinOf, type BuildingShape } from '../../structures/index.ts';
import type { Layout } from './layout.ts';

export type Line = 'wall' | 'fence' | 'hedge';
export interface Spot { x: number; z: number; yaw: number; }

export class Placer {
  readonly s: Scatter;
  readonly L: Layout;
  private skins: number;
  constructor(s: Scatter, L: Layout, skins = 0) {
    this.s = s;
    this.L = L;
    this.skins = skins;
  }
  house(f: Frame, shape: BuildingShape, u: number, v: number, turn = 0, o: Parameters<Scatter['building']>[4] = {}) {
    return f.building(shape, u, v, turn, { skin: skinOf(this.skins++), soft: 5, ...o });
  }
  crate(x: number, z: number, yaw = this.s.rng.range(0, 6.283), q = this.s.rng.range(0.38, 0.66)) {
    if (this.s.claim(x, z, yaw, q + 0.2, q + 0.2, { gap: 0.6, margin: 0 })) this.s.add({ kind: 'crate', x, z, yaw, half: [q, q, q], crushT: 4, hp: 0.45, variant: this.s.rng.int(4) });
  }
  hay(x: number, z: number, yaw: number, variant: number, gap = 1) {
    if (!this.s.claim(x, z, yaw, 1.2, 1.2, { gap, margin: 0 })) return false;
    this.s.add({ kind: 'hay', x, z, yaw, half: [0.8, 0.75, 0.7], crushT: 3, hp: 0.4, variant });
    return true;
  }
  hedgehog(x: number, z: number) {
    if (this.s.claim(x, z, 0, 1, 1, { gap: 0.8 })) this.s.add({ kind: 'hedgehog', x, z, yaw: this.s.rng.range(0, 3), half: [0.85, 0.7, 0.85], crushT: 50, hp: 4, variant: this.s.rng.int(2) });
  }
  rock(x: number, z: number, q: number, flat = 1) {
    const { s } = this, rng = s.rng, sx = q * rng.range(0.9, 1.4), sz = q * rng.range(0.8, 1.2);
    s.add({ kind: 'rock', x, z, yaw: rng.range(0, 6.28), half: [sx, q * rng.range(0.55, 0.85) * flat, sz], crushT: q < 0.75 ? 20 : Infinity, solid: q > 0.6, variant: rng.int(5), scale: q });
    s.mark(x, z, 0, sx, sz);
  }
  tree(kind: PlantKind, x: number, z: number, scale: number, gap = 2.4, shore = 9): MapProp | null {
    const { s } = this;
    if (s.t.edge(x, z) < gap || s.taken(x, z) || !s.dry(x, z, shore)) return null;
    s.mark(x, z, 0, 0.8, 0.8);
    return s.plant(kind, x, z, { scale });
  }
  line(pts: readonly Pt[], kind: Line, keep = 0.92, gap = 1.2) {
    const { s } = this, rng = s.rng;
    let look = -1;
    const same = (n: number) => { const v = rng.int(n); return (look = look < 0 ? v : look); };
    if (kind === 'wall') return s.run(pts, { piece: 4.5, keep, gap, depth: 0.4, put: (x, z, yaw) => { s.add({ kind: 'wall', x, z, yaw, half: [2.25, 0.8, 0.24], crushT: 25, hp: 1, variant: [0, 1, 2, 1][same(4)] }); } });
    if (kind === 'fence') return s.run(pts, { piece: 6, keep, gap, put: (x, z, yaw) => { s.add({ kind: 'fence', x, z, yaw, half: [3, 0.6, 0.08], crushT: 5, hp: 0.15, solid: false, variant: same(3) }); } });
    return s.run(pts, { piece: 4.5, keep, gap, depth: 0.8, put: (x, z, yaw) => { const h = rng.range(0.8, 1.3); s.plant('hedge', x, z, { yaw, half: [2.35, h, rng.range(0.75, 1.05)], scale: h / 1.05 }); } });
  }
  fence(f: Frame, hx: number, hz: number, kind: Line, keep: number, open = 3) {
    const p = (u: number, v: number) => f.at(u, v);
    this.line([p(-open, hz), p(-hx, hz), p(-hx, -hz), p(hx, -hz), p(hx, hz), p(open, hz)], kind, keep);
  }
  tag(f: Frame, hx: number, hz: number, value: number) {
    const { t } = this.s;
    t.rect(f.x, f.z, f.yaw, hx, hz, 0, (y, _out, _u, _v, o) => { if (!t.tag[o]) t.tag[o] = value; return y; });
  }
  use(f: Frame, u: number, v: number) { const { t } = this.s, p = f.at(u, v), c = t.cell(p.x, p.z); return c < 0 ? 0 : t.tag[c]; }
  toRoad(x: number, z: number) {
    let best = Infinity, yaw = 0;
    for (const r of this.s.plan.roads) for (let i = 0; i < r.pts.length; i += 3) {
      const p = r.pts[i], dx = p.x - x, dz = p.z - z, d = dx * dx + dz * dz;
      if (d < best) { best = d; yaw = Math.atan2(dx, dz); }
    }
    return yaw;
  }
  spot(x: number, z: number, hx: number, hz: number, r = 55, steep = 0.14, yaw?: number): Spot | null {
    const { s, L } = this;
    let best: Spot | null = null, score = Infinity;
    for (let k = 0; k < 42; k++) {
      const a = k * 2.39996, d = r * Math.sqrt(k / 42), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      if (Math.abs(px) > 1840 || Math.abs(pz) > 1880 || L.wood(px, pz) > 0.45) continue;
      const w = yaw ?? this.toRoad(px, pz), f = s.frame(px, pz, w), hs = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].map(([u, v]) => { const p = f.at(u * hx, v * hz); return s.t.at(p.x, p.z); });
      const rise = (Math.max(...hs) - Math.min(...hs)) / Math.hypot(hx, hz) / 2, q = rise + 0.0008 * d;
      if (rise > steep || q >= score || !s.dry(px, pz, 8 + Math.max(hx, hz)) || !s.free(px, pz, w, hx, hz, 2)) continue;
      best = { x: px, z: pz, yaw: w };
      score = q;
    }
    return best;
  }
}
