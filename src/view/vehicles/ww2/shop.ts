import * as THREE from 'three';
import type { V3 } from '../../../core/types/ids.ts';
import { Assembler, blockGeo, turnOr, xf, type MatKey, type RigGroup } from '../kit.ts';

const HALF = Math.PI / 2;
const v = (p: V3) => new THREE.Vector3(...p);
const boltGeo = (() => {
  const pos: number[] = [], at = (i: number, y: number): V3 => [Math.cos((i * Math.PI) / 3), y, Math.sin((i * Math.PI) / 3)];
  for (let i = 0; i < 6; i++) {
    const [a, b, c, d] = [at(i, 0), at(i + 1, 0), at(i + 1, 1), at(i, 1)];
    pos.push(...a, ...c, ...b, ...a, ...d, ...c);
    if (i > 0 && i < 5) pos.push(...at(0, 1), ...at(i + 1, 1), ...at(i, 1));
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
})();
const studGeo = (() => {
  const g = new THREE.CylinderGeometry(0.62, 1.1, 1, 4, 1, true).translate(0, 0.5, 0).toNonIndexed(), cap = new THREE.PlaneGeometry(0.88, 0.88).rotateX(-HALF).rotateY(HALF / 2).translate(0, 1, 0).toNonIndexed();
  const out = new THREE.BufferGeometry();
  for (const k of ['position', 'normal']) out.setAttribute(k, new THREE.Float32BufferAttribute([...g.getAttribute(k).array, ...cap.getAttribute(k).array], 3));
  return out;
})();

export class Shop extends Assembler {
  g: RigGroup = 'hull';
  private frame = new THREE.Matrix4();

  override add(group: RigGroup, mat: MatKey, geo: THREE.BufferGeometry, m?: THREE.Matrix4) {
    const full = m ? this.frame.clone().multiply(m) : this.frame;
    if (full.determinant() >= 0) return super.add(group, mat, geo, full);
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(full);
    for (const name of Object.keys(g.attributes)) {
      const a = g.getAttribute(name) as THREE.BufferAttribute, n = a.itemSize, arr = a.array;
      for (let i = 0; i < a.count; i += 3) for (let k = 0; k < n; k++) {
        const t = arr[(i + 1) * n + k];
        arr[(i + 1) * n + k] = arr[(i + 2) * n + k];
        arr[(i + 2) * n + k] = t;
      }
    }
    return super.add(group, mat, g);
  }
  into(group: RigGroup, f: () => void) {
    const was = this.g;
    this.g = group;
    f();
    this.g = was;
    return this;
  }
  at(c: V3, rot: V3 | (() => void), f?: () => void, s: V3 = [1, 1, 1]) {
    const was = this.frame, [turn, build] = turnOr(rot, f);
    this.frame = was.clone().multiply(xf(c, turn)).multiply(new THREE.Matrix4().makeScale(...s));
    build();
    this.frame = was;
    return this;
  }
  under(m: THREE.Matrix4, f: () => void) {
    const was = this.frame;
    this.frame = was.clone().multiply(m);
    f();
    this.frame = was;
    return this;
  }
  both(f: (side: 1 | -1) => void) {
    f(1);
    return this.at([0, 0, 0], [0, 0, 0], () => { f(-1); }, [-1, 1, 1]);
  }
  spokes(n: number, f: (i: number) => void, phase = 0) {
    for (let i = 0; i < n; i++) this.at([0, 0, 0], [phase + (i / n) * Math.PI * 2, 0, 0], () => { f(i); });
    return this;
  }

  slab(mat: MatKey, c: V3, s: V3, rot?: V3 | number, bevel = 0) { return this.box(this.g, mat, c, s, rot, bevel); }
  block(mat: MatKey, c: V3, s: V3, faces?: string, shine?: Partial<Record<string, number>>, rot: V3 = [0, 0, 0]) { return this.add(this.g, mat, blockGeo(s, faces, shine), xf(c, rot)); }
  rod(mat: MatKey, a: V3, b: V3, r: number, seg = 8, r1 = r) {
    const d = v(b).sub(v(a)), len = d.length();
    const g = new THREE.CylinderGeometry(r1, r, len, seg, 1).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    return this.add(this.g, mat, g, new THREE.Matrix4().makeTranslation((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2));
  }
  spin(mat: MatKey, pts: [number, number][], seg = 24, c: V3 = [0, 0, 0]) { return this.lathe(this.g, mat, pts, c, [0, HALF, 0], seg); }
  turn(mat: MatKey, pts: [number, number][], seg = 20, c: V3 = [0, 0, 0]) {
    return this.add(this.g, mat, new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), seg), xf(c));
  }
  stud(p: V3, n: V3, r = 0.012, h = 0.01, mat: MatKey = 'paint') {
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v(n).normalize());
    return this.add(this.g, mat, studGeo, new THREE.Matrix4().compose(v(p), q, new THREE.Vector3(r, h, r)));
  }
  sheet(mat: MatKey, c: V3, w: number, d: number, rot: V3 = [0, 0, 0]) { return this.add(this.g, mat, new THREE.PlaneGeometry(w, d).rotateX(-HALF), xf(c, rot)); }
  bolt(p: V3, n: V3, r = 0.014, h = 0.012, mat: MatKey = 'paint') {
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v(n).normalize());
    return this.add(this.g, mat, boltGeo, new THREE.Matrix4().compose(v(p), q, new THREE.Vector3(r, h, r)));
  }
  bolts(a: V3, b: V3, count: number, n: V3, r = 0.014, h = 0.012, mat: MatKey = 'paint') {
    for (let i = 0; i < count; i++) {
      const t = count > 1 ? i / (count - 1) : 0.5;
      this.bolt([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], n, r, h, mat);
    }
    return this;
  }
  weld(a: V3, b: V3, r = 0.011, mat: MatKey = 'weld') {
    const A = v(a), d = v(b).sub(A), len = d.length(), n = Math.max(2, Math.ceil(len / 0.13));
    d.normalize();
    const s = Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0), u = s.clone().cross(d).normalize(), w = d.clone().cross(u);
    const pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= n; i++) {
      const rr = r * (0.8 + 0.45 * Math.abs(Math.sin(i * 2.4 + len * 7)));
      for (let k = 0; k < 4; k++) {
        const c = Math.cos(k * HALF) * rr, e = Math.sin(k * HALF) * rr;
        pos.push(A.x + (d.x * len * i) / n + u.x * c + w.x * e, A.y + (d.y * len * i) / n + u.y * c + w.y * e, A.z + (d.z * len * i) / n + u.z * c + w.z * e);
        if (i < n) { const p = i * 4 + k, q = i * 4 + ((k + 1) % 4); idx.push(p, q, q + 4, p, q + 4, p + 4); }
      }
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return this.add(this.g, mat, g);
  }
  path(mat: MatKey, pts: V3[], r: number, seg = 6, tension = 0.1, steps = 4) {
    const curve = new THREE.CatmullRomCurve3(pts.map(v), false, 'catmullrom', tension);
    return this.add(this.g, mat, new THREE.TubeGeometry(curve, Math.max(2, (pts.length - 1) * steps), r, seg, false));
  }
  guard(mat: MatKey, prof: [number, number][], x0: number, x1: number, lip = 0, t = 0.008): this {
    const curve = new THREE.SplineCurve(prof.map((p) => new THREE.Vector2(...p))), pts = curve.getPoints((prof.length - 1) * 3), pos: number[] = [], nor: number[] = [], edge: number[] = [];
    const up = pts.map((_, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y), k = b.x > a.x ? 1 : -1; return [(-(b.y - a.y) / l) * k, ((b.x - a.x) / l) * k] as const; });
    const quad = (v: V3[], n: V3[], e: number[]) => {
      const [A, B, C] = v as [V3, V3, V3, V3], cx = (B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), cy = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), cz = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
      for (const i of cx * n[0][0] + cy * n[0][1] + cz * n[0][2] > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { pos.push(...v[i]); nor.push(...n[i]); edge.push(e[i]); }
    };
    for (let i = 0; i + 1 < pts.length; i++) {
      const p = pts[i], q = pts[i + 1], [a, b] = up[i], [c, d] = up[i + 1], wear = (k: number): number => (k === 0 || k === pts.length - 1 ? 0.8 : 0);
      quad([[x0, p.y, p.x], [x1, p.y, p.x], [x1, q.y, q.x], [x0, q.y, q.x]], [[0, b, a], [0, b, a], [0, d, c], [0, d, c]], [wear(i), Math.max(0.7, wear(i)), Math.max(0.7, wear(i + 1)), wear(i + 1)]);
      quad([[x0, p.y - t * b, p.x - t * a], [x1, p.y - t * b, p.x - t * a], [x1, q.y - t * d, q.x - t * c], [x0, q.y - t * d, q.x - t * c]], [[0, -b, -a], [0, -b, -a], [0, -d, -c], [0, -d, -c]], [0, 0, 0, 0]);
      for (const k of lip ? [1, -1] : [1]) quad([[x1, p.y, p.x], [x1, p.y - (lip || t) * b, p.x - (lip || t) * a], [x1, q.y - (lip || t) * d, q.x - (lip || t) * c], [x1, q.y, q.x]], Array.from({ length: 4 }, (): V3 => [k, 0, 0]), [0.8, 0.4, 0.4, 0.8]);
    }
    return this.add(this.g, mat, new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)).setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1)));
  }
  leaf(mat: MatKey, pts: V3[], t = 0.008, rim = 0.02): this {
    const P = pts.map(v), n = new THREE.Vector3();
    P.forEach((a, i) => { const b = P[(i + 1) % P.length]; n.x += (a.y - b.y) * (a.z + b.z); n.y += (a.z - b.z) * (a.x + b.x); n.z += (a.x - b.x) * (a.y + b.y); });
    n.normalize();
    const u = P[1].clone().sub(P[0]).normalize(), w = n.clone().cross(u), flat = P.map((p) => new THREE.Vector2(p.dot(u), p.dot(w))), pos: number[] = [], edge: number[] = [], c = P.length;
    const inner = P.map((p, i) => {
      const a = P[(i + c - 1) % c], b = P[(i + 1) % c], d = p.clone().sub(a).normalize(), f = b.clone().sub(p).normalize(), m = n.clone().cross(d).add(n.clone().cross(f)).normalize();
      return p.clone().addScaledVector(m, rim / Math.max(0.35, m.dot(n.clone().cross(f))));
    });
    const put = (p: THREE.Vector3, e: number, back = 0) => { pos.push(p.x - n.x * back, p.y - n.y * back, p.z - n.z * back); edge.push(e); };
    for (let i = 0; i < c; i++) {
      const j = (i + 1) % c, [a, b, d, f] = [P[i], P[j], inner[j], inner[i]];
      put(a, 1); put(b, 1); put(d, 0); put(a, 1); put(d, 0); put(f, 0);
      put(a, 1, t); put(b, 1, t); put(b, 1); put(a, 1, t); put(b, 1); put(a, 1);
    }
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(flat, [])) { for (const q of [i, j, k]) put(inner[q!]!, 0); for (const q of [i, k, j]) put(P[q!]!, 0, t); }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1));
    g.computeVertexNormals();
    return this.add(this.g, mat, g);
  }
  handle(a: V3, b: V3, n: V3, h = 0.045, r = 0.009, mat: MatKey = 'paint'): this {
    const o = (p: V3): V3 => [p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h];
    return this.rod(mat, a, o(a), r, 5).rod(mat, o(a), o(b), r, 5).rod(mat, o(b), b, r, 5);
  }
  cable(pts: V3[], r = 0.014, eyes = true) {
    this.path('steel', pts, r, 6, 0.3, 5);
    if (eyes) for (const [p, q] of [[pts[0], pts[1]], [pts.at(-1)!, pts.at(-2)!]] as const) {
      const d = v(p).sub(v(q)).normalize(), c = v(p).addScaledVector(d, 0.055);
      const flat = Math.abs(d.y) < 0.7;
      const g = new THREE.TorusGeometry(0.045, r * 1.15, 5, 10);
      if (flat) g.rotateX(HALF);
      this.add(this.g, 'steel', g, new THREE.Matrix4().makeTranslation(c.x, c.y, c.z));
    }
    return this;
  }
  eye(c: V3, rot: V3 = [0, 0, 0], r = 0.035, t = 0.011, mat: MatKey = 'paint') {
    return this.add(this.g, mat, new THREE.TorusGeometry(r, t, 5, 9, Math.PI * 1.15).rotateZ(-0.24).rotateY(HALF), xf(c, rot));
  }
  shackle(c: V3, rot: V3 = [0, 0, 0], s = 1) {
    return this.at(c, rot, () => {
      this.add(this.g, 'steel', new THREE.TorusGeometry(0.055 * s, 0.017 * s, 6, 10, Math.PI).rotateZ(Math.PI), xf([0, 0, 0.03]));
      this.rod('steel', [-0.085 * s, 0, 0.03], [0.085 * s, 0, 0.03], 0.018 * s, 7);
    });
  }
  scope(c: V3, yaw = 0, s: V3 = [0.16, 0.07, 0.1], mat: MatKey = 'paint') {
    return this.at(c, [0, yaw, 0], () => {
      this.slab(mat, [0, s[1] / 2, 0], s, 0.008);
      this.slab('lens', [0, s[1] * 0.55, s[2] / 2], [s[0] * 0.74, s[1] * 0.42, 0.006]);
    });
  }
  lamp(c: V3, r = 0.075, rot: V3 = [0, 0, 0], mat: MatKey = 'paint', hood = false) {
    return this.at(c, rot, () => {
      this.lathe(this.g, mat, [[0, -0.1], [r * 0.5, -0.09], [r * 0.92, -0.03], [r, 0.02], [r, 0.035], [r * 0.9, 0.035]], 14);
      this.lathe(this.g, hood ? 'dark' : 'glass', [[r * 0.9, 0.028], [r * 0.6, 0.042], [0, 0.048]], 14);
      if (hood) this.slab('lens', [0, 0.004, 0.05], [r * 1.1, 0.018, 0.012]);
    });
  }
  tool(kind: 'shovel' | 'axe' | 'bar' | 'sledge' | 'cutters' | 'jack' | 'pick', c: V3, rot: V3 = [0, 0, 0], s = 1) {
    return this.at(c, rot, () => {
      switch (kind) {
        case 'shovel':
          this.rod('wood', [0, 0, -0.42], [0, 0, 0.24], 0.016, 6).rod('steel', [0, 0, 0.2], [0, 0, 0.32], 0.02, 6);
          this.slab('steel', [0, 0, 0.43], [0.2, 0.012, 0.24]).slab('steel', [0, 0.012, 0.56], [0.13, 0.012, 0.06]).rod('wood', [-0.05, 0, -0.42], [0.05, 0, -0.42], 0.014, 6);
          break;
        case 'axe':
          this.rod('wood', [0, 0, -0.36], [0, 0, 0.32], 0.016, 6).slab('steel', [0.05, 0, 0.32], [0.19, 0.03, 0.07]).slab('steel', [0.15, 0, 0.32], [0.05, 0.012, 0.13]);
          break;
        case 'sledge':
          this.rod('wood', [0, 0, -0.36], [0, 0, 0.32], 0.016, 6).slab('steel', [0, 0, 0.35], [0.17, 0.065, 0.065], 0.008);
          break;
        case 'pick':
          this.rod('wood', [0, 0, -0.4], [0, 0, 0.36], 0.018, 6).path('steel', [[-0.26, 0, 0.3], [0, 0, 0.4], [0.26, 0, 0.3]], 0.018, 5);
          break;
        case 'bar': this.rod('steel', [0, 0, -0.62], [0, 0, 0.6], 0.014, 6).rod('steel', [0, 0, 0.6], [0, 0.03, 0.72], 0.014, 6, 0.007); break;
        case 'cutters':
          this.rod('steel', [-0.02, 0, -0.32], [-0.012, 0, 0.12], 0.012, 6).rod('steel', [0.02, 0, -0.32], [0.012, 0, 0.12], 0.012, 6).slab('steel', [0, 0, 0.2], [0.075, 0.026, 0.17]);
          break;
        case 'jack':
          this.slab('dark', [0, 0.06, 0], [0.14, 0.13, 0.34], 0.01).rod('steel', [0, 0.06, 0.16], [0, 0.06, 0.32], 0.035, 8).slab('steel', [0, 0.06, -0.2], [0.18, 0.16, 0.04]);
          break;
      }
      const span = kind === 'jack' ? [] : kind === 'bar' ? [-0.4, 0.3] : [-0.24, 0.12];
      for (const z of span) this.slab('base', [0, 0.004, z], [0.06, 0.05, 0.028]);
    }, [s, s, s]);
  }
  jerry(c: V3, rot: V3 = [0, 0, 0], mat: MatKey = 'base') {
    return this.at(c, rot, () => {
      this.slab(mat, [0, 0.23, 0], [0.165, 0.42, 0.34], 0.03).slab(mat, [0, 0.23, 0], [0.173, 0.2, 0.24], [0.785, 0, 0], 0.01);
      for (const x of [-0.05, 0, 0.05]) this.slab(mat, [x, 0.472, 0.02], [0.018, 0.016, 0.17]);
      this.rod('dark', [0, 0.44, -0.12], [0, 0.49, -0.15], 0.025, 7);
    });
  }
  roll(c: V3, len: number, r = 0.1, rot: V3 = [0, 0, 0], mat: MatKey = 'canvas'): this {
    return this.at(c, rot, () => {
      const n = 10, pts: [number, number][] = [[0, -len / 2]];
      for (let i = 0; i <= n; i++) pts.push([r * (i === 0 || i === n ? 0.82 : 0.96 + 0.07 * Math.sin(i * 2.3)), -len / 2 + (len * i) / n]);
      pts.push([0, len / 2]);
      this.spin(mat, pts, 12);
      for (const t of [-0.3, 0.3]) this.spin('dark', [[r * 1.05, len * t - 0.018], [r * 1.08, len * t], [r * 1.05, len * t + 0.018]], 12);
    });
  }
  crate(c: V3, s: V3, rot: V3 = [0, 0, 0], mat: MatKey = 'base') {
    return this.at(c, rot, () => {
      this.slab(mat, [0, s[1] / 2, 0], s, 0.012).slab(mat, [0, s[1] + 0.006, 0], [s[0] + 0.02, 0.018, s[2] + 0.02], 0.006);
      for (const x of [-0.3, 0.3]) this.slab('dark', [x * s[0], s[1] * 0.82, s[2] / 2 + 0.006], [0.03, 0.09, 0.014]);
    });
  }
  whip(c: V3, len = 1.6, lean = 0.12) {
    this.turn('rubber', [[0.045, 0], [0.04, 0.05], [0.022, 0.09], [0.014, 0.13]], 9, c);
    return this.rod('dark', [c[0], c[1] + 0.12, c[2]], [c[0], c[1] + len, c[2] - len * lean], 0.008, 4, 0.003);
  }
  louvres(c: V3, w: number, d: number, n: number, rot: V3 = [0, 0, 0], mat: MatKey = 'paint', tilt = 0.6) {
    return this.at(c, rot, () => {
      this.slab('dark', [0, -0.012, 0], [w, 0.012, d]);
      const t = 0.022;
      this.slab(mat, [0, 0.008, d / 2], [w + t * 2, 0.036, t]).slab(mat, [0, 0.008, -d / 2], [w + t * 2, 0.036, t]);
      this.slab(mat, [w / 2, 0.008, 0], [t, 0.036, d]).slab(mat, [-w / 2, 0.008, 0], [t, 0.036, d]);
      for (let i = 0; i < n; i++) this.block(mat, [0, 0.006, -d / 2 + (d * (i + 0.5)) / n], [w, 0.007, (d / n) * 0.86], 'YZz', {}, [tilt, 0, 0]);
    });
  }
  mesh(c: V3, w: number, d: number, nx: number, nz: number, rot: V3 = [0, 0, 0], mat: MatKey = 'steel') {
    return this.at(c, rot, () => {
      this.slab('dark', [0, -0.012, 0], [w, 0.012, d]);
      for (let i = 0; i <= nx; i++) this.block(mat, [-w / 2 + (w * i) / nx, 0.004, 0], [0.007, 0.008, d], 'XxY');
      for (let i = 0; i <= nz; i++) this.block(mat, [0, 0.008, -d / 2 + (d * i) / nz], [w, 0.008, 0.007], 'YZz');
    });
  }
  fan(c: V3, r: number, blades = 9) {
    this.turn('paint', [[r + 0.05, 0], [r + 0.045, 0.035], [r, 0.045], [r - 0.012, 0.02]], 26, c);
    this.turn('dark', [[r, 0.006], [0.0001, 0.006]], 20, c);
    for (let i = 0; i < blades; i++) this.at([c[0], c[1] + 0.028, c[2]], [0, (i / blades) * Math.PI * 2, 0], () => { this.slab('paint', [0, 0, r / 2], [0.016, 0.016, r]); });
    return this.turn('paint', [[r * 0.24, 0.02], [r * 0.24, 0.045], [r * 0.1, 0.055], [0, 0.055]], 14, c);
  }
  part() { return this.build().get('hull')!; }
}

export function castSkin(rings: V3[][], around = 3, up = 3): THREE.BufferGeometry {
  const n = rings[0].length, cr = (a: number, b: number, c: number, d: number, t: number) =>
    0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  const mixRow = (p: V3, q: V3, r: V3, s: V3, t: number): V3 => [cr(p[0], q[0], r[0], s[0], t), cr(p[1], q[1], r[1], s[1], t), cr(p[2], q[2], r[2], s[2], t)];
  const fine = rings.map((ring) => Array.from({ length: n * around }, (_, k): V3 => {
    const i = Math.floor(k / around), t = (k % around) / around, g = (j: number) => ring[(i + j + n) % n];
    return mixRow(g(-1), g(0), g(1), g(2), t);
  }));
  const rows: V3[][] = [];
  for (let l = 0; l + 1 < fine.length; l++) for (let s = 0; s < up; s++) {
    const g = (j: number): V3[] => fine[Math.min(fine.length - 1, Math.max(0, l + j))]!;
    rows.push(fine[l]!.map((_, k) => mixRow(g(-1)[k]!, g(0)[k]!, g(1)[k]!, g(2)[k]!, s / up)));
  }
  rows.push(fine.at(-1)!);
  const m = n * around, pos: number[] = [], idx: number[] = [];
  for (const row of rows) for (const p of row) pos.push(...p);
  for (let r = 0; r + 1 < rows.length; r++) for (let k = 0; k < m; k++) {
    const a = r * m + k, b = r * m + ((k + 1) % m);
    idx.push(a, b, b + m, a, b + m, a + m);
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
export function crown(ring: V3[], rise: number, steps: number[] = [0.88, 0.55, 0.02]): V3[][] {
  const c = ring.reduce((s, p): V3 => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length, s[2] + p[2] / ring.length], [0, 0, 0] as V3);
  return steps.map((k) => ring.map((p): V3 => [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k + rise * (1 - k * k), c[2] + (p[2] - c[2]) * k]));
}
export function shieldSkin(profile: [number, number][], halfW: number, curl = 0.05, nx = 14, power = 5, back?: number): THREE.BufferGeometry {
  const c = new THREE.SplineCurve(profile.map((p) => new THREE.Vector2(p[0], p[1]))), rows = c.getPoints(profile.length * 3);
  const mid = rows.reduce((s, p) => s + p.x, 0) / rows.length;
  const pos: number[] = [], idx: number[] = [], m = nx + 1;
  for (const p of rows) for (let i = 0; i <= nx; i++) {
    const u = Math.sin(((i / nx) * 2 - 1) * HALF), k = Math.abs(u) ** power;
    pos.push(-u * halfW, mid + (p.x - mid) * (1 - 0.12 * k), p.y - curl * k);
  }
  for (let r = 0; r + 1 < rows.length; r++) for (let i = 0; i < nx; i++) { const a = r * m + i; idx.push(a, a + m + 1, a + 1, a, a + m, a + m + 1); }
  if (back !== undefined) {
    const last = rows.length - 1, rim: number[] = [];
    for (let i = 0; i <= nx; i++) rim.push(i);
    for (let r = 1; r <= last; r++) rim.push(r * m + nx);
    for (let i = nx - 1; i >= 0; i--) rim.push(last * m + i);
    for (let r = last - 1; r > 0; r--) rim.push(r * m);
    const at = pos.length / 3;
    for (const i of rim) pos.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    for (const i of rim) pos.push(pos[i * 3] * 0.985, mid + (pos[i * 3 + 1] - mid) * 0.97, Math.min(back, pos[i * 3 + 2]));
    for (let i = 0; i < rim.length; i++) { const j = (i + 1) % rim.length, n = rim.length; idx.push(at + i, at + j, at + n + j, at + i, at + n + j, at + n + i); }
    const cap = pos.length / 3, n = rim.length;
    for (let i = 0; i < n; i++) { const k = (at + n + i) * 3; pos.push(pos[k], pos[k + 1], pos[k + 2]); }
    pos.push(0, mid, back);
    for (let i = 0; i < n; i++) idx.push(cap + n, cap + i, cap + ((i + 1) % n));
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
export function smoothRing(ring: V3[], around: number, corners: number[] = []): V3[] {
  const n = ring.length, sharp = new Set(corners.map((i) => ((i % n) + n) % n));
  const out: V3[] = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, p1 = ring[i], p2 = ring[j];
    const far = (a: V3, b: V3): V3 => [2 * a[0] - b[0], 2 * a[1] - b[1], 2 * a[2] - b[2]];
    const p0 = sharp.has(i) ? far(p1, p2) : ring[(i + n - 1) % n], p3 = sharp.has(j) ? far(p2, p1) : ring[(j + 1) % n];
    for (let k = 0; k < around; k++) {
      const t = k / around, f = (q: 0 | 1 | 2) => 0.5 * (2 * p1[q] + (p2[q] - p0[q]) * t + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * t * t + (3 * p1[q] - p0[q] - 3 * p2[q] + p3[q]) * t * t * t);
      out.push([f(0), f(1), f(2)]);
    }
  }
  return out;
}
export function lidSkin(ring: V3[], drop = 0): THREE.BufferGeometry {
  const c = ring.reduce((s, p): V3 => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length, s[2] + p[2] / ring.length], [0, 0, 0] as V3), pos: number[] = [];
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]!; pos.push(c[0], c[1] + drop, c[2], ...p, ...q); });
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
export function openTop(s: Shop, rings: V3[][], thick: number, ringR: number, depth: number): void {
  const pull = (p: V3, r: number): V3 => { const l = Math.hypot(p[0], p[2]); return [(p[0] / l) * r, p[1], (p[2] / l) * r]; };
  const inner = rings.map((r) => r.map((p) => pull(p, Math.hypot(p[0], p[2]) - thick)));
  s.add(s.g, 'base', castSkin(inner.map((r) => [...r].reverse()), 1, 1).toNonIndexed());
  s.add(s.g, 'paint', castSkin([rings.at(-1)!, inner.at(-1)!], 1, 1));
  const y0 = rings[0]![0]![1] + 0.004, floor = inner[0]!.map((p): V3 => [p[0], y0, p[2]]);
  s.add(s.g, 'base', castSkin([floor, floor.map((p) => pull(p, ringR))], 1, 1));
  s.turn('dark', [[ringR, y0], [ringR, y0 - depth], [0, y0 - depth]], 28);
}
