import * as THREE from 'three';
import { Rng } from '../../core/math.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { V3, VehicleId } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { VehicleLook, VehicleState } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import { createRig, getModel } from '../vehicles/index.ts';
import { makeMaterials, paintMaterial, type VehicleRig } from '../vehicles/kit.ts';
import { restOn } from '../vehicles/rest.ts';
import type { Finish } from './finish.ts';
import { gpu } from './gpu.ts';
import * as P from './props.ts';
import { stillState } from './subject.ts';
import { bakeNoise, daylightMaterial, floorMaterial, hallMaterial, K, moteMaterial, type FloorPlan } from './surfaces.ts';

export interface HallSize { key: 'bay' | 'hangar' | 'great'; hw: number; hl: number; eaves: number; ridge: number; bay: number; door: [w: number, h: number]; }
const SIZES: Record<HallSize['key'], HallSize> = {
  bay: { key: 'bay', hw: 14, hl: 20, eaves: 7.6, ridge: 10.2, bay: 5, door: [9, 5.4] },
  hangar: { key: 'hangar', hw: 21, hl: 28, eaves: 9.4, ridge: 13.6, bay: 7, door: [30, 7.4] },
  great: { key: 'great', hw: 42, hl: 50, eaves: 15, ridge: 23, bay: 10, door: [66, 12.5] },
};
export const hallFor = (def: VehicleDef): HallSize => SIZES[def.kind === 'ground' ? 'bay' : Math.max(def.dims[0], def.dims[2]) > 27 ? 'great' : 'hangar'];

const FRAME = 0x47544f, ROOF = 0x7f8786, WALL = 0xb9b4a4, SASH = 0x2e3a36, CRANE = 0xc79d28;

function build(z: HallSize) {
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

function signs(z: HallSize): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const x = c.getContext('2d')!, font = '"Bahnschrift","DIN Alternate","Arial Narrow",sans-serif';
  const put = (row: number, text: string, color: string, px: number) => { x.fillStyle = color; x.font = `700 ${px}px ${font}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 512, row * 256 + 128, 960); };
  put(0, z.key === 'bay' ? 'BAY 4' : z.key === 'hangar' ? 'HANGAR 2' : 'DOCK 1', 'rgba(38,52,48,.9)', 230);
  put(1, 'LIFT 5 T', 'rgba(20,20,18,.92)', 170);
  put(2, 'NO NAKED LIGHTS', 'rgba(140,38,28,.92)', 128);
  put(3, 'KEEP TRACKWAY CLEAR', 'rgba(38,52,48,.88)', 96);
  x.globalCompositeOperation = 'destination-out';
  const r = new Rng(5);
  for (let i = 0; i < 2600; i++) { x.globalAlpha = r.range(0.1, 0.6); x.fillRect(r.range(0, 1024), r.range(0, 1024), r.range(1, 7), r.range(1, 4)); }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const { hw, hl, eaves, bay } = z, parts = new P.Shop(), rows: number[] = [];
  const quad = (row: number, p: V3, w: number, yaw: number) => { parts.add(0, new THREE.PlaneGeometry(w, w / 4), new THREE.Matrix4().makeRotationY(yaw).setPosition(...p)); rows.push(row); };
  const k = hw / 14;
  quad(0, [-hw * 0.79, eaves * 0.7, -hl + 0.02], 4.4 * k ** 0.6, 0);
  quad(2, [hw * 0.8, 2.3, -hl + 0.02], 2.6 * k ** 0.5, 0);
  quad(3, [hw - 0.02, 2.1, bay * 0.98], 2.4, -Math.PI / 2);
  quad(3, [-hw + 0.02, 2.1, -bay * 0.98], 2.4, Math.PI / 2);
  quad(1, [0, eaves - 0.92, -hl * 0.42 + 0.45 + 0.02], 1.5 * k ** 0.5, 0);
  const g = parts.merged()!, uv = new Float32Array(rows.length * 12);
  rows.forEach((row, i) => { const v0 = 1 - (row + 1) / 4, v1 = 1 - row / 4; uv.set([0, v1, 0, v0, 1, v1, 0, v0, 1, v0, 1, v1], i * 12); });
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false }));
  m.receiveShadow = true;
  return m;
}

let noise: THREE.WebGLRenderTarget | null = null;
export const dirt = (): THREE.Texture => (noise ??= bakeNoise()).texture;

export class Hall {
  readonly scene = new THREE.Scene();
  readonly size: HallSize;
  readonly sun = new THREE.DirectionalLight(0xffdfb8, 7.5);
  readonly floor: THREE.Mesh;
  private readonly lamps: THREE.SpotLight[] = [];
  private readonly plan: FloorPlan;
  private readonly motes: THREE.Points;
  private readonly moteMat = moteMaterial();
  private readonly dressing = new THREE.Group();
  private readonly solidMat: THREE.MeshStandardMaterial;
  private readonly dayMat: THREE.ShaderMaterial;
  private readonly trash: { dispose(): void }[] = [];
  private env: THREE.WebGLRenderTarget | null = null;
  private readonly fill = new THREE.HemisphereLight(0xb9cbdc, 0x6f675a, 0);
  private guest: THREE.Object3D | null = null;
  private lit = false;

  constructor(size: HallSize, finish: Finish) {
    this.size = size;
    const { solid, day } = build(size), { hw, hl, ridge } = size, n = dirt();
    this.solidMat = hallMaterial(n);
    this.dayMat = daylightMaterial(n);
    const g = solid.merged()!, d = day.merged()!;
    const walls = new THREE.Mesh(g, this.solidMat), glow = new THREE.Mesh(d, this.dayMat);
    walls.castShadow = walls.receiveShadow = true;
    this.plan = { bay: new THREE.Vector2(3, 6), blob: new THREE.Vector4(1.7, 3.4, 0.9, 0.6), marks: new THREE.Vector3(1.3, 0.5, 1), hall: new THREE.Vector2(hw, hl), mirror: 0 };
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, hl * 2).rotateX(-Math.PI / 2), floorMaterial(n, finish.mirrorUniforms, this.plan));
    this.floor.receiveShadow = true;
    const sign = signs(size);
    this.sun.position.set(0.74, 0.62, 0.3).normalize().multiplyScalar(hw * 3.4);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    const reach = Math.hypot(hw, hl) * 0.98;
    Object.assign(this.sun.shadow.camera, { left: -reach, right: reach, top: reach * 0.72, bottom: -reach * 0.72, near: hw * 1.2, far: hw * 6 });
    this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.radius = 2.4;
    this.sun.shadow.autoUpdate = false;
    this.scene.add(walls, glow, this.floor, sign, this.sun, this.sun.target, this.dressing);
    for (let i = 0; i < 2; i++) {
      const l = new THREE.SpotLight(0xffe9c8, 0, 0, 0.62, 0.75, 2);
      l.castShadow = true;
      l.shadow.mapSize.set(1024, 1024);
      l.shadow.normalBias = 0.03;
      l.shadow.bias = -0.0015;
      l.shadow.radius = 3;
      l.shadow.autoUpdate = false;
      this.lamps.push(l);
      this.scene.add(l, l.target);
    }
    const r = new Rng(31), pts = new Float32Array(700 * 3);
    for (let i = 0; i < pts.length; i += 3) { pts[i] = r.range(-1, 1); pts[i + 1] = r.next(); pts[i + 2] = r.range(-1, 1); }
    const mg = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pts, 3));
    this.motes = new THREE.Points(mg, this.moteMat);
    this.motes.frustumCulled = false;
    this.moteMat.uniforms.uBox.value.set(hw * 0.75, ridge * 0.6, hl * 0.6);
    this.scene.add(this.motes);
    this.trash.push(g, d, this.solidMat, this.dayMat, this.floor.geometry, this.floor.material as THREE.Material, sign.geometry, sign.material as THREE.Material, (sign.material as THREE.MeshStandardMaterial).map!, mg, this.moteMat);
    const gen = new THREE.PMREMGenerator(gpu());
    this.env = gen.fromScene(new THREE.Scene(), 0, 0.1, 10, { size: 256 });
    gen.dispose();
    this.scene.environment = this.env.texture;
    this.scene.environmentIntensity = 2.1;
    this.scene.add(this.fill);
  }

  private probe() {
    const gen = new THREE.PMREMGenerator(gpu()), eye = { position: new THREE.Vector3(0, 1.7, 0), size: 256 }, blank = this.env!;
    this.motes.visible = false;
    this.sun.shadow.needsUpdate = true;
    this.fill.intensity = 1.1;
    const first = gen.fromScene(this.scene, 0, 0.1, this.size.hl * 4, eye);
    this.fill.intensity = 0;
    this.scene.environment = first.texture;
    this.scene.environmentIntensity = 1;
    this.env = gen.fromScene(this.scene, 0.012, 0.1, this.size.hl * 4, eye);
    this.scene.environment = this.env.texture;
    this.scene.environmentIntensity = 2.1;
    blank.dispose();
    first.dispose();
    gen.dispose();
    this.motes.visible = true;
    (this.floor.material as THREE.MeshStandardMaterial).userData.uniforms.uMirror.value = 1;
  }

  receive(p: Showpiece) {
    if (!this.lit) { this.lit = true; this.probe(); }
    if (this.guest === p.rig.root) { if (!this.sun.shadow.map) for (const l of [this.sun, ...this.lamps]) l.shadow.needsUpdate = true; return; }
    this.guest?.removeFromParent();
    this.guest = p.rig.root;
    const { def } = p, air = def.kind === 'air', [w, h, l] = def.dims, hx = w / 2, hz = air ? l / 2 : p.half.z, s = new P.Shop(), glow = new P.Shop(), k = this.size.hw / 14;
    this.plan.bay.set(hx + (air ? 1.4 : 1.35), hz + (air ? 1.6 : 1.5));
    if (air) this.plan.blob.set(hx * 0.42, hz * 0.55, 0.34, hx * 0.42);
    else this.plan.blob.set(hx - 0.12, l / 2 - 0.35, 0.9, 0.42);
    if (def.kind === 'ground') this.plan.marks.set(def.running.gauge / 2, def.running.trackWidth, def.wheeled ? 0 : 1);
    else this.plan.marks.set(Math.max(0.9, w * 0.12), 0.24, 0);

    this.dressing.traverse((o) => { if (o instanceof THREE.Mesh) (o.geometry as THREE.BufferGeometry).dispose(); });
    this.dressing.clear();
    const lampAt: [V3, number][] = air ? [[[-hx * 0.9 - 2.8, 2.2, -hz * 0.05], 1], [[hx * 0.5 + 2.6, 2.5, hz * 0.62 + 1.2], 1]] : [[[-hx - 2.5, 2.35, -hz - 3.6], 1], [[hx + 2.5, 2.2, hz + 2.1], 1]];
    lampAt.forEach(([q, side], i) => {
      const yaw = Math.atan2(-q[0], -q[2] * 0.55), light = this.lamps[i]!;
      s.place([q[0], 0, q[2]], yaw, (v) => { P.tripodLamp(v, q[1]); });
      const from = glow.geos.length;
      glow.part = 30;
      for (const x of [-0.2, 0.2]) glow.box(0xffe9c4, [x, q[1] + 0.024, 0.1], [0.27, 0.2, 0.004], [0.22, 0, 0]);
      glow.move(from, new THREE.Matrix4().makeRotationY(yaw).setPosition(q[0], 0, q[2]));
      light.position.set(q[0] + Math.sin(yaw) * 0.22, q[1] + 0.02, q[2] + Math.cos(yaw) * 0.22);
      light.target.position.set(0, h * (air ? 0.62 : 0.32), side * 0.12 * hz);
      light.intensity = (air ? 190 : 170) * (i ? 0.62 : 1) * k ** 1.2;
      light.angle = air ? 0.85 : 0.72;
      light.distance = 34 * k;
      light.shadow.needsUpdate = true;
    });
    const near = hx + (air ? -hx * 0.45 : 0.9);
    s.place([near + 1.25, 0, hz * 0.34], -Math.PI / 2 - 0.2, (v) => { P.toolChest(v); });
    s.place([near + 0.75, 0, -hz * 0.42], 0.3, (v) => { P.trolleyJack(v); });
    const shells = def.weapons.flatMap((a) => (['bombs', 'nuke', 'atgm', 'aam', 'rockets'].includes(a.kind) ? [] : a.ammo.map((b) => b.shell)));
    const bomb = def.weapons.find((a) => a.kind === 'bombs' || a.kind === 'nuke')?.ammo[0]?.shell;
    if (air) {
      if (bomb) for (const i of [0, 1]) s.place([-hx * 0.42 - i * (0.9 + (bomb.caliberMm / 1000) * 1.4), 0, hz * 0.42 - i * 0.5], 0.32, (v) => { P.bombTrolley(v, bomb); });
      s.place([hx * 0.34 + 1.4, 0, hz * 0.2], 0.5, (v) => { P.steps(v, Math.min(2.6, h * 0.42)); });
      s.place([-hx * 0.3, 0, hz * 0.95], 0.5, (v) => { P.crate(v, 0.9, 0.42, 0.5, 0x6d7350); });
      if (shells.length) s.place([-hx * 0.3 - 1.1, 0, hz * 0.95 + 0.2], 0.35, (v) => { P.rounds(v, dedupe(shells), 5); });
    } else {
      const apfs = shells.some((a) => a.type === 'APFSDS');
      if (shells.some((a) => a.caliberMm > 15)) s.place([-hx - 1.5, 0, hz * 0.98], 0.36, (v) => { P.rounds(v, dedupe(shells), apfs ? 7.2 : 9.4); });
      s.place([-hx - 1.75, 0, hz * 0.98 - 1.25], 0.5, (v) => { P.crate(v, 1.15, 0.36, 0.5, 0x6d7350); });
      s.place([hx + 1.7, 0, hz * 0.95], -0.4, (v) => { P.wheelStack(v, def.kind === 'ground' ? def.running.wheelRadius : 0.4, def.kind === 'ground' ? def.running.trackWidth * 0.36 : 0.2, 3, 9); });
      s.place([hx + 1.15, 0, -hz * 0.98], 0.9, (v) => { P.jackStand(v); });
      s.place([hx + 1.62, 0, -hz * 0.9], 0.2, (v) => { P.jackStand(v); });
      s.place([-hx - 1.2, 0, -hz * 0.2], 1.2, (v) => { P.jerrycan(v); });
      s.place([-hx - 1.24, 0, -hz * 0.2 - 0.26], 1.05, (v) => { P.jerrycan(v); });
    }
    const solid = new THREE.Mesh(s.merged()!, this.solidMat), lit = new THREE.Mesh(glow.merged()!, this.dayMat);
    solid.castShadow = solid.receiveShadow = true;
    this.dressing.add(solid, lit);
    this.scene.add(p.rig.root);
    this.sun.shadow.needsUpdate = true;
  }
  reshade() { for (const l of [this.sun, ...this.lamps]) l.shadow.needsUpdate = true; }
  tick(time: number, h: number) {
    const u = this.moteMat.uniforms;
    u.uTime.value = time;
    u.uPx.value = h * 1.9;
    u.tSun.value = this.sun.shadow.map?.texture ?? null;
    u.uSunMat.value = this.sun.shadow.matrix;
    u.uSun.value.set(this.sun.color.r, this.sun.color.g, this.sun.color.b).multiplyScalar(this.sun.intensity);
    this.motes.visible = !!this.sun.shadow.map;
  }
  sleep() { for (const l of [this.sun, ...this.lamps]) { l.shadow.map?.dispose(); l.shadow.map = null; } }
  dispose() {
    this.dressing.traverse((o) => { if (o instanceof THREE.Mesh) (o.geometry as THREE.BufferGeometry).dispose(); });
    for (const t of this.trash) t.dispose();
    this.env?.dispose();
    for (const l of [this.sun, ...this.lamps]) { l.shadow.map?.dispose(); l.dispose(); }
  }
}
const dedupe = (list: ShellDef[]) => list.filter((a, i) => list.findIndex((b) => b.id === a.id || (b.type === a.type && b.caliberMm === a.caliberMm)) === i);

/** A vehicle parked for display, painted with materials of its own so the battle renderer's shadow set-up never reaches it. */
export class Showpiece {
  readonly def: VehicleDef;
  readonly rig: VehicleRig;
  readonly half = new THREE.Vector3();
  readonly centre = new THREE.Vector3();
  private readonly state: VehicleState;
  private readonly mine = new Set<THREE.Material>();
  private wears = '0|null';
  constructor(id: VehicleId) {
    const def = this.def = getDef(id);
    this.rig = createRig(id, undefined, def.kind === 'ground' && def.skis ? 'snow' : 'temperate');
    this.state = stillState(def, def.kind === 'air' ? def.gearHeight : 0);
    this.state.gearDown = true;
    if (def.kind === 'ground') { this.state.turretYaw = def.turret.yawLimit ? 0 : -0.16; this.state.gunPitch = 0.035; }
    else { const rest = restOn(def, this.rig, this.state); this.state.pos.y = rest.y; this.state.quat.setFromAxisAngle(new THREE.Vector3(1, 0, 0), rest.pitch); }
    this.repaint();
    this.rig.update(this.state, 0);
    this.rig.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(this.rig.root), [w, h, l] = def.dims;
    if (!Number.isFinite(box.min.x)) box.set(new THREE.Vector3(-w / 2, 0, -l / 2), new THREE.Vector3(w / 2, h, l / 2));
    box.getSize(this.half).multiplyScalar(0.5);
    box.getCenter(this.centre);
  }
  private repaint() {
    const { def } = this, air = def.kind === 'air', swap = new Map<THREE.Material, THREE.Material>();
    const fresh: Record<string, THREE.Material> = { ...makeMaterials({ ...def.paint, dirt: air ? 0.08 : 0.5, wear: air ? 0.25 : 0.7 }), ...getModel(def.id).materials?.(def, false) };
    const own = (key: string, was: THREE.Material): THREE.Material => {
      const u = was.userData.uniforms as Record<string, THREE.IUniform> | undefined;
      if (air || !u?.cA || !(was instanceof THREE.MeshStandardMaterial)) return fresh[key] ?? fresh.paint;
      const m = paintMaterial({ base: 0, camo: [0, 0], roughness: was.roughness, metal: was.metalness }), mine = m.userData.uniforms as Record<string, THREE.IUniform>;
      for (const [k, v] of Object.entries(u)) if (mine[k]) mine[k].value = v.value;
      return m;
    };
    this.rig.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.userData.mat) return;
      const was = o.material as THREE.Material, key = String(o.userData.mat);
      let m = swap.get(was);
      if (!m) { m = own(key, was); swap.set(was, m); }
      o.material = m;
      this.mine.add(m);
      if (key === 'blur' || key === 'burn') o.visible = false;
      if (m.transparent) o.castShadow = false;
    });
  }
  setLook(look: VehicleLook) {
    const key = `${look.foliage}|${look.decal}`;
    if (key === this.wears) return false;
    this.wears = key;
    this.rig.setLook(look, true);
    this.show(false);
    this.rig.root.updateMatrixWorld(true);
    return true;
  }
  reveal() { this.show(true); }
  private show(on: boolean) { this.rig.root.traverse((o) => { if (o.userData.look) o.visible = on; }); }
  dispose() {
    this.rig.dispose();
    for (const m of this.mine) m.dispose();
  }
}
