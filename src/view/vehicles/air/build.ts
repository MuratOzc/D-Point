import * as THREE from 'three';
import type { V3 } from '../../../core/types/ids.ts';
import type { Body, Foil } from '../../../content/air/lines.ts';
import { bevelBox, ORIGIN, turnOr, xf } from '../kit.ts';
import type { AnimatedNode, PartGeo, VehicleModel } from '../model.ts';
import type { Panel } from './cabin.ts';
import { drawDecal, drawMark, type MarkOpts, type Shape } from './decals.ts';
import type { CabinSpec } from './interior.ts';
import { type Drive, fullLoad, live, load, outside, shut, type Pose, whileOpen } from './live.ts';
import { bowRings, railRings, skinLoft, type BowOpts, type LoftOpts, type RailOpts } from './loft.ts';
import type { MarkName } from './marks.ts';
import { airMaterials } from './materials.ts';
import { Pen, rgba, type AirMat, type RGBA, type Style } from './pen.ts';
import type { Surf } from './surfaces.ts';
import { add, cross, dot, mix, norm, sub } from './vec.ts';
import { skinWing, type WingOpts } from './wing.ts';

export type { Shape } from './decals.ts';
export type { LoftOpts } from './loft.ts';
export type { AirMat, Style } from './pen.ts';
export * from './surfaces.ts';
export * from './vec.ts';
export type { Control, WingOpts } from './wing.ts';

export interface Surface { name: string; kind: 'body' | 'wing' | 'fin'; }
export interface AirModel extends VehicleModel { materials: typeof airMaterials; surfaces: Surface[]; panel: Panel; cabin?: CabinSpec; }

export class AirBuilder {
  private readonly pen = new Pen();
  private readonly nodeDefs = new Map<string, Omit<AnimatedNode, 'parts'>>();
  private readonly poses = new Map<string, Pose>();
  private readonly doors: { id: string; by: Drive }[] = [];
  private readonly loads: [weapon: number, i: number][] = [];
  readonly surfaces: Surface[] = [];
  readonly panel: Panel = { faces: [], hands: [], pages: [] };
  cabin?: CabinSpec;
  private shell?: string;
  into(slot: 'hull' | 'cockpit', f: () => void) {
    const prev = this.pen.slot;
    this.pen.slot = slot;
    f();
    this.pen.slot = prev;
    return this;
  }
  node(name: AnimatedNode['name'], pivot: V3, axis: V3, gain: number, f: () => void): this {
    if (this.pen.slot === 'cockpit') { f(); return this; }
    const prev = this.pen.slot, id = `${name}#${this.nodeDefs.size}`;
    const px: V3 = this.pen.flip ? [-pivot[0], pivot[1], pivot[2]] : pivot;
    this.nodeDefs.set(id, { name, group: 'hull', pivot: px, axis, gain });
    this.pen.slot = id;
    f();
    this.pen.slot = prev;
    return this;
  }
  own(pose: Pose, pivot: V3, axis: V3, f: () => void, name: 'own' | 'flush' | 'gear' = 'own') {
    const slot = this.slotFor(pose, pivot, axis, name), prev = this.pen.slot;
    this.pen.slot = slot;
    f();
    this.pen.slot = prev;
    return this;
  }
  outer(f: () => void) {
    const prev = this.pen.slot;
    this.pen.slot = this.shell ??= this.slotFor(outside, [0, 0, 0], [0, 1, 0], 'flush');
    f();
    this.pen.slot = prev;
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
    const prev = this.pen.slot;
    if (!this.nodeDefs.has('loads')) {
      this.nodeDefs.set('loads', { name: 'own', group: 'hull', pivot: [0, 0, 0], axis: [0, 1, 0], gain: 0 });
      this.poses.set('loads', fullLoad(this.loads));
    }
    this.pen.slot = 'loads';
    f();
    this.pen.slot = prev;
    return this;
  }
  private slotFor(pose: Pose, pivot: V3, axis: V3, name: 'own' | 'flush' | 'gear') {
    const id = `${name}#${this.nodeDefs.size}`, m = this.pen.flip;
    this.nodeDefs.set(id, { name, group: 'hull', pivot: m ? [-pivot[0], pivot[1], pivot[2]] : pivot, axis: m ? [axis[0], -axis[1], -axis[2]] : axis, gain: 0 });
    this.poses.set(id, pose);
    return id;
  }
  lining(slot: string, th: number, color: number) {
    const g = this.pen.slots.get(slot)?.get('paint');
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
    const prev = this.pen.surf;
    if (surf) {
      let i = this.surfaces.findIndex((s) => s.name === surf);
      if (i < 0) i = this.surfaces.push({ name: surf, kind }) - 1;
      this.pen.surf = i + 1;
    }
    f();
    this.pen.surf = prev;
  }
  both(f: (side: 1 | -1) => void) {
    f(1);
    this.pen.flip = !this.pen.flip;
    f(-1);
    this.pen.flip = !this.pen.flip;
    return this;
  }
  get mirrored(): boolean { return this.pen.flip; }

  loft(body: Body, o: LoftOpts = {}) {
    this.on(o.surf, 'body', () => skinLoft(this.pen, body, o));
    return this;
  }
  bow(body: Body, z: number, width: number, o: BowOpts = {}) { return this.sweep(bowRings(body, z, width, o), o); }
  rail(body: Body, s: number, z0: number, z1: number, width: number, o: RailOpts = {}) { return this.sweep(railRings(body, s, z0, z1, width, o), o); }
  sweep(rings: V3[][], st: Style, caps = true) {
    const g = this.pen.geo(st.mat ?? 'paint'), c = rgba(st), m = rings[0].length;
    const mids = rings.map((r) => r.reduce((s, p) => add(s, p, 1 / m), [0, 0, 0] as V3));
    for (let i = 0; i < rings.length - 1; i++) {
      const mid = mix(mids[i], mids[i + 1], 0.5);
      for (let k = 0; k < m; k++) {
        const q = [rings[i]![k]!, rings[i]![(k + 1) % m]!, rings[i + 1]![(k + 1) % m]!, rings[i + 1]![k]!];
        this.pen.face(g, q, mid, c);
      }
    }
    if (caps) {
      this.pen.face(g, rings[0]!, mids[1]!, c);
      this.pen.face(g, rings[rings.length - 1]!, mids[mids.length - 2]!, c);
    }
    return this;
  }
  slab(pts: V3[], th: number, st: Style = {}): this {
    let n: V3 = [0, 0, 0];
    for (let i = 1; i < pts.length - 1; i++) n = add(n, cross(sub(pts[i], pts[0]), sub(pts[i + 1], pts[0])));
    n = norm(n);
    return this.sweep([pts.map((p) => add(p, n, th / 2)), pts.map((p) => add(p, n, -th / 2))], st);
  }
  poly(pts: V3[], toward: V3, st: Style): this {
    const mid = pts.reduce((s, p) => add(s, p, 1 / pts.length), [0, 0, 0] as V3);
    this.pen.face(this.pen.geo(st.mat ?? 'paint'), pts, add(mid, sub(toward, mid), -1), rgba(st));
    return this;
  }
  rings(rows: V3[][], st: Style, caps = true) {
    const g = this.pen.geo(st.mat ?? 'paint'), c = rgba(st), m = rows[0].length, n = rows.length;
    const mids = rows.map((r) => r.reduce((s, p) => add(s, p, 1 / m), [0, 0, 0] as V3));
    const ids = rows.map((r, i) => r.map((p, k) => {
      const du = sub(r[(k + 1) % m], r[(k + m - 1) % m]), dv = sub(rows[Math.min(n - 1, i + 1)][k], rows[Math.max(0, i - 1)][k]);
      let nn = norm(cross(du, dv));
      const out = sub(p, mids[i]!);
      if (dot(nn, out) < 0) nn = [-nn[0], -nn[1], -nn[2]];
      return this.pen.vert(g, p, nn, c);
    }));
    const p0 = rows[0]![0]!, fwd = sub(rows[1]![0]!, p0), cr = cross(sub(rows[0]![1]!, p0), fwd);
    const ok = dot(cr, sub(p0, mids[0]!)) > 0;
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < m; k++) {
      const j = (k + 1) % m, a = ids[i][k], b = ids[i][j], d = ids[i + 1][j], e = ids[i + 1][k];
      if (ok) { this.pen.tri(g, a, b, d); this.pen.tri(g, a, d, e); } else { this.pen.tri(g, a, d, b); this.pen.tri(g, a, e, d); }
    }
    if (caps) {
      this.pen.face(g, rows[0]!, mids[1]!, c);
      this.pen.face(g, rows[n - 1]!, mids[n - 2]!, c);
    }
    return this;
  }
  wing(w: Foil[], o: WingOpts = {}): this {
    this.on(o.surf, o.axis ? 'fin' : 'wing', () => skinWing(this.pen, w, o, (...part) => { this.node(...part); }));
    return this;
  }
  prim(geo: THREE.BufferGeometry, st: Style, c: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]): this {
    const m = xf(c, rot), nm = new THREE.Matrix3().getNormalMatrix(m), g = this.pen.geo(st.mat ?? 'paint'), col = rgba(st);
    const p = geo.getAttribute('position'), n = geo.getAttribute('normal'), v = new THREE.Vector3(), start = g.count;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      const q: V3 = [v.x, v.y, v.z];
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
      this.pen.vert(g, q, [v.x, v.y, v.z], col);
    }
    const ix = geo.index, count = ix ? ix.count : p.count, id = (i: number): number => start + (ix ? ix.getX(i) : i);
    for (let i = 0; i < count; i += 3) this.pen.tri(g, id(i), id(i + 1), id(i + 2));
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
    const g = this.pen.geo(mat), start = g.count;
    for (let i = 0; i < pos.length / 3; i++) {
      this.pen.vert(g, [pos[i * 3] + c[0], pos[i * 3 + 1] + c[1], pos[i * 3 + 2] + c[2]], [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]], [col[i * 4], col[i * 4 + 1], col[i * 4 + 2], col[i * 4 + 3]]);
    }
    for (let i = 0; i < idx.length; i += 3) this.pen.tri(g, start + idx[i], start + idx[i + 1], start + idx[i + 2]);
    return this;
  }
  inst(pts: { p: V3; uv?: [number, number] }[], n: V3, tone: RGBA, hand: [number, V3], tris: number[][]) {
    const g = this.pen.geo('inst'), at = g.count;
    for (const q of pts) { this.pen.vert(g, q.p, n, tone, q.uv?.[0] ?? 0, q.uv?.[1] ?? 0); g.hand.push(hand[0], ...hand[1]); }
    for (const [a, b, d] of tris) g.idx.push(at + a, at + b, at + d);
    return this;
  }
  mark(surf: Surf, name: MarkName, h: number, o?: MarkOpts) {
    drawMark(this.pen, surf, name, h, o);
    return this;
  }
  decal(surf: Surf, shapes: Shape[], split = 2, lift = 0.004, mat: AirMat = 'decal') {
    drawDecal(this.pen, surf, shapes, split, lift, mat);
    return this;
  }

  private closeDoors() {
    for (const { id, by } of this.doors) for (const mat of ['paint', 'mark'] as const) {
      const from = this.pen.slots.get(id)?.get(mat);
      if (!from) continue;
      const all = `shut ${by}`, to = this.pen.geo(mat, all), base = to.count;
      if (!this.nodeDefs.has(all)) { this.nodeDefs.set(all, { name: 'flush', group: 'hull', pivot: [0, 0, 0], axis: [0, 1, 0], gain: 0 }); this.poses.set(all, shut(by)); }
      for (const k of ['pos', 'nor', 'uv', 'surf', 'col'] as const) for (const v of from[k]) to[k].push(v);
      for (const v of from.idx) to.idx.push(v + base);
    }
  }
  build(): AirModel {
    this.closeDoors();
    const part = (slot: string, pivot: V3) => {
      const out = new Map<string, THREE.BufferGeometry>();
      this.pen.slots.get(slot)?.forEach((g, mat) => { if (g.idx.length) out.set(mat, g.build(mat, pivot)); });
      return out as unknown as PartGeo;
    };
    const poses = new Map<AnimatedNode, Pose>();
    const nodes: AnimatedNode[] = [...this.nodeDefs].flatMap(([id, n]) => {
      const node: AnimatedNode = { ...n, parts: part(id, n.pivot) }, pose = this.poses.get(id);
      if (!node.parts.size) return [];
      if (pose) poses.set(node, pose);
      return [node];
    });
    return { surfaces: this.surfaces, panel: this.panel, cabin: this.cabin, animate: live(poses, this.panel, this.cabin), groups: new Map([['hull', part('hull', [0, 0, 0])]]), cockpit: this.pen.slots.has('cockpit') ? part('cockpit', [0, 0, 0]) : undefined, nodes, materials: airMaterials };
  }
}
