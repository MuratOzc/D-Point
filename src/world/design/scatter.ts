import { Rng } from '../../core/math.ts';
import type { MapProp, PropKind } from '../types.ts';
import type { V3 } from '../../core/types/ids.ts';
import { crowded } from './clear.ts';
import { CLUTTER, type ClutterKind } from '../props/clutter.ts';
import { PLANTS, type PlantKind } from '../props/plants.ts';
import { raiseBuildings, type Building, type BuildingShape, type Placed, type Skin } from '../structures/index.ts';
import { alongX, local, type Pt } from '../terrain/grid.ts';
import type { Ground } from '../terrain/ground.ts';
import { IceSheet } from '../terrain/ice.ts';
import { KINDS } from '../props/kinds.ts';
import { Ledges } from '../terrain/ledges.ts';
import { approach, crossed, cut, mend } from './mend.ts';
import type { Plan, Road, Span } from './plan.ts';
import type { MapDesign } from './recipe.ts';
import type { Terrain } from '../terrain/relief.ts';
import { bed, stand } from '../props/stand.ts';

const INF = Infinity, THICK = 1.1;
const SPAN_HP: Partial<Record<PropKind, number>> = { bridge: 160, viaduct: 140, stonearch: 160, pier: 14 };
const pieces = (s: Span) => Math.max(1, Math.ceil(s.length / (s.piece ?? 24) - 0.01));
export interface Deck extends Required<Pick<Span, 'x' | 'z' | 'yaw' | 'length' | 'width' | 'deckY' | 'under'>> { prop: MapProp; }
export interface Thing {
  kind: PropKind;
  x: number; z: number; yaw?: number;
  half: V3;
  crushT?: number;
  hp?: number;
  solid?: boolean;
  variant?: number;
  scale?: number;
  lift?: number;
  y?: number;
  slope?: number;
}
export interface Claim {
  gap?: number;
  margin?: number;
  soft?: number;
  level?: number;
  shore?: number;
  slope?: number;
  force?: boolean;
  snug?: number;
}
export interface Run {
  piece: number;
  depth?: number;
  keep?: number;
  gap?: number;
  slope?: number;
  shore?: number;
  put(x: number, z: number, yaw: number, k: number): void;
}

export class Scatter {
  readonly props: MapProp[] = [];
  readonly decks: Deck[] = [];
  readonly ledges = new Ledges();
  ice: IceSheet | null = null;
  buildings: readonly Building[] = [];
  private readonly placed: Placed[] = [];
  readonly plan: Plan;
  readonly t: Terrain;
  readonly rng: Rng;
  g!: Ground;
  private readonly D: MapDesign;
  private readonly occ: Uint8Array;
  private readonly fixed = new Map<number, number>();
  private readonly lift = new Map<number, number>();
  private readonly bold = new Set<number>();
  private readonly holds = new Map<number, number>();
  constructor(plan: Plan, design: MapDesign, t: Terrain) {
    this.plan = plan;
    this.D = design;
    this.t = t;
    this.occ = new Uint8Array(t.g.n * t.g.n);
    this.rng = new Rng(plan.seed * 101 + 77);
    for (const p of [...plan.spawns.blue.ground, ...plan.spawns.red.ground]) this.mark(p.x, p.z, p.yaw, 42, 42);
    for (const s of plan.spans) if (s.pillars !== undefined) this.pillars(s, s.pillars);
    for (const s of plan.spans) if (!s.under) this.mark(s.x, s.z, s.yaw, s.length / 2 + 6, s.width / 2 + 2);
  }
  private pillars(s: Span, variant: number) {
    const n = pieces(s), l = s.length / n, hz = Math.min(s.width / 2 - 0.4, 4);
    for (let k = 1; k < n; k++) {
      const c = local(s.x, s.z, s.yaw, (k - n / 2) * l, 0);
      if (!this.free(c.x, c.z, s.yaw, 0.9, hz, 0.4)) continue;
      this.holds.set(this.add({ kind: 'pillar', x: c.x, z: c.z, yaw: s.yaw, half: [0.75, 1, hz], variant }).id, s.deckY - (s.thick ?? THICK));
      this.mark(c.x, c.z, s.yaw, 1, hz + 0.3);
    }
  }
  get houses(): readonly Placed[] { return this.placed; }
  add(o: Thing): MapProp {
    const p: MapProp = { id: this.props.length, kind: o.kind, x: o.x, y: 0, z: o.z, yaw: o.yaw ?? 0, scale: o.scale ?? 1, half: o.half, crushT: o.crushT ?? INF, hp: o.hp ?? INF, solid: o.solid ?? true, variant: o.variant ?? 0 };
    if (o.slope) p.slope = o.slope;
    if (o.y !== undefined) this.fixed.set(p.id, o.y);
    if (o.lift) this.lift.set(p.id, o.lift);
    this.props.push(p);
    return p;
  }
  private rect(x: number, z: number, yaw: number, hx: number, hz: number, f: (px: number, pz: number) => boolean) {
    const c = Math.cos(yaw), s = Math.sin(yaw), e = this.t.g.cell * 0.45, nu = Math.max(1, Math.ceil(hx / e)), nv = Math.max(1, Math.ceil(hz / e));
    for (let a = -nu; a <= nu; a++) {
      for (let b = -nv; b <= nv; b++) {
        const u = (a / nu) * hx, v = (b / nv) * hz;
        if (!f(x + u * c + v * s, z - u * s + v * c)) return false;
      }
    }
    return true;
  }
  mark(x: number, z: number, yaw: number, hx: number, hz: number) {
    this.rect(x, z, yaw, hx, hz, (px, pz) => {
      const c = this.t.cell(px, pz);
      if (c >= 0) this.occ[c] = 1;
      return true;
    });
  }
  free(x: number, z: number, yaw: number, hx: number, hz: number, gap = 1) {
    return this.rect(x, z, yaw, hx, hz, (px, pz) => {
      const c = this.t.cell(px, pz);
      return c < 0 || (this.occ[c] === 0 && this.t.roadMap[c * 4 + 1] / 16 - 4 >= gap);
    });
  }
  taken(x: number, z: number) {
    const c = this.t.cell(x, z);
    return c < 0 || this.occ[c] !== 0;
  }
  claim(x: number, z: number, yaw: number, hx: number, hz: number, o: Claim = {}) {
    if (!this.dry(x, z, (o.shore ?? 6) + Math.min(hx, hz)) || (!o.force && !this.free(x, z, yaw, hx, hz, o.gap ?? 1)) || (o.slope !== undefined && this.t.slope(x, z) > o.slope)) return false;
    const m = o.margin ?? 0.4;
    this.mark(x, z, yaw, hx + m, hz + m);
    if (o.soft) this.t.pad(x, z, yaw, hx, hz, o.soft, o.level);
    return true;
  }
  put(o: Thing, c: Claim = {}) { return this.claim(o.x, o.z, o.yaw ?? 0, o.half[0], o.half[2], c) ? this.dare(this.add(o), c) : null; }
  dare(p: MapProp, c: Claim) { if (c.force || (c.gap ?? 1) < 0) this.bold.add(p.id); return p; }
  building(shape: BuildingShape, x: number, z: number, yaw: number, o: Claim & { skin?: Skin; rubble?: boolean } = {}) {
    if (!this.claim(x, z, yaw, shape.half[0] - (o.snug ?? 0), shape.half[2], { gap: 0.8, margin: 1.2, soft: 7, shore: 0, ...o })) return false;
    this.placed.push({ shape, x, y: NaN, z, yaw, skin: o.skin, rubble: o.rubble });
    return true;
  }
  plant(kind: PlantKind, x: number, z: number, o: { scale?: number; yaw?: number; half?: V3; variant?: number } = {}): MapProp {
    const p = PLANTS[kind], k = o.scale ?? 1, r = p.trunkR * k, tree = p.shape === 'tree';
    return this.add({
      kind, x, z, yaw: o.yaw ?? this.rng.range(0, 6.283), half: o.half ?? (tree ? [r, (p.height * k) / 2, r] : [p.half[0] * k, p.half[1] * k, p.half[2] * k]),
      crushT: p.crushT * k, hp: tree ? 0.5 + r * 3 : 0.12 + p.crushT * 0.03, solid: tree || p.crushT > 5, variant: o.variant ?? this.rng.int(p.variants), scale: k,
    });
  }
  thing(kind: ClutterKind, x: number, z: number, yaw = this.rng.range(0, 6.283), o: Claim & { variant?: number; scale?: number } = {}): MapProp | null {
    const c = CLUTTER[kind], k = o.scale ?? 1, half: V3 = [c.half[0] * k, c.half[1] * k, c.half[2] * k];
    return this.claim(x, z, yaw, half[0], half[2], { margin: 0.25, shore: 2, ...o }) ? this.dare(this.add({ kind, x, z, yaw, half, crushT: c.crushT, hp: c.hp, solid: c.solid, variant: o.variant ?? this.rng.int(c.variants), scale: k }), o) : null;
  }
  frame(x: number, z: number, yaw: number) { return new Frame(this, x, z, yaw); }
  dry(x: number, z: number, m: number) { return (!this.D.shore || this.D.shore(x, z) > m) && this.t.height(x, z) > this.t.water + 0.9; }
  run(pts: readonly Pt[], o: Run) {
    const laid: V3[] = [], depth = o.depth ?? 0.5;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z), n = Math.floor(len / o.piece + 0.02), dx = (b.x - a.x) / len, dz = (b.z - a.z) / len, yaw = alongX(dx, dz);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) * (len / n), x = a.x + dx * t, z = a.z + dz * t;
        if (this.rng.next() > (o.keep ?? 0.9) || !this.dry(x, z, o.shore ?? 9) || !this.free(x, z, yaw, o.piece / 2, depth, o.gap ?? 1.2) || this.t.slope(x, z) > (o.slope ?? 0.45)) continue;
        o.put(x, z, yaw, k);
        laid.push([x, z, yaw]);
      }
    }
    for (const [x, z, yaw] of laid) this.mark(x, z, yaw, Math.max(0.1, o.piece / 2 - 0.3), depth + 0.1);
    return laid.length;
  }
  beside(r: Road, o: { off: number; gap: number; sides?: readonly (1 | -1)[]; from?: number; to?: number; put(x: number, z: number, yaw: number, side: 1 | -1): boolean | void }) {
    const n = r.pts.length, last = Math.min(n - 1, Math.floor(n * (o.to ?? 1)));
    let acc = o.gap / 2;
    for (let i = Math.max(1, Math.floor(n * (o.from ?? 0))); i <= last; i++) {
      const a = r.pts[i - 1], b = r.pts[i], l = Math.hypot(b.x - a.x, b.z - a.z);
      acc += l;
      if (acc < o.gap || l < 1e-6) continue;
      const yaw = alongX(b.x - a.x, b.z - a.z);
      let done = false;
      for (const side of o.sides ?? [1, -1]) {
        const p = local(b.x, b.z, yaw, 0, side * (r.width / 2 + o.off));
        if (o.off > 0 && this.t.edge(p.x, p.z) < Math.min(o.off, 1) * 0.5) continue;
        if (o.put(p.x, p.z, yaw, side) !== false) done = true;
      }
      if (done) acc = 0;
    }
  }
  around(x: number, z: number, r: number, n: number, put: (x: number, z: number, yaw: number, k: number) => void, inner = 0) {
    for (let k = 0; k < n; k++) {
      const a = this.rng.range(0, 6.283), d = Math.sqrt(this.rng.range((inner / r) ** 2, 1)) * r;
      put(x + Math.cos(a) * d, z + Math.sin(a) * d, this.rng.range(0, 6.283), k);
    }
  }
  found() {
    for (const b of this.placed) if (Number.isNaN(b.y)) b.y = this.t.height(b.x, b.z);
    approach(this.t, this.plan.spans);
    return cut(this.t, this.placed);
  }
  settle() {
    for (const p of this.props) {
      const b = this.fixed.has(p.id) ? null : bed(p, (x, z) => this.t.height(x, z));
      if (b) this.t.pad(b.x, b.z, p.yaw, b.hx, b.hz, 2.5, b.y);
    }
    const most = this.found();
    for (const b of this.placed) for (const g of b.shape.grounds) { const p = local(b.x, b.z, b.yaw, g.x, g.z); if (!crossed(this.t, p.x, p.z, b.yaw, g.w / 2, g.d / 2)) this.ledges.floor(p.x, p.z, b.yaw, g.w / 2, g.d / 2, g.round > 0, b.y, !!b.rubble); }
    this.ledges.close();
    const bare = (x: number, z: number) => this.t.height(x, z), none = new Set<number>(), H = (x: number, z: number) => this.ledges.height(x, z, INF, bare, none);
    mend(this.t, this.props, this.placed, this.ledges.list, most, H);
    this.t.release();
    const hung = new Set<MapProp>(), keep = (gone: ReadonlySet<MapProp>) => {
      let n = 0;
      for (const p of this.props) if (!gone.has(p)) this.props[n++] = p;
      this.props.length = n;
    };
    for (const p of this.props) {
      const y0 = this.fixed.get(p.id);
      if (y0 !== undefined) { p.y = y0; continue; }
      const top = this.holds.get(p.id), lift = this.lift.get(p.id) ?? 0;
      if (lift > 0 || top !== undefined) p.y = H(p.x, p.z); else if (!stand(p, H)) hung.add(p);
      if (top !== undefined) p.half = [p.half[0], Math.max(0.1, (top - p.y) / 2), p.half[2]];
      p.y += lift;
    }
    keep(hung);
    keep(crowded(this.props, { t: this.t, placed: this.placed, spans: this.plan.spans, own: (p) => this.fixed.has(p.id) || (this.lift.get(p.id) ?? 0) > 0 || this.holds.has(p.id), bold: (p) => this.bold.has(p.id) }));
    for (const s of this.plan.spans) {
      const n = pieces(s), l = s.length / n, thick = s.thick ?? THICK;
      for (let k = 0; k < n; k++) {
        const c = local(s.x, s.z, s.yaw, (k - (n - 1) / 2) * l, 0);
        const prop = this.add({ kind: s.kind ?? 'bridge', x: c.x, z: c.z, yaw: s.yaw, half: [l / 2, thick / 2, s.width / 2], crushT: s.crushT, hp: s.hp ?? SPAN_HP[s.kind ?? 'bridge'], variant: s.variant });
        prop.y = s.deckY - thick;
        prop.deck = true;
        this.decks.push({ x: c.x, z: c.z, yaw: s.yaw, length: l, width: s.width, deckY: s.deckY, under: !!s.under, prop });
      }
    }
    const { ice } = this.plan;
    if (ice) this.ice = new IceSheet(ice, this.plan.seed, (x, z, hx, hz) => Object.assign(this.add({ kind: 'icesheet', x, z, yaw: 0, half: [hx, ice.thick / 2, hz], crushT: ice.crushT, hp: ice.hp, solid: false, variant: 0 }), { y: ice.y - ice.thick, deck: true, floe: true } as const));
    this.props.forEach((p, i) => { p.id = i; });
    this.buildings = raiseBuildings(this.props, this.placed);
    return this.props;
  }
  count(...kinds: PropKind[]) { return this.props.reduce((n, p) => n + (kinds.includes(p.kind) ? 1 : 0), 0); }
  leafy() { return this.props.reduce((n, p) => n + (KINDS[p.kind].leafy ? 1 : 0), 0); }
}
export class Frame {
  readonly s: Scatter;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  constructor(s: Scatter, x: number, z: number, yaw: number) {
    this.s = s;
    this.x = x;
    this.z = z;
    this.yaw = yaw;
  }
  at(u: number, v: number) { return local(this.x, this.z, this.yaw, u, v); }
  sub(u: number, v: number, turn = 0) { const p = this.at(u, v); return new Frame(this.s, p.x, p.z, this.yaw + turn); }
  thing(kind: ClutterKind, u: number, v: number, turn = 0, o: Parameters<Scatter['thing']>[4] = {}) { const p = this.at(u, v); return this.s.thing(kind, p.x, p.z, this.yaw + turn, o); }
  building(shape: BuildingShape, u: number, v: number, turn = 0, o: Parameters<Scatter['building']>[4] = {}) { const p = this.at(u, v); return this.s.building(shape, p.x, p.z, this.yaw + turn, o); }
}
