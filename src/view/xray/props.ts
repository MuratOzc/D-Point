import * as THREE from 'three';
import { Rng } from '../../core/math.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { V3 } from '../../core/types/ids.ts';
import { bevelBox } from '../vehicles/kit.ts';
import { cartridge, projectile } from './rounds.ts';
import { at, Sketch } from './shapes.ts';
import { K } from './surfaces.ts';

const UP = new THREE.Vector3(0, 1, 0);
export class Shop extends Sketch {
  kind(k: number) { this.part = k; return this; }
  block(color: number, c: V3, s: V3, rot: V3 = [0, 0, 0], bevel = 0.012) { return this.add(color, bevelBox(s[0], s[1], s[2], bevel), at(c, rot)); }
  bar(color: number, a: V3, b: V3, w: number, h: number) {
    const f = new THREE.Vector3(...a), t = new THREE.Vector3(...b), d = t.clone().sub(f), len = d.length();
    d.divideScalar(len || 1);
    const x = new THREE.Vector3().crossVectors(Math.abs(d.y) > 0.98 ? new THREE.Vector3(0, 0, 1) : UP, d).normalize(), y = new THREE.Vector3().crossVectors(d, x);
    return this.add(color, new THREE.BoxGeometry(w, h, len), new THREE.Matrix4().makeBasis(x, y, d).setPosition(f.add(t).multiplyScalar(0.5)));
  }
  girder(color: number, a: V3, b: V3, w: number, h: number, t = 0.022) {
    const f = new THREE.Vector3(...a), e = new THREE.Vector3(...b), d = e.clone().sub(f), len = d.length();
    d.divideScalar(len);
    const x = new THREE.Vector3().crossVectors(Math.abs(d.y) > 0.98 ? new THREE.Vector3(0, 0, 1) : UP, d).normalize(), y = new THREE.Vector3().crossVectors(d, x);
    const m = new THREE.Matrix4().makeBasis(x, y, d).setPosition(f.add(e).multiplyScalar(0.5));
    this.add(color, new THREE.BoxGeometry(t * 0.8, h - t * 2, len), m);
    for (const s of [1, -1]) this.add(color, new THREE.BoxGeometry(w, t, len).translate(0, s * (h - t) / 2, 0), m);
    return this;
  }
  place(p: V3, yaw: number, build: (s: Shop) => void) {
    const from = this.geos.length;
    build(this);
    return this.move(from, at(p, [0, yaw, 0])) as this;
  }
}

const RED = 0x9c2b22, GREEN = 0x4b5a43, GREY = 0x6e7472, DARK = 0x24282a, STEEL = 0x8f9294, WOOD = 0xa8845a, YELLOW = 0xc9a02c, BLUE = 0x34566f, WHITE = 0xc9c7bc;

export function drum(s: Shop, color = BLUE): void {
  s.kind(K.paint).turned(color, [[0, 0.01], [0.28, 0.01], [0.292, 0.03], [0.284, 0.05], [0.284, 0.28], [0.297, 0.295], [0.284, 0.31], [0.284, 0.57], [0.297, 0.585], [0.284, 0.6], [0.284, 0.84], [0.292, 0.87], [0.28, 0.88], [0.27, 0.865], [0, 0.865]], at([0, 0, 0], [-Math.PI / 2, 0, 0]), 28);
  s.kind(K.steel).rod(STEEL, [0.17, 0.86, 0], [0.17, 0.885, 0], 0.035).rod(STEEL, [-0.18, 0.86, 0.05], [-0.18, 0.88, 0.05], 0.018);
}
export function jerrycan(s: Shop, color = GREEN): void {
  s.kind(K.paint).block(color, [0, 0.215, 0], [0.165, 0.4, 0.34], [0, 0, 0], 0.03);
  for (const x of [1, -1]) s.block(color, [x * 0.079, 0.21, 0], [0.02, 0.025, 0.36], [0.72, 0, 0], 0.006).block(color, [x * 0.079, 0.21, 0], [0.02, 0.025, 0.36], [-0.72, 0, 0], 0.006);
  for (const x of [-0.05, 0, 0.05]) s.pipe(color, [[x, 0.41, -0.06], [x, 0.455, -0.04], [x, 0.455, 0.09], [x, 0.41, 0.11]], 0.009);
  s.rod(color, [0, 0.4, -0.12], [0, 0.45, -0.145], 0.034);
}
export function crate(s: Shop, w: number, h: number, d: number, color = WOOD, bands = true): void {
  s.kind(K.wood);
  const n = Math.max(2, Math.round(h / 0.13)), ph = h / n, t = 0.02;
  for (let i = 0; i < n; i++) {
    const y = ph * (i + 0.5);
    for (const z of [1, -1]) s.box(color, [0, y, z * (d / 2 - t / 2)], [w, ph - 0.006, t]);
    for (const x of [1, -1]) s.box(color, [x * (w / 2 - t / 2), y, 0], [t, ph - 0.006, d - t * 2]);
  }
  const m = Math.max(2, Math.round(d / 0.14)), pd = d / m;
  for (let i = 0; i < m; i++) s.box(color, [0, h + t / 2, -d / 2 + pd * (i + 0.5)], [w + 0.01, t, pd - 0.006]);
  for (const x of [1, -1]) for (const z of [1, -1]) s.box(color, [x * (w / 2 - 0.05), h / 2, z * (d / 2 + 0.01)], [0.07, h, 0.02]);
  for (const x of [1, -1]) s.box(color, [x * (w / 2 + 0.012), h * 0.62, 0], [0.024, 0.045, d * 0.42]);
  if (bands) { s.kind(K.steel); for (const x of [0.22, -0.22]) s.box(0x55585a, [x * w, h + t + 0.002, 0], [0.03, 0.004, d + 0.02]).box(0x55585a, [x * w, h / 2, d / 2 + 0.002], [0.03, h, 0.006]); }
}
export function toolChest(s: Shop, color = RED): void {
  s.kind(K.paint).block(color, [0, 0.52, 0], [0.72, 0.72, 0.46], [0, 0, 0], 0.012).block(color, [0, 1.07, -0.03], [0.68, 0.36, 0.38], [0, 0, 0], 0.012);
  s.kind(K.steel);
  const face = 0.232;
  for (const [y, h] of [[0.79, 0.09], [0.68, 0.09], [0.55, 0.13], [0.36, 0.22]] as const) s.kind(K.paint).block(color, [0, y, face], [0.66, h - 0.012, 0.012], [0, 0, 0], 0.004).kind(K.steel).box(0xb9bcbd, [0, y + h * 0.28, face + 0.014], [0.6, 0.012, 0.016]);
  for (const y of [0.97, 1.06, 1.15]) s.kind(K.paint).block(color, [0, y, 0.163], [0.62, 0.07, 0.012], [0, 0, 0], 0.004).kind(K.steel).box(0xb9bcbd, [0, y + 0.02, 0.177], [0.56, 0.01, 0.014]);
  s.box(0xb9bcbd, [0, 0.888, 0], [0.74, 0.012, 0.48]);
  for (const x of [1, -1]) for (const z of [1, -1]) s.kind(K.rubber).rod(0x26282a, [x * 0.29 - 0.018, 0.065, z * 0.17], [x * 0.29 + 0.018, 0.065, z * 0.17], 0.062, 0.062, 16).kind(K.steel).box(STEEL, [x * 0.29, 0.14, z * 0.17], [0.06, 0.05, 0.05]);
  s.kind(K.cloth).ball(0x7c4038, [0.18, 1.265, -0.02], [0.12, 0.03, 0.09], 9);
  s.kind(K.steel).rod(0xa9adaf, [-0.24, 1.262, 0.06], [0.02, 1.262, -0.08], 0.012).ring(0xa9adaf, [0.035, 1.262, -0.09], 0.022, 0.008, [Math.PI / 2, 0, 0], 12);
}
export function workbench(s: Shop, len: number, r: Rng): void {
  s.kind(K.wood).box(0x8b6a45, [0, 0.89, 0], [len, 0.07, 0.75]).box(0x7b5c3b, [0, 0.28, 0], [len - 0.16, 0.035, 0.6]);
  s.kind(K.paint);
  for (const x of [1, -1]) for (const z of [1, -1]) s.box(GREEN, [x * (len / 2 - 0.08), 0.43, z * 0.3], [0.07, 0.86, 0.07]);
  s.box(GREEN, [0, 0.82, 0.31], [len - 0.16, 0.08, 0.04]).box(GREEN, [0, 0.82, -0.31], [len - 0.16, 0.08, 0.04]);
  s.block(GREEN, [len * 0.28, 0.72, 0.02], [0.5, 0.2, 0.62], [0, 0, 0], 0.008);
  s.kind(K.steel).box(STEEL, [len * 0.28, 0.73, 0.345], [0.16, 0.018, 0.02]);
  s.place([-len * 0.32, 0.925, 0.2], 0.1, (v) => {
    v.kind(K.paint).block(BLUE, [0, 0.06, 0], [0.13, 0.1, 0.15]).block(BLUE, [0, 0.15, -0.05], [0.16, 0.09, 0.1]).block(BLUE, [0, 0.15, 0.09], [0.16, 0.09, 0.07]);
    v.kind(K.steel).box(STEEL, [0, 0.205, -0.01], [0.15, 0.02, 0.018]).box(STEEL, [0, 0.205, 0.062], [0.15, 0.02, 0.018]).rod(STEEL, [0, 0.13, 0.12], [0, 0.13, 0.24], 0.014).rod(STEEL, [-0.11, 0.13, 0.23], [0.11, 0.13, 0.23], 0.008);
  });
  for (let i = 0; i < 7; i++) {
    const x = r.range(-len * 0.15, len * 0.46), z = r.range(-0.26, 0.2);
    switch (r.int(5)) {
      case 0: s.kind(K.paint).turned(r.pick([RED, GREEN, 0xb9b3a1]), [[0, 0], [0.055, 0], [0.055, 0.15], [0.05, 0.155], [0, 0.155]], at([x, 0.925, z], [-Math.PI / 2, 0, 0]), 16); break;
      case 1: s.kind(K.paint).block(r.pick([RED, GREY, BLUE]), [x, 0.99, z], [0.36, 0.13, 0.18], [0, r.range(-0.4, 0.4), 0]).kind(K.steel).rod(STEEL, [x - 0.06, 1.065, z], [x + 0.06, 1.065, z], 0.008); break;
      case 2: s.kind(K.steel).rod(0x8a8f91, [x, 0.96, z], [x + 0.2, 0.96, z + 0.06], 0.03, 0.03, 14).rod(0x8a8f91, [x + 0.05, 0.96, z + 0.015], [x + 0.13, 0.96, z + 0.04], 0.05, 0.05, 14); break;
      case 3: s.kind(K.steel).box(0x8f9496, [x, 0.934, z], [0.3, 0.012, 0.028], [0, r.range(0, 3), 0]).box(0x8f9496, [x + 0.05, 0.934, z + 0.05], [0.24, 0.012, 0.022], [0, r.range(0, 3), 0]); break;
      default: s.kind(K.cloth).ball(r.pick([0x8c8577, 0x6d2f28]), [x, 0.94, z], [0.13, 0.03, 0.1], 9);
    }
  }
}
export function toolBoard(s: Shop, len: number, r: Rng): void {
  s.kind(K.wood).box(0x7d6a4b, [0, 0, 0], [len, 1.05, 0.03]);
  s.kind(K.steel);
  for (let x = -len / 2 + 0.12; x < len / 2 - 0.08; x += 0.115) {
    const h = r.range(0.16, 0.36), y = r.chance(0.5) ? 0.38 : 0.36;
    if (r.chance(0.3)) s.kind(K.wood).rod(0x9a6b3a, [x, y - h, 0.035], [x, y - 0.05, 0.035], 0.014).kind(K.steel).box(0x7f8587, [x, y, 0.04], [0.1, 0.045, 0.04]);
    else s.rod(0x969c9e, [x, y - h, 0.03], [x, y, 0.03], 0.011).ring(0x969c9e, [x, y + 0.015, 0.03], 0.02, 0.009, [0, 0, 0], 12).ring(0x969c9e, [x, y - h - 0.015, 0.03], 0.015, 0.008, [0, 0, 0], 12);
    if (r.chance(0.55)) s.rod(0x8b9092, [x, -0.42, 0.03], [x, -0.42 + r.range(0.1, 0.24), 0.03], 0.008).kind(K.paint).rod(r.pick([RED, 0x23272a, YELLOW]), [x, -0.42 + 0.2, 0.03], [x, -0.42 + 0.32, 0.03], 0.014).kind(K.steel);
  }
}
export function shelf(s: Shop, len: number, r: Rng): void {
  s.kind(K.paint);
  for (const x of [1, -1]) for (const z of [1, -1]) s.box(GREY, [x * len / 2, 1.05, z * 0.24], [0.045, 2.1, 0.045]);
  for (const y of [0.18, 0.72, 1.26, 1.8]) {
    s.kind(K.paint).box(GREY, [0, y, 0], [len, 0.03, 0.52]);
    for (let x = -len / 2 + 0.2; x < len / 2 - 0.15;) {
      const w = r.range(0.2, 0.42), h = r.range(0.14, 0.36);
      switch (r.int(5)) {
        case 0: s.kind(K.wood).box(r.pick([WOOD, 0x8c7350]), [x + w / 2 - 0.1, y + 0.015 + h / 2, 0], [w, h, 0.4]); break;
        case 1: s.kind(K.paint).block(r.pick([GREEN, GREY, RED, BLUE]), [x + w / 2 - 0.1, y + 0.015 + h / 2, 0.02], [w, h, 0.36]); break;
        case 2: s.kind(K.paint).turned(r.pick([WHITE, GREEN, YELLOW, RED]), [[0, 0], [0.1, 0], [0.1, 0.24], [0.094, 0.25], [0, 0.25]], at([x, y + 0.015, 0.05], [-Math.PI / 2, 0, 0]), 18); break;
        case 3: s.kind(K.steel).rod(0x767b7d, [x - 0.02, y + 0.13, -0.12], [x - 0.02, y + 0.13, 0.18], 0.11, 0.11, 18).rod(0x55595b, [x - 0.02, y + 0.13, 0.17], [x - 0.02, y + 0.13, 0.2], 0.05, 0.05, 14); break;
        default: s.kind(K.cloth).block(0x6f6a50, [x + w / 2 - 0.1, y + 0.09, 0], [w, 0.15, 0.36], [0, r.range(-0.1, 0.1), 0], 0.04);
      }
      x += w + r.range(0.03, 0.16);
    }
  }
}
export function tripodLamp(s: Shop, h: number): void {
  s.kind(K.paint);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5; s.rod(YELLOW, [0, h * 0.55, 0], [Math.sin(a) * 0.62, 0.02, Math.cos(a) * 0.62], 0.014).kind(K.rubber).ball(DARK, [Math.sin(a) * 0.62, 0.02, Math.cos(a) * 0.62], [0.025, 0.02, 0.025], 8).kind(K.paint); }
  s.kind(K.steel).rod(STEEL, [0, h * 0.45, 0], [0, h - 0.1, 0], 0.016).rod(STEEL, [-0.34, h - 0.1, 0], [0.34, h - 0.1, 0], 0.016);
  for (const x of [-0.2, 0.2]) {
    s.kind(K.paint).add(YELLOW, bevelBox(0.33, 0.27, 0.13, 0.02), at([x, h + 0.04, 0.02], [0.22, 0, 0]));
    s.kind(K.gloss).box(0x1b1d1e, [x, h + 0.025, 0.09], [0.3, 0.23, 0.01], [0.22, 0, 0]);
    s.kind(K.steel);
    for (const k of [-1, 0, 1]) s.box(0x3c4042, [x + k * 0.08, h + 0.02, 0.108], [0.006, 0.25, 0.006], [0.22, 0, 0]);
  }
  s.kind(K.rubber).pipe(0x1c1e20, [[0, h * 0.5, 0], [0.05, 0.4, 0.05], [0.3, 0.02, -0.2], [0.9, 0.012, -0.5], [1.2, 0.012, -1.3], [2.2, 0.012, -1.6]], 0.011);
}
export function jackStand(s: Shop, h = 0.46): void {
  s.kind(K.paint);
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) s.bar(RED, [x * 0.17, 0, z * 0.17], [x * 0.035, h * 0.78, z * 0.035], 0.035, 0.035);
  for (const z of [1, -1]) s.bar(RED, [-0.12, 0.13, z * 0.12], [0.12, 0.13, z * 0.12], 0.02, 0.03);
  s.kind(K.steel).rod(0x9a9ea0, [0, h * 0.6, 0], [0, h, 0], 0.025).box(0x9a9ea0, [0, h + 0.01, 0], [0.12, 0.03, 0.07]);
}
export function gasTrolley(s: Shop): void {
  s.kind(K.paint);
  for (const [x, c] of [[0.13, 0x2c4a6b], [-0.13, 0x7c2a24]] as const) {
    s.turned(c, [[0, 0.12], [0.1, 0.12], [0.112, 0.15], [0.112, 1.28], [0.1, 1.38], [0.05, 1.45], [0.035, 1.47], [0.035, 1.52], [0, 1.52]], at([x, 0, 0], [-Math.PI / 2, 0, 0]), 20);
    s.kind(K.brass).rod(0xb8924a, [x, 1.5, 0], [x, 1.62, 0], 0.02).rod(0xb8924a, [x, 1.58, 0], [x, 1.58, 0.12], 0.014).rod(0xd8d2be, [x, 1.6, 0.11], [x, 1.6, 0.13], 0.034, 0.034, 16).kind(K.paint);
  }
  s.box(DARK, [0, 0.1, 0], [0.56, 0.025, 0.3]);
  for (const x of [1, -1]) s.rod(DARK, [x * 0.24, 0.1, -0.14], [x * 0.2, 1.3, -0.2], 0.016).kind(K.rubber).ring(0x1e2022, [x * 0.33, 0.15, -0.1], 0.12, 0.032, [0, Math.PI / 2, 0], 22).kind(K.steel).rod(STEEL, [x * 0.3, 0.15, -0.1], [x * 0.35, 0.15, -0.1], 0.05).kind(K.paint);
  s.rod(DARK, [-0.2, 1.3, -0.2], [0.2, 1.3, -0.2], 0.016);
  s.kind(K.rubber).pipe(0x2d4a72, [[0.13, 1.58, 0.12], [0.3, 1.1, 0.24], [0.32, 0.6, 0.2], [0.18, 0.75, 0.24], [0.25, 1.2, 0.2]], 0.01).pipe(0x79302a, [[-0.13, 1.58, 0.12], [0.1, 1.0, 0.26], [0.26, 0.55, 0.22], [0.14, 0.72, 0.22], [0.2, 1.18, 0.2]], 0.01);
}
export function trolleyJack(s: Shop): void {
  s.kind(K.paint);
  for (const x of [1, -1]) s.block(RED, [x * 0.13, 0.12, 0], [0.03, 0.12, 0.72]);
  s.bar(RED, [0, 0.14, -0.2], [0, 0.32, 0.26], 0.12, 0.05).box(RED, [0, 0.13, -0.3], [0.24, 0.1, 0.1]);
  s.kind(K.steel).rod(STEEL, [0, 0.32, 0.26], [0, 0.36, 0.26], 0.06).rod(0x9a9ea0, [0, 0.16, -0.32], [0, 1.02, -0.86], 0.016).rod(0x9a9ea0, [-0.16, 1.02, -0.86], [0.16, 1.02, -0.86], 0.014);
  for (const x of [1, -1]) s.rod(DARK, [x * 0.13, 0.055, 0.3], [x * 0.19, 0.055, 0.3], 0.055, 0.055, 18).rod(DARK, [x * 0.15, 0.05, -0.32], [x * 0.18, 0.05, -0.32], 0.045, 0.045, 16);
}
export function ladder(s: Shop, h: number, lean: number): void {
  s.kind(K.wood);
  for (const x of [1, -1]) s.bar(0xb08d5c, [x * 0.22, 0, 0], [x * 0.19, h, -lean], 0.035, 0.07);
  for (let y = 0.3; y < h - 0.1; y += 0.3) s.rod(0xb08d5c, [-0.21, y, (-lean * y) / h], [0.21, y, (-lean * y) / h], 0.016);
}
export function steps(s: Shop, h: number): void {
  const n = Math.max(3, Math.round(h / 0.27)), run = h * 0.72, top = 0.8;
  s.kind(K.enamel);
  for (const x of [1, -1]) {
    s.bar(BLUE, [x * 0.33, 0.12, run], [x * 0.33, h, 0], 0.045, 0.1).bar(BLUE, [x * 0.33, h, 0], [x * 0.33, h, -top], 0.045, 0.1).bar(BLUE, [x * 0.33, 0.12, -top], [x * 0.33, h, -top], 0.05, 0.05).bar(BLUE, [x * 0.33, 0.12, run], [x * 0.33, 0.12, -top], 0.045, 0.07).bar(BLUE, [x * 0.33, 0.12, run * 0.35], [x * 0.33, h, -top], 0.035, 0.035);
    s.rod(YELLOW, [x * 0.35, h + 0.95, 0], [x * 0.35, h + 0.95, -top], 0.019).rod(YELLOW, [x * 0.35, h + 0.95, 0], [x * 0.35, 1.05, run], 0.019).rod(YELLOW, [x * 0.35, 1.05, run], [x * 0.35, 0.12, run], 0.019).rod(YELLOW, [x * 0.35, h + 0.95, -top], [x * 0.35, h, -top], 0.019).rod(YELLOW, [x * 0.35, h + 0.95, 0], [x * 0.35, h, 0], 0.019).rod(YELLOW, [x * 0.35, h + 0.5, 0], [x * 0.35, h + 0.5, -top], 0.014);
    for (const z of [run, -top]) s.kind(K.rubber).rod(0x1f2123, [x * 0.38, 0.085, z], [x * 0.43, 0.085, z], 0.085, 0.085, 18).kind(K.enamel);
  }
  s.kind(K.steel).box(0x6f7476, [0, h, -top / 2], [0.66, 0.025, top]);
  for (let i = 1; i < n; i++) s.box(0x6f7476, [0, 0.12 + ((h - 0.12) * i) / n, run * (1 - i / n)], [0.62, 0.022, 0.2]);
}
export function extinguisher(s: Shop): void {
  s.kind(K.paint).turned(0xa32920, [[0, 0], [0.075, 0], [0.08, 0.02], [0.08, 0.42], [0.06, 0.48], [0.025, 0.51], [0, 0.51]], at([0, 0, 0], [-Math.PI / 2, 0, 0]), 20);
  s.kind(K.gloss).box(DARK, [0, 0.55, 0.02], [0.03, 0.05, 0.13]).kind(K.rubber).pipe(0x1b1d1e, [[0, 0.53, 0.06], [0.1, 0.45, 0.08], [0.1, 0.2, 0.05]], 0.012).turned(0x1b1d1e, [[0.012, 0], [0.035, 0.16]], at([0.1, 0.2, 0.05], [Math.PI / 2, 0, 0]), 12);
}
export function cableDrum(s: Shop, r = 0.45): void {
  s.kind(K.wood);
  for (const z of [1, -1]) s.turned(0x9c7c52, [[0.05, z * 0.24 - 0.02], [r, z * 0.24 - 0.02], [r, z * 0.24 + 0.02], [0.05, z * 0.24 + 0.02]], at([0, r, 0]), 34);
  s.kind(K.rubber);
  for (let z = -0.19; z < 0.2; z += 0.046) s.ring(0x202325, [0, r, z], r * 0.66, 0.025, [0, 0, 0], 34);
}
export function wheelStack(s: Shop, r: number, w: number, n: number, seed: number): void {
  const g = new Rng(seed);
  for (let i = 0; i < n; i++) {
    const m = at([g.range(-0.04, 0.04), w * (i + 0.5), g.range(-0.04, 0.04)], [-Math.PI / 2, 0, g.range(0, 3)]);
    s.kind(K.rubber).turned(0x26292b, [[r * 0.8, -w / 2], [r * 0.97, -w / 2], [r, -w * 0.4], [r, w * 0.4], [r * 0.97, w / 2], [r * 0.8, w / 2]], m, 40);
    s.kind(K.paint).turned(GREEN, [[r * 0.8, -w * 0.42], [r * 0.8, w * 0.42], [r * 0.7, w * 0.42], [r * 0.62, w * 0.1], [r * 0.3, w * 0.16], [r * 0.26, w * 0.46], [r * 0.12, w * 0.48], [0, w * 0.48]], m, 40);
    s.kind(K.steel);
    for (let b = 0; b < 8; b++) s.add(STEEL, new THREE.CylinderGeometry(r * 0.03, r * 0.03, w * 0.08, 6).rotateX(Math.PI / 2).translate(Math.cos((b / 8) * 6.283) * r * 0.44, Math.sin((b / 8) * 6.283) * r * 0.44, w * 0.2), m);
  }
}
export function rounds(s: Shop, list: ShellDef[], length: number): void {
  const big = list.filter((a) => a.caliberMm >= 60).slice(0, 4), use = big.length ? big : list.slice(0, 2);
  const kindOf = (from: number) => {
    for (const g of s.geos.slice(from)) {
      const t = g.getAttribute('tint'), p = g.getAttribute('part') as THREE.BufferAttribute, brass = t.getX(0) > t.getZ(0) * 1.45 && t.getX(0) > 0.55;
      for (let i = 0; i < p.count; i++) p.setX(i, brass ? K.brass : K.enamel);
    }
  };
  use.forEach((a, i) => {
    const d = Math.max(0.06, (a.caliberMm / 1000) * 1.12), L = Math.min(a.caliberMm > 130 ? d * 5 : 1.2, Math.max(0.42, d * length));
    for (let k = 0; k < 3; k++) {
      const from = s.geos.length, x = (i - (use.length - 1) / 2) * (d * 3.4 + 0.12) + (k - 1) * (d + 0.012);
      cartridge(s, a, d, L, at([x, L / 2, 0], [-Math.PI / 2, 0, 0]), 26);
      kindOf(from);
    }
  });
}
export function bombTrolley(s: Shop, bomb: ShellDef): void {
  const d = Math.max(0.3, (bomb.caliberMm / 1000) || 0.4), L = d * 3.6;
  s.kind(K.paint);
  for (const x of [1, -1]) s.block(YELLOW, [x * 0.32, 0.3, 0], [0.07, 0.09, L * 0.85]);
  for (const z of [0.3, -0.3]) s.block(YELLOW, [0, 0.33, z * L], [0.7, 0.07, 0.08]).kind(K.wood).box(WOOD, [0, 0.38, z * L], [0.34, 0.07, 0.12]).kind(K.paint);
  s.bar(YELLOW, [0, 0.3, L * 0.42], [0, 0.55, L * 0.42 + 0.9], 0.04, 0.04).rod(YELLOW, [-0.17, 0.55, L * 0.42 + 0.9], [0.17, 0.55, L * 0.42 + 0.9], 0.018);
  for (const x of [1, -1]) for (const z of [0.32, -0.32]) s.kind(K.rubber).turned(0x1f2123, [[0.09, -0.05], [0.17, -0.05], [0.18, -0.03], [0.18, 0.03], [0.17, 0.05], [0.09, 0.05]], at([x * 0.44, 0.18, z * L], [0, Math.PI / 2, 0]), 26).kind(K.steel).rod(STEEL, [x * 0.38, 0.18, z * L], [x * 0.5, 0.18, z * L], 0.05);
  const from = s.geos.length;
  s.kind(K.enamel);
  projectile(s, bomb.type === 'GBU' || bomb.type === 'NUKE' ? bomb.type : 'BOMB', d, 28);
  s.move(from, at([0, 0.42 + d / 2, 0]));
  for (const g of s.geos.slice(from)) { const t = (g.getAttribute('tint') as THREE.BufferAttribute).array as Uint8Array; for (let i = 0; i < t.length; i++) t[i] *= [0.6, 0.54, 0.5][i % 3]; }
}
