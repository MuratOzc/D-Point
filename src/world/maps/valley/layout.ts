import type { Rng } from '../../../core/math.ts';
import type { Team } from '../../../core/types/ids.ts';
import { alongX, clamp, len, nearestTo, smooth, type Pt } from '../../terrain/grid.ts';
import { Path } from '../../design/path.ts';
import type { Plan, Road, RoadKind, Runway } from '../../design/plan.ts';

export const FORD_DEPTH = 0.4;
export const RUNWAY = { z: 5200, length: 1700, width: 44, y: 15 };
export const PLAZA = { u: -27, v: 0, hu: 18.4, hv: 22 };
export const QUARRY = { x: 806, z: -6, r0: 116, step: 8.2, tread: 25 };

const RIVER_STEP = 4, RIVER_HALF = 16800;
export class River {
  private readonly px: Float64Array;
  private readonly pw: Float64Array;
  readonly vale: River;
  constructor(rng: Rng, vale?: readonly [number, number, number]) {
    const [a, b, c] = vale ?? [rng.range(0, 6.28), rng.range(0, 6.28), rng.range(0, 6.28)], n = (2 * RIVER_HALF) / RIVER_STEP + 2;
    this.px = new Float64Array(n);
    this.pw = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const z = i * RIVER_STEP - RIVER_HALF, m = Math.abs(z), e = smooth(60, 560, m), far = smooth(1900, 4300, m);
      this.px[i] = -792 + e * (78 * Math.sin(z / 330 + a) + 30 * Math.sin(z / 158 + b)) + far * (-560 + 330 * Math.sin(z / 1350 + c)) + (vale ? 0 : smooth(2250, 3300, m)) * (95 * Math.sin(z / 430 + b) + 40 * Math.sin(z / 190 + c));
      this.pw[i] = 14.5 + 2.5 * Math.sin(z / 210 + c) + (vale ? 22 * smooth(2080, 2700, m) : 0);
    }
    // The land is raised and worn along this older course: another one would change the heights inside the border too.
    this.vale = vale ? this : new River(rng, [a, b, c]);
  }
  private sample(t: Float64Array, z: number) {
    const f = clamp((z + RIVER_HALF) / RIVER_STEP, 0, t.length - 1.001), i = f | 0, u = f - i;
    return t[i] * (1 - u) + t[i + 1] * u;
  }
  x(z: number) { return this.sample(this.px, z); }
  slope(z: number) { return (this.x(z + 4) - this.x(z - 4)) / 8; }
  half(z: number) { return this.sample(this.pw, z); }
  dist(x: number, z: number) {
    const dx = x - this.x(z), s = this.slope(z), d = Math.abs(dx) / Math.sqrt(1 + s * s);
    if (d > 240) return d;
    const z1 = z + (dx * s) / (1 + s * s), e = len(x - this.x(z1), z - z1);
    return e + (d - e) * smooth(120, 240, d);
  }
  shore(x: number, z: number) { return this.dist(x, z) - this.half(z); }
  flow(z: number): Pt { const s = this.slope(z), v = 0.9 / Math.hypot(1, s); return { x: s * v, z: v }; }
}

export interface Wood { x: number; z: number; rx: number; rz: number; }
export interface Ridge { pts: Pt[]; h: number; w: number; }
export interface Pit { x: number; z: number; yaw: number; }
const laneSink = (f: number) => 2.3 * smooth(0.14, 0.24, f) * (1 - smooth(0.66, 0.78, f));
const hollow = (f: number) => 1.7 * (smooth(0.08, 0.13, f) * (1 - smooth(0.2, 0.26, f)) + smooth(0.62, 0.68, f) * (1 - smooth(0.8, 0.86, f)));

export class Layout {
  readonly river: River;
  readonly fords: { z: number }[] = [];
  readonly ridges: Ridge[] = [];
  readonly woods: Wood[] = [];
  readonly town: { x: number; z: number; a: number };
  readonly mill: Pt;
  readonly spine: Road[] = [];
  readonly cross: Road[] = [];
  readonly streets: Road[] = [];
  readonly pits: Pit[] = [];
  readonly trenches: Pt[][] = [];
  readonly shelled: { x: number; z: number; r: number }[] = [];
  readonly power: Path;
  readonly west: Road;
  readonly east: Road;
  readonly lanes: Road[] = [];
  constructor(plan: Plan) {
    const rng = plan.rng, j = (a: number) => rng.range(-a, a);
    const river = (this.river = new River(rng));
    plan.fieldAngle = rng.range(0.1, 0.3) * (rng.chance(0.5) ? 1 : -1);
    const town = (this.town = { x: 20, z: 0, a: rng.range(0.06, 0.16) * (rng.chance(0.5) ? 1 : -1) });
    const T = (u: number, v: number): Pt => this.townPt(u, v);
    const A: Pt = { x: -704, z: 0 }, Dg: Pt = { x: 604, z: -8 }, Dc: Pt = { x: 742, z: -10 };
    this.mill = { x: river.x(-16) + river.half(-16) + 8, z: -16 };
    plan.zones.push(
      { id: 'A', x: -694, z: 0, radius: 55, label: 'Watermill' },
      { id: 'B', x: town.x, z: town.z, radius: 58, label: 'Saint-Orme' },
      { id: 'D', x: Dc.x, z: Dc.z, radius: 55, label: 'Quarry' },
    );
    const S = (s: number): [Pt, Pt, Pt] => [{ x: -450 + j(18), z: s * (1136 + j(12)) }, { x: 30 + j(18), z: s * (1150 + j(12)) }, { x: 806 + j(18), z: s * (1136 + j(12)) }];
    const south = S(1), north = S(-1);
    const road = (kind: RoadKind, width: number, pts: Pt[], extra: Partial<Road> = {}): Road => plan.road(kind, width, pts, extra);
    const both = (f: (s: number, sp: [Pt, Pt, Pt]) => Pt[]): Pt[] => [...f(1, south), ...f(-1, north).reverse()];
    const P = (x: number, z: number, a = 14): Pt => ({ x: x + j(a), z: z + j(a) });
    const drop = (p: Pt[]) => p.filter((q, i) => i === 0 || len(q.x - p[i - 1].x, q.z - p[i - 1].z) > 1);

    for (const [s, sp] of [[1, south], [-1, north]] as const) this.spine.push(road('main', 8.5, [sp[1], P(48, 1035 * s), P(82, 905 * s), P(22, 650 * s), P(-34, 400 * s), T(0, 250 * s), T(0, 172 * s)], { lines: true }));
    this.cross.push(road('main', 8.5, [A, P(-560, 6), P(-400, 38), P(-280, 10), T(-230, 0), T(-160, 0)], { lines: true }), road('main', 8.5, [T(160, 0), T(230, 0), P(340, 22), P(480, -16), Dg, { x: 680, z: -14 }, Dc], { lines: true }));
    const street = (width: number, a: Pt, b: Pt) => { this.streets.push(plan.road('street', width, [a, b], { straight: true, kerb: true })); };
    street(8.5, T(0, -172), T(0, 172));
    street(8.5, T(-160, 0), T(160, 0));
    const west = (this.west = road('main', 7.5, drop(both((s, sp) => [sp[0], P(-478, 1035 * s), P(-540, 930 * s), { x: river.x(760 * s) + 165, z: 760 * s }, { x: river.x(560 * s) + 128, z: 560 * s }, { x: river.x(330 * s) + 104, z: 330 * s }, { x: -692, z: 130 * s }, A]))));
    const east = (this.east = road('main', 7.5, drop(both((s, sp) => [sp[2], P(784, 1035 * s), P(716, 930 * s), P(646, 690 * s), P(652, 430 * s), P(618, 180 * s), Dg]))));
    const wj: Pt[] = [];
    for (const s of [1, -1]) {
      const z = 640 * s, cx = river.x(z), sl = river.slope(z), l = len(1, sl), nx = 1 / l, nz = -sl / l, hw = river.half(z) + 6;
      const start = nearestTo(west.pts, cx + 150 * nx, z + 150 * nz), end = { x: cx - 175 * nx, z: z - 175 * nz };
      wj.push(end);
      const span = plan.span({ x: cx, z, yaw: Math.atan2(-nz, nx), length: 2 * hw + 8, width: 7.4, deckY: 4.2, piece: 99, variant: s > 0 ? 0 : 1 });
      road('gravel', 6.5, [start, { x: cx + (hw + 34) * nx, z: z + (hw + 34) * nz }, { x: cx + hw * nx, z: z + hw * nz }, { x: cx - hw * nx, z: z - hw * nz }, { x: cx - (hw + 34) * nx, z: z - (hw + 34) * nz }, end], { over: [span] });
    }
    const track = road('dirt', 4.6, [wj[0], P(-1008, 430), P(-982, 215), P(-968, 0), P(-982, -215), P(-1008, -430), wj[1]]).pts;
    for (const s of [1, -1]) {
      const z = 205 * s, cx = river.x(z), start = nearestTo(west.pts, -700, 185 * s);
      this.fords.push({ z });
      road('dirt', 6, [start, { x: cx + 42, z }, { x: cx, z }, { x: cx - 42, z }, nearestTo(track, -980, 235 * s)], { ford: FORD_DEPTH });
    }
    const flankW = nearestTo(road('dirt', 4.6, [wj[0], P(-1190, 720), P(-1400, 570), P(-1535, 270), P(-1545, 0), P(-1535, -270), P(-1400, -570), P(-1190, -720), wj[1]]).pts, -1545, 0);
    road('dirt', 4.6, [nearestTo(track, -968, 0), P(-1080, 55), P(-1190, 100), P(-1285, 10), P(-1400, -50), flankW]);
    const flankE = nearestTo(road('dirt', 5, drop([south[2], P(1010, 1235), P(1290, 1065), P(1470, 710), P(1545, 330), P(1535, 0), P(1545, -330), P(1470, -710), P(1290, -1065), P(1010, -1235), north[2]])).pts, 1535, 0), top = P(1205, 0, 10);
    for (const s of [1, -1]) road('dirt', 6, [Dc, { x: 792, z: 88 * s }, { x: 884, z: 158 * s }, { x: 1000, z: 172 * s }, { x: 1110, z: 118 * s }, top]);
    road('dirt', 4.6, [top, P(1330, -70), P(1440, -30), flankE]);
    for (const s of [1, -1]) {
      const sp = s > 0 ? south : north, mid = P(-212, 1322 * s, 10);
      road('gravel', 6, [sp[0], mid, sp[1], P(410, 1335 * s), sp[2]]);
      road('gravel', 6, [sp[1], P(66, 1470 * s), P(48, 1680 * s)]);
      this.lanes.push(road('lane', 5, [mid, P(-240, 1090 * s), P(-212, 905 * s), P(-268, 690 * s), P(-218, 460 * s), P(-244, 270 * s), T(-150, 82 * s), T(-88, 82 * s)], { sink: laneSink }));
      const w = nearestTo(west.pts, river.x(760 * s) + 165, 742 * s), e = nearestTo(east.pts, 646, 690 * s), m = nearestTo(this.spine[s > 0 ? 0 : 1].pts, 22, 650 * s);
      road('dirt', 4.4, [w, P(-430, 705 * s), P(-268, 690 * s), P(-120, 640 * s), m, P(180, 688 * s), P(330, 700 * s), P(500, 660 * s), e], { sink: hollow });
      street(6.4, T(-124, 82 * s), T(124, 82 * s));
      street(6.4, T(88 * s, -116), T(88 * s, 116));
      for (const e of [1, -1]) road('dirt', 4.2, [T(88 * e, 116 * s), T(86 * e, 142 * s), T(58 * e, 178 * s), nearestTo(this.spine[s > 0 ? 0 : 1].pts, T(0, 205 * s).x, T(0, 205 * s).z)]);
      road('dirt', 4.2, [T(124, 82 * s), T(156, 74 * s), T(190, 40 * s), nearestTo(this.cross[1].pts, T(212, 0).x, T(212, 0).z)]);
      this.ridges.push(
        { pts: [P(-1800, 1060 * s), P(-1500, 960 * s), P(-1240, 905 * s), P(-960, 890 * s)], h: 32, w: 135 },
        { pts: [P(-610, 915 * s), P(-400, 890 * s), P(-190, 880 * s), P(60, 905 * s), P(320, 880 * s), P(560, 880 * s), P(800, 915 * s), P(1060, 930 * s), P(1360, 990 * s), P(1800, 1060 * s)], h: 25, w: 125 },
        { pts: [P(-430, 420 * s), P(-330, 455 * s), P(-120, 470 * s)], h: 13, w: 92 },
        { pts: [P(190, 480 * s), P(440, 430 * s), P(530, 455 * s)], h: 14, w: 95 },
        { pts: [P(1150, 190 * s), P(1050, 400 * s), P(900, 500 * s)], h: 24, w: 110 },
        { pts: [P(-1290, 640 * s), P(-1255, 330 * s), P(-1275, 0)], h: 27, w: 120 },
      );
      const W = (x: number, z: number, rx: number, rz: number) => { this.woods.push({ x: x + j(22), z: z * s + j(22), rx, rz }); };
      W(-1180, 1010, 250, 120); W(-200, 1010, 120, 62); W(330, 1010, 170, 75); W(1150, 985, 210, 100);
      W(-1310, 330, 115, 210); W(-395, 560, 88, 62); W(205, 560, 95, 55); W(1010, 520, 135, 80);
      W(1335, 260, 110, 135); W(-1650, 700, 150, 230); W(1720, 640, 130, 300); W(-620, 1090, 70, 90);
      W(560, 1120, 80, 60); W(-330, 1470, 190, 90); W(420, 1500, 210, 90); W(1150, 1480, 190, 110);
      W(470, 215, 58, 42); W(-430, 190, 66, 40); W(-1080, 560, 60, 48); W(870, 330, 70, 45);
    }
    road('rail', 4.5, [{ x: 690, z: 74 }, { x: 740, z: 70 }, { x: 826, z: 58 }]);
    for (const s of [1, -1]) {
      for (const [x, z, tx, tz] of [[-600, 190, -694, 0], [-478, 128, -694, 0], [-1012, 285, -694, 0], [-150, 262, 20, 0], [178, 236, 20, 0], [262, 128, 20, 0], [560, 178, 742, -10], [506, 92, 742, -10], [1030, 318, 742, -10], [-428, 806, -300, 300], [-168, 802, -60, 250], [322, 800, 200, 300], [588, 802, 640, 250]] as const)
        this.pits.push({ x: x + j(9), z: (z + j(9)) * s, yaw: alongX(tx - x, (tz - z) * s) });
      for (const [x, z, dx, dz] of [[-596, 146, 66, -24], [-330, 172, 62, 20], [60, 236, 74, -14], [-120, 196, -58, -26], [540, 60, 14, 72], [410, 118, 66, 26]] as const)
        this.trenches.push(Array.from({ length: 7 }, (_, k) => ({ x: x + (dx * k) / 6 + (k & 1 ? 5 : -2) * Math.sign(dz || 1) * 0.6, z: (z + (dz * k) / 6 + (k & 1 ? 5 : -2)) * s })));
      for (const [x, z, r] of [[-410, 300, 62], [250, 320, 70], [-110, 560, 52], [470, 255, 52], [-905, 118, 46], [985, 262, 50], [-540, 92, 34], [420, 52, 36]] as const) this.shelled.push({ x: x + j(14), z: (z + j(14)) * s, r });
    }
    this.power = new Path([{ x: -2100, z: -700 }, { x: -1430, z: -640 }, { x: -880, z: -520 }, { x: -330, z: -585 }, { x: 250, z: -440 }, { x: 940, z: -600 }, { x: 2100, z: -520 }], 24);
    const side = (t: Team, sp: Pt[]) => {
      const s = t === 'blue' ? 1 : -1, yaw = t === 'blue' ? Math.PI : 0;
      return { ground: sp.map((p) => ({ x: p.x, z: p.z, yaw })), air: { x: 0, z: 6000 * s, alt: 1500, yaw }, airfield: { x: 0, z: RUNWAY.z * s, yaw, length: RUNWAY.length } };
    };
    plan.spawns = { blue: side('blue', south), red: side('red', north) };
    plan.runways.push(...[1, -1].map((s): Runway => ({ x: 0, z: RUNWAY.z * s, yaw: s > 0 ? Math.PI : 0, length: RUNWAY.length, width: RUNWAY.width, y: RUNWAY.y, apron: s > 0 ? -96 : 96 })));
    const reach = { A: 98, B: 178, D: 150 };
    for (const z of plan.zones) plan.clearings.push({ x: z.x, z: z.z, r: reach[z.id] });
    for (const p of [...south, ...north]) plan.clearings.push({ x: p.x, z: p.z, r: 68 });
  }
  townPt(u: number, v: number): Pt {
    const c = Math.cos(this.town.a), s = Math.sin(this.town.a);
    return { x: this.town.x + u * c - v * s, z: this.town.z + u * s + v * c };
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
