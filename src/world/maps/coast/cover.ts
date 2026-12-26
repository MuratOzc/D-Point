import { clamp, lerp, smooth } from '../../terrain/grid.ts';
import { CROPS, type Cover, type FarCover } from '../../terrain/ground.ts';
import type { Plan } from '../../design/plan.ts';
import type { Terrain } from '../../terrain/relief.ts';
import { TAG } from './land.ts';
import { RUNWAY, TOWN_Z, VIADUCT, type Layout } from './layout.ts';

export interface Plot { x: number; z: number; hx: number; hz: number; yaw: number; }
const both = (p: readonly (readonly [number, number, number, number, number])[]): Plot[] => p.flatMap(([x, z, hx, hz, yaw]) => [{ x, z, hx, hz, yaw }, { x, z: -z, hx, hz, yaw: -yaw }]);
export const VINEYARDS: readonly Plot[] = [
  ...both([[640, 215, 34, 52, 0.12], [745, 330, 46, 58, 0.2], [566, 350, 38, 42, 0.1], [820, 180, 44, 62, -0.06], [790, 610, 52, 44, 0.3], [470, 560, 50, 36, 0.05], [950, 250, 40, 56, 0.1]]),
];
const sown: Readonly<Partial<Record<(typeof CROPS)[number], Parameters<typeof both>[0]>>> = {
  stubble: [[960, 720, 74, 62, 0.25], [430, 1160, 90, 62, 0.05], [-60, 1385, 76, 50, 0.02], [905, 555, 48, 40, 0.2], [905, 1335, 78, 60, 0.2], [1360, 260, 66, 58, 0.1]],
  wheat: [[1090, 560, 60, 70, 0.12], [-250, 1180, 84, 58, 0.08], [255, 1405, 92, 54, 0.1], [600, 1075, 56, 50, 0.02], [1085, 95, 58, 52, 0.05], [1190, 1300, 70, 60, 0.2]],
  lavender: [[300, 545, 62, 46, 0.1], [930, 1010, 56, 48, 0.2], [235, 1075, 52, 44, 0.12], [420, 720, 60, 38, 0.05], [-300, 1390, 74, 48, -0.05]],
  barley: [[-330, 560, 60, 40, 0.1], [610, 1395, 76, 58, -0.08], [-450, 1180, 54, 48, 0.12], [1375, 720, 58, 62, 0.15]],
  sunflower: [[-24, 1066, 58, 40, 0.06], [905, 1165, 60, 46, 0.12], [1230, 200, 46, 44, 0.08], [-560, 1395, 58, 50, 0.1]],
};
export const FIELDS: readonly (Plot & { crop: (typeof CROPS)[number] })[] = Object.entries(sown).flatMap(([crop, p]) => both(p).map((q) => ({ ...q, crop: crop as (typeof CROPS)[number] })));
export function inPlot(p: Plot, x: number, z: number): number {
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw), dx = x - p.x, dz = z - p.z;
  return Math.min(p.hx - Math.abs(dx * c - dz * s), p.hz - Math.abs(dx * s + dz * c));
}

export class Growth {
  private readonly L: Layout;
  private readonly plan: Plan;
  constructor(plan: Plan, L: Layout) {
    this.L = L;
    this.plan = plan;
  }
  wood(x: number, z: number, t: Terrain) {
    const L = this.L, n = L.n, a = Math.abs(z), d = L.natural(x, z);
    if (d < 14 || L.town(x, z) > 0 || L.quay(x, z) > -10) return 0;
    const wx = x + 22 * n.n(x / 70, z / 70), wz = z + 22 * n.n(x / 70 + 31, z / 70);
    const grove = z > 300 && z < 780 ? smooth(70, 92, d) * (1 - smooth(165, 215, d + 24 * n.n(x / 50, z / 50))) : 0;
    const crest = Math.max(0, 1 - Math.abs(Math.abs(wz) - 890) / 150) * smooth(-1050, -760, wx);
    const patch = n.fbm(wx / 300 + 5, wz / 300, 3) + 0.5 * smooth(1240, 1700, x) + 0.62 * smooth(0.2, 0.8, crest) + 0.25 * smooth(1300, 1700, a) - 0.05;
    let f = Math.max(grove, smooth(0.26, 0.44, patch));
    f *= 1 - smooth(0.4, 0.6, n.n(x / 90 + 60, z / 90 + 7));
    f = Math.max(f, 0.7 * smooth(0.35, 0.8, L.gully(x, z)) * smooth(40, 90, d));
    f = Math.max(f, 0.8 * smooth(1.5, 6, L.knoll(x, z)));
    if (f <= 0) return 0;
    f *= smooth(1, 1.4, this.plan.clearance(x, z)) * (1 - L.terraced(x, z)) * (1 - smooth(0.5, 0.75, t.slope(x, z, 6)));
    for (const p of VINEYARDS) if (Math.abs(x - p.x) < 100 && Math.abs(z - p.z) < 100) f *= smooth(4, -8, inPlot(p, x, z));
    for (const p of FIELDS) if (Math.abs(x - p.x) < 140 && Math.abs(z - p.z) < 140) f *= smooth(4, -8, inPlot(p, x, z));
    const e = Math.max(Math.abs(x), a);
    return e > 1900 ? lerp(f, this.woodFar(x, z, t.at(x, z), t.slope(x, z, 8)), smooth(1900, 2130, e)) : f;
  }
  woodFar(x: number, z: number, h: number, slope: number) {
    const n = this.L.n;
    if (h < 4) return 0;
    const f = smooth(0.02, 0.24, n.fbm(x / 800 + 5, z / 800, 3) + 0.3 * smooth(1700, 3600, x) - 0.06) * (1 - smooth(560, 860, h + 130 * n.n(x / 260, z / 260))) * (1 - smooth(0.8, 1.2, slope));
    return f * (Math.abs(x - RUNWAY.x) < 520 ? Math.max(smooth(270, 340, Math.abs(x - RUNWAY.x)), smooth(1150, 1350, Math.abs(Math.abs(z) - RUNWAY.z))) : 1);
  }
  private row = { z: NaN, vines: [] as readonly Plot[], fields: [] as readonly (typeof FIELDS)[number][], camps: [] as readonly { x: number; z: number }[] };
  private beside(z: number) {
    if (z !== this.row.z) this.row = { z, vines: VINEYARDS.filter((p) => Math.abs(z - p.z) <= 90), fields: FIELDS.filter((p) => Math.abs(z - p.z) <= 130), camps: (['blue', 'red'] as const).flatMap((t) => this.plan.spawns[t].ground.filter((s) => Math.abs(z - s.z) < 80)) };
    return this.row;
  }
  cover(c: Cover) {
    const { x, z, n1, n3 } = c, L = this.L, d = c.shore, beach = L.beach(z);
    c.wet = beach > 0.3 && d < 16 ? 1 - smooth(2, 16, d + 3 * n3) : 0;
    c.mud = 0;
    c.dry = clamp(0.62 + 0.35 * c.n2 + 0.3 * n1 - 0.25 * c.wood, 0, 1);
    if (c.tag === TAG.quay || L.quay(x, z) > -3) {
      c.pave = x > -650 && x < -500 ? 1 : 0; c.dirt = c.gravel = c.dry = c.rock = c.litter = 0; c.grass = 0; c.wet = 0;
      return;
    }
    if (Math.abs(x - VIADUCT.x) < 5.4 && Math.abs(Math.abs(z - VIADUCT.z) - VIADUCT.length / 2) < 11) { c.pave = 1; c.dirt = c.gravel = c.dry = c.rock = c.litter = c.grass = 0; return; }
    if (d < 130) {
      const cliff = smooth(4, 14, L.cliff(z)) * (1 - beach);
      c.sand = beach * (1 - smooth(52, 84, d + 14 * n1 + 6 * n3));
      if (d < 0) c.sand = Math.max(c.sand, beach, smooth(0.1, 0.5, n1) * smooth(-10, -40, d));
      c.gravel = Math.max(c.gravel, (1 - beach) * (1 - smooth(4, 20, d)) * (1 - 0.6 * cliff));
      c.rock = Math.max(c.rock, cliff * (1 - smooth(6, 24, d + 10 * n3)) * 0.9);
      if (d > 30) c.dirt = Math.max(c.dirt, 0.4 * beach * smooth(30, 60, d));
    }
    const knoll = L.knoll(x, z);
    if (knoll > 0) { c.sand *= 1 - smooth(0.5, 3, knoll + n3); c.rock = Math.max(c.rock, smooth(1, 4, knoll) * smooth(0.45, 0.8, c.slope + 0.15 * n3)); }
    if (c.tag === TAG.town) {
      const u = x + L.bend(z), piazza = u > -218 && u < -106 ? 1 - smooth(50, 58, Math.abs(z)) : 0;
      c.pave = Math.max(piazza, smooth(0.1, 0.35, n1 + 0.2));
      c.pave *= 1 - smooth(0.3, 0.5, c.slope);
      c.gravel = (1 - c.pave) * 0.5;
      c.dirt = 0.7 * (1 - c.pave);
      c.grass = Math.max(0, 0.3 - c.pave * 0.3 + 0.2 * n3);
      return;
    }
    if (c.tag === TAG.abbey) {
      c.pave = 1 - smooth(34, 46, Math.max(Math.abs(x - 540), Math.abs(z) * 1.25) + 6 * n1);
      c.gravel = Math.max(c.gravel, 0.8 * (1 - c.pave) * (1 - smooth(48, 74, Math.hypot(x - 540, z) + 10 * n1)));
    }
    if (c.tag === TAG.terrace) {
      c.dirt = Math.max(c.dirt, 0.42 + 0.4 * n1 + 0.22 * n3);
      c.dry = clamp(0.55 + 0.4 * n1, 0, 1);
      c.rock = 0;
    }
    const { vines, fields, camps } = this.beside(z);
    for (const p of vines) {
      if (Math.abs(x - p.x) > 90) continue;
      const k = smooth(-1, 2, inPlot(p, x, z));
      if (k > 0) { c.dirt = Math.max(c.dirt, 0.92 * k); c.dry *= 1 - k; c.grass = 0.12; }
    }
    for (const p of fields) {
      if (Math.abs(x - p.x) > 130) continue;
      const k = smooth(-1, 2, inPlot(p, x, z) + n3) * (1 - smooth(0.2, 0.3, c.slope));
      if (k > 0.05) { c.crop = Math.max(c.crop, k); c.kind = CROPS.indexOf(p.crop); }
    }
    for (const s of camps) if (Math.abs(x - s.x) < 80) c.dirt = Math.max(c.dirt, (1 - smooth(18, 52, Math.hypot(x - s.x, z - s.z) + 16 * n1 + 8 * n3)) * 0.9);
    if (Math.abs(z) < TOWN_Z + 60 && x > -640 && x < 140) c.dirt = Math.max(c.dirt, 0.35 + 0.3 * n1);
  }
  coverFar(c: FarCover) { c.dry = clamp(c.dry + 0.22, 0, 1); }
  rows(x: number, z: number) {
    for (const p of FIELDS) if (inPlot(p, x, z) > -4) return p.yaw + Math.PI / 2;
    return -this.plan.fieldAngle;
  }
}
