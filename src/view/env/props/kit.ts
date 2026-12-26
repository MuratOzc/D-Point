import * as THREE from 'three';
import { lerp } from '../../../core/math.ts';
import { surfaceLayer, type SurfaceLayer } from './assets.ts';

export type P3 = readonly [number, number, number];
export interface Mat { l: number; s: number; c: P3; m: number; tri: boolean; bare: boolean; }
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const rgb = (hex: number): P3 => [lin(((hex >> 16) & 255) / 255), lin(((hex >> 8) & 255) / 255), lin((hex & 255) / 255)];
const GAIN: Partial<Record<SurfaceLayer, number>> = { planks: 2.2, beam: 1.5, corrugated: 1.7, rust: 2.3, rock: 1.7, rock_moss: 1.5 };
export const tinted = (l: SurfaceLayer, hex: number): P3 => { const k = GAIN[l] ?? 1, [r, g, b] = rgb(hex); return [r * k, g * k, b * k]; };
export const mat = (l: SurfaceLayer, s: number, hex = 0xffffff, o: { m?: number; tri?: boolean; bare?: boolean } = {}): Mat => ({ l: surfaceLayer(l), s, c: tinted(l, hex), m: o.m ?? 0, tri: o.tri ?? false, bare: o.bare ?? false });

const RECTS = {
  window: [0, 0, 256, 384], windowBrown: [256, 0, 256, 384], windowBroken: [512, 0, 256, 384], windowSmall: [768, 0, 256, 256], industrial: [0, 384, 256, 256], glass: [256, 384, 256, 256],
  doorGreen: [512, 384, 192, 384], doorBrown: [704, 384, 192, 384], shutter: [896, 256, 128, 384], steelDoor: [0, 640, 256, 384], ribbed: [256, 640, 256, 384], vent: [512, 768, 192, 256], painted: [704, 768, 320, 256], paleWood: [896, 640, 128, 128],
} as const;
export type Fit = keyof typeof RECTS;
export const fitting = (hex = 0xffffff, m = 0): Mat => mat('fittings', 1, hex, { m });
export const fitUv = (f: Fit, u0 = 0, v0 = 0, u1 = 1, v1 = 1): number[] => {
  const [x, y, w, h] = RECTS[f], e = 2, a = (x + e + (w - 2 * e) * u0) / 1024, b = (x + e + (w - 2 * e) * u1) / 1024, t = 1 - (y + e + (h - 2 * e) * (1 - v1)) / 1024, d = 1 - (y + e + (h - 2 * e) * (1 - v0)) / 1024;
  return [a, d, b, d, b, t, a, t];
};

export interface Opening { x: number; y: number; w: number; h: number; f: Fit; sill?: Mat | null; lintel?: Mat | null; shutters?: P3 | null; frame?: P3; }
interface QuadOpts { uv?: readonly number[]; along?: P3; off?: readonly [number, number]; ao?: number; n?: readonly P3[]; }

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3(), _u = new THREE.Vector3(), _v = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4();

export class Kit {
  readonly pos: number[] = [];
  readonly nrm: number[] = [];
  readonly uv: number[] = [];
  readonly dat: number[] = [];
  readonly col: number[] = [];
  readonly idx: number[] = [];
  occ: (x: number, y: number, z: number) => number = (_x, y) => 1 - 0.4 * Math.exp(-Math.max(0, y) * 2.2);
  private readonly stack: THREE.Matrix4[] = [];
  private frame = new THREE.Matrix4();
  get tris(): number { return this.idx.length / 3; }
  push(x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0) {
    this.stack.push(this.frame);
    this.frame = this.frame.clone().multiply(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(pitch, yaw, roll, 'YXZ')), _v.set(1, 1, 1)));
    return this;
  }
  aim(a: P3, b: P3) {
    _a.set(...a); _b.set(...b);
    const x = new THREE.Vector3().subVectors(_b, _a), l = x.length();
    x.divideScalar(l);
    const up = Math.abs(x.y) > 0.98 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), z = new THREE.Vector3().crossVectors(x, up).normalize(), y = new THREE.Vector3().crossVectors(z, x);
    this.stack.push(this.frame);
    this.frame = this.frame.clone().multiply(_m.makeBasis(x, y, z).setPosition(_a));
    return l;
  }
  pop() { this.frame = this.stack.pop()!; return this; }
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, m: Mat, ao = 1) {
    _p.set(x, y, z).applyMatrix4(this.frame);
    _n.set(nx, ny, nz).transformDirection(this.frame);
    const i = this.pos.length / 3, o = Math.max(0, Math.min(1, ao * this.occ(_p.x, _p.y, _p.z)));
    this.pos.push(_p.x, _p.y, _p.z);
    this.nrm.push(_n.x, _n.y, _n.z);
    this.uv.push(u, v);
    this.dat.push(m.l, Math.round(o * 255), m.tri ? 255 : Math.round(m.m * 200), m.bare ? 255 : 0);
    this.col.push(m.c[0], m.c[1], m.c[2]);
    return i;
  }
  poly(pts: readonly P3[], m: Mat, o: QuadOpts = {}) {
    const n = new THREE.Vector3(), p0 = pts[0];
    for (let i = 1; i < pts.length - 1; i++) { const p = pts[i], q = pts[i + 1]; n.add(_a.set(p[0] - p0[0], p[1] - p0[1], p[2] - p0[2]).cross(_b.set(q[0] - p0[0], q[1] - p0[1], q[2] - p0[2]))); }
    if (n.lengthSq() < 1e-14) return;
    n.normalize();
    if (o.along) _v.set(...o.along); else if (Math.abs(n.y) > 0.95) _v.set(0, 0, -1); else _v.set(0, 1, 0);
    _v.addScaledVector(n, -_v.dot(n));
    if (_v.lengthSq() < 1e-4) _v.set(Math.abs(n.x) < 0.9 ? 1 : 0, 0, Math.abs(n.x) < 0.9 ? 0 : 1).addScaledVector(n, -(Math.abs(n.x) < 0.9 ? n.x : n.z));
    _v.normalize();
    _u.crossVectors(_v, n);
    const U = _u.clone(), V = _v.clone(), [ou, ov] = o.off ?? [0, 0], first = this.pos.length / 3;
    pts.forEach((p, i) => {
      const nn = o.n?.[i], u = o.uv ? o.uv[i * 2] : (p[0] * U.x + p[1] * U.y + p[2] * U.z) / m.s + ou, v = o.uv ? o.uv[i * 2 + 1] : (p[0] * V.x + p[1] * V.y + p[2] * V.z) / m.s + ov;
      this.vert(p[0], p[1], p[2], nn ? nn[0] : n.x, nn ? nn[1] : n.y, nn ? nn[2] : n.z, u, v, m, o.ao ?? 1);
    });
    for (let i = 1; i < pts.length - 1; i++) this.idx.push(first, first + i, first + i + 1);
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, m: Mat, o: { along?: 0 | 1 | 2; skip?: string; ao?: number; j?: number; seed?: number; taper?: number } = {}) {
    const a = w / 2, b = h / 2, c = d / 2, skip = o.skip ?? '', al: P3 | undefined = o.along === undefined ? undefined : [o.along === 0 ? 1 : 0, o.along === 1 ? 1 : 0, o.along === 2 ? 1 : 0];
    const s = o.seed ?? 0, t = 1 - (o.taper ?? 0), jit = (i: number) => (o.j ? (((Math.sin((s * 7.13 + i) * 12.9898) * 43758.5453) % 1) * o.j) : 0);
    const v = (i: number): P3 => {
      const tx = i & 2 ? t : 1;
      return [x + (i & 1 ? a : -a) * tx + jit(i * 3), y + (i & 2 ? b : -b) + jit(i * 3 + 1), z + (i & 4 ? c : -c) * tx + jit(i * 3 + 2)];
    };
    const p = [0, 1, 2, 3, 4, 5, 6, 7].map(v), off: [number, number] = [(s * 0.371) % 1, (s * 0.619) % 1], q = { along: al, off, ao: o.ao };
    if (!skip.includes('Z')) this.poly([p[4]!, p[5]!, p[7]!, p[6]!], m, q);
    if (!skip.includes('z')) this.poly([p[1]!, p[0]!, p[2]!, p[3]!], m, q);
    if (!skip.includes('X')) this.poly([p[5]!, p[1]!, p[3]!, p[7]!], m, q);
    if (!skip.includes('x')) this.poly([p[0]!, p[4]!, p[6]!, p[2]!], m, q);
    if (!skip.includes('Y')) this.poly([p[6]!, p[7]!, p[3]!, p[2]!], m, q);
    if (!skip.includes('y')) this.poly([p[0]!, p[1]!, p[5]!, p[4]!], m, { ...q, ao: (o.ao ?? 1) * 0.6 });
  }
  beam(a: P3, b: P3, w: number, h: number, m: Mat, o: { ao?: number; seed?: number; caps?: boolean } = {}) {
    const l = this.aim(a, b);
    this.box(l / 2, 0, 0, l, h, w, m, { along: 0, ao: o.ao, seed: o.seed ?? a[0] * 3.1 + b[2], skip: o.caps === false ? 'xX' : '' });
    this.pop();
  }
  tube(pts: readonly P3[], r: number | readonly number[], sides: number, m: Mat, o: { caps?: boolean; ao?: number } = {}): void {
    const rad = (i: number) => (typeof r === 'number' ? r : r[i]), rings: number[] = [];
    let along = 0;
    const ref = new THREE.Vector3(), t = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), reps = Math.max(1, Math.round((2 * Math.PI * rad(0)) / m.s));
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      t.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      ref.set(Math.abs(t.y) > 0.9 ? 1 : 0, Math.abs(t.y) > 0.9 ? 0 : 1, 0);
      x.crossVectors(ref, t).normalize(); y.crossVectors(t, x);
      if (i) along += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]);
      rings.push(this.pos.length / 3);
      const slope = pts.length > 1 ? (rad(Math.max(0, i - 1)) - rad(Math.min(pts.length - 1, i + 1))) / Math.max(1e-3, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])) : 0;
      for (let k = 0; k <= sides; k++) {
        const g = (k / sides) * Math.PI * 2, c = Math.cos(g), s = Math.sin(g), nx = x.x * c + y.x * s, ny = x.y * c + y.y * s, nz = x.z * c + y.z * s;
        this.vert(p[0] + nx * rad(i), p[1] + ny * rad(i), p[2] + nz * rad(i), nx + t.x * slope, ny + t.y * slope, nz + t.z * slope, (k / sides) * reps, along / m.s, m, o.ao ?? 1);
      }
    });
    for (let i = 1; i < rings.length; i++) for (let k = 0; k < sides; k++) {
      const a = rings[i - 1]! + k, b = rings[i]! + k;
      this.idx.push(a, a + 1, b + 1, a, b + 1, b);
    }
    if (o.caps === false) return;
    for (const [i, dir] of [[0, -1], [pts.length - 1, 1]] as const) {
      if (rad(i) < 0.004) continue;
      const base = rings[i]!, ring: P3[] = [];
      const inv = this.frame.clone().invert();
      for (let k = 0; k < sides; k++) { const j = base + (dir > 0 ? k : sides - 1 - k); _p.set(this.pos[j * 3]!, this.pos[j * 3 + 1]!, this.pos[j * 3 + 2]!).applyMatrix4(inv); ring.push([_p.x, _p.y, _p.z]); }
      this.poly(ring, m, { ao: o.ao });
    }
  }
  prism(out: readonly (readonly [number, number])[], z0: number, z1: number, m: Mat, o: { edge?: Mat; back?: boolean; front?: boolean; ao?: number } = {}) {
    if (o.front !== false) this.poly(out.map(([x, y]) => [x, y, z1] as P3), m, { ao: o.ao });
    if (o.back !== false) this.poly([...out].reverse().map(([x, y]) => [x, y, z0] as P3), m, { ao: o.ao });
    for (let i = 0; i < out.length; i++) {
      const a = out[i], b = out[(i + 1) % out.length];
      this.poly([[a[0], a[1], z1], [a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1]], o.edge ?? m, { ao: o.ao });
    }
  }
  wall(w: number, h: number, m: Mat, ops: readonly Opening[], o: { lod?: number; depth?: number; base?: number } = {}) {
    const depth = o.depth ?? 0.16, base = o.base ?? 0, fine = !o.lod;
    const cut = fine ? ops : [];
    const xs = [...new Set([0, w, ...cut.flatMap((p) => [p.x - p.w / 2, p.x + p.w / 2])])].sort((a, b) => a - b);
    const ys = [...new Set([base, h, ...(h > 1.6 ? [0.55, h - 0.5] : []), ...cut.flatMap((p) => [p.y, p.y + p.h])])].filter((y) => y >= base && y <= h).sort((a, b) => a - b);
    for (let j = 0; j < ys.length - 1; j++) {
      let run = -1;
      for (let i = 0; i < xs.length; i++) {
        const solid = i < xs.length - 1 && !cut.some((p) => { const cx = (xs[i] + xs[i + 1]) / 2, cy = (ys[j] + ys[j + 1]) / 2; return Math.abs(cx - p.x) < p.w / 2 && cy > p.y && cy < p.y + p.h; });
        if (solid && run < 0) run = i;
        if (!solid && run >= 0) { this.poly([[xs[run], ys[j], 0], [xs[i], ys[j], 0], [xs[i], ys[j + 1], 0], [xs[run], ys[j + 1], 0]], m); run = -1; }
      }
    }
    for (const p of ops) {
      const x0 = p.x - p.w / 2, x1 = p.x + p.w / 2, y0 = p.y, y1 = p.y + p.h, fm: Mat = { ...fitting(), c: p.frame ?? [1, 1, 1] };
      if (!fine) { this.poly([[x0, y0, 0.03], [x1, y0, 0.03], [x1, y1, 0.03], [x0, y1, 0.03]], fm, { uv: fitUv(p.f), ao: 0.85 }); }
      else {
        const d = -depth;
        this.poly([[x0, y0, 0], [x0, y0, d], [x0, y1, d], [x0, y1, 0]], m, { ao: 0.75 });
        this.poly([[x1, y0, d], [x1, y0, 0], [x1, y1, 0], [x1, y1, d]], m, { ao: 0.75 });
        this.poly([[x0, y1, 0], [x0, y1, d], [x1, y1, d], [x1, y1, 0]], m, { ao: 0.5 });
        this.poly([[x0, y0, 0], [x1, y0, 0], [x1, y0, d], [x0, y0, d]], m, { ao: 0.8 });
        this.poly([[x0, y0, d], [x1, y0, d], [x1, y1, d], [x0, y1, d]], fm, { uv: fitUv(p.f), ao: 0.88 });
        if (p.sill) this.box(p.x, y0 - 0.04, 0.03, p.w + 0.22, 0.09, 0.2, p.sill, { skip: 'z' });
        if (p.lintel) this.box(p.x, y1 + 0.11, -0.02, p.w + 0.34, 0.22, 0.1, p.lintel, { along: 0, skip: 'z', seed: p.x });
      }
      if (p.shutters && fine) {
        const sm: Mat = { ...fitting(), c: p.shutters }, sw = p.w * 0.5;
        for (const s of [-1, 1]) {
          const hx = p.x + s * (p.w / 2 + 0.02);
          this.push(hx, y0, 0.05, s * 0.12);
          const a = s < 0 ? -sw : 0, b = a + sw;
          this.poly([[a, 0, 0.035], [b, 0, 0.035], [b, p.h, 0.035], [a, p.h, 0.035]], sm, { uv: fitUv('shutter') });
          this.box((a + b) / 2, p.h / 2, 0.015, sw, p.h, 0.036, { ...fitting(), c: [p.shutters[0] * 0.7, p.shutters[1] * 0.7, p.shutters[2] * 0.7] }, { skip: 'Zz' });
          this.pop();
        }
      } else if (p.shutters) {
        const sw = p.w * 0.5, sm: Mat = { ...fitting(), c: p.shutters };
        for (const s of [-1, 1]) { const a = p.x + (s < 0 ? -p.w / 2 - sw : p.w / 2); this.poly([[a, y0, 0.04], [a + sw, y0, 0.04], [a + sw, y1, 0.04], [a, y1, 0.04]], sm, { uv: fitUv('shutter') }); }
      }
    }
  }
  broken(w: number, thick: number, top: (x: number) => number, m: Mat, inner: Mat, core: Mat, ops: readonly { x: number; y: number; w: number; h: number }[], step = 0.5, base = -0.6) {
    const cuts = [0, w, ...ops.flatMap((p) => [p.x - p.w / 2, p.x + p.w / 2])];
    for (let x = step; x < w - step * 0.4; x += step) if (!cuts.some((c) => Math.abs(c - x) < step * 0.4)) cuts.push(x);
    const xs = [...new Set(cuts)].filter((x) => x >= 0 && x <= w).sort((a, b) => a - b), t = xs.map((x) => Math.max(0.05, top(x))), z = thick / 2;
    type Span = [number, number, number, number, boolean];
    const spans: Span[][] = [];
    for (let i = 0; i < xs.length - 1; i++) {
      const cx = (xs[i] + xs[i + 1]) / 2, a = t[i], b = t[i + 1], out: Span[] = [];
      let from = base;
      for (const op of ops.filter((p) => Math.abs(cx - p.x) < p.w / 2).sort((p, q) => p.y - q.y)) {
        if (Math.min(a, b) <= from + 0.12) break;
        out.push([from, from, Math.min(op.y, a), Math.min(op.y, b), true]);
        from = op.y + op.h;
      }
      if (!out.length || Math.min(a, b) > from + 0.12) out.push([from, from, a, b, true]);
      spans.push(out);
    }
    for (let i = 0; i < spans.length; i++) for (const [b0, b1, t0, t1] of spans[i]) {
      const x0 = xs[i], x1 = xs[i + 1], k = 0.55;
      const face = (za: number, mm: Mat, flip: boolean): void => {
        const mids0 = b0 < 0 && t0 > k + 0.1 && t1 > k + 0.1 ? [[b0, b1, k, k], [k, k, t0, t1]] : [[b0, b1, t0, t1]];
        for (const [p, q, r, s] of mids0 as [number, number, number, number][]) this.poly(flip ? [[x1, q, za], [x0, p, za], [x0, r, za], [x1, s, za]] : [[x0, p, za], [x1, q, za], [x1, s, za], [x0, r, za]], mm);
      };
      face(z, m, false); face(-z, inner, true);
      this.poly([[x0, t0, z], [x1, t1, z], [x1, t1, -z], [x0, t0, -z]], core);
      if (b0 > 0) this.poly([[x0, b0, -z], [x1, b1, -z], [x1, b1, z], [x0, b0, z]], core, { ao: 0.6 });
      const near = (j: number, left: boolean): boolean => (spans[j] ?? []).some((s) => Math.abs((left ? s[1] : s[0]) - (left ? b0 : b1)) < 0.01 && (left ? s[3] : s[2]) >= (left ? t0 : t1) - 0.01);
      if (!near(i - 1, true)) this.poly([[x0, b0, -z], [x0, b0, z], [x0, t0, z], [x0, t0, -z]], core, { ao: 0.8 });
      if (!near(i + 1, false)) this.poly([[x1, b1, z], [x1, b1, -z], [x1, t1, -z], [x1, t1, z]], core, { ao: 0.8 });
    }
  }
  sheet(nu: number, nv: number, f: (u: number, v: number) => P3, m: Mat, o: { size?: readonly [number, number]; ao?: number; flip?: boolean; off?: readonly [number, number]; swap?: boolean } = {}) {
    const first = this.pos.length / 3, e = 1e-3, [su, sv] = o.size ?? [1, 1], [ou, ov] = o.off ?? [0, 0];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = f(u, v), n = new THREE.Vector3();
      for (let inset = 0; inset < 0.2 && n.lengthSq() < 1e-18; inset += 0.04) {
        const s = lerp(u, 0.5, inset), t = lerp(v, 0.5, inset), a = f(Math.min(1, s + e), t), b = f(Math.max(0, s - e), t), c = f(s, Math.min(1, t + e)), d = f(s, Math.max(0, t - e));
        n.crossVectors(_a.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]), _b.set(c[0] - d[0], c[1] - d[1], c[2] - d[2]));
      }
      n.normalize().multiplyScalar(o.flip ? -1 : 1);
      const tu = (u * su) / m.s + ou, tv = (v * sv) / m.s + ov;
      this.vert(p[0], p[1], p[2], n.x, n.y, n.z, o.swap ? tv : tu, o.swap ? tu : tv, m, o.ao ?? 1);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = first + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      if (o.flip) this.idx.push(a, d, b, a, c, d); else this.idx.push(a, b, d, a, d, c);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.pos.length / 3, nn = new Int8Array(n * 4), cc = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { nn[i * 4 + k] = Math.round(this.nrm[i * 3 + k] * 127); cc[i * 4 + k] = Math.round(Math.sqrt(Math.min(4, this.col[i * 3 + k])) * 127.5); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nn, 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('aDat', new THREE.BufferAttribute(new Uint8Array(this.dat), 4));
    g.setAttribute('aTint', new THREE.BufferAttribute(cc, 4, true));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.idx), 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}
