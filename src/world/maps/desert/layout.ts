import type { Team } from '../../../core/types/ids.ts';
import { clamp, local, nearestTo, smooth, spline, type Pt } from '../../terrain/grid.ts';
import { Path } from '../../design/path.ts';
import type { Plan, Road, RoadKind, Runway } from '../../design/plan.ts';

export const RUNWAY = { x: 420, z: 5100, length: 1700, width: 46, y: 21 };
export const TOWN = { x: 0, z: 0, a: 0.2, y: 25.5 };
export const GRAVES = { x: -238, z: -112, yaw: 0.5, hx: 29, hz: 27 };
export const POOLS = [{ x: -786, z: 176, rx: 15, rz: 40 }, { x: -779, z: 292, rx: 12, rz: 27 }, { x: -800, z: 72, rx: 9, rz: 19 }] as const;
export const PLANT = { x: 720, z: -230, a: 0.12, y: 15.5 };
export const MESA = { x: -1480, z: 470 };
export const STAR = { x: 1480, z: -470 };
export const SHEAR = 0.32;
export const side = (x: number, z: number): number => z + SHEAR * x;

export interface Blob { x: number; z: number; rx: number; rz: number; a: number; k: number; }
const both = (list: readonly Blob[]) => list.flatMap((b) => [b, { ...b, x: -b.x, z: -b.z }]);
const blob = (x: number, z: number, rx: number, rz: number, k = 1, a = 0): Blob => ({ x, z, rx, rz, a, k });

export function poolAt(x: number, z: number): number {
  if (x < -900 || x > -660 || z < -60 || z > 420) return 200;
  let m = 200;
  for (const p of POOLS) { const u = (x - p.x) / p.rx, v = (z - p.z) / p.rz, r = Math.hypot(u, v); m = Math.min(m, (r - 1) * Math.min(p.rx, p.rz) * (r > 1 ? 1.15 : 1)); }
  return clamp(m, -30, 200);
}

export class Layout {
  readonly wadi: Path;
  readonly channel: Path;
  readonly wadiPts: Pt[];
  readonly foggara: Pt[][];
  readonly sand: Blob[];
  readonly rises: { pts: Pt[]; path: Path; h: number; w: number }[] = [];
  readonly highway: Road;
  readonly caravan: Road;
  readonly refinery: Road;
  readonly trails: readonly Road[];
  readonly pistes: Road[] = [];
  readonly wells: Pt[];
  constructor(plan: Plan) {
    const rng = plan.rng, j = (a: number) => rng.range(-a, a), P = (x: number, z: number, a = 9): Pt => ({ x: x + j(a), z: z + j(a) });
    const A: Pt = { x: -712, z: 230 }, D: Pt = { x: PLANT.x, z: PLANT.z };
    plan.zones.push({ id: 'A', x: A.x, z: A.z, radius: 55, label: 'Oasis' }, { id: 'B', x: 6, z: 2, radius: 48, label: 'Old Town' }, { id: 'D', x: D.x, z: D.z, radius: 55, label: 'Refinery' });
    const blue: [Pt, Pt, Pt] = [{ x: -560, z: 1330 }, { x: 110, z: 1200 }, { x: 890, z: 905 }], red = blue.map((p) => ({ x: -p.x, z: -p.z })).reverse() as [Pt, Pt, Pt];
    this.wadiPts = spline([{ x: -1240, z: -3400 }, { x: -1150, z: -2500 }, { x: -1190, z: -1800 }, P(-1130, -1250), P(-1085, -880), P(-1010, -560), P(-880, -300), P(-815, -60), { x: -800, z: 72 }, { x: -786, z: 176 }, { x: -779, z: 292 }, P(-820, 470), P(-915, 700), P(-905, 960), P(-800, 1240), P(-850, 1620), { x: -980, z: 2100 }, { x: -900, z: 2700 }, { x: -1100, z: 3400 }], 12);
    this.wadi = new Path(this.wadiPts, 260);
    this.channel = new Path(this.wadiPts, 132);
    const road = (kind: RoadKind, width: number, pts: Pt[], extra: Partial<Road> = {}): Road => plan.road(kind, width, pts, extra), turn = (p: Pt[]): Pt[] => p.map((q) => ({ x: -q.x, z: -q.z })).reverse();

    const south = [P(214, 330), P(236, 480), P(228, 640), P(168, 850), P(120, 1020), blue[1]], north = turn(south);
    this.highway = road('main', 8, [{ x: -205, z: -2170 }, { x: -170, z: -1560 }, ...north, P(100, -430), P(172, -260, 4), P(206, -95, 3), { x: 220, z: 60 }, P(212, 190, 4), ...south, { x: 170, z: 1560 }, { x: 205, z: 2170 }], { lines: true });
    const T = (u: number, v: number): Pt => this.townPt(u, v);
    const hw = (x: number, z: number) => nearestTo(this.highway.pts, x, z);
    for (const s of [1, -1]) {
      const from = hw(232 * s, 560 * s);
      road('dirt', 7, [from, P(122 * s, 424 * s), P(52 * s, 272 * s), T(12 * s, 162 * s), T(8 * s, 116 * s)]);
    }
    road('dirt', 7, [T(150, 0), T(180, 1), hw(219, -10)]);
    this.refinery = road('concrete', 7.5, [hw(206, -95), P(320, -118, 5), P(440, -160, 5), P(556, -196, 3), { x: 640, z: -214 }, D, { x: 806, z: -246 }, P(900, -268, 4), P(1040, -330), P(1238, -360)]);
    this.caravan = road('dirt', 7, [T(-150, 2), T(-176, 4), P(-330, 62), P(-520, 152), P(-640, 208, 4), A]);
    road('sand', 6, [A, { x: -752, z: 236 }, { x: -783, z: 240 }, { x: -830, z: 244 }, P(-930, 268), P(-1080, 330), P(-1238, 360)]);

    const west = [blue[0], P(-610, 1130), P(-672, 930), P(-650, 700), P(-622, 500), P(-668, 340, 5), A], east = [blue[2], P(925, 720), P(872, 470), P(842, 220), P(806, 20), { x: 758, z: -112 }, D];
    this.pistes.push(road('sand', 6.5, west), road('dirt', 6.5, turn(west).reverse().map((p, i, l) => (i === l.length - 1 ? D : p))));
    this.pistes.push(road('dirt', 6.5, east), road('sand', 6.5, turn(east).reverse().map((p, i, l) => (i === l.length - 1 ? A : p))));
    const rim = [blue[0], P(-700, 1350), P(-815, 1262), P(-960, 1190), P(-1150, 1010), P(-1262, 760), { x: -1238, z: 360 }, P(-1275, 90), P(-1310, -210), P(-1260, -560), P(-1090, -850), P(-1000, -905), red[0]];
    this.pistes.push(road('sand', 5.5, rim), road('sand', 5.5, turn(rim)));
    for (const s of [1, -1]) {
      const at = (x: number, z: number, a?: number): Pt => { const p = P(x, z, a); return { x: p.x * s, z: p.z * s }; };
      road('sand', 5.5, [at(-622, 560, 3), at(-430, 566), at(-230, 505), at(-60, 430), at(100, 412, 4)]);
      road('sand', 5.5, [at(224, 400, 3), at(400, 380), at(600, 262), at(836, 200, 3)]);
      const sp = s > 0 ? blue : red;
      road('sand', 6, s > 0 ? [sp[0], P(-330, 1390), P(-90, 1300), sp[1], P(380, 1240), P(650, 1090), sp[2]] : [sp[0], P(-650, -1090), P(-380, -1240), sp[1], P(90, -1300), P(330, -1390), sp[2]]);
    }
    road('dirt', 6, [nearestTo(this.pistes[4].pts, -1262, 700), P(-1340, 730, 4), P(-1450, 726, 4), P(-1580, 700, 4), P(-1690, 610, 4), P(-1700, 480, 4), P(-1640, 392, 4)]);

    this.trails = plan.roads.filter((r) => r.kind === 'dirt' || r.kind === 'sand');
    const gate = (v: number) => local(GRAVES.x, GRAVES.z, GRAVES.yaw, 0, GRAVES.hz + v);
    road('dirt', 4, [nearestTo(this.caravan.pts, -213, 44), { x: -213, z: 8 }, { x: -216, z: -44 }, gate(12), gate(1)]);
    this.stopAtTarmac(plan);
    this.foggara = [spline([{ x: -1300, z: 505 }, P(-1130, 440), P(-980, 380), { x: -862, z: 330 }], 27), spline([{ x: -1330, z: -60 }, P(-1160, 10), P(-1000, 60), { x: -872, z: 120 }], 27), spline([{ x: -300, z: -330 }, P(-430, -190), P(-560, -20), { x: -640, z: 130 }], 27)];
    this.sand = [
      ...both([
        blob(520, 770, 270, 240, 0.8), blob(350, 1000, 210, 130, 0.62), blob(640, 1560, 560, 260, 1), blob(-270, 1010, 300, 130, 0.72), blob(-330, 1760, 520, 300, 0.9), blob(-430, 720, 210, 120, 0.5),
        blob(345, 90, 120, 360, 0.8, 0.12), blob(470, 330, 210, 150, 0.72), blob(60, 610, 150, 90, 0.42),
      ]),
      blob(1360, -430, 420, 1150, 1.05, -0.1), blob(1080, 260, 260, 420, 0.85), blob(1120, 1350, 500, 420, 1), blob(1040, -980, 330, 300, 0.85), blob(1500, -1500, 700, 520, 1.05),
      blob(1010, -40, 190, 230, 0.75), blob(430, -330, 150, 190, 0.8), blob(500, -30, 130, 110, 0.7), blob(980, -480, 180, 170, 0.8), blob(-1010, 1640, 260, 260, 0.55), blob(-1330, -1500, 420, 330, 0.7),
    ];
    for (const s of [1, -1]) {
      const rise = (h: number, w: number, ...p: [number, number][]) => {
        const pts = spline(p.map(([x, z]) => { const q = P(x, z, 12); return { x: q.x * s, z: q.z * s }; }), 24);
        this.rises.push({ pts, path: new Path(pts, 256), h, w });
      };
      rise(17, 96, [-470, 1150], [-380, 1075], [-190, 1030], [-20, 985], [60, 935]);
      rise(18, 92, [235, 960], [400, 930], [600, 840], [770, 745], [840, 640]);
      rise(15, 84, [-1080, 1090], [-1010, 1130], [-770, 1085], [-715, 1010]);
      rise(16, 88, [1010, 790], [1100, 640], [1230, 560], [1500, 480], [1800, 420]);
      rise(9, 70, [-500, 850], [-330, 690], [-170, 640]);
      rise(9, 74, [330, 560], [480, 520], [690, 430]);
    }
    const spawns = (t: Team, p: readonly Pt[]) => {
      const s = t === 'blue' ? 1 : -1, yaw = t === 'blue' ? Math.PI : 0;
      return { ground: p.map((q) => ({ x: q.x, z: q.z, yaw })), air: { x: 300 * s, z: 6000 * s, alt: 1500, yaw }, airfield: { x: RUNWAY.x * s, z: RUNWAY.z * s, yaw, length: RUNWAY.length } };
    };
    plan.spawns = { blue: spawns('blue', blue), red: spawns('red', red) };
    plan.runways.push(...[1, -1].map((s): Runway => ({ x: RUNWAY.x * s, z: RUNWAY.z * s, yaw: s > 0 ? Math.PI : 0, length: RUNWAY.length, width: RUNWAY.width, y: RUNWAY.y, apron: s > 0 ? -96 : 96 })));
    for (const p of [...blue, ...red]) plan.clearings.push({ x: p.x, z: p.z, r: 62 });
    plan.fieldAngle = 0.35;
    this.wells = [P(560, 690), P(640, 620), P(500, 610), P(-560, -690), P(-640, -610), P(960, -640), P(1050, -720), P(1010, -560), P(1120, 120)];
  }
  private stopAtTarmac(plan: Plan) {
    const hard = plan.roads.filter((r) => r.kind === 'main' || r.kind === 'concrete').map((r) => ({ path: new Path(r.pts, 80), w: r.width / 2 }));
    for (const r of this.trails) {
      const pieces: Pt[][] = [[]], clear = (x: number, z: number) => hard.every((h) => h.path.dist(x, z) > h.w + r.width / 2 - 0.6);
      let whole = true;
      r.pts.forEach((b, i) => {
        const a = r.pts[i - 1] ?? b, n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5));
        for (let k = 1; k <= n; k++) {
          const p = { x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n }, run = pieces[pieces.length - 1]!, ok = clear(p.x, p.z);
          if (ok && (k === n || !run.length)) run.push(p);
          else if (!ok) { whole = false; if (run.length) { if (k > 1) run.push({ x: a.x + ((b.x - a.x) * (k - 1)) / n, z: a.z + ((b.z - a.z) * (k - 1)) / n }); pieces.push([]); } }
        }
      });
      if (!whole) plan.roads.splice(plan.roads.indexOf(r), 1, ...pieces.filter((q) => q.length > 2).map((pts) => ({ ...r, pts })));
    }
  }
  townPt(u: number, v: number): Pt {
    const c = Math.cos(TOWN.a), s = Math.sin(TOWN.a);
    return { x: TOWN.x + u * c + v * s, z: TOWN.z - u * s + v * c };
  }
  townUV(x: number, z: number): [number, number] {
    const c = Math.cos(TOWN.a), s = Math.sin(TOWN.a), dx = x - TOWN.x, dz = z - TOWN.z;
    return [dx * c - dz * s, dx * s + dz * c];
  }
  bed(x: number, z: number) { return 15 + 4 * Math.sin(z / 170) + 30 * Math.exp(-(((z - 200) / 190) ** 2)) + 3 * Math.sin(x / 60); }
  sandAt(x: number, z: number) {
    let m = 0;
    for (const b of this.sand) {
      const c = Math.cos(b.a), s = Math.sin(b.a), dx = x - b.x, dz = z - b.z, u = (dx * c - dz * s) / b.rx, v = (dx * s + dz * c) / b.rz, d = u * u + v * v;
      if (d < 1) m = Math.max(m, b.k * smooth(0, 0.62, 1 - d));
    }
    return m;
  }
  hamada(x: number, z: number) { return x > -880 ? 0 : smooth(-1130, -1290, x + 0.1 * Math.abs(side(x, z))) * smooth(1900, 1500, Math.abs(side(x, z))); }
}
