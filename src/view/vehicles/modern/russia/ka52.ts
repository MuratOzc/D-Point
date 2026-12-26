import * as THREE from 'three';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import type { VehicleState } from '../../../../core/types/state.ts';
import { KA52_LINES as L } from '../../../../content/modern/russia/ka52.ts';
import { type Sec, secAt, secPoint } from '../../../../content/air/lines.ts';
import { flyer } from '../../../men/seats.ts';
import { add, AirBuilder, type AirModel, bodyNormal, bodySide, cross, finFace, norm, ringAngle, type Style, sub } from '../../air/build.ts';
import { combiner, tub } from '../../air/cockpit.ts';
import { c, controls, HOT, light, pitot, pod, pylon, seat, wheel } from '../../air/details.ts';
import { type Dial, SU } from '../../air/dials.ts';
import { facing, gauge, screen } from '../../air/panel.ts';
import { aimed, mainRotor, rotorOf, type Turret } from '../../air/rotor.ts';

type P2 = [z: number, q: number];
const GREY = 0x2b2e2f, PAINT = 0x3a3f3b, BLACK = 0x1a1c1b, TAU = Math.PI * 2, OPEN = [1.7, 3.72] as const;

function turnAt(z: number, axis: 0 | 1, v: number) {
  const s = secAt(L.fuselage, z);
  let lo = 0, hi = 1;
  for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2, p = secPoint(s, ringAngle(s, m))[axis]; if (axis ? p < v : p > v) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
const high = (z: number, y: number): P2 => [z, turnAt(z, 1, y)], wide = (z: number, x: number): P2 => [z, turnAt(z, 0, x)];
export const PANES: P2[][] = [
  [wide(3.62, 0.055), wide(3.54, 0.56), wide(3.06, 0.5), wide(3.04, 0.055)],
  [high(3.5, 0.02), high(3.04, 0.47), high(2.98, 0.47), high(2.98, 0.02)],
  [high(2.9, 0.03), wide(2.9, 0.17), wide(1.93, 0.17), high(1.88, 0.5), high(2.18, 0.05)],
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
    b.rod(c(BLACK), [0.03, 0.2, 3.66], [0.3, 0.44, 3.26], 0.008, 0.006, 6);
    b.box(c(BLACK), [0.31, 0.445, 3.25], [0.012, 0.02, 0.34], [0.72, 0.2, 0], 0.004);
    for (const z of [2.72, 2.12]) b.box(edge, add(onSkin([z, 0.94]).p, [0, 0.012, 0]), [0.05, 0.03, 0.09], 0.008);
  });
}
function skinned(b: AirBuilder) {
  b.loft(L.fuselage, { surf: 'fuselage', seg: 13, step: 0.3, cuts: [...OPEN], skip: (z, s) => z > OPEN[0] && z < OPEN[1] && s > 0 && s < 2, capF: {}, capR: {} });
  b.both(() => {
    b.loft(L.nacelle, { surf: 'nacelle', seg: 11, step: 0.3 });
    b.wing(L.wing, { surf: 'wing', seg: 11, step: 0.5 });
    b.wing(L.tailplane, { surf: 'tailplane', seg: 9, step: 0.5 });
    b.loft(L.tip, { surf: 'tip', seg: 7, step: 0.3 });
    const plate = ([[-4.72, 0.75], [-5.27, 0.75], [-5.43, 0.58], [-5.4, 0.4], [-5.2, -0.2], [-4.74, -0.2], [-4.61, 0.42]] as const).map(([z, y]): V3 => [1.55, y, z]);
    b.slab(plate, 0.05);
  });
  b.wing(L.fin, { surf: 'fin', axis: 1, seg: 11, step: 0.35 });
}
function nose(b: AirBuilder): void {
  const at: V3 = [0, -1.05, 4.34], st = c(0x55605c), look: Turret = (m) => [m.s.turretYaw, m.s.gunPitch];
  b.cyl(c(PAINT), [0, -0.9, 4.34], 0.27, 0.25, 0.14, [Math.PI / 2, 0, 0], 26);
  b.own(aimed(look, 'yaw'), at, [0, 1, 0], () => { b.both(() => { b.cyl(st, add(at, [0.235, 0.02, 0]), 0.2, 0.17, 0.09, [0, Math.PI / 2, 0], 24); }); b.cyl(st, add(at, [0, 0.1, 0]), 0.26, 0.26, 0.09, [Math.PI / 2, 0, 0], 26); });
  b.own(aimed(look), at, [0, 1, 0], () => {
    b.prim(new THREE.CylinderGeometry(0.225, 0.225, 0.4, 30).rotateZ(Math.PI / 2), st, at);
    b.box(st, add(at, [0, 0, 0.13]), [0.39, 0.33, 0.19], 0.05);
    b.disc(c(0x26302f), add(at, [0.085, 0.03, 0.228]), 0.092);
    b.disc(c(0x0c1418, 0), add(at, [0.085, 0.03, 0.231]), 0.078);
    for (const [y, r] of [[0.075, 0.05], [-0.055, 0.04]] as const) { b.disc(c(0x26302f), add(at, [-0.1, y, 0.228]), r + 0.012); b.disc(c(0x0c1418, 0), add(at, [-0.1, y, 0.231]), r); }
  });
  for (const s of [1, -1]) { const p: V3 = [s * 0.7, -0.36, 4.02]; b.cyl(c(0x202322), p, 0.065, 0.065, 0.05, [0, s * 1.25, 0], 18); b.disc(c(0x0c1418, 0), add(p, [s * 0.026, 0, 0.009]), 0.045, [0, s * 1.25, 0], 16); }
  pitot(b, [0.66, -0.15, 4.05], 4.6, 0.012);
  pitot(b, [-0.66, -0.15, 4.05], 4.6, 0.012);
}
function gun(b: AirBuilder, def: AirDef) {
  const chin = rotorOf(def).chin!, foot = chin.foot as V3, tip = def.weapons[0].muzzles[0], far = tip[2] - foot[2], dark = c(0x2a2c2b, 0.5), steel: Style = { mat: 'steel' }, x = foot[0], y = foot[1];
  b.box(c(PAINT), [-0.96, -0.6, 0.35], [0.24, 0.46, 1.5], 0.05);
  b.box(c(BLACK), [-1.0, -0.36, 0.2], [0.26, 0.05, 1.1], 0.015);
  b.tube(c(0x23251f), [[-0.9, -0.42, -0.35], [-1.06, -0.4, -0.2], [-1.12, -0.5, 0]], 0.06, 8);
  b.own(aimed((m) => [m.s.turretYaw, m.s.gunPitch]), foot, [0, 1, 0], () => {
    b.box(dark, [x, y, 0.42], [0.17, 0.22, 0.94], 0.025);
    b.box(dark, [x, y + 0.12, 0.3], [0.11, 0.08, 0.5], 0.02);
    b.box(c(PAINT), [x - 0.02, y - 0.13, 0.5], [0.22, 0.05, 1.05], 0.02);
    b.cyl(dark, [x, y, 1.02], 0.075, 0.05, 0.28, 16);
    b.rod(dark, [x, y, 1.1], [x, y, foot[2] + far - 0.16], 0.036, 0.028, 14);
    for (const z of [1.35, 1.75, 2.15, 2.5]) b.cyl(dark, [x, y, z], 0.042, 0.042, 0.03, 14);
    b.lathe(steel, [[0.03, -0.2], [0.05, -0.18], [0.05, -0.08], [0.036, -0.075], [0.036, -0.055], [0.052, -0.05], [0.052, 0.01], [0.022, 0.012]], [x, y, tip[2]], [0, 0, 0], 16);
    b.disc({ mat: 'dark' }, [x, y, tip[2] + 0.013], 0.022, [0, 0, 0], 10);
    b.rod(steel, [x + 0.05, y - 0.05, 1.0], [x + 0.03, y - 0.03, 1.7], 0.016);
  });
}
function engines(b: AirBuilder): void {
  const n = secAt(L.nacelle, 1.02), x = n.x, y = n.y;
  b.poly(Array.from({ length: 30 }, (_, i) => secPoint(n, (i / 30) * TAU)), [x, y, 9], c(PAINT));
  b.lathe(c(0x232525), [[0.2, -0.1], [0.27, 0.0], [0.335, 0.015], [0.36, -0.01]], [x, y, 1.03], [0, 0, 0], 28);
  b.disc({ mat: 'dark' }, [x, y, 1.025], 0.33, [0, 0, 0], 28);
  b.lathe(c(0x2b2f2d), [[0.12, -0.1], [0.22, -0.02], [0.262, 0.1], [0.25, 0.2], [0.19, 0.3], [0.09, 0.355], [0, 0.365]], [x, y, 1.03], [0, 0, 0], 28);
  for (const a of [0.5, 2.6, 4.7]) b.rod(c(0x3a3f3b), [x + Math.cos(a) * 0.2, y + Math.sin(a) * 0.2, 1.1], [x + Math.cos(a) * 0.35, y + Math.sin(a) * 0.35, 1.04], 0.02);
  const out: V3 = [0.8, 0.02, -0.6], a: V3 = [1.12, 0.52, -0.92], e = add(a, out, 0.42), turn: V3 = [0, Math.atan2(out[0], out[2]), 0];
  b.cyl(c(0x3d3a35, HOT.metal), add(a, out, 0.2), 0.27, 0.25, 0.44, turn, 26);
  b.lathe(c(0x4a4640, HOT.metal), [[0.215, -0.16], [0.235, 0], [0.262, 0.005], [0.262, -0.05]], e, turn, 26);
  b.disc(c(0x0b0b0b, HOT.soot), add(e, out, -0.09), 0.235, turn, 26);
  b.sphere(c(0x5a5349, HOT.metal), add(e, out, -0.12), 0.1, [1, 1, 1], 12);
  for (const z of [0.55, 0.1]) b.box(c(BLACK), [x, 1.035, z], [0.3, 0.012, 0.18], 0.004);
  for (let i = 0; i < 4; i++) b.box(c(BLACK), [x + 0.415, 0.62 - i * 0.07, -0.35], [0.014, 0.03, 0.34], 0.004);
}
function gear(b: AirBuilder, def: AirDef) {
  const [main, front] = rotorOf(def).wheels, R = 0.37, axle: V3 = [main[0], main[1] + R, main[2]], arm = c(0x4c5450), bright = c(0xc9cdcb, 0.5), leg: V3 = [axle[0] - 0.2, axle[1], axle[2]];
  b.both(() => {
    b.box(c(0x141615), [0.89, -0.45, -0.85], [0.12, 0.62, 0.52], 0.03);
    b.rod(arm, [0.9, -0.2, -0.72], [1.06, -0.78, -0.86], 0.07, 0.065, 12);
    b.rod(bright, [1.06, -0.76, -0.86], add(leg, [0, 0.12, 0.12]), 0.045, 0.045, 12);
    b.rod(arm, [0.86, -0.86, -0.4], leg, 0.055, 0.06, 12);
    b.rod(arm, [0.86, -0.8, -1.25], add(leg, [0, 0.16, 0.05]), 0.035, 0.035, 10);
    b.rod({ mat: 'steel' }, leg, axle, 0.05);
    wheel(b, axle, R, 0.25);
    b.slab([[0.98, -0.3, -1.14], [1.05, -0.3, -0.5], [1.18, -0.62, -0.56], [1.16, -0.62, -1.1]], 0.014, c(PAINT));
  });
  const f: V3 = [0, front[1] + 0.2, front[2]];
  b.rod(arm, [0, -0.9, f[2] + 0.12], [0, f[1] + 0.22, f[2] + 0.06], 0.06, 0.055, 12);
  b.rod(bright, [0, f[1] + 0.24, f[2] + 0.06], [0, f[1] + 0.02, f[2]], 0.038, 0.038, 12);
  b.rod({ mat: 'steel' }, [0.2, f[1], f[2]], [-0.2, f[1], f[2]], 0.028);
  for (const s of [1, -1]) wheel(b, [s * 0.145, f[1], f[2]], 0.2, 0.11);
  b.sphere({ mat: 'glow', color: 0x8f938c }, [0, f[1] + 0.34, f[2] + 0.13], 0.055, [1, 1, 0.5], 12);
}
function stores(b: AirBuilder, def: AirDef) {
  const tube = def.weapons[1].muzzles, s8 = def.weapons[2].muzzles[0], x = (tube[0][0] + tube[4][0]) / 2, mid = (tube[0][1] + tube[2][1]) / 2, z0 = -1.25, z1 = 1.45;
  b.both((side) => {
    const own = side > 0 ? 0 : 1;
    pylon(b, s8[0], 0.1, -0.8, 0.04, -0.2, 0.13);
    pod(b, [s8[0], s8[1], 0], 0.26, 1.7, 19, 0x4b524c);
    pylon(b, x, 0.06, -0.7, 0.06, -0.2, 0.13);
    b.box(c(0x33383a), [x, -0.235, 0.05], [0.14, 0.12, 1.3], 0.02);
    b.box(c(0x33383a), [x, mid, 0.05], [0.05, 0.46, 1.5], 0.01);
    for (const z of [-0.65, 0.75]) b.box(c(0x2b2f31), [x, mid, z], [0.44, 0.46, 0.06], 0.02);
    for (let k = 0; k < 4; k++) {
      const m = tube[k * 2], p: V3 = [m[0], m[1], 0];
      b.store(1, k * 2 + own, () => {
        b.lathe({ mat: 'decal' }, [[0.075, z0], [0.088, z0 + 0.03], [0.088, z0 + 0.14], [0.078, z0 + 0.16], [0.078, z1 - 0.16], [0.088, z1 - 0.14], [0.088, z1 - 0.02], [0.08, z1]], p, [0, 0, 0], 16, [0x2a2d2b, 0x3b413c, 0x2a2d2b, 0x4b524c, 0x2a2d2b, 0x3b413c, 0x2a2d2b].map((color) => ({ color })));
        b.disc(c(0x6f6a55), [p[0], p[1], z1 - 0.012], 0.082, [0, 0, 0], 16);
        b.disc(c(0x232625), [p[0], p[1], z0 + 0.01], 0.076, [0, Math.PI, 0], 16);
      });
    }
    light(b, [3.62, 0.1, 0.05], b.mirrored ? 0x30e060 : 0xff3020, 0.03);
    b.rod(c(0x2f3433), [3.55, 0.2, 0.1], [3.72, 0.36, 0.2], 0.014);
    b.sphere(c(0x2b2f2e), [3.73, 0.37, 0.2], 0.055, [1, 0.7, 1], 12);
    b.box(c(0x2b2f2e), [3.46, -0.12, -0.2], [0.13, 0.1, 0.4], 0.03);
  });
}
function hub(b: AirBuilder, y: number, dir: 1 | -1, top: boolean): void {
  const steel = c(0x6c7060, 0.5), olive = c(0x575a42), dark = c(0x2c2e2b), up: V3 = [-Math.PI / 2, 0, 0];
  b.lathe(olive, [[0.13, -0.2], [0.21, -0.14], [0.23, 0], [0.21, 0.12], [0.13, 0.17]], [0, y, 0], up, 24);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.42, d: V3 = [Math.cos(a), 0, -Math.sin(a)], t: V3 = [Math.sin(a) * dir, 0, Math.cos(a) * dir], at = (r: number, s: number, h: number): V3 => [d[0] * r + t[0] * s, y + h, d[2] * r + t[2] * s];
    const quad = (r: number, w: number, h: number): V3[] => [at(r, w, h), at(r, -w, h), at(r, -w, -h), at(r, w, -h)];
    b.sweep([quad(0.16, 0.1, 0.09), quad(0.36, 0.085, 0.08), quad(0.44, 0.065, 0.055), quad(0.86, 0.075, 0.05), quad(1.02, 0.11, 0.04)], olive);
    b.rod(steel, at(0.4, 0.13, 0), at(0.4, -0.13, 0), 0.06, 0.06, 12);
    for (const s of [0.075, -0.075]) b.rod(steel, at(0.96, s, -0.055), at(0.96, s, 0.055), 0.026, 0.026, 8);
    for (let k = 0; k < 3; k++) b.disc(dark, at(0.55 + k * 0.12, 0, 0.0545 - k * 0.0012), 0.022, [-Math.PI / 2, 0, 0], 8);
    b.box(olive, at(0.47, 0.17, -0.02), [0.09, 0.05, 0.09], [0, a, 0], 0.015);
    b.rod(steel, at(0.47, 0.18, -0.02), at(0.3, 0.13, -0.4), 0.017);
  }
  b.lathe(steel, [[0.12, -0.05], [0.33, -0.035], [0.33, 0.03], [0.12, 0.05]], [0, y - 0.42, 0], up, 28);
  if (!top) return;
  b.lathe(olive, [[0.12, 0.17], [0.12, 0.27], [0.3, 0.29], [0.3, 0.325], [0.08, 0.35], [0, 0.35]], [0, y, 0], up, 24);
  for (const a of [0.2, 2.3, 4.4]) b.rod(steel, [Math.cos(a) * 0.27, y + 0.3, Math.sin(a) * 0.27], [Math.cos(a) * 0.3, y - 0.36, Math.sin(a) * 0.3], 0.015);
}
function mast(b: AirBuilder, def: AirDef): void {
  const r = rotorOf(def), y = r.hub[1], y2 = y + r.coaxial!, steel = c(0x7a7c70, 0.5), olive = c(0x575a42), up: V3 = [-Math.PI / 2, 0, 0];
  b.lathe(olive, [[0.42, -0.72], [0.34, -0.62], [0.24, -0.58], [0.2, -0.44]], [0, y, 0], up, 26);
  b.cyl(steel, [0, y - 0.35, 0], 0.13, 0.13, 0.5, up, 20);
  b.lathe(steel, [[0.1, 0.16], [0.13, 0.2], [0.13, 0.42], [0.18, 0.44], [0.18, 0.66], [0.13, 0.68], [0.13, 0.86], [0.095, 0.9], [0.095, r.coaxial! - 0.12]], [0, y, 0], up, 22);
  for (const a of [0.9, 3, 5.1]) { b.rod(olive, [Math.cos(a) * 0.32, y - 0.36, Math.sin(a) * 0.32], [Math.cos(a) * 0.2, y - 0.62, Math.sin(a) * 0.2], 0.022); b.rod(steel, [Math.cos(a) * 0.17, y + 0.55, Math.sin(a) * 0.17], [Math.cos(a) * 0.3, y2 - 0.42, Math.sin(a) * 0.3], 0.016); }
}
function trim(b: AirBuilder) {
  const olive = c(PAINT);
  b.slab([[0, 0.7, -4.2], [0, 0.7, -4.45], [0, 1.05, -4.62], [0, 1.05, -4.42]], 0.03, olive);
  b.slab([[0, -0.83, 0.9], [0, -0.83, 0.7], [0, -1.12, 0.6], [0, -1.12, 0.72]], 0.025, c(BLACK));
  b.slab([[0, -0.35, -5.2], [0, -0.25, -5.75], [0, -0.42, -5.6], [0, -0.46, -5.3]], 0.03, olive);
  b.box(olive, [0, -0.98, -0.2], [1.1, 0.12, 1.7], 0.03);
  b.lathe(c(0x2b2f2e), [[0.1, -0.16], [0.13, -0.1], [0.13, 0.12], [0.1, 0.17]], [0, 1.09, -1.5], [-Math.PI / 2, 0, 0], 20);
  light(b, [0, 0.62, -8.46], 0xf4f0e0, 0.028);
  b.box(olive, [0, 1.35, -8.33], [0.03, 0.6, 0.12], 0.006);
  b.both(() => {
    b.cyl(c(0x33393a), [0.55, -1.08, 0.55], 0.12, 0.12, 0.2, [Math.PI / 2, 0, 0], 20);
    b.sphere(c(0x0c1418, 0), [0.55, -1.18, 0.55], 0.105, [1, 0.8, 1], 14);
    b.box(c(0x2b2f2e), [0.62, 0.3, -2.7], [0.2, 0.26, 0.62], 0.02);
    for (let i = 0; i < 8; i++) for (let k = 0; k < 3; k++) b.box(c(0x111312), [0.722, 0.38 - k * 0.08, -2.46 - i * 0.068], [0.006, 0.055, 0.048], 0.002);
    b.rod(olive, [0.92, -0.55, 2.5], [0.98, -0.72, 2.5], 0.012);
    b.rod(olive, [0.92, -0.55, 2.3], [0.98, -0.72, 2.3], 0.012);
    b.rod(olive, [0.98, -0.72, 2.52], [0.98, -0.72, 2.28], 0.014);
  });
}
function markings(b: AirBuilder) {
  for (const s of [1, -1] as const) {
    b.mark(finFace(L.fin, 1.65, -7.95, s), 'star', 0.46);
    b.mark(bodySide(L.fuselage, -3.4, 0.15, s), 'n09', 0.4);
    b.mark(bodySide(L.fuselage, 1.35, -0.45, s), 'dataRu', 0.09);
    b.mark(bodySide(L.fuselage, -2.35, -0.4, s), 'zazem', 0.05);
  }
}

const PANEL = facing([0, 0.43, 2.3], 0.6, 0.4, 0.5);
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
  const lean = (v: VehicleState): V3 => [-v.stick.x * 0.15, 0, v.stick.z * 0.15], left = (v: VehicleState): V3 => [-v.stick.y * 0.2, 0, 0], right = (v: VehicleState): V3 => [v.stick.y * 0.2, 0, 0], pull = (v: VehicleState): V3 => [0.1 - Math.min(1.1, v.throttle) * 0.3, 0, 0];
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
    tub(b, L.fuselage, OPEN[1], OPEN[0], 0, GREY, { floor: -0.78, ribs: 0 });
    const s = secAt(L.fuselage, OPEN[0] + 0.01);
    b.poly(Array.from({ length: 24 }, (_, i) => { const p = secPoint(s, ringAngle(s, (2 * i) / 23)); return [p[0] * 0.98, p[1] - 0.015, p[2]] as V3; }), [0, 0.4, 9], c(0x1f2324));
    canopy(b);
    b.box(c(BLACK), [0, 0.13, 3.06], [1.5, 0.06, 0.5], [0.12, 0, 0], 0.03);
    b.box(c(BLACK), [0, -0.12, 2.95], [1.5, 0.46, 0.06], [-0.3, 0, 0], 0.02);
    b.box(c(GREY), [0, -0.42, 2.45], [0.3, 0.5, 0.8], 0.03);
    b.both(() => {
      seat(b, [ex, -0.36, ez - 0.02], { modern: true, h: 0.95, lean: -0.12 });
      controls(b, [[ex, -0.68, ez + 0.24], [ex, -0.09, ez + 0.23]], [[ex + 0.27, -0.45, ez - 0.25], [ex + 0.27, -0.18, ez + 0.2]]);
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
  const man = { outfit: 'alligator', lean: -0.12, stick: [0, -0.13, ez + 0.37] as V3, throttle: [0, -0.18, ez + 0.2] as V3, pedal: [0, -0.42, ez + 0.8] as V3 } as const;
  const sits = (side: 1 | -1, o: { tag: string; face: 'hale' | 'brandt'; seen: 'inside' | 'outside' }) => flyer({ ...man, ...o, eye: [side * ex, ey - 0.03, ez - 0.06], stick: [side * ex, man.stick[1], man.stick[2]], throttle: [side * ex + 0.27, man.throttle[1], man.throttle[2]], pedal: [side * ex + 0.14, man.pedal[1], man.pedal[2]] });
  return { ...b.build(), men: [sits(1, { tag: 'pilot', face: 'hale', seen: 'outside' }), sits(-1, { tag: 'weapons_officer', face: 'brandt', seen: 'outside' }), sits(-1, { tag: 'weapons_officer', face: 'brandt', seen: 'inside' })] };
}
