import { Rng } from '../../core/math.ts';
import type { ClutterInfo } from './clutter.ts';
import { local } from '../terrain/grid.ts';
import type { Scatter } from '../design/scatter.ts';
import type { Placed, Wall } from '../structures/index.ts';

export type HomeKind = 'bicycle' | 'dustbin' | 'handpump' | 'churns' | 'laundry' | 'ladder' | 'doghouse' | 'cafe' | 'flowerbox' | 'newsstand';
const row = (hx: number, hy: number, hz: number, crushT: number, hp: number, variants: number): ClutterInfo => ({ half: [hx, hy, hz], crushT, hp, variants, solid: false });

export const HOME: Record<HomeKind, ClutterInfo> = {
  bicycle: row(0.9, 0.52, 0.3, 0.5, 0.03, 2),
  dustbin: row(0.28, 0.4, 0.28, 0.8, 0.04, 2),
  handpump: row(0.6, 0.8, 0.45, 3, 0.1, 2),
  churns: row(0.55, 0.35, 0.3, 0.8, 0.05, 2),
  laundry: row(2.1, 1.0, 0.35, 0.5, 0.03, 2),
  ladder: row(0.3, 1.6, 0.42, 0.5, 0.03, 2),
  doghouse: row(0.5, 0.5, 0.55, 1.2, 0.05, 2),
  cafe: row(0.85, 0.47, 0.8, 0.8, 0.04, 2),
  flowerbox: row(0.6, 0.32, 0.22, 0.8, 0.04, 2),
  newsstand: row(0.75, 0.95, 0.42, 1.2, 0.05, 2),
};

type Share = Partial<Record<HomeKind, number>>;
export interface Habits {
  street: Share;
  yard: Share;
  open: Share;
}

const APRON = 1.2;
const within = (o: Placed, x: number, z: number) => { const c = Math.cos(o.yaw), s = Math.sin(o.yaw), dx = x - o.x, dz = z - o.z; return Math.abs(dx * c - dz * s) < o.shape.half[0] + 0.3 && Math.abs(dx * s + dz * c) < o.shape.half[2] + 0.3; };

const STILL = 6, REST = 14;
/** Must run last: it draws from numbers of its own, so nothing that stands already moves. */
export function live(s: Scatter, habits: Habits): void {
  const rng = new Rng(s.plan.seed * 389 + 41), reach = (b: Placed) => Math.hypot(b.shape.half[0], b.shape.half[2]);
  const holy = s.houses.filter((b) => b.shape.kind === 'church'), graves = s.props.filter((p) => p.kind === 'grave');
  const quiet = (x: number, z: number) => holy.some((b) => { const c = Math.cos(b.yaw), k = Math.sin(b.yaw), dx = x - b.x, dz = z - b.z; return Math.abs(dx * c - dz * k) < b.shape.half[0] + STILL && Math.abs(dx * k + dz * c) < b.shape.half[2] + STILL; }) || graves.some((g) => Math.hypot(g.x - x, g.z - z) < REST);
  for (const b of s.houses) {
    const { kind, lost, cells, walls, half: [hx, , hz] } = b.shape;
    if ((kind !== 'house' && kind !== 'barn') || lost.length > cells.length * 0.25) continue;
    const near = s.houses.filter((o) => o !== b && Math.hypot(o.x - b.x, o.z - b.z) < reach(o) + reach(b) + 3);
    for (const w of walls) if (!w.inner && !w.bend && !w.lean && w.levels[0] < 0.6) along(s, rng, habits, b, w, near, quiet);
    for (const [k, share] of Object.entries(habits.open) as [HomeKind, number][]) {
      if (!rng.chance(share)) continue;
      const { half, variants, ...rest } = HOME[k], turn = rng.pick([1, 2, 3]), out = rng.range(2.6, 6), slide = rng.range(-0.8, 0.8);
      const p = turn === 2 ? local(b.x, b.z, b.yaw, slide * hx, -hz - out) : local(b.x, b.z, b.yaw, (turn === 1 ? 1 : -1) * (hx + out), slide * hz);
      if (!quiet(p.x, p.z)) s.put({ kind: k, x: p.x, z: p.z, yaw: b.yaw + (turn * Math.PI) / 2 + rng.range(-0.2, 0.2), half: [...half], ...rest, variant: rng.int(variants) }, { gap: 1.2, slope: 0.18, shore: 4 });
    }
  }
}
function along(s: Scatter, rng: Rng, habits: Habits, b: Placed, w: Wall, near: readonly Placed[], quiet: (x: number, z: number) => boolean) {
  const world = (a: number, out: number): { x: number; z: number } => local(b.x, b.z, b.yaw, w.o[0] + w.u[0] * a + w.n[0] * out, w.o[1] + w.u[1] * a + w.n[1] * out);
  const yaw = b.yaw + Math.atan2(w.n[0], w.n[1]), front = world(w.length / 2, 5), share = s.t.edge(front.x, front.z) < 2.2 ? habits.street : habits.yard, kinds = Object.keys(share) as HomeKind[];
  for (let a = 0.5; a < w.length - 0.5;) {
    let dice = rng.next();
    const kind = kinds.find((k) => (dice -= share[k]!) < 0);
    if (!kind) { a += 2.2; continue; }
    const { half: [hx, hy, hz], variants, ...rest } = HOME[kind], mid = a + hx, variant = rng.int(variants), sway = rng.range(-0.15, 0.15);
    a = mid + hx + 0.3;
    if (a > w.length || w.openings.some((o) => o.s1 > mid - hx - 0.1 && o.s0 < mid + hx + 0.1 && o.y0 < Math.max(0.5, hy * 2 - 0.25))) continue;
    const p = world(mid, hz + 0.06), clear = [-1, 0, 1].every((u) => [0, 1, 2].every((v) => {
      const d = v * hz + 0.06, q = world(mid + u * hx, d);
      return s.t.edge(q.x, q.z) >= 0.6 && s.t.slope(q.x, q.z) < 0.3 && (d <= APRON || !s.taken(q.x, q.z)) && !near.some((o) => within(o, q.x, q.z));
    }));
    if (!clear || quiet(p.x, p.z) || !s.dry(p.x, p.z, 3) || s.t.slope(p.x, p.z) > 0.2) continue;
    s.add({ kind, x: p.x, z: p.z, yaw: yaw + (hx === hz ? sway : 0), half: [hx, hy, hz], ...rest, variant });
    s.mark(p.x, p.z, yaw, hx, hz);
  }
}
export function welcome(s: Scatter, variant: number): void {
  const homes = s.houses.filter((b) => b.shape.kind === 'house'), put: { x: number; z: number }[] = [];
  const built = (x: number, z: number) => {
    let n = 0;
    for (const b of homes) if (Math.abs(b.x - x) < 60 && Math.abs(b.z - z) < 60 && Math.hypot(b.x - x, b.z - z) < 60 && ++n > 3) return true;
    return false;
  };
  for (const r of s.plan.roads) for (const way of [1, -1]) {
    const pts = way > 0 ? r.pts : [...r.pts].reverse();
    let bare = Math.min(...homes.map((b) => Math.hypot(b.x - pts[0].x, b.z - pts[0].z)));
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i], q = pts[i - 1], l = Math.hypot(p.x - q.x, p.z - q.z);
      if (!built(p.x, p.z)) { bare += l; continue; }
      const far = bare > 110;
      bare = 0;
      if (!far || l < 1e-6 || put.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 90)) continue;
      const dx = (p.x - q.x) / l, dz = (p.z - q.z) / l, off = r.width / 2 + 1.4;
      if (s.thing('sign', p.x - dz * off, p.z + dx * off, Math.atan2(-dx, -dz), { gap: 0.5, shore: 3, variant })) put.push(p);
    }
  }
}
