import * as THREE from 'three';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { KA52_LINES as L } from '../../../../content/modern/russia/ka52.ts';
import { type Sec, secAt, secPoint } from '../../../../content/air/lines.ts';
import { flyer } from '../../../men/seats.ts';
import { add, AirBuilder, type AirModel, bodyNormal, bodySide, cross, finFace, norm, ringAngle, type Style, sub } from '../../air/build.ts';
import { combiner, tub } from '../../air/cockpit.ts';
import { c, controls, seat } from '../../air/details.ts';
import { type Dial, SU } from '../../air/dials.ts';
import { facing, gauge, screen } from '../../air/panel.ts';
import { stick, pedal, throttle } from '../../air/moves.ts';
import { mainRotor, rotorOf } from '../../air/rotor.ts';
import { BLACK, engines, gear, gun, hub, mast, nose, stores, trim } from './ka52-parts.ts';

type P2 = [z: number, q: number];
const GREY = 0x2b2e2f, OPEN = [1.6, 3.72] as const;

function turnAt(z: number, axis: 0 | 1, v: number) {
  const s = secAt(L.fuselage, z);
  let lo = 0, hi = 1;
  for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2, p = secPoint(s, ringAngle(s, m))[axis]; if (axis ? p < v : p > v) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
const high = (z: number, y: number): P2 => [z, turnAt(z, 1, y)], wide = (z: number, x: number): P2 => [z, turnAt(z, 0, x)];
export const PANES: P2[][] = [
  [wide(3.52, 0.05), wide(3.44, 0.58), wide(2.97, 0.52), wide(2.89, 0.05)],
  [high(3.41, -0.05), high(2.9, 0.47), high(2.81, 0.47), high(2.8, -0.05)],
  [high(2.7, -0.09), high(2.75, 0.4), wide(2.76, 0.14), wide(1.9, 0.14), wide(1.72, 0.44), high(1.72, 0.42), high(1.98, 0.05)],
];
const onSkin = ([z, q]: P2): { p: V3; n: V3 } => { const s: Sec = secAt(L.fuselage, z), p = secPoint(s, ringAngle(s, q)); return { p, n: bodyNormal(L.fuselage, s, p) }; };
const ROUND = 1.3;
function rounded(poly: P2[], r = 0.07, n = 4): P2[] {
  return poly.flatMap((p, i) => {
    const a = poly[(i + poly.length - 1) % poly.length], b = poly[(i + 1) % poly.length], to = (o: P2): P2 => { const dz = o[0] - p[0], dq = o[1] - p[1], k = Math.min(0.45, r / Math.hypot(dz, dq * ROUND)); return [p[0] + dz * k, p[1] + dq * k]; }, u = to(a), v = to(b);
    return Array.from({ length: n + 1 }, (_, k): P2 => { const t = k / n, w = 1 - t; return [w * w * u[0] + 2 * w * t * p[0] + t * t * v[0], w * w * u[1] + 2 * w * t * p[1] + t * t * v[1]]; });
  });
}
const dense = (poly: P2[], step = 0.12): P2[] => poly.flatMap((p, i) => {
  const q = poly[(i + 1) % poly.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], (q[1] - p[1]) * ROUND) / step));
  return Array.from({ length: n }, (_, k): P2 => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]);
});
function sheet(b: AirBuilder, outline: P2[], holes: P2[][], st: Style, out = 0, inner = false) {
  const pts = [...outline, ...holes.flat()], flat = (p: P2[]) => p.map(([z, q]) => new THREE.Vector2(z, q * ROUND)), far = (i: number, j: number) => Math.hypot(pts[i][0] - pts[j][0], (pts[i][1] - pts[j][1]) * ROUND) > 0.21;
  let tris = THREE.ShapeUtils.triangulateShape(flat(outline), holes.map(flat)) as [number, number, number][];
  const half = new Map<string, number>(), mid = (i: number, j: number) => {
    const k = i < j ? `${i},${j}` : `${j},${i}`;
    let m = half.get(k);
    if (m === undefined) half.set(k, (m = pts.push([(pts[i][0] + pts[j][0]) / 2, (pts[i][1] + pts[j][1]) / 2]) - 1));
    return m;
  };
  for (let more = true; more;) {
    more = false;
    tris = tris.flatMap(([i, j, k]): [number, number, number][] => {
      const long = [[i, j, k], [j, k, i], [k, i, j]].filter(([u, v]) => far(u, v));
      if (!long.length) return [[i, j, k]];
      more = true;
      const len = (e: number[]) => Math.hypot(pts[e[0]][0] - pts[e[1]][0], (pts[e[0]][1] - pts[e[1]][1]) * ROUND), [u, v, w] = long.reduce((p, q) => (len(q) > len(p) + 1e-9 ? q : p)) as [number, number, number], m = mid(u, v);
      return [[u, m, w], [m, v, w]];
    });
  }
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], sign = inner ? -1 : 1, tint = new THREE.Color(st.color ?? 0);
  const at = pts.map((p) => { const { p: v, n } = onSkin(p), w = add(v, n, out); pos.push(...w); nor.push(n[0] * sign, n[1] * sign, n[2] * sign); col.push(tint.r, tint.g, tint.b, st.color === undefined ? 0 : 1); return { w, n }; });
  for (const [i, j, k] of tris) {
    const f = cross(sub(at[j].w, at[i].w), sub(at[k].w, at[i]!.w)), n = at[i]!.n;
    if ((f[0] * n[0] + f[1] * n[1] + f[2] * n[2]) * sign > 0) idx.push(i, j, k); else idx.push(i, k, j);
  }
  b.raw(st.mat ?? 'paint', pos, nor, col, idx, [0, 0, 0]);
}
function frame(b: AirBuilder, pts: P2[], w: number, st: Style): void {
  const at = pts.map(onSkin), n = at.length;
  b.sweep(Array.from({ length: n + 1 }, (_, i) => {
    const { p, n: up } = at[i % n], along = norm(sub(at[(i + 1) % n].p, at[(i + n - 1) % n].p)), s = norm(cross(along, up));
    return ([[1, 0.004], [0.8, 0.013], [-0.8, 0.013], [-1, 0.004], [-1, -0.03], [1, -0.03]] as const).map(([k, o]) => add(add(p, s, (k * w) / 2), up, o));
  }), st, false);
}
function canopy(b: AirBuilder): void {
  const panes = PANES.map((p) => dense(rounded(p))), rim: P2[] = dense([[OPEN[1], 0], [OPEN[0], 0], [OPEN[0], 1], [OPEN[1], 1]], 0.2), edge = c(0x202322);
  b.both(() => {
    b.on('fuselage', 'body', () => { sheet(b, rim, panes, {}); });
    sheet(b, rim, panes, { mat: 'decal', color: 0x24282a }, -0.03, true);
    for (const p of panes) { sheet(b, p, [], { mat: 'clear' }); frame(b, p, 0.045, edge); }
    b.rod(c(BLACK), [0.03, 0.11, 3.56], [0.28, 0.36, 3.24], 0.008, 0.006, 6);
    b.box(c(BLACK), [0.29, 0.365, 3.23], [0.012, 0.02, 0.34], [0.78, 0.2, 0], 0.004);
    for (const z of [2.72, 2.12]) b.box(edge, add(onSkin([z, 0.94]).p, [0, 0.012, 0]), [0.05, 0.03, 0.09], 0.008);
  });
}
function skinned(b: AirBuilder) {
  b.loft(L.fuselage, { surf: 'fuselage', seg: 13, step: 0.3, cuts: [...OPEN], skip: (z, s) => z > OPEN[0] && z < OPEN[1] && s > 0 && s < 2, capF: {}, capR: {} });
  b.both(() => {
    b.loft(L.nacelle, { surf: 'nacelle', seg: 11, step: 0.3 });
    b.wing(L.wing, { surf: 'wing', seg: 11, step: 0.5 });
    b.wing(L.tailplane, { surf: 'tailplane', seg: 9, step: 0.5 });
    b.loft(L.tip, { surf: 'tip', seg: 7, step: 0.3, capR: {} });
    const plate = ([[-4.77, 0.82], [-5.29, 0.82], [-5.43, 0.52], [-5.23, -0.13], [-4.77, -0.13], [-4.67, 0.37]] as const).map(([z, y]): V3 => [1.57, y, z]);
    b.slab(plate, 0.06);
  });
  b.wing(L.fin, { surf: 'fin', axis: 1, seg: 11, step: 0.35 });
}
function markings(b: AirBuilder) {
  for (const s of [1, -1] as const) {
    b.mark(finFace(L.fin, 1.65, -7.95, s), 'star', 0.46);
    b.mark(bodySide(L.fuselage, -3.4, 0.15, s), 'n09', 0.4);
    b.mark(bodySide(L.fuselage, 1.35, -0.45, s), 'dataRu', 0.09);
    b.mark(bodySide(L.fuselage, -2.35, -0.4, s), 'zazem', 0.05);
  }
}

const PANEL = facing([0, 0.37, 2.3], 0.6, 0.4, 0.5);
function cockpit(b: AirBuilder, def: AirDef) {
  const { s, o } = PANEL, tone = '#7fe08a', metric = true, r = 0.04;
  const dials: [Dial, number, number, number][] = [
    [SU.slow(def.vne), -0.3, 0.135, r], [SU.horizon, -0.205, 0.135, r], [SU.climb, -0.11, 0.135, r], [SU.alt, -0.005, 0.135, r], [SU.course, 0.095, 0.135, r],
    [SU.fuel(1.5, 0.5), -0.765, 0.05, 0.03], [SU.hydraulics, -0.765, -0.025, 0.03], [SU.rpm, -0.765, -0.1, 0.03], [SU.clock, 0.03, -0.165, 0.026],
  ];
  for (const [d, x, y, q] of dials) gauge(b, s, x, y, q, d, null);
  const hover = { kind: 'hover' as const, tone, metric }, field = { kind: 'situation' as const, tone, metric, range: 4000 }, arms = { kind: 'stores' as const, tone, metric }, state = { kind: 'engine' as const, tone, metric };
  for (const [x, y, page] of [[-0.585, -0.02, hover], [-0.265, -0.01, state], [0.03, -0.01, field], [0.35, -0.035, arms], [0.635, -0.035, field]] as const) screen(b, s, x, y, 0.19, 0.19, page, null);
  combiner(b, [def.cockpit[0], def.cockpit[1] - 0.01, 2.92], 0.17, 0.16, false, 0.012);
  const lean = stick(0.15, 0.15), left = pedal(-0.2), right = pedal(0.2), pull = throttle(0.1, -0.3);
  b.cabin = {
    id: 'ka52', reach: 1.6, shape: { fuselage: L.fuselage, glass: L.fuselage, panel: { o, n: s(0, 0).n } }, dials: dials.map(([, x, y, q]) => ({ p: s(x, y).p, r: q })),
    moves: { stick: lean, stick2: lean, throttle: pull, throttle2: pull, pedal_l: left, pedal_r: right, pedal_l2: left, pedal_r2: right },
  };
}

export function buildKa52(def: AirDef): AirModel {
  const b = new AirBuilder(), r = rotorOf(def), [ex, ey, ez] = def.cockpit;
  skinned(b);
  markings(b);
  nose(b);
  b.outer(() => {
    tub(b, L.fuselage, OPEN[1], OPEN[0], 0, GREY, { floor: -0.84, ribs: 0 });
    const s = secAt(L.fuselage, OPEN[0] + 0.01);
    b.poly(Array.from({ length: 24 }, (_, i) => { const p = secPoint(s, ringAngle(s, (2 * i) / 23)); return [p[0] * 0.98, p[1] - 0.015, p[2]] as V3; }), [0, 0.4, 9], c(0x1f2324));
    canopy(b);
    b.box(c(BLACK), [0, 0.07, 3.06], [1.5, 0.06, 0.5], [0.12, 0, 0], 0.03);
    b.box(c(BLACK), [0, -0.18, 2.95], [1.5, 0.46, 0.06], [-0.3, 0, 0], 0.02);
    b.box(c(GREY), [0, -0.48, 2.45], [0.3, 0.5, 0.8], 0.03);
    b.both(() => {
      seat(b, [ex, -0.42, ez - 0.02], { modern: true, h: 0.95, lean: -0.12 });
      controls(b, [[ex, -0.74, ez + 0.24], [ex, -0.15, ez + 0.23]], [[ex + 0.27, -0.51, ez - 0.25], [ex + 0.27, -0.24, ez + 0.2]]);
    });
  });
  b.both(() => { engines(b); });
  gun(b, def);
  gear(b, def);
  stores(b, def);
  trim(b);
  mast(b, def);
  const look = { radius: r.radius, blades: r.blades, chord: r.chord, root: 0.98, colour: 0x232625, sweep: 0.42 }, up = r.coaxial!;
  mainRotor(b, { ...look, hub: r.hub, dir: 1 }, () => { hub(b, r.hub[1], 1, false); });
  mainRotor(b, { ...look, hub: [r.hub[0], r.hub[1] + up, r.hub[2]], dir: -1 }, () => { hub(b, r.hub[1] + up, -1, true); });
  b.into('cockpit', () => { cockpit(b, def); });
  const man = { outfit: 'alligator', lean: -0.12, stick: [0, -0.19, ez + 0.37] as V3, throttle: [0, -0.24, ez + 0.2] as V3, pedal: [0, -0.48, ez + 0.8] as V3 } as const;
  const sits = (side: 1 | -1, o: { tag: string; face: 'hale' | 'brandt'; seen: 'inside' | 'outside' }) => flyer({ ...man, ...o, eye: [side * ex, ey - 0.03, ez - 0.06], stick: [side * ex, man.stick[1], man.stick[2]], throttle: [side * ex + 0.27, man.throttle[1], man.throttle[2]], pedal: [side * ex + 0.14, man.pedal[1], man.pedal[2]] });
  return { ...b.build(), men: [sits(1, { tag: 'pilot', face: 'hale', seen: 'outside' }), sits(-1, { tag: 'weapons_officer', face: 'brandt', seen: 'outside' }), sits(-1, { tag: 'weapons_officer', face: 'brandt', seen: 'inside' })] };
}
