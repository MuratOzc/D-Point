import * as THREE from 'three';
import type { V3 } from '../../../core/types/ids.ts';
import { foilAt, foilPoint, secAt, secPoint, type Body, type Foil, type Sec } from '../../../content/air/lines.ts';
import { bevelBox, ORIGIN, turnOr, xf, type AnimatedNode, type MatKey, type PartGeo, type VehicleModel } from '../kit.ts';
import type { Panel } from './cabin.ts';
import type { CabinSpec } from './interior.ts';
import { type Drive, fullLoad, live, load, outside, shut, type Pose, whileOpen } from './live.ts';
import { MARKS, type MarkName } from './marks.ts';
import { airMaterials } from './materials.ts';

export type AirMat = MatKey | 'clear' | 'decal' | 'mark' | 'glow' | 'blur' | 'burn' | 'inst';
export interface Style { mat?: AirMat; color?: number; a?: number; }
type RGBA = [number, number, number, number];
const COLOURED: ReadonlySet<string> = new Set(['decal', 'glow', 'blur', 'burn']);
const FINISH: Partial<Record<AirMat, [color: number, finish: number]>> = { dark: [0x1b1c1a, 1], steel: [0x6d6a63, 0.5], rubber: [0x1a1918, 1], glass: [0x10191c, 0] };

const colorCache = new Map<number, THREE.Color>();
const rgba = (s: Style): RGBA => {
  const f = s.mat && FINISH[s.mat];
  if (f) return rgba({ mat: 'decal', color: s.color ?? f[0], a: f[1] });
  if (s.color === undefined) return s.mat === undefined || s.mat === 'paint' ? [0, 0, 0, 0] : [1, 1, 1, s.a ?? 1];
  let c = colorCache.get(s.color);
  if (!c) colorCache.set(s.color, (c = new THREE.Color(s.color)));
  return [c.r, c.g, c.b, s.a ?? 1];
};
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

class Geo {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly uv: number[] = [];
  readonly surf: number[] = [];
  readonly col: number[] = [];
  readonly idx: number[] = [];
  readonly hand: number[] = [];
  get count(): number { return this.pos.length / 3; }
  build(mat: string, pivot: V3) {
    const g = new THREE.BufferGeometry();
    const n = this.count;
    const p = new Float32Array(this.pos);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] -= pivot[k];
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    if (mat === 'paint') {
      g.setAttribute('surf', new THREE.Float32BufferAttribute(this.surf, 1));
      g.setAttribute('tint', new THREE.Float32BufferAttribute(this.col, 4));
      g.setAttribute('hpos', new THREE.Float32BufferAttribute(this.pos, 3));
    } else if (mat === 'mark') g.setAttribute('muv', new THREE.Float32BufferAttribute(this.uv, 2));
    else if (mat === 'inst') {
      g.setAttribute('iuv', new THREE.Float32BufferAttribute(this.uv, 2));
      g.setAttribute('tone', new THREE.Float32BufferAttribute(this.col, 4));
      g.setAttribute('hand', new THREE.Float32BufferAttribute(this.hand, 4));
    }
    else if (COLOURED.has(mat)) g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 4));
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    return g;
  }
}

export interface LoftOpts extends Style {
  z0?: number; z1?: number;
  seg?: number; step?: number;
  cuts?: number[];
  range?: [number, number];
  surf?: string;
  sCuts?: number[];
  cell?: (z: number, s: number, p: V3) => string | null;
  paint?: (z: number, s: number, p: V3) => Style | null;
  skip?: (z: number, s: number, p: V3) => boolean;
  inside?: boolean;
  offset?: number;
  capF?: Style; capR?: Style;
}
export interface Control { name: AnimatedNode['name']; from: number; to: number; hinge: number; gain: number; }
export interface WingOpts extends Style {
  axis?: 0 | 1;
  step?: number; seg?: number; cuts?: number[];
  controls?: Control[];
  surf?: string;
  cell?: (p: V3, upper: boolean, chord: number) => string | null;
  chordCuts?: number[];
  bump?: (x: number, z: number, upper: boolean) => number;
}
export interface Shape { tris: [number, number][][]; color: number; a?: number; }
export interface Surface { name: string; kind: 'body' | 'wing' | 'fin'; }
export interface AirModel extends VehicleModel { materials: typeof airMaterials; surfaces: Surface[]; panel: Panel; cabin?: CabinSpec; }
export type Surf = (u: number, v: number) => { p: V3; n: V3 };

export class AirBuilder {
  private readonly slots = new Map<string, Map<string, Geo>>();
  private readonly nodeDefs = new Map<string, Omit<AnimatedNode, 'parts'>>();
  private readonly poses = new Map<string, Pose>();
  private readonly doors: { id: string; by: Drive }[] = [];
  private readonly loads: [weapon: number, i: number][] = [];
  readonly surfaces: Surface[] = [];
  readonly panel: Panel = { faces: [], hands: [], pages: [] };
  cabin?: CabinSpec;
  private surf = 0;
  private slot = 'hull';
  private shell?: string;
  private flip = false;

  geo(want: AirMat = 'paint', slot = this.slot): Geo {
    const mat = FINISH[want] ? 'decal' : want;
    let m = this.slots.get(slot);
    if (!m) this.slots.set(slot, (m = new Map()));
    let g = m.get(mat);
    if (!g) m.set(mat, (g = new Geo()));
    return g;
  }
  into(slot: 'hull' | 'cockpit', f: () => void) {
    const prev = this.slot;
    this.slot = slot;
    f();
    this.slot = prev;
    return this;
  }
  node(name: AnimatedNode['name'], pivot: V3, axis: V3, gain: number, f: () => void): this {
    if (this.slot === 'cockpit') { f(); return this; }
    const prev = this.slot, id = `${name}#${this.nodeDefs.size}`;
    const px: V3 = this.flip ? [-pivot[0], pivot[1], pivot[2]] : pivot;
    this.nodeDefs.set(id, { name, group: 'hull', pivot: px, axis, gain });
    this.slot = id;
    f();
    this.slot = prev;
    return this;
  }
  own(pose: Pose, pivot: V3, axis: V3, f: () => void, name: 'own' | 'flush' | 'gear' = 'own') {
    const slot = this.slotFor(pose, pivot, axis, name), prev = this.slot;
    this.slot = slot;
    f();
    this.slot = prev;
    return this;
  }
  outer(f: () => void) {
    const prev = this.slot;
    this.slot = this.shell ??= this.slotFor(outside, [0, 0, 0], [0, 1, 0], 'flush');
    f();
    this.slot = prev;
    return this;
  }
  door(pose: Pose, pivot: V3, axis: V3, by: Drive = 'gear') {
    const seen = whileOpen(by), id = this.slotFor((o, m, a) => { seen(o, m, a); if (o.visible) pose(o, m, a); }, pivot, axis, 'own');
    this.doors.push({ id, by });
    return id;
  }
  store(weapon: number, i: number, f: () => void) {
    this.loads.push([weapon, i]);
    this.own(load(weapon, i, this.loads), [0, 0, 0], [0, 1, 0], f);
    const prev = this.slot;
    if (!this.nodeDefs.has('loads')) {
      this.nodeDefs.set('loads', { name: 'own', group: 'hull', pivot: [0, 0, 0], axis: [0, 1, 0], gain: 0 });
      this.poses.set('loads', fullLoad(this.loads));
    }
    this.slot = 'loads';
    f();
    this.slot = prev;
    return this;
  }
  private slotFor(pose: Pose, pivot: V3, axis: V3, name: 'own' | 'flush' | 'gear') {
    const id = `${name}#${this.nodeDefs.size}`, m = this.flip;
    this.nodeDefs.set(id, { name, group: 'hull', pivot: m ? [-pivot[0], pivot[1], pivot[2]] : pivot, axis: m ? [axis[0], -axis[1], -axis[2]] : axis, gain: 0 });
    this.poses.set(id, pose);
    return id;
  }
  lining(slot: string, th: number, color: number) {
    const g = this.slots.get(slot)?.get('paint');
    if (!g) throw new Error(`empty door ${slot}`);
    const base = g.count, c = rgba({ color }), n = g.count, tris = g.idx.length;
    for (let i = 0; i < n; i++) {
      const at = (a: number[], k: number) => a[i * 3 + k];
      g.pos.push(at(g.pos, 0) - at(g.nor, 0) * th, at(g.pos, 1) - at(g.nor, 1) * th, at(g.pos, 2) - at(g.nor, 2) * th);
      g.nor.push(-at(g.nor, 0), -at(g.nor, 1), -at(g.nor, 2));
      g.uv.push(0, 0);
      g.surf.push(0);
      g.col.push(...c);
    }
    for (let i = 0; i < tris; i += 3) g.idx.push(base + g.idx[i], base + g.idx[i + 2], base + g.idx[i + 1]);
    return this;
  }
  well(rim: V3[], depth: V3, wall: Style, floor: Style = wall) {
    const mid = rim.reduce((s, p) => add(s, p, 1 / rim.length), [0, 0, 0] as V3), inner = rim.map((p) => add(p, depth));
    const at = add(mid, depth, 0.5);
    rim.forEach((p, i) => {
      const j = (i + 1) % rim.length;
      this.poly([p, rim[j], inner[j], inner[i]], at, wall);
    });
    return this.poly(inner, mid, floor);
  }
  on(surf: string | undefined, kind: Surface['kind'], f: () => void) {
    const prev = this.surf;
    if (surf) {
      let i = this.surfaces.findIndex((s) => s.name === surf);
      if (i < 0) i = this.surfaces.push({ name: surf, kind }) - 1;
      this.surf = i + 1;
    }
    f();
    this.surf = prev;
  }
  both(f: (side: 1 | -1) => void) {
    f(1);
    this.flip = !this.flip;
    f(-1);
    this.flip = !this.flip;
    return this;
  }
  get mirrored(): boolean { return this.flip; }

  private vert(g: Geo, p: V3, n: V3, c: RGBA, u = 0, v = 0) {
    const s = this.flip ? -1 : 1;
    g.pos.push(p[0] * s, p[1], p[2]);
    g.nor.push(n[0] * s, n[1], n[2]);
    g.uv.push(u, v);
    g.surf.push(this.surf);
    g.col.push(...c);
    return g.count - 1;
  }
  private tri(g: Geo, a: number, b: number, c: number) {
    if (this.flip) g.idx.push(a, c, b); else g.idx.push(a, b, c);
  }

  loft(body: Body, o: LoftOpts = {}) {
    this.on(o.surf, 'body', () => this.skinLoft(body, o));
    return this;
  }
  private skinLoft(body: Body, o: LoftOpts) {
    const lo = o.z0 ?? body[0].z, hi = o.z1 ?? body[body.length - 1].z;
    const step = o.step ?? 0.3;
    const eps = 1e-4;
    const keys = [...new Set([lo, hi, ...body.map((s) => s.z), ...(o.cuts ?? [])])].filter((z) => z >= lo - eps && z <= hi + eps).sort((a, b) => a - b);
    const zs = [keys[0]];
    for (let i = 1; i < keys.length; i++) {
      const d = keys[i] - keys[i - 1];
      if (d < 1e-3) continue;
      const n = Math.max(d < 0.12 ? 1 : 2, Math.ceil(d / step));
      for (let k = 1; k <= n; k++) zs.push(keys[i - 1] + (d * k) / n);
    }
    const [ra, rb] = o.range ?? [0, 4];
    const cols = Math.max(4, Math.round((o.seg ?? 12) * (rb - ra)));
    const base: Style = { mat: o.mat, color: o.color, a: o.a };
    const sgn = o.inside ? -1 : 1;
    const turn = Array.from({ length: cols + 1 }, (_, j) => ra + ((rb - ra) * j) / cols);
    for (const c of o.sCuts ?? []) {
      let best = 1;
      for (let k = 1; k < cols; k++) if (Math.abs(turn[k] - c) < Math.abs(turn[best] - c)) best = k;
      turn[best] = c;
    }
    const rings = zs.map((z) => {
      const s = secAt(body, z), pts: V3[] = [], ns: V3[] = [];
      for (const q of turn) {
        const n = bodyNormal(body, s, secPoint(s, ringAngle(s, q)));
        pts.push(add(secPoint(s, ringAngle(s, q)), n, o.offset ?? 0));
        ns.push([n[0] * sgn, n[1] * sgn, n[2] * sgn]);
      }
      return { z, pts, ns };
    });
    const memo = new Map<string, number>();
    const at = (g: Geo, i: number, j: number, c: RGBA, key: string): number => {
      const k = `${i},${j},${key}`;
      let id = memo.get(k);
      if (id === undefined) memo.set(k, (id = this.vert(g, rings[i].pts[j], rings[i].ns[j], c)));
      return id;
    };
    for (let i = 0; i < zs.length - 1; i++) {
      for (let j = 0; j < cols; j++) {
        const z = (zs[i] + zs[i + 1]) / 2, s = (turn[j] + turn[j + 1]) / 2;
        const mid = mix(rings[i].pts[j], rings[i + 1].pts[j + 1], 0.5);
        if (o.skip?.(z, s, mid)) continue;
        const slot = o.cell?.(z, s, mid) ?? this.slot, g = this.geo(o.mat ?? 'paint', slot);
        const st = o.paint?.(z, s, mid) ?? base, c = rgba({ ...st, mat: o.mat }), key = `${st.color ?? ''}/${st.a ?? ''}/${slot}`;
        const a = at(g, i, j, c, key), b = at(g, i, j + 1, c, key), d = at(g, i + 1, j + 1, c, key), e = at(g, i + 1, j, c, key);
        if (o.inside) { this.tri(g, a, d, b); this.tri(g, a, e, d); } else { this.tri(g, a, b, d); this.tri(g, a, d, e); }
      }
    }
    const cap = (st: Style | undefined, i: number, dir: 1 | -1): void => {
      if (!st) return;
      const cg = this.geo(st.mat ?? 'paint'), r = rings[i], n: V3 = [0, 0, dir * sgn], c = rgba(st);
      const s = secAt(body, r.z), mid = this.vert(cg, [s.x, s.y + (s.t - s.b) / 2, r.z], n, c);
      const ids = r.pts.map((p) => this.vert(cg, p, n, c));
      for (let j = 0; j < cols; j++) if ((dir > 0) !== !!o.inside) this.tri(cg, mid, ids[j], ids[j + 1]); else this.tri(cg, mid, ids[j + 1], ids[j]);
    };
    cap(o.capF, zs.length - 1, 1);
    cap(o.capR, 0, -1);
  }
  bow(body: Body, z: number, width: number, o: Style & { range?: [number, number]; out?: number; depth?: number; seg?: number; lean?: number } = {}) {
    const [a, b] = o.range ?? [0, 2], n = Math.max(6, Math.round((o.seg ?? 14) * (b - a)));
    const ring = (k: number): V3[] => {
      const s = a + ((b - a) * k) / n;
      const pt = (dz: number, out: number): V3 => {
        const sec = secAt(body, z + dz), p0 = secPoint(sec, ringAngle(sec, s)), nn = bodyNormal(body, sec, p0);
        const p = add(p0, nn, out);
        return [p[0], p[1], p[2] + (o.lean ?? 0) * (p[1] - sec.y)];
      };
      const w = width / 2, up = o.out ?? 0.008, dn = -(o.depth ?? 0.03);
      return [pt(-w, up), pt(w, up), pt(w, dn), pt(-w, dn)];
    };
    return this.sweep(Array.from({ length: n + 1 }, (_, k) => ring(k)), o);
  }
  rail(body: Body, s: number, z0: number, z1: number, width: number, o: Style & { out?: number; depth?: number; step?: number } = {}) {
    const n = Math.max(3, Math.ceil(Math.abs(z1 - z0) / (o.step ?? 0.12)));
    return this.sweep(Array.from({ length: n + 1 }, (_, k) => {
      const z = z0 + ((z1 - z0) * k) / n, sec = secAt(body, z);
      const p = secPoint(sec, ringAngle(sec, s)), nn = bodyNormal(body, sec, p), side = norm(cross([0, 0, 1], nn));
      const w = width / 2, up = o.out ?? 0.008, dn = -(o.depth ?? 0.03);
      return [add(add(p, nn, up), side, -w), add(add(p, nn, up), side, w), add(add(p, nn, dn), side, w), add(add(p, nn, dn), side, -w)];
    }), o);
  }
  sweep(rings: V3[][], st: Style, caps = true) {
    const g = this.geo(st.mat ?? 'paint'), c = rgba(st), m = rings[0].length;
    const mids = rings.map((r) => r.reduce((s, p) => add(s, p, 1 / m), [0, 0, 0] as V3));
    for (let i = 0; i < rings.length - 1; i++) {
      const mid = mix(mids[i], mids[i + 1], 0.5);
      for (let k = 0; k < m; k++) {
        const q = [rings[i]![k]!, rings[i]![(k + 1) % m]!, rings[i + 1]![(k + 1) % m]!, rings[i + 1]![k]!];
        this.face(g, q, mid, c);
      }
    }
    if (caps) {
      this.face(g, rings[0]!, mids[1]!, c);
      this.face(g, rings[rings.length - 1]!, mids[mids.length - 2]!, c);
    }
    return this;
  }
  private face(g: Geo, q: V3[], inside: V3, c: RGBA): void {
    let n: V3 = [0, 0, 0];
    for (let i = 1; i < q.length - 1; i++) n = add(n, cross(sub(q[i], q[0]), sub(q[i + 1], q[0])));
    if (Math.hypot(...n) < 1e-9) return;
    n = norm(n);
    const mid = q.reduce((s, p) => add(s, p, 1 / q.length), [0, 0, 0] as V3);
    const rev = dot(n, sub(mid, inside)) < 0;
    if (rev) n = [-n[0], -n[1], -n[2]];
    const ids = q.map((p) => this.vert(g, p, n, c));
    for (let i = 1; i < q.length - 1; i++) if (rev) this.tri(g, ids[0]!, ids[i + 1]!, ids[i]!); else this.tri(g, ids[0]!, ids[i]!, ids[i + 1]!);
  }
  slab(pts: V3[], th: number, st: Style = {}): this {
    let n: V3 = [0, 0, 0];
    for (let i = 1; i < pts.length - 1; i++) n = add(n, cross(sub(pts[i], pts[0]), sub(pts[i + 1], pts[0])));
    n = norm(n);
    return this.sweep([pts.map((p) => add(p, n, th / 2)), pts.map((p) => add(p, n, -th / 2))], st);
  }
  poly(pts: V3[], toward: V3, st: Style): this {
    const mid = pts.reduce((s, p) => add(s, p, 1 / pts.length), [0, 0, 0] as V3);
    this.face(this.geo(st.mat ?? 'paint'), pts, add(mid, sub(toward, mid), -1), rgba(st));
    return this;
  }
  rings(rows: V3[][], st: Style, caps = true) {
    const g = this.geo(st.mat ?? 'paint'), c = rgba(st), m = rows[0].length, n = rows.length;
    const mids = rows.map((r) => r.reduce((s, p) => add(s, p, 1 / m), [0, 0, 0] as V3));
    const ids = rows.map((r, i) => r.map((p, k) => {
      const du = sub(r[(k + 1) % m], r[(k + m - 1) % m]), dv = sub(rows[Math.min(n - 1, i + 1)][k], rows[Math.max(0, i - 1)][k]);
      let nn = norm(cross(du, dv));
      const out = sub(p, mids[i]!);
      if (dot(nn, out) < 0) nn = [-nn[0], -nn[1], -nn[2]];
      return this.vert(g, p, nn, c);
    }));
    const p0 = rows[0]![0]!, fwd = sub(rows[1]![0]!, p0), cr = cross(sub(rows[0]![1]!, p0), fwd);
    const ok = dot(cr, sub(p0, mids[0]!)) > 0;
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < m; k++) {
      const j = (k + 1) % m, a = ids[i][k], b = ids[i][j], d = ids[i + 1][j], e = ids[i + 1][k];
      if (ok) { this.tri(g, a, b, d); this.tri(g, a, d, e); } else { this.tri(g, a, d, b); this.tri(g, a, e, d); }
    }
    if (caps) {
      this.face(g, rows[0]!, mids[1]!, c);
      this.face(g, rows[n - 1]!, mids[n - 2]!, c);
    }
    return this;
  }

  wing(w: Foil[], o: WingOpts = {}): this {
    this.on(o.surf, o.axis ? 'fin' : 'wing', () => this.skinWing(w, o));
    return this;
  }
  private skinWing(w: Foil[], o: WingOpts) {
    const axis = o.axis ?? 0, last = w.length - 1;
    const tOf = (v: number) => {
      for (let i = 0; i < last; i++) {
        const a = w[i].le[axis], b = w[i + 1].le[axis];
        if (v <= b + 1e-6) return i + Math.max(0, Math.min(1, (v - a) / (b - a || 1)));
      }
      return last;
    };
    const span = (t: number) => { const i = Math.min(last - 1, Math.floor(t)), a = w[i].le, b = w[i + 1].le; return Math.hypot(b[0] - a[0], b[1] - a[1]); };
    const ctl = (o.controls ?? []).map((c) => ({ ...c, t0: tOf(c.from), t1: tOf(c.to) }));
    const step = o.step ?? 0.45;
    const keys = [...new Set([...w.map((_, i) => i), ...ctl.flatMap((c) => [c.t0, c.t1]), ...(o.cuts ?? []).map(tOf)])].sort((a, b) => a - b);
    const patch = (t0: number, t1: number, x0: number, x1: number) => this.foilPatch(w, t0, t1, x0, x1, step, span, o);
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i], b = keys[i + 1];
      if (b - a < 1e-5) continue;
      const c = ctl.find((k) => (a + b) / 2 > k.t0 && (a + b) / 2 < k.t1);
      patch(a, b, 0, c ? c.hinge : 1);
    }
    for (const c of ctl) {
      const g0 = c.t0 + 0.012 / Math.max(0.05, span(c.t0)), g1 = c.t1 - 0.012 / Math.max(0.05, span(c.t1 - 1e-6));
      this.foilRib(w, c.t0, c.hinge, 1, 1, { mat: 'dark' });
      this.foilRib(w, c.t1, c.hinge, 1, -1, { mat: 'dark' });
      const f0 = foilAt(w, c.t0), f1 = foilAt(w, c.t1);
      const hp = (f: Foil) => mix(foilPoint(f, c.hinge, 1), foilPoint(f, c.hinge, -1), 0.5);
      const p0 = hp(f0), p1 = hp(f1);
      let ax = norm(sub(p1, p0));
      if (this.flip) ax = axis ? [-ax[0], ax[1], ax[2]] : [ax[0], -ax[1], -ax[2]];
      this.node(c.name, p0, ax, c.gain, () => {
        const x0 = c.hinge + Math.min(0.008, 0.03 / f0.c);
        const ks = [g0, ...keys.filter((k) => k > g0 && k < g1), g1];
        for (let i = 0; i < ks.length - 1; i++) patch(ks[i], ks[i + 1], x0, 1);
        this.foilRib(w, g0, x0, 1, -1, {});
        this.foilRib(w, g1, x0, 1, 1, {});
      });
    }
    this.foilRib(w, last, 0, 1, 1, { color: o.color, a: o.a });
  }
  private foilPatch(w: Foil[], t0: number, t1: number, x0: number, x1: number, step: number, span: (t: number) => number, o: WingOpts) {
    const nT = Math.max(1, Math.ceil(((t1 - t0) * span((t0 + t1) / 2)) / step));
    const seg = Math.max(4, Math.round(o.seg ?? 13));
    const half: number[] = [];
    const u0 = Math.sqrt(x0), u1 = Math.sqrt(x1);
    for (let k = 0; k <= seg; k++) half.push(u0 + ((u1 - u0) * k) / seg);
    for (const c of o.chordCuts ?? []) {
      if (c <= x0 + 0.01 || c >= x1 - 0.01) continue;
      const u = Math.sqrt(c);
      let best = 1;
      for (let k = 1; k < half.length - 1; k++) if (Math.abs(half[k] - u) < Math.abs(half[best] - u)) best = k;
      half[best] = u;
    }
    const runs = x0 > 0 ? [half.map((u) => -u).reverse(), half] : [[...half.slice(1).map((u) => -u).reverse(), ...half]];
    const P = (t: number, u: number): V3 => {
      const p = foilPoint(foilAt(w, Math.max(0, Math.min(w.length - 1, t))), u * u, u >= 0 ? 1 : -1);
      return o.bump ? [p[0], p[1] + o.bump(p[0], p[2], u >= 0), p[2]] : p;
    };
    const mf = foilAt(w, (t0 + t1) / 2), dirT = sub(P(t1, 0.5), P(t0, 0.5));
    const hand = dot(cross(dirT, [0, 0, -1]), mf.up) > 0 ? 1 : -1;
    for (const us of runs) {
      const grid: { p: V3; n: V3 }[][] = [];
      for (let i = 0; i <= nT; i++) {
        const t = t0 + ((t1 - t0) * i) / nT;
        grid.push(us.map((u) => {
          const p = P(t, u), dt = 0.03, du = 0.02;
          const a = sub(P(t + dt, u), P(t - dt, u));
          const lo = u >= 0 && x0 > 0 ? Math.max(0, u - du) : u - du, hi = u < 0 && x0 > 0 ? Math.min(0, u + du) : u + du;
          const b = sub(P(t, Math.min(1, hi)), P(t, Math.max(-1, lo)));
          let n = norm(cross(a, b));
          if (hand < 0) n = [-n[0], -n[1], -n[2]];
          return { p, n };
        }));
      }
      const memo = new Map<string, number>();
      const c = rgba({ mat: o.mat, color: o.color, a: o.a });
      const at = (g: Geo, i: number, j: number, key: string): number => {
        const k = `${i},${j},${key}`;
        let id = memo.get(k);
        if (id === undefined) { const q = grid[i][j]; memo.set(k, (id = this.vert(g, q.p, q.n, c))); }
        return id;
      };
      for (let i = 0; i < nT; i++) for (let j = 0; j < us.length - 1; j++) {
        const um = (us[j]! + us[j + 1]!) / 2, mid = mix(grid[i]![j]!.p, grid[i + 1]![j + 1]!.p, 0.5);
        const slot = o.cell?.(mid, um >= 0, um * um) ?? this.slot, g = this.geo(o.mat ?? 'paint', slot);
        const a = at(g, i, j, slot), b = at(g, i + 1, j, slot), d = at(g, i + 1, j + 1, slot), e = at(g, i, j + 1, slot);
        if (hand > 0) { this.tri(g, a, b, d); this.tri(g, a, d, e); } else { this.tri(g, a, d, b); this.tri(g, a, e, d); }
      }
    }
    if (x1 < 1 || x0 > 0) {
      const x = x1 < 1 ? x1 : x0, dir = x1 < 1 ? -1 : 1;
      const d = this.geo(x1 < 1 ? 'dark' : (o.mat ?? 'paint'));
      for (let i = 0; i < nT; i++) {
        const fa = foilAt(w, t0 + ((t1 - t0) * i) / nT), fb = foilAt(w, t0 + ((t1 - t0) * (i + 1)) / nT);
        const q = [foilPoint(fa, x, 1), foilPoint(fa, x, -1), foilPoint(fb, x, -1), foilPoint(fb, x, 1)];
        const mid = q.reduce((s, p) => add(s, p, 0.25), [0, 0, 0] as V3);
        this.face(d, q, [mid[0], mid[1], mid[2] - dir * 0.5], rgba({ mat: x1 < 1 ? 'dark' : o.mat }));
      }
    }
  }
  private foilRib(w: Foil[], t: number, x0: number, x1: number, dir: 1 | -1, st: Style): void {
    const f = foilAt(w, t), top: V3[] = [], bot: V3[] = [];
    for (let k = 0; k <= 8; k++) {
      const x = x0 + (x1 - x0) * (k / 8) ** 1.5;
      top.push(foilPoint(f, x, 1));
      bot.push(foilPoint(f, x, -1));
    }
    const a = w[0].le, b = w[w.length - 1].le, g = this.geo(st.mat ?? 'paint');
    const out = norm([b[0] - a[0], b[1] - a[1], 0]);
    for (let k = 0; k < 8; k++) {
      const q = [top[k]!, top[k + 1]!, bot[k + 1]!, bot[k]!];
      this.face(g, q, add(q[0]!, out, -dir), rgba(st));
    }
  }

  prim(geo: THREE.BufferGeometry, st: Style, c: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]): this {
    const m = xf(c, rot), nm = new THREE.Matrix3().getNormalMatrix(m), g = this.geo(st.mat ?? 'paint'), col = rgba(st);
    const p = geo.getAttribute('position'), n = geo.getAttribute('normal'), v = new THREE.Vector3(), start = g.count;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      const q: V3 = [v.x, v.y, v.z];
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
      this.vert(g, q, [v.x, v.y, v.z], col);
    }
    const ix = geo.index, count = ix ? ix.count : p.count, id = (i: number): number => start + (ix ? ix.getX(i) : i);
    for (let i = 0; i < count; i += 3) this.tri(g, id(i), id(i + 1), id(i + 2));
    return this;
  }
  box(st: Style, c: V3, s: V3, rot: V3 | number = ORIGIN, bevel = 0.012) { const [turn, edge] = turnOr(rot, bevel); return this.prim(bevelBox(s[0], s[1], s[2], edge), st, c, turn); }
  cyl(st: Style, c: V3, r0: number, r1: number, len: number, rot: V3 | number = ORIGIN, seg = 16, open = false) {
    const [turn, sides] = turnOr(rot, seg);
    return this.prim(new THREE.CylinderGeometry(r1, r0, len, sides, 1, open).rotateX(Math.PI / 2), st, c, turn);
  }
  rod(st: Style, a: V3, b: V3, r: number, r2 = r, seg = 8) {
    const d = sub(b, a), l = Math.hypot(...d);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...norm(d)));
    return this.prim(new THREE.CylinderGeometry(r2, r, l, seg).applyQuaternion(q), st, mix(a, b, 0.5));
  }
  sphere(st: Style, c: V3, r: number, scale: V3 = [1, 1, 1], seg = 14) {
    const g = new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.7))).scale(...scale);
    return this.prim(g, st, c);
  }
  tube(st: Style, pts: V3[], r: number, seg = 6, rows = 5) {
    return this.prim(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.3), Math.max(2, pts.length * rows), r, seg), st);
  }
  lathe(st: Style, pts: [number, number][], c: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], seg = 20, bands?: (Style | null)[]) {
    if (bands) {
      for (let i = 0; i < pts.length - 1; i++) this.lathe({ ...st, ...bands[i] }, [pts[i], pts[i + 1]], c, rot, seg);
      return this;
    }
    return this.prim(new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), seg).rotateX(Math.PI / 2), st, c, rot);
  }
  disc(st: Style, c: V3, r: number, rot: V3 = [0, 0, 0], seg = 20) { return this.prim(new THREE.CircleGeometry(r, seg), st, c, rot); }
  ringFlat(st: Style, c: V3, r0: number, r1: number, rot: V3 = [0, 0, 0], seg = 24) { return this.prim(new THREE.RingGeometry(r0, r1, seg), st, c, rot); }

  raw(mat: AirMat, pos: number[], nor: number[], col: number[], idx: number[], c: V3) {
    const g = this.geo(mat), start = g.count;
    for (let i = 0; i < pos.length / 3; i++) {
      this.vert(g, [pos[i * 3] + c[0], pos[i * 3 + 1] + c[1], pos[i * 3 + 2] + c[2]], [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]], [col[i * 4], col[i * 4 + 1], col[i * 4 + 2], col[i * 4 + 3]]);
    }
    for (let i = 0; i < idx.length; i += 3) this.tri(g, start + idx[i], start + idx[i + 1], start + idx[i + 2]);
    return this;
  }
  inst(pts: { p: V3; uv?: [number, number] }[], n: V3, tone: RGBA, hand: [number, V3], tris: number[][]) {
    const g = this.geo('inst'), at = g.count;
    for (const q of pts) { this.vert(g, q.p, n, tone, q.uv?.[0] ?? 0, q.uv?.[1] ?? 0); g.hand.push(hand[0], ...hand[1]); }
    for (const [a, b, d] of tris) g.idx.push(at + a, at + b, at + d);
    return this;
  }
  mark(surf: Surf, name: MarkName, h: number, o: { at?: [number, number]; turn?: number; lift?: number } = {}) {
    const m = MARKS[name], w = (2 * h * m[2]) / m[3], g = this.geo('mark'), [x, y] = o.at ?? [0, 0], cs = Math.cos(o.turn ?? 0), sn = Math.sin(o.turn ?? 0);
    const o0 = surf(x, y), hand = dot(cross(sub(surf(x + 0.02, y).p, o0.p), sub(surf(x, y + 0.02).p, o0.p)), o0.n) < 0 === this.flip ? 1 : -1;
    const nu = Math.max(1, Math.ceil(w / 0.16)), nv = Math.max(1, Math.ceil(h / 0.16)), row: number[][] = [];
    for (let j = 0; j <= nv; j++) row.push(Array.from({ length: nu + 1 }, (_, i) => {
      const fu = i / nu, fv = j / nv, a = (fu - 0.5) * w, b = (fv - 0.5) * h, q = surf(x + hand * (a * cs - b * sn), y + a * sn + b * cs);
      return this.vert(g, add(q.p, q.n, o.lift ?? 0.003), q.n, [1, 1, 1, 1], m[0] + fu * m[2], m[1] - fv * m[3]);
    }));
    const p = (i: number): V3 => [g.pos[i * 3]!, g.pos[i * 3 + 1]!, g.pos[i * 3 + 2]!], q0 = p(row[0]![0]!), i0 = row[0]![0]! * 3;
    const ccw = dot(cross(sub(p(row[0]![1]!), q0), sub(p(row[1]![0]!), q0)), [g.nor[i0]!, g.nor[i0 + 1]!, g.nor[i0 + 2]!]) > 0;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = row[j][i], b = row[j][i + 1], d = row[j + 1][i + 1], e = row[j + 1][i];
      if (ccw) g.idx.push(a, b, d, a, d, e); else g.idx.push(a, d, b, a, e, d);
    }
    return this;
  }
  decal(surf: Surf, shapes: Shape[], split = 2, lift = 0.004, mat: AirMat = 'decal') {
    const g = this.geo(mat);
    shapes.forEach((s, layer) => {
      const c = rgba({ mat, color: s.color, a: s.a });
      const h = lift + layer * (mat === 'glow' ? 0.0006 : Math.max(0.002, lift * 0.5));
      const put = (t: [number, number][], n: number): void => {
        if (n > 0) {
          const m = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          const [a, b, d] = t as [[number, number], [number, number], [number, number]], ab = m(a, b), bd = m(b, d), da = m(d, a);
          put([a, ab, da], n - 1); put([ab, b, bd], n - 1); put([da, bd, d], n - 1); put([ab, bd, da], n - 1);
          return;
        }
        const q = t.map(([u, v]) => surf(u, v)), ps = q.map((x) => add(x.p, x.n, h));
        const fn = cross(sub(ps[1]!, ps[0]!), sub(ps[2]!, ps[0]!));
        const ids = q.map((x, i) => this.vert(g, ps[i]!, x.n, c));
        if (dot(fn, q[0]!.n) >= 0) this.tri(g, ids[0]!, ids[1]!, ids[2]!); else this.tri(g, ids[0]!, ids[2]!, ids[1]!);
      };
      for (const t of s.tris) put(t as [number, number][], split);
    });
    return this;
  }

  private closeDoors() {
    for (const { id, by } of this.doors) for (const mat of ['paint', 'mark'] as const) {
      const from = this.slots.get(id)?.get(mat);
      if (!from) continue;
      const all = `shut ${by}`, to = this.geo(mat, all), base = to.count;
      if (!this.nodeDefs.has(all)) { this.nodeDefs.set(all, { name: 'flush', group: 'hull', pivot: [0, 0, 0], axis: [0, 1, 0], gain: 0 }); this.poses.set(all, shut(by)); }
      for (const k of ['pos', 'nor', 'uv', 'surf', 'col'] as const) for (const v of from[k]) to[k].push(v);
      for (const v of from.idx) to.idx.push(v + base);
    }
  }
  build(): AirModel {
    this.closeDoors();
    const part = (slot: string, pivot: V3) => {
      const out = new Map<string, THREE.BufferGeometry>();
      this.slots.get(slot)?.forEach((g, mat) => { if (g.idx.length) out.set(mat, g.build(mat, pivot)); });
      return out as unknown as PartGeo;
    };
    const poses = new Map<AnimatedNode, Pose>();
    const nodes: AnimatedNode[] = [...this.nodeDefs].flatMap(([id, n]) => {
      const node: AnimatedNode = { ...n, parts: part(id, n.pivot) }, pose = this.poses.get(id);
      if (!node.parts.size) return [];
      if (pose) poses.set(node, pose);
      return [node];
    });
    return { surfaces: this.surfaces, panel: this.panel, cabin: this.cabin, animate: live(poses, this.panel, this.cabin), groups: new Map([['hull', part('hull', [0, 0, 0])]]), cockpit: this.slots.has('cockpit') ? part('cockpit', [0, 0, 0]) : undefined, nodes, materials: airMaterials };
  }
}

const ARC = 24;
export function ringAngle(sec: Sec, s: number): number {
  const q = Math.floor(s + 1e-9), f = s - q;
  if (f < 1e-6) return (q * Math.PI) / 2;
  const n = q % 4 < 2 ? sec.n : sec.m;
  if (Math.abs(n - 2) < 0.02 && Math.abs(sec.w - (q % 4 < 2 ? sec.t : sec.b)) < 0.02 * sec.w) return ((q + f) * Math.PI) / 2;
  const a0 = (q * Math.PI) / 2;
  let prev = secPoint(sec, a0), len = 0;
  const acc = [0];
  for (let i = 1; i <= ARC; i++) {
    const p = secPoint(sec, a0 + ((i / ARC) * Math.PI) / 2);
    len += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    acc.push(len);
    prev = p;
  }
  const want = f * len;
  let i = 1;
  while (acc[i] < want && i < ARC) i++;
  const u = (want - acc[i - 1]) / Math.max(1e-9, acc[i] - acc[i - 1]);
  return a0 + (((i - 1 + u) / ARC) * Math.PI) / 2;
}
const field = (s: Sec, x: number, y: number) => {
  const dy = y - s.y, n = dy >= 0 ? s.n : s.m, h = dy >= 0 ? s.t : s.b;
  return (Math.abs(x - s.x) / Math.max(1e-4, s.w)) ** n + (Math.abs(dy) / Math.max(1e-4, h)) ** n;
};
export function bodyNormal(b: Body, s: Sec, p: V3): V3 {
  const dy = p[1] - s.y, dx = p[0] - s.x, n = dy >= 0 ? s.n : s.m, h = dy >= 0 ? s.t : s.b;
  const gx = (n / s.w) * Math.sign(dx) * Math.min(1, Math.abs(dx) / s.w) ** (n - 1), gy = (n / h) * Math.sign(dy) * Math.min(1, Math.abs(dy) / h) ** (n - 1);
  const e = 0.01, z0 = Math.max(b[0].z, s.z - e), z1 = Math.min(b[b.length - 1].z, s.z + e);
  const gz = z1 > z0 ? (field(secAt(b, z1), p[0], p[1]) - field(secAt(b, z0), p[0], p[1])) / (z1 - z0) : 0;
  return norm([gx, gy, Math.max(-60, Math.min(60, gz))]);
}
export const bodySide = (b: Body, z: number, y: number, side: 1 | -1, slope = 0): Surf => (u, v) => {
  const zz = z - side * u, s = secAt(b, zz), yy = y + v + slope * u, dy = yy - s.y;
  const n = dy >= 0 ? s.n : s.m, h = dy >= 0 ? s.t : s.b;
  const x = s.x + side * s.w * Math.max(0, 1 - Math.min(1, Math.abs(dy) / h) ** n) ** (1 / n);
  return { p: [x, yy, zz], n: bodyNormal(b, s, [x, yy, zz]) };
};
export const wingFace = (w: Foil[], x: number, z: number, side: 1 | -1): Surf => (u, v) => {
  const at = (xx: number, zz: number): V3 => {
    let i = 0;
    while (i < w.length - 2 && w[i + 1]!.le[0] < xx) i++;
    const t = i + Math.max(0, Math.min(1, (xx - w[i].le[0]) / (w[i + 1].le[0] - w[i].le[0]))), f = foilAt(w, t);
    const p = foilPoint(f, Math.max(0, Math.min(1, (f.le[2] - zz) / f.c)), side);
    return [xx, p[1], zz];
  };
  const p = at(x + u, z + v), n = norm(cross(sub(at(x + u, z + v + 0.05), p), sub(at(x + u + 0.05, z + v), p)));
  return { p, n: side > 0 === n[1] > 0 ? n : [-n[0], -n[1], -n[2]] };
};
export const finFace = (w: Foil[], y: number, z: number, side: 1 | -1): Surf => (u, v) => {
  const yy = y + v, zz = z - side * u;
  let i = 0;
  while (i < w.length - 2 && w[i + 1].le[1] < yy) i++;
  const t = i + Math.max(0, Math.min(1, (yy - w[i].le[1]) / (w[i + 1].le[1] - w[i].le[1]))), f = foilAt(w, t);
  const p = foilPoint(f, Math.max(0, Math.min(1, (f.le[2] - zz) / f.c)), side);
  return { p, n: [side * f.up[0], side * f.up[1], 0] };
};
export function foilRim(w: Foil[], v0: number, v1: number, c0: number, c1: number, side: 1 | -1): V3[] {
  const n = 6, at = (v: number, x: number) => {
    let i = 0;
    while (i < w.length - 2 && w[i + 1].le[0] < v) i++;
    return foilPoint(foilAt(w, i + (v - w[i].le[0]) / (w[i + 1].le[0] - w[i].le[0])), x, side);
  };
  const row = (x: number) => Array.from({ length: n + 1 }, (_, k) => at(v0 + ((v1 - v0) * k) / n, x));
  return [...row(c0), ...row(c1).reverse()];
}
export function bodyRim(b: Body, z0: number, z1: number, s0: number, s1: number): V3[] {
  const n = 5, at = (z: number, s: number) => { const q = secAt(b, z); return secPoint(q, ringAngle(q, s)); };
  const row = (z: number) => Array.from({ length: n + 1 }, (_, k) => at(z, s0 + ((s1 - s0) * k) / n));
  return [...row(z0), ...row(z1).reverse()];
}
export function roundTip(w: Foil[], drop: number, f = 0.45, pow = 0.75): Foil[] {
  const keep = w.slice(0, w.length - drop), a = keep[keep.length - 1], e = w[w.length - 1], out = [...keep], N = 7;
  for (let i = 1; i <= N; i++) {
    const q = (i / N) * 0.485 * Math.PI, k = Math.sin(q), s = Math.cos(q) ** pow;
    const ch = a.c * s;
    out.push({ ...a, le: [a.le[0] + (e.le[0] - a.le[0]) * k, a.le[1] + (e.le[1] - a.le[1]) * k, a.le[2] - a.c * (1 - s) * f], c: ch, tc: a.tc * (0.55 + 0.45 * s) });
  }
  return out;
}
