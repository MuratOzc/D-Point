import * as THREE from 'three';
import type { V3 } from '../../../core/types/ids.ts';
import { fin, secAt, secPoint, type Body } from '../../../content/air/lines.ts';
import { add, mix, norm, ringAngle, type AirBuilder, type Shape, type Style } from './build.ts';

type P2 = [number, number];
const TAU = Math.PI * 2;

export const rectShape = (x: number, y: number, w: number, h: number, color: number): Shape => {
  const p: P2[] = [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]];
  const n = Math.max(1, Math.round(w / Math.max(h, 0.05))), tris: P2[][] = [];
  for (let i = 0; i < n; i++) {
    const a = x - w / 2 + (w * i) / n, b = x - w / 2 + (w * (i + 1)) / n;
    tris.push([[a, p[0]![1]], [b, p[0]![1]], [b, p[2]![1]]], [[a, p[0]![1]], [b, p[2]![1]], [a, p[2]![1]]]);
  }
  return { tris, color };
};
const DARK: Style = { mat: 'dark' };
const STEEL: Style = { mat: 'steel' };
export const HOT = { metal: 0.6, soot: 0.95 } as const;
export const c = (color: number, a?: number): Style => ({ mat: 'decal', color, a });

export function duct(b: AirBuilder, body: Body, zLip: number, depth: number, o: { front?: boolean; shrink?: number; lip?: Style; lipR?: number; face?: Style; wall?: Style } = {}): void {
  const s = secAt(body, zLip), k = o.shrink ?? 0.94, dir = o.front === false ? 1 : -1, end = zLip + dir * depth;
  const inner: Body = [{ ...s, w: s.w * k, t: s.t * k, b: s.b * k }, { ...s, z: end, w: s.w * k * 0.92, t: s.t * k * 0.92, b: s.b * k * 0.92 }].sort((p, q) => p.z - q.z);
  const wall = o.wall ?? { mat: 'dark' as const };
  b.loft(inner, { ...wall, inside: true, step: depth / 7, seg: 9, paint: wall.color === undefined ? undefined : (z) => ({ ...wall, color: darken(wall.color!, 0.8 * (1 - Math.abs(z - zLip) / depth) ** 1.6 + 0.06) }) });
  const f = o.face ?? DARK, pts = Array.from({ length: 28 }, (_, i) => secPoint(inner[dir < 0 ? 0 : 1]!, (i / 28) * TAU));
  b.poly(pts, [s.x, s.y, zLip], f);
  const r = o.lipR ?? 0.018, n = 36, rows: V3[][] = [];
  for (let i = 0; i <= n; i++) {
    const a = ringAngle(s, ((i % n) / n) * 4), p = secPoint({ ...s, w: s.w * (1 + k) / 2, t: s.t * (1 + k) / 2, b: s.b * (1 + k) / 2 }, a);
    const o2 = norm([p[0] - s.x, p[1] - s.y, 0]), h = ((1 - k) / 2) * Math.min(s.w, s.t) + 0.002;
    rows.push(Array.from({ length: 6 }, (_, j) => { const q = (j / 6) * TAU; return add([p[0], p[1], zLip - dir * Math.cos(q) * r], o2, Math.sin(q) * h); }));
  }
  b.rings(rows, o.lip ?? {}, false);
}

export function nozzle(b: AirBuilder, p: V3, r0: number, r1: number, len: number, petals = 16, tint = 0x6b665f): void {
  const [x, y, z] = p, rad = (k: number) => r0 + (r1 - r0) * (k * 0.5 + k * k * 0.5), at = (a: number, r: number, k: number): V3 => [x + Math.cos(a) * r, y + Math.sin(a) * r, z - len * k];
  const rows = [0, 0.1, 0.55, 0.62, 1], heat = [1.05, 0.95, 0.7, 0.55];
  b.lathe(c(darken(tint, 0.8), HOT.metal), [[r0 - 0.012, z - len * 0.07], [r0 + 0.014, z - len * 0.06], [r0 + 0.014, z + 0.01], [r0 - 0.01, z + 0.03]], [x, y, 0], [0, 0, 0], petals * 2);
  for (let i = 0; i < petals; i++) {
    const w = TAU / petals, mid = i * w;
    for (const [half, sink, tone] of [[0.4, 0, 1], [0.56, 0.014, 0.62]] as const) for (let k = 0; k < rows.length - 1; k++) {
      const ring = (q: number): V3[] => { const r = rad(q) - sink; return [at(mid - w * half + (sink ? w / 2 : 0), r, q), at(mid + (sink ? w / 2 : 0), r + (sink ? 0 : 0.008), q), at(mid + w * half + (sink ? w / 2 : 0), r, q)]; };
      const [f, g] = [ring(rows[k]), ring(rows[k + 1]!)], st = c(darken(tint, heat[k]! * tone * (0.92 + 0.16 * ((i * 7) % 5) * 0.25)), HOT.metal), away = at(mid, r0 * 9, rows[k]!);
      b.poly([f[0]!, f[1]!, g[1]!, g[0]!], away, st);
      b.poly([f[1]!, f[2]!, g[2]!, g[1]!], away, st);
    }
  }
  b.lathe(c(darken(tint, 0.5), HOT.metal), [[r1 - 0.03, z - len + 0.012], [r1 - 0.012, z - len - 0.006], [r1 + 0.004, z - len + 0.012]], [x, y, 0], [0, 0, 0], petals * 2);
  b.prim(tubeIn(r0 - 0.03, r1 - 0.03, len, 32), c(0x5a4f45, HOT.soot), [x, y, z - len / 2]);
  b.prim(tubeIn(r0 - 0.05, r0 - 0.03, 0.9, 32), c(0x2c2621, HOT.soot), [x, y, z + 0.45]);
  b.disc(c(0x1b1c1a, HOT.soot), [x, y, z + 0.8], r0, [0, Math.PI, 0], 28);
  for (const k of [0.32, 0.58, 0.82]) b.ringFlat(c(0x4b423a, HOT.metal), [x, y, z + 0.6], r0 * k - 0.016, r0 * k + 0.016, [0, Math.PI, 0], 28);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; b.rod(c(0x3f3831, HOT.soot), [x + Math.cos(a) * r0 * 0.2, y + Math.sin(a) * r0 * 0.2, z + 0.62], [x + Math.cos(a) * r0 * 0.88, y + Math.sin(a) * r0 * 0.88, z + 0.62], 0.014, 0.014, 6); }
  b.lathe(c(0x3a332d, HOT.metal), [[0, z + 0.3], [r0 * 0.12, z + 0.36], [r0 * 0.22, z + 0.7]], [x, y, 0], [0, 0, 0], 18);
}
function tubeIn(r0: number, r1: number, len: number, seg: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r0, r1, len, seg, 1, true).rotateX(Math.PI / 2);
  const ix = g.index!;
  for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); }
  const n = g.getAttribute('normal');
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}
export const darken = (hex: number, k: number): number => (Math.min(255, ((hex >> 16) & 255) * k) << 16) | (Math.min(255, ((hex >> 8) & 255) * k) << 8) | Math.min(255, (hex & 255) * k);

export function burner(b: AirBuilder, p: V3, r: number, len: number, depth = 1.4): void {
  b.node('burner', p, [0, 0, 1], 1, () => {
    const shell = (z0: number, z1: number, radius: (k: number) => number, tone: (k: number) => V3) => {
      const n = 26, m = 24, pos: number[] = [], nor: number[] = [], idx: number[] = [], col: number[] = [];
      for (let i = 0; i <= n; i++) {
        const k = i / n, rr = radius(k), t = tone(k);
        for (let j = 0; j <= m; j++) {
          const a = (j / m) * TAU;
          pos.push(Math.cos(a) * rr, Math.sin(a) * rr, z0 + (z1 - z0) * k);
          nor.push(Math.cos(a), Math.sin(a), 0);
          col.push(...t, 1);
          if (i < n && j < m) { const q = i * (m + 1) + j; idx.push(q, q + 1, q + m + 2, q, q + m + 2, q + m + 1); }
        }
      }
      b.raw('burn', pos, nor, col, idx, p);
    };
    const glow = (v: V3, k: number): V3 => [v[0] * k, v[1] * k, v[2] * k], beads = (k: number, n: number): number => Math.max(0, Math.cos(k * n * TAU)) ** 3;
    shell(depth, 0, () => r * 0.97, (k) => glow([1, 0.36, 0.1], 2.6 * (1 - k * 0.6)));
    shell(0.1, -len, (k) => r * (0.98 + 0.12 * k) * (1 - k ** 2.4), (k) => glow([0.62, 0.2, 0.1], (1 - k) ** 2 * 0.9));
    shell(0.3, -len * 0.62, (k) => r * 0.62 * (1 - k ** 1.7) * (0.75 + 0.25 * beads(k, 5)), (k) => glow([0.8, 0.5, 0.42], (1 - k) ** 1.3 * (0.5 + 2 * beads(k, 5))));
    const rows = 9, m = 48, pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
    for (let i = 0; i <= rows; i++) {
      const q = i / rows;
      for (let j = 0; j <= m; j++) {
        const a = (j / m) * TAU, streak = 1 + 0.16 * q * Math.cos(a * 12);
        pos.push(Math.cos(a) * r * q * 1.02, Math.sin(a) * r * q * 1.02, depth);
        nor.push(0, 0, -1);
        col.push(...glow([1, 0.66 - q * 0.26, 0.4 - q * 0.29], (5.2 - 3.1 * q * q) * streak), 1);
        if (i < rows && j < m) { const v = i * (m + 1) + j; idx.push(v, v + m + 2, v + 1, v, v + m + 1, v + m + 2); }
      }
    }
    b.raw('burn', pos, nor, col, idx, p);
  });
}

export function propeller(b: AirBuilder, p: V3, o: { r: number; blades: number; chord: number; root: number; spinner?: [number, number][]; spinStyle?: Style; spinBands?: (Style | null)[]; blade?: number; tip?: number; hub?: boolean; dir?: 1 | -1; twist?: [number, number]; square?: boolean }): void {
  const dir = o.dir ?? 1;
  if (o.spinner) b.lathe(o.spinStyle ?? {}, [...o.spinner].reverse().map(([r, z]) => [r, z] as [number, number]), p, [0, 0, 0], 28, o.spinBands ? [...o.spinBands].reverse() : undefined);
  if (o.hub) b.lathe({ mat: 'steel' }, [[0.16, -0.12], [0.17, 0.05], [0.11, 0.12], [0.1, 0.26], [0.07, 0.34], [0, 0.36]], p, [0, 0, 0], 18);
  b.node('prop', p, [0, 0, 1], 26 * dir, () => {
    const [t0, t1] = o.twist ?? [58, 20];
    for (let i = 0; i < o.blades; i++) {
      const a = (i / o.blades) * TAU + 0.3, rad: V3 = [Math.cos(a), Math.sin(a), 0], tan: V3 = [-Math.sin(a) * dir, Math.cos(a) * dir, 0];
      const rows: V3[][] = [], N = 14;
      for (let k = 0; k <= N; k++) {
        const f = k / N, r = o.root + (o.r - o.root) * f;
        const grow = Math.min(1, 0.32 + f * 3.4), tipR = o.square ? Math.min(1, 0.72 + (1 - f) * 6) : Math.sqrt(Math.max(0.02, 1 - Math.max(0, (f - 0.72) / 0.28) ** 2.2));
        const ch = o.chord * grow * tipR, th = 0.012 + 0.06 * (1 - f) ** 3 + ch * 0.05;
        const be = ((t0 + (t1 - t0) * f ** 0.6) * Math.PI) / 180;
        const cd: V3 = [tan[0] * Math.cos(be), tan[1] * Math.cos(be), Math.sin(be)], nd: V3 = [-tan[0] * Math.sin(be), -tan[1] * Math.sin(be), Math.cos(be)];
        const base = add(p, rad, r);
        rows.push([[0.5, 0], [0.25, 0.8], [-0.1, 0.9], [-0.5, 0], [-0.1, -0.35], [0.25, -0.35]].map(([u, v]) => add(add(base, cd, u! * ch), nd, v! * th * 0.6)));
      }
      const cut = N - 1;
      b.rings(rows.slice(0, cut + 1), { mat: 'decal', color: o.blade ?? 0x1c1d1e });
      b.rings(rows.slice(cut), { mat: 'decal', color: o.tip ?? 0xd8b23a });
    }
  });
  b.node('propdisc', add(p, [0, 0, 0.02]), [0, 0, 1], 7 * dir, () => propDisc(b, add(p, [0, 0, 0.02]), o));
}
function propDisc(b: AirBuilder, p: V3, o: { r: number; blades: number; chord: number; root: number; dir?: 1 | -1; tip?: number }): void {
  const m = 16 * o.blades, pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], tip = new THREE.Color(o.tip ?? 0xd8b23a);
  const rows = [0, 0.12, 0.3, 0.55, 0.8, 0.915, 0.93, 0.985, 1].map((f) => ({ f, r: o.root + (o.r - o.root) * f }));
  rows.forEach(({ f, r }, i) => {
    const cover = Math.min(0.75, (o.blades * o.chord * 0.62) / (Math.PI * 2 * r)), edge = f >= 1 ? 0 : f === 0 ? 0.4 : 1, tint = f >= 0.93;
    for (let j = 0; j <= m; j++) {
      const a = (j / m) * TAU, u = ((j / 16) % 1) - 0.5, smear = Math.exp(-u * u * 30);
      pos.push(Math.cos(a) * r, Math.sin(a) * r, 0);
      nor.push(0, 0, 1);
      if (tint) col.push(tip.r * 0.55, tip.g * 0.55, tip.b * 0.55); else col.push(0.028, 0.029, 0.03);
      col.push(edge * cover * (0.42 + 1.05 * smear));
      if (i < rows.length - 1 && j < m) { const q = i * (m + 1) + j; idx.push(q, q + m + 2, q + 1, q, q + m + 1, q + m + 2); }
    }
  });
  b.raw('blur', pos, nor, col, idx, p);
}

export function wheel(b: AirBuilder, p: V3, r: number, w: number, tilt: V3 = [0, 0, 0]): void {
  const rot: V3 = [tilt[0], Math.PI / 2 + tilt[1], tilt[2]], rim = c(0x9aa0a1), g = 0.985;
  b.lathe({ mat: 'rubber' }, [[r * 0.56, -w * 0.4], [r * 0.7, -w * 0.5], [r * 0.86, -w * 0.5], [r * 0.96, -w * 0.36], [r, -w * 0.2], [r * g, -w * 0.17], [r * g, -w * 0.13], [r, -w * 0.1], [r, w * 0.1], [r * g, w * 0.13], [r * g, w * 0.17], [r, w * 0.2], [r * 0.96, w * 0.36], [r * 0.86, w * 0.5], [r * 0.7, w * 0.5], [r * 0.56, w * 0.4]], p, rot, 30);
  for (const s of [-1, 1]) {
    const row: P2[] = [[r * 0.57, 0.42], [r * 0.52, 0.42], [r * 0.48, 0.28], [r * 0.26, 0.2], [r * 0.2, 0.38], [r * 0.1, 0.42], [0, 0.42]].map(([q, z]) => [q!, z! * w * s]);
    b.lathe(rim, s > 0 ? row : row.reverse(), p, rot, 22);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, q = r * 0.37; b.disc(c(0x26282a), [p[0] + s * w * 0.262, p[1] + Math.cos(a) * q, p[2] + Math.sin(a) * q], r * 0.055, [0, (s * Math.PI) / 2, 0], 8); }
  }
}
export function gearLeg(b: AirBuilder, top: V3, axle: V3, r: number, w: number, o: { wheels?: 1 | 2 | 4; inset?: number; fork?: boolean; brace?: V3; dia?: number; color?: number } = {}): void {
  const n = o.wheels ?? 1, d = o.dia ?? 0.055, off = o.inset ?? w * 0.75, foot = n > 1 ? axle : o.fork ? add(axle, [0, r * 1.22, 0]) : add(axle, [-off, 0, 0]);
  const at = (t: number, z = 0) => add(mix(top, foot, t), [0, 0, z]), k = at(0.55), white = c(o.color ?? 0xb9bdbb), chrome = c(0xe2e5e6, 0.5);
  b.rod(white, top, k, d * 1.15, d * 1.15, 14);
  b.rod(white, at(0.5), at(0.57), d * 1.4, d * 1.4, 14);
  b.rod(chrome, k, foot, d * 0.78, d * 0.78, 14);
  b.rod(white, at(0.52, -d), at(0.72, -d * 3.2), d * 0.34);
  b.rod(white, at(0.72, -d * 3.2), at(0.95, -d * 0.6), d * 0.34);
  b.sphere(STEEL, at(0.72, -d * 3.2), d * 0.45, [1.6, 1, 1], 8);
  b.tube(c(0x1a1a1a), [at(0.08, d * 1.3), at(0.5, d * 1.6), at(0.75, d * 2.2), at(0.98, d)], 0.008, 5);
  if (o.brace) b.rod(white, at(0.45), o.brace, d * 0.5);
  if (n === 1) {
    if (o.fork) for (const s of [1, -1]) { b.rod(white, foot, add(foot, [s * w * 0.78, -r * 0.1, 0]), d * 0.6); b.rod(white, add(foot, [s * w * 0.78, -r * 0.1, 0]), add(axle, [s * w * 0.7, 0, 0]), d * 0.5); }
    else { b.rod(STEEL, foot, axle, d * 0.6); b.sphere(white, foot, d * 1.25, [1, 1, 1], 12); }
    wheel(b, axle, r, w);
  }
  if (n >= 2) for (const s of [1, -1]) for (const z of n === 4 ? [r * 1.12, -r * 1.12] : [0]) { b.rod(STEEL, add(axle, [0, 0, z]), add(axle, [s * off, 0, z]), d * 0.6); wheel(b, add(axle, [s * off, 0, z]), r, w); }
  if (n === 4) b.rod(STEEL, add(axle, [0, 0, r * 1.12]), add(axle, [0, 0, -r * 1.12]), d * 0.8);
}

export function seat(b: AirBuilder, p: V3, o: { modern?: boolean; h?: number; lean?: number } = {}): void {
  const [x, y, z] = p, h = o.h ?? 0.78, m = o.modern, lean = o.lean ?? -0.18, t = lean + 0.18, C = Math.cos(t), S = Math.sin(t);
  const up = (dx: number, dy: number, dz: number): V3 => [x + dx, y + 0.1 + (dy - 0.1) * C - (dz + 0.17) * S, z - 0.17 + (dy - 0.1) * S + (dz + 0.17) * C];
  b.box(c(m ? 0x2a2c2b : 0x3a3c36), [x, y + 0.03, z], [0.44, 0.08, 0.42]);
  b.box(c(m ? 0x3d4238 : 0x4a4436), [x, y + 0.09, z + 0.01], [0.4, 0.07, 0.4], 0.02);
  b.box(c(m ? 0x232524 : 0x3a3c36), up(0, h / 2, -0.25), [m ? 0.4 : 0.44, h, 0.07], [lean, 0, 0]);
  b.box(c(m ? 0x3d4238 : 0x4a4436), up(0, h * 0.42, -0.2), [0.34, h * 0.66, 0.05], [lean, 0, 0], 0.02);
  if (m) {
    b.box(c(0x1d1f1e), up(0, h + 0.02, -0.34), [0.34, 0.26, 0.16], [t - 0.1, 0, 0], 0.03);
    b.box(c(0x5a2222), up(0, h - 0.02, -0.255), [0.24, 0.16, 0.05], [t - 0.1, 0, 0], 0.02);
    for (const s of [1, -1]) b.box(c(0x4c4f4c), up(s * 0.2, h * 0.62, -0.34), [0.05, h * 1.1, 0.1], [lean, 0, 0]);
    b.tube(c(0xd6b22e), [[x - 0.05, y + 0.14, z + 0.2], [x - 0.05, y + 0.22, z + 0.23], [x + 0.05, y + 0.22, z + 0.23], [x + 0.05, y + 0.14, z + 0.2]], 0.012);
  }
}
export function controls(b: AirBuilder, stick: [V3, V3], throttle?: [V3, V3]): void {
  b.rod(c(0x2c2f2e), stick[0], stick[1], 0.013, 0.013, 7);
  b.rod(c(0x151616), mix(stick[0], stick[1], 0.72), stick[1], 0.02, 0.018, 8);
  if (throttle) { b.rod(c(0x55595a, 0.5), throttle[0], throttle[1], 0.007, 0.007, 6); b.sphere(c(0x151616), throttle[1], 0.018, [1, 1, 1], 8); }
}

export function pylon(b: AirBuilder, x: number, zF: number, zR: number, yTop: number, yBot: number, th = 0.11, st: Style = {}): void {
  const l = zF - zR;
  b.wing(fin([[x, yBot, zF - l * 0.1, l * 0.86, th / (l * 0.86)], [x, yTop, zF, l, th / l]]), { axis: 1, seg: 7, step: 9, ...st });
}

interface StoreSpec { r: number; prof: [number, number][]; bands: number[]; fins?: { z: number; root: number; tip: number; span: number; sweep: number; n: number; color: number; th?: number; ring?: boolean }[]; roll?: number; }
export const STORES = {
  aim9m: { r: 0.0635, prof: [[0.05, -1.43], [0.0635, -1.4], [0.0635, 0.55], [0.0635, 0.62], [0.0635, 1.05], [0.0635, 1.2], [0.05, 1.34], [0.03, 1.42], [0, 1.44]], bands: [0x2a2a2a, 0xa9adae, 0x9a7a2c, 0xa9adae, 0x7b7f82, 0x7b7f82, 0x1c1d1f, 0x1c1d1f], fins: [{ z: -1.12, root: 0.52, tip: 0.36, span: 0.25, sweep: 0.2, n: 4, color: 0xa9adae }, { z: 1, root: 0.26, tip: 0.06, span: 0.16, sweep: 0.18, n: 4, color: 0x6d7174 }], roll: 0.785 },
  r73: { r: 0.085, prof: [[0.07, -1.45], [0.085, -1.42], [0.085, 0.9], [0.08, 1.1], [0.055, 1.33], [0.035, 1.4], [0, 1.43]], bands: [0x2a2a2a, 0xd5d8d6, 0xd5d8d6, 0xb3b7b6, 0x17181a, 0x17181a], fins: [{ z: -1.2, root: 0.42, tip: 0.26, span: 0.17, sweep: 0.14, n: 4, color: 0xd5d8d6 }, { z: 0.72, root: 0.22, tip: 0.14, span: 0.14, sweep: 0.1, n: 4, color: 0xc3c7c6 }, { z: 1.12, root: 0.14, tip: 0.05, span: 0.09, sweep: 0.08, n: 4, color: 0x9b9f9f }], roll: 0.785 },
  r60m: { r: 0.06, prof: [[0.05, -1.02], [0.06, -1], [0.06, 0.75], [0.045, 0.95], [0.025, 1.03], [0, 1.045]], bands: [0x2a2a2a, 0xd5d8d6, 0xb3b7b6, 0x17181a, 0x17181a], fins: [{ z: -0.72, root: 0.5, tip: 0.12, span: 0.17, sweep: 0.36, n: 4, color: 0xd5d8d6 }, { z: 0.7, root: 0.16, tip: 0.05, span: 0.11, sweep: 0.12, n: 4, color: 0x9b9f9f }], roll: 0.785 },
  agm65: { r: 0.152, prof: [[0.12, -1.24], [0.152, -1.22], [0.152, 0.75], [0.148, 0.95], [0.13, 1.1], [0.1, 1.2], [0, 1.24]], bands: [0x2a2a2a, 0x6b7258, 0x6b7258, 0x6b7258, 0x6b7258, 0x22282c], fins: [{ z: -0.55, root: 1.35, tip: 0.3, span: 0.21, sweep: 1, n: 4, color: 0x646b52 }, { z: -1.08, root: 0.22, tip: 0.2, span: 0.22, sweep: 0.02, n: 4, color: 0x5b6149 }], roll: 0.785 },
  kh25: { r: 0.137, prof: [[0.11, -1.8], [0.137, -1.78], [0.137, 0.95], [0.12, 1.3], [0.09, 1.65], [0.05, 1.86], [0, 1.9]], bands: [0x2a2a2a, 0xcfd2cf, 0xcfd2cf, 0xb5b9b6, 0x23282b, 0x23282b], fins: [{ z: -1.15, root: 1, tip: 0.36, span: 0.24, sweep: 0.62, n: 4, color: 0xcfd2cf }, { z: 0.95, root: 0.34, tip: 0.1, span: 0.18, sweep: 0.24, n: 4, color: 0xb9bdba }], roll: 0.785 },
  mk82: { r: 0.137, prof: [[0.05, -1.12], [0.075, -0.95], [0.115, -0.45], [0.137, -0.05], [0.137, 0.35], [0.115, 0.72], [0.07, 0.98], [0.03, 1.1], [0, 1.12]], bands: [0x4c5138, 0x4c5138, 0x4c5138, 0x4c5138, 0x4c5138, 0xb99a2b, 0x4c5138, 0x6d6a5e], fins: [{ z: -0.9, root: 0.36, tip: 0.26, span: 0.13, sweep: 0.1, n: 4, color: 0x454a33 }], roll: 0.785 },
  mk84: { r: 0.229, prof: [[0.09, -1.62], [0.13, -1.35], [0.2, -0.6], [0.229, 0], [0.229, 0.6], [0.19, 1.1], [0.11, 1.45], [0.04, 1.6], [0, 1.62]], bands: [0x4c5138, 0x4c5138, 0x4c5138, 0x4c5138, 0x4c5138, 0xb99a2b, 0x4c5138, 0x6d6a5e], fins: [{ z: -1.3, root: 0.5, tip: 0.36, span: 0.19, sweep: 0.14, n: 4, color: 0x454a33 }], roll: 0.785 },
  fab250: { r: 0.15, prof: [[0.06, -0.98], [0.09, -0.8], [0.14, -0.25], [0.15, 0.1], [0.15, 0.62], [0.12, 0.85], [0.06, 0.98], [0, 1]], bands: [0x5d646a, 0x5d646a, 0x5d646a, 0x5d646a, 0x5d646a, 0x5d646a, 0x3c4045], fins: [{ z: -0.72, root: 0.46, tip: 0.36, span: 0.12, sweep: 0.08, n: 4, color: 0x555b61, ring: true }], roll: 0.785 },
  fab500: { r: 0.2, prof: [[0.08, -1.24], [0.12, -1], [0.185, -0.35], [0.2, 0.1], [0.2, 0.72], [0.16, 1], [0.08, 1.2], [0, 1.24]], bands: [0x5d646a, 0x5d646a, 0x5d646a, 0x5d646a, 0x5d646a, 0x5d646a, 0x3c4045], fins: [{ z: -0.9, root: 0.56, tip: 0.44, span: 0.15, sweep: 0.1, n: 4, color: 0x555b61, ring: true }], roll: 0.785 },
  fab1500: { r: 0.29, prof: [[0.1, -1.5], [0.17, -1.15], [0.27, -0.4], [0.29, 0.1], [0.29, 0.9], [0.23, 1.25], [0.11, 1.47], [0, 1.52]], bands: [0x5d646a, 0x5d646a, 0x5d646a, 0x5d646a, 0x5d646a, 0x5d646a, 0x3c4045], fins: [{ z: -1.1, root: 0.72, tip: 0.56, span: 0.12, sweep: 0.12, n: 4, color: 0x555b61, ring: true }], roll: 0.785 },
  fab100: { r: 0.134, prof: [[0.05, -0.5], [0.1, -0.28], [0.134, 0], [0.134, 0.26], [0.1, 0.42], [0, 0.5]], bands: [0x4d5258, 0x4d5258, 0x4d5258, 0x4d5258, 0x4d5258], fins: [{ z: -0.4, root: 0.24, tip: 0.24, span: 0.1, sweep: 0, n: 4, color: 0x484d52, ring: true }], roll: 0.785 },
  m64: { r: 0.18, prof: [[0.05, -0.72], [0.12, -0.42], [0.18, -0.08], [0.18, 0.38], [0.14, 0.58], [0.05, 0.7], [0, 0.72]], bands: [0x50553a, 0x50553a, 0x50553a, 0xb99a2b, 0x50553a, 0x6d6a5e], fins: [{ z: -0.62, root: 0.24, tip: 0.24, span: 0.16, sweep: 0, n: 4, color: 0x484d35, ring: true }], roll: 0.785 },
  sc250: { r: 0.184, prof: [[0.04, -0.82], [0.12, -0.4], [0.184, 0], [0.184, 0.42], [0.13, 0.66], [0, 0.78]], bands: [0x5c6a63, 0x5c6a63, 0x5c6a63, 0x5c6a63, 0x5c6a63], fins: [{ z: -0.6, root: 0.42, tip: 0.3, span: 0.17, sweep: 0.12, n: 4, color: 0x55625b, ring: true }], roll: 0.785 },
  sc500: { r: 0.235, prof: [[0.05, -1.0], [0.15, -0.5], [0.235, 0], [0.235, 0.5], [0.17, 0.82], [0, 1]], bands: [0x5c6a63, 0x5c6a63, 0x5c6a63, 0x5c6a63, 0x5c6a63], fins: [{ z: -0.74, root: 0.5, tip: 0.36, span: 0.1, sweep: 0.14, n: 4, color: 0x55625b, ring: true }], roll: 0.785 },
  sc50: { r: 0.1, prof: [[0.03, -0.55], [0.07, -0.3], [0.1, -0.02], [0.1, 0.3], [0.07, 0.47], [0, 0.54]], bands: [0x5c6a63, 0x5c6a63, 0x5c6a63, 0x5c6a63, 0x5c6a63], fins: [{ z: -0.42, root: 0.26, tip: 0.2, span: 0.04, sweep: 0.06, n: 4, color: 0x55625b, ring: true }], roll: 0.785 },
  hvar: { r: 0.063, prof: [[0.045, -0.85], [0.06, -0.8], [0.06, 0.4], [0.064, 0.42], [0.064, 0.72], [0.03, 0.9], [0, 0.93]], bands: [0x2a2a2a, 0x5b5f55, 0x5b5f55, 0x4c5138, 0x4c5138, 0x8a8574], fins: [{ z: -0.65, root: 0.2, tip: 0.2, span: 0.13, sweep: 0, n: 4, color: 0x5b5f55 }], roll: 0.785 },
  rs132: { r: 0.066, prof: [[0.04, -0.45], [0.05, -0.42], [0.05, 0.02], [0.066, 0.06], [0.066, 0.3], [0.03, 0.46], [0, 0.48]], bands: [0x2a2a2a, 0x59604a, 0x59604a, 0x59604a, 0x59604a, 0x8a8574], fins: [{ z: -0.32, root: 0.22, tip: 0.18, span: 0.11, sweep: 0.05, n: 4, color: 0x59604a }], roll: 0.785 },
} satisfies Record<string, StoreSpec>;
export function store(b: AirBuilder, kind: keyof typeof STORES, p: V3): void {
  const s: StoreSpec = STORES[kind];
  b.lathe({ mat: 'decal' }, s.prof, p, [0, 0, 0], 14, s.bands.map((color) => ({ color })));
  b.disc(DARK, [p[0], p[1], p[2] + s.prof[0]![1] + 0.01], s.prof[0]![0] * 1.04, [0, Math.PI, 0], 14);
  for (const f of s.fins ?? []) for (let i = 0; i < f.n; i++) {
    const a = (i / f.n) * TAU + (s.roll ?? 0), o: V3 = [Math.cos(a), Math.sin(a), 0], z = p[2] + f.z;
    const at = (r: number, dz: number): V3 => [p[0] + o[0] * r, p[1] + o[1] * r, z + dz];
    b.slab([at(s.r * 0.5, f.root / 2), at(s.r + f.span, f.root / 2 - f.sweep), at(s.r + f.span, f.root / 2 - f.sweep - f.tip), at(s.r * 0.5, -f.root / 2)], f.th ?? 0.01, c(f.color));
  }
  const rf = s.fins?.[0];
  if (rf?.ring) {
    const R = s.r + rf.span * 0.92, z = p[2] + rf.z - rf.root / 2 + 0.07;
    b.prim(new THREE.CylinderGeometry(R, R, 0.12, 20, 1, true).rotateX(Math.PI / 2), c(rf.color), [p[0], p[1], z]);
    b.prim(tubeIn(R - 0.006, R - 0.006, 0.12, 20), c(rf.color), [p[0], p[1], z]);
  }
}
export function pod(b: AirBuilder, p: V3, r: number, len: number, tubes: number, color: number): void {
  const h = len / 2;
  b.lathe({ mat: 'decal', color }, [[0, -h], [r * 0.5, -h], [r * 0.85, -h + r * 0.5], [r, -h + r], [r, h - 0.03], [r * 0.96, h]], p, [0, 0, 0], 24);
  b.disc(c(darken(color, 0.55)), [p[0], p[1], p[2] + h], r * 0.96, [0, 0, 0], 24);
  const put = (x: number, y: number): void => {
    const t = r * (tubes > 7 ? 0.15 : 0.27);
    b.disc(DARK, [p[0] + x, p[1] + y, p[2] + h + 0.004], t, [0, 0, 0], 10);
    b.sphere(c(0x6b6f5a), [p[0] + x, p[1] + y, p[2] + h - 0.02], t * 0.72, [1, 1, 1.6], 8);
  };
  put(0, 0);
  const ringsN = tubes > 7 ? [[6, 0.38], [12, 0.74]] : [[6, 0.62]];
  for (const [n, k] of ringsN) for (let i = 0; i < n; i++) put(Math.cos((i / n) * TAU) * r * k, Math.sin((i / n) * TAU) * r * k);
}
export function tank(b: AirBuilder, p: V3, r: number, len: number, st: Style = {}): void {
  const h = len / 2, pts: [number, number][] = [];
  for (let i = 0; i <= 12; i++) { const k = i / 12, z = -h + len * k; pts.push([r * Math.min(1, Math.sin(Math.PI * Math.min(0.5, k * 1.25 + 0.001)), Math.sqrt(Math.max(0, Math.sin(Math.PI * Math.min(0.5, (1 - k) * 1.6))))), z]); }
  pts[0]![0] = 0;
  pts[12]![0] = 0;
  b.lathe(st, pts, p, [0, 0, 0], 22);
}
export function light(b: AirBuilder, p: V3, color: number, r = 0.035): void { b.sphere({ mat: 'glow', color }, p, r, [1, 0.8, 1.6], 8); }
export function pitot(b: AirBuilder, a: V3, z: number, r = 0.012): void { b.rod(STEEL, a, [a[0], a[1], z], r, r * 0.7, 8); }

export function barrel(b: AirBuilder, p: V3, r: number, len: number, st: Style = STEEL): void {
  b.cyl(st, [p[0], p[1], p[2] - len / 2], r, r, len, 12);
  b.disc(DARK, [p[0], p[1], p[2] + 0.002], r * 0.62, [0, 0, 0], 10);
}

export interface CanopySpec {
  bows?: [z: number, width: number, lean?: number][];
  rails?: [s: number, width: number, z0?: number, z1?: number][];
  sill?: number;
  frame?: Style;
  depth?: number;
  bare?: boolean;
}
export function canopy(b: AirBuilder, body: Body, o: CanopySpec = {}): void {
  const z0 = body[0].z, z1 = body[body.length - 1].z, frame = o.frame ?? {}, depth = o.depth ?? 0.025;
  if (!o.bare) b.loft(body, { mat: 'clear', range: [0, 2], step: 0.12, seg: 12 });
  for (const [z, w, lean] of o.bows ?? []) b.bow(body, z, w, { ...frame, lean, depth, seg: o.bare ? 30 : 14 });
  const rails = [...(o.rails ?? [])];
  if (o.sill !== 0) rails.push([0.02, o.sill ?? 0.05]);
  for (const [s, w, a, d] of rails) for (const q of Math.abs(s - 1) < 1e-6 ? [s] : [s, 2 - s]) b.rail(body, q, a ?? z0 + 0.03, d ?? z1 - 0.03, w, { ...frame, depth });
}
