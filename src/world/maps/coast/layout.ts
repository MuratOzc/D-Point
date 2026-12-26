import type { Team } from '../../../core/types/ids.ts';
import { clamp, grid, lerp, segDist, smooth, bilinear, type Pt } from '../../terrain/grid.ts';
import { Noise } from '../../terrain/noise.ts';
import { Path } from '../../design/path.ts';
import type { Plan, Road, Span } from '../../design/plan.ts';

export const QUAY_Y = 2.8, D_Y = 108, RUNWAY = { x: 150, z: 5200, length: 1600, width: 44, y: 20 };
export const ROWS = [
  { u: -545, y: 3.6, lo: 60, hi: 25 }, { u: -478, y: 11, lo: 9, hi: 25 }, { u: -414, y: 19, lo: 9, hi: 25 }, { u: -350, y: 27, lo: 9, hi: 25 }, { u: -286, y: 34.5, lo: 9, hi: 25 },
  { u: -165, y: 40, lo: 50, hi: 56 }, { u: -58, y: 50, lo: 9, hi: 25 }, { u: 6, y: 58, lo: 9, hi: 25 }, { u: 70, y: 66, lo: 9, hi: 25 },
] as const;
export const TOWN_Z = 250;
export const QUAYS = [[-680, -5, 120, 235], [-890, -50, 92, 20]] as const;
export const BREAKWATER: readonly Pt[] = [{ x: -790, z: -232 }, { x: -925, z: -262 }, { x: -1030, z: -205 }, { x: -1088, z: -90 }, { x: -1100, z: 34 }];
export const SOUTH_MOLE: readonly Pt[] = [{ x: -790, z: 222 }, { x: -905, z: 226 }, { x: -972, z: 176 }];
export const MOLE_HALF = 7, RAIL_X = -748;
export const TUNNEL = { x: -925, z: 890, length: 84, y: 26, top: 42 };
export const VIADUCT = { x: -806, z: -556, length: 144, y: 26 };
export const rise = (e: number): number => smooth(0.7, 2.3, e);
export const STEP = 2.3;
const KNOLLS = [[4, 562, 112, 52, 16], [4, -562, 112, 50, 13], [-922, 692, 44, 72, 24], [-806, 676, 40, 66, 15], [-866, 574, 24, 38, 11], [-884, -705, 30, 60, 11], [-768, -690, 40, 46, 11]] as const;
export const RAVINE = { z: -556, floor: 6 };

export interface Riser { u: number; lo: number; hi: number; town: boolean; index: number; }

const COAST: readonly (readonly [z: number, x: number])[] = [
  [-2300, -1010], [-1950, -1040], [-1650, -960], [-1400, -985], [-1200, -1090], [-1050, -1235], [-940, -1335], [-860, -1318], [-770, -1190], [-680, -1010], [-600, -925], [-520, -915], [-430, -850], [-320, -778], [-250, -735],
  [0, -705], [250, -728], [320, -772], [420, -812], [540, -868], [660, -940], [740, -1030], [810, -1180], [880, -1310], [960, -1300], [1060, -1170], [1200, -1040], [1400, -960], [1650, -985], [1950, -1050], [2300, -1010],
];
const box = (x: number, z: number, cx: number, cz: number, hx: number, hz: number) => {
  const ax = Math.abs(x - cx) - hx, az = Math.abs(z - cz) - hz;
  return ax > 0 || az > 0 ? -Math.hypot(Math.max(0, ax), Math.max(0, az)) : -Math.max(ax, az);
};
const chain = (x: number, z: number, pts: readonly Pt[]) => {
  let d = Infinity;
  for (let i = 1; i < pts.length; i++) d = Math.min(d, segDist(x, z, pts[i - 1], pts[i]));
  return d;
};

class Curve {
  private readonly t: Float64Array;
  private readonly from: number;
  private readonly step: number;
  constructor(pts: readonly (readonly [number, number])[], step: number, blur: number) {
    this.from = pts[0][0];
    this.step = step;
    const n = Math.ceil((pts.at(-1)![0] - this.from) / step) + 1, raw = new Float64Array(n);
    for (let i = 0, k = 0; i < n; i++) {
      const v = this.from + i * step;
      while (k < pts.length - 2 && v > pts[k + 1][0]) k++;
      const a = pts[k], b = pts[k + 1];
      raw[i] = lerp(a[1], b[1], clamp((v - a[0]) / (b[0] - a[0]), 0, 1));
    }
    const r = Math.round(blur / step);
    this.t = raw.map((_, i) => {
      let s = 0, w = 0;
      for (let q = -r; q <= r; q++) { const k = r + 1 - Math.abs(q); s += k * raw[clamp(i + q, 0, n - 1)]; w += k; }
      return s / w;
    });
  }
  at(v: number) {
    const f = clamp((v - this.from) / this.step, 0, this.t.length - 1.001), i = f | 0, u = f - i;
    return this.t[i] * (1 - u) + this.t[i + 1] * u;
  }
}

const SLOPE = new Curve([[-700, 3.2], ...ROWS.map((r) => [r.u, r.y] as const), [160, 75], [300, 86], [440, 98], [540, 104], [700, 99], [850, 92], [1000, 97], [1200, 120], [1500, 185], [1900, 270], [2600, 360], [17000, 420]], 4, 22);
const CLIFF = new Curve([[-2300, 14], [-1300, 20], [-1050, 24], [-930, 30], [-700, 31], [-560, 28], [-430, 22], [-330, 10], [-265, 0], [740, 0], [790, 15], [850, 29], [930, 30], [1050, 23], [1300, 19], [2300, 14]], 4, 14);
const SPUR = new Curve([[-1400, 0], [-1250, 2], [-1050, 3], [-920, 4], [-780, 13], [-560, 38], [-300, 42], [60, 40], [500, 42], [900, 48], [1500, 62], [2200, 40], [2900, 0]], 8, 60);
const SEA_X = new Curve(COAST, 4, 30);
const PASSES = [{ x: 120, drop: 24, w: 90 }, { x: 760, drop: 20, w: 95 }, { x: -880, drop: 5, w: 70 }, { x: 1190, drop: 22, w: 100 }] as const;

export class Layout {
  readonly n: Noise;
  readonly roads: Record<'coastS' | 'coastN' | 'corso' | 'front' | 'grande' | 'avenue' | 'eastS' | 'eastN' | 'midS' | 'midN' | 'altaS' | 'altaN', Road>;
  readonly ramps: Road[] = [];
  readonly rows: Road[] = [];
  readonly lanes: Road[] = [];
  readonly risers: Riser[] = [];
  readonly viaduct: Span;
  readonly approaches: { pts: Pt[]; y: number }[] = [];
  private readonly g = grid(2304, 8);
  private readonly sdf: Float32Array;
  constructor(plan: Plan) {
    this.n = new Noise(plan.seed * 17 + 3);
    const rng = plan.rng, j = (a: number) => rng.range(-a, a);
    plan.fieldAngle = 0.12;
    this.sdf = this.measure();
    this.steps();
    plan.zones.push(
      { id: 'A', x: -670, z: 10, radius: 55, label: 'Harbour' },
      { id: 'B', x: -168, z: 0, radius: 48, label: 'Piazza' },
      { id: 'D', x: 540, z: 0, radius: 52, label: 'Monastery' },
    );
    const S = (s: number): [Pt, Pt, Pt] => [{ x: -640 + j(12), z: s * 1200 + 28 }, { x: 60 + j(12), z: s * 1215 }, { x: 735 + j(12), z: s * 1195 }];
    const south = S(1), north = S(-1), P = (x: number, z: number, a = 8): Pt => ({ x: x + j(a), z: z + j(a) });
    const at = (u: number, z: number): Pt => ({ x: u - this.bend(z), z });
    const contour = (u: number, z0: number, z1: number): Pt[] => { const c = Math.max(2, Math.round(Math.abs(z1 - z0) / 40)); return Array.from({ length: c + 1 }, (_, i) => at(u, lerp(z0, z1, i / c))); };

    const T = TUNNEL, V = VIADUCT;
    const front = plan.road('main', 8.5, contour(ROWS[0].u, -TOWN_Z, TOWN_Z), { kerb: true, lines: true });
    const toFrontS = at(ROWS[0].u, TOWN_Z), toFrontN = at(ROWS[0].u, -TOWN_Z);
    const portalS = { x: T.x, z: T.z + T.length / 2 + 6 }, portalN = { x: T.x, z: T.z - T.length / 2 - 6 };
    plan.road('rail', 4.4, [{ x: RAIL_X, z: -218 }, { x: RAIL_X, z: 206 }], { straight: true });
    plan.road('rail', 4.4, [{ x: RAIL_X, z: -124 }, { x: RAIL_X - 1.5, z: -100 }, { x: RAIL_X - 10, z: -72 }, { x: RAIL_X - 30, z: -54 }, { x: RAIL_X - 56, z: -50 }, { x: -962, z: -50 }]);
    plan.road('rail', 4.4, [{ x: RAIL_X, z: -40 }, { x: RAIL_X + 5.4, z: -10 }, { x: RAIL_X + 5.4, z: 92 }, { x: RAIL_X, z: 122 }]);
    const cape = plan.road('main', 7.5, [south[0], P(-770, 1105), { x: -880, z: 1035 }, { x: T.x, z: 980 }, portalS], { lines: true });
    plan.span({ x: T.x, z: T.z, yaw: Math.PI / 2, length: T.length, width: 26, deckY: T.top, kind: 'tunnel', piece: 14, thick: 7.6, under: true });
    plan.road('street', 7.5, [portalS, portalN], { straight: true });
    const coastS = plan.road('main', 7.5, [portalN, { x: T.x + 10, z: 800 }, { x: -872, z: 725 }, { x: -858, z: 650 }, { x: -822, z: 570 }, { x: -775, z: 455 }, { x: -715, z: 350 }, toFrontS], { lines: true });
    const v = (this.viaduct = plan.span({ x: V.x, z: V.z, yaw: Math.PI / 2, length: V.length, width: 12, deckY: V.y, kind: 'stonearch', piece: 18, thick: 1.5 }));
    const coastN = plan.road('main', 7.5, [north[0], P(-770, -1100), { x: -862, z: -1000 }, { x: -885, z: -900 }, { x: -872, z: -780 }, { x: V.x - 2, z: V.z - V.length / 2 - 34 }, { x: V.x, z: V.z - V.length / 2 }, { x: V.x, z: V.z + V.length / 2 }, { x: V.x + 4, z: V.z + V.length / 2 + 30 }, { x: -755, z: -375 }, { x: -676, z: -295 }, toFrontN], { over: [v], lines: true });

    this.approaches.push({ pts: [{ x: T.x, z: T.z + 38 }, ...cape.pts.slice().reverse()], y: T.y }, { pts: [{ x: T.x, z: T.z - 38 }, ...coastS.pts], y: T.y }, { pts: coastN.pts.filter((p) => p.z < V.z - V.length / 2).reverse(), y: V.y }, { pts: coastN.pts.filter((p) => p.z > V.z + V.length / 2), y: V.y });
    ROWS.forEach((r, i) => { if (i) this.rows.push(plan.road('street', i === 5 ? 9 : 7.4, contour(r.u, -TOWN_Z + 6, TOWN_Z - 6), { kerb: true })); });
    const corso = this.rows[4], ramp = (z: number, a: number, b: number, w: number) => { this.ramps.push(plan.road('street', w, [at(ROWS[a].u, z), at((ROWS[a].u + ROWS[b].u) / 2, z), at(ROWS[b].u, z)], { straight: true, kerb: true })); };
    ramp(0, 0, 5, 8.4);
    ramp(122, 0, 2, 7); ramp(-134, 0, 2, 7);
    ramp(178, 2, 5, 7); ramp(-186, 2, 5, 7);
    ramp(66, 5, 8, 7.4); ramp(-66, 5, 8, 7.4);
    for (const s of [1, -1]) this.ramps.push(plan.road('street', 7, [at(ROWS[0].u, s * 243), at(-430, s * 247), at(-300, s * 246), at(ROWS[5].u, s * 243)], { kerb: true }));
    const mid = (s: number, sp: Pt): Road => plan.road('main', 7.5, [sp, P(96, s * 1080), { x: 128, z: s * 975 }, { x: 118, z: s * 880 }, { x: 62, z: s * 755 }, { x: -52, z: s * 662 }, { x: -132, z: s * 572 }, { x: -158, z: s * 470 }, { x: -205, z: s * 345 }, at(ROWS[5].u, s * (TOWN_Z - 6))], { lines: true });
    const midS = mid(1, south[1]), midN = mid(-1, north[1]);
    const avenue = plan.road('gravel', 7, [at(ROWS[8].u, 0), { x: 128, z: 6 }, { x: 205, z: 58 }, { x: 300, z: 66 }, { x: 372, z: 8 }, { x: 420, z: -46 }, { x: 478, z: -34 }, { x: 540, z: 0 }]);
    const east = (s: number, sp: Pt): Road => plan.road('main', 7.5, [sp, P(770, s * 1080), { x: 762, z: s * 970 }, { x: 758, z: s * 870 }, { x: 712, z: s * 700 }, { x: 668, z: s * 500 }, { x: 628, z: s * 300 }, { x: 562, z: s * 150 }, { x: 545, z: s * 70 }, { x: 540, z: 0 }], { lines: true });
    const eastS = east(1, south[2]), eastN = east(-1, north[2]);
    const alta = (s: number): Road => plan.road('gravel', 6, [at(ROWS[8].u, s * (TOWN_Z - 6)), { x: 60, z: s * 350 }, { x: 200, z: s * 430 }, { x: 370, z: s * 440 }, { x: 530, z: s * 500 }, { x: 662, z: s * 486 }]);
    const altaS = alta(1), altaN = alta(-1);
    for (const s of [1, -1]) {
      const sp = s > 0 ? south : north;
      plan.road('gravel', 6, [sp[0], P(-420, s * 1290), P(-170, s * 1300), sp[1], P(400, s * 1310), sp[2]]);
      this.lanes.push(plan.road('dirt', 5, [sp[2], P(960, s * 1130), { x: 1130, z: s * 990 }, { x: 1192, z: s * 870 }, P(1240, s * 640), { x: 1262, z: s * 380 }, P(1205, s * 150), { x: 1130, z: 0 }]));
      this.lanes.push(plan.road('dirt', 4.8, [{ x: -148, z: s * 512 }, P(-280, s * 478), P(-430, s * 440), P(-600, s * 420), s > 0 ? { x: -778, z: 462 } : { x: -764, z: -394 }]));
      this.lanes.push(plan.road('dirt', 4.8, [{ x: 42, z: s * 724 }, P(210, s * 668), P(380, s * 640), P(560, s * 668), { x: 706, z: s * 680 }]));
      this.lanes.push(plan.road('gravel', 5, [{ x: 662, z: s * 486 }, P(820, s * 470), P(985, s * 400), P(1110, s * 330), { x: 1262, z: s * 380 }]));
    }
    this.lanes.push(plan.road('gravel', 6, [{ x: 540, z: 0 }, { x: 640, z: -14 }, { x: 770, z: 24 }, { x: 930, z: -10 }, { x: 1130, z: 0 }]));
    this.lanes.push(plan.road('dirt', 4.6, [{ x: -886, z: -905 }, { x: -990, z: -935 }, { x: -1100, z: -920 }, { x: -1195, z: -905 }]));
    this.lanes.push(plan.road('dirt', 4.6, [{ x: -905, z: 1010 }, { x: -1000, z: 985 }, { x: -1090, z: 940 }, { x: -1165, z: 905 }]));
    this.roads = { coastS, coastN, corso, front, grande: this.ramps[0], avenue, eastS, eastN, midS, midN, altaS, altaN };

    const side = (t: Team, sp: Pt[]) => {
      const s = t === 'blue' ? 1 : -1, yaw = t === 'blue' ? Math.PI : 0;
      return { ground: sp.map((p) => ({ x: p.x, z: p.z, yaw })), air: { x: RUNWAY.x, z: 6000 * s, alt: 1500, yaw }, airfield: { x: RUNWAY.x, z: RUNWAY.z * s, yaw, length: RUNWAY.length } };
    };
    plan.spawns = { blue: side('blue', south), red: side('red', north) };
    for (const s of [1, -1]) plan.runways.push({ x: RUNWAY.x, z: RUNWAY.z * s, yaw: s > 0 ? Math.PI : 0, length: RUNWAY.length, width: RUNWAY.width, y: RUNWAY.y, apron: s > 0 ? -96 : 96 });
    for (const p of [...south, ...north]) plan.clearings.push({ x: p.x, z: p.z, r: 62 });
    plan.clearings.push({ x: 540, z: 0, r: 100 });
  }

  bend(z: number) { const a = Math.abs(z); return 190 * smooth(0, 640, a) * (1 - smooth(700, 1120, a)); }
  town(x: number, z: number) {
    const u = x + this.bend(z);
    return u < -610 || u > 130 ? 0 : (1 - smooth(TOWN_Z + 4, TOWN_Z + 32, Math.abs(z))) * (1 - smooth(98, 126, u)) * smooth(-606, -592, u);
  }
  u(x: number, z: number) { return x + this.bend(z) + 26 * this.n.n(x / 300, z / 150) * smooth(TOWN_Z, TOWN_Z + 130, Math.abs(z) + 0.6 * Math.max(0, x)); }
  xOf(u: number, z: number) {
    let x = u - this.bend(z);
    for (let k = 0; k < 4; k++) x += u - this.u(x, z);
    return x;
  }
  slope(u: number) { return SLOPE.at(u); }
  cliff(z: number) { return CLIFF.at(z); }
  spur(x: number, z: number) {
    const az = Math.abs(z), d = az - 885 - 24 * Math.sin(x / 260 + (z > 0 ? 0 : 1.4));
    if (d > 380 || d < -380) return 0;
    let h = SPUR.at(x);
    for (const p of PASSES) h -= p.drop * Math.exp(-(((x - p.x) / p.w) ** 2)) * Math.min(1, h / 30);
    return Math.max(0, h) * Math.exp(-((d / 135) ** 2)) * (1 + 0.16 * this.n.n(x / 170, z / 170 + 9));
  }
  beach(z: number) { return Math.max(smooth(272, 330, z) * (1 - smooth(716, 762, z)), 0.9 * smooth(-618, -590, z) * (1 - smooth(-540, -512, z))); }

  private readonly sea = { z: NaN, x: 0, at: NaN, k: 0 };
  private coastX(z: number) {
    const { sea } = this;
    if (z !== sea.z) { sea.z = z; sea.x = this.shoreX(z); }
    return sea.x;
  }
  private shoreX(z: number) {
    const a = Math.abs(z), k = smooth(2100, 3600, a);
    return lerp(SEA_X.at(z), -1040 + 420 * Math.sin(z / 1900 + 1.1) + 130 * Math.sin(z / 610), k) - 3200 * smooth(8500, 15000, z) + 900 * smooth(9000, 16000, -z);
  }
  private measure(): Float32Array {
    const { n, cell, half } = this.g, d = new Float32Array(n * n), line: Pt[] = [];
    for (let z = -2560; z <= 2560; z += 5) {
      const wild = 1 - this.beach(z) * 0.85;
      line.push({ x: this.coastX(z) + wild * (13 * this.n.n(z / 46, 3.3) + 7 * this.n.n(z / 19, 8.1)), z: z + wild * 5 * this.n.n(z / 23, 41) });
    }
    const path = new Path(line, 208);
    for (let j = 0; j < n; j++) {
      const z = j * cell - half, far = this.reach(z);
      for (let i = 0; i < n; i++) {
        const x = i * cell - half, p = path.near(x, z), rough = (x - this.coastX(z)) * far, k = p.d === Infinity ? 1 : smooth(110, 205, p.d);
        d[j * n + i] = k >= 1 ? rough : lerp(-p.side * p.d, rough, k);
      }
    }
    return d;
  }
  private reach(z: number) {
    const { sea } = this;
    if (z !== sea.at) { sea.at = z; sea.k = 1 / Math.hypot(1, (this.shoreX(z + 60) - this.shoreX(z - 60)) / 120); }
    return sea.k;
  }
  natural(x: number, z: number) { return Math.abs(x) < 2296 && Math.abs(z) < 2296 ? bilinear(this.sdf, this.g, x, z) : (x - this.coastX(z)) * this.reach(z); }
  quay(x: number, z: number) {
    if (x < -1250 || x > -480 || z < -420 || z > 390) return -1e4;
    let d = -1e4;
    for (const [cx, cz, hx, hz] of QUAYS) d = Math.max(d, box(x, z, cx, cz, hx, hz));
    return Math.max(d, MOLE_HALF - chain(x, z, BREAKWATER), MOLE_HALF - 1.5 - chain(x, z, SOUTH_MOLE));
  }
  wharf(x: number, z: number) { const [cx, cz, hx, hz] = QUAYS[0]; return box(x, z, cx, cz, hx, hz); }
  xOfShore(z: number, d: number) { return this.coastX(z) + d / this.reach(z); }
  shore(x: number, z: number) { return Math.max(this.natural(x, z), this.quay(x, z)); }

  private steps() {
    let index = 0;
    for (let i = 0; i < ROWS.length - 1; i++) {
      const a = ROWS[i], b = ROWS[i + 1], u0 = a.u + a.hi, u1 = b.u - b.lo, n = Math.max(1, Math.round((b.y - a.y) / 2.7));
      for (let k = 0; k < n; k++) this.risers.push({ u: n === 1 ? (u0 + u1) / 2 : lerp(u0, u1, k / (n - 1)), lo: lerp(a.y, b.y, k / n), hi: lerp(a.y, b.y, (k + 1) / n), town: true, index: index++ });
    }
    let u = -520;
    for (let y = 6; y < 104; y += STEP) {
      while (SLOPE.at(u) < y && u < 540) u += 0.5;
      this.risers.push({ u, lo: y - STEP / 2, hi: y + STEP / 2, town: false, index: index++ });
    }
  }
  townY(u: number): number {
    let y: number = ROWS[0].y;
    for (const r of this.risers) { if (!r.town || u < r.u) break; y = lerp(r.lo, r.hi, rise(u - r.u)); }
    return y;
  }
  knoll(x: number, z: number) {
    let h = 0;
    for (const [cx, cz, rx, rz, high] of KNOLLS) {
      if (Math.abs(x - cx) > rx * 1.3 || Math.abs(z - cz) > rz * 1.3) continue;
      const q = Math.hypot((x - cx) / rx, (z - cz) / rz) * (1 + 0.2 * this.n.n(x / 34, z / 34));
      if (q < 1) h = Math.max(h, high * (1 - smooth(0.3, 1, q)));
    }
    return h;
  }
  terraced(x: number, z: number) {
    const a = Math.abs(z), u = x + this.bend(z);
    if (u < -500 || u > 460 || a > 720 || this.knoll(x, z) > 0) return 0;
    const patch = smooth(-0.34, -0.2, this.n.fbm(x / 210 + 4, z / 210, 2));
    return patch * smooth(-480, -430, u) * (1 - smooth(405, 440, u)) * (1 - smooth(600, 680, a)) * Math.max(smooth(TOWN_Z + 26, TOWN_Z + 40, a), smooth(118, 132, u)) * (1 - this.gully(x, z));
  }
  ramped(z: number, index: number) { const p = (((z + index * 71 + 900) % 142) + 142) % 142; return 1 - smooth(9, 13, Math.abs(p - 71)); }
  gully(x: number, z: number) {
    if (x > -380 || z < -700 || z > -400) return 0;
    const axis = RAVINE.z + 14 * Math.sin(x / 70), w = lerp(16, 24, smooth(-700, -930, x));
    return (1 - smooth(w, w + 40, Math.abs(z - axis) + 6 * this.n.n(x / 24, z / 24))) * (1 - smooth(-560, -400, x));
  }
}
