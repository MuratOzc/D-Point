import type { Team } from '../../../core/types/ids.ts';
import { clamp, local, smooth, type Pt } from '../../terrain/grid.ts';
import type { Plan, Road, RoadKind, Runway, Spawns } from '../../design/plan.ts';

export const TAG = { rubble: 1, coal: 2, slag: 3, crater: 4, bed: 5, dug: 6, lawn: 7, court: 8 } as const;
export const WATER = 0, QUAY = 4.8, BED = -0.75, DECK = 5.7;
export const STRIP = { z: 4300, length: 1300, width: 40, y: 22 };
export const STATION = { x: 440, z: 10 }, WORKS = { x: -425, z: 5 }, SQUARE = { x: 25, z: -10 };
export const PARK = { x: 214, z: 212 };

const STEP = 4, REACH = 16800;
export class Canal {
  private readonly px = new Float64Array((2 * REACH) / STEP + 2);
  constructor() {
    for (let i = 0; i < this.px.length; i++) {
      const z = i * STEP - REACH, m = Math.abs(z), far = smooth(700, 2600, m);
      this.px[i] = -186 + 20 * Math.sin(z / 175 + 0.7) + far * (420 * Math.sin(z / 1500 + 0.4) + 160 * Math.sin(z / 610)) - 330 * smooth(2300, 3500, m) * (1 - smooth(5400, 7200, m));
    }
  }
  x(z: number) {
    const f = clamp((z + REACH) / STEP, 0, this.px.length - 1.001), i = f | 0, u = f - i;
    return this.px[i] * (1 - u) + this.px[i + 1] * u;
  }
  slope(z: number) { return (this.x(z + 4) - this.x(z - 4)) / 8; }
  half(z: number) { return 12 + 38 * smooth(720, 1000, Math.abs(z)); }
  off(x: number, z: number) {
    const dx = x - this.x(z), s = this.slope(z);
    if (Math.abs(dx) > 200) return dx / Math.hypot(1, s);
    const z1 = z + (dx * s) / (1 + s * s), e = Math.hypot(x - this.x(z1), z - z1);
    return dx < 0 ? -e : e;
  }
  beside(z: number, d: number): Pt {
    const s = this.slope(z), l = Math.hypot(1, s);
    return { x: this.x(z) + d / l, z: z - (d * s) / l };
  }
  walled(za: number, zb: number, s: 1 | -1, height: (x: number, z: number) => number) {
    const p = this.beside((za + zb) / 2, s * (this.half(za) + 2.5));
    return this.half(za) <= 13 && Math.abs(height(p.x, p.z) - QUAY) <= 0.45;
  }
}
export const riverOf = (canal: Canal) => (x: number, z: number): number => Math.abs(canal.off(x, z)) - canal.half(z);
export const COPING = { step: 3, front: -0.2, back: 2.9, top: QUAY + 0.34 };

export type Streets = Record<
  | 'alleeS' | 'alleeN' | 'bahnW' | 'bahnE' | 'huetten' | 'ring' | 'crossS' | 'crossN' | 'farS' | 'farN' | 'buch' | 'parkN' | 'parkE'
  | 'quayE' | 'quayW' | 'gerber' | 'gerberN' | 'post' | 'mill' | 'garden' | 'dock' | 'dockN' | 'works' | 'worksN', Road>;
export interface Heap { x: number; z: number; yaw: number; hx: number; hz: number; h: number; kind: 'coal' | 'slag'; }
export interface Ramp { pts: Pt[]; road: Road; through: boolean; }

export class Layout {
  readonly canal = new Canal();
  readonly streets: Streets;
  readonly ramps: Ramp[] = [];
  readonly flanks: Road[];
  readonly tracks: Road[];
  readonly heaps: Heap[];
  readonly yards: Pt[];
  constructor(plan: Plan) {
    const { canal } = this, P = (x: number, z: number): Pt => ({ x, z });
    plan.zones.push(
      { id: 'A', x: WORKS.x, z: WORKS.z, radius: 45, label: 'Ironworks' },
      { id: 'B', x: SQUARE.x, z: SQUARE.z, radius: 45, label: 'Tram Square' },
      { id: 'D', x: STATION.x, z: STATION.z, radius: 45, label: 'Central Station' },
    );
    const ground = (s: 1 | -1): Spawns['blue']['ground'] => (s > 0 ? [P(-402, 600), P(8, 606), P(428, 600)] : [P(-388, -600), P(42, -606), P(432, -600)]).map((p) => ({ ...p, yaw: s > 0 ? Math.PI : 0 }));
    const side = (s: 1 | -1): Spawns['blue'] => ({ ground: ground(s), air: { x: 0, z: s * 5200, alt: 1400, yaw: s > 0 ? Math.PI : 0 }, airfield: { x: 0, z: s * STRIP.z, yaw: s > 0 ? Math.PI : 0, length: STRIP.length } });
    plan.spawns = { blue: side(1), red: side(-1) };
    this.yards = [...plan.spawns.blue.ground, ...plan.spawns.red.ground];
    for (const s of [1, -1] as const) plan.runways.push({ x: 0, z: s * STRIP.z, yaw: s > 0 ? Math.PI : 0, length: STRIP.length, width: STRIP.width, y: STRIP.y, apron: 90 } satisfies Runway);
    for (const t of ['blue', 'red'] as Team[]) for (const p of plan.spawns[t].ground) plan.clearings.push({ x: p.x, z: p.z, r: 45 });

    const road = (kind: RoadKind, width: number, pts: Pt[], extra: Parameters<Plan['road']>[3] = {}): Road => plan.road(kind, width, pts, extra);
    const town = { kerb: true } as const;
    const over = (z: number, width: number, west: Pt[], east: Pt[], variant: number, extra: Parameters<Plan['road']>[3] = {}): Road => {
      const s = canal.slope(z), l = Math.hypot(1, s), n = { x: 1 / l, z: -s / l }, c = P(canal.x(z), z), L = 2 * canal.half(z) + 14, at = (d: number): Pt => P(c.x + n.x * d, c.z + n.z * d);
      const span = plan.span({ x: c.x, z: c.z, yaw: Math.atan2(-n.z, n.x), length: L, width: width + 3, deckY: DECK, piece: 99, variant });
      return road('street', width, [...west, at(-L / 2 - 9), at(-L / 2), at(L / 2), at(L / 2 + 9), ...east], { ...town, over: [span], ...extra });
    };

    const bahnW = over(-10, 10, [P(-385, 14), P(-325, 10), P(-262, 0)], [P(-82, -24), P(-20, -14), P(SQUARE.x, SQUARE.z)], 0, { rails: true });
    const alleeS = road('street', 13, [P(8, 566), P(4, 482), P(40, 372), P(26, 262), P(54, 138), P(34, 44), P(SQUARE.x, SQUARE.z)], { ...town, rails: true });
    const alleeN = road('street', 13, [P(SQUARE.x, SQUARE.z), P(28, -62), P(-8, -152), P(20, -258), P(70, -362), P(46, -478), P(42, -566)], { ...town, rails: true });
    const bahnE = road('street', 11, [P(SQUARE.x, SQUARE.z), P(112, 6), P(192, -14), P(268, -2), P(336, 10)], { ...town, rails: true });
    const huetten = road('street', 8.5, [P(-402, 560), P(-352, 458), P(-318, 334), P(-342, 196), P(-326, 92), P(-325, 10), P(-316, -92), P(-334, -204), P(-308, -322), P(-352, -440), P(-388, -560)], town);
    const ring = road('street', 10, [P(428, 560), P(348, 466), P(318, 352), P(340, 222), P(332, 112), P(336, 10), P(334, -102), P(352, -216), P(322, -332), P(356, -452), P(432, -560)], town);
    const crossS = over(306, 8.5, [P(-318, 334)], [P(-110, 292), P(26, 262), P(170, 304), P(318, 352)], 1);
    const crossN = over(-238, 8.5, [P(-334, -204)], [P(-112, -252), P(20, -258), P(150, -232), P(248, -254), P(352, -216)], 1);
    const farS = over(476, 8, [P(-352, 458)], [P(-104, 490), P(4, 482), P(156, 452), P(348, 466)], 2);
    const farN = over(-428, 8, [P(-352, -440)], [P(-104, -424), P(57, -420), P(194, -444), P(356, -452)], 2);
    this.streets = {
      alleeS, alleeN, bahnW, bahnE, huetten, ring, crossS, crossN, farS, farN,
      buch: road('street', 6.5, [P(28, -62), P(92, -96), P(130, -146), P(196, -176), P(248, -254)], town),
      parkN: road('street', 7.5, [P(34, 44), P(98, 78), P(170, 126), P(256, 132), P(332, 112)], town),
      parkE: road('street', 7, [P(170, 126), P(134, 200), P(170, 304)], town),
      quayE: road('street', 7, [476, 440, 400, 350, 306, 250, 190, 130, 60, -10, -80, -150, -238, -300, -360, -428].map((z) => canal.beside(z, 27.5)), town),
      quayW: road('street', 7, [476, 400, 350, 306, 250, 190, 130, 60, -10, -80, -150, -238, -320, -428].map((z) => canal.beside(z, -27.5)), town),
      gerber: road('street', 7, [P(-104, 490), P(-58, 396), P(-110, 292), P(-58, 190), P(-74, 84), P(-82, -24)], town),
      gerberN: road('street', 7, [P(-82, -24), P(-66, -128), P(-112, -252), P(-60, -330), P(-104, -424)], town),
      post: road('street', 7, [P(192, -14), P(218, -92), P(196, -176)], town),
      mill: road('street', 7, [P(156, 452), P(190, 384), P(170, 304)], town),
      garden: road('street', 7, [P(194, -444), P(176, -342), P(150, -232)], town),
      dock: road('street', 6.5, [P(-318, 334), P(-262, 398), P(-270, 466)], town),
      dockN: road('street', 6.5, [P(-334, -204), P(-256, -312), P(-262, -434)], town),
      works: road('concrete', 7, [P(-325, 10), P(-376, 6), P(-440, 4), P(-508, 40), P(-560, 34)]),
      worksN: road('concrete', 7, [P(-440, 4), P(-456, -14), P(-468, -17), P(-500, -7), P(-528, -6), P(-561, -10)]),
    };
    this.flanks = [
      road('gravel', 6.5, [P(-402, 560), P(-508, 478), P(-584, 352), P(-566, 190), P(-560, 34), P(-574, -150), P(-586, -330), P(-506, -470), P(-388, -560)]),
      road('gravel', 7, [P(428, 560), P(530, 486), P(590, 340), P(584, 170), P(592, 10), P(586, -160), P(594, -340), P(528, -486), P(432, -560)]),
      road('gravel', 6.4, [P(560, 398), P(462, 262), P(446, 130), P(442, 10), P(446, -112), P(460, -250), P(562, -404)]),
    ];
    const rail = (...pts: Pt[]): Road => road('rail', 4.2, pts);
    this.tracks = [
      ...[429, 436.5, 451.5].map((x, k) => rail(P(x + 38 + k * 9, 448 - k * 9), P(x + 28 + k * 7, 330), P(x + 6 + k, 120), P(x, 62), P(x, -42), P(x + 6 + k, -100), P(x + 28 + k * 7, -330), P(x + 38 + k * 9, -444 + k * 9))),
      ...([[476, -236, 214], [482.5, -250, 236], [496, -262, 258], [502.5, -248, 240]] as const).map(([x, z0, z1]) => rail(P(x, z0), P(x, (z0 + z1) / 2), P(x, z1))),
      rail(P(-541, -350), P(-545, -160), P(-536, 10), P(-540, 180), P(-556, 330)), rail(P(-536, 10), P(-500, 26), P(-455, 25), P(-402, 24)),
    ];
    this.heaps = [
      { x: 452, z: 492, yaw: 0.12, hx: 40, hz: 11, h: 6, kind: 'coal' }, { x: 458, z: -486, yaw: -0.1, hx: 42, hz: 11, h: 6, kind: 'coal' },
      { x: -428, z: 470, yaw: -0.15, hx: 38, hz: 12, h: 6.5, kind: 'slag' }, { x: -420, z: -474, yaw: 0.15, hx: 38, hz: 12, h: 6.5, kind: 'slag' },
      { x: -500, z: 236, yaw: 0.3, hx: 26, hz: 34, h: 9, kind: 'slag' }, { x: -506, z: -206, yaw: -0.2, hx: 22, hz: 38, h: 8, kind: 'slag' },
      { x: 540, z: -262, yaw: 0.1, hx: 14, hz: 30, h: 4.5, kind: 'coal' }, { x: 536, z: 262, yaw: 0, hx: 14, hz: 28, h: 4.5, kind: 'coal' },
    ];
    for (const z0 of [92, -188]) {
      const h = 12, a = h - 5, pts = [canal.beside(z0 - 26, h + 15.5), canal.beside(z0 - 14, h + 9), canal.beside(z0 - 2, h - 1), canal.beside(z0 + 10, a), canal.beside(z0 + 48, a), canal.beside(z0 + 70, -a), canal.beside(z0 + 108, -a), canal.beside(z0 + 120, -(h - 1)), canal.beside(z0 + 132, -(h + 9)), canal.beside(z0 + 144, -(h + 15.5))];
      const r = road('street', 6, pts);
      this.ramps.push({ pts: r.pts, road: r, through: true });
    }
    for (const [z0, e] of [[345, 1], [-395, 1], [510, -1], [-500, -1]] as const) {
      const r = road('street', 6, ([[-26, 27.5], [-14, 21], [-2, 11], [10, 7], [48, 7]] as const).map(([dz, d]) => canal.beside(z0 + dz, e * d)));
      this.ramps.push({ pts: r.pts, road: r, through: false });
    }
  }
  town(x: number, z: number) { return 1 - smooth(650, 760, Math.max(Math.abs(x), Math.abs(z))); }
}
export { local };
