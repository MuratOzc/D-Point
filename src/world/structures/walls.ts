import { clamp, lerp } from '../../core/math.ts';
import { scaled, share, type Draft, type CellOpts, type Sup, type Rect, type Grain } from './draft.ts';
import { DOORS, MATS, WALLS, WINDOWS, isHole } from './materials.ts';
import type { DoorId, Facade, Opening } from './types.ts';

const TALL_M = 4.4, COURSE_M = 3.4;
const FORTRESS = 2.3;

export function cutOpenings(d: Draft, wi: number, f: Facade, doors: boolean, turn: number): void {
  const w = d.walls[wi], L = w.length, rng = d.rng, lv = w.levels, margin = w.bend ? 0.12 : Math.max(0.5, w.thick + 0.2), taken: [number, number, number][] = [];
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

export function raiseWall(d: Draft, grain: Grain, wi: number, o: CellOpts = {}) {
  const w = d.walls[wi], lv = w.levels.flatMap((y, i) => { const h = i ? y - w.levels[i - 1] : 0, n = h > TALL_M ? Math.ceil(h / COURSE_M) : 1; return Array.from({ length: n }, (_, j) => y - (h * (n - 1 - j)) / n); }), low = w.levels[1] - 0.01, patches = d.patches[wi], part = w.inner ? 'partition' : 'wall', thick = Math.max(1, w.thick / WALLS[w.look].thick), stout = thick ** 2, heavy = thick > FORTRESS ? stout : thick, id = `${w.inner ? 'p' : 'w'}${wi}`;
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
    if (grain.coarse && k && ops.every((q) => q.y0 >= yl && q.y1 <= yt - 0.1 && !isHole(q.kind))) {
      for (const q of open) if (yl - q.y0 > 0.12) put(`${q.k}.o${Math.round(q.s0 * 10)}`, q.s0, q.s1, q.y0, yl, q.k, q.sup);
      open = [];
      const lower = patches.slice(), cuts = [0, ...ops.slice(1).map((q, j) => (ops[j].s1 + q.s0) / 2), w.length], at = [0];
      cuts.forEach((c, j) => { if (j && (j === cuts.length - 1 || cuts[j + 1] - at[at.length - 1] > grain.wide + 0.6)) at.push(c); });
      const parts = at.slice(1).flatMap((e, j) => { const s = at[j], n = ops.some((q) => q.s0 > s && q.s1 < e) ? 1 : Math.max(1, Math.ceil((e - s) / grain.wide - 0.1)); return Array.from({ length: n }, (_, i) => [lerp(s, e, i / n), lerp(s, e, (i + 1) / n)] as const); });
      parts.forEach(([a, b], j) => {
        const holes = ops.filter((q) => q.s0 > a && q.s1 < b), side = [parts[j - 1], parts[j + 1]].flatMap((x) => (x ? share(lower, x[0], x[1], yl) : []));
        for (const q of holes) glazed.add(q);
        put(`${k}.${j}`, a, b, yl, yt, k, [...scaled(share(lower, a, b, yl), 0.6), ...scaled(side, 0.4)], holes.map((q) => w.openings.indexOf(q)));
      });
      continue;
    }
    const panes = grain.bulk ? ops.filter((q) => q.y0 >= yl && q.y1 <= yt - 0.1 && !isHole(q.kind) && !(q.kind in DOORS)) : [], ways = ops.filter((q) => !panes.includes(q));
    for (const q of panes) glazed.add(q);
    let s = 0;
    for (const q of [...ways, null]) {
      const e = q ? q.s0 : w.length, inside = panes.filter((x) => x.s0 > s && x.s1 < e);
      if (e - s > 0.06) {
        const n = Math.max(1, Math.ceil((e - s) / grain.wide)), at = [s];
        for (let i = 1; i < n; i++) { const c = lerp(s, e, i / n), x = inside.find((v) => c > v.s0 - 0.2 && c < v.s1 + 0.2), to = x ? (c < (x.s0 + x.s1) / 2 ? x.s0 - 0.3 : x.s1 + 0.3) : c; if (to > at[at.length - 1] + 0.5 && to < e - 0.3 && !inside.some((v) => to > v.s0 - 0.05 && to < v.s1 + 0.05)) at.push(to); }
        [...at, e].forEach((c, i, all) => { if (i) piers.push({ i: -1, s0: all[i - 1], s1: c }); });
      }
      if (q) s = Math.max(s, q.s1);
    }
    const lower = patches.slice();
    piers.forEach((p, j) => {
      const below = k ? share(lower, p.s0, p.s1, yl) : ground(p.s0, p.s1), a = piers[j - 1], b = piers[j + 1], side = k ? [...(a ? share(lower, a.s0, a.s1, yl) : []), ...(b ? share(lower, b.s0, b.s1, yl) : [])] : [];
      p.i = put(`${k}.${j}`, p.s0, p.s1, yl, yt, k, k ? [...scaled(below, 0.6), ...scaled(side, 0.4)] : below, panes.filter((q) => q.s0 > p.s0 && q.s1 < p.s1).map((q) => w.openings.indexOf(q)));
    });
    const beside = (a: number, b: number): Sup => piers.filter((p) => Math.abs(p.s1 - a) < 0.05 || Math.abs(p.s0 - b) < 0.05).map((p) => [p.i, 0.5]), next: typeof open = [];
    for (const q of open) {
      const up = ways.find((x) => Math.abs(x.s0 - q.s0) < 0.03 && Math.abs(x.s1 - q.s1) < 0.03 && x.y0 >= yl - 0.01);
      const y1 = up ? up.y0 : yl;
      if (y1 - q.y0 > 0.12) put(`${q.k}.o${Math.round(q.s0 * 10)}`, q.s0, q.s1, q.y0, y1, q.k, q.sup);
    }
    for (const q of ways) {
      const merged = open.some((x) => Math.abs(x.s0 - q.s0) < 0.03 && Math.abs(x.s1 - q.s1) < 0.03);
      if (!merged && q.y0 > yl + 0.12) put(`${k}.u${Math.round(q.s0 * 10)}`, q.s0, q.s1, yl, q.y0, k, k ? [...beside(q.s0, q.s1), ...scaled(share(lower, q.s0, q.s1, yl), 0.6)] : ground(q.s0, q.s1));
      if (q.y1 < yt - 0.02) next.push({ s0: q.s0, s1: q.s1, y0: q.y1, k, sup: beside(q.s0, q.s1) });
      else if (q.y1 <= yt + 0.02) next.push({ s0: q.s0, s1: q.s1, y0: yt, k, sup: beside(q.s0, q.s1) });
    }
    open = next;
  }
  for (const q of open) if (lv[lv.length - 1]! - q.y0 > 0.12) put(`${q.k}.t${Math.round(q.s0 * 10)}`, q.s0, q.s1, q.y0, lv[lv.length - 1]!, q.k, q.sup);
  w.openings.forEach((q, k) => { if (!glazed.has(q)) fill(d, wi, q, k); });
}
function fill(d: Draft, wi: number, q: Opening, k: number) {
  if (isHole(q.kind)) return;
  const w = d.walls[wi], near: Sup = d.patches[wi].filter((p) => (Math.abs(p.s1 - q.s0) < 0.05 || Math.abs(p.s0 - q.s1) < 0.05) && p.y0 < q.y1 && p.y1 > q.y0).map((p) => [p.i, 1]);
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

export function partitions(d: Draft, grain: Grain, wing: number, r: Rect, levels: readonly number[]) {
  const W = r.x1 - r.x0, D = r.z1 - r.z0, alongX = W >= D, L = alongX ? W : D, S = alongX ? D : W, rng = d.rng, thick = 0.14;
  const put = (x: boolean, at: number, off0: number, length: number, gaps: readonly number[]): void => {
    const o: [number, number] = x ? [off0, at + thick / 2] : [at + thick / 2, off0 + length], openings: Opening[] = [];
    for (let k = 0; k < levels.length - 1; k++) for (const g of gaps) openings.push({ kind: 'open', s0: g - 0.5, s1: g + 0.5, y0: levels[k], y1: Math.min(levels[k] + 2.05, levels[k + 1]! - 0.3), bay: 0, storey: k, shutters: false, balcony: false });
    const wi = d.addWall({ o, u: x ? [1, 0] : [0, -1], length, thick, levels, openings, look: 'plaster', upper: 'plaster', trim: 0, inner: true, lean: 0, bend: 0, wing });
    raiseWall(d, grain, wi, { hp: 0.35, crushT: 8 });
  };
  const spine = S > 6.4, mid = (alongX ? r.z0 + r.z1 : r.x0 + r.x1) / 2 + (spine ? rng.range(-0.06, 0.06) * S : 0), a0 = alongX ? r.x0 : r.z0;
  if (spine) { const n = Math.max(1, Math.round(L / 7)); put(alongX, mid, a0, L, Array.from({ length: n }, (_, i) => (L * (i + rng.range(0.3, 0.7))) / n)); }
  const n = Math.max(L > 5.5 ? 1 : 0, Math.round(L / (grain.coarse ? 9 : 6)) - 1), b0 = alongX ? r.z0 : r.x0;
  for (let i = 1; i <= n; i++) put(!alongX, a0 + (L * (i + rng.range(-0.14, 0.14))) / (n + 1), b0, S, spine ? [S * 0.2, S * 0.78] : [S * rng.range(0.25, 0.75)]);
}

export function balconies(d: Draft, walls: readonly (number | null)[]): void {
  for (const wi of walls) if (wi !== null) d.walls[wi].openings.forEach((q, k) => {
    if (!q.balcony) return;
    const w = d.walls[wi], sup = share(d.patches[wi], q.s0, q.s1, q.y0);
    if (!sup.length) return;
    const b = d.box(w, q.s0 - 0.45, q.s1 + 0.45, q.y0 - 0.18, q.y0 + 1.02, -1.05, 1.05);
    d.add(`b${wi}.${k}`, 'balcony', 'concrete', b.c, b.h, sup, { t: 'balcony', wall: wi, opening: k }, { yaw: w.yaw, hp: 0.35, massT: 0.7, crushT: 14, solid: false });
  });
}
