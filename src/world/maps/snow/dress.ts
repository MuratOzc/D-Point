import type { MapProp, PropKind } from '../../types.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { CLUTTER, type ClutterInfo } from '../../props/clutter.ts';
import { crags } from '../../design/crags.ts';
import { alongX, clamp, lerp, local, ranked, smooth, type Pt } from '../../terrain/grid.ts';
import { trackFrom, type Plot } from '../../design/graveyard.ts';
import { HIGHLAND, RAILTUNNEL } from '../../props/highland.ts';
import { hash2 } from '../../terrain/noise.ts';
import type { Road } from '../../design/plan.ts';
import type { Claim, Scatter } from '../../design/scatter.ts';
import { classic, type BuildingShape, type Skin } from '../../structures/index.ts';
import { URBAN } from '../../props/urban.ts';
import { ARMY, FARM, HOUSES, TOWN, WORKS, wearing } from './buildings.ts';
import { ICE_WAYS, iceRoad } from './cover.ts';
import { SLAG, TAG } from './land.ts';
import { MINE, RUNWAY, SPUR, THIN, TUNNEL, VIADUCT, thin, type Layout } from './layout.ts';

export const TREES = 7600, BUSHES = 360;
export const ROPE = { from: { x: -734, z: -60 }, to: { x: 66, z: -52 }, lift: 7.4 };
const YARD: Plot = { x: -97, z: 48, yaw: Math.PI, hx: 25, hz: 22 };
const INFO = { ...CLUTTER, ...HIGHLAND } as Record<keyof typeof CLUTTER | keyof typeof HIGHLAND, ClutterInfo>;
type Stuff = keyof typeof INFO;
interface Home { x: number; z: number; yaw: number; hx: number; hz: number; farm: boolean; }
const PI = Math.PI, TREE = ['spruce', 'pine', 'baretree', 'deadtree'] as const;
type Tree = (typeof TREE)[number];

export class Dresser {
  private readonly s: Scatter;
  private readonly L: Layout;
  private readonly homes: Home[] = [];
  constructor(s: Scatter, L: Layout) {
    this.s = s;
    this.L = L;
  }
  build() {
    this.viaduct();
    this.village();
    this.mine();
    this.sawmill();
    this.hamlets();
    this.camps();
  }
  dress() {
    this.ropeway();
    this.squares();
    this.works();
    for (const h of this.homes) this.yard(h);
    this.roadsides();
    this.lake();
    this.fences();
    this.positions();
    this.rocks();
    this.meadows();
    this.landings();
    this.islands();
    this.trees();
    this.shrubs();
  }

  private house(shape: BuildingShape, x: number, z: number, yaw: number, o: { skin?: Skin; home?: boolean; farm?: boolean; margin?: number; gap?: number } = {}) {
    if (!this.s.building(shape, x, z, yaw, { skin: o.skin, margin: o.margin ?? 1.2, gap: o.gap ?? 0.8 })) return false;
    if (o.home) this.homes.push({ x, z, yaw, hx: shape.half[0], hz: shape.half[2], farm: !!o.farm });
    return true;
  }
  private firm(shape: BuildingShape, x: number, z: number, yaw: number, o: { skin?: Skin; home?: boolean; margin?: number; gap?: number } = {}) {
    for (let k = 0; k < 90; k++) if (this.house(shape, x + Math.cos(k * 2.4) * Math.sqrt(k) * 1.9, z + Math.sin(k * 2.4) * Math.sqrt(k) * 1.9, yaw, o)) return;
  }
  put(kind: Stuff, x: number, z: number, yaw: number, o: Claim & { variant?: number; scale?: number; stretch?: V3; lift?: number } = {}): MapProp | null {
    const c = INFO[kind], k = o.scale ?? 1, q = o.stretch ?? [1, 1, 1], half: V3 = [c.half[0] * k * q[0], c.half[1] * k * q[1], c.half[2] * k * q[2]];
    return this.s.claim(x, z, yaw, half[0], half[2], { margin: 0.25, shore: 2, ...o }) ? this.s.add({ kind: kind as PropKind, x, z, yaw, half, crushT: c.crushT, hp: c.hp, solid: c.solid, variant: o.variant ?? this.s.rng.int(c.variants), scale: k, lift: o.lift }) : null;
  }
  private crate(x: number, z: number, yaw: number, q = this.s.rng.range(0.5, 0.85)) {
    if (this.s.claim(x, z, yaw, q + 0.3, q + 0.3, { margin: 0 })) this.s.add({ kind: 'crate', x, z, yaw, half: [q, q, q], crushT: 4, hp: 0.45, variant: this.s.rng.int(4) });
  }
  private path(a: Pt, b: Pt, r = 1.7, tag: number = TAG.path) {
    const { t } = this.s, n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 1.5));
    for (let k = 0; k <= n; k++) t.disc(a.x + ((b.x - a.x) * k) / n + 0.6 * Math.sin(k * 0.7), a.z + ((b.z - a.z) * k) / n + 0.6 * Math.cos(k * 0.9), r, (y, _d, _x, _z, o) => { if (t.tag[o] === TAG.none) t.tag[o] = tag; return y; });
  }

  private viaduct() {
    const { s } = this, v = VIADUCT, n = Math.round((v.x1 - v.x0) / v.piece);
    for (let k = 0; k <= n; k++) {
      const x = v.x0 + k * v.piece, foot = Math.min(s.t.at(x, v.z), s.t.at(x, v.z + 3), s.t.at(x, v.z - 3)) - 1.5, top = v.y - 2.6;
      if (top - foot < 5) continue;
      s.add({ kind: 'stonepier', x, z: v.z, yaw: 0, y: foot, half: [k % 5 === 0 ? 2.5 : 1.7, (top - foot) / 2, k % 5 === 0 ? 4.3 : 3.7], variant: k % 5 === 0 ? 1 : 0 });
      s.mark(x, v.z, 0, 3, 5);
    }
    RAILTUNNEL.forEach(({ half, at: [along, up, out], turn, slope }, variant) => {
      const x = TUNNEL.x - out, z = TUNNEL.z + along, yaw = turn - PI / 2;
      s.add({ kind: 'railtunnel', x, z, yaw, y: SPUR.y + up, half, variant, slope });
      s.mark(x, z, yaw, half[0], half[2]);
    });
    s.add({ kind: 'signal', x: TUNNEL.x - 24, z: TUNNEL.z + 4.2, yaw: -PI / 2, ...URBAN.signal, variant: 0 });
  }

  private village() {
    const { s } = this, rng = s.rng, T = TOWN;
    this.firm(T.church, -97, 50, PI, { margin: 3 });
    this.churchyard();
    this.firm(T.station, 24, 0, -PI / 2, { margin: 2 });
    this.firm(T.inn, -76, -15.5, 0, { home: true, margin: 2 });
    this.firm(T.shop, -114, -14.5, 0, { home: true });
    this.firm(T.school, -196, 122, 0, { margin: 2 });
    this.firm(T.villa, -196, -124, PI, { home: true, margin: 2 });
    this.firm(WORKS.engineshed, 104, 42, PI, { margin: 2 });
    this.firm(WORKS.watertower, 78, 30, 0);
    this.firm(FARM.smithy, -14, 124, -PI / 2, { home: true });
    this.firm(T.shop, -18, -86, -PI / 2, { home: true, skin: wearing('plank', 5) });
    const big = [HOUSES.street, HOUSES.courtyard, HOUSES.loghouse, HOUSES.red, HOUSES.loft], low = [HOUSES.red, HOUSES.loghouse, HOUSES.low, HOUSES.loft, HOUSES.porch, HOUSES.courtyard, HOUSES.low], edge = [HOUSES.cabin, HOUSES.porch, HOUSES.low, HOUSES.loghouse, HOUSES.cabin];
    let k = 0;
    const line = (a: Pt, b: Pt, width: number, from = 6, sides: readonly number[] = [1, -1]) => {
      const len = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / len, dz = (b.z - a.z) / len;
      for (const side of sides) {
        const nx = -dz * side, nz = dx * side;
        let t = from + rng.range(0, 4);
        while (t < len - 6) {
          const cx = a.x + dx * t, cz = a.z + dz * t, d = Math.hypot(cx + 92, cz), list = d < 95 ? big : d < 175 ? low : edge, shape = list[(k * 3 + rng.int(2)) % list.length], w = shape.half[0], dep = shape.half[2], set = width / 2 + rng.range(1.5, 4.2) + dep;
          k++;
          const x = a.x + dx * (t + w) + nx * set, z = a.z + dz * (t + w) + nz * set, yaw = Math.atan2(-nx, -nz) + rng.range(-0.035, 0.035), log = shape === HOUSES.cabin || shape === HOUSES.porch || shape === HOUSES.loghouse || shape === HOUSES.loft;
          if (rng.next() > (d < 80 ? 0.14 : d < 150 ? 0.62 : 0.84) && this.house(shape, x, z, yaw, { skin: wearing(log ? 'log' : 'plank', k), home: true, farm: d > 150 && rng.chance(0.09) })) t += 2 * w + (d < 80 ? rng.range(2, 6) : rng.range(6, 13) + (rng.chance(0.45) ? rng.range(8, 18) : 0));
          else t += d < 80 ? 7 : 15;
        }
      }
    };
    const at = (x: number, z: number): Pt => ({ x, z });
    line(at(-40, 14), at(-40, 330), 8);
    line(at(-40, -14), at(-40, -330), 8);
    line(at(-150, 10), at(-150, 210), 7);
    line(at(-150, -10), at(-150, -210), 7);
    line(at(-236, 0), at(-156, 0), 7);
    for (const e of [1, -1]) {
      line(at(-236, 106 * e), at(-46, 106 * e), 7);
      line(at(-160, 212 * e), at(-46, 212 * e), 7, 6, [e > 0 ? -1 : 1]);
      line(at(-240, 8 * e), at(-240, 150 * e), 7, 10, [e > 0 ? -1 : 1]);
      line(at(-34, 106 * e), at(40, 106 * e), 7);
      line(at(40, 106 * e), at(112, 73 * e), 7, 2, [e]);
    }
    this.firm(HOUSES.row, -196, 48, PI / 2, { home: true, skin: wearing('plank', 0), margin: 2 });
    this.firm(HOUSES.row, -196, -58, PI / 2, { home: true, skin: wearing('plank', 7), margin: 2 });
    for (const h of this.homes) this.back(h);
  }
  private back(h: Home) {
    const { s } = this, rng = s.rng, P = (u: number, v: number) => local(h.x, h.z, h.yaw, u, v);
    this.path(P(h.hx * 0.1, h.hz - 0.5), P(h.hx * 0.1, h.hz + 6));
    const list = h.farm ? [FARM.barn, FARM.store, FARM.hayshed, FARM.privy, FARM.woodshed] : [FARM.woodshed, FARM.privy, FARM.hayshed];
    let n = 0;
    for (const f of list) {
      if (n >= (h.farm ? 2 : 1) || rng.chance(f === FARM.barn ? 0.6 : h.farm ? 0.15 : 0.55)) continue;
      const q = P(rng.range(-h.hx, h.hx) * 1.1, -(h.hz + f.half[2] + rng.range(4, 14))), yaw = h.yaw + (rng.chance(0.65) ? 0 : (rng.chance(0.5) ? 1 : -1) * (PI / 2)) + rng.range(-0.1, 0.1);
      if (!this.house(f, q.x, q.z, yaw, { skin: wearing(f === FARM.privy ? 'plank' : f === FARM.barn ? 'stone' : 'log', rng.int(12)) })) continue;
      this.path(P(-h.hx * 0.3, -h.hz + 0.5), local(q.x, q.z, yaw, 0, f.half[2]));
      n++;
    }
  }

  private mine() {
    const { s } = this, { x: X, z: Z } = MINE, W = WORKS;
    this.firm(W.headframe, X - 50, Z - 34, 0, { margin: 1 });
    this.firm(W.winding, X - 8, Z - 40, 0, { margin: 1.5 });
    this.firm(W.mill, X - 66, Z + 40, PI / 2, { margin: 2 });
    const yaw = alongX(ROPE.to.x - ROPE.from.x, ROPE.to.z - ROPE.from.z);
    this.firm(W.ropeway, ROPE.from.x, ROPE.from.z, yaw, { margin: 0.5 });
    this.firm(W.ropeway, ROPE.to.x, ROPE.to.z, yaw, { margin: 0.5, gap: -2 });
    this.firm(W.office, X + 30, Z + 50, PI, { home: true });
    this.firm(FARM.smithy, X + 2, Z + 46, PI, { skin: wearing('stone', 0) });
    this.firm(HOUSES.row, X + 74, Z + 70, PI, { home: true, skin: wearing('plank', 3) });
    this.firm(W.magazine, X - 74, Z - 74, 0.4);
    this.firm(W.magazine, X - 22, Z + 82, PI + 0.2);
    this.firm(ARMY.hut, X + 40, Z - 86, 0.1, { home: true });
    this.firm(HOUSES.porch, X + 92, Z - 30, -PI / 2, { home: true, skin: wearing('log', 2) });
    this.firm(HOUSES.cabin, X + 104, Z + 40, PI + 0.4, { home: true, skin: wearing('log', 3) });
    this.firm(HOUSES.loft, X + 116, Z - 66, 0.3, { home: true, skin: wearing('log', 4) });
    for (const [x, z, r] of SLAG) s.plan.clearings.push({ x, z, r: r * 0.9 });
  }

  private sawmill() {
    const W = WORKS;
    this.firm(W.sawhall, 606, -36, 0, { margin: 2 });
    this.firm(W.boiler, 648, -62, 0, { margin: 1.5 });
    this.firm(W.drying, 704, -34, 0.06, { margin: 2 });
    this.firm(W.drying, 738, -52, 0.06, { margin: 2 });
    this.firm(W.drying, 590, 46, PI - 0.05, { margin: 2 });
    this.firm(W.drying, 566, 70, PI + 0.04, { margin: 2 });
    this.firm(W.office, 694, 62, PI + 0.5, { home: true, skin: wearing('plank', 8) });
    this.firm(HOUSES.row, 772, -88, 0.25, { home: true, skin: wearing('plank', 1) });
    this.firm(HOUSES.loghouse, 780, 40, -PI / 2 + 0.3, { home: true });
    this.firm(HOUSES.low, 806, 96, PI + 0.6, { home: true, skin: wearing('plank', 4) });
    this.firm(HOUSES.porch, 838, -62, -1.2, { home: true, skin: wearing('log', 5) });
    this.firm(FARM.boathouse, 520, 26, -PI / 2, { skin: wearing('plank', 0) });
    this.firm(FARM.boathouse, 516, -30, -PI / 2 + 0.2, { skin: wearing('plank', 6) });
  }

  private hamlets() {
    const { s } = this, rng = s.rng;
    const spots: [number, number, number][] = [[-150, 770, 0], [80, 330, 1], [-440, 880, 2], [-520, 615, 0], [1080, 560, 1], [1068, 330, 2], [150, 500, 1], [-700, 420, 0], [-1035, 610, 2], [-350, 600, 1], [470, 1080, 0], [900, 860, 2], [-300, 1180, 1], [220, 1150, 2], [380, 1480, 0], [-640, 1500, 1], [-320, 1690, 2], [840, 1560, 1], [60, 900, 1], [-890, 900, 0]];
    const mains = [HOUSES.loghouse, HOUSES.porch, HOUSES.loft, HOUSES.red, HOUSES.cabin, HOUSES.low, HOUSES.courtyard];
    let k = 0;
    for (const [x0, z0, size] of spots) for (const e of [1, -1]) {
      k++;
      const shape = mains[(k * 3) % mains.length], log = k % 3 !== 0;
      for (let tryN = 0; tryN < 14; tryN++) {
        const x = x0 + rng.range(-12, 12) * (1 + tryN * 0.45), z = e * z0 + rng.range(-12, 12) * (1 + tryN * 0.45);
        if (s.t.slope(x, z, 8) > 0.24) continue;
        const road = this.nearest(x, z), yaw = road ? Math.atan2(road.x - x, road.z - z) + rng.range(-0.25, 0.25) : rng.range(0, 6.28);
        if (!this.house(shape, x, z, yaw, { skin: wearing(log ? 'log' : 'plank', k), home: true, farm: size > 0, gap: 4 })) continue;
        const h = this.homes[this.homes.length - 1];
        this.back(h);
        if (road && Math.hypot(road.x - x, road.z - z) < 90) this.path({ x, z }, road, 2.2);
        s.plan.clearings.push({ x, z, r: 34 });
        if (size === 2) { const q = local(x, z, yaw, rng.chance(0.5) ? 21 : -21, 3); this.house(HOUSES.cabin, q.x, q.z, yaw + rng.range(-0.5, 0.5), { skin: wearing('log', k + 3), home: true }); }
        break;
      }
    }
    for (const e of [1, -1]) {
      this.house(TOWN.chapel, 96 + 6 * e, 640 * e, e > 0 ? PI / 2 : PI / 2 + 0.4, { margin: 3 });
      for (const [x, z] of [[212, 470], [236, 520], [1010, 470], [1004, 250]] as const) for (let q = 0; q < 6; q++) if (this.house(FARM.boathouse, x + rng.range(-8, 8), (z + rng.range(-10, 10)) * e, x > 600 ? -PI / 2 : PI / 2, { skin: wearing('plank', rng.int(8)), margin: 0.6 })) break;
    }
  }
  private nearest(x: number, z: number) {
    let best: Pt | null = null, d = 130;
    for (const r of this.s.plan.roads) if (r.kind !== 'rail') for (const p of r.pts) { const e = Math.hypot(p.x - x, p.z - z); if (e < d) { d = e; best = p; } }
    return best;
  }

  private camps() {
    const { s, L } = this, rng = s.rng;
    L.spawns.forEach((p, i) => {
      const e = Math.sign(p.z);
      this.house(ARMY.hut, p.x + 34, p.z + e * 58, e > 0 ? PI : 0, { margin: 2 });
      if (i % 3 === 0) this.house(ARMY.hut, p.x - 14, p.z + e * 66, e > 0 ? PI + 0.1 : 0.1, { margin: 2 });
      this.house(ARMY.lookout, p.x - 58, p.z - e * 34 + rng.range(-6, 6), 0);
      this.path({ x: p.x + 34, z: p.z + e * 52 }, p, 3, TAG.worn);
    });
    for (const e of [1, -1]) {
      this.house(ARMY.bunker, 196, 150 * e, e > 0 ? 1.9 : 1.2, { margin: 2 });
      this.house(ARMY.bunker, 176, 268 * e, e > 0 ? 1.8 : 1.3, { margin: 2 });
      this.house(ARMY.dugout, -262, 330 * e, e > 0 ? 0 : PI, { margin: 2 });
      this.house(ARMY.dugout, -690, 300 * e, e > 0 ? 0.2 : PI - 0.2, { margin: 2 });
      this.house(ARMY.dugout, 1012, 118 * e, e > 0 ? -0.4 : PI + 0.4, { margin: 2 });
      this.house(ARMY.dugout, 250, 742 * e, e > 0 ? 0.6 : PI - 0.6, { margin: 2 });
      this.house(ARMY.dugout, -330, 960 * e, e > 0 ? 0 : PI, { margin: 2 });
      const z0 = RUNWAY.z * e, yaw = -PI / 2;
      for (let k = 0; k < 4; k++) this.far(classic('hangar', k & 1, [17, 6.5, 14]), 148, z0 + (k - 1.5) * 62, yaw);
      this.far(classic('tower', 0, [4, 9, 4]), 118, z0 + 170 * e, yaw);
      this.far(ARMY.hut, 150, z0 + 205 * e, yaw);
      this.far(ARMY.hut, 176, z0 + 205 * e, yaw);
    }
  }
  private far(shape: BuildingShape, x: number, z: number, yaw: number) { this.s.building(shape, x, z, yaw, { gap: -99, soft: 0, shore: -Infinity }); }

  private ropeway() {
    const a = ROPE.from, b = ROPE.to, len = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / len, dz = (b.z - a.z) / len, yaw = alongX(dx, dz);
    let last = 0;
    for (let d = 40; d < len - 30; d += 4) {
      if (d - last < 62) continue;
      const x = a.x + dx * d, z = a.z + dz * d;
      if (this.put('trestle', x, z, yaw, { margin: 0.3, gap: 0.6, stretch: [1, d - last > 90 ? 1.1 : 1, 1] })) last = d;
      else if (d - last > 100) { const q = this.put('trestle', x, z, yaw, { margin: 0, gap: 0.2 }); if (q) last = d; }
    }
  }

  private churchyard() {
    const { s } = this, rng = s.rng;
    const x0 = YARD.x - YARD.hx, x1 = YARD.x + YARD.hx, z0 = YARD.z - YARD.hz, z1 = YARD.z + YARD.hz;
    for (const e of [1, -1]) for (let i = 0; i < 6; i++) for (let j = 0; j < 12; j++) if (rng.chance(0.62)) this.put('grave', YARD.x + e * (9.6 + i * 2.6) + rng.range(-0.15, 0.15), z0 + 3.4 + j * 3.3, rng.range(-0.05, 0.05), { margin: 0.2, gap: 2, lift: -0.07 });
    const wall = (pts: Pt[]) => { this.boundary(pts, 'wall', 1); };
    wall([{ x: YARD.x - 2.5, z: z0 }, { x: x0, z: z0 }, { x: x0, z: z1 }, { x: x1, z: z1 }]); wall([{ x: YARD.x + 2.5, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }]);
    for (let k = 0; k < 7; k++) this.tree(rng.range(x0 + 2, x1 - 2), rng.range(z0 + 2, z1 - 2), 'baretree', rng.range(0.85, 1.15), 2.4);
    s.mark(YARD.x, YARD.z, 0, YARD.hx, YARD.hz);
    trackFrom(s, YARD);
  }
  private squares() {
    const { s } = this, rng = s.rng, P = this.put.bind(this);
    for (const [x, z, y] of [[-118, 18, 0], [-70, 20, 0], [-60, -5.5, 0], [-126, -5.5, 0], [-4, 16, PI / 2], [-4, -16, PI / 2], [6, 0, PI / 2]] as const) P('lamp', x, z, y, { gap: 0.3 });
    P('well', -70, 9, 0.2, { gap: 0.6 });
    for (const r of [this.L.main, ...this.L.streets]) s.beside(r, { off: 1.3, gap: 34, put: (x, z, yaw, side) => (side > 0 === (Math.round((x + z) / 34) & 1) > 0 && Math.abs(z) < 230 && Math.abs(x + 90) < 170 ? P('lamp', x, z, yaw, { gap: 0.3, variant: 0 }) !== null : false) });
    for (const [x, z] of [[-90, 7], [-80, 6.5], [-104, 6.6]] as const) P('stall', x, z, rng.range(-0.1, 0.1) + PI, { gap: 0.4 });
    for (let k = 0; k < 9; k++) P('cart', rng.range(-130, -10), rng.range(-9, 14), rng.range(0, 6.28), { gap: 0.2 });
    for (let k = 0; k < 10; k++) P('sledge', rng.range(-140, 10), rng.range(-24, 28), rng.range(0, 6.28), { gap: 0.2 });
    P('car', -20, 8, 0.4, { variant: 1 });
    P('car', -22, -9, -0.5, { variant: 4 });
    P('lorry', 0, -20, 0.2, { variant: 0 });
    P('lorry', -8, 24, 1.4, { variant: 2 });
    P('barricade', -44, 26, 0, { gap: -4 });
    P('barricade', -36.5, -28, 0, { gap: -4 });
    for (const e of [1, -1]) for (const [x, z] of [[-153, 60], [-146.6, 154], [-243, 150]] as const) P('barricade', x, z * e, 0, { gap: -4 });
    let v = 0;
    for (const z of [-13, 13]) for (let x = 80; x < 150; x += 9.4) if (rng.chance(0.62)) { s.add({ kind: 'wagon', x, z, yaw: 0, half: [4.2, 1.75, 1.4], hp: 4, variant: v++ % 3 }); s.mark(x, z, 0, 4.5, 1.8); }
    s.add({ kind: 'loco', x: 66, z: -13, yaw: 0, half: [...HIGHLAND.loco.half], hp: 7 });
    s.mark(66, -13, 0, 5, 2);
    for (let k = 0; k < 26; k++) this.crate(rng.range(40, 150), rng.range(-34, 34), rng.range(0, 3));
    for (const [x, z] of [[60, 24], [92, -26], [130, 24], [140, -26], [48, -22]] as const) P('boards', x, z, 0, {});
    for (const [x, z] of [[58, 8], [112, -21], [120, 20]] as const) P('spoil', x, z, rng.range(0, 6), {});
  }

  private works() {
    const { s } = this, rng = s.rng, { x: X, z: Z } = MINE, P = this.put.bind(this);
    s.around(X, Z, 100, 60, (x, z, yaw, k) => { P(k % 5 === 0 ? 'spoil' : k % 5 === 1 ? 'orecart' : k % 5 === 2 ? 'logstack' : k % 5 === 3 ? 'boards' : 'woodpile', x, z, k % 5 === 1 ? 0.1 : yaw, { margin: 0.8, scale: k % 5 === 2 ? 0.7 : 1 }); }, 14);
    s.around(X, Z, 92, 34, (x, z, yaw) => { this.crate(x, z, yaw); }, 10);
    s.around(X, Z, 90, 24, (x, z, yaw) => { P('barrel', x, z, yaw, {}); }, 10);
    for (let k = 0; k < 7; k++) P('orecart', X - 34 + k * 2.5, Z - 15, 0, { margin: 0.05, variant: k % 3 === 0 ? 0 : 1 });
    P('conveyor', X - 40, Z + 12, PI / 2 + 0.2, {});
    P('conveyor', X + 40, Z - 62, 0, {});
    P('shovel', X + 46, Z + 18, 2.2, {});
    P('lorry', X + 24, Z - 18, 0.7, { variant: 0 });
    P('lorry', X - 12, Z + 24, 2.6, { variant: 1 });
    for (const [x, z] of [[X + 12, Z - 22], [X - 24, Z + 6], [X + 38, Z + 30], [X + 62, Z - 16]] as const) P('lamp', x, z, rng.range(0, 6), {});
    for (const [x, z, r] of SLAG) s.around(x, z, r, 16, (px, pz, yaw) => { P('spoil', px, pz, yaw, { slope: 0.75, scale: rng.range(0.7, 1.2) }); }, r * 0.4);

    const lanes: [number, number, number, number, number][] = [[676, 742, -8, -20, 0], [664, 730, 14, 40, 0.04], [548, 580, -14, 32, 0.02], [752, 800, -30, 20, -0.1]];
    lanes.forEach(([x0, x1, z0, z1, yaw], i) => { for (let z = z0; z1 > z0 ? z < z1 : z > z1; z += Math.sign(z1 - z0) * 7) for (let x = x0; x < x1; x += 9.2) if (rng.chance(0.78)) P(i % 2 ? 'logstack' : rng.chance(0.55) ? 'boards' : 'logstack', x + rng.range(-0.8, 0.8), z + rng.range(-0.5, 0.5), yaw + (rng.chance(0.12) ? PI / 2 : 0), { margin: 0.6, scale: rng.range(0.85, 1.05) }); });
    for (let k = 0; k < 44; k++) P('boards', rng.range(664, 770), rng.range(-82, -24), 0.06 + (k % 4 === 0 ? PI / 2 : 0), { margin: 1.1 });
    for (let k = 0; k < 26; k++) this.log(rng.range(500, 600), rng.range(-60, 66), rng.range(0, 6.28));
    P('conveyor', 577, -36, 0, {});
    P('lorry', 662, -14, 0.1, { variant: 1 });
    P('tractor', 652, 22, 1.2, {});
    P('lorry', 716, 6, 2.9, { variant: 2 });
    for (let k = 0; k < 12; k++) P('sledge', rng.range(540, 760), rng.range(-70, 70), rng.range(0, 6.28), {});
    for (const [x, z] of [[628, -22], [676, 20], [600, 24], [724, -6]] as const) P('lamp', x, z, rng.range(0, 6), {});
    s.around(650, 0, 120, 30, (x, z, yaw) => { this.crate(x, z, yaw); }, 10);
    s.around(650, 0, 130, 26, (x, z, yaw) => { P('woodpile', x, z, yaw, {}); }, 20);
  }
  private log(x: number, z: number, yaw: number) { if (this.s.claim(x, z, yaw, 3.2, 0.45, { margin: 0.2, shore: 2 })) this.s.plant('log', x, z, { yaw }); }

  private yard(h: Home) {
    const { s } = this, rng = s.rng, P = (u: number, v: number) => local(h.x, h.z, h.yaw, u, v), put = (k: Stuff, u: number, v: number, yaw: number, o: Claim & { variant?: number } = {}) => { const q = P(u, v); this.put(k, q.x, q.z, h.yaw + yaw, o); };
    const e = rng.chance(0.5) ? 1 : -1;
    put('woodpile', e * (h.hx + 1.4), -h.hz * 0.4, PI / 2, { margin: 0.1 });
    if (rng.chance(0.6)) put('woodpile', -e * h.hx * 0.4, -h.hz - 1.4, 0, { margin: 0.1 });
    if (rng.chance(0.7)) put('sledge', rng.range(-1, 1) * h.hx, -h.hz - rng.range(3, 9), rng.range(0, 6.28));
    if (rng.chance(0.4)) put('barrel', -e * (h.hx + 0.9), h.hz - 0.8, 0);
    if (rng.chance(0.4)) put('cart', e * (h.hx + 3.4), rng.range(-6, 2), rng.range(0, 6.28));
    for (let k = 0; k < 3; k++) if (rng.chance(0.55)) { const q = P(rng.range(-1.2, 1.2) * h.hx, -h.hz - rng.range(2, 14)); this.crate(q.x, q.z, rng.range(0, 3), rng.range(0.4, 0.7)); }
    if (h.farm) { put('well', -e * (h.hx + 5), -4, 0); put('haystack', e * 7, -h.hz - 19, 0.4); if (rng.chance(0.6)) put('implement', -e * 9, -h.hz - 12, rng.range(0, 6)); }
    const back = -h.hz - rng.range(16, 22), w = h.hx + rng.range(2.5, 5), kind = rng.chance(0.68) ? 'fence' : 'wall';
    this.boundary([P(w, h.hz * 0.4), P(w, back), P(-w, back), P(-w, h.hz * 0.4)], kind, 0.84);
    for (let k = 0; k < 2; k++) if (rng.chance(0.5)) { const q = P(rng.range(-w + 2, w - 2), back + rng.range(2, 7)); this.tree(q.x, q.z, 'baretree', rng.range(0.55, 0.9), 2); }
  }
  private boundary(pts: Pt[], kind: 'fence' | 'wall', keep: number) {
    const { s } = this, piece = kind === 'wall' ? 4.5 : 6, line = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], from = line[i - 1], len = Math.hypot(b.x - a.x, b.z - a.z), f = (Math.max(1, Math.round(len / piece)) * piece) / len;
      line.push({ x: from.x + (b.x - a.x) * f, z: from.z + (b.z - a.z) * f });
    }
    if (kind === 'wall') return s.run(line, { piece, keep, gap: 1.4, put: (x, z, yaw) => { s.add({ kind: 'wall', x, z, yaw, half: [2.28, 0.6, 0.32], crushT: 25, hp: 1, variant: 1 }); } });
    return s.run(line, { piece, keep, gap: 1.2, put: (x, z, yaw) => { s.add({ kind: 'fence', x, z, yaw, half: [3, 0.6, 0.08], crushT: 5, hp: 0.15, solid: false, variant: 0 }); } });
  }

  private roadsides() {
    const { s, L } = this, rng = s.rng;
    const poles = (r: Road, off: number, gap: number) => s.beside(r, { off, gap, put: (x, z) => {
      if (s.t.edge(x, z) < off - 0.35 || s.taken(x, z)) return false;
      s.add({ kind: 'snowpole', x, z, half: [...HIGHLAND.snowpole.half], crushT: 1, hp: 0.05, solid: false, variant: rng.int(2) });
    } });
    poles(L.main, 1.15, 34);
    poles(L.mineRoad, 1.0, 38);
    poles(L.climb, 1.0, 30);
    poles(L.shoreRoad, 1.0, 40);
    const banks = (r: Road, keep: number) => s.beside(r, { off: 1.9, gap: 6.1, put: (x, z, yaw) => {
      const deep = Math.sin(x / 61 + z / 47) + 0.5 * Math.sin(z / 23) + 0.9 * smooth(30, 46, s.t.at(x, z));
      if (deep < 0.35 || rng.next() > keep || !s.free(x, z, yaw, 3.4, 1.45, 0)) return false;
      const k = 0.75 + 0.35 * clamp(deep - 0.35, 0, 1.2);
      s.add({ kind: 'snowbank', x, z, yaw, half: [3, 0.7 * k, 1], crushT: 9, hp: 0.7, variant: rng.int(3), scale: 1 });
      s.mark(x, z, yaw, 2.8, 0.8);
    } });
    banks(L.main, 0.9);
    banks(L.climb, 0.85);
    banks(L.mineRoad, 0.6);
    banks(L.shoreRoad, 0.55);
    for (const r of L.streets) banks(r, 0.35);
    for (const [r, side] of [[L.main, 1], [L.climb, -1]] as const) s.beside(r, { off: 4.2, gap: 44, sides: [side], put: (x, z, yaw) => {
      if (s.t.edge(x, z) < 2.4 || s.taken(x, z) || !s.dry(x, z, 6)) return false;
      s.add({ kind: 'pole', x, z, yaw: yaw + PI / 2, half: [0.16, 4, 0.16], crushT: 6, hp: 0.4 });
      s.mark(x, z, 0, 0.5, 0.5);
    } });
    for (const e of [1, -1]) for (const [x, z] of [[-32, 350], [-756, 404], [-640, 1200], [28, 1210], [-46, 930], [980, 230], [-160, 224]] as const) s.around(x, z * e, 14, 8, (px, pz, yaw) => { if (rng.chance(0.3)) this.put('sign', px, pz, yaw, { gap: 0.6 }); }, 4);
    for (const r of [L.main, L.mineRoad, L.shoreRoad]) s.beside(r, { off: 5, gap: 330, put: (x, z, yaw, side) => (side > 0 === rng.chance(0.5) ? this.put(rng.pick(['cart', 'lorry', 'hulk', 'sledge', 'shrine']), x, z, yaw + rng.range(-0.5, 0.5), {}) !== null : false) });
  }

  private lake() {
    const { s } = this, rng = s.rng;
    const flag = (x: number, z: number) => { s.add({ kind: 'snowpole', x, z, half: [...HIGHLAND.snowpole.half], crushT: 1, hp: 0.05, solid: false, variant: 1 }); };
    for (const t of THIN) {
      const n = Math.round((2 * Math.PI * (t.hx + 4)) / 7);
      for (let k = 0; k < n; k++) {
        const u = Math.cos((k / n) * 2 * Math.PI), v = Math.sin((k / n) * 2 * Math.PI);
        let r = 48;
        while (thin(t.x + u * (r - 0.5), t.z + v * (r - 0.5)) < -3) r -= 0.5;
        flag(t.x + u * r, t.z + v * r);
      }
    }
    for (const w of ICE_WAYS) for (let i = 1; i < w.length; i++) {
      const [ax, az] = w[i - 1], [bx, bz] = w[i], l = Math.hypot(bx - ax, bz - az), n = Math.round(l / 26);
      for (let k = 0; k < n; k++) for (const e of [1, -1]) {
        const t = (k + 0.5) / n, x = ax + (bx - ax) * t - ((bz - az) / l) * 5.5 * e, z = az + (bz - az) * t + ((bx - ax) / l) * 5.5 * e;
        if (this.L.lake.shore(x, z) < -3 && iceRoad(x, z) > 4.6 && thin(x, z) < -4) flag(x, z);
      }
    }
    const ice = (kind: Stuff, x: number, z: number, yaw: number, o: { variant?: number; scale?: number } = {}) => {
      const c = INFO[kind], k = o.scale ?? 1;
      if (this.L.lake.shore(x, z) > -5 || thin(x, z) > -5 || iceRoad(x, z) < 6.5 || !s.free(x, z, yaw, c.half[0] * k, c.half[2] * k, 1)) return;
      s.add({ kind: kind as PropKind, x, z, yaw, half: [c.half[0] * k, c.half[1] * k, c.half[2] * k], crushT: c.crushT, hp: c.hp, solid: c.solid, variant: o.variant ?? rng.int(c.variants), scale: k });
      s.mark(x, z, yaw, c.half[0] * k + 0.4, c.half[2] * k + 0.4);
    };
    for (const [x, z] of [[470, 60], [330, 210], [330, -230], [560, 250], [760, 330], [880, 230], [560, -260], [790, -340], [880, -230], [420, 560], [430, -570], [720, 620], [700, -640], [300, 420], [300, -430]] as const) {
      const n = 3 + rng.int(4);
      for (let k = 0; k < n; k++) ice('iceblock', x + rng.range(-9, 9), z + rng.range(-9, 9), rng.range(0, 3), { scale: rng.range(0.9, 1.5) });
      for (let k = 0; k < 3; k++) ice('sledge', x + rng.range(-12, 12), z + rng.range(-12, 12), rng.range(0, 6.28));
      if (rng.chance(0.6)) ice('logstack', x + rng.range(-14, 14), z + rng.range(-14, 14), rng.range(0, 3), { scale: 0.8 });
      ice('barrel', x + rng.range(-6, 6), z + rng.range(-6, 6), 0);
    }
    for (const [x, z, v] of [[520, 160, 0], [700, 270, 1], [470, -190, 2], [820, -300, 0], [600, 560, 1], [590, -560, 0], [350, 300, 1], [360, -320, 2], [880, 90, 1], [870, -110, 0]] as const) ice('hulk', x + rng.range(-10, 10), z + rng.range(-10, 10), rng.range(0, 6.28), { variant: v });
    for (let k = 0; k < 84; k++) {
      const e = k & 1 ? 1 : -1, x0 = k < 24 ? rng.range(318, 440) : rng.range(430, 930), z0 = e * (k < 24 ? rng.range(60, 520) : rng.range(14, 700)), a = rng.range(0, 6.28), n = 3 + rng.int(5);
      for (let i = 0; i < n; i++) {
        const x = x0 + Math.cos(a + i * 0.13) * i * 5.4, z = z0 - Math.sin(a + i * 0.13) * i * 5.4;
        if (this.L.lake.shore(x, z) > -8 || iceRoad(x, z) < 9 || thin(x, z) > -8 || !s.free(x, z, a, 2.9, 1, 1)) continue;
        s.add({ kind: 'snowbank', x, z, yaw: a + i * 0.13, half: [3, 0.7 * rng.range(0.9, 1.7), 1.1], crushT: 20, hp: 0.9, variant: 3 + rng.int(2) });
        s.mark(x, z, a, 2.8, 1);
      }
    }
  }

  private fences(): void {
    const { s } = this, H = (x: number, z: number) => s.t.height(x, z);
    const groups: [number, number, number, readonly number[]][] = [[-1, -330, -90, [112, 134, 156, 178]], [-1, 60, 330, [112, 134, 156, 178, 200]], [-1, 470, 640, [96, 118, 140]], [-1, -660, -480, [96, 118, 140]], [1, 190, 420, [62, 82, 102, 122]], [1, -420, -190, [62, 82, 102, 122]]];
    for (const [side, z0, z1, levels] of groups) for (const [row, y] of levels.entries()) {
      let prev: Pt | null = null;
      for (let z = z0 + (row % 2) * 9; z < z1; z += 6.05) {
        let x = side * 960;
        for (let k = 0; k < 260 && H(x, z) < y; k++) x += side * 2;
        const p = { x, z };
        if (prev && Math.abs(x - prev.x) < 7 && Math.floor((z - z0) / 42) % 4 !== row % 4) {
          const mx = (x + prev.x) / 2, mz = (z + prev.z) / 2;
          if (!s.taken(mx, mz) && s.t.edge(mx, mz) > 3) { s.add({ kind: 'avfence', x: mx, z: mz, yaw: (-side * PI) / 2 + Math.atan((prev.x - x) / 6.05), half: [...HIGHLAND.avfence.half], crushT: 16, hp: 0.6, solid: false, variant: row & 1 }); s.mark(mx, mz, PI / 2, 3, 2); }
        }
        prev = p;
      }
    }
  }

  private positions() {
    const { s, L } = this, rng = s.rng, P = this.put.bind(this);
    for (const p of L.spawns) {
      const e = Math.sign(p.z);
      for (let k = 0; k < 14; k++) { const a = rng.range(-1.9, 1.9) + (e * PI) / 2, r = rng.range(46, 66); this.crate(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, rng.range(0, 3)); }
      for (let k = 0; k < 7; k++) { const a = rng.range(-1.6, 1.6) + (e * PI) / 2, r = rng.range(46, 72); P(rng.pick(['tent', 'barrel', 'lorry', 'sandbags', 'woodpile', 'sledge', 'fieldgun']), p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, rng.range(0, 6.28), {}); }
      for (let a = 0.35; a < PI - 0.3; a += 0.13) { const g = -e * a, r = 58; if (Math.abs(a - PI / 2) > 0.3) P('sandbags', p.x + Math.cos(g) * r, p.z + Math.sin(g) * r, PI / 2 - g, { margin: 0 }); }
    }
    for (const e of [1, -1]) {
      for (const [x, z, n] of [[-168, 286, 6], [22, 306, 6], [-905, 238, 5], [-700, 318, 6], [186, 138, 7], [540, 128, 6], [800, 200, 6], [-330, 740, 5], [100, 880, 6], [-560, 930, 5], [960, 700, 5], [-880, 640, 5], [560, 900, 5]] as const) {
        const c = { x: x + rng.range(-10, 10), z: z * e }, f = e > 0 ? 0 : PI;
        for (let k = 0; k < n; k++) { const q = local(c.x, c.z, f, (k - (n - 1) / 2) * 3.3, 2.5 * Math.cos((k - (n - 1) / 2) * 0.5)); P('sandbags', q.x, q.z, f + (k - (n - 1) / 2) * -0.13, { margin: 0, variant: rng.chance(0.2) ? 1 : 0 }); }
        const q = local(c.x, c.z, f, rng.range(-4, 4), -4);
        P(rng.pick(['fieldgun', 'tent', 'lorry']), q.x, q.z, f - PI / 2 + rng.range(-0.3, 0.3), {});
        for (let k = 0; k < 4; k++) this.crate(c.x + rng.range(-9, 9), c.z - Math.cos(f) * rng.range(3, 9), rng.range(0, 3));
      }
      for (const [x, z] of [[-40, 246], [-150, 236], [-240, 232], [118, 90]] as const) for (const d of [-9, 9, 13]) if (s.t.edge(x + d, z * e) > 1.4 && !s.taken(x + d, z * e)) { s.add({ kind: 'hedgehog', x: x + d, z: z * e, yaw: rng.range(0, 3), half: [0.85, 0.7, 0.85], crushT: 50, hp: 4, variant: rng.int(2) }); s.mark(x + d, z * e, 0, 1, 1); }
      for (const [x, z] of [[-620, 300], [120, 740], [-420, 520], [-880, 520], [980, 640], [-240, 900], [600, 830], [320, 880], [-60, 480], [-820, 180], [900, 180], [-520, 1080]] as const) P('hulk', x + rng.range(-24, 24), z * e + rng.range(-24, 24), rng.range(0, 6.28), {});
    }
  }

  private rocks() {
    const { s } = this, rng = s.rng;
    let made = 0;
    for (let k = 0; k < 60000 && made < 760; k++) {
      const x = rng.range(-1500, 1500), z = rng.range(-2000, 2000), az = Math.abs(z), sl = s.t.slope(x, z), moraine = (1 - smooth(60, 130, Math.abs(az - 950))) * 0.05;
      const p = smooth(0.25, 0.7, sl) * 0.45 + moraine + 0.006;
      if (rng.next() > p || !s.dry(x, z, 4) || s.plan.clearance(x, z) < 0.95 || s.t.edge(x, z) < 2.6 || s.taken(x, z)) continue;
      const q = 0.55 + rng.next() ** 2.6 * (moraine > 0.02 || sl > 0.4 ? 3.1 : 2), sx = q * rng.range(0.9, 1.4), sz = q * rng.range(0.8, 1.2);
      if (s.t.edge(x, z) < q + 1.4) continue;
      s.add({ kind: 'rock', x, z, yaw: rng.range(0, 6.28), half: [sx, q * rng.range(0.6, 0.95), sz], crushT: q < 0.75 ? 20 : Infinity, solid: q > 0.6, variant: rng.int(5), scale: q });
      s.mark(x, z, 0, sx, sz);
      made++;
    }
    crags(s, 150, (a, b) => ({ x: lerp(-1500, 1500, a), z: lerp(-2000, 2000, b) }));
  }

  private meadows() {
    const { s } = this, rng = s.rng;
    for (let k = 0; k < 110; k++) {
      const x = rng.range(-930, 1050), z = rng.range(150, 1750) * (k & 1 ? 1 : -1), a = rng.range(0, 6.28), n = 4 + rng.int(6);
      if (s.g.woodAt(x, z) > 0.2 || s.plan.clearance(x, z) < 1.05 || !s.dry(x, z, 14)) continue;
      const pts = [{ x, z }];
      for (let i = 1; i <= n; i++) pts.push({ x: x + Math.cos(a + 0.08 * i) * i * 9, z: z - Math.sin(a + 0.08 * i) * i * 9 });
      this.boundary(pts, k % 5 < 2 ? 'wall' : 'fence', 0.82);
    }
    let left = 40;
    for (let k = 0; k < 3000 && left > 0; k++) {
      const x = rng.range(-930, 1050), z = rng.range(150, 1750) * (k & 1 ? 1 : -1);
      if (s.g.woodAt(x, z) > 0.15 || s.plan.clearance(x, z) < 1.05) continue;
      if (this.put(rng.pick(['haystack', 'woodpile', 'logstack', 'cart']), x, z, rng.range(0, 6.28), { shore: 12, gap: 3 })) left--;
    }
  }

  private scene(k: number, x: number, z: number, yaw: number) {
    const { rng } = this.s, P = (u: number, v: number) => local(x, z, yaw, u, v);
    const put = (kind: Stuff, u: number, v: number, turn = 0, o: Claim & { variant?: number; scale?: number } = {}) => { const q = P(u, v); return this.put(kind, q.x, q.z, yaw + turn, { gap: 1, ...o }) !== null; };
    const tree = (u: number, v: number, kind: Tree, a: number, b: number) => { const q = P(u, v); return this.tree(q.x, q.z, kind, rng.range(a, b), 2.2); };
    const low = (u: number, v: number) => { const q = P(u, v); if (this.s.dry(q.x, q.z, 4) && this.s.t.edge(q.x, q.z) > 1.8 && !this.s.taken(q.x, q.z)) { if (rng.chance(0.45)) this.s.plant('stump', q.x, q.z); else this.s.plant('spruce', q.x, q.z, { scale: rng.range(0.14, 0.3) }); this.s.mark(q.x, q.z, 0, 0.8, 0.8); } };
    const stone = (u: number, v: number, q: number) => {
      const c = P(u, v);
      if (!this.s.dry(c.x, c.z, 4) || this.s.t.edge(c.x, c.z) < q + 1 || !this.s.free(c.x, c.z, yaw, q, q, 0.3)) return false;
      this.s.add({ kind: 'rock', x: c.x, z: c.z, yaw: rng.range(0, 6.28), half: [q * 1.15, q * 0.78, q], crushT: q < 0.75 ? 20 : Infinity, solid: q > 0.6, variant: rng.int(5), scale: q });
      this.s.mark(c.x, c.z, 0, q, q);
      return true;
    };
    let ok = false;
    switch (k % 9) {
      case 0: ok = put('logstack', 0, 0, rng.range(-0.1, 0.1)); put('logstack', 0.6, -3.4, 0.05); for (let i = 0; i < 4; i++) low(rng.range(-9, 9), rng.range(-9, 5)); put('sledge', 6.4, 1.5, rng.range(-0.6, 0.6)); this.log(P(-6, 2).x, P(-6, 2).z, yaw + rng.range(-1, 1)); break;
      case 1: ok = stone(0, 0, rng.range(1.3, 2.2)); stone(3.4, -1.6, rng.range(0.7, 1.2)); stone(-2.8, -2.2, rng.range(0.5, 0.9)); tree(-4.6, -4, 'spruce', 0.7, 1); tree(2.2, -5.5, 'spruce', 0.5, 0.8); low(4.8, 2.4); low(-4.4, 1.8); break;
      case 2: ok = this.boundary([P(-8, -7), P(-8, 1), P(5.5, 1), P(5.5, -9)], 'wall', 0.86) > 1; put('haystack', -2, -4.5); tree(-10.5, -5, 'baretree', 0.7, 0.95); low(8, -2); break;
      case 3: ok = tree(0, 0, 'spruce', 0.9, 1.2); tree(3.6, -2.2, 'spruce', 0.7, 1); tree(-3.4, -3, 'spruce', 0.75, 1.1); tree(0.6, -5.6, 'deadtree', 0.7, 1); tree(5.6, -6, 'spruce', 0.5, 0.8); low(-5.8, 1.2); low(2.4, 3.2); stone(-1.6, 3, 0.7); break;
      case 4: ok = put('hulk', 0, 0, rng.range(-0.5, 0.5)); put('barrel', 5, 1.4); for (let i = 0; i < 3; i++) { const q = P(rng.range(-6, 6), rng.range(-6, -3.5)); this.crate(q.x, q.z, rng.range(0, 3)); } put('sandbags', -5.4, 1, 0.4); low(6, -4); break;
      case 5: ok = put('woodpile', -1.8, 0); put('woodpile', 1.9, 0.2, 0.04); put('cart', 5.8, -1.4, rng.range(-0.4, 0.4)); low(-6, -1.5); low(-4, -4); tree(1, -5, 'spruce', 0.7, 1.05); break;
      case 6: ok = k % 27 === 6 ? put('shrine', 0, 0) : stone(0, -0.4, 0.9); this.boundary([P(-2.4, -1), P(-14.4, -1.4)], 'fence', 0.95); this.boundary([P(2.4, -1), P(14.4, -0.8)], 'fence', 0.9); tree(3.6, -4, 'baretree', 0.8, 1.05); tree(-4, -4.4, 'spruce', 0.8, 1.1); low(1.6, -3.4); break;
      case 7: for (let i = -2; i < 3; i++) ok = put('sandbags', i * 3.2, 1.6 * Math.cos(i * 0.6), -i * 0.14, { margin: 0 }) || ok; put(rng.chance(0.5) ? 'fieldgun' : 'tent', 0, -4.4); put('barrel', 5, -3); low(-7, -4); break;
      default: ok = put('boards', 0, 0); put('boards', 0.4, -3.4, 0.05); put('spoil', -6, -1, 0, { scale: 0.7 }); stone(6, -2, 0.8); low(5, 1.5); tree(-3, -6, 'spruce', 0.6, 0.95);
    }
    return ok;
  }
  private landings() {
    const { s } = this, rng = s.rng;
    let k = 0;
    for (const r of s.plan.roads) {
      if (r.kind === 'rail' || r.kind === 'street') continue;
      s.beside(r, { off: 7.2, gap: 62, put: (x, z, yaw, side) => {
        if (side > 0 === (Math.round((x - z) / 62) & 1) > 0 || s.g.woodAt(x, z) > 0.55 || s.plan.clearance(x, z) < 0.8 || !s.free(x, z, yaw, 4, 3, 0.6)) return false;
        return this.scene(k++ * 4 + rng.int(3), x, z, side > 0 ? yaw + PI : yaw);
      } });
    }
  }
  private islands() {
    const { s } = this, rng = s.rng, C = 25, X0 = -950, Z0 = -1475, n = 82, m = 118, near = new Uint8Array(n * m), cover = new Set<string>(['wall', 'rock', 'hulk', 'sandbags', 'woodpile', 'haystack', 'spoil', 'lorry', 'shrine', 'snowbank', 'logstack', 'boards', 'iceblock']);
    const fill = (x: number, z: number, r: number) => {
      for (let j = Math.max(0, Math.floor((z - r - Z0) / C)); j < Math.min(m, (z + r - Z0) / C); j++) for (let i = Math.max(0, Math.floor((x - r - X0) / C)); i < Math.min(n, (x + r - X0) / C); i++) if (Math.hypot(X0 + (i + 0.5) * C - x, Z0 + (j + 0.5) * C - z) < r) near[j * n + i] = 1;
    };
    for (const p of s.props) if (p.part || cover.has(p.kind)) fill(p.x, p.z, 46);
    let k = rng.int(9);
    for (let q = 0; q < n * m; q++) {
      const o = (q * 3571) % (n * m), x = X0 + ((o % n) + rng.range(0.2, 0.8)) * C, z = Z0 + (Math.floor(o / n) + rng.range(0.2, 0.8)) * C;
      if (near[o] || s.g.woodAt(x, z) > 0.5 || s.plan.clearance(x, z) < 0.9 || !s.dry(x, z, 10) || s.t.slope(x, z, 6) > 0.5) continue;
      const war = k % 9 === 4 || k % 9 === 7;
      if (this.scene(war && rng.chance(0.7) ? 1 + 2 * rng.int(2) : k, x, z, rng.range(0, 6.28))) { fill(x, z, 62); k++; }
    }
  }

  private tree(x: number, z: number, kind: Tree, scale: number, gap = 2.4) {
    const { s } = this;
    if (s.t.edge(x, z) < gap || s.taken(x, z) || !s.dry(x, z, 5)) return false;
    s.plant(kind, x, z, { scale });
    s.mark(x, z, 0, 0.8, 0.8);
    return true;
  }
  private trees() {
    const { s } = this, rng = s.rng, seed = s.plan.seed, half = s.plan.size.ground + 50, step = 6.2, n = Math.floor((2 * half) / step), cand: { x: number; z: number; f: number; k: number }[] = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = -half + (i + 0.12 + 0.76 * hash2(i, j, seed)) * step, z = -half + (j + 0.12 + 0.76 * hash2(i, j, seed + 1)) * step, f = s.g.woodAt(x, z);
      if (f < 0.05 || Math.abs(x) > 1480) continue;
      const seen = 1 - 0.72 * smooth(1080, 1250, Math.abs(x)), w = f * (f < 0.75 ? 1.5 : 1) * seen * (1 - 0.6 * smooth(1500, 1850, Math.abs(z)));
      cand.push({ x, z, f, k: hash2(i, j, seed + 2) / Math.max(w, 1e-3) });
    }
    for (let k = 0; k < 2600; k++) {
      const x = rng.range(-980, 1080), z = rng.range(-1850, 1850), f = s.g.woodAt(x, z), sh = this.L.lake.shore(x, z), clump = Math.sin(x / 37) * Math.sin(z / 43) + 0.6 * Math.sin(x / 17 + z / 23);
      if (f > 0.3 || sh < 5 || s.plan.clearance(x, z) < 1 || rng.next() > (sh < 34 ? 0.6 : clump > 0.75 ? 0.75 : 0.1)) continue;
      this.tree(x, z, rng.chance(0.55) ? 'baretree' : 'spruce', rng.range(0.45, 0.9), 3);
    }
    let left = TREES - s.count(...TREE);
    for (const c of ranked(cand)) {
      if (left <= 0) break;
      if (s.t.slope(c.x, c.z) > 0.95) continue;
      const y = s.t.at(c.x, c.z), r = hash2(Math.round(c.x * 8), Math.round(c.z * 8), 3), e = 0.62 + 0.62 * hash2(Math.round(c.z * 8), Math.round(c.x * 8), 5), pine = 0.5 + 0.5 * Math.sin(c.x / 190 + 2 * Math.sin(c.z / 240)), high = smooth(150, 320, y);
      if (this.tree(c.x, c.z, r < 0.05 ? 'deadtree' : r > 0.94 - 0.1 * (1 - c.f) + 0.06 * high ? 'baretree' : r > 0.9 - 0.42 * pine ? 'pine' : 'spruce', e * (c.f < 0.55 ? 0.78 : 1) * (1 - 0.35 * high))) left--;
    }
  }
  private shrubs() {
    const { s } = this, rng = s.rng;
    let left = BUSHES;
    for (let k = 0; k < 60000 && left > 0; k++) {
      const x = rng.range(-1250, 1250), z = rng.range(-1900, 1900), f = s.g.woodAt(x, z), sh = this.L.lake.shore(x, z);
      if (rng.next() > smooth(0.06, 0.3, f) * (1 - smooth(0.6, 0.95, f)) * 0.7 + (sh > 5 && sh < 22 ? 0.4 : 0) + 0.02 || !s.dry(x, z, 5) || s.t.edge(x, z) < 2 || s.taken(x, z) || s.plan.clearance(x, z) < 0.6) continue;
      const r = rng.next();
      if (r < 0.12) s.plant('stump', x, z);
      else if (r < 0.2) this.log(x, z, rng.range(0, 6.28));
      else s.plant(rng.chance(0.8) ? 'spruce' : 'baretree', x, z, { scale: rng.range(0.13, 0.34) });
      s.mark(x, z, 0, 1, 1);
      left--;
    }
  }
}
