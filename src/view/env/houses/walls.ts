import { clamp, lerp } from '../../../core/math.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { isHole } from '../../../world/structures/define.ts';
import type { Opening, Wall } from '../../../world/structures/types.ts';
import { Wear, dressed, quoins } from './corners.ts';
import { crest } from './crest.ts';
import { depthOf, lookAt, onWall, outward, picture, roomOf, type Face, type Pic } from './face.ts';
import { KIT } from './kit.ts';
import { arched, type Openings } from './openings.ts';
import type { Panel, Panels, Seg } from './panels.ts';
import { CUT, LOST, NONE, SOLID, WHOLE, unit } from './shell.ts';
import type { Site } from './site.ts';
import { BEAM, CEILING, FOOTING, WALL_LOOK, surf, type Surf, type WallLook } from './surfaces.ts';
import { dice, gap, mix, torn, type P2 } from './torn.ts';

interface Rect { s0: number; s1: number; y0: number; y1: number; }
const GUTTER = surf('zinc', { k: 0.5 });
const TIN_M = 0.02;
const HOMES = new RegExp(`^(${[
  'head[NS]|ten|bazaar|hotel|bank|grand|front|corner|lodge|gab[A-CR]|villa|house$|houseR|slabR',
  'dogana|capitaneria|portico|albergo|bottega|palazzo|casa|loggia|tetto|arco|rovina|duo$|trio|scala|masseria',
  'q_[shr]\\d|q_control|q_barrack|q_post',
  'snow_(station|inn|shop|school|villa|loft|courtyard|red|porch|street|low|loghouse|cabin|row|office|hut)$',
  'hall$|inn|school|shop|gated|tall|ruin[ABC]|timbered|narrow|stonehouse|cottage|longhouse|office',
].join('|')})`);
const WAYS: ReadonlySet<Opening['kind']> = new Set<Opening['kind']>(['gate', 'roller', 'hangar', 'passage', 'archway', 'openarch']);

const square = (c: readonly P2[]) => c.length === 4 && Math.abs(c[0][1] - c[1][1]) + Math.abs(c[2][1] - c[3][1]) + Math.abs(c[0][0] - c[3][0]) + Math.abs(c[1][0] - c[2][0]) < 0.01;

export class Walls {
  private readonly site: Site;
  private readonly panels: Panels;
  private readonly face: Face;
  private readonly openings: Openings;
  constructor(site: Site, panels: Panels, face: Face, openings: Openings) {
    this.site = site;
    this.panels = panels;
    this.face = face;
    this.openings = openings;
  }
  draw(wi: number): void {
    const w = this.site.shape.walls[wi]!;
    if (this.site.closed && w.inner) return;
    for (const p of this.panels.of[wi]!) if (p.id !== LOST) this.panel(p, w);
    if (w.inner) return;
    w.openings.forEach((q) => { if (this.site.jagged && this.panels.gone(wi, q)) return; if (this.site.fine || arched(q)) this.openings.surround(wi, w, q); this.openings.steps(w, q); });
  }
  private panel(p: Panel, w: Wall) {
    const k = this.site.k, look = WALL_LOOK[p.q[0][1] > w.levels[1] - 0.1 ? w.upper : w.look], T = w.thick, u0 = this.panels.run[p.wall], { floor, inside } = roomOf(this.site.shape, w, look, p.q[0][1]), out = w.inner ? inside : look.out, corners = p.q.filter((c, i) => gap(c, p.q[(i + 1) % 4]) > 0.02);
    if (corners.length < 3) return;
    const face = (pts: readonly P2[], d: number, sf: Surf, spall?: readonly number[], ao = 1): void => {
      const front = d < T / 2, order = front ? pts : [...pts].reverse(), sp = spall && (front ? spall : [...spall].reverse());
      k.poly(order.map(([s, y]) => onWall(w, s, y, d)), sf, { uv: order.map(([s, y]) => [front ? u0 + s : -u0 - s, sf === inside ? y - floor : y]), n: w.bend ? order.map(([s]) => outward(w, s, front ? 1 : -1)) : undefined, face: outward(w, w.length / 2, front ? 1 : -1), spall: sp, ao });
    };
    const wear = this.site.jagged ? new Wear(w, look) : null;
    const holes = p.holes.map((h) => w.openings[h]), sides = corners.map((a, i) => this.panels.segments(p, a, corners[(i + 1) % corners.length]).map((g) => (g.nbr === NONE && this.site.jagged && this.gaping(w, p, g) ? { ...g, nbr: LOST } : g))), size = Math.min(...[0, 1].map((x) => Math.max(...corners.map((c) => c[x as 0 | 1])) - Math.min(...corners.map((c) => c[x as 0 | 1]))));
    const flat = this.site.fine || w.inner ? [] : this.flat(p, w, look, corners);
    let simple = this.site.clean && !this.site.jagged;
    if (simple) {
      for (let i = 0; i < corners.length && simple; i++) {
        const a = corners[i]!, b = corners[(i + 1) % corners.length]!;
        for (const g of sides[i]!) {
          const mg = mix(g.a, g.b, 0.5), end = g.nbr === NONE && !w.inner && Math.abs(a[1] - b[1]) > 0.01 ? (mg[0] < w.trim + 0.02 ? -1 : mg[0] > w.length - w.trim - 0.02 ? 1 : 0) : 0, nbr = end ? this.panels.beside(p.wall, mg[0], mg[1], end) : g.nbr;
          if (nbr === LOST) { simple = false; break; }
        }
      }
    }
    if (simple) {
      corners.forEach((a, i) => {
        const b = corners[(i + 1) % corners.length]!;
        for (const g of sides[i]!) {
          const mg = mix(g.a, g.b, 0.5), end = g.nbr === NONE && !w.inner && Math.abs(a[1] - b[1]) > 0.01 ? (mg[0] < w.trim + 0.02 ? -1 : mg[0] > w.length - w.trim - 0.02 ? 1 : 0) : 0, nbr = end ? this.panels.beside(p.wall, mg[0], mg[1], end) : g.nbr;
          const free = nbr === NONE;
          k.pen(p.id, SOLID, nbr);
          if (end && !w.trim && !w.bend) this.face.edge(w, g.a, g.b, T, this.site.shape.style.quoins && !this.site.fine ? surf('trim', { slot: 'trim', k: 0.42 }) : out, 1, 0, free ? undefined : [1, 1, 0.75, 0.75]);
          else if (end && free) this.face.edge(w, g.a, g.b, T, look.core, 0.7);
        }
      });
      k.pen(p.id);
      if (holes.length || flat.length) this.pierced(corners, [...holes, ...flat], (q) => face(q, 0, out)); else face(corners, 0, out);
      if (!this.site.closed) {
        if (holes.length) this.pierced(corners, holes, (q) => face(q, T, inside, undefined, 0.72)); else face(corners, T, inside, undefined, 0.72);
      }
    } else {
      const inset = this.insets(p, w), mid: P2 = [corners.reduce((a, c) => a + c[0], 0) / corners.length, corners.reduce((a, c) => a + c[1], 0) / corners.length], ring: P2[] = [], inner = flat.length || square(corners) ? corners.map(([s, y], i): P2 => [s + (i % 3 ? -inset[1] : inset[3]), y + (i > 1 ? -inset[2] : inset[0])]) : this.shrink(corners, Math.min(...inset), mid);
      corners.forEach((a, i) => {
        const b = corners[(i + 1) % corners.length]!, ia = inner[i]!, ib = inner[(i + 1) % corners.length]!, len = gap(a, b);
        for (const g of sides[i]) {
          const mg = mix(g.a, g.b, 0.5), end = g.nbr === NONE && !w.inner && Math.abs(a[1] - b[1]) > 0.01 ? (mg[0] < w.trim + 0.02 ? -1 : mg[0] > w.length - w.trim - 0.02 ? 1 : 0) : 0, nbr = end ? this.panels.beside(p.wall, mg[0], mg[1], end) : g.nbr;
          const free = nbr === NONE, line = end && wear ? wear.line(g.a, g.b) : free || end || !this.site.jagged || this.alien(p, w, g.nbr) ? [g.a, g.b] : torn(g.a, g.b, look.tear, [look.tooth[0] * this.site.step, look.tooth[1]], look.tear === 'block' ? this.reach(p, g) : Math.min(size, this.panels.width(p, g.nbr, g)) * 0.22, p.wall + 1).map((q) => (g.nbr === LOST && look.tear === 'block' ? this.keep(q, g, mid, inset[i]) : q)), into = (q: P2): P2 => mix(ia, ib, clamp(((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / (len * len), 0, 1));
          if (this.site.jagged && !free && !end && look.tear === 'block' && a[0] > b[0] + 0.1 && Math.abs(a[1] - b[1]) < 0.01) crest(k.pen(p.id, CUT, nbr), w, look, inside, g.b[0], g.a[0], a[1], floor, u0, this.site.step, this.reach(p, g) + 0.03);
          const rail = line.map(into);
          ring.push(...rail.slice(0, -1));
          k.pen(p.id, SOLID, nbr);
          if (flat.length) this.border(corners, i, g, inset, flat, (q, bare) => face(q, 0, out, free ? undefined : bare));
          for (const [d, sf, ao, dir] of [[0, out, 1, 1], [T, inside, 0.72, -1]] as const) if ((d === 0 && !flat.length) || (d !== 0 && !this.site.closed)) k.band(line.map((q) => { const [s, y] = d || !wear ? q : wear.front(q); return onWall(w, s, y, d); }), rail.map(([s, y]) => onWall(w, s, y, d)), sf, { uv: [...line, ...rail].map(([s, y]) => [(u0 + s) * dir, sf === inside ? y - floor : y]), n: w.bend ? [...line, ...rail].map(([s]) => outward(w, s, dir)) : undefined, face: outward(w, w.length / 2, dir), spall: !free, ao });
          if (end && wear?.round(k, line, end, u0, T, out, !free)) continue;
          for (let j = 0; j < line.length - 1; j++) {
            const s = line[j], e = line[j + 1];
            k.pen(p.id, SOLID, nbr);
            if (end && !w.trim && !w.bend) this.face.edge(w, s, e, T, this.site.shape.style.quoins && !this.site.fine ? surf('trim', { slot: 'trim', k: 0.42 }) : out, 1, 0, free ? undefined : [1, 1, 0.75, 0.75]);
            else if (end && free) this.face.edge(w, s, e, T, look.core, 0.7);
            else if (!free && (!this.site.clean || nbr === LOST)) { k.pen(p.id, CUT, nbr); this.section(w, look, s, e); if (end && look.tear === 'block' && this.site.jagged && !w.bend) this.teeth(w, look, s, e, end); }
          }
        }
      });
      k.pen(p.id);
      if (holes.length || flat.length) this.pierced(inner, [...holes, ...flat], (q) => face(q, 0, out)); else if (ring.length < 5) face(ring, 0, out); else ring.forEach((c, i) => face([mid, c, ring[(i + 1) % ring.length]!], 0, out));
      if (!this.site.closed) {
        if (holes.length) this.pierced(inner, holes, (q) => face(q, T, inside, undefined, 0.72)); else face(inner, T, inside, undefined, 0.72);
      }
    }
    corners.forEach((a, i) => { for (const g of sides[i]!) if (g.nbr === NONE) this.rim(w, look, a, corners[(i + 1) % corners.length], g, out); });
    if (!w.inner && this.bare(w)) this.crown(w, corners, sides, out);
    if (this.site.fine && !w.inner) this.trim(p, w, look, corners);
    for (const h of holes) {
      this.site.indoors(p.id, onWall(w, (h.s0 + h.s1) / 2, h.y0, T + 0.3));
      const from = w.inner || !this.site.fine ? 0 : depthOf(w), c: P2[] = [[h.s0, h.y0], [h.s0, h.y1], [h.s1, h.y1], [h.s1, h.y0]];
      for (let i = h.y0 < floor + 0.05 ? 1 : 0; i < 4; i++) this.face.edge(w, c[(i + 3) % 4]!, c[i]!, T, inside.layer === 'wallpaper' ? CEILING : inside, 0.65, from);
    }
    if (!w.bend && !this.site.closed) for (const back of w.inner ? [false, true] : [false]) this.furnish(p, w, back);
    for (const h of holes) if (!isHole(h.kind)) this.openings.window(p.id, w, h);
  }
  private insets({ q, holes }: Panel, w: Wall): number[] {
    const c = q.filter((a, i) => gap(a, q[(i + 1) % 4]) > 0.02), size = ([0, 1] as const).map((x) => Math.max(...c.map((a) => a[x])) - Math.min(...c.map((a) => a[x])));
    const open = holes.map((i) => w.openings[i]), room = (f: (h: Opening) => number) => (open.length ? Math.max(0.03, Math.min(...open.map(f)) - 0.02) : 9);
    const by = [room((h) => h.y0 - c[0][1]), room((h) => c[1][0] - h.s1), room((h) => c[2][1] - h.y1), room((h) => h.s0 - c[0][0])].map((r, i) => Math.min(0.75, size[i % 2 ? 0 : 1] * 0.42, r));
    return square(c) ? by : by.map(() => Math.min(...by));
  }
  /** Both neighbours draw the same line, so it must fit into both. */
  private reach(p: Panel, g: Seg) {
    if (g.nbr === LOST) return Math.min(0.42, gap(g.a, g.b) * 0.25);
    const w = this.site.shape.walls[p.wall], o = this.panels.of[p.wall].find((x) => x.id === g.nbr), room = (x: Panel) => { const i = this.insets(x, w), up = Math.abs(g.a[1] - g.b[1]) > Math.abs(g.a[0] - g.b[0]); return up ? Math.min(i[1], i[3]) : Math.min(i[0], i[2]); };
    return Math.min(0.55, 0.8 * Math.min(room(p), o ? room(o) : 9));
  }
  private gaping(w: Wall, p: Panel, g: Seg) {
    const [s, y] = mix(g.a, g.b, 0.5), h = w.openings.find((q) => s > q.s0 - 0.03 && s < q.s1 + 0.03 && y > q.y0 - 0.03 && y < q.y1 + 0.03);
    return !w.inner && !w.bend && h !== undefined && !p.holes.some((i) => w.openings[i] === h) && this.panels.gone(p.wall, h);
  }
  private keep(q: P2, g: Seg, mid: P2, most: number): P2 {
    const l = gap(g.a, g.b), nx = -(g.b[1] - g.a[1]) / l, ny = (g.b[0] - g.a[0]) / l, z = (mid[0] - g.a[0]) * nx + (mid[1] - g.a[1]) * ny < 0 ? -1 : 1, over = ((q[0] - g.a[0]) * nx + (q[1] - g.a[1]) * ny) * z - most * 0.8;
    return over > 0 ? [q[0] - nx * z * over, q[1] - ny * z * over] : q;
  }
  /** Two looks break along different teeth, which would leave holes between them. */
  private alien(p: Panel, w: Wall, nbr: number) {
    const o = w.upper === w.look || nbr === LOST ? undefined : this.panels.of[p.wall].find((q) => q.id === nbr), up = (q: Panel) => q.q[0][1] > w.levels[1] - 0.1;
    return o !== undefined && up(o) !== up(p);
  }
  private shrink(c: readonly P2[], d: number, mid: P2): P2[] {
    const n = c.length;
    return c.map((p, i) => {
      const a = c[(i + n - 1) % n], b = c[(i + 1) % n], l0 = gap(a, p), l1 = gap(p, b), n0: P2 = [-(p[1] - a[1]) / l0, (p[0] - a[0]) / l0], n1: P2 = [-(b[1] - p[1]) / l1, (b[0] - p[0]) / l1], k = 1 + n0[0] * n1[0] + n0[1] * n1[1], q: P2 = [p[0] + ((n0[0] + n1[0]) * d) / Math.max(k, 0.3), p[1] + ((n0[1] + n1[1]) * d) / Math.max(k, 0.3)];
      return gap(p, q) > gap(p, mid) * 0.8 ? mix(p, mid, 0.5) : q;
    });
  }
  private border(c: readonly P2[], i: number, g: Seg, by: readonly number[], flat: readonly Rect[], put: (q: P2[], bare: number[]) => void) {
    const [x0, y0] = c[0], [x1, y1] = c[2], wide = by[i], far = ([s, y]: P2) => 1 - [y - y0, x1 - s, y1 - y, s - x0][i] / wide, lo = (k: 0 | 1) => Math.min(g.a[k], g.b[k]), hi = (k: 0 | 1) => Math.max(g.a[k], g.b[k]);
    const r: Rect = i % 2 ? { s0: i === 1 ? x1 - wide : x0, s1: i === 1 ? x1 : x0 + wide, y0: lo(1), y1: hi(1) } : { s0: Math.max(lo(0), x0 + by[3]), s1: Math.min(hi(0), x1 - by[1]), y0: i ? y1 - wide : y0, y1: i ? y1 : y0 + wide };
    if (r.s1 - r.s0 < 1e-3) return;
    this.pierced([[r.s0, r.y0], [r.s1, r.y0], [r.s1, r.y1], [r.s0, r.y1]], flat, (q) => put(q, q.map(far)));
  }
  private pierced(c: readonly P2[], holes: readonly Rect[], put: (q: P2[]) => void) {
    const x0 = c[0][0], x1 = c[1][0], y0 = c[0][1], y1 = c[2][1], xs = [...new Set([x0, x1, ...holes.flatMap((h) => [clamp(h.s0, x0, x1), clamp(h.s1, x0, x1)])])].sort((a, b) => a - b);
    for (let i = 0; i < xs.length - 1; i++) {
      const a = xs[i], b = xs[i + 1], m = (a + b) / 2;
      if (b - a < 1e-3) continue;
      let y = y0;
      for (const h of [...holes.filter((q) => m > q.s0 && m < q.s1).sort((p, q) => p.y0 - q.y0), { y0: y1, y1 }]) { const top = Math.min(h.y0, y1); if (top - y > 1e-3) put([[a, y], [b, y], [b, top], [a, top]]); y = Math.max(y, h.y1); }
    }
  }
  private flat(p: Panel, w: Wall, look: WallLook, c: readonly P2[]): Rect[] {
    if (c.length !== 4 || w.bend || Math.abs(c[2][1] - c[3][1]) > 0.01 || Math.abs(c[0][0] - c[3][0]) > 0.01) return [];
    this.site.k.pen(p.id);
    const st = this.site.shape.style, [s0, y0] = c[0], s1 = c[1][0], y1 = c[2][1], run = this.panels.run[p.wall], out: Rect[] = [], put = (r: Rect, f: Pic, d = 0) => { const q = { s0: Math.max(s0, r.s0), s1: Math.min(s1, r.s1), y0: Math.max(y0, r.y0), y1: Math.min(y1, r.y1) }; if (q.s1 - q.s0 < 0.05 || q.y1 - q.y0 < 0.05) return; out.push(q); this.face.card(w, f, q.s0, q.s1, q.y0, q.y1, d); };
    if (look.out.layer === 'timber') { for (const [a, b, l, h] of this.around(p, w, s0, s1, y0, y1)) for (let y = l; y < h - 0.02;) { const v = (y / KIT.logs[2]) % 1, top = Math.min(h, y + KIT.logs[2] * (1 - v)); put({ s0: a, s1: b, y0: y, y1: top }, { p: 'logs', slot: 'wall', run, part: [0, v, 1, v + (top - y) / KIT.logs[2]] }); y = top + 1e-4; } return out; }
    if (st.plinth > 0 && w.levels[0]! < 0.05 && y0 < 0.05 && y1 > st.plinth) put({ s0, s1, y0: 0, y1: st.plinth }, this.foot(look, run));
    if (st.cornice && p.cell.part !== 'gable' && y1 > w.levels[w.levels.length - 1]! - 0.02 && y1 - y0 > 0.6) put({ s0, s1, y0: y1 - 0.3, y1 }, { p: 'cornice', slot: 'trim', run });
    const H = KIT.quoin_a[2];
    if (st.quoins) for (const [on, side] of [[s0 < w.trim + 0.02, 0], [s1 > w.length - w.trim - 0.02, 1]] as const) if (on) for (let y = Math.max(y0, w.levels[0] + st.plinth); y < y1 - 0.3;) { const v = (y / H) % 1, top = Math.min(y1 - (st.cornice ? 0.3 : 0), y + H * (1 - v)); put(side ? { s0: w.length - 0.35, s1: w.length, y0: y, y1: top } : { s0: 0, s1: 0.35, y0: y, y1: top }, { p: 'quoin_a', slot: 'trim', flip: side === 1, part: side ? [0.3, v, 1, v + (top - y) / H] : [0, v, 0.7, v + (top - y) / H] }, -0.03); y = top + 1e-4; }
    w.openings.forEach((q) => { if (q.shutters && !arched(q)) for (const [i, a, b] of this.openings.leaves(q)) put({ s0: a, s1: b, y0: q.y0, y1: q.y1 }, this.openings.shutter(w, q, i)); });
    return out;
  }
  private span(c: readonly P2[], y: number): P2 {
    const at = c.flatMap((a, i) => { const b = c[(i + 1) % c.length], d = b[1] - a[1], t = (y - a[1]) / d; return Math.abs(d) > 1e-3 && t >= 0 && t <= 1 ? [a[0] + (b[0] - a[0]) * t] : []; });
    return [Math.min(...at), Math.max(...at)];
  }
  private around(p: Panel, w: Wall, s0: number, s1: number, y0: number, y1: number): [number, number, number, number][] {
    const out: [number, number, number, number][] = [];
    this.pierced([[s0, y0], [s1, y0], [s1, y1], [s0, y1]], p.holes.map((h) => w.openings[h]), (q) => out.push([q[0][0], q[1][0], q[0][1], q[2][1]]));
    return out;
  }
  private foot(look: WallLook, run: number): Pic { return { p: look.tear === 'splinter' || look.out.layer === 'fieldstone' ? 'footing' : 'plinth', slot: 'trim', run }; }
  private section(w: Wall, look: WallLook, a: P2, b: P2) {
    const piece = look.tear !== 'block' || look.core.layer === 'mudbrick' ? null : look.core.layer === 'stone' ? 'tear_stone' as const : 'tear_brick' as const, len = gap(a, b);
    if (!piece || len > 1.2) { this.face.edge(w, a, b, look.core.layer === 'zinc' ? TIN_M : w.thick, look.core, 0.75); return; }
    const { sf, uv } = picture({ p: piece, slot: 'none' }), from = dice(a[0], a[1])() * (1 - len / 1.2), to = from + len / 1.2, deep = Math.min(1, w.thick / 0.6), up = b[1] > a[1], lo = up ? from : to, hi = up ? to : from;
    this.site.k.poly([onWall(w, a[0], a[1], 0), onWall(w, b[0], b[1], 0), onWall(w, b[0], b[1], w.thick), onWall(w, a[0], a[1], w.thick)], sf, { face: unit([(b[1] - a[1]) * w.u[0], -(b[0] - a[0]), (b[1] - a[1]) * w.u[1]]), uv: [uv(0, lo), uv(0, hi), uv(deep, hi), uv(deep, lo)] });
  }
  private furnish(p: Panel, w: Wall, back: boolean) {
    const c = p.q, s0 = Math.max(c[0][0], c[3][0]) + (w.inner ? 0.1 : w.trim + 0.1), s1 = Math.min(c[1][0], c[2][0]) - (w.inner ? 0.1 : w.trim + 0.1), y = c[0][1], rnd = dice(p.id, p.wall, back ? 1 : 0), floor = w.levels.some((l) => Math.abs(l - y) < 0.03);
    if (!floor || !HOMES.test(this.site.shape.name) || this.site.shape.walls.some((v) => v.wing === w.wing && v.openings.some((q) => WAYS.has(q.kind) && Math.abs(v.levels[q.storey] - y) < 0.05)) || p.holes.length || c[2][1] - y < 1.4 || s1 - s0 < 0.7 || rnd() < 0.35) return;
    const [name, wide, high, deep] = ([['shelf', 0.95, 1.7, 0.3], ['dresser', 1, 0.85, 0.45], ['sofa', 1.5, 0.75, 0.75], ['dresser', 1.2, 1.7, 0.55]] as const)[Math.floor(rnd() * 4)], W = Math.min(wide, s1 - s0), m = lerp(s0 + W / 2, s1 - W / 2, rnd()), d0 = back ? 0 : w.thick, z = back ? -1 : 1, { sf, uv } = picture({ p: name, slot: 'none' }), wood = name === 'sofa' ? surf('paint', { hex: 0x5a3328 }) : BEAM, n: V3 = [w.n[0] * -z, 0, w.n[1] * -z], u: V3 = [w.u[0], 0, w.u[1]], k = this.site.indoors(p.id, onWall(w, m, y, d0 + 0.3 * z)), at = (s: number, h: number, d: number): V3 => onWall(w, m + s * W / 2 * -z, y + h, d0 + d * z);
    k.poly([at(-1, 0, deep), at(1, 0, deep), at(1, high, deep), at(-1, high, deep)], sf, { face: n, uv: [uv(0, 0), uv(1, 0), uv(1, 1), uv(0, 1)], ao: 0.8 });
    k.poly([at(-1, high, 0), at(1, high, 0), at(1, high, deep), at(-1, high, deep)], wood, { face: [0, 1, 0], along: u, ao: 0.8 });
    for (const e of [-1, 1]) k.poly([at(e, 0, 0), at(e, high, 0), at(e, high, deep), at(e, 0, deep)], wood, { face: [u[0] * e * -z, 0, u[2] * e * -z], ao: 0.7 });
    if (high > 1 || c[2]![1] - y < 2.1 || rnd() < 0.4) return;
    const f = picture({ p: 'picture', slot: 'none' }), pw = 0.3;
    k.poly([[-pw, 1.35], [pw, 1.35], [pw, 1.8], [-pw, 1.8]].map(([s, h]) => onWall(w, m + s! * -z, y + h!, d0 + 0.02 * z)), f.sf, { face: n, uv: [f.uv(0, 0), f.uv(1, 0), f.uv(1, 1), f.uv(0, 1)], ao: 0.85 });
  }
  private teeth(w: Wall, look: WallLook, a: P2, b: P2, dir: number) {
    const y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]), rnd = dice(w.o[0], w.o[1], y0, dir), yaw = Math.atan2(-w.u[1], w.u[0]), course = look.tooth[0] * 0.85;
    for (let y = y0 + rnd() * course; y < y1 - course; y += course * (1 + Math.floor(rnd() * 2.4))) {
      const l = 0.07 + rnd() * rnd() * 0.32, d = w.thick * (0.5 + 0.45 * rnd()), s = lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1])), [x, , z] = onWall(w, s + (dir * l) / 2, y, w.thick / 2 + (rnd() - 0.5) * (w.thick - d));
      this.site.k.box(x, y, z, l, course * (0.8 + 0.2 * rnd()), d, yaw, look.core, { ao: 0.85, foot: true });
    }
  }
  private bare(w: Wall) {
    this.flats ??= new Set(this.site.shape.cells.flatMap(({ form: f }) => (f.t === 'floor' && f.deck ? [f.wing] : [])));
    return this.flats.has(w.wing) || !this.site.shape.planes.length;
  }
  private flats: Set<number> | null = null;
  private crown(w: Wall, corners: readonly P2[], sides: readonly Seg[][], out: Surf) {
    const eave = w.levels[w.levels.length - 1], foot = Math.min(...corners.map((c) => c[1]));
    corners.forEach((a, i) => {
      if (Math.abs(a[1] - corners[(i + 1) % corners.length][1]) > 0.01 || a[1] < eave - 0.05 || a[1] < foot + 0.05) return;
      for (const g of sides[i]) if (g.nbr === NONE) this.face.edge(w, g.a, g.b, w.thick, out, 1);
    });
  }
  private rim(w: Wall, look: WallLook, a: P2, b: P2, g: Seg, out: Surf) {
    const m = mix(g.a, g.b, 0.5), L = w.length, flat = Math.abs(a[1] - b[1]) < 0.01, end = !flat && (m[0] < w.trim + 0.02 || m[0] > L - w.trim - 0.02);
    if (flat && (m[1] < w.levels[0] + 0.02 || (!w.inner && m[1] > w.levels[w.levels.length - 1] - 0.05 && a[0] > b[0] && this.bare(w)))) return;
    if (end && (w.trim > 0 || w.bend || !w.inner)) return;
    const hole = w.openings.find((q) => m[0] > q.s0 - 0.03 && m[0] < q.s1 + 0.03 && m[1] > q.y0 - 0.03 && m[1] < q.y1 + 0.03);
    if (hole) this.face.edge(w, g.a, g.b, w.thick, w.inner ? look.inside : look.trim.layer === 'timber' ? out : look.out, 0.7, this.site.fine && this.lined(w, hole, flat, m[1]) ? depthOf(w) : 0); else if (end) this.face.edge(w, g.a, g.b, w.thick, look.out, 1); else { const back = flat ? 0 : Math.sign(g.a[1] - g.b[1]) * 0.012; this.face.edge(w, [g.a[0] + back, g.a[1]], [g.b[0] + back, g.b[1]], look.core.layer === 'zinc' ? TIN_M : w.thick, look.core, 0.8); }
  }
  private lined(w: Wall, q: Opening, flat: boolean, y: number) {
    if (w.inner) return false;
    const sheet = lookAt(w, q).out.layer.startsWith('corrugated') || (w.bend > 0 && q.kind === 'strip'), top = y > (q.y0 + q.y1) / 2;
    if (sheet) return flat && top;
    return !flat || top || (q.y0 >= w.levels[q.storey] + 0.05 && q.s1 - q.s0 >= 0.5);
  }
  private course(p: Panel, w: Wall, s0: number, s1: number, u0: number, u1: number, y0: number, y1: number, proud: number, s: Surf, front?: Pic) {
    const f = front && { front };
    if (!this.site.jagged) { this.face.strip(w, u0, u1, y0, y1, proud, s, 0, { ...f, ends: (u0 < s0 ? 1 : 0) + (u1 > s1 ? 2 : 0) }); return; }
    const y = (p.q[0][1] + p.q[2][1]) / 2, rnd = dice(p.id, y0), [l, r] = [this.panels.beside(p.wall, s0, y, -1), this.panels.beside(p.wall, s1, y, 1)], max = (s1 - s0) * 0.4, a = l === NONE ? u0 : s0 + Math.min(max, 0.05 + rnd() * 0.4), b = r === NONE ? u1 : s1 - Math.min(max, 0.05 + rnd() * 0.4);
    this.face.strip(w, a, b, y0, y1, proud, s, 0, f);
    if (l !== NONE) { this.site.k.pen(p.id, WHOLE, l); this.face.strip(w, u0, a, y0, y1, proud, s, 0, f); }
    if (r !== NONE) { this.site.k.pen(p.id, WHOLE, r); this.face.strip(w, b, u1, y0, y1, proud, s, 0, f); }
    this.site.k.pen(p.id);
  }
  private trim(p: Panel, w: Wall, look: WallLook, c: readonly P2[]) {
    const run = this.panels.run[p.wall], st = this.site.shape.style, s0 = Math.min(...c.map((q) => q[0])), s1 = Math.max(...c.map((q) => q[0])), y0 = c[0][1], y1 = Math.max(...c.map((q) => q[1])), base = w.levels[0], eave = w.levels[w.levels.length - 1], half = (y0 > w.levels[1] - 0.1 ? w.upper : w.look), rect = c.length === 4 && Math.abs(c[2][1] - c[3][1]) < 0.01 && Math.abs(c[0][0] - c[3][0]) < 0.01 && Math.abs(c[1][0] - c[2][0]) < 0.01, end0 = s0 < w.trim + 0.02, end1 = s1 > w.length - w.trim - 0.02, ym = (y0 + y1) / 2, u0 = end0 && !w.bend ? (!w.trim ? -0.045 : this.panels.open(p.wall, s0, ym, -1) ? s0 : 0) : s0, u1 = end1 && !w.bend ? (!w.trim ? w.length + 0.045 : this.panels.open(p.wall, s1, ym, 1) ? s1 : w.length) : s1;
    if (st.plinth > 0 && base < 0.05 && y0 < 0.05 && y1 > st.plinth) this.course(p, w, s0, s1, u0, u1, 0, st.plinth, 0.045, look.tear === 'splinter' || look.out.layer === 'fieldstone' ? FOOTING : surf('trim', { slot: 'trim', k: 0.72 }), this.foot(look, run));
    if (half === 'log') {
      const H = KIT.logs[2], left = (y: number): number => this.span(c, y)[0], right = (y: number): number => this.span(c, y)[1], a = s0 < w.trim + 0.02 ? u0 : s0, b = s1 > w.length - w.trim - 0.02 ? u1 : s1;
      if (rect) for (const [e0, e1, n0, n1] of this.around(p, w, a, b, y0, y1)) for (let y = n0; y < n1 - 0.02;) {
        const v = (y / H) % 1, top = Math.min(n1, y + H * (1 - v));
        const f: Pic = { p: 'logs', slot: 'wall', run, part: [0, v, 1, v + (top - y) / H] };
        if (this.site.jagged) this.face.strip(w, e0, e1, y, top, 0.07, look.out, 0, { front: f }); else this.face.card(w, f, e0, e1, y, top, -0.07);
        y = top + 1e-4;
      } else for (let y = y0; y < y1 - 0.05; y += H / 3) { const top = Math.min(y1, y + H / 3), l = left(top - 0.01), r = right(top - 0.01); if (r - l > 0.1) this.face.strip(w, l, r, y, top, 0.07, look.out, 0, { front: { p: 'logs', slot: 'wall', run, part: [0, 0, 1, (top - y) / H] } }); }
      if (rect) for (const [on, e, z] of [[end0, u0, -1], [end1, u1, 1]] as const) if (on) for (let y = Math.max(y0, 0.1) + (w.trim ? H / 3 : 0); y < y1 - 0.2; y += (2 * H) / 3) this.face.strip(w, z < 0 ? e - 0.2 : e, z < 0 ? e : e + 0.2, y + 0.02, y + H / 3 - 0.02, 0.065, surf('timber', { slot: 'wall', k: 1.6 }), 0.14, { ends: z < 0 ? 1 : 2 });
      return;
    }
    if (half === 'halftimber' && rect) {
      const T = surf('timber', { k: 0.85 }), b = 0.16;
      this.face.strip(w, u0, u1, y0, y0 + b, 0.03, T);
      if (y1 - y0 > 0.6) this.face.strip(w, u0, u1, y1 - b, y1, 0.03, T);
      if (y1 - y0 > 1.6) {
        this.face.strip(w, s0, s0 + b, y0 + b, y1 - b, 0.028, T); this.face.strip(w, s1 - b, s1, y0 + b, y1 - b, 0.028, T);
        if (s1 - s0 > 1.1) { const f = p.id % 2 ? 1 : 0, a = onWall(w, f ? s0 + b : s1 - b, y0 + b, -0.012), e = onWall(w, f ? s1 - b : s0 + b, y1 - b, -0.012); this.site.k.beam(a, e, 0.04, b, [w.u[0], 0.2, w.u[1]], T, { caps: false }); }
      }
      return;
    }
    if (st.cornice && !w.bend && rect && y1 > base + 1) {
      if (Math.abs(y1 - eave) < 0.02 && p.cell.part !== 'gable') {
        const under = Math.max(-0.02, ...this.site.shape.planes.map((q) => (q.run > 0.05 && Math.abs(q.o[1] - eave) < 0.3 ? (0.17 * q.rise) / q.run : -0.02)));
        for (const [deep, a, b, v0, v1] of [[0.17, y1 - 0.2 - under, y1 - under, 0.5, 1], [0.05, y1 - 0.4 - under, y1 - 0.2 - under, 0, 0.5]] as const) this.course(p, w, s0, s1, u0 - (end0 ? deep : 0), u1 + (end1 ? deep : 0), a, b, deep, look.trim, { p: 'cornice', slot: 'trim', run, part: [0, v0, 1, v1] });
      }
    }
    if (rect) for (const { form: f } of this.site.shape.cells) if (f.t === 'floor' && f.cover === 'adobe' && f.wing === w.wing && f.y > y0 + 0.4 && f.y < y1 + 0.3 && Math.abs(f.joists === 'x' ? w.n[0] : w.n[1]) > 0.9) {
      for (let s = Math.ceil((s0 + 0.12) / 0.7) * 0.7; s < s1 - 0.1; s += 0.7) { const len = 0.2 + 0.16 * dice(s, w.o[0], w.o[1])(); this.face.strip(w, s - 0.065, s + 0.065, f.y - 0.4, f.y - 0.27, len, BEAM); }
      break;
    }
    const line = w.levels[1];
    if (st.cornice && !w.bend && rect && w.levels.length > 2 && y0 < line + 0.02 && y1 > line + 0.16) this.course(p, w, s0, s1, u0 - (end0 ? 0.03 : 0), u1 + (end1 ? 0.03 : 0), line, line + 0.14, 0.07, look.trim, { p: 'band', slot: 'trim', run });
    if (rect && !w.bend && !w.trim && dressed(look, st.quoins)) for (const [on, s, z] of [[end0, s0, -1], [end1, s1, 1]] as const) if (on) {
      const near = Math.min(s1 - s0, ...w.openings.filter((q) => q.y0 < y1 && q.y1 > y0).map((q) => (z < 0 ? q.s0 : w.length - q.s1) - (q.shutters ? 0.8 : 0.2))), from = Math.max(y0, base < 0.05 ? st.plinth : 0), n = this.panels.beside(p.wall, s, ym, z);
      if (n !== NONE) this.site.k.pen(p.id, WHOLE, n);
      quoins(this.site.k, w, z, from, y1 - (st.cornice && Math.abs(y1 - eave) < 0.02 ? 0.38 : 0), near, this.site.jagged);
      this.site.k.pen(p.id);
    }
    if (look.tear === 'block' && rect && !w.bend && !p.holes.length && y0 < 0.05 && base < 0.05 && s1 - s0 > 0.8 && y1 - y0 > 1 && dice(p.id, w.o[0])() < 0.22) { const m = (s0 + s1) / 2, y = st.plinth + 0.12; this.face.card(w, { p: 'vent', slot: 'none' }, m - 0.18, m + 0.18, y, y + 0.26, -0.02); }
    if (st.gutters && rect && !w.bend && end1 && !w.trim && s1 - s0 > 0.6 && !w.openings.some((q) => q.s1 > w.length - 0.55 && q.y0 < y1 && q.y1 > y0) && this.site.shape.planes.some((q) => q.n[0] * w.n[0] + q.n[1] * w.n[1] > 0.9 && q.over > 0.1)) { const [x, , z] = onWall(w, w.length - 0.3, y0, -0.1), clip = y1 - 0.5; this.site.k.lathe(x, z, [[y0, 0.045], [clip, 0.045], [clip, 0.062], [clip + 0.07, 0.062], [clip + 0.07, 0.045], [y1, 0.045]], 8, GUTTER, { lid: false }); }
    if (half === 'planks' && rect) for (let s = Math.ceil(s0 / 1.6) * 1.6; s < s1; s += 1.6) if (y1 - y0 > 1.5) this.face.strip(w, s - 0.05, s + 0.05, y0, y1, 0.025, surf('timber'));
  }
}
