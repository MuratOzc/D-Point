import type { V3 } from '../../core/types/ids.ts';
import { clamp, lerp } from '../../core/math.ts';
import { scaled, share, type Draft, type Sup, type Rect, type Grain } from './draft.ts';
import { COVERS } from './materials.ts';
import type { Plane, RoofSpec, WingSpec } from './types.ts';
import { cutOpenings, raiseWall } from './walls.ts';
import { crown, tooth, parapet, type Edge } from './gables.ts';
import { layFloor } from './floors.ts';
import { dressRoof } from './rooftop.ts';
import { addBlock } from './blocks.ts';

const RIB_M = 0.46;
const TAU = Math.PI * 2;
interface Face { o: [number, number]; u: [number, number]; n: [number, number]; length: number; }

export class Roofer {
  private readonly d: Draft;
  private readonly grain: Grain;
  private readonly wing: number;
  private first = 0;
  constructor(d: Draft, grain: Grain, wing: number) {
    this.d = d;
    this.grain = grain;
    this.wing = wing;
  }

  build(w: WingSpec, spec: RoofSpec, walls: readonly (number | null)[], r: Rect, inner: Rect, eave: number, round: number) {
    const { d, grain, wing } = this, cover = spec.cover ?? (spec.type === 'flat' ? 'concrete' : spec.type === 'mansard' ? 'slate' : 'tile'), W = r.x1 - r.x0, D = r.z1 - r.z0, axis = spec.axis ?? (W >= D ? 'x' : 'z'), over = spec.over ?? (cover === 'thatch' ? 0.5 : 0.4), t = spec.type;
    if (t === 'none') return;
    if (t === 'flat') {
      const p = spec.parapet ?? 0.5;
      layFloor(d, grain, wing, inner, eave - (p > 0.05 ? 0.02 : 0), w.floors === 'timber' && cover !== 'concrete' ? 'timber' : cover === 'concrete' || cover === 'felt' ? 'concrete' : 'timber', cover, round, { name: 'top', stout: Math.max(1, (w.thick ?? 0) / 0.4) });
      if (p > 0.05) for (const i of walls) if (i !== null) parapet(d, grain, i, eave, p, !!spec.battlements);
      return;
    }
    const faces = this.faces(r, round), span = round ? W / 2 : axis === 'x' ? D / 2 : W / 2, pitch = ((spec.pitch ?? COVERS[cover].pitch) * Math.PI) / 180, rise = spec.rise ?? span * Math.tan(pitch);
    const onWall = (i: number | null | undefined) => (s0: number, s1: number, c: V3, h: V3) => { const s = i == null ? [] : share(d.patches[i], s0, s1, eave); return s.length ? s : d.carriers(c, [h[0], h[1], h[2] + 0.4], 0, c[1], 2.4); };
    const face = (k: number, a: { length?: number; run: number; rise: number; in0?: number; in1?: number; y?: number; back?: number; side?: number; over?: number; end0?: number; end1?: number; ridge?: boolean }): number => {
      const f = faces[k], back = a.back ?? 0, side = a.side ?? 0;
      return this.plane({ o: [f.o[0] + f.u[0] * side - f.n[0] * back, a.y ?? eave, f.o[1] + f.u[1] * side - f.n[1] * back], u: f.u, n: f.n, length: a.length ?? f.length, run: a.run, rise: a.rise, in0: a.in0 ?? 0, in1: a.in1 ?? 0, over: a.over ?? over, end0: a.end0 ?? 0, end1: a.end1 ?? 0, cover, ridge: a.ridge ?? false, lined: (t === 'dome' || t === 'barrel') && !cover.startsWith('sheet') });
    };
    const upon = (cells: readonly number[], length: number) => (s0: number, s1: number): Sup => cells.flatMap((i, k) => { if (i < 0) return []; const n = cells.length, o = Math.min(s1, ((k + 1) / n) * length) - Math.max(s0, (k / n) * length); return o > 0.05 ? [[i, o] as [number, number]] : []; });
    const link = (a: number[][], b: number[][]) => {
      const x = a[a.length - 1], y = b[b.length - 1], n = x.length;
      x.forEach((i, k) => { const j = y[Math.min(y.length - 1, Math.floor(((n - 1 - k + 0.5) / n) * y.length))]; if (i >= 0 && j >= 0) { this.lean(i, j); this.lean(j, i); } });
    };
    const eaves = axis === 'x' ? [0, 2] : [1, 3], ends = axis === 'x' ? [1, 3] : [0, 2], long = axis === 'x' ? W : D;
    if (round || t === 'pyramid' || t === 'spire' || t === 'dome') {
      const tiers = t === 'dome' ? 3 : 1, n = faces.length, H = spec.rise ?? (t === 'dome' ? span * 0.95 : t === 'spire' ? span * 3.4 : rise);
      for (let k = 0; k < n; k++) {
        const f = faces[k], depth = round ? span * Math.cos(Math.PI / n) : k % 2 ? W / 2 : D / 2;
        let below: number[] | null = null, y = eave, back = 0, side = 0, length = f.length;
        for (let i = 0; i < tiers; i++) {
          const a0 = (i / tiers) * (Math.PI / 2), a1 = ((i + 1) / tiers) * (Math.PI / 2), run = t === 'dome' ? depth * (Math.cos(a0) - Math.cos(a1)) : depth, up = t === 'dome' ? H * (Math.sin(a1) - Math.sin(a0)) : H, cut = (f.length / 2) * (run / depth);
          const pi = face(k, { length, run, rise: up, in0: cut, in1: cut, y, back, side, over: i || t === 'dome' ? 0 : Math.min(over, 0.3), ridge: false }), grid = this.tiles(pi, below ? upon(below, length) : onWall(walls[k]), { step: round ? 9 : undefined, rows: t === 'spire' ? Math.max(2, Math.round(H / 4)) : t === 'dome' ? 1 : undefined });
          below = grid[grid.length - 1];
          y += up; back += run; side += cut; length -= 2 * cut;
        }
      }
      return;
    }
    if (t === 'gable' || t === 'halfhip') {
      const cut = t === 'halfhip' ? 0.62 : 1, grids = eaves.map((k) => this.tiles(face(k, { run: span * cut, rise: rise * cut, end0: 0.28, end1: 0.28, ridge: cut === 1 }), onWall(walls[k])));
      for (const k of ends) crown(d, grain, walls[k]!, rise * cut, (v) => (v * cut) / 2, (v) => 1 - (v * cut) / 2);
      if (cut < 1) {
        const run = span * (1 - cut), top = eaves.map((k, j) => this.tiles(face(k, { run, rise: rise * (1 - cut), in0: run, in1: run, y: eave + rise * cut, back: span * cut, over: 0, ridge: true }), upon(grids[j][grids[j].length - 1], long), { rows: 1 }));
        for (const k of ends) this.tiles(face(k, { length: 2 * run, side: span * cut, run, rise: rise * (1 - cut), in0: run, in1: run, y: eave + rise * cut, over: 0.3 }), onEnd(walls[k]!, d, eave + rise * cut, span * cut), { rows: 1 });
        link(top[0]!, top[1]!);
      } else link(grids[0]!, grids[1]!);
      dressRoof(d, wing, w, spec, eaves.map((k) => this.planeOf(k, faces)), grids, r, eave, rise, axis);
      return;
    }
    if (t === 'hip' || t === 'mansard') {
      let y = eave, back = 0, below: (number[] | null)[] = [null, null, null, null], first: number[][][] = [], lx = W, lz = D;
      const tier = (run: number, up: number, o: number, ridge: boolean) => faces.map((f, k) => {
        const len = f.length - 2 * back, pi = face(k, { length: len, side: back, back, y, run, rise: up, in0: run, in1: run, over: o, ridge: ridge && len > 2 * run + 0.3 });
        return this.tiles(pi, below[k] ? upon(below[k], len) : onWall(walls[k]));
      });
      const step = (run: number, up: number, g: number[][][]): void => { below = g.map((x) => x[x.length - 1]); y += up; back += run; lx -= 2 * run; lz -= 2 * run; };
      if (t === 'mansard') { const up = spec.rise ?? 2.7, run = up * 0.34, g = tier(run, up, 0.25, false); first = g; step(run, up, g); }
      const half = Math.min(lx, lz) / 2;
      if (t === 'mansard' && half > 2.2) layFloor(d, grain, wing, { x0: r.x0 + back + 0.05, x1: r.x1 - back - 0.05, z0: r.z0 + back + 0.05, z1: r.z1 - back - 0.05 }, y + 0.12, 'timber', 'zinc', 0, { name: 'top', rim: below.flatMap((x) => x!.filter((i) => i >= 0)) });
      else { const up = t === 'mansard' ? half * 0.36 : rise * (half / span), g = tier(half, up, t === 'mansard' ? 0.1 : over, true); if (!first.length) first = g; const [a, b] = lx >= lz ? [0, 2] : [1, 3]; link(g[a!]!, g[b!]!); }
      const at = t === 'mansard' ? [0, 1, 2, 3] : eaves, planes = at.map((k) => this.planeOf(k, faces));
      dressRoof(d, wing, w, spec, planes, at.map((k) => first[k]!), r, eave, y - eave + 0.3, axis);
      return;
    }
    if (t === 'shed') {
      const k = { front: 0, left: 1, back: 2, right: 3 }[spec.falls ?? 'front'], deep = k % 2 ? W : D, up = spec.rise ?? deep * Math.tan(pitch), hi = (k + 2) % 4, a = (k + 1) % 4, b = (k + 3) % 4;
      crown(d, grain, walls[hi]!, up, () => 0, () => 1, 3);
      crown(d, grain, walls[a]!, up, (v) => v, () => 1, 2.4);
      crown(d, grain, walls[b]!, up, () => 0, (v) => 1 - v, 2.4);
      const g = this.tiles(face(k, { run: deep, rise: up, end0: 0.25, end1: 0.25, ridge: false }), onWall(walls[k])), top = walls[hi];
      if (top != null) for (const [j, i] of g[g.length - 1].entries()) { const n = g[0].length, s = share(d.patches[top], ((n - 1 - j) / n) * d.walls[top].length, ((n - j) / n) * d.walls[top].length, eave + up); if (s.length) this.lean(i, s[0][0], 0.45); }
      return;
    }
    if (t === 'barrel') {
      const m = 3, up = spec.rise ?? span * 0.9, x = (i: number) => span * (1 - Math.cos(((i / m) * Math.PI) / 2)), yy = (i: number): number => up * Math.sin(((i / m) * Math.PI) / 2), tiers: number[][] = [], tops = eaves.map((k) => {
        const own: number[] = [];
        tiers.push(own);
        let below: number[] | null = null, last: number[][] = [];
        for (let i = 0; i < m; i++) {
          own.push(face(k, { run: x(i + 1) - x(i), rise: yy(i + 1) - yy(i), y: eave + yy(i), back: x(i), over: i ? 0 : 0.08, end0: 0.12, end1: 0.12 }));
          last = this.tiles(own[i]!, below ? upon(below, long) : onWall(walls[k]), { rows: 1, step: grain.coarse ? 6 : 3.8 });
          below = last[0]!;
        }
        return last;
      });
      const bends = Array.from({ length: m + 1 }, (_, i) => yy(i) / up), inset: Edge = (v) => { const i = Math.min(m - 1, Math.max(0, bends.findLastIndex((b) => b <= v))); return lerp(x(i), x(i + 1), (v - bends[i]) / (bends[i + 1] - bends[i])) / (2 * span); };
      for (const k of ends) crown(d, grain, walls[k]!, up, inset, (v) => 1 - inset(v), 1.6, bends);
      link(tops[0]!, tops[1]!);
      if (cover === 'glass') this.ribs(tiers, walls, eaves);
      return;
    }
    const n = spec.teeth ?? Math.max(1, Math.round(D / 7)), deep = D / n, up = spec.rise ?? 2.6;
    for (let i = 0; i < n; i++) {
      const z1 = r.z1 - i * deep, z0 = z1 - deep;
      if (i) for (let c = 0, m = Math.max(1, Math.round(W / 6) - 1); c < m; c++) addBlock(d, { at: [r.x0 + (W * (c + 1)) / (m + 1), 0, z1], size: [0.34, eave, 0.34], look: 'column', mat: 'concrete', crushT: 30 });
      const wi = d.addWall({ o: [r.x0, z1], u: [1, 0], length: W, thick: 0.16, levels: [eave, eave + up], openings: [], look: w.upper ?? w.wall ?? 'brick', upper: w.upper ?? w.wall ?? 'brick', trim: 0, inner: false, lean: 0, bend: 0, wing });
      cutOpenings(d, wi, { window: 'strip', bay: 3.1, w: 2.75, h: up - 0.7, sill: 0.35 }, false, 0);
      raiseWall(d, grain, wi);
      for (const k of [1, 3] as const) if (walls[k] != null) {
        const side = d.walls[walls[k]], a = (z1 - side.o[1]) * side.u[1], b = (z0 - side.o[1]) * side.u[1];
        tooth(d, walls[k], Math.min(a, b), Math.max(a, b), eave, up, k === 1);
      }
      const p = this.plane({ o: [r.x1, eave, z0], u: [-1, 0], n: [0, -1], length: W, run: deep, rise: up, in0: 0, in1: 0, over: i === n - 1 ? 0.2 : 0, end0: 0.15, end1: 0.15, cover, ridge: false, lined: false });
      this.tiles(p, (_s0, _s1, c, h) => d.carriers([c[0], 0, z0], [h[0], 0.1, 0.4], 0, eave, 0.6), { step: grain.coarse ? 6 : 3.6 }).at(-1)!.forEach((c, j, row) => { const s = share(d.patches[wi], (1 - (j + 1) / row.length) * W, (1 - j / row.length) * W, eave + up); if (s.length) this.lean(c, s[0][0], 0.5); });
    }
  }

  private plane(p: Omit<Plane, 'yaw' | 'thick'>) {
    this.d.planes.push({ ...p, yaw: Math.atan2(-p.u[1], p.u[0]), thick: COVERS[p.cover].thick });
    return this.d.planes.length - 1;
  }
  private tiles(pi: number, foot: (s0: number, s1: number, c: V3, h: V3) => Sup, o: { rows?: number; step?: number; name?: string } = {}) {
    const { d, grain } = this, p = d.planes[pi], slant = Math.hypot(p.run, p.rise), rows = o.rows ?? Math.max(1, Math.round(slant / (grain.coarse ? grain.step : 3.1))), cols = Math.max(1, Math.round(p.length / (o.step ?? (grain.coarse ? grain.step : 2.4)))), mat = COVERS[p.cover].mat, grid: number[][] = [];
    for (let r = 0; r < rows; r++) {
      const q0 = r / rows, q1 = (r + 1) / rows, m = (q0 + q1) / 2, lo = p.in0 * m, hi = p.length - p.in1 * m, row: number[] = [];
      for (let k = 0; k < cols; k++) {
        const s0 = lerp(lo, hi, k / cols), s1 = lerp(lo, hi, (k + 1) / cols), mid = (s0 + s1) / 2, back = p.run * m;
        if (s1 - s0 < 0.12) { row.push(-1); continue; }
        const c: V3 = [p.o[0] + p.u[0] * mid - p.n[0] * back, p.o[1] + p.rise * m + p.thick / 2, p.o[2] + p.u[1] * mid - p.n[1] * back], h: V3 = [(s1 - s0) / 2, Math.max(0.05, (p.thick / 2) * (slant / Math.max(p.run, 0.05))), Math.max(0.05, (p.run * (q1 - q0)) / 2)];
        const under = r ? grid[r - 1] : [], sup: Sup = r ? [[under[k], 0.6], ...scaled([k - 1, k + 1].filter((j) => under[j] !== undefined && under[j]! >= 0).map((j) => [under[j]!, 1]), 0.4)] : foot(s0, s1, c, h);
        row.push(d.add(`${o.name ?? 'r'}${pi}.${r}.${k}`, 'roof', mat, c, h, sup.filter(([i]) => i >= 0), { t: 'roof', plane: pi, q0, q1, f0: k / cols, f1: (k + 1) / cols }, { yaw: p.yaw, slope: p.run > 0.05 ? -p.rise / p.run : 0, solid: mat !== 'glass' }));
      }
      grid.push(row);
    }
    return grid;
  }
  private ribs(planes: readonly (readonly number[])[], walls: readonly (number | null)[], eaves: readonly number[]): void {
    const d = this.d, ends: number[][] = [];
    planes.forEach((tiers, j) => {
      const wall = walls[eaves[j]];
      let below: number[] = [];
      for (const pi of tiers) {
        const p = d.planes[pi], panes = d.cells.flatMap((c, i) => (c.form.t === 'roof' && c.form.plane === pi ? [i] : [])), n = panes.length, bay = p.length / n, slant = Math.hypot(p.run, p.rise), row: number[] = [];
        for (let k = 0; k <= n; k++) {
          const s = clamp(k * bay, 0.12, p.length - 0.12), back = p.run / 2 - (RIB_M * p.rise) / slant / 2;
          const c: V3 = [p.o[0] + p.u[0] * s - p.n[0] * back, p.o[1] + p.rise / 2 - (RIB_M * p.run) / slant / 2, p.o[2] + p.u[1] * s - p.n[1] * back], sup: Sup = below.length ? [[below[k]!, 1]] : wall == null ? [] : share(d.patches[wall]!, s - 0.4, s + 0.4, p.o[1]);
          row.push(d.add(`i${pi}.${k}`, 'frame', 'sheet', c, [0.12, (RIB_M / 2) * (slant / p.run), p.run / 2], sup, { t: 'rib', plane: pi, s, q0: 0, q1: 1, bay: k < n ? bay : 0 }, { yaw: p.yaw, slope: -p.rise / p.run, hp: 5, crushT: 22, massT: 0.9 }));
        }
        panes.forEach((i, k) => { d.cells[i]!.sup = [[row[k]!, 0.5], [row[k + 1]!, 0.5]]; d.cells[i]!.need = 0.6; });
        below = row;
      }
      ends.push(below);
    });
    const [a, b] = ends as [number[], number[]];
    a.forEach((i, k) => { const j = b[b.length - 1 - k]!; this.lean(i, j, 0.55); this.lean(j, i, 0.55); });
  }
  private planeOf(k: number, faces: readonly { n: readonly [number, number] }[]) {
    const n = faces[k].n, all = this.d.planes;
    for (let i = this.first; i < all.length; i++) if (Math.abs(all[i].n[0] - n[0]) + Math.abs(all[i].n[1] - n[1]) < 0.01) return i;
    return -1;
  }
  private faces(r: Rect, round: number): Face[] {
    this.first = this.d.planes.length;
    const n = round || 4, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, W = r.x1 - r.x0, D = r.z1 - r.z0;
    return Array.from({ length: n }, (_, k) => {
      const a = (k / n) * TAU, nx = Math.round(Math.sin(a) * 1e6) / 1e6 + 0, nz = Math.round(Math.cos(a) * 1e6) / 1e6 + 0, length = round ? W * Math.sin(Math.PI / n) : k % 2 ? D : W, dist = round ? (W / 2) * Math.cos(Math.PI / n) : (k % 2 ? W : D) / 2;
      return { o: [cx + nx * dist - (nz * length) / 2, cz + nz * dist + (nx * length) / 2], u: [nz, -nx + 0], n: [nx, nz], length };
    });
  }
  private lean(i: number, on: number, weight = 0.25) {
    const c = this.d.cells[i], k = c.sup.length ? 1 - weight : 0;
    c.sup = [...c.sup.map(([j, w]) => [j, w * k] as const), [on, c.sup.length ? weight : 1] as const];
  }
}
const onEnd = (wi: number | null, d: Draft, y: number, side: number) => (s0: number, s1: number) => (wi === null ? [] : share(d.patches[wi], s0 + side, s1 + side, y));
