import type { Fields } from '../../terrain/fields.ts';
import { HEDGED, TRACKED, type Farm } from '../../terrain/farm.ts';
import { clamp, len, lerp, smooth } from '../../terrain/grid.ts';
import { CROPS, FALLOW, turf, type Cover, type FarCover } from '../../terrain/ground.ts';
import { Noise } from '../../terrain/noise.ts';
import { PAVEMENT, ROAD_KERB, type Plan } from '../../design/plan.ts';
import type { Terrain } from '../../terrain/relief.ts';
import { DUG, GARDEN, GREEN, ORCHARD, SHELLED, SQUARE, VINES, YARD } from './land.ts';
import type { Layout } from './layout.ts';

const rowed = (id: number, turned: boolean) => { const step = id > 0.85 ? -1 : 1; let b = Math.floor(id * 255); while ((((b / 255) * 7.31) % 1 > 0.5) !== turned) b += step; return (b + 0.5) / 255; };

export class Growth {
  readonly fields: Fields;
  readonly farm: Farm;
  private readonly L: Layout;
  private readonly plan: Plan;
  private readonly noise: Noise;
  constructor(plan: Plan, L: Layout, farm: Farm) {
    this.L = L;
    this.plan = plan;
    this.fields = farm.fields;
    this.farm = farm;
    this.noise = new Noise(plan.seed * 53 + 29);
  }
  wood(x: number, z: number, t: Terrain) {
    const no = this.noise, a = Math.abs(x), wx = x + 26 * no.n(x / 70, z / 70), wz = z + 26 * no.n(x / 70 + 31, z / 70);
    let f = smooth(0.42, 0.62, this.L.wood(wx, wz) + 0.16 * no.n(x / 46, z / 46));
    const wild = no.fbm(x / 420 + 5, z / 420, 3) + 0.8 * smooth(1620, 2100, a) - 0.42 * (1 - smooth(1300, 1700, Math.max(a, Math.abs(z) * 0.85)));
    f = Math.max(f, smooth(0.3, 0.46, wild));
    f *= 1 - smooth(0.42, 0.62, no.n(x / 95 + 60, z / 95 + 7));
    if (f > 0) f *= smooth(1, 1.35, this.plan.clearance(x, z)) * smooth(13, 26, this.L.river.dist(x, z) - this.L.river.half(z));
    if (f > 0) f *= (1 - smooth(0.5, 0.75, t.slope(x, z, 6))) * smooth(9, 15, this.L.power.dist(x, z));
    const e = Math.max(a, Math.abs(z));
    return e > 1880 ? lerp(f, this.woodFar(x, z, t.at(x, z), t.slope(x, z, 8)), smooth(1880, 2130, e)) : f;
  }
  woodFar(x: number, z: number, h: number, slope: number) {
    const az = Math.abs(z), ax = Math.abs(x), no = this.noise;
    const wild = no.fbm(x / 900 + 5, z / 900, 3) + 0.46 * smooth(1900, 3600, ax) + 0.34 * smooth(6400, 7600, az) - 0.2;
    const e = Math.max(ax, az), near = e < 2010 ? 0 : smooth(2010, 2090, e) * (1 - smooth(5200, 6600, e)), rim = smooth(1620, 2100, ax) * (1 - smooth(1990, 2500, ax + 520 * no.n(x / 640 + 3, z / 640)));
    const strewn = near > 0 && slope < 0.8 ? near * smooth(0.3, 0.46, no.fbm(x / 420 + 5, z / 420, 3) + 0.8 * rim) * (1 - smooth(0.42, 0.62, no.n(x / 95 + 60, z / 95 + 7))) * smooth(45, 80, this.L.river.dist(x, z)) * (ax < 480 && Math.abs(az - 5200) < 1500 ? Math.max(smooth(270, 330, ax), smooth(1250, 1400, Math.abs(az - 5200))) : 1) : 0;
    const copse = e > 2300 && e < 5600 && slope < 0.3 && this.L.river.dist(x, z) > 60 && (ax > 480 || Math.abs(az - 5200) > 1500) ? this.farm.at(x, z) : null, stand = Math.max(strewn, copse?.copse ? 0.9 * smooth(2, 9, copse.edge) : 0);
    if (wild <= 0.04 || slope >= 1.2) return stand;
    let f = smooth(0.04, 0.26, wild) * (1 - smooth(640, 900, h + 130 * no.n(x / 260, z / 260))) * (1 - smooth(0.8, 1.2, slope));
    if (f > 0 && ax < 480 && Math.abs(az - 5200) < 1500) f *= Math.max(smooth(270, 330, ax), smooth(1250, 1400, Math.abs(az - 5200)));
    return Math.max(stand, f > 0 ? f * smooth(45, 80, this.L.river.dist(x, z)) : 0);
  }
  hedgerows(put: (x: number, z: number, kind: number, scale: number) => void) {
    const H = (a: number, b: number, k: number) => this.fields.hash(a, b, k), stand = (p: { x: number; z: number }, a: number, b: number) => {
      const r = H(a, b, 23);
      if (Math.max(Math.abs(p.x), Math.abs(p.z)) < 5400 && Math.abs(p.x) < 3300 && (Math.abs(p.x) > 260 || Math.abs(Math.abs(p.z) - 5200) > 1200) && this.L.river.dist(p.x, p.z) > 40) put(p.x, p.z, r < 0.7 ? 2 : r < 0.82 ? 3 : 0, 0.65 + 0.5 * H(a, b, 24));
    };
    this.farm.parcels(5600, ({ row, col, u, v, w, h, point }) => {
      for (let d = 13; d < w; d += 26) if (H(row, 3, 17) >= TRACKED && H(row, Math.floor((u + d) / 240), 7) < HEDGED && H(row, col * 40 + d, 21) < 0.5) stand(point(u + d + 12 * H(row, d, 22), v), row, col * 40 + d);
      if (H(row, col, 9) < HEDGED) for (let d = 13; d < h; d += 26) if (H(row * 40 + d, col, 21) < 0.5) stand(point(u, v + d), row * 40 + d, col);
    });
  }
  farmed(x: number, z: number, slope: number, wood: number) {
    const az = Math.abs(z), ax = Math.abs(x);
    if (wood > 0.3 || ax > 1640 || az > 1900 || slope > 0.2) return 0;
    return (1 - smooth(0.11, 0.2, slope)) * (1 - smooth(0.02, 0.25, wood)) * (1 - smooth(1500, 1640, ax)) * (1 - smooth(1720, 1900, az)) * smooth(22, 40, this.L.river.dist(x, z) - this.L.river.half(z)) * smooth(1, 1.12, this.plan.clearance(x, z));
  }
  open(x: number, z: number) { return this.noise.fbm(x / 1500 + 31, z / 1500 + 8, 3) + 1.6 * (1 - smooth(2200, 3100, Math.max(Math.abs(x), Math.abs(z)))); }
  tilled(x: number, z: number, slope: number, wood: number) {
    const far = this.farmed(x, z, slope, wood);
    if (far >= 1 || wood > 0.3 || slope > 0.2) return far;
    return Math.max(far, (1 - smooth(0.11, 0.2, slope)) * (1 - smooth(0.02, 0.25, wood)) * smooth(22, 40, this.L.river.dist(x, z) - this.L.river.half(z)) * smooth(1, 1.12, this.plan.clearance(x, z)));
  }
  private row = { z: NaN, camps: [] as readonly { x: number; z: number }[] };
  cover(c: Cover) {
    const { x, z, n1, n3 } = c, L = this.L, farm = this.tilled(x, z, c.slope, c.wood);
    if (farm > 0) {
      const f = this.farm.at(x, z), k = smooth(0.35, 0.6, farm + 0.12 * n3) * smooth(1.2, 3.5, f.edge);
      c.tint = f.kind === 2 || f.kind === 3 ? rowed(f.id, f.turned) : lerp(c.tint, f.id, farm);
      if (f.kind === 1) c.dry = lerp(c.dry, 0.95, k);
      else if (f.kind === 0) c.dry = lerp(c.dry, 0.1, k * 0.8);
      else if (f.kind === 2) {
        const old = this.fields.at(x, z), before = old.kind === 2 ? smooth(0.35, 0.6, this.farmed(x, z, c.slope, c.wood) + 0.12 * n3) * smooth(1.2, 3.5, old.edge) : 0;
        if (before > 0.47) c.plough = before;
        else { c.plough = k; c.kind = FALLOW; }
      }
      else if (f.kind === 3) {
        c.crop = k;
        c.kind = CROPS.indexOf(f.id < 0.3 ? 'wheat' : f.id < 0.48 ? 'stubble' : f.id < 0.62 ? 'barley' : f.id < 0.76 ? 'beet' : f.id < 0.9 ? 'maize' : 'sunflower');
      }
      if (f.edge < 3) c.dry = Math.max(c.dry, 0.6 * farm);
    }
    if (c.shore < 26) for (const f of L.fords) c.gravel = Math.max(c.gravel, 1 - smooth(8, 17, len((x - L.river.x(f.z)) * 0.3, z - f.z) + 3 * n3));
    if (c.cls & ROAD_KERB && c.edge < PAVEMENT + 0.6) c.grass = 0;
    const dt = len(x - L.town.x, z - L.town.z), dm = len(x + 706, z);
    if (dt < 260) {
      c.gravel = Math.max(c.gravel, (1 - smooth(50, 130, dt + 42 * n1 + 24 * n3)) * 0.6);
      c.dirt = Math.max(c.dirt, (1 - smooth(110, 185, dt + 40 * n1)) * (0.3 + 0.35 * n3) * (1 - 0.8 * turf(c)));
      c.crop = c.plough = 0;
    }
    if (dm < 120) c.dirt = Math.max(c.dirt, (1 - smooth(38, 72, dm + 22 * n1 + 8 * n3)) * (0.85 - 0.8 * turf(c)));
    if (c.tag === DUG) {
      const weeds = turf(c) * smooth(0.12, 0.3, n3 + 0.3 * n1);
      c.dirt = 1 - 0.75 * weeds;
      c.gravel = clamp(0.62 - 0.9 * n1 + 0.35 * n3, 0.15, 1) * (1 - 0.9 * weeds);
      c.rock = Math.max(c.rock, smooth(0.4, 0.8, c.slope));
      c.plough = c.crop = 0;
    } else if (c.tag) this.used(c);
    if (z !== this.row.z) this.row = { z, camps: [...this.plan.spawns.blue.ground, ...this.plan.spawns.red.ground].filter((s) => Math.abs(z - s.z) < 80) };
    for (const s of this.row.camps) {
      if (Math.abs(x - s.x) < 80) c.dirt = Math.max(c.dirt, (1 - smooth(10, 38, len(x - s.x, z - s.z) + 16 * n1 + 8 * n3)) * (0.9 - 0.85 * turf(c)));
    }
  }
  private used(c: Cover) {
    const { n1, n3, tag } = c;
    if (tag !== SHELLED) c.crop = c.plough = 0;
    if (tag === SQUARE) { c.pave = 1; c.gravel = c.dirt = 0; }
    else if (tag === YARD) { const worn = 1 - turf(c); c.dirt = Math.max(c.dirt, (0.8 + 0.3 * n3) * worn); c.gravel = clamp(0.3 - 0.7 * n1, 0, 0.6) * worn; c.dry = Math.min(c.dry, 0.35); c.grass = 0.6 * (1 - worn); }
    else if (tag === GARDEN) { c.kind = c.gravel = 0; c.plough = smooth(-0.15, 0.25, n3) * 0.9; c.dirt = 0.25; c.dry = 0.1; }
    else if (tag === GREEN) { c.gravel = c.dirt = 0; c.dry = 0.12; }
    else if (tag === SHELLED) { c.dirt = 0.9; c.mud = Math.max(c.mud, smooth(0, 0.5, n3) * 0.4); c.crop *= 0.2; }
    else if (tag === ORCHARD) { c.dry = 0.2 + 0.2 * n1; c.litter = Math.max(0, 0.2 * n3); }
    else if (tag === VINES) { c.dirt = 0.62 + 0.25 * n3; c.dry = 0.5; }
  }
  coverFar(c: FarCover) {
    const flat = 1 - smooth(0.1, 0.2, c.slope);
    if (flat > 0) c.tint = clamp(lerp(0.5, this.farm.at(c.x, c.z).id, flat), 0, 1);
  }
}
