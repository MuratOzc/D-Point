import * as THREE from 'three';
import { Rng } from '../../core/math.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import * as P from './props.ts';
import { K } from './surfaces.ts';

export interface HallSize { key: 'bay' | 'hangar' | 'great'; hw: number; hl: number; eaves: number; ridge: number; bay: number; door: [w: number, h: number]; }
const SIZES: Record<HallSize['key'], HallSize> = {
  bay: { key: 'bay', hw: 14, hl: 20, eaves: 7.6, ridge: 10.2, bay: 5, door: [9, 5.4] },
  hangar: { key: 'hangar', hw: 21, hl: 28, eaves: 9.4, ridge: 13.6, bay: 7, door: [30, 7.4] },
  great: { key: 'great', hw: 42, hl: 50, eaves: 15, ridge: 23, bay: 10, door: [66, 12.5] },
};
export const hallFor = (def: VehicleDef): HallSize => SIZES[def.kind === 'ground' ? 'bay' : Math.max(def.dims[0], def.dims[2]) > 27 ? 'great' : 'hangar'];

const FRAME = 0x47544f, ROOF = 0x7f8786, WALL = 0xb9b4a4, SASH = 0x2e3a36, CRANE = 0xc79d28;

export function buildHall(z: HallSize) {
  const s = new P.Shop(), day = new P.Shop(), { hw, hl, eaves, ridge, bay } = z, r = new Rng(77), T = 0.34, big = hw / 14;
  const slope = (x: number) => ridge - (ridge - eaves) * (Math.abs(x) / hw), tilt = Math.atan2(ridge - eaves, hw);
  const wall = (c: V3, size: V3) => { s.kind(K.brick).box(WALL, c, size); };
  const n = Math.round((hl * 2) / bay), sill = eaves * 0.38, head = eaves - 0.95;
  const sash = (x: number, zc: number, w: number, y0: number, y1: number, inward: number) => {
    s.kind(K.paint);
    const cols = Math.round(w / 0.58), rows = Math.round((y1 - y0) / 0.6);
    for (let i = 0; i <= cols; i++) { const fat = i === 0 || i === cols || i % 3 === 0; s.box(SASH, [x, (y0 + y1) / 2, zc - w / 2 + (w * i) / cols], [fat ? 0.07 : 0.035, y1 - y0, fat ? 0.06 : 0.026]); }
    for (let i = 0; i <= rows; i++) s.box(SASH, [x, y0 + ((y1 - y0) * i) / rows, zc], [i % 3 ? 0.035 : 0.07, i % 3 ? 0.026 : 0.06, w]);
    s.kind(K.plaster).box(0x9b978b, [x + inward * 0.2, y0 - 0.05, zc], [0.42, 0.1, w + 0.2]);
  };
  for (const side of [1, -1]) {
    const x = side * (hw + T / 2);
    for (let i = 0; i < n; i++) {
      const zc = -hl + bay * (i + 0.5), w = bay - 1.3;
      wall([x, sill / 2, zc], [T, sill, bay]);
      wall([x, (head + eaves) / 2, zc], [T, eaves - head, bay]);
      for (const k of [1, -1]) wall([x, (sill + head) / 2, zc + k * (bay / 2 - 0.325)], [T, head - sill, 0.65]);
      sash(side * (hw + 0.1), zc, w, sill, head, -side);
      day.part = side > 0 ? 5.2 : 1.9;
      day.box(side > 0 ? 0xfff0d8 : 0xc4dbf2, [side * (hw + 0.42), (sill + head) / 2, zc], [0.02, head - sill + 0.3, w + 0.3]);
    }
    for (let i = 0; i <= n; i++) {
      const zc = Math.min(hl - 0.15, Math.max(-hl + 0.15, -hl + bay * i));
      s.kind(K.paint).girder(FRAME, [side * (hw - 0.17), 0, zc], [side * (hw - 0.17), eaves, zc], 0.22 * big ** 0.5, 0.34);
      s.kind(K.steel).box(0x73777a, [side * (hw - 0.17), 0.02, zc], [0.46, 0.04, 0.4]);
    }
    s.kind(K.paint).girder(FRAME, [side * (hw - 0.5), eaves - 1.35, -hl], [side * (hw - 0.5), eaves - 1.35, hl], 0.2, 0.34);
    s.kind(K.steel).box(0x8f9294, [side * (hw - 0.5), eaves - 1.15, 0], [0.06, 0.07, hl * 2]);
    s.kind(K.paint).rod(0x7a3128, [side * (hw - 0.12), sill - 0.55, -hl], [side * (hw - 0.12), sill - 0.55, hl], 0.055, 0.055, 12).rod(0x5e686a, [side * (hw - 0.1), sill - 0.78, -hl], [side * (hw - 0.1), sill - 0.78, hl], 0.035, 0.035, 10);
  }
  for (const end of [1, -1]) {
    const zc = end * (hl + T / 2), [dw, dh] = z.door, open = end > 0;
    wall([0, (dh + eaves) / 2, zc], [dw, eaves - dh, T]);
    for (const k of [1, -1]) wall([k * (dw / 2 + (hw - dw / 2) / 2), eaves / 2, zc], [hw - dw / 2, eaves, T]);
    const gable = new THREE.Shape([new THREE.Vector2(-hw, eaves), new THREE.Vector2(hw, eaves), new THREE.Vector2(0, ridge)]);
    s.kind(K.sheet).add(ROOF, new THREE.ExtrudeGeometry(gable, { depth: 0.08, bevelEnabled: false }).translate(0, 0, zc - 0.04));
    s.kind(K.paint).girder(FRAME, [-hw, eaves, end * (hl - 0.1)], [hw, eaves, end * (hl - 0.1)], 0.18, 0.28);
    for (const k of [1, -1]) s.girder(FRAME, [k * (dw / 2 + 0.12), 0, end * (hl - 0.1)], [k * (dw / 2 + 0.12), dh + 0.2, end * (hl - 0.1)], 0.2, 0.24);
    s.girder(FRAME, [-dw / 2 - 0.4, dh + 0.18, end * (hl - 0.16)], [dw / 2 + 0.4, dh + 0.18, end * (hl - 0.16)], 0.2, 0.3);
    const leaves = Math.max(2, Math.round(dw / 4.5)), lw = dw / leaves;
    for (let i = 0; i < leaves; i++) {
      const away = open ? (i < leaves / 2 ? -1 : 1) : 0;
      if (open && Math.abs(i + 0.5 - leaves / 2) < leaves * 0.42) continue;
      const x = -dw / 2 + lw * (i + 0.5) + away * lw * 0.55, y0 = dh * 0.62, y1 = dh * 0.84, zi = end * (hl + 0.02 + (i % 2) * 0.09);
      s.kind(K.sheet).box(0x5f7268, [x, y0 / 2, zi], [lw - 0.02, y0, 0.05]).box(0x5f7268, [x, (y1 + dh) / 2, zi], [lw - 0.02, dh - y1, 0.05]);
      s.kind(K.paint);
      for (const k of [1, 0, -1]) s.box(0x3f4f48, [x + k * (lw / 2 - 0.06), dh / 2, zi - end * 0.04], [0.11, dh, 0.05]);
      for (const y of [0.1, y0 * 0.5, y0, y1, dh - 0.06]) s.box(0x3f4f48, [x, y, zi - end * 0.04], [lw - 0.02, 0.1, 0.05]);
      for (let k = 1; k < 6; k++) s.box(SASH, [x - lw / 2 + (lw * k) / 6, (y0 + y1) / 2, zi], [0.03, y1 - y0, 0.03]);
      day.part = 2.3;
      day.box(0xd6e4ee, [x, (y0 + y1) / 2, zi + end * 0.14], [lw, y1 - y0 + 0.1, 0.02]);
    }
    s.kind(K.steel).box(0x6d7173, [0, 0.008, end * (hl - 0.02)], [dw, 0.016, 0.3]);
    if (open) { day.part = -4.6; day.box(0xffffff, [0, dh / 2 + 0.6, hl + 5], [dw + 26, dh + 9, 0.02]).box(0xffffff, [0, 0.005, hl + 2.6], [dw + 26, 0.01, 4.8]); }
    day.part = end > 0 ? 2.6 : 2.2;
    for (const k of [-0.36, 0, 0.36]) {
      const gx = k * hw, gy = eaves + (ridge - eaves) * 0.34, gw = 1.7 * big;
      day.box(0xd6e4ee, [gx, gy, end * (hl + 0.1)], [gw, gw * 0.62, 0.02]);
      s.kind(K.paint);
      for (let i = 0; i <= 4; i++) s.box(SASH, [gx - gw / 2 + (gw * i) / 4, gy, end * (hl + 0.06)], [i % 4 ? 0.04 : 0.09, gw * 0.62, 0.09]);
      for (let i = 0; i <= 2; i++) s.box(SASH, [gx, gy + gw * 0.31 * (i - 1), end * (hl + 0.06)], [gw, i % 2 ? 0.04 : 0.09, 0.09]);
    }
  }

  const sheet = (x0: number, x1: number, z0: number, z1: number, glass: boolean): void => {
    const a = slope(x0), b = slope(x1), len = Math.hypot(x1 - x0, b - a), c: V3 = [(x0 + x1) / 2, (a + b) / 2 + 0.16, (z0 + z1) / 2], rot: V3 = [0, 0, x0 + x1 > 0 ? -tilt : tilt];
    if (!glass) { s.kind(K.sheet).box(ROOF, c, [len, 0.05, z1 - z0], rot); return; }
    day.part = x0 + x1 > 0 ? 6 : 2.4;
    day.box(x0 + x1 > 0 ? 0xfff2de : 0xc9def2, [c[0], c[1] + 0.35, c[2]], [len, 0.02, z1 - z0], rot);
    s.kind(K.paint);
    for (let q = z0; q <= z1 + 0.01; q += (z1 - z0) / 6) s.box(SASH, [c[0], c[1], q], [len, 0.07, 0.045], rot);
    for (let k = 1; k < 4; k++) { const x = x0 + ((x1 - x0) * k) / 4; s.box(SASH, [x, slope(x) + 0.16, c[2]], [0.045, 0.05, z1 - z0], rot); }
  };
  for (const side of [1, -1]) {
    const at0 = 0.42 * hw, at1 = 0.74 * hw;
    for (let i = 0; i < n; i++) {
      const z0 = -hl + bay * i, z1 = z0 + bay;
      const [a, b, c, d] = side > 0 ? [0, at0, at1, hw] : [-at0, 0, -hw, -at1];
      sheet(a, b, z0, z1, false);
      sheet(c, d, z0, z1, false);
      const [g0, g1] = side > 0 ? [at0, at1] : [-at1, -at0];
      sheet(g0, g1, z0, z0 + bay * 0.14, false);
      sheet(g0, g1, z1 - bay * 0.14, z1, false);
      sheet(g0, g1, z0 + bay * 0.14, z1 - bay * 0.14, true);
    }
    s.kind(K.paint);
    for (let k = 0; k <= 7; k++) { const x = side * hw * (k / 7) * 0.985; s.bar(FRAME, [x, slope(x) + 0.05, -hl], [x, slope(x) + 0.05, hl], 0.07, 0.14); }
  }

  s.kind(K.paint);
  const panels = 8, chord = 0.13 * big ** 0.6, web = 0.075 * big ** 0.6, foot = eaves + 0.05;
  for (let i = 0; i <= n; i++) {
    const zc = Math.min(hl - 0.2, Math.max(-hl + 0.2, -hl + bay * i)), top = (x: number): V3 => [x, slope(x) - 0.06, zc], low = (x: number): V3 => [x, foot, zc];
    for (const k of [1, -1]) s.bar(FRAME, low(-hw), low(hw), 0.035, chord).bar(FRAME, [0, ridge - 0.06, zc + k * 0.06], [k * hw, eaves - 0.06, zc + k * 0.06], 0.035, chord).bar(FRAME, [-hw, foot, zc + k * 0.06], [hw, foot, zc + k * 0.06], 0.03, chord);
    for (let j = 1; j < panels; j++) {
      const x = -hw + (2 * hw * j) / panels, nx = x + ((x < 0 ? 1 : -1) * 2 * hw) / panels;
      s.bar(FRAME, low(x), top(x), web, web);
      if (j !== panels / 2) s.bar(FRAME, low(x), top(nx), web, web * 0.8);
      s.kind(K.steel).box(0x59605e, [x, foot + 0.04, zc], [0.34 * big ** 0.5, 0.24 * big ** 0.5, 0.012]).kind(K.paint);
    }
    for (const k of [1, -1]) s.bar(FRAME, [k * (hw - 0.2), eaves - 1.5, zc], [k * (hw - 1.7), foot, zc], web, web);
  }

  const cy = eaves - 0.92, cz = -hl * 0.42, hook = Math.max(z.key === 'bay' ? 3.9 : eaves * 0.62, 3.2), hx = -hw * 0.34;
  for (const k of [0.45, -0.45]) s.kind(K.paint).girder(CRANE, [-hw + 0.45, cy, cz + k], [hw - 0.45, cy, cz + k], 0.2, 0.46 * big ** 0.5, 0.03);
  for (const k of [1, -1]) s.kind(K.paint).block(CRANE, [k * (hw - 0.5), cy - 0.1, cz], [0.24, 0.26, 1.9]).kind(K.steel).rod(0x54585a, [k * (hw - 0.6), cy - 0.16, cz + 0.8], [k * (hw - 0.4), cy - 0.16, cz + 0.8], 0.12, 0.12, 18).rod(0x54585a, [k * (hw - 0.6), cy - 0.16, cz - 0.8], [k * (hw - 0.4), cy - 0.16, cz - 0.8], 0.12, 0.12, 18);
  s.kind(K.paint).block(0x4a4e50, [hx, cy + 0.32, cz], [1, 0.34, 1.24], [0, 0, 0], 0.03).block(CRANE, [hx + 0.2, cy + 0.62, cz], [0.5, 0.36, 0.5], [0, 0, 0], 0.03).rod(0x3c4042, [hx - 0.38, cy + 0.3, cz - 0.4], [hx - 0.38, cy + 0.3, cz + 0.4], 0.2, 0.2, 20);
  s.kind(K.steel);
  for (const k of [-0.09, 0.09]) for (const m of [-0.05, 0.05]) s.rod(0x5b5f60, [hx + k, cy + 0.2, cz + m], [hx + k * 0.9, hook + 0.42, cz + m], 0.009, 0.009, 6);
  s.kind(K.paint).block(CRANE, [hx, hook + 0.3, cz], [0.3, 0.42, 0.2], [0, 0, 0], 0.05);
  s.kind(K.steel).rod(0x7b8082, [hx, hook + 0.1, cz], [hx, hook - 0.06, cz], 0.035).add(0x7b8082, new THREE.TorusGeometry(0.11, 0.034, 10, 24, 4.4).rotateZ(-2.9), at4(hx, hook - 0.16, cz));

  for (const x of [-0.42, 0.42]) for (let i = 0; i < n; i += z.key === 'bay' ? 2 : 1) {
    const zc = -hl + bay * (i + 1), y = eaves - 0.75;
    if (zc > hl - 1) continue;
    s.kind(K.rubber).rod(0x1c1f20, [x * hw, foot, zc], [x * hw, y + 0.18, zc], 0.009, 0.009, 6);
    s.kind(K.paint).turned(0x2f4038, [[0.05, 0.2], [0.07, 0.14], [0.13, 0.1], [0.3, 0.0], [0.33, -0.03], [0.32, -0.03], [0.12, 0.07], [0, 0.08]], at4(x * hw, y, zc, -Math.PI / 2), 26);
    day.part = 13;
    day.ball(0xffe2b4, [x * hw, y + 0.01, zc], [0.085, 0.1, 0.085], 14);
  }

  const lane = hw - 0.62;
  let clutter = 0;
  for (const side of [1, -1]) for (let i = 0; i < n; i++) {
    const zc = -hl + bay * (i + 0.5), yaw = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    s.place([side * lane, 0, zc], yaw, (v) => {
      switch (clutter++ % 8) {
        case 0: P.workbench(v, 3.1, r); v.place([0, 1.85, -0.36], 0, (q) => { P.toolBoard(q, 2.6, r); }); break;
        case 1: P.shelf(v, 2.3, r); v.place([1.8, 0, 0.06], 0.1, (q) => { P.drum(q); }); break;
        case 2: for (const [dx, dz, c] of [[-0.9, 0, 0x34566f], [-0.28, -0.05, 0x7a2f26], [-0.6, 0.55, 0x34566f], [0.36, 0.02, 0x4b5a43]] as const) v.place([dx, 0, dz], r.range(0, 6), (q) => { P.drum(q, c); }); v.place([1.35, 0, 0], 0.2, (q) => { P.wheelStack(q, 0.4, 0.2, 4, i + 3); }); break;
        case 3: P.toolChest(v); v.place([1.25, 0, 0], 0, (q) => { P.workbench(q, 1.7, r); }); break;
        case 4: v.place([-0.7, 0, 0.1], 0.06, (q) => { P.crate(q, 1.1, 0.56, 0.74); }); v.place([-0.62, 0.6, 0.08], -0.1, (q) => { P.crate(q, 0.96, 0.42, 0.66, 0x6d7350); }); v.place([0.62, 0, 0.16], 0.24, (q) => { P.crate(q, 0.9, 0.7, 0.8); }); v.place([1.5, 0, 0.1], 0.6, (q) => { P.jerrycan(q); }); v.place([1.72, 0, 0.12], 0.5, (q) => { P.jerrycan(q); }); break;
        case 5: P.gasTrolley(v); v.place([1.2, 0, -0.2], 0, (q) => { P.ladder(q, 3.1, 0.55); }); v.place([-1.2, 0, 0], 0.4, (q) => { P.cableDrum(q); }); break;
        case 6: P.workbench(v, 2.6, r); v.place([1.9, 0, 0.05], -0.3, (q) => { P.toolChest(q, 0x35506a); }); break;
        default: P.shelf(v, 2, r); v.place([-1.6, 0, 0.1], 0.2, (q) => { P.crate(q, 0.8, 0.5, 0.6, 0x6d7350); });
      }
    });
    if (i % 2) s.place([side * (hw - 0.3), 0.95, zc + bay / 2 - 0.5], yaw, (v) => { P.extinguisher(v); });
  }
  return { solid: s, day };
}
const at4 = (x: number, y: number, z: number, rx = 0) => new THREE.Matrix4().makeRotationX(rx).setPosition(x, y, z);
