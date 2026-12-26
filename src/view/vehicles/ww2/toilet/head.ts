import * as THREE from 'three';
import type { V3 } from '../../../../core/types/ids.ts';
import { castHead } from './cast.ts';
import { EYE, EYE_R, HINGE, LID_R, clamp, fbm, flesh, lipLine, normal, noise, slit, step, type P3 } from './flesh.ts';

export const SIZE = 0.148, MID: P3 = [0, -7, 0];
export const place = (p: P3): V3 => [(p[0] - MID[0]) * SIZE, (p[1] - MID[1]) * SIZE, (p[2] - MID[2]) * SIZE];
export const HINGE_AT = place(HINGE), EYE_AT = (k: 1 | -1): V3 => place([EYE[0] * k - 0.13, EYE[1] - 0.03 * k, EYE[2]]), EYE_SIZE = EYE_R * SIZE;
type Pull = P3;
const { sin, cos, hypot, abs, PI } = Math;

class Soup {
  readonly pos: number[] = []; readonly nor: number[] = []; readonly uv: number[] = []; readonly col: number[] = []; readonly pull: number[] = []; readonly idx: number[] = [];
  corner(p: P3, n: P3, uv: readonly [number, number], col: P3, pull: Pull): number { this.pos.push(...p); this.nor.push(...n); this.uv.push(...uv); this.col.push(...col); this.pull.push(...pull); return this.pos.length / 3 - 1; }
  sheet(at: (u: number, v: number) => P3, nu: number, nv: number, col: (u: number, v: number) => P3, pull: Pull, flip = false): void {
    const base = this.pos.length / 3, P = Array.from({ length: (nu + 1) * (nv + 1) }, (_, k) => at((k % (nu + 1)) / nu, Math.floor(k / (nu + 1)) / nv)), e = 1e-3;
    P.forEach((p, k) => {
      const u = (k % (nu + 1)) / nu, v = Math.floor(k / (nu + 1)) / nv, a = at(u + e, v), b = at(u - e, v), c = at(u, v + e), d = at(u, v - e), x = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], y = [c[0] - d[0], c[1] - d[1], c[2] - d[2]], n: P3 = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = (hypot(...n) || 1) * (flip ? -1 : 1);
      this.corner(p, [n[0] / l, n[1] / l, n[2] / l], [u, v], col(u, v), pull);
    });
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; this.idx.push(...(flip ? [a, c, b, b, c, d] : [a, b, c, b, d, c])); }
  }
  ribbon(pts: readonly P3[], up: readonly P3[], wide: (t: number) => number, col: P3, u: readonly [number, number], pull: Pull): void {
    const base = this.pos.length / 3, n = pts.length;
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], N = up[i], s: P3 = [d[1] * N[2] - d[2] * N[1], d[2] * N[0] - d[0] * N[2], d[0] * N[1] - d[1] * N[0]], l = hypot(...s) || 1, t = i / (n - 1), w = wide(t) / 2;
      for (const k of [-1, 1]) { const o = (k * w) / l, m: P3 = [N[0] + (s[0] / l) * k * 0.35, N[1] + (s[1] / l) * k * 0.35, N[2] + (s[2] / l) * k * 0.35], q = hypot(...m); this.corner([p[0] + s[0] * o, p[1] + s[1] * o, p[2] + s[2] * o], [m[0] / q, m[1] / q, m[2] / q], [k < 0 ? u[0] : u[1], 1 - t], col, pull); }
      if (i) { const c = base + i * 2; this.idx.push(c - 2, c - 1, c, c - 1, c + 1, c); }
    });
  }
  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), at = new Float32Array(this.pos.length);
    for (let i = 0; i < at.length; i++) at[i] = (this.pos[i] - MID[i % 3]) * SIZE;
    for (const [name, list, z] of [['position', at, 3], ['normal', this.nor, 3], ['store', this.uv, 2], ['color', this.col, 3], ['pull', this.pull, 3]] as const) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(list), z));
    return g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.idx), 1));
  }
}

export function headSkin(): THREE.BufferGeometry {
  const c = castHead(1.55), g = new THREE.BufferGeometry(), pos = c.pos.map((v, i) => (v - MID[i % 3]) * SIZE);
  for (const [name, list, z] of [['position', pos, 3], ['normal', c.nor, 3], ['store', c.uv, 2], ['pull', c.pull, 3]] as const) g.setAttribute(name, new THREE.BufferAttribute(list, z));
  return g.setIndex(new THREE.BufferAttribute(c.idx, 1));
}

const pow = (v: number, e: number) => Math.sign(v) * abs(v) ** e, seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const arch = (x: number): number => 8.05 - 0.17 * x * x;
const smile = (x: number) => -7.55 + 0.86 * (lipLine(x) + 7.55);
export function mouthGear(): THREE.BufferGeometry {
  const s = new Soup(), rnd = seeded(77);
  const row = (wide: readonly number[], tall: number, low: boolean) => {
    const all = wide.reduce((a, b) => a + b, 0), pull: Pull = [low ? 1 : 0, 1, 0];
    let run = -all / 2;
    for (const [i, w] of wide.entries()) {
      let x = 0;
      for (let q = 0, a = run + w / 2; q < 40; q++) x += (a / 40) / hypot(1, 0.34 * x);
      run += w;
      const turn = Math.atan(0.34 * x) + (rnd() - 0.5) * 0.42, tilt = (rnd() - 0.5) * 0.2, h = tall * (0.84 + 0.26 * rnd()) * (1 - 0.02 * abs(x) ** 1.6), side = abs(i - (wide.length - 1) / 2), dog = !low && side > 2 && side < 3 ? 1 : 0, top = smile(x) + (low ? -0.3 : -0.2) - (rnd() - 0.5) * 0.2 - dog * 0.1, z0 = arch(x) - (low ? 0.38 : 0) + (rnd() - 0.5) * 0.26, dirt = rnd(), way = low ? -1 : 1;
      s.sheet((u, v) => {
        const a = -u * PI * 2, b = (v - 0.5) * PI, k = (sin(b) + 1) / 2, W = (w / 2) * (1.07 - 0.2 * (1 - k) ** 1.2 - dog * 0.42 * k ** 3), D = 0.2 + 0.22 * (1 - k), c = Math.sqrt(Math.max(0, cos(b))), X = pow(cos(a), 0.62) * W * c, Z = pow(sin(a), 0.8) * D * c - 0.12 * k ** 2, Y = (0.5 - pow(sin(b), 0.62) * 0.5) * h * way + X * tilt;
        return [x + X * cos(turn) - Z * sin(turn) * -1, top + Y, z0 - X * sin(turn) + Z * cos(turn)];
      }, 16, 12, (u, v) => {
        const k = (sin((v - 0.5) * PI) + 1) / 2, root = (1 - k) ** 2.2, edge = abs(cos(u * PI * 2)) ** 6 * 0.5, stain = clamp(0.12 + root * 0.95 + edge * 0.5 + 0.75 * dirt * (1 - 0.6 * k) + 0.25 * noise(x * 9 + u * 5, v * 7, 3), 0, 1);
        return [0.52 - 0.33 * stain, 0.42 - 0.33 * stain, 0.235 - 0.2 * stain];
      }, pull, !low);
    }
    const reach = 4.25, gum = low ? -1 : 1;
    s.sheet((u, v) => {
      const x = (u * 2 - 1) * reach, bump = abs(sin(u * PI * wide.length)), a = v * PI * 0.92 + 0.1, y = smile(x) + gum * (tall * (0.72 - 0.0 * abs(x)) - (low ? 0.3 : 0.2) * gum * 1 + 0.16 * bump);
      return [x, y + gum * (0.62 - 0.62 * cos(a)), arch(x) - (low ? 0.38 : 0) - 0.12 + 0.34 * sin(a) * (0.8 + 0.25 * bump)];
    }, 96, 10, (u, v) => { const n = fbm(u * 30, v * 4, 2); return [0.36 + 0.14 * n, 0.07 + 0.09 * n, 0.07 + 0.08 * n]; }, pull, low);
  };
  row([0.62, 0.66, 0.68, 0.72, 0.68, 0.84, 0.86, 0.66, 0.74, 0.66, 0.68, 0.6], 1.12, false);
  row([0.62, 0.64, 0.64, 0.66, 0.56, 0.54, 0.52, 0.55, 0.57, 0.66, 0.64, 0.66, 0.6], 0.92, true);
  s.sheet((u, v) => { const a = -u * PI * 2, b = v * PI, w = Math.max(0, sin(b)) ** 0.7, z = 3.4 - 4.0 * cos(b); return [cos(a) * w * (1.9 - 0.1 * z * 0.3), -9.15 + 0.32 * Math.sqrt(Math.max(0, z)) + (sin(a) > 0 ? sin(a) * 0.62 - 0.3 * Math.exp(-((cos(a) * w * 5) ** 2)) : sin(a) * 0.8) * w, z]; }, 28, 20, (u, v) => { const n = noise(u * 40, v * 40, 1); return [0.44 + 0.1 * n, 0.15 + 0.08 * n, 0.14 + 0.07 * n]; }, [1, 1, 0]);
  for (const k of [1, -1]) s.sheet((u, v) => { const a = -u * PI * 2, b = v * PI; return [k * (EYE[0] - 1.52) - 0.13 + cos(a) * sin(b) * 0.17, -0.1 + cos(b) * -0.2, 7.05 + sin(a) * sin(b) * 0.25]; }, 12, 8, () => [0.5, 0.2, 0.18], [0, 1, 0]);
  return s.done();
}

const hairline = (x: number, y: number, z: number) => { const side = abs(x); return z > 0.5 ? y - (8.1 + 1.9 * step(1.4, 3.8, side) - 5.2 * step(4.6, 7.2, side)) + 0.28 * (8.6 - Math.min(z, 8.6)) * 0.4 : y + 5.4 - 1.3 * step(-3, 0.5, z) * 3.4; };
export const hairy = (x: number, y: number, z: number): number => step(-0.7, 1.1, hairline(x, y, z) + 1.6 * (fbm(x * 0.9, y * 0.9, z * 0.9) - 0.5)) * (1 - 0.55 * step(9.2, 11.2, y) * step(-7, -1, z));
function onto(p: P3, off: number): [P3, P3] { const n = normal(...p, 0.12), d = off - flesh(...p); return [[p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d], n]; }

export function hairCards(): THREE.BufferGeometry {
  const s = new Soup(), rnd = seeded(4242);
  let made = 0;
  for (let i = 0; i < 16000 && made < 1750; i++) {
    const a = rnd() * PI * 2, up = rnd() * 1.75 - 0.75, r = Math.sqrt(Math.max(0, 1 - up * up));
    if (abs(up) > 1) continue;
    let [p, n] = onto(onto(onto([sin(a) * r * 9.5, 3 + up * 9, -1 + cos(a) * r * 10.5], 0.02)[0], 0.02)[0], 0.02);
    if (p[1] < -5 || rnd() > hairy(...p) * 1.05 - 0.05 || hypot(abs(p[0]) - 7.4, (p[1] + 1.2) * 0.62, (p[2] + 0.8)) < 1.95) continue;
    made++;
    const top = step(6, 10, p[1]), part = p[0] - 2.4, long = (3.4 + 3.4 * rnd() + 2.2 * top + (rnd() < 0.09 ? 4.5 : 0)) * (p[1] < 0 ? 0.62 : 1), segs = 6, clump = fbm(p[0] * 0.7, p[1] * 0.7, p[2] * 0.7, 2) - 0.5;
    let d: P3 = [(part > 0 ? 0.75 : -0.9) * (0.35 + top) + clump * 1.6 + (rnd() - 0.5) * 0.5, -0.5 + 0.5 * top, (p[2] > 2 ? 0.55 : -0.35) + (rnd() - 0.5) * 0.7];
    const pts: P3[] = [], ns: P3[] = [], h = long / segs, lift = 0.1 + 0.32 * rnd() ** 2, stray = rnd() < 0.16 ? 0.55 : 0.12;
    for (let q = 0; q <= segs; q++) {
      const t = q / segs, along = d[0] * n[0] + d[1] * n[1] + d[2] * n[2], rise = 0.34 * (1 - t) ** 2 + stray * 0.25 - 0.05;
      d = [d[0] - n[0] * (along - rise), d[1] - n[1] * (along - rise) - 0.24, d[2] - n[2] * (along - rise)];
      const w = 1.7 * (0.1 + stray); d[0] += (noise(p[0] * 0.8, p[1] * 0.8, i * 0.01) - 0.5) * w; d[2] += (noise(p[1] * 0.8, p[2] * 0.8, i * 0.01 + 9) - 0.5) * w;
      const l = hypot(...d) || 1; d = [d[0] / l, d[1] / l, d[2] / l];
      pts.push(p); ns.push(n);
      p = [p[0] + d[0] * h, p[1] + d[1] * h, p[2] + d[2] * h];
      const gap = flesh(...p); n = normal(...p, 0.2);
      if (gap < lift * (0.4 + t)) { const o = lift * (0.4 + t) - gap; p = [p[0] + n[0] * o, p[1] + n[1] * o, p[2] + n[2] * o]; }
    }
    const lane = Math.floor(rnd() * 4), shade = 0.7 + 0.6 * rnd(), grey = rnd() < 0.1 ? 0.05 : 0, wide = 0.5 + 0.62 * rnd();
    s.ribbon(pts, ns, (t) => wide * (0.75 + 0.35 * sin(PI * t)) * (1 - 0.45 * t), [0.042 * shade + grey, 0.026 * shade + grey * 0.9, 0.015 * shade + grey * 0.75], [lane / 4 + 0.004, (lane + 1) / 4 - 0.004], [0, 1, 0]);
  }
  return s.done();
}
export function bristles(): THREE.BufferGeometry {
  const s = new Soup(), rnd = seeded(991), ink: P3 = [0.022, 0.015, 0.011];
  for (const k of [1, -1]) {
    for (let i = 0; i < 260; i++) {
      const t = rnd() ** 0.9, x = 0.75 + 5.0 * t, mid = 1.75 + 1.25 * sin(PI * (0.1 + 0.62 * t)) - 0.55 * t ** 3, y = mid + (rnd() - 0.5) * 0.95 * (1 - 0.65 * t), [p, n] = onto(onto([k * x, y, 9.6 - 0.09 * x * x], 0)[0], -0.03), long = (0.55 + 0.55 * rnd()) * (1 - 0.25 * t), a = (t < 0.18 ? 1.15 : 0.42 - 0.75 * t) + (rnd() - 0.5) * 0.7 - (y > mid ? 0.45 : -0.1);
      const d: P3 = [k * cos(a), sin(a), 0], q = (f: number): P3 => { const o = onto([p[0] + d[0] * long * f, p[1] + d[1] * long * f - 0.12 * f * f, p[2] - 0.03 * f], 0.02 + 0.26 * f * (1 - 0.6 * f))[0]; return o; };
      s.ribbon([p, q(0.5), q(1)], [n, n, n], (f) => 0.05 * (1 - 0.85 * f), ink, [0, 1], [0, 1, 0]);
    }
    for (const low of [false, true]) for (let i = 0; i < (low ? 20 : 36); i++) {
      const ex = ((i + rnd() * 0.8) / (low ? 20 : 36)) * 3.0 - 1.5, ax = EYE[0] + ex;
      let y = low ? -1.4 : 1.6;
      for (let q = 0; q < 60 && slit(ax, y) > 0.0; q++) y += low ? 0.03 : -0.03;
      if (slit(ax, y) > 0.05) continue;
      const r2 = LID_R ** 2 - ex * ex - y * y, z = EYE[2] + Math.sqrt(Math.max(0, r2)) - 0.02, way = low ? -1 : 1, long = (low ? 0.24 : 0.5) * (0.7 + 0.5 * rnd()), px = k * ax - 0.13, fan = ex * 0.32 * k + (rnd() - 0.5) * 0.12, q = (f: number): P3 => [px + fan * long * f * 1.6, y + way * (0.02 + long * (0.1 * f + 0.75 * f * f)), z + long * (0.95 * f - 0.3 * f * f)], pull: Pull = [0, 1, low ? 0 : k];
      s.ribbon([q(0), q(0.35), q(0.7), q(1)], [[0, way, 0.3], [0, way, 0.3], [0, way * 0.5, 0.8], [0, 0, 1]], (f) => 0.045 * (1 - 0.8 * f), ink, [0, 1], pull);
    }
  }
  return s.done();
}
export function eyeball(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 40, 28).rotateX(PI / 2), p = g.getAttribute('position'), uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    const r = hypot(p.getX(i), p.getY(i)), out = p.getZ(i) > 0 ? 1 + 0.07 * step(0.56, 0.3, r) : 1, a = Math.atan2(p.getY(i), p.getX(i)), q = (Math.acos(clamp(p.getZ(i), -1, 1)) / PI) ** 0.75 / 1.45;
    uv.setXY(i, 0.5 + cos(a) * q * 0.7, 0.5 + sin(a) * q * 0.7);
    p.setXYZ(i, p.getX(i) * out * EYE_SIZE, p.getY(i) * out * EYE_SIZE, p.getZ(i) * out * EYE_SIZE);
  }
  g.computeVertexNormals();
  g.setAttribute('store', uv).deleteAttribute('uv');
  return g;
}
