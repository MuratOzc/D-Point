import { Quaternion, Vector3 } from 'three';
import { clamp, groupPose, type GroupPose } from '../../core/math.ts';
import type { ArmorMaterial, ArmorPlate, ModuleType, PartVolume } from '../../core/types/armour.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { centroid, polyNormal } from '../../content/blueprint.ts';

export type Vec = [number, number, number];
export type GroupIx = 0 | 1 | 2;
const GROUPS = ['hull', 'turret', 'gun'] as const;

export interface CPlate {
  src: ArmorPlate;
  index: number;
  gi: GroupIx;
  n: V3;
  c: V3;
  d: number;
  r2: number;
  edges: Float64Array;
  secondary: boolean;
  baseMm: number;
}
export interface CPart {
  kind: 'crew' | 'module';
  index: number;
  gi: GroupIx;
  id: string;
  name: string;
  type: ModuleType | 'crew';
  c: V3;
  h: V3;
  shape: NonNullable<PartVolume['shape']>;
  external: boolean;
  hardMm: number;
  empty?: true;
}
interface CGroup { plates: CPlate[]; parts: CPart[]; c: V3; r: number; }
export interface Compiled {
  def: VehicleDef;
  groups: [CGroup, CGroup, CGroup];
  plates: CPlate[];
  parts: CPart[];
  mount: { turret: V3; gun: V3 } | null;
  center: V3;
  radius: number;
}

const MATERIAL: Record<ArmorMaterial, number> = { rha: 1, cast: 0.94, composite: 1, era: 1, structural: 0.45, track: 0.7, spaced: 1, glass: 0.3 };
const EXTERNAL = new Set<string>(['track_l', 'track_r', 'barrel', 'optics', 'radar', 'launcher', 'gear']);
function hardness(def: VehicleDef, type: CPart['type']) {
  if (def.kind === 'air') return 0;
  if (type === 'track_l' || type === 'track_r') return def.massT < 23 ? 14 : 27;
  if (type === 'barrel') return clamp(0.35 * (def.weapons[0]?.ammo[0]?.shell.caliberMm ?? 75), 12, 40);
  return type === 'optics' ? 12 : type === 'radar' || type === 'launcher' ? 5 : 0;
}
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function compilePlate(src: ArmorPlate, index: number, air: boolean): CPlate {
  const gi = GROUPS.indexOf(src.group) as GroupIx, n = polyNormal(src.verts), c = centroid(src.verts);
  const edges: number[] = [];
  let r2 = 0;
  src.verts.forEach((a, i) => {
    r2 = Math.max(r2, dist(a, c) ** 2);
    const b = src.verts[(i + 1) % src.verts.length];
    const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2];
    const x = n[1] * ez - n[2] * ey, y = n[2] * ex - n[0] * ez, z = n[0] * ey - n[1] * ex, l = Math.hypot(x, y, z);
    if (l > 1e-6) edges.push(x / l, y / l, z / l, (x * a[0] + y * a[1] + z * a[2]) / l);
  });
  const m = src.material;
  return {
    src, index, gi, n, c, d: n[0] * c[0] + n[1] * c[1] + n[2] * c[2], r2: r2 * 1.02 + 1e-4, edges: Float64Array.from(edges),
    secondary: m === 'era' || m === 'spaced' || m === 'track' || (m === 'structural' && !air),
    baseMm: src.thicknessMm * MATERIAL[m],
  };
}
const compilePart = (def: VehicleDef, p: PartVolume, kind: 'crew' | 'module', index: number, name: string, type: CPart['type']): CPart => ({
  kind, index, gi: GROUPS.indexOf(p.group) as GroupIx, id: p.id, name, type, c: p.center,
  h: [p.size[0] / 2, p.size[1] / 2, p.size[2] / 2], shape: p.shape ?? 'box', external: EXTERNAL.has(type), hardMm: hardness(def, type),
});

function halves(def: VehicleDef, p: CPart): CPart[] {
  const gap = p.kind === 'module' ? def.modules[p.index].gap ?? 0 : 0, h = (p.h[2] - gap / 2) / 2;
  return gap ? [1, -1].map((k) => ({ ...p, c: [p.c[0], p.c[1], p.c[2] + k * (p.h[2] - h)], h: [p.h[0], p.h[1], h] })) : [p];
}

function split(p: CPart, levels: ReadonlyMap<number, number>): CPart[] {
  const share = p.kind === 'module' ? levels.get(p.index) ?? 1 : 1, h = p.h[1] * share, rest = p.h[1] - h;
  if (share >= 1) return [p];
  const top: CPart = { ...p, c: [p.c[0], p.c[1] + h, p.c[2]], h: [p.h[0], rest, p.h[2]], empty: true };
  return share <= 0 ? [top] : [{ ...p, c: [p.c[0], p.c[1] - rest, p.c[2]], h: [p.h[0], h, p.h[2]] }, top];
}

const cache = new WeakMap<VehicleDef, Compiled>();
export function compile(def: VehicleDef): Compiled {
  const hit = cache.get(def);
  if (hit) return hit;
  const ground = def.kind === 'ground', mount = ground ? { turret: def.turret.pivot, gun: def.gun.pivot } : null;
  const plates = def.plates.map((p, i) => compilePlate(p, i, !ground || !!def.airscrew));
  const parts = [
    ...def.crew.map((c, i) => compilePart(def, c, 'crew', i, c.name, 'crew')),
    ...def.modules.map((m, i) => compilePart(def, m, 'module', i, m.name, m.type)),
  ];
  const groups = ([0, 1, 2] as const).map((gi): CGroup => {
    const ps = plates.filter((p) => p.gi === gi), qs = parts.filter((p) => p.gi === gi);
    const lo: Vec = [Infinity, Infinity, Infinity], hi: Vec = [-Infinity, -Infinity, -Infinity];
    const grow = (v: V3) => { for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], v[k]); hi[k] = Math.max(hi[k], v[k]); } };
    for (const p of ps) p.src.verts.forEach(grow);
    for (const p of qs) { grow([p.c[0] - p.h[0], p.c[1] - p.h[1], p.c[2] - p.h[2]]); grow([p.c[0] + p.h[0], p.c[1] + p.h[1], p.c[2] + p.h[2]]); }
    if (lo[0] === Infinity) return { plates: ps, parts: qs, c: [0, 0, 0], r: -1 };
    const c: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
    return { plates: ps, parts: qs.flatMap((p) => halves(def, p)), c, r: dist(lo, c) + 0.02 };
  }) as [CGroup, CGroup, CGroup];
  const center = groups[0].c;
  let radius = groups[0].r;
  if (mount) {
    const at = dist(mount.turret, center);
    if (groups[1].r > 0) radius = Math.max(radius, at + len(groups[1].c) + groups[1].r);
    if (groups[2].r > 0) radius = Math.max(radius, at + len(mount.gun) + len(groups[2].c) + groups[2].r);
  }
  const out: Compiled = { def, groups, plates, parts, mount, center, radius };
  cache.set(def, out);
  return out;
}

export interface CastEvent { t: number; t1: number; cos: number; plate: CPlate | null; part: CPart | null; }
export class EventList {
  n = 0;
  readonly items: CastEvent[] = [];
  push(t: number, t1: number, cos: number, plate: CPlate | null, part: CPart | null) {
    let e = this.items[this.n];
    if (!e) this.items.push((e = { t: 0, t1: 0, cos: 0, plate: null, part: null }));
    e.t = t;
    e.t1 = t1;
    e.cos = cos;
    e.plate = plate;
    e.part = part;
    let i = this.n++;
    while (i > 0 && this.items[i - 1].t > t) {
      this.items[i] = this.items[i - 1];
      i--;
    }
    this.items[i] = e;
  }
}

const EDGE_EPS = 0.002;
const idle = { pos: new Vector3(), quat: new Quaternion(), turretYaw: 0, gunPitch: 0 };
const pose: GroupPose = { pos: new Vector3(), quat: new Quaternion() };
const o: Vec = [0, 0, 0], d: Vec = [0, 0, 0];

export class Scene {
  c!: Compiled;
  yaw = NaN;
  pitch = NaN;
  spent: ReadonlySet<number> | null = null;
  private packed: CPart[][] | null = null;
  private readonly rot = [new Float64Array(9), new Float64Array(9), new Float64Array(9)];
  private readonly off: [Vec, Vec, Vec] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];

  set(c: Compiled, yaw: number, pitch: number) {
    if (this.c === c && this.yaw === yaw && this.pitch === pitch) return this;
    this.c = c;
    this.yaw = yaw;
    this.pitch = pitch;
    idle.turretYaw = yaw;
    idle.gunPitch = pitch;
    for (let g = 0; g < 3; g++) {
      groupPose(idle, c.mount, GROUPS[g], pose);
      const { x, y, z, w } = pose.quat, m = this.rot[g], t = this.off[g];
      m[0] = 1 - 2 * (y * y + z * z); m[1] = 2 * (x * y - w * z); m[2] = 2 * (x * z + w * y);
      m[3] = 2 * (x * y + w * z); m[4] = 1 - 2 * (x * x + z * z); m[5] = 2 * (y * z - w * x);
      m[6] = 2 * (x * z - w * y); m[7] = 2 * (y * z + w * x); m[8] = 1 - 2 * (x * x + y * y);
      t[0] = pose.pos.x; t[1] = pose.pos.y; t[2] = pose.pos.z;
    }
    return this;
  }
  pack(levels: ReadonlyMap<number, number> | null): readonly CPart[] {
    const { groups, parts } = this.c;
    this.packed = levels && groups.map((g) => g.parts.flatMap((p) => split(p, levels)));
    return levels ? parts.flatMap((p) => split(p, levels)).filter((p) => !p.empty) : parts;
  }
  pointTo(gi: GroupIx, p: V3, out: Vec) {
    const m = this.rot[gi], t = this.off[gi], x = p[0] - t[0], y = p[1] - t[1], z = p[2] - t[2];
    out[0] = m[0] * x + m[3] * y + m[6] * z;
    out[1] = m[1] * x + m[4] * y + m[7] * z;
    out[2] = m[2] * x + m[5] * y + m[8] * z;
    return out;
  }
  dirTo(gi: GroupIx, p: V3, out: Vec) {
    const m = this.rot[gi], x = p[0], y = p[1], z = p[2];
    out[0] = m[0] * x + m[3] * y + m[6] * z;
    out[1] = m[1] * x + m[4] * y + m[7] * z;
    out[2] = m[2] * x + m[5] * y + m[8] * z;
    return out;
  }
  dirFrom(gi: GroupIx, p: V3, out: Vec) {
    const m = this.rot[gi], x = p[0], y = p[1], z = p[2];
    out[0] = m[0] * x + m[1] * y + m[2] * z;
    out[1] = m[3] * x + m[4] * y + m[5] * z;
    out[2] = m[6] * x + m[7] * y + m[8] * z;
    return out;
  }
  pointFrom(gi: GroupIx, p: V3, out: Vec) {
    const t = this.off[gi];
    this.dirFrom(gi, p, out);
    out[0] += t[0];
    out[1] += t[1];
    out[2] += t[2];
    return out;
  }
  partDist(part: CPart, p: V3): number {
    this.pointTo(part.gi, p, o);
    const x = Math.max(0, Math.abs(o[0] - part.c[0]) - part.h[0]);
    const y = Math.max(0, Math.abs(o[1] - part.c[1]) - part.h[1]);
    const z = Math.max(0, Math.abs(o[2] - part.c[2]) - part.h[2]);
    return Math.hypot(x, y, z);
  }

  cast(from: V3, dir: V3, max: number, out: EventList, withParts = true): EventList {
    out.n = 0;
    for (let g = 0; g < 3; g++) {
      const group = this.c.groups[g];
      if (group.r < 0) continue;
      const gi = g as GroupIx;
      this.pointTo(gi, from, o);
      this.dirTo(gi, dir, d);
      const lx = group.c[0] - o[0], ly = group.c[1] - o[1], lz = group.c[2] - o[2];
      const s = lx * d[0] + ly * d[1] + lz * d[2], q = lx * lx + ly * ly + lz * lz;
      if (q - s * s > group.r * group.r || s < -group.r || s > max + group.r) continue;
      const plates = group.plates, parts = this.packed?.[g] ?? group.parts;
      for (let i = 0; i < plates.length; i++) this.plate(plates[i], max, out);
      if (withParts) for (let i = 0; i < parts.length; i++) part(parts[i], max, out);
    }
    return out;
  }
  private plate(p: CPlate, max: number, out: EventList) {
    const n = p.n, cos = n[0] * d[0] + n[1] * d[1] + n[2] * d[2];
    if (cos < 1e-7 && cos > -1e-7) return;
    const t = (p.d - n[0] * o[0] - n[1] * o[1] - n[2] * o[2]) / cos;
    if (t < 0 || t > max) return;
    const x = o[0] + d[0] * t, y = o[1] + d[1] * t, z = o[2] + d[2] * t;
    const dx = x - p.c[0], dy = y - p.c[1], dz = z - p.c[2];
    if (dx * dx + dy * dy + dz * dz > p.r2) return;
    const e = p.edges;
    for (let k = 0; k < e.length; k += 4) if (e[k] * x + e[k + 1] * y + e[k + 2] * z < e[k + 3] - EDGE_EPS) return;
    if (this.spent?.has(p.index)) return;
    out.push(t, t, cos, p, null);
  }
}

function part(p: CPart, max: number, out: EventList) {
  let t0 = 0, t1 = max;
  const axis = p.shape === 'cylX' ? 0 : p.shape === 'cylY' ? 1 : p.shape === 'cylZ' ? 2 : -1;
  for (let k = 0; k < 3; k++) {
    if (axis >= 0 && k !== axis) continue;
    const rel = p.c[k] - o[k], h = p.h[k], v = d[k];
    if (v < 1e-9 && v > -1e-9) { if (Math.abs(rel) > h) return; continue; }
    const a = (rel - h) / v, b = (rel + h) / v;
    if (a < b) { if (a > t0) t0 = a; if (b < t1) t1 = b; } else { if (b > t0) t0 = b; if (a < t1) t1 = a; }
    if (t0 > t1) return;
  }
  if (axis >= 0) {
    const i = (axis + 1) % 3, j = (axis + 2) % 3;
    const ox = (o[i] - p.c[i]) / p.h[i], oy = (o[j] - p.c[j]) / p.h[j], dx = d[i] / p.h[i], dy = d[j] / p.h[j];
    const a = dx * dx + dy * dy, b = ox * dx + oy * dy, c = ox * ox + oy * oy - 1;
    if (a < 1e-12) { if (c > 0) return; } else {
      const disc = b * b - a * c;
      if (disc < 0) return;
      const s = Math.sqrt(disc);
      t0 = Math.max(t0, (-b - s) / a);
      t1 = Math.min(t1, (-b + s) / a);
      if (t0 > t1) return;
    }
  }
  out.push(t0, t1, 0, null, p);
}
