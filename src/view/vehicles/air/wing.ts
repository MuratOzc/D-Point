import type { V3 } from '../../../core/types/ids.ts';
import { foilAt, foilPoint, type Foil } from '../../../content/air/lines.ts';
import type { AnimatedNode } from '../model.ts';
import { rgba, type Geo, type Pen, type Style } from './pen.ts';
import { add, cross, dot, mix, norm, sub } from './vec.ts';

export interface Control { name: AnimatedNode['name']; from: number; to: number; hinge: number; gain: number; }
export interface WingOpts extends Style {
  axis?: 0 | 1;
  step?: number; seg?: number; cuts?: number[];
  controls?: Control[];
  surf?: string;
  cell?: (p: V3, upper: boolean, chord: number) => string | null;
  chordCuts?: number[];
  bump?: (x: number, z: number, upper: boolean) => number;
}

export function skinWing(pen: Pen, w: Foil[], o: WingOpts, node: (name: Control['name'], pivot: V3, axis: V3, gain: number, draw: () => void) => void) {
  const axis = o.axis ?? 0, last = w.length - 1;
  const tOf = (v: number) => {
    for (let i = 0; i < last; i++) {
      const a = w[i].le[axis], b = w[i + 1].le[axis];
      if (v <= b + 1e-6) return i + Math.max(0, Math.min(1, (v - a) / (b - a || 1)));
    }
    return last;
  };
  const span = (t: number) => { const i = Math.min(last - 1, Math.floor(t)), a = w[i].le, b = w[i + 1].le; return Math.hypot(b[0] - a[0], b[1] - a[1]); };
  const ctl = (o.controls ?? []).map((c) => ({ ...c, t0: tOf(c.from), t1: tOf(c.to) }));
  const step = o.step ?? 0.45;
  const keys = [...new Set([...w.map((_, i) => i), ...ctl.flatMap((c) => [c.t0, c.t1]), ...(o.cuts ?? []).map(tOf)])].sort((a, b) => a - b);
  const patch = (t0: number, t1: number, x0: number, x1: number) => foilPatch(pen, w, t0, t1, x0, x1, step, span, o);
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (b - a < 1e-5) continue;
    const c = ctl.find((k) => (a + b) / 2 > k.t0 && (a + b) / 2 < k.t1);
    patch(a, b, 0, c ? c.hinge : 1);
  }
  for (const c of ctl) {
    const g0 = c.t0 + 0.012 / Math.max(0.05, span(c.t0)), g1 = c.t1 - 0.012 / Math.max(0.05, span(c.t1 - 1e-6));
    foilRib(pen, w, c.t0, c.hinge, 1, 1, { mat: 'dark' });
    foilRib(pen, w, c.t1, c.hinge, 1, -1, { mat: 'dark' });
    const f0 = foilAt(w, c.t0), f1 = foilAt(w, c.t1);
    const hp = (f: Foil) => mix(foilPoint(f, c.hinge, 1), foilPoint(f, c.hinge, -1), 0.5);
    const p0 = hp(f0), p1 = hp(f1);
    let ax = norm(sub(p1, p0));
    if (pen.flip) ax = axis ? [-ax[0], ax[1], ax[2]] : [ax[0], -ax[1], -ax[2]];
    node(c.name, p0, ax, c.gain, () => {
      const x0 = c.hinge + Math.min(0.008, 0.03 / f0.c);
      const ks = [g0, ...keys.filter((k) => k > g0 && k < g1), g1];
      for (let i = 0; i < ks.length - 1; i++) patch(ks[i], ks[i + 1], x0, 1);
      foilRib(pen, w, g0, x0, 1, -1, {});
      foilRib(pen, w, g1, x0, 1, 1, {});
    });
  }
  foilRib(pen, w, last, 0, 1, 1, { color: o.color, a: o.a });
}
function foilPatch(pen: Pen, w: Foil[], t0: number, t1: number, x0: number, x1: number, step: number, span: (t: number) => number, o: WingOpts) {
  const nT = Math.max(1, Math.ceil(((t1 - t0) * span((t0 + t1) / 2)) / step));
  const seg = Math.max(4, Math.round(o.seg ?? 13));
  const half: number[] = [];
  const u0 = Math.sqrt(x0), u1 = Math.sqrt(x1);
  for (let k = 0; k <= seg; k++) half.push(u0 + ((u1 - u0) * k) / seg);
  for (const c of o.chordCuts ?? []) {
    if (c <= x0 + 0.01 || c >= x1 - 0.01) continue;
    const u = Math.sqrt(c);
    let best = 1;
    for (let k = 1; k < half.length - 1; k++) if (Math.abs(half[k] - u) < Math.abs(half[best] - u)) best = k;
    half[best] = u;
  }
  const runs = x0 > 0 ? [half.map((u) => -u).reverse(), half] : [[...half.slice(1).map((u) => -u).reverse(), ...half]];
  const P = (t: number, u: number): V3 => {
    const p = foilPoint(foilAt(w, Math.max(0, Math.min(w.length - 1, t))), u * u, u >= 0 ? 1 : -1);
    return o.bump ? [p[0], p[1] + o.bump(p[0], p[2], u >= 0), p[2]] : p;
  };
  const mf = foilAt(w, (t0 + t1) / 2), dirT = sub(P(t1, 0.5), P(t0, 0.5));
  const hand = dot(cross(dirT, [0, 0, -1]), mf.up) > 0 ? 1 : -1;
  for (const us of runs) {
    const grid: { p: V3; n: V3 }[][] = [];
    for (let i = 0; i <= nT; i++) {
      const t = t0 + ((t1 - t0) * i) / nT;
      grid.push(us.map((u) => {
        const p = P(t, u), dt = 0.03, du = 0.02;
        const a = sub(P(t + dt, u), P(t - dt, u));
        const lo = u >= 0 && x0 > 0 ? Math.max(0, u - du) : u - du, hi = u < 0 && x0 > 0 ? Math.min(0, u + du) : u + du;
        const b = sub(P(t, Math.min(1, hi)), P(t, Math.max(-1, lo)));
        let n = norm(cross(a, b));
        if (hand < 0) n = [-n[0], -n[1], -n[2]];
        return { p, n };
      }));
    }
    const memo = new Map<string, number>();
    const c = rgba({ mat: o.mat, color: o.color, a: o.a });
    const at = (g: Geo, i: number, j: number, key: string): number => {
      const k = `${i},${j},${key}`;
      let id = memo.get(k);
      if (id === undefined) { const q = grid[i][j]; memo.set(k, (id = pen.vert(g, q.p, q.n, c))); }
      return id;
    };
    for (let i = 0; i < nT; i++) for (let j = 0; j < us.length - 1; j++) {
      const um = (us[j]! + us[j + 1]!) / 2, mid = mix(grid[i]![j]!.p, grid[i + 1]![j + 1]!.p, 0.5);
      const slot = o.cell?.(mid, um >= 0, um * um) ?? pen.slot, g = pen.geo(o.mat ?? 'paint', slot);
      const a = at(g, i, j, slot), b = at(g, i + 1, j, slot), d = at(g, i + 1, j + 1, slot), e = at(g, i, j + 1, slot);
      if (hand > 0) { pen.tri(g, a, b, d); pen.tri(g, a, d, e); } else { pen.tri(g, a, d, b); pen.tri(g, a, e, d); }
    }
  }
  if (x1 < 1 || x0 > 0) {
    const x = x1 < 1 ? x1 : x0, dir = x1 < 1 ? -1 : 1;
    const d = pen.geo(x1 < 1 ? 'dark' : (o.mat ?? 'paint'));
    for (let i = 0; i < nT; i++) {
      const fa = foilAt(w, t0 + ((t1 - t0) * i) / nT), fb = foilAt(w, t0 + ((t1 - t0) * (i + 1)) / nT);
      const q = [foilPoint(fa, x, 1), foilPoint(fa, x, -1), foilPoint(fb, x, -1), foilPoint(fb, x, 1)];
      const mid = q.reduce((s, p) => add(s, p, 0.25), [0, 0, 0] as V3);
      pen.face(d, q, [mid[0], mid[1], mid[2] - dir * 0.5], rgba({ mat: x1 < 1 ? 'dark' : o.mat }));
    }
  }
}
function foilRib(pen: Pen, w: Foil[], t: number, x0: number, x1: number, dir: 1 | -1, st: Style): void {
  const f = foilAt(w, t), top: V3[] = [], bot: V3[] = [];
  for (let k = 0; k <= 8; k++) {
    const x = x0 + (x1 - x0) * (k / 8) ** 1.5;
    top.push(foilPoint(f, x, 1));
    bot.push(foilPoint(f, x, -1));
  }
  const a = w[0].le, b = w[w.length - 1].le, g = pen.geo(st.mat ?? 'paint');
  const out = norm([b[0] - a[0], b[1] - a[1], 0]);
  for (let k = 0; k < 8; k++) {
    const q = [top[k]!, top[k + 1]!, bot[k + 1]!, bot[k]!];
    pen.face(g, q, add(q[0]!, out, -dir), rgba(st));
  }
}
