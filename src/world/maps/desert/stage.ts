import type { PropKind } from '../../types.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { ARID } from '../../props/arid.ts';
import { CLUTTER, type ClutterInfo } from '../../props/clutter.ts';
import { alongX, local, smooth, type Pt } from '../../terrain/grid.ts';
import type { Span } from '../../design/plan.ts';
import type { Claim, Scatter } from '../../design/scatter.ts';
import type { BuildingShape, Skin } from '../../structures/index.ts';

const INFO = { ...CLUTTER, ...ARID } as Record<keyof typeof CLUTTER | keyof typeof ARID, ClutterInfo>;
export type Stuff = keyof typeof INFO;
export interface Lay extends Claim { variant?: number; scale?: number; lift?: number; stretch?: V3; }
export const PI = Math.PI;
const WHEELS: ReadonlySet<Stuff> = new Set(['lorry', 'car', 'cart', 'hulk', 'fieldgun']);

export class Stage {
  readonly s: Scatter;
  readonly x: number;
  readonly z: number;
  readonly a: number;
  constructor(s: Scatter, x = 0, z = 0, a = 0) { this.s = s; this.x = x; this.z = z; this.a = a; }
  frame(u: number, v: number, turn = 0) { const p = this.at(u, v); return new Stage(this.s, p.x, p.z, this.a + turn); }
  at(u: number, v: number) { return local(this.x, this.z, this.a, u, v); }
  range(a: number, b: number) { return this.s.rng.range(a, b); }
  int(n: number) { return this.s.rng.int(n); }
  chance(p: number) { return this.s.rng.next() < p; }
  put(kind: Stuff, u: number, v: number, turn = 0, o: Lay = {}) {
    const p = this.at(u, v), c = INFO[kind], k = o.scale ?? 1, q = o.stretch ?? [1, 1, 1], half: V3 = [c.half[0] * k * q[0], c.half[1] * k * q[1], c.half[2] * k * q[2]], yaw = this.a + turn;
    if (WHEELS.has(kind) && !o.force && !this.even(p.x, p.z, yaw, half[0], half[2])) return null;
    const lay = { margin: 0.2, shore: 1, gap: 0.6, ...o };
    if (!this.s.claim(p.x, p.z, yaw, half[0], half[2], lay)) return null;
    return this.s.dare(this.s.add({ kind: kind as PropKind, x: p.x, z: p.z, yaw, half, crushT: c.crushT, hp: c.hp, solid: c.solid, variant: o.variant ?? this.s.rng.int(c.variants), scale: k, lift: o.lift }), lay);
  }
  private even(x: number, z: number, yaw: number, hx: number, hz: number) {
    const y = this.s.t.at(x, z);
    return [[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([a, b]) => { const p = local(x, z, yaw, hx * a, hz * b); return Math.abs(this.s.t.at(p.x, p.z) - y) < 0.4; });
  }
  house(shape: BuildingShape, u: number, v: number, turn = 0, o: Claim & { skin?: Skin } = {}) { const p = this.at(u, v); return this.s.building(shape, p.x, p.z, this.a + turn, o); }
  crate(u: number, v: number, q = this.range(0.5, 0.85), turn = this.range(0, 3)) {
    const p = this.at(u, v);
    if (this.s.claim(p.x, p.z, this.a + turn, q, q, { margin: 0.1, gap: 0.6, shore: 1 })) this.s.add({ kind: 'crate', x: p.x, z: p.z, yaw: this.a + turn, half: [q, q, q], crushT: 4, hp: 0.45, variant: this.int(4) });
  }
  line(kind: Stuff, pts: readonly (readonly [number, number])[], o: { keep?: number; variant?: (k: number) => number; gap?: number; stretch?: V3; slope?: number; shore?: number } = {}): number {
    const c = INFO[kind], q = o.stretch ?? [1, 1, 1], half: V3 = [c.half[0] * q[0], c.half[1] * q[1], c.half[2] * q[2]];
    return this.s.run(pts.map(([u, v]) => this.at(u, v)), { piece: half[0] * 2, depth: half[2], keep: o.keep ?? 0.95, gap: o.gap ?? 1, slope: o.slope ?? 0.5, shore: o.shore ?? 2, put: (x, z, yaw, k) => { this.s.add({ kind: kind as PropKind, x, z, yaw, half, crushT: c.crushT, hp: c.hp, solid: c.solid, variant: o.variant ? o.variant(k) : this.int(c.variants) }); } });
  }
  wall(u0: number, v0: number, u1: number, v1: number, keep = 0.88) {
    const len = Math.hypot(u1 - u0, v1 - v0), n = Math.max(1, Math.round(len / 4)), turn = alongX(u1 - u0, v1 - v0);
    for (let k = 0; k < n; k++) if (this.chance(keep)) { const t = (k + 0.5) / n; this.put('mudwall', u0 + (u1 - u0) * t, v0 + (v1 - v0) * t, turn, { force: true, margin: 0, variant: this.chance(0.7) ? 0 : this.chance(0.6) ? 1 : 2, stretch: [len / n / 4, this.range(0.85, 1.05), 1] }); }
  }
  plot(hu: number, hv: number, o: { keep?: number; open?: readonly number[]; variant?: (k: number) => number } = {}): void {
    const c: readonly (readonly [number, number])[] = [[-hu, hv], [hu, hv], [hu, -hv], [-hu, -hv]];
    c.forEach((p, i) => { if (!o.open?.includes(i)) this.line('mudwall', [p, c[(i + 1) % 4]], { keep: o.keep ?? 0.88, variant: o.variant ?? (() => (this.chance(0.55) ? 0 : this.chance(0.6) ? 1 : 2)) }); });
  }
  palm(u: number, v: number, scale = this.range(0.7, 1.25), gap = 0.8) {
    const p = this.at(u, v);
    if (!this.s.claim(p.x, p.z, 0, 0.3, 0.3, { gap, margin: 0.5, shore: -0.5 })) return false;
    this.s.plant('palm', p.x, p.z, { scale });
    return true;
  }
  hang(o: Omit<Span, 'x' | 'z' | 'yaw' | 'deckY' | 'under'> & { kind: PropKind }, u: number, v: number, turn: number, top: number) {
    const p = this.at(u, v);
    const yaw = this.a + turn, below = Math.max(...[-0.4, 0, 0.4].map((f) => { const q = local(p.x, p.z, yaw, f * o.length, 0); return this.s.t.at(q.x, q.z); }));
    this.s.plan.span({ ...o, x: p.x, z: p.z, yaw, deckY: below + top, under: true });
  }
  bund(u: number, v: number, hu: number, hv: number, high: number, wide = 4.6) {
    const p = this.at(u, v);
    this.s.t.rect(p.x, p.z, this.a, hu + wide, hv + wide, 0, (y, _out, a, b) => { const d = Math.max(Math.abs(a) - hu, Math.abs(b) - hv); return y + high * smooth(-wide, -0.3, d) * smooth(wide, 0.3, d); });
  }
  crater(u: number, v: number, r: number) {
    const p = this.at(u, v), t = this.s.t, seen = t.cell(p.x, p.z);
    if (seen < 0 || t.edge(p.x, p.z) < r + 1.5 || this.s.taken(p.x, p.z)) return;
    t.disc(p.x, p.z, r * 1.9, (y, d) => y - 0.36 * r * smooth(r, 0.1 * r, d) + 0.13 * r * smooth(r * 0.7, r * 1.05, d) * smooth(r * 1.9, r * 1.1, d));
  }
  pit(u: number, v: number, turn = 0) {
    const q = this.frame(u, v, turn), t = this.s.t;
    if (t.edge(q.x, q.z) < 11 || !this.s.free(q.x, q.z, q.a, 5, 6, 3)) return;
    t.rect(q.x, q.z, q.a, 13, 14, 0, (y, _o, a, b) => { const d = Math.hypot(a / 1.05, b * 0.95), back = smooth(-3, 3, b); return y - 0.75 * smooth(5.5, 3.2, Math.hypot(a, Math.max(0, b))) * smooth(-13, -5, b) + 1.55 * smooth(4.4, 7, d) * smooth(12.6, 8, d) * back; });
    this.s.mark(q.x, q.z, q.a, 5, 7);
  }
  towards(p: Pt, q: Pt) { return alongX(q.x - p.x, q.z - p.z); }
}
