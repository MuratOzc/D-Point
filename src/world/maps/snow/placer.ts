import type { MapProp, PropKind } from '../../types.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { CLUTTER, type ClutterInfo } from '../../props/clutter.ts';
import type { Pt } from '../../terrain/grid.ts';
import { HIGHLAND } from '../../props/highland.ts';
import type { Claim, Scatter } from '../../design/scatter.ts';
import type { BuildingShape, Skin } from '../../structures/index.ts';
import { TAG } from './land.ts';
import type { Layout } from './layout.ts';

export const INFO = { ...CLUTTER, ...HIGHLAND } as Record<keyof typeof CLUTTER | keyof typeof HIGHLAND, ClutterInfo>;
export type Stuff = keyof typeof INFO;
export interface Home { x: number; z: number; yaw: number; hx: number; hz: number; farm: boolean; }
export const TREE = ['spruce', 'pine', 'baretree', 'deadtree'] as const;
export type Tree = (typeof TREE)[number];

export class Placer {
  readonly s: Scatter;
  readonly L: Layout;
  readonly homes: Home[] = [];
  constructor(s: Scatter, L: Layout) {
    this.s = s;
    this.L = L;
  }
  house(shape: BuildingShape, x: number, z: number, yaw: number, o: { skin?: Skin; home?: boolean; farm?: boolean; margin?: number; gap?: number } = {}) {
    if (!this.s.building(shape, x, z, yaw, { skin: o.skin, margin: o.margin ?? 1.2, gap: o.gap ?? 0.8 })) return false;
    if (o.home) this.homes.push({ x, z, yaw, hx: shape.half[0], hz: shape.half[2], farm: !!o.farm });
    return true;
  }
  firm(shape: BuildingShape, x: number, z: number, yaw: number, o: { skin?: Skin; home?: boolean; margin?: number; gap?: number } = {}) {
    for (let k = 0; k < 90; k++) if (this.house(shape, x + Math.cos(k * 2.4) * Math.sqrt(k) * 1.9, z + Math.sin(k * 2.4) * Math.sqrt(k) * 1.9, yaw, o)) return;
  }
  put(kind: Stuff, x: number, z: number, yaw: number, o: Claim & { variant?: number; scale?: number; stretch?: V3; lift?: number } = {}): MapProp | null {
    const c = INFO[kind], k = o.scale ?? 1, q = o.stretch ?? [1, 1, 1], half: V3 = [c.half[0] * k * q[0], c.half[1] * k * q[1], c.half[2] * k * q[2]];
    return this.s.claim(x, z, yaw, half[0], half[2], { margin: 0.25, shore: 2, ...o }) ? this.s.add({ kind: kind as PropKind, x, z, yaw, half, crushT: c.crushT, hp: c.hp, solid: c.solid, variant: o.variant ?? this.s.rng.int(c.variants), scale: k, lift: o.lift }) : null;
  }
  crate(x: number, z: number, yaw: number, q = this.s.rng.range(0.5, 0.85)) {
    if (this.s.claim(x, z, yaw, q + 0.3, q + 0.3, { margin: 0 })) this.s.add({ kind: 'crate', x, z, yaw, half: [q, q, q], crushT: 4, hp: 0.45, variant: this.s.rng.int(4) });
  }
  path(a: Pt, b: Pt, r = 1.7, tag: number = TAG.path) {
    const { t } = this.s, n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 1.5));
    for (let k = 0; k <= n; k++) t.disc(a.x + ((b.x - a.x) * k) / n + 0.6 * Math.sin(k * 0.7), a.z + ((b.z - a.z) * k) / n + 0.6 * Math.cos(k * 0.9), r, (y, _d, _x, _z, o) => { if (t.tag[o] === TAG.none) t.tag[o] = tag; return y; });
  }
  boundary(pts: Pt[], kind: 'fence' | 'wall', keep: number) {
    const { s } = this, piece = kind === 'wall' ? 4.5 : 6, line = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], from = line[i - 1], len = Math.hypot(b.x - a.x, b.z - a.z), f = (Math.max(1, Math.round(len / piece)) * piece) / len;
      line.push({ x: from.x + (b.x - a.x) * f, z: from.z + (b.z - a.z) * f });
    }
    if (kind === 'wall') return s.run(line, { piece, keep, gap: 1.4, put: (x, z, yaw) => { s.add({ kind: 'wall', x, z, yaw, half: [2.28, 0.6, 0.32], crushT: 25, hp: 1, variant: 1 }); } });
    return s.run(line, { piece, keep, gap: 1.2, put: (x, z, yaw) => { s.add({ kind: 'fence', x, z, yaw, half: [3, 0.6, 0.08], crushT: 5, hp: 0.15, solid: false, variant: 0 }); } });
  }
  tree(x: number, z: number, kind: Tree, scale: number, gap = 2.4) {
    const { s } = this;
    if (s.t.edge(x, z) < gap || s.taken(x, z) || !s.dry(x, z, 5)) return false;
    s.plant(kind, x, z, { scale });
    s.mark(x, z, 0, 0.8, 0.8);
    return true;
  }
  log(x: number, z: number, yaw: number) { if (this.s.claim(x, z, yaw, 3.2, 0.45, { margin: 0.2, shore: 2 })) this.s.plant('log', x, z, { yaw }); }
}
