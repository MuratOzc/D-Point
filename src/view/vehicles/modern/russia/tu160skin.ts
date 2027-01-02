import type { V3 } from '../../../../core/types/ids.ts';
import { TU160_LINES as L } from '../../../../content/modern/russia/tu160.ts';
import { roofAt, tu160Blend, tu160Pod } from '../../../../content/modern/russia/tu160shape.ts';
import { body, foilAt, foilPoint, secAt, secPoint } from '../../../../content/air/lines.ts';
import { bodyBays, type Bay } from '../../air/bays.ts';
import { type AirBuilder, bodyNormal, cross, finFace, norm, ringAngle, sub, type Surf } from '../../air/build.ts';
import { burner, c, darken, nozzle, rectShape } from '../../air/details.ts';
import { swing } from '../../air/live.ts';

type P2 = [number, number];
export const BAY = 0xb9bdb6, HOLDS: P2[] = [[1.3, 12.3], [-12.2, -1.1]];
const ENGINES = [4.05, 5.87], NOZZLE = -9.55, blend = tu160Blend(L.fuselage);
const along = (a: number, d: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((d - a) * i) / n);

export const roof: Surf = (x, z) => { const p: V3 = [x, roofAt(L.fuselage, x, z), z]; return { p, n: bodyNormal(L.fuselage, secAt(L.fuselage, z), p) }; };

const WELL = { x: [1.5, 2.95] as P2, over: [0.66, 0.92] as P2 };
function rootBelow(x: number, chord: number): V3 {
  let i = 0;
  while (i < L.glove.length - 2 && L.glove[i + 1]!.le[0] < x) i++;
  const a = L.glove[i]!.le[0], p = foilPoint(foilAt(L.glove, i + (x - a) / (L.glove[i + 1]!.le[0] - a)), chord, -1);
  return [p[0], p[1] + blend(p[0], p[2], false), p[2]];
}
function wingRoot(b: AirBuilder): void {
  const { x, over } = WELL, hinge = rootBelow(x[0], over[0]), back = rootBelow(x[0], over[1]);
  const door = b.door(swing(-1.5, 0, 0.17), hinge, norm(sub(hinge, back)));
  b.wing(L.glove, {
    surf: 'glove', seg: 20, step: 0.4, bump: blend, cuts: [...x], chordCuts: [...over],
    cell: (p, upper, ch) => (!upper && p[0] > x[0] && p[0] < x[1] && ch > over[0] && ch < over[1] ? door : null),
  });
  b.lining(door, 0.03, BAY);
  const row = (k: number) => along(x[0], x[1], 6).map((q) => rootBelow(q, k));
  b.well([...row(over[0]), ...row(over[1]).reverse()], [0, 0.5, 0], c(BAY), c(darken(BAY, 0.82)));
  b.loft(L.hump, { surf: 'hump', seg: 5, step: 0.9 });
}

const podRing = (z: number, n = 48, k = 1): V3[] => { const s = secAt(L.nacelle, z); return Array.from({ length: n }, (_, i) => { const p = tu160Pod(s, ringAngle(s, (i / n) * 4)); return [s.x + (p[0] - s.x) * k, s.y + (p[1] - s.y) * k, z]; }); };
export const podSide = (z0: number, y0: number, side: 1 | -1): Surf => {
  const at = (z: number, y: number): V3 => {
    const s = secAt(L.nacelle, z), h = y > s.y ? s.t : s.b, n = y > s.y ? s.n : s.m, up = Math.asin(Math.min(1, Math.abs(y - s.y) / h) ** (n / 2)) * Math.sign(y - s.y);
    return tu160Pod(s, side > 0 ? up : Math.PI - up);
  };
  return (u, v) => { const z = z0 - side * u, y = y0 + v, p = at(z, y), q = norm(cross(sub(at(z + 0.05, y), p), sub(at(z, y + 0.05), p))); return { p, n: q[0] * side > 0 ? q : [-q[0], -q[1], -q[2]] }; };
};
function nacelle(b: AirBuilder): void {
  const mouth = 2.95, tip = 4.6, mid = 4.84, edge = podRing(mouth), inner = podRing(mouth, 48, 0.972), dark = c(0x121415), black = c(0x050606), wall = c(0x25292b);
  b.on('nacelle', 'body', () => b.rings([...along(mouth, 1.5, 3), ...along(1.5, -8.9, 20).slice(1)].map((z) => podRing(z)), {}, false));
  b.poly(podRing(-8.9), [mid, -1, -20], c(0x4b4a48));
  edge.forEach((p, i) => { const j = (i + 1) % edge.length; b.poly([p, edge[j]!, inner[j]!, inner[i]!], [mid, -1.4, 9], {}); });
  const deep = 0.2, hole = (z: number): V3[] => inner.map((p) => [p[0], p[1], z]), far = hole(deep), step = hole(1.7);
  inner.forEach((p, i) => {
    const j = (i + 1) % inner.length;
    b.poly([p, inner[j]!, step[j]!, step[i]!], [mid, -1.38, 2.4], wall);
    b.poly([step[i]!, step[j]!, far[j]!, far[i]!], [mid, -1.38, 1], dark);
  });
  b.poly(far, [mid, -1.38, 3], black);
  const arrow = (up: number, d = 0): V3[] => [[3.57 + d, up < 0 ? -2.1 : -0.7, mouth], [mid, up < 0 ? -2.04 : -0.66, tip - d * 1.5], [6.2 - d, up < 0 ? -1.98 : -0.62, mouth]];
  for (const up of [1, -1]) b.slab(arrow(up), 0.045);
  b.poly(arrow(-1, 0.07).map(([x, y, z]): V3 => [x, y + 0.03, z]), [mid, 9, 3], wall);
  b.poly(arrow(1, 0.07).map(([x, y, z]): V3 => [x, y - 0.03, z]), [mid, -9, 3], dark);
  b.slab([[mid, -0.7, tip], [mid, -2.03, tip], [mid, -2.03, tip - 0.1], [mid, -0.7, tip - 0.1]], 0.1);
  b.slab([[mid, -0.7, tip - 0.08], [mid, -2.03, tip - 0.08], [mid, -2.03, deep], [mid, -0.7, deep]], 0.07, dark);
  b.slab([[mid, -0.49, 4.25], [5.95, -0.45, 2.95], [6.1, -0.43, -1], [3.6, -0.5, -1], [3.75, -0.52, 2.95]], 0.38, c(0x8d9391));
  for (const s of [1, -1] as const) b.decal(podSide(0.27, -1.22, s), Array.from({ length: 6 }, (_, i) => rectShape((i - 2.5) * 0.335, 0, 0.19, 0.8, 0x2b2d2d)), 2, 0.012);
  for (const x of ENGINES) {
    b.loft(body([[-8.55, -1.02, 0.86, 0.86, 0.86], [-8.85, -1.02, 0.9, 0.9, 0.9], [-9.2, -1.02, 0.9, 0.9, 0.9], [NOZZLE, -1.02, 0.87, 0.87, 0.87]], x), { surf: 'jacket', seg: 7, step: 0.5 });
    nozzle(b, [x, -1.02, NOZZLE], 0.86, 0.6, 1.05, 14, 0x5d5852);
    burner(b, [x, -1.02, NOZZLE - 1.03], 0.56, 7, 1.7);
  }
}

export function skinTu160(b: AirBuilder): void {
  const half = (at: P2, edge: number, open: number, rest: Partial<Bay>): Bay[] => [{ at, over: [edge / 13, 3], open: -open, ...rest }, { at, over: [3, (78 - edge) / 13], open, ...rest }];
  const doors = bodyBays(b, L.fuselage, [...half([12.45, 16.1], 34, 1.5, { depth: 0.9 }), ...HOLDS.flatMap((at) => half(at, 34, 1.4, { bombs: true }))], BAY);
  b.loft(L.fuselage, { surf: 'fuselage', seg: 13, step: 1.2, ...doors.skin, cuts: [21.35, 25.2, ...doors.skin.cuts!], capR: c(0x3a3c3b) });
  doors.close();
  for (const [z0, z1] of HOLDS) {
    const at = (z: number, q: number) => { const k = secAt(L.fuselage, z); return secPoint(k, ringAngle(k, q)); }, row = along(z0, z1, 8);
    b.well([...row.map((z) => at(z, 44 / 13)), at(z1, 3), ...row.reverse().map((z) => at(z, 34 / 13)), at(z0, 3)], [0, 0.95, 0], c(BAY), c(0x969a94));
  }
  b.both(() => {
    wingRoot(b);
    nacelle(b);
    b.wing(L.wing, {
      surf: 'wing', seg: 11, step: 1.4,
      controls: [{ name: 'flap', from: 8.15, to: 13.7, hinge: 0.77, gain: -0.6 }, { name: 'flap', from: 13.72, to: 19.7, hinge: 0.77, gain: -0.6 }, { name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 19.8, to: 23.5, hinge: 0.77, gain: -0.3 }],
    });
    b.node('elevator', [0.45, 3.62, -20.6], [1, 0, 0], 0.3, () => b.wing(L.tailplane, { surf: 'tailplane', seg: 10, step: 0.9 }));
  });
  b.wing(L.fin.slice(0, 5), { surf: 'fin', axis: 1, seg: 15, step: 0.5 });
  b.node('rudder', [0, 4.1, -20.6], [0, 1, 0], 0.22, () => {
    b.wing(L.fin.slice(4), { surf: 'fin', axis: 1, seg: 12, step: 0.7 });
    for (const s of [1, -1] as const) b.mark(finFace(L.fin, 6.2, -20.95, s), 'star', 1.5, { lift: 0.012 });
  });
  b.loft(L.bullet, { surf: 'bullet', seg: 6, step: 0.6 });
  for (const [y, r] of [[2.48, 0.11], [2.1, 0.15]] as const) b.sphere({}, [0, y, -22.75], r, [1, 1, 2.8], 14);
}
