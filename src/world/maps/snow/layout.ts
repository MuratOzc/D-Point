import type { Rng } from '../../../core/math.ts';
import type { Team } from '../../../core/types/ids.ts';
import { clamp, hyp, smooth, type Pt } from '../../terrain/grid.ts';
import { Noise } from '../../terrain/noise.ts';
import type { Plan, Road, RoadKind, Runway, Span } from '../../design/plan.ts';

export const ICE = 0.35;
export const RUNWAY = { z: 5300, length: 1700, width: 44, y: 14 };
export const VIADUCT = { x0: 206, x1: 846, z: 0, y: 38, width: 8, piece: 20 };
export const MINE = { x: -800, z: 0, y: 62 };
export const ROPE = { from: { x: -734, z: -60 }, to: { x: 66, z: -52 }, lift: 7.4 };
export const SPUR = { x: 905, z: 0, y: 38 };
export const TUNNEL = { x: 955, z: 0, length: 46 };
export const PLATEAU = 36;
export const THIN: readonly { x: number; z: number; hx: number; hz: number }[] = [{ x: 372, z: 6, hx: 32, hz: 33 }, { x: 610, z: 392, hx: 34, hz: 29 }, { x: 640, z: -404, hx: 33, hz: 30 }];
export const THIN_T = 42;

export interface Wood { x: number; z: number; rx: number; rz: number; }

export class Lake {
  private readonly a: number;
  private readonly b: number;
  private z = NaN;
  private l = 0;
  private r = 0;
  private round = 1;
  constructor(rng: Rng) {
    this.a = rng.range(0, 6.28);
    this.b = rng.range(0, 6.28);
  }
  private west(z: number) { return 268 + 20 * Math.sin(z / 131 + this.a) * smooth(40, 200, Math.abs(z)) + 7 * Math.sin(z / 47 + this.b); }
  private east(z: number) { return 962 + 26 * Math.sin(z / 163 + this.b) + 8 * Math.sin(z / 61 + this.a); }
  shore(x: number, z: number) {
    const m = Math.abs(z);
    if (m > 1100) return 400;
    const q = m / 770;
    if (z !== this.z) {
      const c = q < 1 ? Math.sqrt(1 - q ** 5) : 0, mid = 610;
      this.z = z;
      this.l = mid - (mid - this.west(z)) * c;
      this.r = mid + (this.east(z) - mid) * c;
      this.round = q > 0.6 ? 1 / Math.sqrt(1 + (q < 0.995 ? (1.4 * q ** 4 / Math.max(c, 0.12)) ** 2 : 60)) : 1;
    }
    const side = Math.max(this.l - x, x - this.r), land = q < 1 ? side * this.round : Math.max(m - 770, side * 0.2);
    if (m > 170) return land;
    const u = Math.min(0, x - 560), reach = 84 + 74 * clamp((x - 560) / 400, 0, 1) + 10 * Math.sin(x / 38 + this.a) * Math.sign(z);
    return Math.max(land, reach - Math.sqrt(u * u + z * z));
  }
}

/** Mirrored north and south so that both teams have it equally far; what stands on it is not. */
export class Layout {
  readonly lake: Lake;
  readonly woods: Wood[] = [];
  readonly main: Road;
  readonly mineRoad: Road;
  readonly climb: Road;
  readonly shoreRoad: Road;
  readonly forestRoad: Road;
  readonly ramps: Road[] = [];
  readonly spurRoads: Road[] = [];
  readonly streets: Road[] = [];
  readonly viaduct: Span;
  readonly spawns: Pt[];
  readonly plan: Plan;
  constructor(plan: Plan) {
    this.plan = plan;
    const rng = plan.rng, j = (a: number) => rng.range(-a, a);
    this.lake = new Lake(rng);
    plan.zones.push(
      { id: 'A', x: MINE.x, z: MINE.z, radius: 55, label: 'Mine' },
      { id: 'B', x: -92, z: 0, radius: 55, label: 'Hvitdal' },
      { id: 'D', x: 640, z: 0, radius: 55, label: 'Sawmill' },
    );
    const S = (s: number): [Pt, Pt, Pt] => [{ x: -610 + j(14), z: s * (1236 + j(10)) }, { x: -40 + j(14), z: s * (1246 + j(10)) }, { x: 640 + j(14), z: s * (1236 + j(10)) }];
    const south = S(1), north = S(-1);
    this.spawns = [...south, ...north];
    const road = (kind: RoadKind, width: number, pts: Pt[], extra: Partial<Road> & { straight?: boolean } = {}): Road => plan.road(kind, width, pts, extra);
    const P = (x: number, z: number, a = 8): Pt => ({ x: x + j(a), z: z + j(a) });
    const both = (f: (s: number, sp: [Pt, Pt, Pt]) => Pt[]): Pt[] => [...f(1, south), ...f(-1, north).reverse()].filter((q, i, p) => i === 0 || Math.hypot(q.x - p[i - 1].x, q.z - p[i - 1].z) > 1);

    this.viaduct = plan.span({ x: (VIADUCT.x0 + VIADUCT.x1) / 2, z: VIADUCT.z, yaw: 0, length: VIADUCT.x1 - VIADUCT.x0, width: VIADUCT.width, deckY: VIADUCT.y, kind: 'stonearch', piece: VIADUCT.piece, thick: 2.6, under: true });
    road('rail', 5, [{ x: 56, z: 0 }, { x: 150, z: 0 }, { x: VIADUCT.x0, z: 0 }, { x: VIADUCT.x1, z: 0 }, { x: 905, z: 0 }, { x: TUNNEL.x, z: 0 }], { straight: true, over: [this.viaduct] });
    plan.bores.push({ x: TUNNEL.x, z: TUNNEL.z, yaw: 0, length: TUNNEL.length, half: 6, y: SPUR.y, high: 8.6 });
    for (const z of [-13, 13]) road('rail', 4, [{ x: 62, z }, { x: 128, z }, { x: 168, z: z * 0.35 }, { x: 186, z: 0 }]);

    this.main = road('main', 8, both((s, sp) => [P(-20, 1890 * s), P(30, 1600 * s), sp[1], P(28, 1070 * s), P(-46, 930 * s), P(-104, 760 * s), P(-46, 560 * s), P(-52, 380 * s), { x: -40, z: 235 * s }, { x: -40, z: 105 * s }, { x: -40, z: 0 }]));
    this.mineRoad = road('gravel', 6.5, both((s, sp) => [sp[0], P(-668, 1080 * s), P(-748, 930 * s), P(-716, 740 * s), P(-770, 560 * s), P(-742, 390 * s), P(-772, 230 * s), { x: -792, z: 90 * s }, { x: MINE.x, z: 0 }]));
    this.climb = road('gravel', 6.5, [{ x: -150, z: 0 }, { x: -230, z: 0 }, P(-330, 34), P(-430, 10), P(-520, -44), P(-610, -20), P(-700, 26), { x: MINE.x, z: 0 }]);
    this.shoreRoad = road('gravel', 6, both((s, sp) => [sp[2], P(700, 1060 * s), P(842, 930 * s), P(1000, 780 * s), P(1030, 560 * s), P(1024, 350 * s), P(960, 190 * s), P(850, 92 * s), { x: 740, z: 52 * s }, { x: 648, z: 28 * s }, { x: 640, z: 0 }]));
    this.forestRoad = road('dirt', 4.8, both((s, sp) => [sp[0], P(-800, 1170 * s), P(-945, 1010 * s), P(-1010, 800 * s), P(-985, 560 * s), P(-990, 350 * s), P(-948, 200 * s), P(-890, 70 * s), { x: MINE.x, z: 0 }]));
    for (const s of [1, -1]) {
      this.ramps.push(road('dirt', 5.5, [{ x: -40, z: 262 * s }, P(60, 330 * s), P(150, 440 * s), P(196, 560 * s), P(290, 660 * s), P(400, 716 * s)]));
      road('gravel', 6, [south[0], south[1], south[2]].map((_, k) => (s > 0 ? south : north)[k]).flatMap((p, k, a) => (k < 2 ? [p, P((p.x + a[k + 1].x) / 2, 1340 * s)] : [p])));
      road('dirt', 5, [P(-350, 1330 * s), P(-330, 1080 * s), P(-388, 900 * s), P(-330, 700 * s), P(-390, 480 * s), P(-300, 300 * s), { x: -232, z: 212 * s }]);
      this.spurRoads.push(road('dirt', 5.5, [{ x: SPUR.x - 38, z: 10 * s }, { x: SPUR.x - 14, z: 20 * s }, { x: SPUR.x + 26, z: 60 * s }, P(1034, 170 * s, 3), P(1062, 290 * s, 3), P(1036, 420 * s, 3)]));
      road('dirt', 5, [P(-716, 740 * s), P(-560, 640 * s), P(-420, 620 * s), P(-250, 600 * s), P(-60, 610 * s)]);
      road('dirt', 5, [P(-610, 1400 * s), P(-700, 1560 * s), P(-520, 1730 * s), P(-260, 1760 * s), P(0, 1720 * s)]);
      road('dirt', 5, [P(320, 1350 * s), P(420, 1540 * s), P(700, 1600 * s), P(900, 1420 * s), P(860, 1230 * s), { x: (s > 0 ? south : north)[2].x, z: 1236 * s }]);
    }
    const street = (pts: Pt[]) => { this.streets.push(road('street', 7, pts, { straight: true })); };
    street([{ x: -150, z: -212 }, { x: -150, z: 212 }]);
    for (const z of [-212, -106, 0, 106, 212]) street([{ x: -240, z }, { x: -150, z }, { x: -40, z }]);
    street([{ x: -40, z: 106 }, { x: 40, z: 106 }, { x: 118, z: 72 }, { x: 150, z: 40 }]);
    street([{ x: -40, z: -106 }, { x: 40, z: -106 }, { x: 110, z: -76 }, { x: 150, z: -40 }]);
    street([{ x: -240, z: -212 }, { x: -240, z: 212 }]);

    const W = (x: number, z: number, rx: number, rz: number) => { for (const s of [1, -1]) this.woods.push({ x: x + j(24), z: s * z + j(24), rx, rz }); };
    W(-430, 960, 170, 80); W(-190, 985, 95, 70); W(190, 960, 130, 75); W(440, 1000, 150, 80); W(900, 1060, 150, 90); W(-880, 1010, 110, 100);
    W(-1080, 700, 130, 330); W(-1070, 1300, 170, 260); W(1110, 700, 100, 330); W(1080, 1330, 190, 240);
    W(-560, 800, 110, 90); W(-560, 480, 120, 80); W(-240, 440, 100, 66); W(110, 560, 90, 110); W(60, 780, 120, 70); W(-880, 420, 80, 120);
    W(-420, 220, 70, 90); W(-560, 150, 60, 50); W(-360, 1540, 200, 100); W(200, 1520, 170, 110); W(-860, 1600, 190, 170); W(520, 1780, 260, 110); W(980, 1690, 210, 160);
    const side = (t: Team, sp: Pt[]) => {
      const s = t === 'blue' ? 1 : -1, yaw = t === 'blue' ? Math.PI : 0;
      return { ground: sp.map((p) => ({ x: p.x, z: p.z, yaw })), air: { x: 0, z: 6000 * s, alt: 1500, yaw }, airfield: { x: 0, z: RUNWAY.z * s, yaw, length: RUNWAY.length } };
    };
    plan.spawns = { blue: side('blue', south), red: side('red', north) };
    plan.runways.push(...[1, -1].map((s): Runway => ({ x: 0, z: RUNWAY.z * s, yaw: s > 0 ? Math.PI : 0, length: RUNWAY.length, width: RUNWAY.width, y: RUNWAY.y, apron: s > 0 ? -96 : 96 })));
    plan.clearings.push({ x: MINE.x, z: 0, r: 150 }, { x: -60, z: 0, r: 290 }, { x: 700, z: 0, r: 190 });
    for (const p of this.spawns) plan.clearings.push({ x: p.x, z: p.z, r: 66 });

    plan.ice = { y: ICE + 0.02, thick: 0.3, crushT: THIN_T, hp: 1.2, fields: THIN.map(({ x, z }) => ({ x, z, half: 42 })), inside: thin };
  }
  wood(x: number, z: number) {
    let m = 0;
    for (const w of this.woods) {
      const dx = (x - w.x) / w.rx, dz = (z - w.z) / w.rz, d = dx * dx + dz * dz;
      if (d < 2) m = Math.max(m, 1 - d * 0.5);
    }
    return m;
  }
}
const COAST = new Noise(4177);
export function thin(x: number, z: number): number {
  let m = -1e3;
  for (const t of THIN) {
    const q = hyp((x - t.x) / t.hx, (z - t.z) / t.hz), r = Math.min(t.hx, t.hz);
    m = Math.max(m, (1 - q) * r + (q < 2 ? 5 * COAST.n(x / 21, z / 21) + 1.8 * COAST.n(x / 7 + 5, z / 7) : 0));
  }
  return m;
}
