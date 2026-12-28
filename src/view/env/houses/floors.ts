import type { V3 } from '../../../core/types/ids.ts';
import type { Cell } from '../../../world/structures/types.ts';
import { Ledge } from './ledge.ts';
import type { Panels } from './panels.ts';
import { CUT, LOST, NONE, SOLID, WHOLE } from './shell.ts';
import type { Site } from './site.ts';
import { BEAM, CEILING, COVER_LOOK, surf, type Surf, type Tear } from './surfaces.ts';
import { dice, gap, mix, torn, type P2 } from './torn.ts';

const BOARDS = surf('boards', { k: 0.9 });
const SLAB = surf('concrete', { k: 0.85 });
const BOARD_M = 0.045;
const REBAR = surf('corrugated_rust', { k: 0.6 });
const RUBBLE = surf('rubble', { tri: true });

type Plate = Extract<Cell['form'], { t: 'floor' }>;

export class Floors {
  private readonly site: Site;
  private readonly ledge: Ledge;
  constructor(site: Site, panels: Panels) { this.site = site; this.ledge = new Ledge(site.shape, panels); }
  draw(id: number, cell: Cell, f: Plate) {
    const k = this.site.k.pen(id), wood = f.mat === 'timber', look = f.cover ? COVER_LOOK[f.cover] : null, T = cell.h[1] * 2, top = look ? look.top : wood ? BOARDS : SLAB, under = !wood ? SLAB : this.site.shape.walls.some((w) => w.look === 'adobe' || w.look === 'log' || w.look === 'planks') ? BOARDS : CEILING, edge = wood ? BEAM : RUBBLE, y = f.y - (f.deck ? 0 : this.site.fine ? 0.015 : 0.06), cut = this.clip([[f.x0, f.z0], [f.x1, f.z0], [f.x1, f.z1], [f.x0, f.z1]], f.wing);
    const nb = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dz]) => this.floorCell(f.y, (f.x0 + f.x1) / 2 + dx * (f.x1 - f.x0), (f.z0 + f.z1) / 2 + dz * (f.z1 - f.z0)));
    if (cut.length < 3) return;
    const flat = (q: readonly P2[], h: number, s: Surf, ao: number) => k.poly(q.map(([x, z]) => [x, h, z] as V3), s, { face: [0, h === y ? 1 : -1, 0], along: f.joists === 'x' ? [0, 0, 1] : [1, 0, 0], ao });
    const mid: P2 = [cut.reduce((a, c) => a + c[0], 0) / cut.length, cut.reduce((a, c) => a + c[1], 0) / cut.length], tear: Tear = wood ? 'splinter' : 'crack';
    if (!this.site.jagged && (!f.deck || cut.length === 4)) {
      if (f.deck) k.pen(id); else this.site.indoors(id, [mid[0], y, mid[1]]);
      flat(cut, y, top, f.deck ? 1 : 0.55);
      flat(cut, y - T, under, 0.62);
    }
    const inward = ([a, b]: readonly P2[]): P2 => { const l = gap(a, b), n: P2 = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l], m = mix(a, b, 0.5), z = (mid[0] - m[0]) * n[0] + (mid[1] - m[1]) * n[1] < 0 ? -1 : 1; return [Math.round(n[0] * z) + 0, Math.round(n[1] * z) + 0]; };
    const edges = cut.map((a, i) => { const e = [a, cut[(i + 1) % cut.length]], wall = this.site.jagged && cut.length === 4 && nb[i] === NONE ? this.ledge.wall(f, e[0], e[1]) : -1; return { wall, n: inward(e) }; });
    const ends = cut.map((c, i) => this.ledge.corner(c, f.y, [edges[(i + cut.length - 1) % cut.length], edges[i]].filter((e) => e.wall >= 0).map((e) => e.n)));
    cut.forEach((a, i) => {
      const b = cut[(i + 1) % cut.length], m = mix(a, b, 0.5), on = Math.abs(m[1] - f.z0) < 0.01 ? 0 : Math.abs(m[0] - f.x1) < 0.01 ? 1 : Math.abs(m[1] - f.z1) < 0.01 ? 2 : Math.abs(m[0] - f.x0) < 0.01 ? 3 : -1, n = on < 0 ? NONE : nb[on], across = f.joists === 'x' ? on === 1 || on === 3 : on === 0 || on === 2;
      if (edges[i].wall >= 0) { this.lip(id, f, i, [a, b, ends[i], ends[(i + 1) % cut.length]], edges[i], mid, across, { flat, top, under, edge, y, T, wood }); return; }
      const line = n === NONE || !this.site.jagged ? [ends[i], ends[(i + 1) % cut.length]] : torn(ends[i], ends[(i + 1) % cut.length], wood && !across ? 'none' : tear, [0.2 * Math.max(1, this.site.step / 2), 0.22], 0.25, Math.round(f.y * 10));
      if (this.site.jagged || (f.deck && cut.length !== 4)) {
        if (f.deck) k.pen(id); else this.site.indoors(id, [(mid[0] + a[0] + b[0]) / 3, y, (mid[1] + a[1] + b[1]) / 3]);
        flat([mid, ...line], y, top, on < 0 || !f.deck ? 0.55 : 1); flat([mid, ...line], y - T, under, 0.62);
      }
      if (n === NONE || !this.site.clean || n === LOST) {
        k.pen(id, n === NONE ? SOLID : CUT, n);
        k.band(line.map(([x, z]) => [x, y, z] as V3), line.map(([x, z]) => [x, y - T, z] as V3), edge, { uv: [...line.map(([x, z]): P2 => [x + z, 0]), ...line.map(([x, z]): P2 => [x + z, T])], face: [m[0] - mid[0], 0, m[1] - mid[1]], ao: 0.6 });
      }
      if (!this.site.fine || n === NONE) return;
      const len = gap(a, b), dir: P2 = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len], sg = (m[0] - mid[0]) * dir[0] + (m[1] - mid[1]) * dir[1] < 0 ? -1 : 1, step = (wood ? 0.6 : 0.5) * Math.max(1, this.site.step / 2);
      if (wood && !across) return;
      for (let t = step / 2; t < len; t += step) { const p = mix(a, b, t / len), rnd = dice(id, t, i), l = (wood ? 0.2 : 0.12) + rnd() * (wood ? 0.6 : 0.45), h = wood ? y - T * 0.55 : y - T * (rnd() < 0.5 ? 0.25 : 0.75), sag = wood ? 0 : rnd() * 0.18; k.beam([p[0], h, p[1]], [p[0] + dir[0] * sg * l, h - sag, p[1] + dir[1] * sg * l], wood ? 0.09 : 0.022, wood ? T * 0.75 : 0.022, [0, 1, 0], wood ? BEAM : REBAR, { ao: 0.7, caps: wood, open: wood ? 'top' : 'bottom' }); }
    });
  }
  private lip(id: number, f: Plate, i: number, [a, b, a1, b1]: readonly P2[], e: { wall: number; n: P2 }, mid: P2, across: boolean, o: { flat: (q: readonly P2[], h: number, s: Surf, ao: number) => void; top: Surf; under: Surf; edge: Surf; y: number; T: number; wood: boolean }) {
    const { k, step } = this.site, { flat, top, under, edge, y, T, wood } = o, ao = f.deck ? 1 : 0.55, size = Math.max(1, step / 2);
    for (const { nbr, rim, line } of this.ledge.lips(f, e.wall, a, b, a1, b1, e.n, wood ? (across ? 'ends' : 'sides') : null, size)) {
      const back = dice(id, i, rim[0][0], rim[0][1]), low = wood ? line.map((q, j): P2 => { const d = j && j < line.length - 1 ? 0.1 + 0.22 * back() : 0; return [q[0] + e.n[0] * d, q[1] + e.n[1] * d]; }) : line, sill = wood ? y - BOARD_M : y - T;
      if (f.deck) k.pen(id); else this.site.indoors(id, [(mid[0] + a[0] + b[0]) / 3, y, (mid[1] + a[1] + b[1]) / 3]);
      flat([mid, ...line], y, top, ao); flat([mid, ...low], y - T, under, 0.62);
      if (nbr !== LOST) {
        k.pen(id, WHOLE, nbr);
        for (let j = 1; j < rim.length; j++) { flat([rim[j - 1], rim[j], line[j], line[j - 1]], y, top, ao); flat([rim[j - 1], rim[j], low[j], low[j - 1]], y - T, under, 0.62); }
        const p = rim[0], q = rim[rim.length - 1];
        k.band([[p[0], y, p[1]], [q[0], y, q[1]]], [[p[0], y - T, p[1]], [q[0], y - T, q[1]]], edge, { uv: [[p[0] + p[1], 0], [q[0] + q[1], 0], [p[0] + p[1], T], [q[0] + q[1], T]], face: [-e.n[0], 0, -e.n[1]], ao: 0.6 });
      }
      k.pen(id, CUT, nbr);
      const skirt = (q: readonly P2[], y0: number, y1: number, sf: Surf, dark: number) => k.band(q.map(([x, z]) => [x, y0, z] as V3), q.map(([x, z]) => [x, y1, z] as V3), sf, { uv: [...q.map(([x, z]): P2 => [x + z, y - y0]), ...q.map(([x, z]): P2 => [x + z, y - y1])], face: [-e.n[0], 0, -e.n[1]], ao: dark });
      skirt(line, y, sill, edge, 0.8);
      if (wood) {
        skirt(low, sill, y - T, edge, 0.3);
        for (let j = 1; j < line.length; j++) flat([line[j - 1], line[j], low[j], low[j - 1]], sill, BOARDS, 0.4);
      }
      if (wood && !across) continue;
      const from = rim[0], to = rim[rim.length - 1], len = gap(from, to), gapM = (wood ? 0.6 : 0.5) * size;
      for (let t = gapM / 2; t < len; t += gapM) {
        const p = mix(from, to, t / len), rnd = dice(id, t, i, from[0]), l = wood ? rnd() * 0.3 : rnd() * 0.35 - 0.1, h = wood ? y - T * 0.55 : y - T * (rnd() < 0.5 ? 0.25 : 0.75), sag = wood ? 0 : rnd() * 0.2;
        k.beam([p[0] + e.n[0] * 0.7, h, p[1] + e.n[1] * 0.7], [p[0] + e.n[0] * l, h - sag, p[1] + e.n[1] * l], wood ? 0.09 : 0.022, wood ? T * 0.75 : 0.022, [0, 1, 0], wood ? BEAM : REBAR, { ao: 0.7, caps: wood, open: wood ? 'top' : 'bottom' });
      }
    }
  }
  private readonly floors = new Map<string, number>();
  private floorCell(y: number, x: number, z: number) {
    const key = (a: number, b: number, c: number) => `${Math.round(a * 20)}|${Math.round(b * 5)}|${Math.round(c * 5)}`;
    if (!this.floors.size) for (const { id, cell } of this.site.cells) if (cell.form.t === 'floor') { const f = cell.form; for (const i of [-0.1, 0.1]) for (const j of [-0.1, 0.1]) this.floors.set(key(f.y, (f.x0 + f.x1) / 2 + i, (f.z0 + f.z1) / 2 + j), id); }
    return this.floors.get(key(y, x, z)) ?? NONE;
  }
  private clip(q: P2[], wing: number): P2[] {
    for (const w of this.site.shape.walls) if (w.wing === wing && w.bend && !w.inner) {
      const side = (p: P2) => (p[0] - w.o[0]) * w.n[0] + (p[1] - w.o[1]) * w.n[1] + w.thick * 0.97, out: P2[] = [];
      q.forEach((a, i) => { const b = q[(i + 1) % q.length], x = side(a), y = side(b); if (x <= 0) out.push(a); if ((x < 0 && y > 0) || (x > 0 && y < 0)) out.push(mix(a, b, x / (x - y))); });
      q = out;
    }
    return q;
  }
}
