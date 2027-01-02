import type { V3 } from '../../../../core/types/ids.ts';
import { B2_SHAPE as S } from '../../../../content/modern/nato/b2.ts';
import { B2_POD, B2_PLAN as P, b2Edge, b2Lines as at, b2Pod } from '../../../../content/modern/nato/b2shape.ts';
import { type AirBuilder, norm, sub } from '../../air/build.ts';
import { c, darken } from '../../air/details.ts';
import { drop, swing } from '../../air/live.ts';
import { rgba, type Style } from '../../air/pen.ts';

type Line = (x: number) => number;
type Height = (x: number, z: number) => number;
const le: Line = (x) => b2Edge(x).le, te: Line = (x) => b2Edge(x).te, { x0, x1, mid } = B2_POD;
const split = (stops: number[], step: number[]) => stops.slice(1).flatMap((b, i) => { const a = stops[i]!, n = Math.max(1, Math.round((b - a) / step[i]!)); return Array.from({ length: n }, (_, k) => a + ((b - a) * (k + 1)) / n); });
const FLAPS: [number, number][] = [[7.4, 10.3], [10.4, 13.2]];
const TAIL_END = 2.4, NOSE_BAY = 0.65, DOOR: [number, number] = [5.35, 6.95];
const COLS = [0, ...split([0, NOSE_BAY, 1.25, TAIL_END, x0, mid, x1, DOOR[0], DOOR[1], 7.4, 10.3, 10.4, 13.2, P.kink], [0.11, 0.12, 0.13, 0.1, 0.11, 0.11, 0.25, 0.5, 0.45, 0.58, 0.1, 0.7, 0.3])];
const past = (x: number) => 0.7 * Math.max(0, x - NOSE_BAY), NOSE_LINES: Line[] = [(x) => 8.95 - 0.54 * Math.min(x, NOSE_BAY) - past(x), (x) => 7.6 - past(x), (x) => Math.min(5, 7.3 - past(x))];
const between = (a: number, b: number) => COLS.filter((x) => x > a - 1e-6 && x < b + 1e-6);
const flapAt = (x: number) => x < TAIL_END || FLAPS.some(([a, b]) => x > a && x < b);

interface PatchOpts extends Style { down?: boolean; slot?: (x: number, band: number) => string | null | undefined; }
function patch(b: AirBuilder, cols: number[], lines: Line[], counts: number[], y: Height, o: PatchOpts = {}) {
  const pen = b['pen'], tone = rgba(o), e = 0.02, s = o.down ? -1 : 1, rows: { band: number; t: number }[] = counts.flatMap((n, band) => Array.from({ length: n }, (_, k) => ({ band, t: k / n })));
  rows.push({ band: counts.length - 1, t: 1 });
  const grid = cols.map((x) => rows.map(({ band, t }) => { const a = lines[band]!(x), z = a + (lines[band + 1]!(x) - a) * t; return { p: [x, y(x, z), z] as V3, n: norm([(y(x - e, z) - y(x + e, z)) * s, 2 * e * s, (y(x, z - e) - y(x, z + e)) * s]) }; }));
  const memo = new Map<string, number>();
  for (let i = 0; i < cols.length - 1; i++) for (let j = 0; j < rows.length - 1; j++) {
    const slot = o.slot?.((cols[i]! + cols[i + 1]!) / 2, rows[j]!.band);
    if (slot === null) continue;
    const g = pen.geo(o.mat ?? 'paint', slot ?? pen.slot), id = (a: number, d: number) => {
      const key = `${a},${d},${slot ?? ''}`;
      let v = memo.get(key);
      if (v === undefined) { const q = grid[a]![d]!; memo.set(key, (v = pen.vert(g, q.p, q.n, tone))); }
      return v;
    };
    const [p, q, r, t] = [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)];
    if (o.down) { pen.tri(g, p, r, q); pen.tri(g, p, t, r); } else { pen.tri(g, p, q, r); pen.tri(g, p, r, t); }
  }
}
function fence(b: AirBuilder, top: V3[], foot: V3[], toward: V3, st: Style) {
  for (let i = 0; i < top.length - 1; i++) b.poly([top[i]!, top[i + 1]!, foot[i + 1]!, foot[i]!], toward, st);
}
const along = (a: number, d: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((d - a) * i) / n);

function elevon(b: AirBuilder, x0: number, x1: number) {
  const front: Line = (x) => at.hinge(x) - 0.02, cols = [x0 + 0.012, ...between(x0, x1).slice(1, -1), x1 - 0.012], y: Height = (x, z) => (S.top(x, z) + S.bottom(x, z)) / 2;
  const hole = between(x0, x1), wall = (xs: number[], z: Line, f: Height) => xs.map((x): V3 => [x, f(x, z(x)), z(x)]), side = (x: number, out: number, st: Style, a: Line) => { const zs = along(a(x), te(x), 4); fence(b, zs.map((z): V3 => [x, S.top(x, z), z]), zs.map((z): V3 => [x, S.bottom(x, z), z]), [x + out, 0, zs[2]!], st); };
  fence(b, wall(hole, at.hinge, S.top), wall(hole, at.hinge, S.bottom), [x0, 0, -99], { mat: 'dark' });
  if (x0) side(x0, 1, { mat: 'dark' }, at.hinge);
  side(x1, -1, { mat: 'dark' }, at.hinge);
  const p0: V3 = [x0, y(x0, at.hinge(x0)), at.hinge(x0)], p1: V3 = [x1, y(x1, at.hinge(x1)), at.hinge(x1)], ax = norm(sub(p1, p0));
  b.node('elevator', p0, b.mirrored ? [ax[0], -ax[1], -ax[2]] : ax, 0.3, () => {
    if (!x0) cols[0] = 0;
    patch(b, cols, [front, te], [4], S.top);
    patch(b, cols, [front, te], [4], S.bottom, { down: true });
    fence(b, wall(cols, front, S.top), wall(cols, front, S.bottom), [x0, 0, 99], {});
    if (x0) side(cols[0]!, -1, {}, front);
    side(cols[cols.length - 1]!, 1, {}, front);
  });
}

const pod: Height = (x, z) => S.deck(x, z) + b2Pod(x, z);
const ease = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
const trough: Height = (x, z) => S.deck(x, z) - 0.34 * ease((z - te(x) - 0.25) / 2.6);
function engines(b: AirBuilder) {
  const cols = between(x0, x1), deep = 1.5, roof: Height = (x, z) => S.deck(x, z) + Math.max(0, b2Pod(x, z) - 0.035), inside = cols.slice(1, -1);
  b.on('nacelle', 'body', () => patch(b, cols, [at.mouth, at.slot], [18], pod));
  patch(b, cols, [at.mouth, () => deep], [5], roof, { mat: 'decal', color: 0x060707, a: 1, down: true });
  patch(b, cols, [at.mouth, () => deep], [3], S.deck, { mat: 'decal', color: 0x08090a, a: 1 });
  const lip = (f: Height, z: Line) => cols.map((x): V3 => [x, f(x, z(x)), z(x)]);
  fence(b, lip(pod, at.mouth), lip(roof, at.mouth), [mid, 1, 99], c(0x2c3134));
  fence(b, lip(roof, () => deep), lip(S.deck, () => deep), [mid, 1, 99], c(0x010101));
  b.slab([[mid, S.deck(mid, 3.5), 3.5], [mid, roof(mid, 3.5), 3.5], [mid, roof(mid, deep), deep], [mid, S.deck(mid, deep), deep]], 0.06, c(0x53595c));
  const saw: Line = (x) => { const u = ((x - x0) / (x1 - x0)) * 4; return 4.08 + 0.3 * Math.abs((u % 1) * 2 - 1); }, rise = (x: number) => 0.1 * Math.min(1, (x - x0) / 0.25, (x1 - x) / 0.25), plateY = (up: number): Height => (x, z) => S.deck(x, z) + rise(x) * up;
  const teeth = [...new Set([...inside, ...along(x0, x1, 8).slice(1, -1)])].sort((a, d) => a - d);
  patch(b, teeth, [saw, () => 3], [3], plateY(1));
  const edge = (up: number, back = 0) => teeth.map((x): V3 => [x, plateY(up)(x, saw(x)), saw(x) - back]);
  fence(b, edge(1), edge(0.62), [mid, 1, 99], {});
  fence(b, edge(0.62, 0.05), edge(0, 0.05), [mid, 1, 99], c(0x0b0c0c));

  patch(b, cols, [at.slot, te], [9], trough, {});
  fence(b, lip(pod, at.slot), lip((x, z) => pod(x, z) - 0.04, at.slot), [mid, 1, -99], c(0x6a5e50, 0.6));
  fence(b, lip((x, z) => pod(x, z) - 0.04, (x) => at.slot(x) + 0.05), lip(trough, (x) => at.slot(x) + 0.05), [mid, 1, -99], c(0x0c0b0a));
  for (const x of [x0, x1]) { const zs = along(-5, te(x), 8); fence(b, zs.map((z): V3 => [x, S.top(x, z), z]), zs.map((z): V3 => [x, trough(x, z), z]), [mid, 0, -7], c(0x4a4138, 0.7)); }
  for (const s of [-1, 1]) {
    const x = mid + s * 0.1, z = 1.55, n = 5, xs = along(x, x + s * 0.62, n), skin = xs.map((q): V3 => [q, pod(q, z) + 0.006, z]);
    b.own(swing(s * 0.95, 0, 0.25, 8, 9), skin[0]!, [0, 0, 1], () => {
      for (let i = 0; i < n; i++) b.slab([skin[i]!, skin[i + 1]!, [skin[i + 1]![0], pod(xs[i + 1]!, z - 0.7) + 0.006, z - 0.7], [xs[i]!, pod(xs[i]!, z - 0.7) + 0.006, z - 0.7]], 0.02, {});
    });
  }
}

export function skinB2(b: AirBuilder, white: number) {
  const top = (x: number, band: number) => (x > x0 && x < x1 && band > 2 ? null : band === 5 && flapAt(x) ? null : undefined);
  patch(b, COLS, [le, (x) => le(x) - 0.35, (x) => le(x) - 1.25, at.mouth, at.slot, at.hinge, te], [4, 4, 24, 15, 5, 3], S.top, { slot: top });
  engines(b);
  const under: Line[] = [le, ...NOSE_LINES, at.bayFront, at.bayRear, at.hinge, te];
  const z = (k: number, x: number): V3 => [x, S.bottom(x, under[k]!(x)), under[k]!(x)];
  const ring = (xa: number, xb: number, a: number, d: number, n = 7) => [...along(xa, xb, n).map((x) => z(a, x)), ...along(xb, xa, n).map((x) => z(d, x))];
  const hinge = norm(sub(z(4, DOOR[1]), z(5, DOOR[1])));
  const nose = b.door(swing(1.5, 0, 0.25, 0.8, 1), z(3, NOSE_BAY), [0, 0, 1]), main = b.door(swing(1.35, 0, 0.3), z(5, DOOR[1]), hinge), inner = b.door(drop(-1.4), z(5, 0.02), [0, 0, 1], 'bay'), outer = b.door(drop(1.4), z(5, x0), [0, 0, 1], 'bay');
  const front = b.door(swing(-0.95, 0, 0.3), z(1, 0), [1, 0, 0]);
  const slot = (x: number, band: number) => {
    if (band === 1 && x < NOSE_BAY) return front;
    if (band === 2 && x < NOSE_BAY) return nose;
    if (band === 4) return x < 1.25 ? inner : x < x0 ? outer : x > DOOR[0] && x < DOOR[1] ? main : undefined;
    return band === 6 && flapAt(x) ? null : undefined;
  };
  patch(b, COLS, under, [6, 4, 6, 3, 10, 9, 3], S.bottom, { down: true, slot });
  for (const d of [front, nose, main, inner, outer]) b.lining(d, 0.03, white);
  const grey = c(white), dim = c(darken(white, 0.82));
  b.well(ring(DOOR[0], DOOR[1], 4, 5), [0, 1.0, 0], grey, dim);
  b.well(ring(0.02, x0, 4, 5), [0, 1.15, 0], grey, dim);
  const r = [...along(0, NOSE_BAY, 5).map((x) => z(1, x)), z(2, NOSE_BAY), ...along(NOSE_BAY, 0, 5).map((x) => z(3, x))], other = r.map((p): V3 => [-p[0], p[1], p[2]]).reverse();
  if (!b.mirrored) b.well([...r, ...other], [0, 0.42, 0], grey, dim);
  elevon(b, 0, TAIL_END);
  for (const [a, d] of FLAPS) elevon(b, a, d);
}
