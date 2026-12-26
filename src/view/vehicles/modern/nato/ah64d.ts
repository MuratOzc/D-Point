import { flyer, holding, SEATED, sitter } from '../../../men/seats.ts';
import * as THREE from 'three';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { AH64_LINES as L } from '../../../../content/modern/nato/ah64d.ts';
import { body, secAt, secPoint } from '../../../../content/air/lines.ts';
import { add, AirBuilder, type AirModel, bodySide, cross, finFace, mix, norm, ringAngle, type Style, sub } from '../../air/build.ts';
import { hands, tub } from '../../air/cockpit.ts';
import { c, darken, HOT, light, pod, pylon, controls, seat, wheel } from '../../air/details.ts';
import { NATO, type Dial } from '../../air/dials.ts';
import { facing, gauge, screen } from '../../air/panel.ts';
import { aimed, mainRotor, rotorOf, tailRotor, type Turret } from '../../air/rotor.ts';

type P2 = [z: number, y: number];
const GREY = 0x3b3f3e, DRAB = 0x43473a, BLACK = 0x1d1f1d, TAU = Math.PI * 2, EDGE = 0.36, OPEN = [1.15, 3.84] as const;

const table = (rows: readonly P2[]) => (z: number) => {
  for (let i = 0; i < rows.length - 1; i++) { const [a, p] = rows[i], [b, q] = rows[i + 1]; if (z >= b) return q + ((p - q) * Math.min(1, Math.max(0, (z - b) / (a - b)))); }
  return rows[rows.length - 1][1];
};
const roofY = table([[3.84, 0.35], [3.48, 0.69], [2.41, 1.03], [1.17, 1.13]]), roofX = table([[3.84, 0.41], [3.48, 0.35], [2.41, 0.28], [1.17, 0.29]]);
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
    b.loft(L.bay, { surf: 'bay', seg: 10, step: 0.3, capF: {}, skip: (z, k) => { const q = secAt(L.bay, z), [x, y] = secPoint(q, ringAngle(q, k)), hull = secAt(L.fuselage, z), dy = y - hull.y, [e, h] = dy > 0 ? [hull.n, hull.t] : [hull.m, hull.b]; return z < 4 && Math.abs(dy) < h && Math.abs(x) < hull.w * (1 - (Math.abs(dy) / h) ** e) ** (1 / e) - 0.06; } });
    b.loft(L.nacelle, { surf: 'nacelle', seg: 10, step: 0.3 });
    b.wing(L.wing, { surf: 'wing', seg: 11, step: 0.5 });
    b.wing(L.tailplane, { surf: 'tailplane', seg: 9, step: 0.5 });
    b.wing(L.fin, { surf: 'fin', axis: 1, seg: 11, step: 0.4 });
  });
  b.loft(L.spine, { surf: 'spine', seg: 9, step: 0.3, capF: {} });
}
function nose(b: AirBuilder): void {
  const at: V3 = [0, -0.16, 4.84], st = c(DRAB);
  b.loft(body([[4.9, 0.12, 0.2, 0.16, 0.1, 3], [4.78, 0.12, 0.26, 0.2, 0.14, 3.4], [4.42, 0.1, 0.33, 0.24, 0.2, 3]]), { seg: 8, capF: {} });
  b.poly(Array.from({ length: 30 }, (_, i) => secPoint(secAt(L.fuselage, 4.56), (i / 30) * TAU)), [0, 0, 9], c(BLACK));
  b.cyl(st, [0, at[1], 4.64], 0.2, 0.2, 0.36, 20);
  const look: Turret = (m) => [m.s.turretYaw, m.s.gunPitch];
  b.own(aimed(look), at, [0, 1, 0], () => {
    b.prim(new THREE.CylinderGeometry(0.235, 0.235, 0.74, 28).rotateZ(Math.PI / 2), st, at);
    b.box(st, add(at, [0, 0, 0.13]), [0.73, 0.42, 0.22], 0.07);
    b.box(c(0x0c1114, 0), add(at, [0.2, 0.01, 0.235]), [0.24, 0.31, 0.02], 0.03);
    b.box(c(BLACK), add(at, [-0.2, 0.01, 0.235]), [0.25, 0.33, 0.016], 0.03);
    for (const [y, r] of [[0.095, 0.052], [-0.03, 0.036], [-0.115, 0.03]] as const) { b.ringFlat(c(0x55584f), add(at, [-0.2, y, 0.246]), r, r + 0.014); b.disc(c(0x10191f, 0), add(at, [-0.2, y, 0.247]), r); }
    b.box(st, add(at, [0, 0, 0.24]), [0.05, 0.38, 0.03], 0.008);
  });
  const eye: V3 = [0, 0.4, 4.86];
  b.cyl(st, [0, 0.3, 4.86], 0.11, 0.11, 0.08, [Math.PI / 2, 0, 0], 18);
  b.own(aimed(look), eye, [0, 1, 0], () => {
    b.box(st, eye, [0.24, 0.2, 0.24], 0.05);
    b.box(c(0x0c1114, 0), add(eye, [0.02, 0.01, 0.122]), [0.13, 0.12, 0.012], 0.02);
  });
}
function gun(b: AirBuilder, def: AirDef): void {
  const foot: V3 = [0, -0.92, 2.62], tip = def.weapons[0].muzzles[0], y = tip[1], steel: Style = { mat: 'steel' }, dark = c(0x2a2c2a, 0.5);
  const look: Turret = (m) => [m.s.turretYaw, m.s.gunPitch];
  b.cyl(c(DRAB), add(foot, [0, 0.02, 0]), 0.26, 0.22, 0.12, [Math.PI / 2, 0, 0], 20);
  b.own(aimed(look, 'yaw'), foot, [0, 1, 0], () => {
    b.both(() => { b.slab([add(foot, [0.15, 0.02, 0.18]), add(foot, [0.15, 0.02, -0.2]), add(foot, [0.13, -0.34, -0.12]), add(foot, [0.13, -0.34, 0.1])], 0.03, c(DRAB)); });
    b.tube(c(0x23251f), [add(foot, [0.16, 0, -0.22]), add(foot, [0.22, -0.16, -0.34]), add(foot, [0.12, -0.27, -0.28])], 0.05, 8);
  });
  const p: V3 = [0, y, 2.62];
  b.own(aimed(look), [0, y, 2.62], [0, 1, 0], () => {
    b.box(dark, add(p, [0, 0, -0.06]), [0.17, 0.2, 0.86], 0.03);
    b.box(dark, add(p, [0, 0.09, 0.05]), [0.1, 0.09, 0.5], 0.02);
    b.box(c(DRAB), add(p, [0, -0.13, -0.05]), [0.24, 0.05, 0.98], [0.03, 0, 0], 0.02);
    b.lathe(steel, [[0.03, 0.9], [0.05, 0.92], [0.052, 1.3], [0.032, 1.32]].map(([r, z]) => [r!, z!] as [number, number]), p, [0, 0, 0], 14);
    b.cyl(dark, add(p, [0, 0, 0.62]), 0.055, 0.034, 0.5, 14);
    b.rod(dark, add(p, [0, 0, 0.5]), [0, y, tip[2] - 0.05], 0.028, 0.025, 14);
    b.disc({ mat: 'dark' }, [0, y, 2.62 + 1.322], 0.02, [0, 0, 0], 10);
    b.both(() => b.rod(steel, add(p, [0.07, 0.03, 0.3]), add(p, [0.045, 0.02, 0.66]), 0.018));
  });
}
function engines(b: AirBuilder): void {
  const n = secAt(L.nacelle, -0.3), x = n.x, y = n.y;
  b.poly(Array.from({ length: 28 }, (_, i) => secPoint(n, (i / 28) * TAU)), [x, y, 9], c(DRAB));
  b.lathe(c(0x26282a, HOT.metal), [[0.12, -0.12], [0.2, -0.02], [0.27, 0], [0.3, 0.03]], [x, y, -0.3], [0, 0, 0], 24);
  b.disc({ mat: 'dark' }, [x, y, -0.294], 0.29, [0, 0, 0], 24);
  b.lathe(c(DRAB), [[0.17, 0], [0.19, 0.1], [0.19, 0.28], [0.12, 0.38], [0, 0.4]], [x, y, -0.28], [0, 0, 0], 20);
  b.rod(c(DRAB), [x, y, 0], [0.5, y + 0.08, 0.02], 0.14, 0.17, 14);
  for (let i = 0; i < 3; i++) {
    const w = 0.225, cx = 0.67 + i * 0.27, z = -2.74 - i * 0.02, turn = 0.16 + i * 0.05, h = 0.66;
    b.box(c(0x2b2c29, HOT.metal), [cx, y, z], [w, h, 0.34], [0.12, -turn, 0], 0.03);
    const o: V3 = [cx + Math.sin(turn) * -0.172, y - 0.02, z - 0.172];
    b.box(c(0x0b0b0b, HOT.soot), o, [w - 0.05, h - 0.08, 0.014], [0.12, -turn, 0], 0.01);
    for (let k = 0; k < 4; k++) b.box(c(0x24231f, HOT.metal), add(o, [0, -0.2 + k * 0.135, -0.006]), [w - 0.05, 0.012, 0.02], [0.12, -turn, 0], 0.003);
  }
  for (let i = 0; i < 5; i++) b.box(c(BLACK), [x + 0.434, y + 0.02 - i * 0.055, -2.1], [0.012, 0.028, 0.26], 0.004);
  b.box(c(BLACK), [x, y + 0.462, -1.1], [0.5, 0.006, 0.02], 0);
}
function gear(b: AirBuilder, def: AirDef): void {
  const r = rotorOf(def), [main, tail] = r.wheels, R = 0.33, axle: V3 = [main[0], main[1] + R, main[2]], arm = c(DRAB), leg: V3 = [axle[0] - 0.16, axle[1], axle[2]];
  b.both(() => {
    b.rod(arm, [0.42, -0.84, 2.3], mix([0.42, -0.84, 2.3], leg, 0.86), 0.06, 0.055, 12);
    b.rod(arm, mix([0.42, -0.84, 2.3], leg, 0.8), leg, 0.075, 0.08, 12);
    b.rod(arm, [0.46, -0.8, 1.72], mix([0.46, -0.8, 1.72], add(leg, [0, 0.1, 0.12]), 0.55), 0.062, 0.062, 12);
    b.rod(c(0xc9cdcb, 0.5), mix([0.46, -0.8, 1.72], add(leg, [0, 0.1, 0.12]), 0.5), add(leg, [0, 0.1, 0.12]), 0.042, 0.042, 12);
    b.rod({ mat: 'steel' }, leg, axle, 0.045);
    b.slab([[0.86, -1.3, 1.78], [0.88, -1.3, 1.7], [0.9, -1.62, 1.86]], 0.012, c(BLACK));
    wheel(b, axle, R, 0.2);
    b.box(arm, [0.72, -0.4, 2.36], [0.24, 0.03, 0.3], 0.01);
  });
  const t: V3 = [0, tail![1] + 0.17, tail![2]];
  for (const s of [1, -1]) { b.rod(arm, [s * 0.13, -1.28, -8.66], add(t, [s * 0.11, 0.05, 0.02]), 0.034, 0.03); b.rod(c(0xc9cdcb, 0.5), [s * 0.1, -0.98, -8.68], add(t, [s * 0.1, 0.3, 0.05]), 0.024); }
  b.rod(arm, add(t, [0.12, 0.3, 0.05]), add(t, [-0.12, 0.3, 0.05]), 0.04);
  b.rod(arm, add(t, [0.12, 0.3, 0.05]), add(t, [0.1, 0, 0]), 0.03);
  b.rod(arm, add(t, [-0.12, 0.3, 0.05]), add(t, [-0.1, 0, 0]), 0.03);
  wheel(b, t, 0.17, 0.12);
}
function hellfire(b: AirBuilder, p: V3): void {
  b.lathe({ mat: 'decal' }, [[0.07, -0.81], [0.089, -0.79], [0.089, 0.38], [0.089, 0.42], [0.089, 0.6], [0.08, 0.72], [0.05, 0.8], [0, 0.82]], p, [0, 0, 0], 16, [0x2a2a2a, 0x3d4235, 0x7d742f, 0x3d4235, 0x20292c, 0x20292c].map((color) => ({ color })));
  for (let i = 0; i < 4; i++) {
    const a = (i + 0.5) * (Math.PI / 2), o: V3 = [Math.cos(a), Math.sin(a), 0], at = (r: number, z: number): V3 => [p[0] + o[0] * r, p[1] + o[1] * r, p[2] + z];
    b.slab([at(0.08, -0.35), at(0.165, -0.55), at(0.165, -0.78), at(0.08, -0.78)], 0.008, c(0x353a2f));
    b.slab([at(0.08, 0.48), at(0.14, 0.42), at(0.14, 0.34), at(0.08, 0.34)], 0.007, c(0x353a2f));
  }
}
function stores(b: AirBuilder, def: AirDef): void {
  const agm = def.weapons[1]!.muzzles, hyd = def.weapons[2]!.muzzles, x1 = (agm[0][0] + agm[4][0]) / 2, x2 = hyd[0][0], z = -0.02;
  b.both((side) => {
    const own = side > 0 ? 0 : 1;
    pylon(b, x2, 0.46, -0.6, -0.1, -0.52, 0.14);
    pod(b, [x2, hyd[0][1], 0.05], 0.2, 1.66, 19, DRAB);
    b.box(c(DRAB), [x2, hyd[0][1] + 0.22, 0], [0.08, 0.08, 0.7], 0.01);
    pylon(b, x1, 0.42, -0.6, -0.08, -0.5, 0.14);
    const mid = (agm[0][1] + agm[2][1]) / 2;
    b.box(c(0x2f332a), [x1, -0.62, z], [0.12, 0.12, 1.1], 0.02);
    b.box(c(0x2f332a), [x1, mid, z], [0.07, 0.52, 0.9], 0.015);
    for (let row = 0; row < 2; row++) for (const s of [1, -1]) {
      const y = agm[row * 2][1], p: V3 = [x1 + s * 0.17, y, z + 0.1], k = row * 2 + own + (s > 0 ? 0 : 4);
      b.rod(c(0x2f332a), [x1, y + 0.13, z], [x1 + s * 0.17, y + 0.11, z], 0.024);
      b.box(c(0x2a2d26), [x1 + s * 0.17, y + 0.115, z - 0.05], [0.05, 0.04, 1.42], 0.01);
      b.store(1, k, () => { hellfire(b, p); });
    }
    b.box(c(BLACK), [2.53, -0.07, -0.02], [0.05, 0.09, 0.5], 0.01);
    light(b, [2.56, -0.03, 0.02], b.mirrored ? 0x30e060 : 0xff3020, 0.03);
  });
}
function head(b: AirBuilder, def: AirDef) {
  const [x, y, z] = rotorOf(def).hub, steel = c(0x4a4c48, 0.5), dark = c(0x2c2e2b);
  b.lathe(dark, [[0.02, -0.17], [0.27, -0.13], [0.3, 0], [0.27, 0.12], [0.16, 0.19], [0.12, 0.2]].map(([r, h]) => [r, h] as [number, number]), [x, y, z], [-Math.PI / 2, 0, 0], 24);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.42, d: V3 = [Math.cos(a), 0, -Math.sin(a)], t: V3 = [Math.sin(a), 0, Math.cos(a)], at = (r: number, s: number, h: number): V3 => [x + d[0] * r + t[0] * s, y + h, z + d[2] * r + t[2] * s];
    const quad = (r: number, w: number, h: number): V3[] => [at(r, w, h), at(r, -w, h), at(r, -w, -h), at(r, w, -h)];
    b.sweep([quad(0.2, 0.13, 0.07), quad(0.46, 0.15, 0.075), quad(0.74, 0.12, 0.05), quad(0.98, 0.1, 0.035)], dark);
    for (const s of [1, -1]) { b.rod(steel, at(0.3, s * 0.2, 0.02), at(0.66, s * 0.17, 0.02), 0.045, 0.04, 10); b.sphere(steel, at(0.5, s * 0.19, 0.02), 0.062, [1, 1, 1], 8); }
    b.rod(steel, at(0.42, 0.24, -0.03), at(0.34, 0.2, -0.42), 0.018);
    b.rod(steel, at(0.6, 0.1, -0.06), at(0.36, 0.05, -0.24), 0.02);
    b.rod(steel, at(0.36, 0.05, -0.24), at(0.2, 0.02, -0.42), 0.016);
  }
  b.lathe(steel, [[0.1, -0.04], [0.37, -0.03], [0.37, 0.03], [0.1, 0.05]].map(([r, h]) => [r!, h!] as [number, number]), [x, y - 0.45, z], [-Math.PI / 2, 0, 0], 28);
}
function mast(b: AirBuilder, def: AirDef): void {
  const [x, y, z] = rotorOf(def).hub, steel = c(0x55574f, 0.5), up: V3 = [-Math.PI / 2, 0, 0], white = c(0x55594c);
  b.cyl(steel, [x, 1.42, z], 0.13, 0.12, 0.62, up, 20);
  for (const a of [0.4, 2.5, 4.6]) b.rod(steel, [Math.cos(a) * 0.3, 1.2, Math.sin(a) * 0.3], [Math.cos(a) * 0.3, 1.46, Math.sin(a) * 0.3], 0.032);
  b.lathe(c(DRAB), [[0.17, 0.16], [0.17, 0.3], [0.13, 0.32], [0.13, 0.56], [0.2, 0.6]], [x, y, z], up, 24);
  b.lathe(c(BLACK), [[0.2, 0.6], [0.42, 0.62], [0.42, 0.7], [0.3, 0.76]], [x, y, z], up, 28);
  const dome = Array.from({ length: 19 }, (_, i): [number, number] => { const a = (i / 18 - 0.5) * Math.PI; return [i % 18 ? 0.73 * Math.cos(a) ** 0.55 : 0, Math.sign(Math.sin(a)) * 0.25 * Math.abs(Math.sin(a)) ** 0.7]; });
  b.lathe(white, dome, [x, 2.9, z], up, 40);
  b.box(c(BLACK), [0, 2.9, -0.7], [0.36, 0.2, 0.12], 0.03);
}
function trim(b: AirBuilder): void {
  b.slab([[0, 1.28, 1.46], [0, 1.42, 1.66], [0, 1.24, 1.3]], 0.02, c(BLACK));
  b.slab([[0, -0.72, 3.3], [0, -0.95, 3.44], [0, -0.72, 3.16]], 0.02, c(BLACK));
  b.box(c(DRAB), [0, -1.3, -5.5], [0.05, 0.06, 4], [-0.055, 0, 0], 0.01);
  for (const z of [-3.6, -4.8, -6.2]) b.box(c(DRAB), [0, -1.12 - (z + 3.6) * -0.045, z], [0.03, 0.26, 0.1], 0.01);
  b.rod(c(BLACK), [0, 1.7, -9.25], [0, 2.86, -9.2], 0.012, 0.006, 6);
  b.rod(c(DRAB), [0.28, 0.5, -2.1], [0.28, 0.98, -2.1], 0.012);
  b.box(c(DRAB), [0.28, 0.98, -2.1], [0.03, 0.02, 0.13], 0.005);
  b.box(c(DRAB), [0.3, 0.96, -9.02], [0.42, 0.52, 0.5], 0.09);
  b.box(c(BLACK), [0.3, 0.98, -8.768], [0.2, 0.3, 0.008], 0.02);
  light(b, [0, 1.79, -9.8], 0xf4f0e0, 0.025);
  b.both(() => {
    for (const [y, z] of [[0.62, 1.02], [0.1, 1.0]] as const) { b.rod(c(DRAB), [0.56, y, z], [0.72, y, z + 0.04], 0.018); b.rod(c(DRAB), [0.72, y, z - 0.02], [0.72, y, z + 0.18], 0.016); }
    b.box(c(BLACK), [0.592, 0.24, 1.38], [0.012, 0.26, 0.22], 0.01);
    b.box(c(BLACK), [0.4, -0.92, -7.3], [0.16, 0.2, 0.34], 0.03);
  });
}
function markings(b: AirBuilder) {
  for (const s of [1, -1] as const) {
    b.mark(bodySide(L.fuselage, 1.95, -0.05, s), 'rescue', 0.09);
    b.mark(bodySide(L.fuselage, -4.6, -0.6, s), 'army', 0.17);
    b.mark(finFace(L.fin, 0.55, -8.95, s), 'army99', 0.13);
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
