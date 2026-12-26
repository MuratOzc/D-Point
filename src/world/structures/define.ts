import type { V3 } from '../../core/types/ids.ts';
import { clamp, lerp } from '../../core/math.ts';
import { Draft, scaled, share, type CellOpts, type Sup } from './draft.ts';
import { FITTED_SOLIDS } from './fitted.ts';
import { COVERS, DOORS, MATS, WALLS, WINDOWS } from './materials.ts';
import { loosened, type Loose } from './rules.ts';
import type { BlockSpec, BuildingShape, BuildingSpec, Cell, CoverId, DoorId, Facade, Opening, Plane, RoofSpec, Style, WindowId, WingSpec } from './types.ts';

const TAU = Math.PI * 2;
const HOLES = new Set<string>(['open', 'openarch', 'passage', 'archway']);
export const isHole = (k: WindowId | DoorId): boolean => HOLES.has(k);
type Edge = (v: number) => number;
interface Rect { x0: number; x1: number; z0: number; z1: number; }

class Mason {
  readonly d: Draft;
  readonly spec: BuildingSpec;
  readonly wide: number;
  readonly coarse: boolean;
  private readonly step: number;
  readonly style: Style;
  readonly grounds: BuildingShape['grounds'][number][] = [];
  private wing = 0;
  constructor(spec: BuildingSpec, seed: number, style: Style) {
    this.spec = spec;
    this.d = new Draft(seed);
    this.coarse = spec.grain === 'coarse' || spec.grain === 'bulk';
    this.step = spec.grain === 'bulk' ? 9 : 5;
    this.wide = spec.grain === 'bulk' ? 9.5 : this.coarse ? 5.6 : 2.7;
    this.style = style;
  }

  addWing(w: WingSpec, index: number) {
    this.wing = index;
    const d = this.d, first = d.cells.length, base = w.base ?? 0, n = Math.max(1, Math.round(w.storeys ?? 1)), h = w.storey ?? 2.7, levels = [base];
    for (let i = 0; i < n; i++) levels.push(levels[i] + (i === 0 ? w.ground ?? h : h));
    const [cx, cz] = w.at ?? [0, 0], [W, D] = w.size, look = w.wall ?? 'plaster', upper = w.upper ?? look, thick = w.thick ?? WALLS[look].thick, eave = levels[n];
    const roof = typeof w.roof === 'object' ? w.roof : { type: w.roof ?? 'gable' }, walls: (number | null)[] = [], round = w.round ? Math.max(6, w.round) : 0;
    if (base < 0.05) this.grounds.push({ x: cx, z: cz, w: W, d: D, round, look, inner: w.floors === 'concrete' ? 'concrete' : 'timber' });
    const sides = round || 4, R = W / 2, lean = round ? (R * (1 - (w.taper ?? 1)) * Math.cos(Math.PI / sides)) / (eave - base) : 0;
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * TAU, nx = Math.sin(a), nz = Math.cos(a), length = round ? 2 * R * Math.sin(Math.PI / sides) : k % 2 ? D : W, r = round ? R * Math.cos(Math.PI / sides) : (k % 2 ? W : D) / 2;
      const own = round ? w.front : [w.front, w.left, w.back, w.right][k];
      if (own === false) { walls.push(null); continue; }
      const facade = own ?? w.facade ?? {}, ux = nz + 0, uz = -nx + 0;
      const i = d.addWall({ o: [cx + nx * r - (ux * length) / 2, cz + nz * r - (uz * length) / 2], u: [Math.round(ux * 1e6) / 1e6 + 0, Math.round(uz * 1e6) / 1e6 + 0], length, thick, levels, openings: [], look, upper, trim: round ? thick * Math.tan(Math.PI / sides) * 0.5 : k % 2 ? thick : 0, inner: false, lean, bend: round ? TAU / sides : 0, wing: this.wing });
      this.cutOpenings(i, facade, !round || k === 0, round ? k : 0);
      walls.push(i);
    }
    const outer: Rect = { x0: cx - W / 2, x1: cx + W / 2, z0: cz - D / 2, z1: cz + D / 2 }, legs = base > 0.05 ? d.cells.flatMap((c, i) => (c.part === 'frame' && !c.sup.length && Math.abs(c.c[0] - cx) < W / 2 + 1 && Math.abs(c.c[2] - cz) < D / 2 + 1 ? [i] : [])) : [];
    if (base > 0.05 && [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => (a || b) && !d.carriers([cx + a * (W / 2 - 0.2), base, cz + b * (D / 2 - 0.2)], [0.2, 0.1, 0.2], 0, base).length))) this.deck(outer, base, w.floors === 'timber' || !w.floors ? 'timber' : 'concrete', null, round, { name: 'foot', hung: true });
    for (const i of walls) if (i !== null) this.raise(i);
    const inner: Rect = { x0: cx - W / 2 + thick, x1: cx + W / 2 - thick, z0: cz - D / 2 + thick, z1: cz + D / 2 - thick }, floors = w.floors ?? (n > 1 || (roof.type !== 'flat' && roof.type !== 'none' && !round) ? 'timber' : false);
    if (!round && floors && (w.rooms ?? Math.min(W, D) > 5)) this.partitions(inner, levels);
    if (floors) for (let i = 1; i < n; i++) this.deck(inner, levels[i], floors, null, round);
    if (floors && roof.type !== 'flat' && roof.type !== 'none') this.deck(inner, eave, floors, null, round);
    this.roof(w, roof, walls, outer, inner, eave, round);
    this.balconies(walls);
    this.topples(walls, levels, outer, first);
    if (legs.length > 2) d.topples.push({ base: legs, load: d.cells.flatMap((c, i) => (i >= first || (c.part === 'frame' && c.sup.some(([j]) => legs.includes(j))) ? [i] : [])), above: 0, need: 0.7 });
  }

  private cutOpenings(wi: number, f: Facade, doors: boolean, turn: number): void {
    const w = this.d.walls[wi], L = w.length, rng = this.d.rng, lv = w.levels, margin = w.bend ? 0.12 : Math.max(0.5, w.thick + 0.2), taken: [number, number, number][] = [];
    if (doors) for (const q of f.doors ?? []) {
      const s = typeof q === 'string' ? { kind: q } : q, def = DOORS[s.kind], width = Math.min(s.w ?? def.w, L - 2 * margin), h = Math.min(s.h ?? def.h, lv[lv.length - 1] - lv[0] - 0.25), bay = f.ground?.bay ?? f.bay ?? 2.9, n = Math.max(1, Math.floor((L - 2 * margin + 0.4) / bay)), gap = (L - 2 * margin) / n;
      let at = (s.at ?? 0.5) * L;
      if (width < 2 && n > 1) at = margin + gap * (clamp(Math.floor((at - margin) / gap), 0, n - 1) + 0.5);
      const s0 = clamp(at - width / 2, margin, L - margin - width);
      if (taken.some(([a, b]) => s0 < b + 0.3 && s0 + width > a - 0.3)) continue;
      taken.push([s0, s0 + width, lv[0]! + h]);
      w.openings.push({ kind: s.kind, s0, s1: s0 + width, y0: lv[0], y1: lv[0] + h, bay: 0, storey: 0, shutters: false, balcony: false });
    }
    for (let k = 0; k < lv.length - 1; k++) {
      const g = k === 0 && f.ground ? { ...f, ...f.ground } : f, kind = g.window ?? 'casement';
      if (kind === 'none' || (w.bend && kind !== 'open' && kind !== 'strip' && (turn + k) % 2)) continue;
      const def = WINDOWS[kind], bay = g.bay ?? 2.9, n = w.bend ? 1 : Math.max(0, Math.floor((L - 2 * margin + 0.4) / Math.max(bay, 0.5))), gap = (L - 2 * margin) / Math.max(n, 1), width = Math.min(g.w ?? def[0], gap - 0.35), H = lv[k + 1] - lv[k], sill = Math.min(g.sill ?? def[2], H * 0.6), h = Math.min(g.h ?? def[1], H - sill - 0.24);
      if (width < 0.25 || h < 0.35) continue;
      for (let i = 0; i < n; i++) {
        const mid = margin + gap * (i + 0.5), s0 = mid - width / 2, s1 = mid + width / 2, y0 = lv[k] + sill;
        const blind = rng.next() < (g.skip ?? 0), balcony = k > 0 && rng.next() < (g.balcony ?? 0);
        if (blind || taken.some(([a, b, top]) => s0 < b + 0.3 && s1 > a - 0.3 && lv[k] < top)) continue;
        w.openings.push({ kind, s0, s1, y0: balcony ? lv[k] + 0.1 : y0, y1: y0 + h, bay: i, storey: k, shutters: g.shutters ?? (kind === 'casement' && gap > width * 2.1), balcony });
      }
    }
  }

  private raise(wi: number, o: CellOpts = {}) {
    const d = this.d, w = d.walls[wi], lv = w.levels.flatMap((y, i) => { const h = i ? y - w.levels[i - 1] : 0, n = h > TALL_M ? Math.ceil(h / COURSE_M) : 1; return Array.from({ length: n }, (_, j) => y - (h * (n - 1 - j)) / n); }), low = w.levels[1] - 0.01, patches = d.patches[wi], part = w.inner ? 'partition' : 'wall', thick = Math.max(1, w.thick / WALLS[w.look].thick), stout = thick ** 2, heavy = thick > FORTRESS ? stout : thick, id = `${w.inner ? 'p' : 'w'}${wi}`;
    const put = (name: string, s0: number, s1: number, y0: number, y1: number, k: number, sup: Sup, holes: readonly number[] = []): number => {
      const b = d.box(w, s0, s1, y0, y1), { mat } = WALLS[lv[k] > low ? w.upper : w.look], i = d.add(`${id}.${name}`, part, mat, b.c, b.h, sup, { t: 'panel', wall: wi, quad: [s0, y0, s1, y0, s1, y1, s0, y1], outer: true, holes }, { yaw: w.yaw, hp: stout, crushT: MATS[mat].crushT * heavy, ...o });
      patches.push({ i, s0, s1, y0, y1 });
      return i;
    };
    const ground = (s0: number, s1: number): Sup => { if (lv[0] < 0.05) return []; const b = d.box(w, s0, s1, lv[0], lv[0] + 0.1); return d.carriers(b.c, [b.h[0], b.h[1], b.h[2] + 0.1], w.yaw, lv[0]); };
    let open: { s0: number; s1: number; y0: number; k: number; sup: Sup }[] = [];
    const glazed = new Set<Opening>();
    for (let k = 0; k < lv.length - 1; k++) {
      const yl = lv[k], yt = lv[k + 1], ops = w.openings.filter((q) => q.y0 < yt - 0.1 && q.y1 > yl + 0.1).sort((a, b) => a.s0 - b.s0), piers: { i: number; s0: number; s1: number }[] = [];
      if (this.coarse && k && ops.every((q) => q.y0 >= yl && q.y1 <= yt - 0.1 && !isHole(q.kind))) {
        for (const q of open) if (yl - q.y0 > 0.12) put(`${q.k}.o${Math.round(q.s0 * 10)}`, q.s0, q.s1, q.y0, yl, q.k, q.sup);
        open = [];
        const lower = patches.slice(), cuts = [0, ...ops.slice(1).map((q, j) => (ops[j].s1 + q.s0) / 2), w.length], at = [0];
        cuts.forEach((c, j) => { if (j && (j === cuts.length - 1 || cuts[j + 1] - at[at.length - 1] > this.wide + 0.6)) at.push(c); });
        const parts = at.slice(1).flatMap((e, j) => { const s = at[j], n = ops.some((q) => q.s0 > s && q.s1 < e) ? 1 : Math.max(1, Math.ceil((e - s) / this.wide - 0.1)); return Array.from({ length: n }, (_, i) => [lerp(s, e, i / n), lerp(s, e, (i + 1) / n)] as const); });
        parts.forEach(([a, b], j) => {
          const holes = ops.filter((q) => q.s0 > a && q.s1 < b), side = [parts[j - 1], parts[j + 1]].flatMap((x) => (x ? share(lower, x[0], x[1], yl) : []));
          for (const q of holes) glazed.add(q);
          put(`${k}.${j}`, a, b, yl, yt, k, [...scaled(share(lower, a, b, yl), 0.6), ...scaled(side, 0.4)], holes.map((q) => w.openings.indexOf(q)));
        });
        continue;
      }
      let s = 0;
      for (const q of [...ops, null]) {
        const e = q ? q.s0 : w.length;
        if (e - s > 0.06) for (let i = 0, n = Math.max(1, Math.ceil((e - s) / this.wide)); i < n; i++) piers.push({ i: -1, s0: lerp(s, e, i / n), s1: lerp(s, e, (i + 1) / n) });
        if (q) s = Math.max(s, q.s1);
      }
      const lower = patches.slice();
      piers.forEach((p, j) => {
        const below = k ? share(lower, p.s0, p.s1, yl) : ground(p.s0, p.s1), a = piers[j - 1], b = piers[j + 1], side = k ? [...(a ? share(lower, a.s0, a.s1, yl) : []), ...(b ? share(lower, b.s0, b.s1, yl) : [])] : [];
        p.i = put(`${k}.${j}`, p.s0, p.s1, yl, yt, k, k ? [...scaled(below, 0.6), ...scaled(side, 0.4)] : below);
      });
      const beside = (a: number, b: number): Sup => piers.filter((p) => Math.abs(p.s1 - a) < 0.05 || Math.abs(p.s0 - b) < 0.05).map((p) => [p.i, 0.5]), next: typeof open = [];
      for (const q of open) {
        const up = ops.find((x) => Math.abs(x.s0 - q.s0) < 0.03 && Math.abs(x.s1 - q.s1) < 0.03 && x.y0 >= yl - 0.01);
        const y1 = up ? up.y0 : yl;
        if (y1 - q.y0 > 0.12) put(`${q.k}.o${Math.round(q.s0 * 10)}`, q.s0, q.s1, q.y0, y1, q.k, q.sup);
      }
      for (const q of ops) {
        const merged = open.some((x) => Math.abs(x.s0 - q.s0) < 0.03 && Math.abs(x.s1 - q.s1) < 0.03);
        if (!merged && q.y0 > yl + 0.12) put(`${k}.u${Math.round(q.s0 * 10)}`, q.s0, q.s1, yl, q.y0, k, k ? [...beside(q.s0, q.s1), ...scaled(share(lower, q.s0, q.s1, yl), 0.6)] : ground(q.s0, q.s1));
        if (q.y1 < yt - 0.02) next.push({ s0: q.s0, s1: q.s1, y0: q.y1, k, sup: beside(q.s0, q.s1) });
        else if (q.y1 <= yt + 0.02) next.push({ s0: q.s0, s1: q.s1, y0: yt, k, sup: beside(q.s0, q.s1) });
      }
      open = next;
    }
    for (const q of open) if (lv[lv.length - 1]! - q.y0 > 0.12) put(`${q.k}.t${Math.round(q.s0 * 10)}`, q.s0, q.s1, q.y0, lv[lv.length - 1]!, q.k, q.sup);
    w.openings.forEach((q, k) => { if (!glazed.has(q)) this.fill(wi, q, k); });
  }
  private fill(wi: number, q: Opening, k: number) {
    if (isHole(q.kind)) return;
    const d = this.d, w = d.walls[wi], near: Sup = d.patches[wi].filter((p) => (Math.abs(p.s1 - q.s0) < 0.05 || Math.abs(p.s0 - q.s1) < 0.05) && p.y0 < q.y1 && p.y1 > q.y0).map((p) => [p.i, 1]);
    const around: Sup = near.length ? near : d.patches[wi].filter((p) => p.s0 < q.s1 && p.s1 > q.s0 && Math.abs(p.y0 - q.y1) < 0.05).map((p) => [p.i, 1]);
    const door = (DOORS as Partial<Record<string, (typeof DOORS)[DoorId]>>)[q.kind];
    if (door) {
      const n = q.kind === 'hangar' ? Math.max(2, Math.round((q.s1 - q.s0) / 3.4)) : door.leaves;
      for (let j = 0; j < n; j++) {
        const b = d.box(w, lerp(q.s0, q.s1, j / n), lerp(q.s0, q.s1, (j + 1) / n), q.y0, q.y1, Math.min(0.14, w.thick * 0.35), 0.08);
        d.add(`d${wi}.${k}.${j}`, 'door', door.mat!, b.c, b.h, around, { t: 'leaf', wall: wi, opening: k, part: j, parts: n }, { yaw: w.yaw, hp: 0.5, crushT: 2, need: 0.45 });
      }
      return;
    }
    const b = d.box(w, q.s0, q.s1, q.y0, q.y1, Math.min(0.12, w.thick * 0.3), 0.08), mat = q.kind === 'louvre' ? 'timber' : q.kind === 'screen' ? 'plaster' : 'glass';
    d.add(`g${wi}.${k}`, 'window', mat, b.c, b.h, around, { t: 'pane', wall: wi, opening: k, part: 0, parts: 1 }, { yaw: w.yaw, need: 0.9, crushT: 0.2, solid: mat !== 'glass' });
  }

  private partitions(r: Rect, levels: readonly number[]) {
    const d = this.d, W = r.x1 - r.x0, D = r.z1 - r.z0, alongX = W >= D, L = alongX ? W : D, S = alongX ? D : W, rng = d.rng, thick = 0.14;
    const put = (x: boolean, at: number, off0: number, length: number, gaps: readonly number[]): void => {
      const o: [number, number] = x ? [off0, at + thick / 2] : [at + thick / 2, off0 + length], openings: Opening[] = [];
      for (let k = 0; k < levels.length - 1; k++) for (const g of gaps) openings.push({ kind: 'open', s0: g - 0.5, s1: g + 0.5, y0: levels[k], y1: Math.min(levels[k] + 2.05, levels[k + 1]! - 0.3), bay: 0, storey: k, shutters: false, balcony: false });
      const wi = d.addWall({ o, u: x ? [1, 0] : [0, -1], length, thick, levels, openings, look: 'plaster', upper: 'plaster', trim: 0, inner: true, lean: 0, bend: 0, wing: this.wing });
      this.raise(wi, { hp: 0.35, crushT: 8 });
    };
    const spine = S > 6.4, mid = (alongX ? r.z0 + r.z1 : r.x0 + r.x1) / 2 + (spine ? rng.range(-0.06, 0.06) * S : 0), a0 = alongX ? r.x0 : r.z0;
    if (spine) { const n = Math.max(1, Math.round(L / 7)); put(alongX, mid, a0, L, Array.from({ length: n }, (_, i) => (L * (i + rng.range(0.3, 0.7))) / n)); }
    const n = Math.max(L > 5.5 ? 1 : 0, Math.round(L / (this.coarse ? 9 : 6)) - 1), b0 = alongX ? r.z0 : r.x0;
    for (let i = 1; i <= n; i++) put(!alongX, a0 + (L * (i + rng.range(-0.14, 0.14))) / (n + 1), b0, S, spine ? [S * 0.2, S * 0.78] : [S * rng.range(0.25, 0.75)]);
  }

  private deck(r: Rect, y: number, mat: 'timber' | 'concrete', cover: CoverId | null, round: number, o: { name?: string; stout?: number; hung?: boolean } = {}) {
    const d = this.d, W = r.x1 - r.x0, D = r.z1 - r.z0, alongX = W >= D, L = alongX ? W : D, S = alongX ? D : W, n = Math.max(1, Math.round(L / (this.coarse ? this.step : 3))), m = S > (this.step > 5 ? 10.5 : 5) ? 2 : 1, stout = o.stout ?? 1, th = mat === 'concrete' ? 0.24 * stout : 0.22, out: number[] = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const a0 = lerp(0, L, i / n), a1 = lerp(0, L, (i + 1) / n), b0 = lerp(0, S, j / m), b1 = lerp(0, S, (j + 1) / m), q = alongX ? { x0: r.x0 + a0, x1: r.x0 + a1, z0: r.z0 + b0, z1: r.z0 + b1 } : { x0: r.x0 + b0, x1: r.x0 + b1, z0: r.z0 + a0, z1: r.z0 + a1 };
      const cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2, ex = (q.x1 - q.x0) / 2, ez = (q.z1 - q.z0) / 2;
      if (round && Math.hypot(cx - (r.x0 + r.x1) / 2, cz - (r.z0 + r.z1) / 2) > W * 0.62) continue;
      const c: V3 = [cx, y - th / 2, cz], sup = d.carriers(c, [ex + 0.2, th / 2, ez + 0.2], 0, y - 0.25, th + 0.1);
      d.cells.forEach((p, k) => { if (p.part === 'frame' && Math.abs(p.c[0] - cx) < ex + 0.1 && Math.abs(p.c[2] - cz) < ez + 0.1 && Math.abs(p.c[1] + p.h[1] - y) < th + 0.1 && !sup.some(([q]) => q === k)) sup.push([k, 4]); });
      if (!sup.length && !o.hung) continue;
      out.push(d.add(`${o.name ?? 'f'}${this.wing}_${Math.round(y * 10)}.${i}.${j}`, cover ? 'roof' : 'floor', cover ? COVERS[cover].mat : mat, c, [ex, th / 2, ez], sup, { t: 'floor', x0: q.x0, z0: q.z0, x1: q.x1, z1: q.z1, y, mat, wing: this.wing, deck: !!cover, cover, joists: alongX ? 'z' : 'x' }, { need: 0.45, ...(cover ? { massT: ex * ez * 4 * (mat === 'concrete' ? 0.6 * stout : 0.12), hp: mat === 'concrete' ? 0.5 * stout ** 2 : 1 } : {}) }));
    }
    if (o.hung) for (const i of out) if (!d.cells[i].sup.length) for (const j of out) {
      const a = d.cells[i], b = d.cells[j];
      if (b.sup.length && i !== j && Math.abs(a.c[0] - b.c[0]) < a.h[0] + b.h[0] + 0.05 && Math.abs(a.c[2] - b.c[2]) < a.h[2] + b.h[2] + 0.05) { a.sup = [[j, 1]]; break; }
    }
    return out;
  }

  private crown(wi: number | null, rise: number, lo: Edge, hi: Edge, step = 1.9, bends: readonly number[] = [0, 1]) {
    if (wi === null || rise < 0.15) return;
    const d = this.d, w = d.walls[wi], L = w.length, eave = w.levels[w.levels.length - 1], mat = WALLS[w.upper].mat, patches = d.patches[wi];
    const rows = bends.slice(1).flatMap((to, i) => { const from = bends[i], n = Math.max(1, Math.round((rise * (to - from)) / (this.coarse ? step * 1.6 : step))); return Array.from({ length: n }, (_, k) => [lerp(from, to, k / n), lerp(from, to, (k + 1) / n)] as const); });
    for (const [k, [v0, v1]] of rows.entries()) {
      const y0 = eave + rise * v0, y1 = eave + rise * v1, a = [lo(v0) * L, hi(v0) * L] as const, b = [lo(v1) * L, hi(v1) * L] as const, mean = (a[1] - a[0] + b[1] - b[0]) / 2, m = Math.max(1, Math.round(mean / (this.wide * 0.95))), fresh: typeof patches = [];
      for (let j = 0; j < m; j++) {
        const s0 = lerp(a[0], a[1], j / m), s1 = lerp(a[0], a[1], (j + 1) / m), s2 = lerp(b[0], b[1], (j + 1) / m), s3 = lerp(b[0], b[1], j / m), p0 = (s0 + s3) / 2, p1 = (s1 + s2) / 2;
        if (p1 - p0 < 0.2) continue;
        const box = d.box(w, p0, p1, y0, y1);
        if (box.h[0] < 0.08) continue;
        fresh.push({ i: d.add(`w${wi}.g${k}.${j}`, 'gable', mat, box.c, box.h, share(patches, p0, p1, y0), { t: 'panel', wall: wi, quad: [s0, y0, s1, y0, s2, y1, s3, y1], outer: true, holes: [] }, { yaw: w.yaw }), s0: p0, s1: p1, y0, y1 });
      }
      patches.push(...fresh);
    }
  }

  private plane(p: Omit<Plane, 'yaw' | 'thick'>) {
    this.d.planes.push({ ...p, yaw: Math.atan2(-p.u[1], p.u[0]), thick: COVERS[p.cover].thick });
    return this.d.planes.length - 1;
  }
  private tiles(pi: number, foot: (s0: number, s1: number, c: V3, h: V3) => Sup, o: { rows?: number; step?: number; name?: string } = {}) {
    const d = this.d, p = d.planes[pi], slant = Math.hypot(p.run, p.rise), rows = o.rows ?? Math.max(1, Math.round(slant / (this.coarse ? this.step : 3.1))), cols = Math.max(1, Math.round(p.length / (o.step ?? (this.coarse ? this.step : 2.4)))), mat = COVERS[p.cover].mat, grid: number[][] = [];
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

  private roof(w: WingSpec, spec: RoofSpec, walls: readonly (number | null)[], r: Rect, inner: Rect, eave: number, round: number) {
    const d = this.d, cover = spec.cover ?? (spec.type === 'flat' ? 'concrete' : spec.type === 'mansard' ? 'slate' : 'tile'), W = r.x1 - r.x0, D = r.z1 - r.z0, axis = spec.axis ?? (W >= D ? 'x' : 'z'), over = spec.over ?? (cover === 'thatch' ? 0.5 : 0.4), t = spec.type;
    if (t === 'none') return;
    if (t === 'flat') {
      const p = spec.parapet ?? 0.5;
      this.deck(inner, eave - (p > 0.05 ? 0.02 : 0), w.floors === 'timber' && cover !== 'concrete' ? 'timber' : cover === 'concrete' || cover === 'felt' ? 'concrete' : 'timber', cover, round, { name: 'top', stout: Math.max(1, (w.thick ?? 0) / 0.4) });
      if (p > 0.05) for (const i of walls) if (i !== null) this.parapet(i, eave, p, !!spec.battlements);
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
      for (const k of ends) this.crown(walls[k]!, rise * cut, (v) => (v * cut) / 2, (v) => 1 - (v * cut) / 2);
      if (cut < 1) {
        const run = span * (1 - cut), top = eaves.map((k, j) => this.tiles(face(k, { run, rise: rise * (1 - cut), in0: run, in1: run, y: eave + rise * cut, back: span * cut, over: 0, ridge: true }), upon(grids[j][grids[j].length - 1], long), { rows: 1 }));
        for (const k of ends) this.tiles(face(k, { length: 2 * run, side: span * cut, run, rise: rise * (1 - cut), in0: run, in1: run, y: eave + rise * cut, over: 0.3 }), onEnd(walls[k]!, d, eave + rise * cut, span * cut), { rows: 1 });
        link(top[0]!, top[1]!);
      } else link(grids[0]!, grids[1]!);
      this.dress(w, spec, eaves.map((k) => this.planeOf(k, faces)), grids, r, eave, rise, axis);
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
      if (t === 'mansard' && half > 2.2) this.deck({ x0: r.x0 + back + 0.05, x1: r.x1 - back - 0.05, z0: r.z0 + back + 0.05, z1: r.z1 - back - 0.05 }, y + 0.12, 'timber', 'zinc', 0, { name: 'top' });
      else { const up = t === 'mansard' ? half * 0.36 : rise * (half / span), g = tier(half, up, t === 'mansard' ? 0.1 : over, true); if (!first.length) first = g; const [a, b] = lx >= lz ? [0, 2] : [1, 3]; link(g[a!]!, g[b!]!); }
      const at = t === 'mansard' ? [0, 1, 2, 3] : eaves, planes = at.map((k) => this.planeOf(k, faces));
      this.dress(w, spec, planes, at.map((k) => first[k]!), r, eave, y - eave + 0.3, axis);
      return;
    }
    if (t === 'shed') {
      const k = { front: 0, left: 1, back: 2, right: 3 }[spec.falls ?? 'front'], deep = k % 2 ? W : D, up = spec.rise ?? deep * Math.tan(pitch), hi = (k + 2) % 4, a = (k + 1) % 4, b = (k + 3) % 4;
      this.crown(walls[hi]!, up, () => 0, () => 1, 3);
      this.crown(walls[a]!, up, (v) => v, () => 1, 2.4);
      this.crown(walls[b]!, up, () => 0, (v) => 1 - v, 2.4);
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
          last = this.tiles(own[i]!, below ? upon(below, long) : onWall(walls[k]), { rows: 1, step: this.coarse ? 6 : 3.8 });
          below = last[0]!;
        }
        return last;
      });
      const bends = Array.from({ length: m + 1 }, (_, i) => yy(i) / up), inset: Edge = (v) => { const i = Math.min(m - 1, Math.max(0, bends.findLastIndex((b) => b <= v))); return lerp(x(i), x(i + 1), (v - bends[i]) / (bends[i + 1] - bends[i])) / (2 * span); };
      for (const k of ends) this.crown(walls[k]!, up, inset, (v) => 1 - inset(v), 1.6, bends);
      link(tops[0]!, tops[1]!);
      if (cover === 'glass') this.ribs(tiers, walls, eaves);
      return;
    }
    const n = spec.teeth ?? Math.max(1, Math.round(D / 7)), deep = D / n, up = spec.rise ?? 2.6;
    for (let i = 0; i < n; i++) {
      const z1 = r.z1 - i * deep, z0 = z1 - deep;
      if (i) for (let c = 0, m = Math.max(1, Math.round(W / 6) - 1); c < m; c++) this.addBlock({ at: [r.x0 + (W * (c + 1)) / (m + 1), 0, z1], size: [0.34, eave, 0.34], look: 'column', mat: 'concrete', crushT: 30 });
      const wi = d.addWall({ o: [r.x0, z1], u: [1, 0], length: W, thick: 0.16, levels: [eave, eave + up], openings: [], look: w.upper ?? w.wall ?? 'brick', upper: w.upper ?? w.wall ?? 'brick', trim: 0, inner: false, lean: 0, bend: 0, wing: this.wing });
      this.cutOpenings(wi, { window: 'strip', bay: 3.1, w: 2.75, h: up - 0.7, sill: 0.35 }, false, 0);
      this.raise(wi);
      for (const k of [1, 3] as const) if (walls[k] != null) {
        const side = d.walls[walls[k]], a = (z1 - side.o[1]) * side.u[1], b = (z0 - side.o[1]) * side.u[1];
        this.tooth(walls[k], Math.min(a, b), Math.max(a, b), eave, up, k === 1);
      }
      const p = this.plane({ o: [r.x1, eave, z0], u: [-1, 0], n: [0, -1], length: W, run: deep, rise: up, in0: 0, in1: 0, over: i === n - 1 ? 0.2 : 0, end0: 0.15, end1: 0.15, cover, ridge: false, lined: false });
      this.tiles(p, (_s0, _s1, c, h) => d.carriers([c[0], 0, z0], [h[0], 0.1, 0.4], 0, eave, 0.6), { step: this.coarse ? 6 : 3.6 }).at(-1)!.forEach((c, j, row) => { const s = share(d.patches[wi], (1 - (j + 1) / row.length) * W, (1 - j / row.length) * W, eave + up); if (s.length) this.lean(c, s[0][0], 0.5); });
    }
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
  private tooth(wi: number, s0: number, s1: number, eave: number, up: number, falls: boolean): void {
    const d = this.d, w = d.walls[wi], m = (s0 + s1) / 2, box = d.box(w, falls ? s0 : m, falls ? m : s1, eave, eave + up * 0.75);
    d.add(`w${wi}.s${Math.round(s0 * 10)}`, 'gable', WALLS[w.upper].mat, box.c, box.h, share(d.patches[wi], s0, s1, eave), { t: 'panel', wall: wi, quad: falls ? [s0, eave, s1, eave, s0, eave + up, s0, eave + up] : [s0, eave, s1, eave, s1, eave + up, s1, eave + up], outer: true, holes: [] }, { yaw: w.yaw });
  }
  private planeOf(k: number, faces: readonly { n: readonly [number, number] }[]) {
    const n = faces[k].n, all = this.d.planes;
    for (let i = this.roofFrom; i < all.length; i++) if (Math.abs(all[i].n[0] - n[0]) + Math.abs(all[i].n[1] - n[1]) < 0.01) return i;
    return -1;
  }
  private roofFrom = 0;
  private faces(r: Rect, round: number): { o: [number, number]; u: [number, number]; n: [number, number]; length: number }[] {
    this.roofFrom = this.d.planes.length;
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

  private parapet(wi: number, eave: number, h: number, teeth: boolean): void {
    const d = this.d, w = d.walls[wi], n = teeth ? Math.max(3, 2 * Math.round(w.length / 2.2) + 1) : Math.max(1, Math.round(w.length / (this.wide * 1.2))), low = teeth ? h * 0.45 : h;
    const put = (s0: number, s1: number, y0: number, y1: number, name: string): void => {
      const b = d.box(w, s0, s1, y0, y1, 0, Math.min(w.thick, 0.3)), i = d.add(`w${wi}.${name}`, 'gable', WALLS[w.upper].mat, b.c, b.h, share(d.patches[wi], s0, s1, y0), { t: 'panel', wall: wi, quad: [s0, y0, s1, y0, s1, y1, s0, y1], outer: true, holes: [] }, { yaw: w.yaw, hp: 0.6, crushT: 12 });
      d.patches[wi].push({ i, s0, s1, y0, y1 });
    };
    if (!teeth) { for (let i = 0; i < n; i++) put((w.length * i) / n, (w.length * (i + 1)) / n, eave, eave + low, `a${i}`); return; }
    const m = Math.max(1, Math.round(w.length / (this.wide * 1.2)));
    for (let i = 0; i < m; i++) put((w.length * i) / m, (w.length * (i + 1)) / m, eave, eave + low, `a${i}`);
    for (let i = 0; i < n; i += 2) put((w.length * i) / n, (w.length * (i + 1)) / n, eave + low, eave + h, `m${i}`);
  }

  private dress(w: WingSpec, spec: RoofSpec, planes: readonly number[], grids: readonly number[][][], r: Rect, eave: number, rise: number, axis: 'x' | 'z') {
    const d = this.d, rng = d.rng;
    planes.forEach((pi, j) => {
      const p = d.planes[pi], mansard = spec.type === 'mansard', n = spec.dormers ?? (mansard ? Math.max(1, Math.floor((p?.length ?? 0) / 2.9)) : 0);
      if (!p || n < 1) return;
      const width = 1.25, h = mansard ? Math.min(1.9, p.rise - 0.7) : 1.35, q = mansard ? 0.12 : Math.min(0.3, 0.7 / Math.max(p.rise, 0.7)), depth = Math.min(p.run * (1 - q), (h * p.run) / p.rise), grid = grids[j];
      for (let i = 0; i < n; i++) {
        const s = lerp(p.in0 * q, p.length - p.in1 * q, (i + 0.5) / n), back = p.run * q + depth / 2, c: V3 = [p.o[0] + p.u[0] * s - p.n[0] * back, p.o[1] + p.rise * q + h / 2, p.o[2] + p.u[1] * s - p.n[1] * back], row = grid[Math.min(grid.length - 1, Math.floor(q * grid.length))]!, on = row[Math.min(row.length - 1, Math.floor((s / p.length) * row.length))]!;
        if (on >= 0) d.add(`dm${pi}.${i}`, 'roof', 'timber', c, [width / 2, h / 2, Math.max(0.2, depth / 2)], [[on, 1]], { t: 'dormer', plane: pi, s, w: width, h, q }, { yaw: p.yaw, hp: 0.8, massT: 0.5 });
      }
    });
    const n = spec.chimneys ?? (w.wall === 'sheet' || spec.cover === 'sheet' || spec.cover === 'sheet_rust' ? 0 : 1), L = axis === 'x' ? r.x1 - r.x0 : r.z1 - r.z0, S = axis === 'x' ? r.z1 - r.z0 : r.x1 - r.x0;
    for (let i = 0; i < n; i++) {
      const a = (n === 1 ? (rng.chance(0.5) ? 0.12 : 0.86) : lerp(0.12, 0.88, i / (n - 1))) * L, b = S / 2 + rng.range(0.35, 0.9) * (rng.chance(0.5) ? 1 : -1), x = axis === 'x' ? r.x0 + a : r.x0 + b, z = axis === 'x' ? r.z0 + b : r.z0 + a, hw = rng.range(0.36, 0.5), hd = 0.3, top = eave + rise + rng.range(0.55, 1), mid = eave + rise * 0.72, look = w.wall === 'fieldstone' || w.wall === 'stone' ? 'fieldstone' : 'brick';
      const sup = d.carriers([x, eave, z], [hw + 0.4, 0.2, hd + 0.4], 0, eave, 0.6);
      if (!sup.length) continue;
      const low = d.add(`ch${this.wing}_${i}.0`, 'chimney', WALLS[look].mat, [x, (eave + mid) / 2, z], [hw, (mid - eave) / 2, hd], sup, { t: 'chimney', w: hw * 2, d: hd * 2, y0: eave, y1: mid, top: false, look });
      d.add(`ch${this.wing}_${i}.1`, 'chimney', WALLS[look].mat, [x, (mid + top) / 2, z], [hw, (top - mid) / 2, hd], [[low, 1]], { t: 'chimney', w: hw * 2, d: hd * 2, y0: mid, y1: top, top: true, look });
    }
  }
  private balconies(walls: readonly (number | null)[]): void {
    const d = this.d;
    for (const wi of walls) if (wi !== null) d.walls[wi].openings.forEach((q, k) => {
      if (!q.balcony) return;
      const w = d.walls[wi], sup = share(d.patches[wi], q.s0, q.s1, q.y0);
      if (!sup.length) return;
      const b = d.box(w, q.s0 - 0.45, q.s1 + 0.45, q.y0 - 0.18, q.y0 + 1.02, -1.05, 1.05);
      d.add(`b${wi}.${k}`, 'balcony', 'concrete', b.c, b.h, sup, { t: 'balcony', wall: wi, opening: k }, { yaw: w.yaw, hp: 0.35, massT: 0.7, crushT: 14, solid: false });
    });
  }
  private topples(walls: readonly (number | null)[], levels: readonly number[], r: Rect, first: number) {
    const d = this.d, slim = Math.min(r.x1 - r.x0, r.z1 - r.z0) < 6.5 && levels[levels.length - 1] - levels[0] > 7;
    for (let k = 0; k < levels.length - 1; k++) {
      const y = levels[k], above = levels[k + 1], base = walls.flatMap((i) => (i === null ? [] : d.patches[i].filter((p) => p.y0 < y + 0.05 && p.y1 > y + 1.2).map((p) => p.i)));
      if (base.length < 4) continue;
      const load = d.cells.flatMap((c, i) => (i >= first && c.c[1] > above - 0.05 && c.c[0] > r.x0 - 0.6 && c.c[0] < r.x1 + 0.6 && c.c[2] > r.z0 - 0.6 && c.c[2] < r.z1 + 0.6 ? [i] : []));
      if (load.length) d.topples.push({ base, load, above, need: slim ? 0.55 : 0.4 });
    }
  }
  addBlock(b: BlockSpec) {
    const d = this.d, n = Math.max(1, b.cuts ?? 1), [x, y, z] = b.at, [w, h, l] = b.size, mat = b.mat ?? (b.look === 'column' || b.look === 'box' ? 'concrete' : b.look === 'sandbags' ? 'adobe' : b.look === 'tank' || b.look === 'pipe' || b.look === 'lattice' || b.look === 'rail' ? 'sheet' : 'timber'), yaw = b.yaw ?? 0;
    let under = -1, best = Infinity;
    const held = b.on ? [] : y > 0.3 ? d.carriers([x, y + h / n / 2, z], [w / 2, h / n / 2, l / 2], yaw, y) : null;
    if (held?.length === 0) d.cells.forEach((q, i) => {
      if (!q.name.startsWith(b.on ?? '')) return;
      const cs = Math.cos(q.yaw), sn = Math.sin(q.yaw), dx = x - q.c[0], dz = z - q.c[2], far = Math.hypot(Math.max(0, Math.abs(dx * cs - dz * sn) - q.h[0]), Math.max(0, Math.abs(y + h / 2 - q.c[1]) - q.h[1]), Math.max(0, Math.abs(dx * sn + dz * cs) - q.h[2]));
      if (far < best) { best = far; under = i; }
    });
    if (b.on && under < 0) throw new Error(`${this.spec.name}: no block ${b.on}`);
    for (let i = 0; i < n; i++) {
      const c: V3 = [x, y + (h * (i + 0.5)) / n, z], half: V3 = [w / 2, h / n / 2, l / 2], sup: Sup = under >= 0 ? [[under, 1]] : held ?? [];
      under = d.add(`${b.name ?? b.look}${d.cells.length}`, b.look === 'column' || b.look === 'lattice' || b.look === 'beam' ? 'frame' : 'wall', mat, c, half, sup, { t: 'block', look: b.look, size: [w, h / n, l], tint: b.tint ?? null, first: i === 0, last: i === n - 1 },
        { yaw, slope: b.slope, solid: b.solid ?? (b.look !== 'rail' && b.look !== 'awning' && b.look !== 'sail'), crushT: b.crushT ?? (b.look === 'lattice' ? 22 : undefined), ...(b.look === 'lattice' ? { massT: (h / n) * 0.12, hp: 6 } : b.look === 'tank' ? { massT: ((w * l * h) / n) * 0.05 } : {}) });
      if (b.hp !== undefined) d.cells[under].hp = b.hp;
    }
  }

  shell(share: number): Cell[] {
    const d = this.d, n = d.cells.length, alive = new Uint8Array(n).fill(1), rng = d.rng, hx = Math.max(...d.cells.map((c) => Math.abs(c.c[0]) + c.h[0])), hz = Math.max(...d.cells.map((c) => Math.abs(c.c[2]) + c.h[2])), top = Math.max(...d.cells.map((c) => c.c[1] + c.h[1])), aim = share * 0.8 * n, shape = { cells: d.cells, topples: [] } as unknown as BuildingShape, out: Loose[] = [];
    let left = n;
    for (let tries = 0; tries < 60 && n - left < aim; tries++) {
      const side = rng.int(4), t = rng.range(-1, 1), x = side % 2 ? (side === 1 ? hx : -hx) : t * hx, z = side % 2 ? t * hz : side ? -hz : hz, y = top * Math.sqrt(rng.next()), r = rng.range(1.4, 2.4) + share * Math.min(3, top * 0.18);
      d.cells.forEach((c, i) => { if (alive[i] && Math.hypot(Math.max(0, Math.abs(x - c.c[0]) - c.h[0] * 0.5), Math.max(0, Math.abs(y - c.c[1]) - c.h[1] * 0.6) * 0.8, Math.max(0, Math.abs(z - c.c[2]) - c.h[2] * 0.5)) < r) alive[i] = 0; });
      while (loosened(shape, alive, [0, 0], out).length) for (const q of out) alive[q.cell] = 0;
      left = alive.reduce((a, v) => a + v, 0);
    }
    d.cells.forEach((c, i) => { if (alive[i] && c.mat === 'glass' && rng.next() < (c.part === 'roof' ? 0.14 : 0.5) + share) alive[i] = 0; });
    const at = new Int32Array(n).fill(-1), lost: Cell[] = [], keep: Cell[] = [];
    d.cells.forEach((c, i) => { if (alive[i]) { at[i] = keep.length; keep.push(c); } else lost.push(c); });
    for (const c of keep) { const s = c.sup.filter(([i]) => at[i]! >= 0), sum = s.reduce((a, [, w]) => a + w, 0); c.sup = s.map(([i, w]) => [at[i]!, w / sum] as const); }
    for (const c of lost) c.sup = [];
    d.cells.splice(0, n, ...keep);
    const topples = d.topples.map((t) => ({ ...t, base: t.base.filter((i) => alive[i]).map((i) => at[i]!), load: t.load.filter((i) => alive[i]).map((i) => at[i]!) })).filter((t) => t.base.length > 2 && t.load.length);
    d.topples.splice(0, d.topples.length, ...topples);
    return lost;
  }
}
const RIB_M = 0.46;
const TALL_M = 4.4, COURSE_M = 3.4;
const FORTRESS = 2.3;
const onEnd = (wi: number | null, d: Draft, y: number, side: number) => (s0: number, s1: number) => (wi === null ? [] : share(d.patches[wi], s0 + side, s1 + side, y));

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) % 100003; };
const DEFAULT_STYLE = { wall: 0xffffff, roof: 0xffffff, trim: 0xe6ddca, paint: 0x5d7a5c };

/** Turns a description into the cells the simulation breaks and the shapes the renderer draws. Pure: same spec, same result. */
export function defineBuilding(spec: BuildingSpec): BuildingShape {
  const seed = spec.seed ?? hash(spec.name), look = spec.wall ?? 'plaster', masonry = !['sheet', 'sheet_rust', 'planks', 'log', 'adobe', 'concrete'].includes(look);
  const style: Style = { ...DEFAULT_STYLE, quoins: false, cornice: masonry, plinth: look === 'adobe' || look === 'sheet' || look === 'sheet_rust' ? 0 : 0.35, gutters: masonry, snow: 0, lit: 0, ...spec.style };
  const m = new Mason(spec, seed, style), d = m.d;
  for (const b of spec.blocks ?? []) if (b.at[1] < 0.3) m.addBlock(b);
  [spec, ...(spec.wings ?? [])].forEach((w, i) => m.addWing(w, i));
  for (const b of spec.blocks ?? []) if (b.at[1] >= 0.3) m.addBlock(b);
  const all = [...d.cells], half: V3 = [
    Math.max(...m.grounds.map((g) => Math.abs(g.x) + g.w / 2), ...all.filter((c) => c.c[1] - c.h[1] < 1).map((c) => Math.abs(c.c[0]) + Math.abs(Math.cos(c.yaw)) * c.h[0] + Math.abs(Math.sin(c.yaw)) * c.h[2])),
    Math.max(...all.map((c) => c.c[1] + c.h[1] + Math.abs(c.slope) * c.h[2])) / 2,
    Math.max(...m.grounds.map((g) => Math.abs(g.z) + g.d / 2), ...all.filter((c) => c.c[1] - c.h[1] < 1).map((c) => Math.abs(c.c[2]) + Math.abs(Math.sin(c.yaw)) * c.h[0] + Math.abs(Math.cos(c.yaw)) * c.h[2])),
  ];
  const lost = spec.ruin ? m.shell(clamp(spec.ruin, 0, 1)) : [];
  for (const b of FITTED_SOLIDS[spec.name] ?? []) m.addBlock(b);
  return { name: spec.name, kind: spec.kind ?? 'house', seed, half, cells: d.cells, topples: d.topples, walls: d.walls, planes: d.planes, style, grounds: m.grounds, lost, open: spec.open ?? false };
}
