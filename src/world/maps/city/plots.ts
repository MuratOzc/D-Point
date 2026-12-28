import { Rng } from '../../../core/math.ts';
import { PAVEMENT } from '../../design/plan.ts';
import type { Scatter } from '../../design/scatter.ts';
import type { ClutterKind } from '../../props/clutter.ts';
import { local, type Pt } from '../../terrain/grid.ts';
import { inPark } from './cover.ts';
import type { Town } from './build.ts';
import { H, TINTS } from './houses.ts';
import { SQUARE, STATION, TAG, WORKS, type Layout } from './layout.ts';

interface Plot { x: number; z: number; yaw: number; hx: number; hz: number; garden: boolean; }
const HUTS = 22;

/** Gardens and walled courtyards on the land behind the houses. */
export class Plots {
  private readonly s: Scatter;
  private readonly L: Layout;
  private readonly rng = new Rng(3307);
  private readonly list: Plot[] = [];
  private readonly housed = new Set<object>();
  constructor(s: Scatter, L: Layout) { this.s = s; this.L = L; }
  has(stand: object) { return this.housed.has(stand); }
  lay(town: Town) {
    const { rng } = this, stands = [...town.stands];
    for (const b of stands) {
      const [w, h, d] = H[b.id].half;
      if (h < 3 || w > 16) continue;
      for (const hz of [9, 7, 5.5]) {
        const c = local(b.x, b.z, b.yaw, 0, -d - hz - 1.4);
        if (this.claim(c, b.yaw, Math.max(6, w - 0.5), hz)) { this.housed.add(b); break; }
      }
    }
    for (let k = 0; k < 3200; k++) {
      const c = { x: rng.range(-630, 440), z: rng.range(-580, 580) };
      let near = Infinity, yaw = 0;
      for (const b of stands) { const d = Math.hypot(b.x - c.x, b.z - c.z); if (d < near) { near = d; yaw = b.yaw; } }
      this.claim(c, yaw + (rng.int(2) * Math.PI) / 2, rng.range(8, 13), rng.range(6, 10));
    }
    let huts = 0;
    for (const p of this.list) if (p.garden && huts < HUTS && p.hx > 7) {
      const e = rng.chance(0.5) ? 1 : -1, c = local(p.x, p.z, p.yaw, e * (p.hx - 3), -p.hz + 2.2);
      if (town.put('hut', c.x, c.z, p.yaw, TINTS.old, { gap: PAVEMENT })) huts++;
    }
  }
  private open(x: number, z: number) {
    const { s, L } = this, { t } = s, o = t.cell(x, z);
    return o >= 0 && t.edge(x, z) > PAVEMENT + 2.5 && !s.taken(x, z) && t.tag[o] === 0 && inPark(x, z) === 0 && Math.abs(L.canal.off(x, z)) > 36 && Math.hypot(x - SQUARE.x, z - SQUARE.z) > 64 && !(x > 344 && Math.abs(z - STATION.z) < 92) && !(Math.abs(x - WORKS.x) < 104 && Math.abs(z - WORKS.z) < 122);
  }
  private claim(c: Pt, yaw: number, hx: number, hz: number) {
    if (this.L.yards.some((p) => Math.hypot(p.x - c.x, p.z - c.z) < 74)) return false;
    for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) { const p = local(c.x, c.z, yaw, (i / 3) * (hx + 0.6), (j / 2) * (hz + 0.6)); if (!this.open(p.x, p.z)) return false; }
    const garden = this.rng.chance(0.58), { t } = this.s;
    this.list.push({ ...c, yaw, hx, hz, garden });
    t.rect(c.x, c.z, yaw, hx, hz, 0.1, (y, _out, u, v, o) => {
      const bed = Math.abs(u) > 1.2 && Math.abs(u) < hx - 1.6 && Math.abs(v) < hz - 1.6 && Math.abs(v) > (hz > 7 ? 0.9 : -1);
      t.tag[o] = garden ? (bed ? (u > 0 && v > 0 ? TAG.bed : TAG.dug) : TAG.lawn) : TAG.court;
      return y;
    });
    return true;
  }
  dress() {
    const { s, rng } = this;
    for (const p of this.list) {
      const P = (u: number, v: number) => local(p.x, p.z, p.yaw, u, v), loose = (kind: ClutterKind, u: number, v: number, turn: number) => { const c = P(u, v); s.thing(kind, c.x, c.z, p.yaw + turn, { gap: 1.5 }); };
      const { hx, hz } = p, ring = [P(-hx, hz), P(-hx, -hz), P(hx, -hz), P(hx, hz)], tree = (u: number, v: number, scale: number) => { const c = P(u, v); if (s.claim(c.x, c.z, 0, 0.6, 0.6, { gap: 2, margin: 0.4 })) s.plant(rng.chance(0.85) ? 'baretree' : 'deadtree', c.x, c.z, { scale }); };
      const front = rng.chance(0.5) ? [P(hx, hz), P(3, hz)] : [P(-3, hz), P(-hx, hz)];
      if (p.garden) {
        for (const line of [ring, front]) s.run(line, { piece: 6, depth: 0.1, keep: 0.82, gap: 2, shore: 2, put: (x, z, yaw) => { s.add({ kind: 'fence', x, z, yaw, half: [3, 0.6, 0.08], crushT: 5, hp: 0.15, solid: false, variant: 0 }); } });
        for (const e of [-1, 1]) if (rng.chance(0.7)) tree(e * (hx - 0.9), rng.range(-0.6, 0.6) * hz, rng.range(0.42, 0.6));
        if (rng.chance(0.6)) loose('barrel', rng.range(-1, 1), -hz + 0.8, 0);
        if (rng.chance(0.35)) loose('woodpile', rng.range(-0.5, 0.5) * hx, -hz + 0.9, 0);
        if (rng.chance(0.3)) loose('bench', 0, hz - 0.8, Math.PI);
        for (let k = 0; k < 3; k++) { const c = P(rng.range(-1, 1) * hx, (rng.chance(0.5) ? 1 : -1) * (hz + 0.5)); if (!s.taken(c.x, c.z)) s.plant('scrub', c.x, c.z, { scale: rng.range(0.5, 0.9) }); }
      } else {
        const v = rng.chance(0.75) ? 2 : 3;
        for (const line of [ring, front]) s.run(line, { piece: 4.5, depth: 0.25, keep: 0.8, gap: 2, shore: 2, put: (x, z, yaw) => { s.add({ kind: 'wall', x, z, yaw, half: [2.25, 1.0, 0.22], crushT: 14, hp: 0.5, variant: v }); } });
        if (rng.chance(0.6)) tree(rng.range(-0.5, 0.5) * hx, rng.range(-0.4, 0.4) * hz, rng.range(0.7, 1));
        for (const [kind, chance] of [['woodpile', 0.6], ['barrel', 0.7], ['barrel', 0.4], ['cart', 0.35], ['trough', 0.2], ['car', 0.12]] as const) if (rng.chance(chance)) { const side = rng.chance(0.5) ? 1 : -1; loose(kind, side * rng.range(0.3, 0.8) * hx, -hz + rng.range(1.4, 2.4), rng.range(-0.2, 0.2)); }
      }
    }
  }
}
