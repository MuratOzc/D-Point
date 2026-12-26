import * as THREE from 'three';
import { polyNormal } from '../../../content/blueprint.ts';
import { carve, clip, type Region } from '../../../content/modern/build.ts';
import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { Assembler, ORIGIN, plateGeometry, RIM, rimOf, turnOr, xf, type MatKey, type PartGeo, type RigGroup } from '../kit.ts';
import { across, add3, cross3, mid3, Soup, sub3, unit3 } from './soup.ts';

const GLYPHS: Record<string, [number, number][][]> = {
  0: [[[0, 0], [0, 1], [0.6, 1], [0.6, 0], [0, 0]]], 1: [[[0.12, 0.8], [0.34, 1], [0.34, 0]]],
  2: [[[0, 1], [0.6, 1], [0.6, 0.52], [0, 0.48], [0, 0], [0.6, 0]]], 3: [[[0, 1], [0.6, 1], [0.6, 0], [0, 0]], [[0.15, 0.5], [0.6, 0.5]]],
  4: [[[0.02, 1], [0.02, 0.42], [0.62, 0.42]], [[0.45, 0.8], [0.45, 0]]], 5: [[[0.6, 1], [0, 1], [0, 0.54], [0.6, 0.54], [0.6, 0], [0, 0]]],
  6: [[[0.6, 1], [0, 1], [0, 0], [0.6, 0], [0.6, 0.52], [0, 0.52]]], 7: [[[0, 1], [0.6, 1], [0.24, 0]]],
  8: [[[0, 0], [0, 1], [0.6, 1], [0.6, 0], [0, 0]], [[0, 0.52], [0.6, 0.52]]], 9: [[[0.6, 0.48], [0, 0.48], [0, 1], [0.6, 1], [0.6, 0], [0, 0]]],
  A: [[[0, 0], [0, 0.7], [0.3, 1], [0.6, 0.7], [0.6, 0]], [[0, 0.42], [0.6, 0.42]]], B: [[[0, 0], [0, 1], [0.5, 1], [0.5, 0.55], [0, 0.55]], [[0.5, 0.55], [0.6, 0.45], [0.6, 0], [0, 0]]],
  C: [[[0.6, 1], [0, 1], [0, 0], [0.6, 0]]], D: [[[0, 0], [0, 1], [0.4, 1], [0.6, 0.8], [0.6, 0.2], [0.4, 0], [0, 0]]], E: [[[0.6, 1], [0, 1], [0, 0], [0.6, 0]], [[0, 0.52], [0.45, 0.52]]],
  G: [[[0.6, 1], [0, 1], [0, 0], [0.6, 0], [0.6, 0.5], [0.32, 0.5]]], H: [[[0, 0], [0, 1]], [[0.6, 0], [0.6, 1]], [[0, 0.5], [0.6, 0.5]]], I: [[[0.3, 0], [0.3, 1]]], K: [[[0, 0], [0, 1]], [[0.6, 1], [0.05, 0.5], [0.6, 0]]],
  R: [[[0, 0], [0, 1], [0.6, 1], [0.6, 0.5], [0, 0.5]], [[0.28, 0.5], [0.6, 0]]], T: [[[0, 1], [0.6, 1]], [[0.3, 1], [0.3, 0]]], X: [[[0, 0], [0.6, 1]], [[0, 1], [0.6, 0]]], Y: [[[0, 1], [0.3, 0.5], [0.6, 1]], [[0.3, 0.5], [0.3, 0]]],
  '-': [[[0.1, 0.5], [0.5, 0.5]]], '^': [[[-0.1, 0.1], [0.3, 0.9], [0.7, 0.1]]], ' ': [],
};

const raw = (verts: V3[]): ArmorPlate => ({ id: '', name: '', group: 'hull', material: 'rha', thicknessMm: 1, verts });
function slabGeometry(vs: readonly V3[], t: number, bevel: number): THREE.BufferGeometry {
  const n = polyNormal(vs);
  const top = vs.map((v): V3 => [v[0] + n[0] * t, v[1] + n[1] * t, v[2] + n[2] * t]);
  return plateGeometry([top, ...vs.map((v, i): V3[] => { const j = (i + 1) % vs.length; return [v, vs[j], top[j], top[i]]; }), [...vs].reverse()].map(raw), bevel);
}

export const opened = (plates: readonly ArmorPlate[], target: string, r: Region): ArmorPlate[] =>
  carve([...plates], target, '@gone', { mm: 1 }, r).filter((p) => !p.id.startsWith('@gone'));

export interface BlockShape { rot?: V3; top?: [w: number, l: number]; slide?: [x: number, z: number]; ch?: number; edge?: number; }
export class Detailer extends Assembler {
  private g: RigGroup = 'hull';
  private m: THREE.Matrix4 | null = null;

  on(g: RigGroup) { this.g = g; return this; }
  override add(group: RigGroup, mat: MatKey, geo: THREE.BufferGeometry, local?: THREE.Matrix4) {
    const m = this.m ? (local ? this.m.clone().multiply(local) : this.m) : local;
    if (!m || m.determinant() > 0) return super.add(group, mat, geo, m);
    const flipped = (geo.index ? geo.toNonIndexed() : geo.clone());
    for (const a of Object.values(flipped.attributes) as THREE.BufferAttribute[]) {
      const s = a.itemSize, arr = a.array;
      for (let i = 0; i < a.count; i += 3) for (let k = 0; k < s; k++) {
        const t = arr[(i + 1) * s + k];
        arr[(i + 1) * s + k] = arr[(i + 2) * s + k];
        arr[(i + 2) * s + k] = t;
      }
    }
    return super.add(group, mat, flipped, m);
  }
  within(m: THREE.Matrix4, fn: () => void) {
    const prev = this.m;
    this.m = prev ? prev.clone().multiply(m) : m;
    fn();
    this.m = prev;
    return this;
  }
  place(c: V3, rot: V3 | (() => void), fn?: () => void) { const [turn, build] = turnOr(rot, fn); return this.within(xf(c, turn), build); }
  stand(p: V3, normal: V3, fn: () => void, fwd: V3 = [0, 0, 1]) {
    const y = new THREE.Vector3(...normal).normalize();
    const z = new THREE.Vector3(...fwd);
    z.addScaledVector(y, -z.dot(y)).normalize();
    return this.within(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z).setPosition(...p), fn);
  }
  both(fn: () => void) {
    fn();
    return this.within(new THREE.Matrix4().makeScale(-1, 1, 1), fn);
  }

  bx(mat: MatKey, c: V3, s: V3, rot: V3 = [0, 0, 0]) { return this.add(this.g, mat, new THREE.BoxGeometry(...s), xf(c, rot)); }
  bb(mat: MatKey, c: V3, s: V3, rot?: V3 | number, bevel = 0.012) { return this.box(this.g, mat, c, s, rot, bevel); }
  slab(mat: MatKey, verts: readonly V3[], t: number, bevel = 0.012) { return this.add(this.g, mat, slabGeometry(verts, t, bevel)); }
  prism(mat: MatKey, zy: readonly [number, number][], x: number, width: number, bevel = 0.012): this {
    const verts = zy.map(([z, y]): V3 => [x - width / 2, y, z]);
    if (polyNormal(verts)[0] < 0) verts.reverse();
    return this.slab(mat, verts, width, bevel);
  }
  rod(mat: MatKey, a: V3, b: V3, r: number, seg = 6, r1 = r) {
    const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)], d = q.clone().sub(p), len = d.length();
    const m = new THREE.Matrix4().compose(p.addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(len)), new THREE.Vector3(1, 1, 1));
    return this.add(this.g, mat, new THREE.CylinderGeometry(r1, r, len, seg, 1, Math.max(r, r1) < 0.0135), m);
  }
  post(mat: MatKey, c: V3, r: number, h: number, seg = 14, r1 = r) { return this.rod(mat, c, [c[0], c[1] + h, c[2]], r, seg, r1); }
  soup(mat: MatKey, fill: (s: Soup) => void) { const s = new Soup(); fill(s); return s.pos.length ? this.add(this.g, mat, s.geometry()) : this; }
  turned(mat: MatKey, pts: readonly [number, number][], c: V3 | number = ORIGIN, rot: V3 | number = ORIGIN, seg = 20) {
    const s = new Soup(), [turn, n] = turnOr(rot, seg), [at, sides] = turnOr(c, n);
    s.lathe(pts, sides);
    return this.add(this.g, mat, s.geometry(), xf(at, turn));
  }
  vase(mat: MatKey, pts: readonly [number, number][], c: V3 | number = ORIGIN, seg = 20) { const [at, sides] = turnOr(c, seg); return this.turned(mat, pts, at, [-Math.PI / 2, 0, 0], sides); }
  block(mat: MatKey, c: V3, [w, h, l]: V3, o: BlockShape = {}) {
    const s = new Soup(), [tw, tl] = o.top ?? [w, l], [sx, sz] = o.slide ?? [0, 0], ch = Math.min(o.ch ?? 0.007, h * 0.45, tw * 0.3, tl * 0.3), e = o.edge ?? 0;
    const ring = (rw: number, rl: number, y: number, k: number): V3[] => ([[1, 1], [1, -1], [-1, -1], [-1, 1]] as const).map(([x, z]): V3 => [(x * rw) / 2 + sx * k, y, (z * rl) / 2 + sz * k]);
    const k = 1 - ch / h, low = ring(w, l, 0, 0), mid = ring(w + (tw - w) * k, l + (tl - l) * k, h - ch, k), top = ring(tw - ch * 2, tl - ch * 2, h, 1), up: V3 = [0, 1, 0];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, side = polyNormal([low[i]!, low[j]!, mid[j]!, mid[i]!]), out = side[0] * (low[i]![0] + low[j]![0]) + side[2] * (low[i]![2] + low[j]![2]) < 0 ? unit3([-side[0], -side[1], -side[2]]) : side;
      s.quad(low[i]!, low[j]!, mid[j]!, mid[i]!, out, e);
      if (ch > 0) { const r = unit3(add3(out, up)); s.quad(mid[i]!, mid[j]!, top[j]!, top[i]!, [r, r, up, up], [1, 1, 0, 0]); }
    }
    s.quad(top[0]!, top[1]!, top[2]!, top[3]!, up, e);
    return this.add(this.g, mat, s.geometry(), xf(c, o.rot));
  }
  bar(mat: MatKey, a: V3, b: V3, w: number, h: number, up: V3 = [0, 1, 0], ends = true) {
    const t = unit3(sub3(b, a)), x = unit3(cross3(up, t)), y = cross3(t, x), s = new Soup();
    const at = (p: V3, i: number, j: number) => across(p, x, (i * w) / 2, y, (j * h) / 2), rim = [[1, -1], [1, 1], [-1, 1], [-1, -1]] as const, n = [x, y, unit3([-x[0], -x[1], -x[2]]), unit3([-y[0], -y[1], -y[2]])];
    rim.forEach(([i, j], k) => { const [i1, j1] = rim[(k + 1) % 4]; s.quad(at(a, i, j), at(a, i1, j1), at(b, i1, j1), at(b, i, j), n[k]); });
    if (ends) for (const [p, q] of [[a, -1], [b, 1]] as const) s.quad(at(p, 1, -1), at(p, 1, 1), at(p, -1, 1), at(p, -1, -1), [t[0] * q, t[1] * q, t[2] * q]);
    return this.add(this.g, mat, s.geometry());
  }
  skin(mat: MatKey, rows: readonly (readonly V3[])[], out: V3, o: { closed?: boolean; both?: boolean } = {}) { return this.soup(mat, (s) => { s.grid(rows, out, o.closed ?? false); if (o.both) s.grid(rows, [-out[0], -out[1], -out[2]], o.closed ?? false); }); }
  bead(pts: readonly V3[], n: V3, w = 0.02, mat: MatKey = 'weld') {
    return this.soup(mat, (s) => {
      for (let i = 0; i < pts.length - 1; i++) {
        const [a, b] = [pts[i], pts[i + 1]], x = unit3(cross3(unit3(sub3(b, a)), n)), l = unit3(add3(n, [-x[0] * 1.2, -x[1] * 1.2, -x[2] * 1.2])), r = unit3(add3(n, [x[0] * 1.2, x[1] * 1.2, x[2] * 1.2]));
        const at = (p: V3, k: number, h: number) => across(p, x, (k * w) / 2, n, h);
        s.quad(at(a, -1, 0), at(a, 0, w * 0.36), at(b, 0, w * 0.36), at(b, -1, 0), [l, n, n, l]);
        s.quad(at(a, 0, w * 0.36), at(a, 1, 0), at(b, 1, 0), at(b, 0, w * 0.36), [n, r, r, n]);
      }
    });
  }
  welds(plates: readonly ArmorPlate[], on: RegExp, inset = 0.03, w = 0.02) {
    const shell = plates.filter((p) => !p.hidden && p.material !== 'era' && p.material !== 'spaced').map((p) => ({ p, n: polyNormal(p.verts) }));
    const holds = (q: (typeof shell)[number], x: V3) => {
      const d = sub3(x, q.p.verts[0]);
      return Math.abs(d[0] * q.n[0] + d[1] * q.n[1] + d[2] * q.n[2]) < 0.006 && q.p.verts.every((v, i, vs) => { const c = cross3(unit3(sub3(vs[(i + 1) % vs.length], v)), sub3(x, v)); return c[0] * q.n[0] + c[1] * q.n[1] + c[2] * q.n[2] > -0.006; });
    };
    for (const { p, n } of shell) if (on.test(p.id)) this.on(p.group).each(p.verts, (a, b) => {
      const m = mid3(a, b), len = Math.hypot(...sub3(b, a));
      if (len < inset * 3 || !shell.some((q) => q.p !== p && q.p.group === p.group && q.n[0] * n[0] + q.n[1] * n[1] + q.n[2] * n[2] < 0.985 && holds(q, m))) return;
      const t = unit3(sub3(b, a)), i = cross3(n, t), at = (v: V3, k: number) => across(v, t, k * inset, i, inset);
      this.bead([at(a, 1), at(b, -1)], n, w);
    });
    return this;
  }
  private each(vs: readonly V3[], f: (a: V3, b: V3) => void) { vs.forEach((v, i) => f(v, vs[(i + 1) % vs.length])); }
  panel(mat: MatKey, verts: readonly V3[], t: number, o: { ch?: number; inset?: number; lift?: number; seam?: number } = {}) {
    const n = polyNormal(verts), len = verts.length, ch = Math.min(o.ch ?? 0.008, t * 0.5), lift = o.lift ?? 0;
    const along = verts.map((v, i) => unit3(sub3(verts[(i + 1) % len], v))), inward = along.map((u) => cross3(n, u));
    const ring = (by: number, y: number): V3[] => verts.map((v, i) => {
      const h = (i + len - 1) % len, p = inward[h], q = inward[i], k = Math.min(p[0] * q[0] + p[1] * q[1] + p[2] * q[2], 0.999), e = h === o.seam ? 0 : by, f = i === o.seam ? 0 : by, w = 1 - k * k, a = (e - f * k) / w, b = (f - e * k) / w;
      return [v[0] + p[0] * a + q[0] * b + n[0] * y, v[1] + p[1] * a + q[1] * b + n[1] * y, v[2] + p[2] * a + q[2] * b + n[2] * y];
    });
    const g = o.inset ?? 0, low = ring(g, lift), mid = ring(g, lift + t - ch), top = ring(g + ch, lift + t);
    return this.soup(mat, (s) => {
      for (let i = 0; i < len; i++) {
        const j = (i + 1) % len, out: V3 = [-inward[i]![0], -inward[i]![1], -inward[i]![2]], r = unit3(add3(out, n));
        s.quad(low[i]!, low[j]!, mid[j]!, mid[i]!, out);
        if (i === o.seam) s.quad(mid[i]!, mid[j]!, top[j]!, top[i]!, out); else s.quad(mid[i]!, mid[j]!, top[j]!, top[i]!, [r, r, n, n], [1, 1, 0, 0]);
        if (i > 1) s.tri(top[0]!, top[i - 1]!, top[i]!, n, n, n);
      }
    });
  }
  bricks(quad: readonly V3[], nu: number, nv: number, t: number, o: { gap?: number; mat?: MatKey; ch?: number; bolt?: number; lift?: number } = {}) {
    const [a, b, c, e] = quad as [V3, V3, V3, V3], at = (u: number, v: number) => mid3(mid3(a, b, u), mid3(e, c, u), v), n = polyNormal(quad);
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const cell = [at(i / nu, j / nv), at((i + 1) / nu, j / nv), at((i + 1) / nu, (j + 1) / nv), at(i / nu, (j + 1) / nv)];
      this.panel(o.mat ?? 'paint', cell, t, { inset: (o.gap ?? 0.012) / 2, ch: o.ch ?? 0.01, lift: o.lift });
      if (o.bolt) this.stand(across(mid3(cell[0], cell[2]), n, t + (o.lift ?? 0), n, 0), n, () => { this.nut([0, 0, 0], o.bolt); }, unit3(sub3(b, a)));
    }
    return this;
  }
  coat(plate: ArmorPlate, xz: readonly [number, number][], mat: MatKey = 'grip', lift = 0.003): this {
    const n = polyNormal(plate.verts), o = plate.verts[0], y = (x: number, z: number) => o[1] - (n[0] * (x - o[0]) + n[2] * (z - o[2])) / n[1], v = xz.map(([x, z]): V3 => [x + n[0] * lift, y(x, z) + n[1] * lift, z + n[2] * lift]);
    return this.soup(mat, (s) => { for (let i = 1; i < v.length - 1; i++) s.tri(v[0], v[i], v[i + 1], n, n, n); });
  }
  pane(c: V3, w: number, h: number, o: { rot?: V3; rim?: number; depth?: number; mat?: MatKey; glass?: MatKey; tilt?: number } = {}) {
    const f = o.rim ?? 0.016, z = o.depth ?? 0.03, s = new Soup(), ring = (k: number, d: number): V3[] => ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).map(([x, y]): V3 => [x * (w / 2 + k), y * (h / 2 + k), d]);
    const outer = ring(f, z), base = ring(f, 0), inner = ring(0, z), deep = ring(0, z * 0.25), side: V3[] = [[0, 1, 0], [-1, 0, 0], [0, -1, 0], [1, 0, 0]];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, n = side[i]!;
      s.quad(outer[i]!, outer[j]!, inner[j]!, inner[i]!, [0, 0, 1], [1, 1, 0.3, 0.3]);
      s.quad(base[i]!, base[j]!, outer[j]!, outer[i]!, n);
      s.quad(inner[i]!, inner[j]!, deep[j]!, deep[i]!, [-n[0], -n[1], -n[2]]);
    }
    this.add(this.g, o.mat ?? 'paint', s.geometry(), xf(c, o.rot));
    const g = new Soup(), t = o.tilt ?? 0;
    g.quad(...(deep.map((v): V3 => [v[0], v[1], v[2] + (v[1] > 0 ? -t : t) * z]) as [V3, V3, V3, V3]), unit3([0, t * 0.5, 1]));
    return this.add(this.g, o.glass ?? 'lens', g.geometry(), xf(c, o.rot));
  }
  well(c: V3, w: number, l: number, n: number, o: { rot?: V3; depth?: number; tilt?: number; ribs?: number; lip?: number; slat?: number; mat?: MatKey; floor?: MatKey } = {}) {
    const d = o.depth ?? 0.12, lip = o.lip ?? 0.03, mat = o.mat ?? 'paint', up = 0.012;
    return this.place(c, o.rot ?? [0, 0, 0], () => {
      const [x, z] = [w / 2, l / 2], ring = (k: number, y: number): V3[] => [[x + k, y, z + k], [x + k, y, -z - k], [-x - k, y, -z - k], [-x - k, y, z + k]], side: V3[] = [[1, 0, 0], [0, 0, -1], [-1, 0, 0], [0, 0, 1]];
      const [foot, out, top, low] = [ring(lip, 0), ring(lip, up), ring(0, up), ring(0, -d)];
      this.soup(mat, (s) => { for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, m = side[i]!; s.quad(out[i]!, out[j]!, top[j]!, top[i]!, [0, 1, 0], [1, 1, 0.2, 0.2]); s.quad(foot[i]!, foot[j]!, out[j]!, out[i]!, m); } });
      this.soup(o.floor ?? 'dark', (s) => { for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, m = side[i]!; s.quad(top[i]!, top[j]!, low[j]!, low[i]!, [-m[0], 0, -m[2]]); } s.quad(low[0]!, low[1]!, low[2]!, low[3]!, [0, 1, 0]); });
      const step = l / n, a = o.tilt ?? 0.75, len = o.slat ?? step * 1.08, [cy, cz] = [Math.sin(a) * len, Math.cos(a) * len], t = 0.007;
      this.soup(mat, (s) => {
        for (let i = 0; i < n; i++) {
          const z0 = -z + step * (i + 0.5) + cz / 2, y0 = up * 0.5, up1: V3 = [0, Math.cos(a), -Math.sin(a)], p = (sx: number, k: number, q: number): V3 => [sx * x, y0 - k * cy + up1[1] * q, z0 - k * cz + up1[2] * q];
          s.quad(p(1, 0, t), p(-1, 0, t), p(-1, 1, t), p(1, 1, t), up1);
          s.quad(p(1, 0, 0), p(-1, 0, 0), p(-1, 1, 0), p(1, 1, 0), [0, -up1[1], -up1[2]]);
          s.quad(p(1, 0, 0), p(-1, 0, 0), p(-1, 0, t), p(1, 0, t), [0, Math.sin(a), Math.cos(a)], 0.7);
        }
      });
      for (let i = 1; i <= (o.ribs ?? 0); i++) this.bx(mat, [-x + (w * i) / (o.ribs! + 1), up * 0.4, 0], [0.018, 0.014, l]);
    });
  }
  wire(mat: MatKey, pts: V3[], r: number, seg = 5, fine = 2) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.12);
    curve.getPointAt = curve.getPoint;
    curve.getTangentAt = curve.getTangent;
    return this.add(this.g, mat, new THREE.TubeGeometry(curve, (pts.length - 1) * fine, r, seg, false));
  }

  put(mat: MatKey, geo: THREE.BufferGeometry) { return this.add(this.g, mat, geo); }
  hoop(mat: MatKey, c: V3, radius: number, r: number, seg = 24) { return this.add(this.g, mat, new THREE.TorusGeometry(radius, r, 5, seg), xf(c, [Math.PI / 2, 0, 0])); }

  nut(c: V3, r = 0.014, h = r * 0.8, mat: MatKey = 'paint') { return this.soup(mat, (s) => { s.hex(c, r, h); }); }
  bolts(a: V3, b: V3, n: number, r = 0.014, mat: MatKey = 'paint') {
    return this.soup(mat, (s) => { for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0.5; s.hex([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], r, r * 0.8); } });
  }
  boltRing(c: V3, radius: number, n: number, r = 0.014, mat: MatKey = 'paint') {
    return this.soup(mat, (s) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; s.hex([c[0] + Math.cos(a) * radius, c[1], c[2] + Math.sin(a) * radius], r, r * 0.8); } });
  }
  boltHoop(c: V3, radius: number, n: number, r = 0.016) {
    return this.place(c, [0, 0, -Math.PI / 2], () => { this.boltRing([0, 0, 0], radius, n, r); });
  }
  cover(c: V3, w: number, l: number, h = 0.016, bolts = true) {
    this.block('paint', c, [w, h, l], { ch: 0.006 });
    if (bolts) for (const s of [-1, 1]) this.bolts([c[0] + s * (w / 2 - 0.035), c[1] + h, c[2] - l / 2 + 0.035], [c[0] + s * (w / 2 - 0.035), c[1] + h, c[2] + l / 2 - 0.035], Math.max(2, Math.round(l / 0.28)), 0.011);
    return this;
  }
  handle(c: V3, w: number, rot: V3 | number = ORIGIN, h = 0.045, mat: MatKey = 'paint') {
    const [turn, up] = turnOr(rot, h);
    return this.place(c, turn, () => { this.rod(mat, [-w / 2, 0, 0], [-w / 2, up, 0], 0.007, 5).rod(mat, [w / 2, 0, 0], [w / 2, up, 0], 0.007, 5).rod(mat, [-w / 2, up, 0], [w / 2, up, 0], 0.008, 5); });
  }
  skirt(x: number, zy: readonly [number, number][], zs: number[], t: number, opts: { flap?: number; bolts?: number; mat?: MatKey } = {}): this {
    const verts = zy.map(([z, y]): V3 => [x - t / 2, y, z]);
    if (polyNormal(verts)[0] < 0) verts.reverse();
    const top = Math.max(...zy.map((p) => p[1])), low = Math.min(...zy.map((p) => p[1]));
    for (let i = 0; i < zs.length - 1; i++) {
      const [z1, z0] = [zs[i] - 0.008, zs[i + 1] + 0.008];
      const cell = clip(clip(verts, { n: [0, 0, 1], d: z1 }), { n: [0, 0, -1], d: -z0 });
      if (!cell.length) continue;
      const cut = low + (opts.flap ?? 0);
      const plate = opts.flap ? clip(cell, { n: [0, -1, 0], d: -cut }) : cell;
      if (plate.length) this.slab(opts.mat ?? 'paint', plate, t, 0.01);
      if (opts.flap) {
        const flap = clip(cell, { n: [0, 1, 0], d: cut });
        if (flap.length) this.slab('rubber', flap.map((v): V3 => [v[0] + t * 0.25, v[1], v[2]]), t * 0.4, 0.004);
      }
      const nb = opts.bolts ?? 3;
      this.stand([x + t / 2, top - 0.06, (z0 + z1) / 2], [1, 0, 0], () => { this.bolts([0, 0, -(z1 - z0) / 2 + 0.07], [0, 0, (z1 - z0) / 2 - 0.07], nb, 0.013); });
    }
    return this;
  }
  digits(text: string, h: number, mat: MatKey = 'black', stroke = 0.15): this {
    const adv = 0.86 * h, draw = (w: number, z: number) => {
      const s = new Soup();
      [...text].forEach((ch, i) => {
        const x0 = (i - (text.length - 1) / 2) * adv - 0.3 * h, y0 = -0.5 * h;
        for (const line of GLYPHS[ch] ?? []) for (let k = 0; k < line.length - 1; k++) {
          const [a, b] = [line[k], line[k + 1]], dx = (b[0] - a[0]) * h, dy = (b[1] - a[1]) * h, l = Math.hypot(dx, dy), [tx, ty] = [(dx / l) * w * 0.49, (dy / l) * w * 0.49], [ax, ay, bx, by] = [x0 + a[0] * h - tx, y0 + a[1] * h - ty, x0 + b[0] * h + tx, y0 + b[1] * h + ty];
          s.quad([ax + ty, ay - tx, z], [bx + ty, by - tx, z], [bx - ty, by + tx, z], [ax - ty, ay + tx, z], [0, 0, 1]);
        }
      });
      return s.geometry();
    };
    return this.add(this.g, mat, draw(stroke * h, 0.003)).add(this.g, 'rim', rimOf(draw(stroke * h + 2 * RIM, 0.0015), mat));
  }
  parts(group: RigGroup = 'hull'): PartGeo { return this.build().get(group) ?? new Map(); }
}
export const model = (): Detailer => new Detailer();
