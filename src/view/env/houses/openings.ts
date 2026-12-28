import { clamp, lerp } from '../../../core/math.ts';
import type { V3 } from '../../../core/types/ids.ts';
import type { Opening, Wall } from '../../../world/structures/types.ts';
import { depthOf, lookAt, onWall, picture, roomOf, type Face, type Pic } from './face.ts';
import { fittingsOf } from './fit.ts';
import { lived } from './life.ts';
import { KIT, type Piece } from './kit.ts';
import type { Panels } from './panels.ts';
import { CUT, LOST, NONE } from './shell.ts';
import type { Site } from './site.ts';
import { BEAM, FOOTING, WALL_LOOK, WHITE, surf, type Surf, type WallLook } from './surfaces.ts';
import { dice, gap, mix, type P2 } from './torn.ts';

interface Round { hood: Piece; jamb: Piece | null; sill: Piece; rise: number; wide: number; side: Surf; }
const PAINT = surf('paint', { slot: 'paint' });
const ARCHES: ReadonlySet<Opening['kind']> = new Set<Opening['kind']>(['arch', 'lancet', 'openarch', 'archway', 'portal']);
export const arched = (q: Opening) => ARCHES.has(q.kind);

export class Openings {
  private readonly site: Site;
  private readonly panels: Panels;
  private readonly face: Face;
  constructor(site: Site, panels: Panels, face: Face) {
    this.site = site;
    this.panels = panels;
    this.face = face;
  }
  private round(w: Wall, q: Opening): Round {
    const look = lookAt(w, q), big = q.s1 - q.s0 > 2.05;
    if (look.tear === 'splinter' && this.site.shape.style.snow) return { hood: 'hood_c', jamb: 'jamb_c', sill: 'sill_c', rise: 0.3, wide: 0.13, side: WHITE };
    if (look.trim.layer === 'timber' || look.out.layer === 'adobe') return { hood: 'hood_d', jamb: look.out.layer === 'adobe' ? null : 'jamb_d', sill: 'sill_c', rise: 0.15, wide: 0.13, side: BEAM };
    if (look.out.layer === 'brick' || look.out.layer === 'brick_dark') return { hood: big ? 'soldier' : 'hood_e', jamb: 'jamb_a', sill: 'sill_b', rise: 0.23, wide: 0.15, side: look.trim };
    return this.site.shape.seed % 3 && look.out.layer !== 'fieldstone' ? { hood: big ? 'band' : 'hood_a', jamb: 'jamb_b', sill: 'sill_a', rise: big ? 0.2 : 0.27, wide: 0.15, side: look.trim } : { hood: big ? 'coping' : 'hood_b', jamb: 'jamb_a', sill: 'sill_b', rise: 0.21, wide: 0.15, side: look.trim };
  }
  leaves(q: Opening): readonly (readonly [0 | 1, number, number])[] { const sw = Math.min(0.62, (q.s1 - q.s0) / 2 + 0.04); return [[0, q.s0 - 0.1 - sw, q.s0 - 0.1], [1, q.s1 + 0.1, q.s1 + 0.1 + sw]]; }
  shutter(w: Wall, q: Opening, side: 0 | 1): Pic {
    const kind = (['shutter_a', 'shutter_b', 'shutter_c'] as const)[this.site.shape.seed % 3], hit = dice(w.o[0], w.o[1], q.s0, q.y0, side)() < 0.14;
    return { p: hit ? 'shutter_d' : kind, slot: 'paint', flip: side === 0 };
  }
  surround(wi: number, w: Wall, q: Opening) {
    const look = lookAt(w, q), k = this.site.k, sm = (q.s0 + q.s1) / 2, ym = (q.y0 + q.y1) / 2, below = this.panels.panelAt(wi, sm, q.y0 - 0.06), above = this.panels.panelAt(wi, sm, q.y1 + 0.06), left = this.panels.panelAt(wi, q.s0 - 0.06, ym), right = this.panels.panelAt(wi, q.s1 + 0.06, ym), door = q.y0 < w.levels[q.storey] + 0.05, small = q.s1 - q.s0 < 0.5, sunk = depthOf(w);
    if (look.out.layer.startsWith('corrugated') || (w.bend > 0 && q.kind === 'strip')) { if (above !== LOST) { k.pen(above); this.face.strip(w, q.s0 - 0.08, q.s1 + 0.08, q.y1, q.y1 + 0.1, 0.04, look.trim, sunk); } return; }
    const t = this.round(w, q), arch = arched(q), lift = look.out.layer === 'timber' ? 0.06 : 0, run = this.panels.run[wi]!, wide = small ? 0.06 : t.wide, long = KIT[t.hood][0] === 'kit_t', top = arch ? q.y1 - this.bow(q) : q.y1;
    if (above !== LOST) {
      k.pen(above);
      if (arch) { this.archway(w, q, t, look); for (const [e, n, z] of [[q.s0, left, -1], [q.s1, right, 1]] as const) if (n !== NONE) { k.pen(above, CUT, n); this.face.edge(w, [e, z < 0 ? q.y1 : top], [e, z < 0 ? top : q.y1], w.thick, look.core, 0.75); } } else this.face.strip(w, q.s0 - wide, q.s1 + wide, q.y1, q.y1 + t.rise, 0.035 + lift, t.side, sunk, { front: { p: t.hood, slot: 'trim', run: long ? run : undefined } });
    }
    if (!this.site.fine) return;
    if (!door && below !== LOST && !small) { const h = t.sill === 'sill_a' ? 0.2 : 0.1; k.pen(below); this.face.strip(w, q.s0 - 0.14, q.s1 + 0.14, q.y0 - h, q.y0, 0.09 + lift, t.side, sunk, { front: { p: t.sill, slot: 'trim' } }); }
    for (const [id, a, b, side] of [[left, q.s0 - wide, q.s0, 2], [right, q.s1, q.s1 + wide, 1]] as const) if (id !== LOST) {
      k.pen(id);
      if (t.jamb && !small) this.face.strip(w, a, b, q.y0, top, 0.022 + lift, t.side, sunk, { front: { p: t.jamb, slot: 'trim', flip: side === 2, part: [0, 0, 1, Math.min(1, (top - q.y0) / KIT[t.jamb][2])] }, ends: side, flat: true });
      else this.face.edge(w, side === 2 ? [q.s0, q.y0] : [q.s1, q.y1], side === 2 ? [q.s0, q.y1] : [q.s1, q.y0], sunk, look.out, 0.7);
    }
    if ((q.kind === 'door' || q.kind === 'double') && look.tear === 'block' && right !== LOST && dice(w.o[0], w.o[1], q.s0, 12)() < 0.5 && this.panels.panelAt(wi, q.s1 + wide + 0.4, 1.85) === right) { k.pen(right); this.face.card(w, { p: 'plaque', slot: 'number' }, q.s1 + wide + 0.1, q.s1 + wide + 0.34, 1.78, 1.95, -0.02); }
    if (this.site.shape.style.lived && !this.site.shape.lost.length) { const id = below !== LOST && !door ? below : right; if (id !== LOST) lived(k.pen(id), w, q); }
    if (q.shutters && !arch) for (const [i, a, b] of this.leaves(q)) { const id = i ? right : left; if (id !== LOST) { k.pen(id); this.hung(w, q, i, a, b, lift); } }
  }
  private hung(w: Wall, q: Opening, i: 0 | 1, a: number, b: number, lift: number) {
    const rnd = dice(w.o[0], w.o[1], q.s0, q.y0, i, 5), z = i ? 1 : -1, wide = b - a, g = rnd() < 0.8 ? 0.04 + 0.14 * rnd() : 0.25 + 0.3 * rnd(), c = Math.cos(g), e = Math.sin(g), hinge = i ? a : b, drop = (rnd() - 0.5) * 0.012, thick = 0.035, n: V3 = [w.n[0], 0, w.n[1]], u: V3 = [w.u[0] * z, 0, w.u[1] * z];
    const at = (x: number, y: number, o: number): V3 => onWall(w, hinge + z * (x * c - o * e), y + (x * drop) / wide, -(0.02 + lift + x * e + o * c)), dir = (x: number, o: number): V3 => [u[0] * (x * c - o * e) + n[0] * (x * e + o * c), 0, u[2] * (x * c - o * e) + n[2] * (x * e + o * c)], { sf, uv } = picture(this.shutter(w, q, i)), k = this.site.k, across: readonly [number, number] = i ? [0, 1] : [1, 0];
    const leaf = (o: number, f: V3, ao: number): void => k.poly([at(0, q.y0, o), at(wide, q.y0, o), at(wide, q.y1, o), at(0, q.y1, o)], sf, { face: f, uv: [uv(across[0], 0), uv(across[1], 0), uv(across[1], 1), uv(across[0], 1)], ao });
    leaf(thick, dir(0, 1), 1); leaf(0, dir(0, -1), 0.8);
    k.poly([at(wide, q.y0, 0), at(wide, q.y0, thick), at(wide, q.y1, thick), at(wide, q.y1, 0)], PAINT, { face: dir(1, 0) });
    for (const [y, f] of [[q.y0, -1], [q.y1, 1]] as const) k.poly([at(0, y, 0), at(wide, y, 0), at(wide, y, thick), at(0, y, thick)], PAINT, { face: [0, f, 0], ao: f > 0 ? 1 : 0.6 });
  }
  steps(w: Wall, q: Opening) {
    if ((q.kind !== 'door' && q.kind !== 'double' && q.kind !== 'portal') || q.y0 > 0.05 || w.bend || fittingsOf(this.site.shape).length) return;
    for (let i = 0; i < 5; i++) { const [x, , z] = onWall(w, (q.s0 + q.s1) / 2, 0, -0.32 * (i + 0.5)), top = -0.17 * (i + 1); this.site.k.pen(NONE).box(x, -1.6, z, q.s1 - q.s0 + 0.5, 1.6 + top, 0.32, Math.atan2(w.n[0], w.n[1]), FOOTING); }
  }
  private bow(q: Opening) { return Math.min((q.s1 - q.s0) / 2, (q.y1 - q.y0) * 0.45); }
  private archway(w: Wall, q: Opening, t: Round, look: WallLook) {
    const out = look.out, { floor, inside } = roomOf(this.site.shape, w, look, w.levels[q.storey]), r = (q.s1 - q.s0) / 2, m = (q.s0 + q.s1) / 2, h = this.bow(q), y = q.y1 - h, n = this.site.fine ? 8 : 4, front = this.site.fine ? -0.03 : 0, p = (i: number, k: number): P2 => { const a = Math.PI * (1 - i / n); return [m + Math.cos(a) * (r + k), y + Math.sin(a) * (h + k)]; }, u = this.panels.run[this.site.shape.walls.indexOf(w)], nn: V3 = [w.n[0], 0, w.n[1]], brick = t.hood === 'hood_e' || t.hood === 'soldier', { sf, uv } = picture({ p: brick ? 'soldier' : 'coping', slot: 'trim', run: 0 }), len = gap(p(0, 0), p(1, 0)) * (brick ? 1 : 2.2);
    for (let i = 0; i < n; i++) {
      const a = p(i, 0), b = p(i + 1, 0), c = p(i + 1, 0.2), d = p(i, 0.2), corner: P2 = i < n / 2 ? [q.s0, q.y1] : [q.s1, q.y1], mid = mix(a, b, 0.5);
      if (this.site.fine) this.site.k.poly([a, b, c, d].map(([s, v]) => onWall(w, s, v, front)), sf, { face: nn, uv: [uv(i * len, 0), uv((i + 1) * len, 0), uv((i + 1) * len, 1), uv(i * len, 1)] });
      this.site.k.poly([a, b, corner].map(([s, v]) => onWall(w, s, v, 0)), out, { face: nn, uv: [a, b, corner].map(([s, v]) => [u + s, v]) });
      this.site.k.poly([a, b, corner].map(([s, v]) => onWall(w, s, v, w.thick)), inside, { face: [-nn[0], 0, -nn[2]], uv: [a, b, corner].map(([s, v]) => [-u - s, v - floor]), ao: 0.72 });
      this.site.k.poly([onWall(w, a[0], a[1], front), onWall(w, b[0], b[1], front), onWall(w, b[0], b[1], w.thick), onWall(w, a[0], a[1], w.thick)], t.side, { face: [(m - mid[0]) * w.u[0], y - mid[1], (m - mid[0]) * w.u[1]], ao: 0.7 });
    }
  }
  private glazed(w: Wall, q: Opening): { f: Pic; nu: number; nv: number } {
    const W = q.s1 - q.s0, H = q.y1 - q.y0, rnd = dice(w.o[0], w.o[1], q.s0, q.y0), hit = rnd() < (this.site.shape.style.lit > 0.3 ? 0.25 : 0.42), one = (p: Piece, nu = 1, nv = 1, part?: Pic['part']) => ({ f: { p, slot: q.kind === 'louvre' || p === 'lattice_a' ? 'paint' : 'trim', part } satisfies Pic, nu, nv });
    switch (q.kind) {
      case 'louvre': return one('louvre_a');
      case 'strip': { const rows = clamp(Math.round(H / 0.43), 1, 4); return one('steel_a', Math.max(1, Math.round(W / 1.7)), rows < 4 ? 1 : Math.max(1, Math.round(H / 1.72)), [0, 0, 1, rows / 4]); }
      case 'shop': return one('shop_a', Math.max(1, Math.round(W / 2.6)));
      case 'slit': return one('slit_a');
      case 'screen': return { ...one('lattice_a'), f: { p: 'lattice_a', slot: 'trim' } };
      case 'lancet': return one('lead_a', Math.max(1, Math.round(W / 0.8)), Math.max(1, Math.round(H / 1.2)));
      case 'arch': return one('arch_a', Math.max(1, Math.round(W / 1.9)));
      default: {
        if (q.kind === 'small' && w.look === 'adobe' && rnd() < 0.6) return one('lattice_a');
        if (q.kind === 'small' && q.storey === 0 && rnd() < 0.3) return one('small_b');
        const [, whole, broken] = ([[1 / 1.4, 'casement_a', 'casement_b'], [0.73 / 0.78, 'small_a', 'small_c'], [1.1 / 1.95, 'tall_a', 'tall_b'], [1.7 / 1.4, 'wide_a', 'wide_b']] as const).reduce((a, b) => (Math.abs(Math.log((W / H) / b[0])) < Math.abs(Math.log((W / H) / a[0])) ? b : a));
        return one(hit ? broken : whole);
      }
    }
  }
  window(id: number, w: Wall, q: Opening): void {
    this.site.k.pen(id);
    const { f, nu, nv } = this.glazed(w, q), d = depthOf(w), room: P2 = [(q.s0 + q.s1) / 2, w.levels[q.storey]];
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const r = [lerp(q.s0, q.s1, i / nu), lerp(q.s0, q.s1, (i + 1) / nu), lerp(q.y0, q.y1, j / nv), lerp(q.y0, q.y1, (j + 1) / nv)] as const;
      this.face.card(w, f, ...r, d, { room });
      if (!this.site.closed) this.face.card(w, { ...f, cut: true, flip: true }, ...r, d + 0.03, { back: true, ao: 0.6 });
    }
  }
  private door(w: Wall, q: Opening, part: number): Pic {
    const flip = part % 2 === 1;
    if (q.kind === 'double') return { p: 'double_leaf', slot: 'paint', flip };
    if (q.kind === 'portal') return { p: 'portal_leaf', slot: 'paint', flip };
    if (q.kind === 'gate') return { p: 'gate_leaf', slot: 'paint', flip };
    const look = WALL_LOOK[w.look], p = look.out.layer === 'adobe' ? 'door_c' : this.site.shape.style.snow && look.tear === 'splinter' ? 'door_d' : look.tear === 'splinter' || look.out.layer === 'fieldstone' || look.trim.layer === 'timber' || dice(w.o[0], w.o[1], q.s0)() < 0.25 ? 'door_b' : 'door_a';
    return { p, slot: 'paint' };
  }
  leaf(id: number, w: Wall, q: Opening, part: number, parts: number): void {
    const k = this.site.k.pen(id), a = lerp(q.s0, q.s1, part / parts), b = lerp(q.s0, q.s1, (part + 1) / parts), metal = q.kind === 'roller' || q.kind === 'hangar', d = depthOf(w), S = metal ? surf('corrugated', { slot: 'paint', k: 1.1 }) : PAINT, n: V3 = [w.n[0], 0, w.n[1]];
    const side = (e: number, back: boolean): void => {
      if (!metal) { const f = this.door(w, q, part); this.face.card(w, back ? { ...f, flip: !f.flip } : f, a, b, q.y0, q.y1, e, { back, room: [(q.s0 + q.s1) / 2, w.levels[q.storey]] }); return; }
      k.poly(([[a, q.y0], [b, q.y0], [b, q.y1], [a, q.y1]] as const).map(([s, y]) => onWall(w, s, y, e)), S, { face: back ? [-n[0], 0, -n[2]] : n, uv: [[a, q.y0], [b, q.y0], [b, q.y1], [a, q.y1]] });
    };
    side(d, false);
    if (!this.site.closed) { side(d + 0.06, true); this.face.edge(w, [a, q.y0], [a, q.y1], d + 0.06, S, 1, d); this.face.edge(w, [b, q.y1], [b, q.y0], d + 0.06, S, 1, d); }
    if (!metal || !this.site.fine) return;
    const T = surf('zinc', { k: 0.4 }), bar = (s0: number, s1: number, y0: number, y1: number) => this.face.strip(w, s0, s1, y0, y1, 0.035 - d, T, d);
    bar(a, a + 0.1, q.y0, q.y1); bar(b - 0.1, b, q.y0, q.y1);
    for (const y of [q.y0, (q.y0 + q.y1) / 2, q.y1 - 0.1]) bar(a + 0.1, b - 0.1, y, y + 0.1);
  }
  balcony(id: number, w: Wall, q: Opening): void {
    const k = this.site.k.pen(id), a = q.s0 - 0.45, b = q.s1 + 0.45, y = q.y0 - 0.02, at = (s: number, h: number, d: number): V3 => onWall(w, s, h, d), up: V3 = [0, 1, 0];
    this.face.strip(w, a, b, y - 0.16, y, 1.0, surf('trim', { slot: 'trim', k: 0.9 }));
    const f: Pic = { p: this.site.shape.seed % 2 ? 'rail_a' : 'rail_b', slot: 'none', cut: true }, { sf, uv } = picture(f), u: V3 = [w.u[0], 0, w.u[1]], deep = 0.95 / KIT[f.p][1], side = (s: number, z: number): void => k.poly([at(s, y, 0), at(s, y, -0.95), at(s, y + 1, -0.95), at(s, y + 1, 0)], sf, { face: [u[0] * z, 0, u[2] * z], uv: [uv(0, 0), uv(deep, 0), uv(deep, 1), uv(0, 1)] });
    this.face.card(w, f, a, b, y, y + 1, -0.95); side(a, -1); side(b, 1);
    this.face.card(w, f, a, b, y, y + 1, -0.95, { back: true }); side(a, 1); side(b, -1);
    if (!this.site.fine) return;
    for (const s of [a + 0.3, b - 0.3]) k.beam(at(s, y - 0.5, 0), at(s, y - 0.16, -0.7), 0.1, 0.12, up, surf('trim', { slot: 'trim', k: 0.8 }), { caps: false });
  }
}
