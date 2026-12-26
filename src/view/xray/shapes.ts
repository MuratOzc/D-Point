import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { V3 } from '../../core/types/ids.ts';

export const MAX_PARTS = 72;
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1);
const Z = new THREE.Vector3(0, 0, 1);

export class Sketch {
  readonly geos: THREE.BufferGeometry[] = [];
  part = 0;

  add(color: number, geo: THREE.BufferGeometry, m?: THREE.Matrix4) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (m) g.applyMatrix4(m);
    const n = g.getAttribute('position').count;
    const col = new Uint8Array(n * 3), id = new Float32Array(n).fill(this.part);
    const [r, gr, b] = [color >> 16, (color >> 8) & 255, color & 255];
    for (let i = 0; i < n; i++) { col[i * 3] = r; col[i * 3 + 1] = gr; col[i * 3 + 2] = b; }
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    g.setAttribute('tint', new THREE.BufferAttribute(col, 3, true));
    g.setAttribute('part', new THREE.BufferAttribute(id, 1));
    this.geos.push(g);
    return this;
  }
  box(color: number, c: V3, s: V3, rot: V3 = [0, 0, 0]) {
    return this.add(color, new THREE.BoxGeometry(s[0], s[1], s[2]), at(c, rot));
  }
  rod(color: number, a: V3, b: V3, ra: number, rb = ra, seg = 12) {
    const d = _v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
    const g = new THREE.CylinderGeometry(rb, ra, len, seg, 1).rotateX(Math.PI / 2).translate(0, 0, len / 2);
    _q.setFromUnitVectors(Z, d.divideScalar(len || 1));
    return this.add(color, g, new THREE.Matrix4().compose(new THREE.Vector3(...a), _q, _s));
  }
  limb(color: number, a: V3, b: V3, ra: number, rb = ra, seg = 9) {
    this.rod(color, a, b, ra, rb, seg);
    return this.ball(color, a, [ra, ra, ra], seg).ball(color, b, [rb, rb, rb], seg);
  }
  ball(color: number, c: V3, r: V3, seg = 10, rot: V3 = [0, 0, 0]) {
    return this.add(color, new THREE.SphereGeometry(1, seg, Math.max(5, Math.round(seg * 0.6))).scale(r[0], r[1], r[2]), at(c, rot));
  }
  turned(color: number, pts: [number, number][], m?: THREE.Matrix4, seg = 14) {
    return this.add(color, lathe(pts, seg), m);
  }
  ring(color: number, c: V3, r: number, tube: number, rot: V3 = [0, 0, 0], seg = 28) {
    return this.add(color, new THREE.TorusGeometry(r, tube, 6, seg), at(c, rot));
  }
  pipe(color: number, pts: V3[], r: number, seg = 6) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.3);
    return this.add(color, new THREE.TubeGeometry(curve, Math.max(4, pts.length * 5), r, seg, false));
  }
  fit(from: number, c: V3, s: V3, keep = false) {
    const list = this.geos.slice(from), box = this.bounds(from);
    const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    let k = [s[0] / (size.x || 1), s[1] / (size.y || 1), s[2] / (size.z || 1)];
    if (keep) k = Array(3).fill(Math.min(...k)) as number[];
    const m = new THREE.Matrix4().makeTranslation(...(c as [number, number, number]))
      .multiply(new THREE.Matrix4().makeScale(k[0], k[1], k[2]))
      .multiply(new THREE.Matrix4().makeTranslation(-mid.x, -mid.y, -mid.z));
    for (const g of list) g.applyMatrix4(m);
    return this;
  }
  bounds(from: number) {
    const box = new THREE.Box3();
    for (const g of this.geos.slice(from)) { g.computeBoundingBox(); box.union(g.boundingBox!); }
    return box;
  }
  centre(from: number) {
    const c = this.bounds(from).getCenter(new THREE.Vector3());
    return this.move(from, new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
  }
  move(from: number, m: THREE.Matrix4) {
    for (const g of this.geos.slice(from)) g.applyMatrix4(m);
    return this;
  }
  merged() {
    if (!this.geos.length) return null;
    const g = mergeGeometries(this.geos, false);
    this.geos.length = 0;
    return g;
  }
}

export function at(c: V3, rot: V3 = [0, 0, 0], s = 1): THREE.Matrix4 {
  return new THREE.Matrix4().compose(new THREE.Vector3(...c), new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ')), new THREE.Vector3(s, s, s));
}

export function lathe(pts: [number, number][], seg = 14): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [];
  const segN = pts.slice(1).map((b, i): [number, number] => {
    const a = pts[i], dr = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dr, dz) || 1;
    return [dz / l, -dr / l];
  });
  const join = (i: number, side: 0 | 1): [number, number] => {
    const own = segN[i], other = segN[side ? i + 1 : i - 1];
    if (!other || own[0] * other[0] + own[1] * other[1] < 0.82) return own;
    const x = own[0] + other[0], y = own[1] + other[1], l = Math.hypot(x, y) || 1;
    return [x / l, y / l];
  };
  for (let i = 0; i < segN.length; i++) {
    const a = pts[i], b = pts[i + 1], na = join(i, 0), nb = join(i, 1);
    for (let k = 0; k < seg; k++) {
      const t0 = (k / seg) * Math.PI * 2, t1 = ((k + 1) / seg) * Math.PI * 2;
      const v = (p: [number, number], n: [number, number], t: number) => {
        pos.push(Math.cos(t) * p[0], Math.sin(t) * p[0], p[1]);
        nor.push(Math.cos(t) * n[0], Math.sin(t) * n[0], n[1]);
      };
      if (a[0] > 1e-5) { v(a, na, t0); v(a, na, t1); v(b, nb, t0); }
      if (b[0] > 1e-5) { v(a, na, t1); v(b, nb, t1); v(b, nb, t0); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
