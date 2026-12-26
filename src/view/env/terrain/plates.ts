import * as THREE from 'three';
import { Rng, clamp } from '../../../core/math.ts';
import type { VehicleState } from '../../../core/types/state.ts';
import { getDef } from '../../../content/index.ts';
import type { IceMap } from './iceMap.ts';

export type Outline = [x: number, z: number][];
const BIG = { corners: 15, count: 260 }, SMALL = { corners: 7, count: 640 };
const verts = (n: number) => 6 * n + 2;
const FLOATS = 0.06, REACH = 160, STILL_S = 45, G = 9.81;

interface Plate {
  slot: number; big: boolean; on: boolean;
  p: THREE.Vector3; q: THREE.Quaternion; v: THREE.Vector3; w: THREE.Vector3;
  r: number; thick: number; phase: number; born: number; turned: 1 | -1; aground: boolean; still: boolean;
}
export const areaOf = (o: Outline): number => { let a = 0; o.forEach(([x, z], i) => { const [u, w] = o[(i + 1) % o.length]; a += x * w - u * z; }); return Math.abs(a) / 2; };
const middle = (o: Outline): [number, number] => {
  let a = 0, x = 0, z = 0;
  o.forEach(([x0, z0], i) => { const [x1, z1] = o[(i + 1) % o.length], k = x0 * z1 - x1 * z0; a += k; x += (x0 + x1) * k; z += (z0 + z1) * k; });
  return Math.abs(a) < 1e-6 ? o[0] : [x / (3 * a), z / (3 * a)];
};
export function shatter(o: Outline, rng: Rng, most: () => number, out: Outline[] = []): Outline[] {
  const n = o.length;
  if (n < 4 || areaOf(o) <= most()) { out.push(o); return out; }
  let i = 0, j = 0, best = Infinity;
  for (let t = 0; t < 7; t++) {
    const a = rng.int(n), b = (a + Math.floor(n / 2) + rng.int(3) - 1 + n) % n;
    if (Math.min((b - a + n) % n, (a - b + n) % n) < 2) continue;
    const l = Math.hypot(o[a][0] - o[b][0], o[a][1] - o[b][1]);
    if (l < best) { best = l; i = a; j = b; }
  }
  if (best === Infinity) { out.push(o); return out; }
  const [ax, az] = o[i], [bx, bz] = o[j], cut: Outline = [];
  for (let t = 1; t <= 3; t++) { const f = t / 4 + rng.range(-0.06, 0.06), k = rng.range(-0.11, 0.11); cut.push([ax + (bx - ax) * f - (bz - az) * k, az + (bz - az) * f + (bx - ax) * k]); }
  const walk = (a: number, b: number): Outline => { const l: Outline = [o[a]!]; for (let k = a; k !== b;) { k = (k + 1) % n; l.push(o[k]!); } return l; };
  shatter([...walk(i, j), ...[...cut].reverse()], rng, most, out);
  return shatter([...walk(j, i), ...cut], rng, most, out);
}
function trim(o: Outline, most: number): Outline {
  const l = [...o];
  while (l.length > most) {
    let at = 0, least = Infinity;
    l.forEach(([x, z], i) => { const [ax, az] = l[(i + l.length - 1) % l.length], [bx, bz] = l[(i + 1) % l.length], a = Math.abs((x - ax) * (bz - az) - (bx - ax) * (z - az)); if (a < least) { least = a; at = i; } });
    l.splice(at, 1);
  }
  return l;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
interface Hull { x: number; z: number; y: number; top: number; fx: number; fz: number; hw: number; hl: number; vx: number; vz: number; }

export class Plates {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  readonly pose: THREE.DataTexture;
  private readonly poses: Float32Array<ArrayBuffer>;
  private readonly plates: Plate[] = [];
  private readonly map: IceMap;
  private readonly top: number;
  private readonly water: number;
  private readonly hulls: Hull[] = [];
  private time = 0;
  private readonly next = { big: 0, small: 0 };
  constructor(map: IceMap, material: THREE.Material, pose: { value: THREE.Texture | null }, top: number, water: number) {
    this.map = map;
    this.top = top;
    this.water = water;
    const n = BIG.count + SMALL.count, total = BIG.count * verts(BIG.corners) + SMALL.count * verts(SMALL.corners), g = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['aFrom', 2], ['aIce', 3]] as const) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(total * size), size).setUsage(THREE.DynamicDrawUsage));
    const index: number[] = [];
    for (let s = 0, o = 0; s < n; s++) {
      const m = s < BIG.count ? BIG.corners : SMALL.corners;
      for (let i = 0; i < m; i++) {
        const j = (i + 1) % m, a = o + 2 * m + 2 + i * 4;
        index.push(o, o + 1 + i, o + 1 + j, o + m + 1, o + m + 2 + j, o + m + 2 + i, a, a + 2, a + 3, a, a + 3, a + 1);
      }
      o += verts(m);
      this.plates.push({ slot: s, big: s < BIG.count, on: false, p: new THREE.Vector3(), q: new THREE.Quaternion(), v: new THREE.Vector3(), w: new THREE.Vector3(), r: 0, thick: 0, phase: 0, born: 0, turned: 1, aground: false, still: false });
    }
    g.setIndex(index);
    this.poses = new Float32Array(n * 8);
    this.pose = new THREE.DataTexture(this.poses, 2, n, THREE.RGBAFormat, THREE.FloatType);
    this.pose.needsUpdate = true;
    pose.value = this.pose;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    this.mesh.name = 'ice plates';
  }
  clear() {
    for (const p of this.plates) p.on = false;
    this.poses.fill(0);
    this.pose.needsUpdate = true;
    this.mesh.visible = false;
  }
  add(outline: Outline, thick: number, rng: Rng) {
    const area = areaOf(outline), big = area > 0.5, kind = big ? BIG : SMALL;
    if (outline.length < 3 || area < 0.004) return null;
    const from = big ? 0 : BIG.count, at = big ? this.next.big++ % BIG.count : this.next.small++ % SMALL.count, p = this.plates[from + at], [cx, cz] = middle(outline), o = trim(outline, kind.corners);
    if (o.reduce((s, [x, z], i) => { const [u, w] = o[(i + 1) % o.length]; return s + x * w - u * z; }, 0) > 0) o.reverse();
    this.shape(p, o, cx, cz, thick, rng);
    Object.assign(p, { on: true, r: Math.sqrt(area / Math.PI), thick, phase: rng.range(0, 6.28), born: this.time, turned: 1, aground: false, still: false });
    p.p.set(cx, this.top - thick / 2, cz);
    p.q.identity();
    p.v.set(0, 0, 0);
    p.w.set(0, 0, 0);
    this.mesh.visible = true;
    return p;
  }
  private shape(p: Plate, o: Outline, cx: number, cz: number, thick: number, rng: Rng) {
    const n = o.length, m = p.big ? BIG.corners : SMALL.corners, first = p.big ? p.slot * verts(BIG.corners) : BIG.count * verts(BIG.corners) + (p.slot - BIG.count) * verts(SMALL.corners), g = this.mesh.geometry;
    const pos = g.getAttribute('position') as THREE.BufferAttribute, nor = g.getAttribute('normal') as THREE.BufferAttribute, src = g.getAttribute('aFrom') as THREE.BufferAttribute, ice = g.getAttribute('aIce') as THREE.BufferAttribute;
    let v = first;
    const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, kind: number, edge: number) => { pos.setXYZ(v, x, y, z); nor.setXYZ(v, nx, ny, nz); src.setXY(v, cx + x, cz + z); ice.setXYZ(v++, kind, p.slot, edge); };
    const at = (i: number): [number, number] => { const [x, z] = o[Math.min(i, n - 1)]; return [(x - cx) * 0.985, (z - cz) * 0.985]; }, h = thick / 2, lean = o.map(() => rng.range(0.9, 1.03)), low = (i: number): [number, number] => { const [x, z] = at(i), k = lean[Math.min(i, n - 1)]; return [x * k, z * k]; };
    let inner = Infinity;
    for (let i = 0; i < n; i++) { const [ax, az] = at(i), [bx, bz] = at((i + 1) % n), l = Math.hypot(bx - ax, bz - az); if (l > 1e-3) inner = Math.min(inner, Math.abs(ax * bz - bx * az) / l); }
    put(0, h, 0, 0, 1, 0, 1, inner);
    for (let i = 0; i < m; i++) { const [x, z] = at(i); put(x, h, z, 0, 1, 0, 1, 0); }
    put(0, -h, 0, 0, -1, 0, 3, inner);
    for (let i = 0; i < m; i++) { const [x, z] = low(i); put(x, -h, z, 0, -1, 0, 3, 0); }
    for (let i = 0; i < m; i++) {
      const j = i + 1 < n ? i + 1 : i < n ? 0 : n - 1, [ax, az] = at(i), [bx, bz] = at(j), [cx1, cz1] = low(i), [dx, dz] = low(j), l = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l, nz = (bx - ax) / l, s = nx * ax + nz * az < 0 ? -1 : 1;
      put(ax, h, az, nx * s, 0.12, nz * s, 2, 0);
      put(bx, h, bz, nx * s, 0.12, nz * s, 2, 0);
      put(cx1, -h, cz1, nx * s, -0.12, nz * s, 2, 1);
      put(dx, -h, dz, nx * s, -0.12, nz * s, 2, 1);
    }
    for (const a of [pos, nor, src, ice]) { a.addUpdateRange(first * a.itemSize, verts(m) * a.itemSize); a.needsUpdate = true; }
  }
  rest(p: Plate, rng: Rng) {
    p.p.y = this.water + FLOATS - p.thick / 2;
    p.p.x += rng.range(-0.25, 0.25);
    p.p.z += rng.range(-0.25, 0.25);
    p.q.setFromAxisAngle(_a.set(rng.range(-1, 1), rng.range(-3, 3), rng.range(-1, 1)).normalize(), rng.range(-0.12, 0.12));
    if (p.r < 0.6 && rng.chance(0.3)) { p.turned = -1; p.q.premultiply(_q.setFromAxisAngle(_b.set(1, 0, 0), Math.PI)); }
  }
  private gather(vehicles: Iterable<VehicleState>) {
    this.hulls.length = 0;
    for (const v of vehicles) {
      if (this.map.field(v.pos.x, v.pos.z) < 0 || Math.abs(v.pos.y - this.top) > 6) continue;
      const { dims } = getDef(v.defId);
      _a.set(0, 0, 1).applyQuaternion(v.quat);
      const l = Math.hypot(_a.x, _a.z) || 1;
      this.hulls.push({ x: v.pos.x, z: v.pos.z, y: v.pos.y, top: v.pos.y + dims[1], fx: _a.x / l, fz: _a.z / l, hw: dims[0] / 2, hl: (dims[2] / 2) * Math.max(0.5, l), vx: v.vel.x, vz: v.vel.z });
    }
  }
  update(eye: THREE.Vector3, dt: number, vehicles: Iterable<VehicleState>) {
    this.time += dt;
    if (!this.mesh.visible) return;
    this.gather(vehicles);
    const awake = this.plates.filter((p) => p.on && (!p.still || (Math.abs(p.p.x - eye.x) < REACH && Math.abs(p.p.z - eye.z) < REACH) || this.hulls.some((h) => Math.hypot(h.x - p.p.x, h.z - p.p.z) < 12)));
    const steps = Math.min(3, Math.max(1, Math.ceil(dt * 50))), h = Math.min(dt, 0.06) / steps;
    for (let s = 0; s < steps; s++) for (const p of awake) this.step(p, h);
    this.part(awake);
    for (const p of awake) {
      const o = p.slot * 8;
      this.poses.set([p.q.x, p.q.y, p.q.z, p.q.w, p.p.x, p.p.y, p.p.z, 1], o);
      p.still = this.time - p.born > STILL_S;
    }
    if (awake.length) this.pose.needsUpdate = true;
  }
  private step(p: Plate, h: number) {
    const { p: at, v, w, q } = p, depth = this.map.into(at.x, at.z), over = depth <= 0;
    if (p.aground && over) return;
    p.aground = false;
    const small = 1 / (0.35 + p.r), up = _a.copy(UP).applyQuaternion(q);
    let level = this.water + FLOATS - p.thick / 2 + 0.012 * Math.sin(this.time * 1.3 + p.phase);
    if (at.y > level + 0.25 && (at.y > this.top || !over)) {
      v.y -= G * h;
      if (v.y < 0 && over && at.y + v.y * h < this.top + p.thick * 0.5) {
        at.y = this.top + p.thick * 0.5 - 0.01;
        q.setFromUnitVectors(UP, _b.set(0, Math.sign(up.y) || 1, 0)).multiply(_q.setFromAxisAngle(UP, p.phase));
        p.aground = true;
        return;
      }
    } else {
      let press = false;
      for (const c of this.hulls) {
        const dx = at.x - c.x, dz = at.z - c.z, a = dx * c.fx + dz * c.fz, b = dx * c.fz - dz * c.fx, ia = c.hl + p.r * 0.8 - Math.abs(a), ib = c.hw + p.r * 0.8 - Math.abs(b);
        if (ia <= 0 || ib <= 0 || c.top < this.water || c.y > this.top + 0.3) continue;
        const side = ib < ia, k = Math.min(ia, ib), sx = side ? c.fz * Math.sign(b) : c.fx * Math.sign(a), sz = side ? -c.fx * Math.sign(b) : c.fz * Math.sign(a), push = Math.min(1, k / 0.6);
        v.x += (sx * 2.4 * push - (v.x - c.vx * 0.6) * 1.5) * h;
        v.z += (sz * 2.4 * push - (v.z - c.vz * 0.6) * 1.5) * h;
        w.x += -sz * 5.5 * push * small * h;
        w.z += sx * 5.5 * push * small * h;
        if (Math.abs(a) < c.hl && Math.abs(b) < c.hw) { level = Math.min(level, c.y - p.thick / 2 - 0.05); press = true; }
      }
      const wet = clamp((level + 0.35 - at.y) / 0.35, 0, 1.6);
      v.y += ((level - at.y) * (press ? 60 : 34) - v.y * (press ? 7 : 3.2)) * Math.min(1, wet) * h;
      const keep = Math.exp(-0.75 * h);
      v.x *= keep;
      v.z *= keep;
      if (Math.abs(up.y) > 0.08) p.turned = up.y > 0 ? 1 : -1;
      _b.set(0, p.turned, 0);
      _c.crossVectors(up, _b).multiplyScalar((18 * small + 4) * h);
      w.add(_c);
      w.multiplyScalar(Math.exp(-(1.3 + 0.25 * p.r) * h));
      w.x += 0.05 * Math.sin(this.time * 0.9 + p.phase) * small * h;
      w.z += 0.05 * Math.cos(this.time * 1.1 + p.phase * 1.7) * small * h;
      if (depth < Math.min(p.r * 0.6, 0.5)) {
        const e = 0.35, gx = this.map.into(at.x + e, at.z) - this.map.into(at.x - e, at.z), gz = this.map.into(at.x, at.z + e) - this.map.into(at.x, at.z - e), l = Math.hypot(gx, gz);
        if (l > 1e-3) { const k = (Math.min(p.r * 0.6, 0.5) - depth) * 3.2 * h; v.x += (gx / l) * k; v.z += (gz / l) * k; }
      }
    }
    at.addScaledVector(v, h);
    const t = w.length() * h;
    if (t > 1e-6) q.premultiply(_q.setFromAxisAngle(_c.copy(w).normalize(), t)).normalize();
  }
  private part(list: readonly Plate[]) {
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.aground || this.time - a.born > STILL_S) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j], dx = b.p.x - a.p.x, r = (a.r + b.r) * 0.82;
        if (b.aground || dx > r || dx < -r) continue;
        const dz = b.p.z - a.p.z, d2 = dx * dx + dz * dz;
        if (d2 >= r * r || d2 < 1e-6 || Math.abs(a.p.y - b.p.y) > 0.3) continue;
        const d = Math.sqrt(d2), k = ((r - d) / d) * 0.012, ma = b.r / (a.r + b.r), mb = 1 - ma;
        a.v.x -= dx * k * ma; a.v.z -= dz * k * ma;
        b.v.x += dx * k * mb; b.v.z += dz * k * mb;
      }
    }
  }
  dispose() { this.mesh.geometry.dispose(); this.pose.dispose(); }
}
