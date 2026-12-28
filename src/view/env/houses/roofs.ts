import { clamp, lerp } from '../../../core/math.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { near } from '../../../world/structures/rules.ts';
import type { Cell, Plane } from '../../../world/structures/types.ts';
import { eaveTiles, ridgeCaps } from './courses.ts';
import { picture, type Pic } from './face.ts';
import { CUT, LOST, NONE, SOLID, unit } from './shell.ts';
import type { Site } from './site.ts';
import { BEAM, COVER_LOOK, WALL_LOOK, WHITE, surf, type Surf } from './surfaces.ts';
import { dice, gap, torn, type P2 } from './torn.ts';

const GLASS = surf('zinc', { glass: true });
const CHARRED = surf('timber', { k: 0.42 });
const PANE = surf('inside', { hex: 0xa9c0c4, k: 1.9 });
const IRONWORK = surf('zinc', { hex: 0x4a3d34, k: 0.5 });
const GUTTER = surf('zinc', { k: 0.5 });
const DRIFT = surf('stucco', { hex: 0xcfe0ff, k: 1.4 });
const ICICLE = surf('paint', { hex: 0xcfe6f0 });

export class Roofs {
  private readonly site: Site;
  constructor(site: Site) { this.site = site; }
  private onPlane(p: Plane, s: number, q: number, up: number): V3 {
    const l = Math.hypot(p.run, p.rise), nx = p.n[0] * p.rise, nz = p.n[1] * p.rise;
    up -= this.sag(p) * Math.sin(Math.PI * clamp(s / p.length, 0, 1)) * clamp(q, 0, 1);
    return [p.o[0] + p.u[0] * s - p.n[0] * p.run * q + (nx / l) * up, p.o[1] + p.rise * q + (p.run / l) * up, p.o[2] + p.u[1] * s - p.n[1] * p.run * q + (nz / l) * up];
  }
  private sag(p: Plane) {
    if (!this.site.fine || !p.ridge || p.in0 || p.in1 || p.length < 5 || !COVER_LOOK[p.cover].wood) return 0;
    return Math.min(p.length * 0.011, 0.11, p.thick * 0.8) * (0.3 + 0.7 * dice(this.site.shape.seed, 3)());
  }
  private roofCell(plane: number, q: number, f: number) {
    for (const { id, cell } of this.site.cells) { const r = cell.form; if (r.t === 'roof' && r.plane === plane && q > r.q0 && q < r.q1 && f > r.f0 && f < r.f1) return id; }
    return NONE;
  }
  private glazing(id: number, r: Extract<Cell['form'], { t: 'roof' }>, p: Plane) {
    const k = this.site.k.pen(id), slant = Math.hypot(p.run, p.rise), s0 = r.f0 * p.length, s1 = r.f1 * p.length, v0 = r.q0 * slant, v1 = r.q1 * slant, N = unit([p.n[0] * p.rise, p.run, p.n[1] * p.rise]), down: V3 = [-N[0], -N[1], -N[2]];
    const pos = (s: number, v: number, up: number): V3 => this.onPlane(p, s, v / slant, up), rnd = dice(id, r.plane), iron = (a: V3, b: V3, w: number, h: number) => k.beam(a, b, w, h, N, IRONWORK, { caps: false });
    const pane = (q: readonly P2[]): void => { k.poly(q.map(([s, v]) => pos(s, v, 0.03)), GLASS, { face: N }); k.poly(q.map(([s, v]) => pos(s, v, 0.01)), PANE, { face: down }); };
    const n = Math.max(1, Math.round((s1 - s0) / 0.85)), m = Math.max(1, Math.round((v1 - v0) / 1.8));
    for (let i = 1; i < n; i++) iron(pos(lerp(s0, s1, i / n), v0, 0), pos(lerp(s0, s1, i / n), v1, 0), 0.05, 0.09);
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const t = rnd(), a = lerp(s0, s1, i / n), b = lerp(s0, s1, (i + 1) / n), c = lerp(v0, v1, j / m), e = lerp(v0, v1, (j + 1) / m);
      if (t < 0.34) continue;
      if (t < 0.5) { const h = lerp(c, e, 0.2 + 0.7 * rnd()); pane(rnd() < 0.5 ? [[a, c], [b, c], [b, h]] : [[a, c], [b, c], [a, h]]); } else pane([[a, c], [b, c], [b, e], [a, e]]);
    }
  }
  rib(id: number, r: Extract<Cell['form'], { t: 'rib' }>, p: Plane): void {
    const k = this.site.k.pen(id), N = unit([p.n[0] * p.rise, p.run, p.n[1] * p.rise]), pos = (s: number, q: number, up: number): V3 => this.onPlane(p, s, q, up);
    k.beam(pos(r.s, r.q0, -0.215), pos(r.s, r.q1, -0.215), 0.24, 0.46, N, IRONWORK);
    if (r.bay) k.beam(pos(r.s, r.q0, -0.11), pos(r.s + r.bay, r.q0, -0.11), 0.16, 0.26, N, IRONWORK);
  }
  stubs(r: Extract<Cell['form'], { t: 'roof' }>, p: Plane): void {
    if (r.q0 > 1e-6 || p.run < 0.4 || p.lined || !COVER_LOOK[p.cover].wood) return;
    const { shape } = this.site, N = unit([p.n[0] * p.rise, p.run, p.n[1] * p.rise]), slant = Math.hypot(p.run, p.rise), rnd = dice(r.plane, Math.round(r.f0 * 97), shape.seed);
    for (let s = Math.ceil((r.f0 * p.length) / 0.8) * 0.8 + 0.1; s < r.f1 * p.length; s += 0.8) {
      const t = rnd(), long = 0.5 + 3.4 * rnd() ** 2, tilt = (rnd() - 0.5) * 0.5, foot = this.onPlane(p, s, 0, -0.1), q = Math.min(0.8, long / slant);
      if (t < 0.35 || s < p.in0 * q || s > p.length - p.in1 * q) continue;
      const wall = shape.cells.findIndex((c) => c.form.t === 'panel' && near(c, [foot[0] - p.n[0] * 0.15, foot[1] - 0.15, foot[2] - p.n[1] * 0.15]));
      if (wall < 0) continue;
      this.site.k.pen(wall).beam(foot, this.onPlane(p, s + tilt, q, -0.1 - 0.12 * long * rnd()), 0.11, 0.16, N, CHARRED, { ao: 0.8 });
    }
  }
  tile(id: number, r: Extract<Cell['form'], { t: 'roof' }>, p: Plane) {
    if (p.cover === 'glass') { this.glazing(id, r, p); return; }
    const k = this.site.k.pen(id), look = COVER_LOOK[p.cover], slant = Math.hypot(p.run, p.rise), T = Math.max(p.thick, 0.05), dq = r.q1 - r.q0, df = r.f1 - r.f0, qm = (r.q0 + r.q1) / 2, fm = (r.f0 + r.f1) / 2, low = r.q0 < 1e-6, first = r.f0 < 1e-6, last = r.f1 > 1 - 1e-6, q0 = low ? -p.over / Math.max(p.run, 0.05) : r.q0;
    const sAt = (f: number, q: number) => lerp(p.in0 * q - (f < 1e-6 ? p.end0 : 0), p.length - p.in1 * q + (f > 1 - 1e-6 ? p.end1 : 0), f), N = unit([p.n[0] * p.rise, p.run, p.n[1] * p.rise]), down: V3 = [-N[0], -N[1], -N[2]], along: V3 = [p.u[0], 0, p.u[1]], slope = unit([-p.n[0] * p.run, p.rise, -p.n[1] * p.run]);
    const c: P2[] = [[sAt(r.f0, q0), q0 * slant], [sAt(r.f1, q0), q0 * slant], [sAt(r.f1, r.q1), r.q1 * slant], [sAt(r.f0, r.q1), r.q1 * slant]], pos = ([s, v]: P2, up: number): V3 => this.onPlane(p, s, v / slant, up), nb = [low ? NONE : this.roofCell(r.plane, qm - dq, fm), last ? NONE : this.roofCell(r.plane, qm, fm + df), r.q1 > 1 - 1e-6 ? NONE : this.roofCell(r.plane, qm + dq, fm), first ? NONE : this.roofCell(r.plane, qm, fm - df)];
    const corners = c.filter((a, i) => gap(a, c[(i + 1) % 4]!) > 0.02), side = c.flatMap((a, i) => (gap(a, c[(i + 1) % 4]!) > 0.02 ? [i] : [])), put = (q: readonly P2[], up: number, s: Surf, ao = 1): void => k.poly(q.map((x) => pos(x, up)), s, { face: up > 0 ? N : down, uv: q.map((x) => [x[0], x[1]]), ao });
    const strip = (a: P2, b: P2, s: Surf, ao: number, f?: Pic): void => { const t = unit([(b[1] - a[1]) * along[0] - (b[0] - a[0]) * slope[0], -(b[0] - a[0]) * slope[1], (b[1] - a[1]) * along[2] - (b[0] - a[0]) * slope[2]]); const g = f && picture(f); k.poly([pos(a, 0), pos(b, 0), pos(b, T), pos(a, T)], g ? g.sf : s, { face: t, ao, uv: g && [g.uv(a[0], 0), g.uv(b[0], 0), g.uv(b[0], 1), g.uv(a[0], 1)] }); };
    const rim = (line: readonly P2[], s: Surf): void => { const a = line[0], b = line[line.length - 1]; k.band(line.map((q) => pos(q, 0)), line.map((q) => pos(q, T)), s, { uv: [...line.map(([x, v]): P2 => [x + v, 0]), ...line.map(([x, v]): P2 => [x + v, T])], face: [(b[1] - a[1]) * along[0] - (b[0] - a[0]) * slope[0], -(b[0] - a[0]) * slope[1], (b[1] - a[1]) * along[2] - (b[0] - a[0]) * slope[2]], ao: 0.7 }); };
    if (corners.length < 3) return;
    if (this.site.shape.style.snow && p.run > 0.3) this.snow(id, p, c, nb, { low, first, last, top: r.q1 > 1 - 1e-6 }, T);
    const mid: P2 = [corners.reduce((a, x) => a + x[0], 0) / corners.length, corners.reduce((a, x) => a + x[1], 0) / corners.length], under = p.lined ? surf('inside', { k: 0.8 }) : look.under;
    const eave = (low && p.over > 0.02) || (first && p.end0 > 0.02) || (last && p.end1 > 0.02);
    if (!this.site.jagged) {
      k.pen(id);
      put(corners, T, look.top);
      if (!this.site.closed || eave) put(corners, 0, under, 0.4);
      corners.forEach((a, i) => {
        const b = corners[(i + 1) % corners.length]!, n = nb[side[i]!]!;
        if (n !== NONE && (!this.site.clean || n === LOST)) { k.pen(id, CUT, n); rim([a, b], look.edge); }
        k.pen(id);
        if (n === NONE) strip(a, b, look.edge, 0.9, low && side[i] === 0 && (p.cover === 'tile' || p.cover === 'tile_dark') ? { p: 'eave', slot: 'roof', run: 0 } : undefined);
      });
    } else {
      corners.forEach((a, i) => {
        const b = corners[(i + 1) % corners.length]!, n = nb[side[i]!]!, frayed = p.cover === 'thatch' && side[i]! % 2 === 1, line = n !== NONE ? torn(a, b, frayed ? 'crack' : look.tear, frayed ? [0.34, 0.17] : look.tooth, 0.2, 700 + r.plane) : [a, b];
        k.pen(id); put([mid, ...line], T, look.top); put([mid, ...line], 0, under, 0.4); if (n !== NONE) { k.pen(id, CUT, n); rim(line, look.edge); }
        k.pen(id);
        if (n === NONE) strip(a, b, look.edge, 0.9, low && side[i] === 0 && (p.cover === 'tile' || p.cover === 'tile_dark') ? { p: 'eave', slot: 'roof', run: 0 } : undefined);
      });
    }
    if (look.wood && !p.lined && (!this.site.closed || eave)) {
      const s0 = Math.min(c[0][0], c[3][0]), s1 = Math.max(c[1][0], c[2][0]), under = (s: number): P2 => { let from = 0, to = 1; for (const [a, b] of [[s - c[0][0], s - c[3][0]], [c[1][0] - s, c[2][0] - s]] as const) { const t = (0.05 - a) / (b - a); if (a < 0.05 && b < 0.05) to = 0; else if (a < 0.05) from = Math.max(from, t); else if (b < 0.05) to = Math.min(to, t); } return [from, to]; };
      for (let s = Math.ceil(s0 / 0.8) * 0.8; s < s1; s += 0.8) {
        const [from, to] = under(s), v0 = lerp(c[0][1], c[3][1], from) + (low ? 0.04 : 0), v1 = lerp(c[0][1], c[3][1], to), beam = (a: number, b: number, w: number, h: number, ao: number, caps = false): void => { if (b - a > 0.05) k.beam(pos([s, a], -h / 2), pos([s, b], -h / 2), w, h, N, BEAM, { ao, open: 'top', caps }); };
        k.pen(id);
        beam(v0, v1, 0.1, 0.15, 0.5);
        if (!this.site.fine) continue;
        const rnd = dice(id, s);
        if (nb[2] !== NONE && from < to && to === 1) { k.pen(id, CUT, nb[2]); beam(c[2][1], c[2][1] + 0.25 + rnd() * 0.6, 0.095, 0.14, 0.6, true); }
        if (nb[0] !== NONE && from < to && from === 0) { k.pen(id, CUT, nb[0]); beam(c[0][1] - 0.2 - rnd() * 0.5, c[0][1], 0.095, 0.14, 0.6, true); }
      }
      if (this.site.fine) for (const [n, dir, e] of [[nb[1], 1, 1], [nb[3], -1, 0]] as const) if (n !== NONE) for (let v = Math.ceil(c[0][1] / 0.6) * 0.6; v < c[2][1]; v += 0.6) {
        const rnd = dice(id, v, e), f = (v - c[0]![1]) / (c[3]![1] - c[0]![1]), s = e ? lerp(c[1]![0], c[2]![0], f) : lerp(c[0]![0], c[3]![0], f);
        k.pen(id, CUT, n); k.beam(pos([s, v], T * 0.3), pos([s + dir * (0.08 + rnd() * 0.45), v + (rnd() - 0.5) * 0.06], T * 0.3), 0.05, 0.03, N, BEAM, { caps: false, open: 'bottom' });
      }
    }
    k.pen(id);
    const laid = look.top.layer === 'tile' || look.top.layer === 'tile_dark' || look.top.layer === 'slate';
    if (this.site.jagged && low && p.run > 0.4 && !this.site.shape.style.snow) eaveTiles(k, p.cover, { pos, N, along, slope }, c[0][0], c[1][0], c[0][1], T, look.top, look.edge);
    if (this.site.jagged && laid && p.ridge && r.q1 > 1 - 1e-6 && gap(c[2], c[3]) > 0.05) {
      ridgeCaps(k, (s, o, y) => { const q = pos([s, c[2][1]], 0); return [q[0] + p.n[0] * o, q[1] + y, q[2] + p.n[1] * o]; }, [p.n[0], 0, p.n[1]], along, c[3][0], c[2][0], (T * slant) / p.run, p.rise / p.run, look.edge);
    } else if (p.ridge && r.q1 > 1 - 1e-6 && gap(c[2]!, c[3]!) > 0.05) {
      const top = (T * slant) / p.run, out = (T * p.rise + 0.2 * p.run) / slant, foot = top - (out * p.rise) / p.run - 0.01, [a, b] = [pos(c[3]!, 0), pos(c[2]!, 0)], at = (q: V3, o: number, y: number): V3 => [q[0] + p.n[0] * o, q[1] + y, q[2] + p.n[1] * o];
      const g = look.top.layer === 'tile' || look.top.layer === 'tile_dark' ? picture({ p: 'ridge', slot: 'roof', run: 0, part: [0, 0, 1, 0.5] }) : null, x0 = c[3]![0], x1 = c[2]![0];
      k.poly([at(a, out, foot), at(b, out, foot), at(b, 0, top + 0.06), at(a, 0, top + 0.06)], g ? g.sf : look.edge, { face: [p.n[0], 1.4, p.n[1]], uv: g ? [g.uv(x0, 0), g.uv(x1, 0), g.uv(x1, 1), g.uv(x0, 1)] : undefined });
      k.poly([at(a, out, foot), at(b, out, foot), at(b, 0, top + 0.06), at(a, 0, top + 0.06)], look.edge, { face: [-p.n[0], -1.4, -p.n[1]], ao: 0.6 });
      for (const [q, end, e] of [[a, first, -1], [b, last, 1]] as const) if (end) k.poly([at(q, 0, 0), at(q, out, foot), at(q, 0, top + 0.06)], look.edge, { face: [p.u[0] * e, 0, p.u[1] * e], ao: 0.8 });
    }
    if (first && p.in0 > 0.05) this.hip(pos(c[0]!, T), pos(c[3]!, T), look.edge);
    if (!this.site.fine) return;
    if ((first && p.end0 > 0.05) || (last && p.end1 > 0.05)) for (const [on, a, b, e] of [[first && p.end0 > 0.05, c[0], c[3], -1], [last && p.end1 > 0.05, c[1], c[2], 1]] as const) if (on && look.wood) {
      const s = a[0] + e * 0.04, carve = this.site.shape.style.snow > 0, h0 = T - (carve ? 0.3 : 0.24), g = picture({ p: carve ? 'barge' : 'beam', slot: 'trim', run: 0 }), sd: V3 = [along[0] * e, 0, along[2] * e], back = a[0] - e * 0.01;
      k.poly([pos([s, a[1]], h0), pos([s, b[1]], h0), pos([s, b[1]], T + 0.02), pos([s, a[1]], T + 0.02)], g.sf, { face: sd, uv: [g.uv(a[1], 0), g.uv(b[1], 0), g.uv(b[1], 1), g.uv(a[1], 1)] });
      k.poly([pos([back, a[1]], h0), pos([back, b[1]], h0), pos([s, b[1]], h0), pos([s, a[1]], h0)], WHITE, { face: down, ao: 0.6 });
      k.poly([pos([back, a[1]], h0), pos([back, b[1]], h0), pos([back, b[1]], 0), pos([back, a[1]], 0)], WHITE, { face: [-sd[0], 0, -sd[2]], ao: 0.6 });
      k.poly([pos([back, a[1]], T + 0.02), pos([back, b[1]], T + 0.02), pos([s, b[1]], T + 0.02), pos([s, a[1]], T + 0.02)], look.edge, { face: N });
    }
    if (low && this.site.shape.style.gutters && p.run > 0.4 && p.over > 0.1) {
      const y = pos([0, c[0][1]], 0), g = (s: number): V3 => { const q = pos([s, c[0][1]], 0); return [q[0] + p.n[0] * 0.07, y[1] - 0.03, q[2] + p.n[1] * 0.07]; };
      const q = picture({ p: 'gutter', slot: 'none', run: 0 }), a = g(c[0][0]), b = g(c[1]![0]), lift = (v: V3, y: number, o: number): V3 => [v[0] + p.n[0] * o, v[1] + y, v[2] + p.n[1] * o], n: V3 = [p.n[0], 0, p.n[1]];
      const bow = [1.35, 0.75, 0, -0.75, -1.57].map((g) => ({ y: 0.045 - 0.095 * Math.cos(g * 0.99), o: 0.075 * Math.sin(g), n: [n[0] * Math.sin(g), -Math.cos(g), n[2] * Math.sin(g)] as V3 })), turn = (o: number) => [a, b].map((e) => lift(e, bow[o]!.y, bow[o]!.o));
      for (let i = 0; i + 1 < bow.length; i++) k.band(turn(i), turn(i + 1), i < 2 ? q.sf : GUTTER, { uv: i < 2 ? [q.uv(c[0][0], 1 - i / 2), q.uv(c[1][0], 1 - i / 2), q.uv(c[0][0], 0.5 - i / 2), q.uv(c[1][0], 0.5 - i / 2)] : [[c[0][0], 0], [c[1][0], 0], [c[0][0], 0.1], [c[1][0], 0.1]], n: [bow[i]!.n, bow[i]!.n, bow[i + 1]!.n, bow[i + 1]!.n], face: unit([bow[i]!.n[0] + bow[i + 1]!.n[0], bow[i]!.n[1] + bow[i + 1]!.n[1], bow[i]!.n[2] + bow[i + 1]!.n[2]]), ao: i < 2 ? 1 : 0.7 });
      k.poly([lift(a, 0.03, -0.065), lift(b, 0.03, -0.065), lift(b, 0.03, 0.065), lift(a, 0.03, 0.065)], IRONWORK, { face: [0, 1, 0], ao: 0.4 });
    }
  }
  private snow(id: number, p: Plane, c: readonly P2[], nb: readonly number[], at: { low: boolean; first: boolean; last: boolean; top: boolean }, T: number) {
    const k = this.site.k.pen(id), l = Math.hypot(p.run, p.rise), h = this.site.shape.style.snow * clamp(1.75 - p.rise / p.run, 0.35, 1), far = !this.site.fine, seed = this.site.shape.seed % 17;
    const N = unit([p.n[0] * p.rise, p.run, p.n[1] * p.rise]), along: V3 = [p.u[0], 0, p.u[1]], slope = unit([-p.n[0] * p.run, p.rise, -p.n[1] * p.run]), add = (a: V3, b: V3, t: number): V3 => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t];
    const swell = (s: number, v: number) => 1 + 0.13 * Math.sin(s * 0.9 + seed + v * 0.4) + 0.08 * Math.sin(v * 1.7 - s * 0.5 + seed * 2), rim: readonly (readonly [number, number])[] = far ? [[-0.1, 0], [-0.14, 0.75], [0.3, 1]] : [[-0.08, 0], [-0.17, 0.42], [-0.1, 0.82], [0.32, 1]];
    interface Line { t: number; d: number; f: number; }
    const line = (edge0: boolean, edge1: boolean, size: number, ext0: number, ext1: number): Line[] => {
      const n = far || size < 1.8 ? 0 : Math.min(3, Math.floor(size / 1.8));
      return [...(edge0 ? rim.map(([d, f]) => ({ t: 0, d: Math.min(d, size * 0.4), f })) : [{ t: 0, d: -ext0, f: 1 }]), ...Array.from({ length: n }, (_, i) => ({ t: (i + 1) / (n + 1), d: 0, f: 1 })), ...(edge1 ? [...rim].reverse().map(([d, f]) => ({ t: 1, d: -Math.min(d, size * 0.4), f })) : [{ t: 1, d: ext1, f: 1 }])];
    };
    const wide = Math.max(gap(c[0], c[1]), gap(c[2], c[3])), rows = line(at.low, false, c[3][1] - c[0][1], 0, at.top && p.ridge ? (h * p.rise) / p.run : 0), hip0 = at.first && p.in0 > 0.05, hip1 = at.last && p.in1 > 0.05, cols = line(at.first && !hip0, at.last && !hip1, wide, hip0 ? h * 0.7 : 0, hip1 ? h * 0.7 : 0);
    const base = T * 0.3, top: V3[][] = rows.map(() => []), foot: V3[][] = rows.map(() => []), ids = rows.map((a, i) => cols.map((b) => {
      const v = lerp(c[0][1], c[3][1], a.t) + a.d, s = lerp(lerp(c[0]![0], c[3]![0], a.t), lerp(c[1]![0], c[2]![0], a.t), b.t) + b.d, f = Math.min(a.f, b.f), up = lerp(base, T + h * swell(s, v), f), e = 0.05;
      top[i]!.push(this.onPlane(p, s, v / l, up)); foot[i]!.push(this.onPlane(p, s, v / l, a.d || b.d ? base : T));
      let n: V3 = N;
      if (f > 0.99) n = add(add(N, along, (-h * (swell(s + e, v) - swell(s, v))) / e), slope, (-h * (swell(s, v + e) - swell(s, v))) / e);
      else { n = add([0, 0, 0], N, f * 1.1 - 0.15); if (a.f < 1) n = add(n, slope, a.f - 1.05); if (b.f < 1) n = add(n, along, (b.t < 0.5 ? -1 : 1) * (1.05 - b.f)); }
      return k.vert(top[i]![top[i]!.length - 1]!, unit(n), s, v, DRIFT, 0.65 + 0.15 * f, 0);
    }));
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < cols.length; j++) { const [a, b, d, e] = [ids[i][j], ids[i][j + 1], ids[i + 1][j + 1], ids[i + 1][j]]; k.tri(a, b, d); k.tri(a, d, e); }
    const m = rows.length - 1, w = cols.length - 1, face = (o: V3, z: number): V3 => [o[0] * z, o[1] * z, o[2] * z];
    for (const [i, out] of [face(slope, -1), along, slope, face(along, -1)].entries()) {
      const n = nb[i]!, back = [false, hip1, at.top, hip0][i]!;
      if ((n === NONE && !back) || gap(c[i]!, c[(i + 1) % 4]!) < 0.02) continue;
      k.pen(id, back ? SOLID : CUT, n);
      for (let j = 0; j < (i % 2 ? m : w); j++) { const [y0, x0, y1, x1] = i % 2 ? [j, i === 1 ? w : 0, j + 1, i === 1 ? w : 0] : [i ? m : 0, j, i ? m : 0, j + 1]; k.poly([foot[y0]![x0]!, foot[y1]![x1]!, top[y1]![x1]!, top[y0]![x0]!], DRIFT, { face: out, ao: 0.9 }); }
    }
    k.pen(id).poly([foot[0]![0]!, foot[0]![w]!, foot[m]![w]!, foot[m]![0]!], DRIFT, { face: face(N, -1), ao: 0.45 });
    if (at.low && this.site.fine) {
      const rnd = dice(id, 91);
      for (let s = c[0]![0] + 0.1; s < c[1]![0] - 0.1; s += 0.2 + rnd() * 0.3) {
        const len = 0.06 + 0.55 * rnd() ** 3, w = 0.014 + len * 0.045, o = this.onPlane(p, s, c[0][1] / l, 0.01), tip: V3 = [o[0], o[1] - len, o[2]], q = [0, 2.1, 4.2].map((g): V3 => [o[0] + Math.sin(g) * w, o[1], o[2] + Math.cos(g) * w]);
        if (rnd() < 0.45) for (let i = 0; i < 3; i++) k.poly([q[i]!, tip, q[(i + 1) % 3]!], ICICLE, { face: [Math.sin(i * 2.1 + 1.05), 0, Math.cos(i * 2.1 + 1.05)] });
      }
    }
  }
  private hip(a: V3, b: V3, s: Surf): void { this.site.k.beam([a[0], a[1] + 0.01, a[2]], [b[0], b[1] + 0.01, b[2]], 0.2, 0.09, [0, 1, 0], s, { caps: false, open: 'bottom' }); }
  chimney(id: number, cell: Cell, f: Extract<Cell['form'], { t: 'chimney' }>) {
    const k = this.site.k.pen(id), look = WALL_LOOK[f.look], [x, , z] = cell.c;
    k.box(x, f.y0, z, f.w, f.y1 - f.y0, f.d, cell.yaw, f.look === 'brick' ? surf('brick', { k: 0.85 }) : look.out);
    if (!f.top || !this.site.fine) return;
    k.box(x, f.y1 - 0.24, z, f.w + 0.1, 0.09, f.d + 0.1, cell.yaw, look.out, { foot: true });
    k.box(x, f.y1 - 0.06, z, f.w + 0.14, 0.08, f.d + 0.14, cell.yaw, surf('trim', { k: 0.8 }), { foot: true });
    for (const i of f.w > 0.8 ? [-1, 1] : [0]) k.lathe(x + (i * f.w) / 4, z, [[f.y1, 0.12], [f.y1 + 0.28, 0.095], [f.y1 + 0.32, 0.12], [f.y1 + 0.36, 0.12]], 8, surf('tile', { k: 1.4 }));
  }
  dormer(id: number, f: Extract<Cell['form'], { t: 'dormer' }>, p: Plane) {
    const k = this.site.k.pen(id), look = COVER_LOOK[p.cover], h = f.h, w = f.w / 2, back = p.run * f.q, deep = Math.min(p.run * (1 - f.q), ((h + 0.35) * p.run) / p.rise) + 0.15, foot = p.o[1] + p.rise * f.q, P = (s: number, y: number, d: number): V3 => [p.o[0] + p.u[0] * (f.s + s) - p.n[0] * (back + d), foot + y, p.o[2] + p.u[1] * (f.s + s) - p.n[1] * (back + d)], n: V3 = [p.n[0], 0, p.n[1]], u: V3 = [p.u[0], 0, p.u[1]], cheek = surf('stucco', { slot: 'wall' }), e = h * 0.72;
    k.poly([P(-w, -0.3, 0), P(w, -0.3, 0), P(w, e, 0), P(0, h, 0), P(-w, e, 0)], cheek, { face: n });
    for (const s of [-1, 1]) k.poly([P(s * w, -0.3, 0), P(s * w, e, 0), P(s * w, e, deep), P(s * w, -0.3, deep)], cheek, { face: [u[0] * s, 0, u[2] * s] });
    for (const s of [-1, 1]) { const a = P(0, h + 0.06, -0.15), b = P(s * (w + 0.14), e - 0.06, -0.15), c = P(s * (w + 0.14), e - 0.06, deep), d = P(0, h + 0.06, deep); k.poly([a, b, c, d], look.top, { face: [u[0] * s, 1.5, u[2] * s], uv: [[0, 0.7], [0, 0], [deep, 0], [deep, 0.7]] }); k.poly([a, b, P(s * (w + 0.14), e - 0.16, -0.15), P(0, h - 0.06, -0.15)], surf('timber', { slot: 'trim' }), { face: n }); }
    k.poly([P(-w, -0.3, deep), P(w, -0.3, deep), P(w, e, deep), P(0, h, deep), P(-w, e, deep)], cheek, { face: [-n[0], 0, -n[2]], ao: 0.7 });
    const g = w * 0.68;
    const { sf, uv } = picture({ p: 'small_a', slot: 'trim' }), put = (d: number): void => k.poly([P(-g, 0.08, d), P(g, 0.08, d), P(g, e - 0.04, d), P(-g, e - 0.04, d)], sf, { face: n, uv: [uv(0, 0), uv(1, 0), uv(1, 1), uv(0, 1)], room: [[-g, 0.8], [g, 0.8], [g, 1.8], [-g, 1.8]] });
    put(this.site.fine ? -0.03 : -0.1);
  }
}
