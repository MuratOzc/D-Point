import { flyer, holding, SEATED, sitter } from '../../../men/seats.ts';
import * as THREE from 'three';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { AH64_LINES as L } from '../../../../content/modern/nato/ah64d.ts';
import { body, secAt, secPoint } from '../../../../content/air/lines.ts';
import { add, AirBuilder, type AirModel, bodySide, cross, finFace, norm, ringAngle, type Style, sub } from '../../air/build.ts';
import { tub } from '../../air/cockpit.ts';
import { hands } from '../../air/moves.ts';
import { c, darken, controls, seat } from '../../air/details.ts';
import { NATO, type Dial } from '../../air/dials.ts';
import { facing, gauge, screen } from '../../air/panel.ts';
import { mainRotor, rotorOf, tailRotor } from '../../air/rotor.ts';
import { BLACK, DRAB, engines, gear, gun, head, mast, nose, stores, trim } from './ah64d-parts.ts';

type P2 = [z: number, y: number];
const GREY = 0x3b3f3e, EDGE = 0.36, OPEN = [1.15, 3.84] as const;

const table = (rows: readonly P2[]) => (z: number) => {
  for (let i = 0; i < rows.length - 1; i++) { const [a, p] = rows[i], [b, q] = rows[i + 1]; if (z >= b) return q + ((p - q) * Math.min(1, Math.max(0, (z - b) / (a - b)))); }
  return rows[rows.length - 1][1];
};
const roofY = table([[3.84, 0.35], [3.48, 0.69], [2.41, 1.03], [1.17, 1.12]]), roofX = table([[3.84, 0.41], [3.48, 0.35], [2.41, 0.28], [1.17, 0.29]]);
const sillAt = (z: number) => { const s = secAt(L.fuselage, z); return secPoint(s, ringAngle(s, EDGE)); };
function flank(z: number, y: number): V3 {
  const a = sillAt(z), top = roofY(z), u = Math.min(1, Math.max(0, (y - a[1]) / Math.max(0.02, top - a[1])));
  return [a[0] + (roofX(z) - a[0]) * u + 0.06 * Math.sin(Math.PI * u), a[1] + (top - a[1]) * u, z];
}
function flankNormal(z: number, y: number): V3 {
  const p = flank(z, y), dz = sub(flank(z - 0.03, y), p), dy = sub(flank(z, y - 0.03), p), n = norm(cross(dz, dy));
  return n[0] < 0 ? [-n[0], -n[1], -n[2]] : n;
}
const WINDOWS: P2[][] = [
  [[3.79, 0.06], [3.79, 0.31], [3.47, 0.64], [2.47, 0.96], [2.47, 0.44], [3.5, 0.06]],
  [[2.33, 0.99], [1.24, 1.07], [1.24, 0.93], [1.58, 0.4], [1.76, 0.31], [2.33, 0.25]],
];
const PANES: [z0: number, z1: number][] = [[3.79, 3.51], [3.43, 2.49], [2.33, 1.3]];

const dense = (poly: P2[], step = 0.16): P2[] => poly.flatMap((p, i) => {
  const q = poly[(i + 1) % poly.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / step));
  return Array.from({ length: n }, (_, k): P2 => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]);
});
function sheet(b: AirBuilder, outline: P2[], holes: P2[][], st: Style, out = 0): void {
  const v = (p: P2[]) => p.map(([z, y]) => new THREE.Vector2(z, y)), all = [...outline, ...holes.flat()];
  for (const t of THREE.ShapeUtils.triangulateShape(v(outline), holes.map(v))) {
    const q = t.map((i) => { const [z, y] = all[i]; return add(flank(z, y), flankNormal(z, y), out); });
    b.poly(q, add(q[0], [5, 1.4, 0]), st);
  }
}
function frame(b: AirBuilder, pts: V3[], normals: V3[], w: number, st: Style) {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n], along = norm(sub(q, p)), at = (e: V3, nn: V3) => { const s = norm(cross(along, nn)); return [[1, 0.012], [-1, 0.012], [-1, -0.02], [1, -0.02]].map(([k, o]) => add(add(e, s, (k * w) / 2), nn, o)); };
    b.sweep([at(add(p, along, -w * 0.3), normals[i]), at(add(q, along, w * 0.3), normals[(i + 1) % n])], st, false);
  }
}
function canopy(b: AirBuilder, glazed: boolean): void {
  const line = Array.from({ length: 28 }, (_, i): P2 => { const z = OPEN[1] + ((OPEN[0] - OPEN[1]) * i) / 27; return [z, sillAt(z)[1]]; });
  const top = ([[1.15, 0], [1.8, 0], [2.41, 0], [3, 0], [3.48, 0], [3.66, 0], [3.84, 0]] as P2[]).map(([z]): P2 => [z, roofY(z)]);
  const st: Style = {}, edge = c(DRAB);
  b.both(() => {
    b.on('fuselage', 'body', () => { sheet(b, [...line, ...top], WINDOWS.map((w) => dense(w)), st); });
    for (const w of WINDOWS) {
      const d = dense(w);
      if (glazed) sheet(b, d, [], { mat: 'clear' });
      frame(b, d.map(([z, y]) => flank(z, y)), d.map(([z, y]) => flankNormal(z, y)), 0.05, edge);
    }
    for (let i = 0; i < top.length - 1; i++) {
      const [p, q] = [top[i], top[i + 1]], x0 = roofX(p[0]), x1 = roofX(q[0]);
      b.poly([[x0, p[1], p[0]], [x1, q[1], q[0]], [x1 - 0.045, q[1] + 0.004, q[0]], [x0 - 0.045, p[1] + 0.004, p[0]]], [0, 9, p[0] + 3], st);
    }
  });
  const cross0 = (z0: number, z1: number) => { const a = roofX(z0), d = roofX(z1); b.poly([[a, roofY(z0), z0], [-a, roofY(z0), z0], [-d, roofY(z1), z1], [d, roofY(z1), z1]], [0, 9, z0 + 6], st); };
  cross0(3.84, 3.79);
  cross0(3.51, 3.43);
  cross0(2.49, 2.33);
  cross0(1.3, 1.15);
  for (const [a, d] of PANES) {
    const q = ([[1, a], [-1, a], [-1, d], [1, d]] as const).map(([s, z]): V3 => [s * (roofX(z) - 0.045), roofY(z) + 0.004, z]), n = norm(cross(sub(q[2]!, q[0]!), sub(q[3]!, q[1]!))), up: V3 = n[1] < 0 ? [-n[0], -n[1], -n[2]] : n;
    if (glazed) b.poly(q, add(q[0]!, up, 5), { mat: 'clear' });
    frame(b, q, [up, up, up, up], 0.045, edge);
  }
}

function skinned(b: AirBuilder): void {
  const inside = (z: number, s: number): boolean => z > OPEN[0] && z < OPEN[1] && s > EDGE && s < 2 - EDGE;
  b.loft(L.fuselage, { surf: 'fuselage', seg: 13, step: 0.26, cuts: [...OPEN], sCuts: [EDGE, 2 - EDGE], skip: inside, capR: {} });
  const s = secAt(L.fuselage, OPEN[0]);
  b.poly(Array.from({ length: 25 }, (_, i) => secPoint(s, ringAngle(s, EDGE + ((2 - 2 * EDGE) * i) / 24))), [0, 0.5, 9], {});
  b.both(() => {
    b.loft(L.bay, { surf: 'bay', seg: 10, step: 0.3, capF: {}, capR: {}, skip: (z, k) => { const q = secAt(L.bay, z), [x, y] = secPoint(q, ringAngle(q, k)), hull = secAt(L.fuselage, z), dy = y - hull.y, [e, h] = dy > 0 ? [hull.n, hull.t] : [hull.m, hull.b]; return z < 4.1 && Math.abs(dy) < h && Math.abs(x) < hull.w * (1 - (Math.abs(dy) / h) ** e) ** (1 / e) - 0.06; } });
    b.loft(L.nacelle, { surf: 'nacelle', seg: 10, step: 0.3 });
    b.wing(L.wing, { surf: 'wing', seg: 11, step: 0.5 });
    b.wing(L.tailplane, { surf: 'tailplane', seg: 9, step: 0.5 });
    b.wing(L.fin, { surf: 'fin', axis: 1, seg: 11, step: 0.4 });
  });
  b.loft(L.spine, { surf: 'spine', seg: 9, step: 0.3, capF: {} });
}
function markings(b: AirBuilder) {
  for (const s of [1, -1] as const) {
    b.mark(bodySide(L.fuselage, 1.95, -0.05, s), 'rescue', 0.09);
    b.mark(bodySide(L.fuselage, -5.5, -0.72, s), 'army', 0.17);
    b.mark(finFace(L.fin, 0.55, -8.78, s), 'army99', 0.13);
  }
}

const GLASS = body([3.84, 3.48, 3, 2.41, 1.8, 1.17].map((z) => { const e = sillAt(z); return [z, e[1], e[0], roofY(z) - e[1], 0.05, 2.6, 2.6]; }));
function cockpit(b: AirBuilder, def: AirDef): void {
  const { s, o } = facing(def.cockpit, 0.56, 0.41, 0.5), tone = '#7fe08a';
  const dials: [Dial, number, number, number][] = [
    [NATO.clock, -0.272, 0.072, 0.026], [NATO.horizon, 0.352, -0.108, 0.036], [NATO.slow(def.vne), 0.27, -0.118, 0.03], [NATO.alt, 0.352, 0.004, 0.03],
  ];
  for (const [d, x, y, r] of dials) gauge(b, s, x, y, r, d, null);
  screen(b, s, -0.112, 0.016, 0.15, 0.15, { kind: 'hover', tone, metric: false }, null);
  screen(b, s, 0.112, 0.016, 0.15, 0.15, { kind: 'situation', tone, metric: true, range: 4000 }, null);
  screen(b, s, 0.076, 0.156, 0.1, 0.052, { kind: 'steer', tone, metric: false }, null);
  b.cabin = {
    id: 'ah64d', shape: { fuselage: L.fuselage, glass: GLASS, panel: { o, n: s(0, 0).n } }, dials: dials.map(([, x, y, r]) => ({ p: s(x, y).p, r })), reach: 2,
    moves: hands(0.16, 0.16, [0.1, -0.3], 0.22),
  };
}

export function buildAh64(def: AirDef): AirModel {
  const b = new AirBuilder(), r = rotorOf(def);
  skinned(b);
  markings(b);
  nose(b);
  b.outer(() => {
    tub(b, L.fuselage, OPEN[1], OPEN[0], EDGE, GREY, { floor: -0.62 });
    canopy(b, true);
    seat(b, [0, -0.09, 1.72], { modern: true, h: 0.9, lean: -0.12 });
    seat(b, [0, -0.40, 3.03], { modern: true, h: 0.9, lean: -0.08 });
    controls(b, [[0, -0.39, 1.985], [0, 0.21, 1.978]], [[0.345, -0.2, 1.42], [0.345, 0.1, 1.945]]);
    b.box(c(BLACK), [0, 0.42, 2.3], [0.72, 0.62, 0.12], [-0.12, 0, 0], 0.03);
    b.box(c(BLACK), [0, 0.12, 3.62], [0.62, 0.42, 0.14], [-0.3, 0, 0], 0.03);
  });
  b.both(() => { engines(b); });
  gun(b, def);
  gear(b, def);
  stores(b, def);
  trim(b);
  mast(b, def);
  mainRotor(b, { hub: r.hub, radius: r.radius, blades: r.blades, chord: r.chord, root: 0.95, dir: 1, colour: 0x24261f, sweep: 0.28 }, () => { head(b, def); });
  tailRotor(b, { hub: r.tail!.hub, radius: r.tail!.radius, chord: r.tail!.chord, angle: (55 * Math.PI) / 180, gap: 0.15, colour: 0x26282a, hubStyle: c(darken(0x5c5f58, 0.9), 0.5) });
  b.into('cockpit', () => { cockpit(b, def); });
  const front = { tag: 'co_pilot_gunner', face: 'brandt', outfit: 'apache', eye: [0, 0.52, 3.0] as V3, lean: -0.08, ...holding(0.26, 0.4), feet: SEATED } as const;
  return {
    ...b.build(),
    men: [sitter({ ...front, seen: 'inside' }), sitter({ ...front, seen: 'outside' }), flyer({ tag: 'pilot', face: 'hale', outfit: 'apache', seen: 'outside', eye: [0, def.cockpit[1] - 0.03, def.cockpit[2] - 0.08], lean: -0.12, stick: [0, 0.16, 1.98], throttle: [0.345, 0.09, 1.945], pedal: [0.185, -0.165, 2.385] })],
  };
}
