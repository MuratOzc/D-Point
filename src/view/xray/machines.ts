import * as THREE from 'three';
import type { GroundDef, VehicleDef } from '../../core/types/vehicles.ts';
import type { ModuleDef } from '../../core/types/armour.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { V3 } from '../../core/types/ids.ts';
import { AIR_TRAITS, GROUND_TRAITS } from '../../content/traits.ts';
import { axesOf } from '../vehicles/burst.ts';
import { rotorPart } from './rotor.ts';
import { sledPart } from './airscrew.ts';
import { INK } from './palette.ts';
import { cartridge, projectile } from './rounds.ts';
import { at, type Sketch } from './shapes.ts';

type Dir = 'x' | 'y' | 'z';
const PI = Math.PI;

function along(s: Sketch, m: ModuleDef, axis: Dir, draw: (w: number, h: number, l: number) => void) {
  const from = s.geos.length, [x, y, z] = m.size;
  if (axis === 'z') { draw(x, y, z); s.fit(from, m.center, m.size); return; }
  if (axis === 'x') { draw(z, y, x); s.fit(from, [0, 0, 0], [z, y, x]); s.move(from, at(m.center, [0, PI / 2, 0])); return; }
  draw(x, z, y); s.fit(from, [0, 0, 0], [x, z, y]); s.move(from, at(m.center, [-PI / 2, 0, 0]));
}
const longest = (m: ModuleDef): Dir => (m.size[1] > m.size[0] && m.size[1] > m.size[2] ? 'y' : m.size[0] > m.size[2] ? 'x' : 'z');
const flatLongest = (m: ModuleDef): Dir => (m.size[0] > m.size[2] * 1.15 ? 'x' : 'z');

function vee(s: Sketch, w: number, h: number, l: number) {
  const n = 6, pitch = (l * 0.8) / n, r = Math.min(pitch * 0.44, w * 0.14);
  s.box(INK.iron, [0, -h * 0.2, 0], [w * 0.4, h * 0.3, l * 0.84]);
  s.add(INK.darkSteel, new THREE.CylinderGeometry(w * 0.2, w * 0.13, l * 0.78, 4, 1).rotateY(PI / 4).rotateX(PI / 2).scale(1, 0.55, 1), at([0, -h * 0.38, 0]));
  for (const side of [1, -1]) {
    const lean = side * 0.55, ax = Math.sin(lean), ay = Math.cos(lean), y0 = -h * 0.12;
    for (let i = 0; i < n; i++) {
      const z = (i - (n - 1) / 2) * pitch;
      s.rod(INK.copper, [ax * h * 0.12, y0 + ay * h * 0.12, z], [ax * h * 0.4, y0 + ay * h * 0.4, z], r, r, 12);
      for (const f of [0.2, 0.27, 0.34]) s.rod(INK.copper, [ax * h * f, y0 + ay * h * f, z], [ax * h * (f + 0.018), y0 + ay * h * (f + 0.018), z], r * 1.16, r * 1.16, 12);
      s.pipe(INK.steel, [[ax * h * 0.38 + side * r * 0.8, y0 + ay * h * 0.36, z], [ax * h * 0.38 + side * w * 0.15, y0 + ay * h * 0.32, z], [side * w * 0.44, y0 + ay * h * 0.16, z - pitch * 0.2]], r * 0.3, 5);
    }
    s.box(INK.iron, [ax * h * 0.47, y0 + ay * h * 0.47, 0], [w * 0.2, h * 0.13, l * 0.83], [0, 0, -lean]);
    s.rod(INK.steel, [side * w * 0.44, y0 + h * 0.13, -l * 0.46], [side * w * 0.44, y0 + h * 0.13, l * 0.4], r * 0.42);
  }
  s.box(INK.steel, [0, h * 0.2, 0], [w * 0.13, h * 0.12, l * 0.66]);
  for (const z of [-0.2, 0.2]) s.rod(INK.darkSteel, [0, h * 0.24, z * l], [0, h * 0.42, z * l], w * 0.13, w * 0.13, 16);
  s.turned(INK.darkSteel, [[0, -l * 0.5], [w * 0.2, -l * 0.5], [w * 0.2, -l * 0.44], [w * 0.05, -l * 0.44], [w * 0.05, -l * 0.41]], at([0, -h * 0.14, 0]), 18);
  s.turned(INK.steel, [[0, l * 0.41], [w * 0.07, l * 0.41], [w * 0.07, l * 0.46], [w * 0.16, l * 0.46], [w * 0.16, l * 0.5], [0, l * 0.5]], at([0, -h * 0.12, 0]), 16);
}
function radial(s: Sketch, w: number, _h: number, l: number) {
  const R = w / 2, rows = l > w * 0.75 ? 2 : 1, n = 9, r = R * 0.17;
  s.turned(INK.iron, [[0, -l * 0.5], [R * 0.62, -l * 0.46], [R * 0.66, -l * 0.28], [R * 0.4, -l * 0.2], [R * 0.4, l * 0.2], [R * 0.3, l * 0.32], [R * 0.13, l * 0.4], [R * 0.13, l * 0.5], [0, l * 0.5]], undefined, 20);
  for (let k = 0; k < rows; k++) {
    const z = rows === 1 ? 0.04 * l : (k - 0.5) * l * 0.26 + 0.04 * l;
    for (let i = 0; i < n; i++) {
      const a = ((i + k * 0.5) / n) * PI * 2, c = Math.cos(a), q = Math.sin(a);
      s.rod(INK.copper, [c * R * 0.38, q * R * 0.38, z], [c * R * 0.86, q * R * 0.86, z], r * 0.82, r * 0.82, 10);
      for (const f of [0.5, 0.58, 0.66, 0.74, 0.82]) s.rod(INK.copper, [c * R * f, q * R * f, z], [c * R * (f + 0.025), q * R * (f + 0.025), z], r, r, 10);
      s.box(INK.steel, [c * R * 0.92, q * R * 0.92, z], [R * 0.16, r * 1.5, r * 1.5], [0, 0, a]);
      s.rod(INK.steel, [c * R * 0.36, q * R * 0.36, z + r * 1.1], [c * R * 0.9, q * R * 0.9, z + r * 0.7], r * 0.12, r * 0.12, 5);
    }
  }
}
function jet(s: Sketch, w: number, _h: number, l: number) {
  const R = w / 2;
  s.turned(INK.steel, [[R, l * 0.34], [R, l * 0.47], [R * 0.88, l * 0.5]], undefined, 24);
  s.turned(INK.iron, [[R * 0.2, l * 0.37], [R * 0.14, l * 0.44], [0, l * 0.48]], undefined, 14);
  for (let i = 0; i < 16; i++) s.add(INK.steel, new THREE.BoxGeometry(R * 0.72, R * 0.03, l * 0.05).rotateX(0.6).translate(R * 0.56, 0, l * 0.4), at([0, 0, 0], [0, 0, (i / 16) * PI * 2]));
  for (let i = 0; i < 7; i++) {
    const z = l * (0.3 - i * 0.055), r = R * (0.92 - i * 0.045);
    s.turned(i % 2 ? INK.steel : INK.darkSteel, [[r * 0.4, z - l * 0.02], [r, z - l * 0.02], [r, z + l * 0.02], [r * 0.4, z + l * 0.02]], undefined, 22);
  }
  s.turned(INK.copper, [[R * 0.4, -l * 0.26], [R * 0.72, -l * 0.24], [R * 0.78, -l * 0.16], [R * 0.7, -l * 0.08], [R * 0.4, -l * 0.07]], undefined, 22);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2, c = Math.cos(a) * R * 0.62, q = Math.sin(a) * R * 0.62;
    s.rod(INK.copper, [c, q, -l * 0.25], [c, q, -l * 0.08], R * 0.17, R * 0.17, 8);
  }
  s.turned(INK.iron, [[R * 0.6, -l * 0.5], [R * 0.78, -l * 0.36], [R * 0.74, -l * 0.27]], undefined, 22);
  s.turned(INK.darkSteel, [[0, -l * 0.48], [R * 0.3, -l * 0.34], [R * 0.3, -l * 0.27]], undefined, 14);
  s.pipe(INK.steel, [[R * 0.9, -R * 0.3, l * 0.28], [R * 0.95, -R * 0.35, 0], [R * 0.75, -R * 0.4, -l * 0.3]], R * 0.045);
  s.box(INK.darkSteel, [0, -R * 0.9, l * 0.12], [R * 0.7, R * 0.28, l * 0.26]);
}
function gearbox(s: Sketch, w: number, h: number, l: number) {
  s.box(INK.steel, [0, 0, 0], [w * 0.52, h * 0.72, l * 0.7]);
  for (const x of [-0.2, -0.07, 0.07, 0.2]) s.box(INK.darkSteel, [x * w, 0, 0], [w * 0.018, h * 0.84, l * 0.8]);
  const k = Math.min(h, l);
  const gear = (x: number, y: number, r: number, t: number) => {
    s.rod(INK.brass, [x - t / 2, y, 0], [x + t / 2, y, 0], r, r, 24);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * PI * 2; s.box(INK.brass, [x, y + Math.sin(a) * r * 1.04, Math.cos(a) * r * 1.04], [t, r * 0.14, r * 0.16], [-a, 0, 0]); }
  };
  gear(w * 0.135, h * 0.3, k * 0.24, w * 0.05);
  gear(-w * 0.135, h * 0.3, k * 0.2, w * 0.05);
  gear(0, h * 0.32, k * 0.16, w * 0.05);
  for (const x of [1, -1]) {
    s.rod(INK.steel, [x * w * 0.26, 0, 0], [x * w * 0.5, 0, 0], k * 0.09);
    s.rod(INK.iron, [x * w * 0.32, 0, 0], [x * w * 0.43, 0, 0], k * 0.42, k * 0.42, 22);
    s.rod(INK.darkSteel, [x * w * 0.43, 0, 0], [x * w * 0.46, 0, 0], k * 0.24, k * 0.24, 16);
  }
}
function radiator(s: Sketch, w: number, h: number, l: number) {
  s.box(INK.darkSteel, [0, 0, 0], [w * 0.96, h * 0.5, l * 0.96]);
  const n = Math.max(6, Math.min(18, Math.round(l / 0.05)));
  for (let i = 0; i < n; i++) s.box(INK.copper, [0, h * 0.14, ((i + 0.5) / n - 0.5) * l * 0.92], [w * 0.88, h * 0.44, (l / n) * 0.34]);
  for (const x of [-0.5, 0.5]) s.box(INK.steel, [x * w * 0.95, 0, 0], [w * 0.05, h, l]);
}
function ringCooler(s: Sketch, r: number, l: number) {
  s.turned(INK.darkSteel, [[r * 0.66, -l * 0.5], [r, -l * 0.5], [r, l * 0.5], [r * 0.66, l * 0.5], [r * 0.66, -l * 0.5]], undefined, 32);
  for (const k of [0.72, 0.79, 0.86, 0.93]) s.turned(INK.copper, [[r * k, l * 0.5], [r * (k + 0.03), l * 0.5], [r * (k + 0.03), l * 0.6], [r * k, l * 0.6], [r * k, l * 0.5]], undefined, 32);
}
function fuel(s: Sketch, m: ModuleDef) {
  const cyl = m.shape && m.shape !== 'box' ? (m.shape.slice(3).toLowerCase() as Dir) : null;
  along(s, m, cyl ?? longest(m), (w, h, l) => {
    if (cyl) {
      const r = w / 2;
      s.turned(INK.fuel, [[0, -l / 2], [r * 0.7, -l * 0.47], [r, -l * 0.4], [r, l * 0.4], [r * 0.7, l * 0.47], [0, l / 2]], undefined, 20);
      for (const z of [-0.25, 0.25]) s.turned(INK.steel, [[r, l * z - r * 0.08], [r * 1.05, l * z - r * 0.08], [r * 1.05, l * z + r * 0.08], [r, l * z + r * 0.08]], undefined, 20);
      return;
    }
    const b = Math.min(w, h) * 0.18, x = w / 2 - b, y = h / 2 - b, sh = new THREE.Shape();
    sh.absarc(x, y, b, 0, PI / 2, false).absarc(-x, y, b, PI / 2, PI, false).absarc(-x, -y, b, PI, PI * 1.5, false).absarc(x, -y, b, PI * 1.5, PI * 2, false);
    s.add(INK.fuel, new THREE.ExtrudeGeometry(sh, { depth: l * 0.96, bevelEnabled: false, curveSegments: 4 }).translate(0, 0, -l * 0.48));
    const n = Math.max(2, Math.min(5, Math.round(l / 0.4)));
    for (let i = 0; i < n; i++) s.box(INK.steel, [0, 0, ((i + 0.5) / n - 0.5) * l * 0.92], [w * 1.03, h * 1.03, Math.min(0.03, l * 0.05)]);
  });
  const y = m.center[1] + m.size[1] * 0.5, z = m.center[2] + m.size[2] * 0.25, r = Math.min(0.06, m.size[0] * 0.2);
  s.rod(INK.steel, [m.center[0], y - 0.02, z], [m.center[0], y + 0.035, z], r, r, 12);
}

function rackGrid(a: number, b: number, n: number, pitch: number) {
  let p = Math.min(pitch, a, b);
  for (let i = 0; i < 60; i++) {
    const na = Math.max(1, Math.floor(a / p + 0.02)), nb = Math.max(1, Math.floor(b / p + 0.02));
    if (na * nb >= n) return { na, nb, p };
    p *= 0.95;
  }
  return { na: Math.ceil(Math.sqrt(n)), nb: Math.ceil(Math.sqrt(n)), p };
}
function ammo(s: Sketch, m: ModuleDef, shell: ShellDef | null) {
  const cal = (shell?.caliberMm ?? 85) / 1000, small = cal < 0.045;
  const n = Math.min(Math.max(1, m.rounds ?? 12), small ? 72 : 64);
  const d = Math.max(cal * (small ? 1.5 : 1.28), 0.022), natural = small ? cal * 8.5 : Math.min(cal * 9.4, 1.05);
  const [cx, cy, cz] = m.center;
  if (m.shape === 'cylY') {
    const R = Math.min(m.size[0], m.size[2]) / 2, L = Math.min(natural, R * 0.8), layers = n > 26 ? 2 : 1, per = Math.ceil(n / layers);
    s.ring(INK.steel, [cx, cy - m.size[1] * 0.46, cz], R * 0.96, 0.018, [PI / 2, 0, 0], 40);
    s.ring(INK.steel, [cx, cy - m.size[1] * 0.46, cz], R * 0.3, 0.018, [PI / 2, 0, 0], 24);
    const dd = Math.min(d, (2 * PI * R * 0.55) / per, m.size[1] / layers);
    for (let k = 0, c = 0; k < layers; k++) for (let i = 0; i < per && c < n; i++, c++) {
      const a = (i / per) * PI * 2;
      cartridge(s, shell, dd, L, at([cx + Math.sin(a) * (R - L / 2), cy + (layers === 1 ? 0 : (k - 0.5) * m.size[1] * 0.45), cz + Math.cos(a) * (R - L / 2)], [0, a, 0]), 7);
    }
    return;
  }
  const layout = (['x', 'y', 'z'] as const).map((o) => {
    const [l, a, b] = o === 'x' ? [m.size[0], m.size[2], m.size[1]] : o === 'y' ? [m.size[1], m.size[0], m.size[2]] : [m.size[2], m.size[0], m.size[1]];
    const rows = Math.max(1, Math.floor(l / natural + 0.15)), L = Math.min(natural, l / rows), g = rackGrid(a, b, Math.ceil(n / rows), d);
    return { o, l, a, b, rows, L, g, q: (L / natural) * Math.min(1, g.p / d) };
  }).reduce((p, q) => (q.q > p.q + 1e-3 ? q : p));
  const { o, l, a, b, rows, L, g } = layout, from = s.geos.length, dd = Math.min(d, g.p * 0.95);
  const pa = Math.min(a / g.na, g.p * 1.5), pb = Math.min(b / g.nb, g.p * 1.5), tiers = Math.ceil(n / rows / g.na);
  let c = 0;
  for (let k = 0; k < rows; k++) for (let j = 0; j < g.nb; j++) for (let i = 0; i < g.na && c < Math.ceil((n * (k + 1)) / rows); i++, c++) {
    cartridge(s, shell, dd, L * 0.97, at([(i - (g.na - 1) / 2) * pa, -b / 2 + (j + 0.5) * pb, (k - (rows - 1) / 2) * (l / rows)]), n > 40 ? 6 : 8);
  }
  const hh = Math.min(b, tiers * pb), t = 0.014;
  for (const z of [-0.28, 0.22]) for (let k = 0; k < rows; k++) {
    const zz = (k - (rows - 1) / 2) * (l / rows) + z * L;
    s.box(INK.darkSteel, [0, -b / 2, zz], [a, t, 0.03]);
    s.box(INK.darkSteel, [0, -b / 2 + hh, zz], [a, t, 0.03]);
    for (const x of [-0.5, 0.5]) s.box(INK.darkSteel, [x * a, -b / 2 + hh / 2, zz], [t, hh, 0.03]);
  }
  s.move(from, o === 'z' ? at(m.center) : o === 'x' ? at(m.center, [0, PI / 2, 0]) : at(m.center, [-PI / 2, 0, 0]));
}
function breech(s: Sketch, w: number, h: number, l: number) {
  s.box(INK.steel, [0, 0, -l * 0.16], [w * 0.6, h * 0.74, l * 0.36]);
  s.box(INK.darkSteel, [0, h * 0.02, -l * 0.22], [w * 0.72, h * 0.5, l * 0.14]);
  s.turned(INK.steel, [[0, 0], [w * 0.26, 0], [w * 0.26, l * 0.3], [w * 0.2, l * 0.34], [w * 0.2, l * 0.5], [0, l * 0.5]], undefined, 18);
  s.turned(INK.darkSteel, [[0, -l * 0.345], [w * 0.16, -l * 0.345], [w * 0.2, -l * 0.352], [w * 0.2, -l * 0.34]], undefined, 18);
  for (const x of [1, -1]) {
    s.rod(INK.brass, [x * w * 0.2, h * 0.42, -l * 0.05], [x * w * 0.2, h * 0.42, l * 0.45], w * 0.075, w * 0.075, 12);
    s.box(INK.darkSteel, [x * w * 0.46, -h * 0.02, -l * 0.26], [w * 0.035, h * 0.42, l * 0.48]);
  }
  s.box(INK.darkSteel, [0, -h * 0.24, -l * 0.49], [w * 0.92, h * 0.05, l * 0.03]);
  s.rod(INK.brass, [w * 0.34, h * 0.05, -l * 0.18], [w * 0.36, h * 0.38, -l * 0.3], w * 0.03);
}
function traverse(s: Sketch, w: number, h: number, l: number) {
  s.rod(INK.brass, [0, -h * 0.5, 0], [0, -h * 0.3, 0], w * 0.42, w * 0.42, 20);
  for (let i = 0; i < 14; i++) { const a = (i / 14) * PI * 2; s.box(INK.brass, [Math.cos(a) * w * 0.44, -h * 0.4, Math.sin(a) * w * 0.44], [w * 0.09, h * 0.2, w * 0.09], [0, -a, 0]); }
  s.rod(INK.steel, [0, -h * 0.3, 0], [0, h * 0.3, 0], w * 0.3, w * 0.3, 16);
  s.rod(INK.darkSteel, [0, h * 0.3, 0], [0, h * 0.5, 0], w * 0.2, w * 0.2, 14);
  s.box(INK.steel, [0, 0, l * 0.3], [w * 0.4, h * 0.4, l * 0.4]);
}
function elevation(s: Sketch, w: number, h: number, l: number) {
  const r = Math.min(h, l) * 0.5;
  s.add(INK.brass, new THREE.TorusGeometry(r * 0.86, w * 0.12, 6, 22, PI * 0.9), at([0, 0, 0], [0, PI / 2, 0]));
  s.rod(INK.steel, [-w * 0.4, 0, 0], [w * 0.4, 0, 0], r * 0.28, r * 0.28, 14);
  s.rod(INK.darkSteel, [0, 0, 0], [0, -h * 0.45, l * 0.2], w * 0.14);
  s.ring(INK.steel, [w * 0.45, -h * 0.1, -l * 0.2], r * 0.4, w * 0.05, [0, PI / 2, 0], 18);
}
function optics(s: Sketch, w: number, h: number, l: number) {
  const r = Math.min(w, h) / 2;
  s.turned(INK.indigo, [[0, -l * 0.5], [r * 0.6, -l * 0.5], [r * 0.6, -l * 0.38], [r * 0.42, -l * 0.34], [r * 0.42, l * 0.24], [r * 0.95, l * 0.34], [r * 0.95, l * 0.48], [r * 0.8, l * 0.48]], undefined, 16);
  s.turned(INK.lens, [[r * 0.8, l * 0.46], [r * 0.4, l * 0.49], [0, l * 0.5]], undefined, 16);
  for (const z of [-0.15, 0.1]) s.box(INK.darkSteel, [0, 0, z * l], [w * 0.8, h * 0.9, l * 0.05]);
}
function radio(s: Sketch, w: number, h: number, l: number) {
  const k = Math.min(w, h);
  s.box(INK.indigo, [0, 0, 0], [w, h, l * 0.9]);
  s.box(INK.darkSteel, [0, 0, l * 0.45], [w * 0.9, h * 0.86, l * 0.06]);
  for (const x of [-0.24, 0.24]) s.rod(INK.brass, [x * w, h * 0.12, l * 0.46], [x * w, h * 0.12, l * 0.53], k * 0.14, k * 0.12, 14);
  for (const x of [-0.3, -0.1, 0.1, 0.3]) s.rod(INK.steel, [x * w, -h * 0.24, l * 0.46], [x * w, -h * 0.24, l * 0.54], k * 0.05);
}
function radar(s: Sketch, w: number, h: number, l: number) {
  const r = Math.min(w, h) / 2;
  s.turned(INK.indigo, [[0, 0], [r * 0.3, l * 0.03], [r * 0.7, l * 0.14], [r, l * 0.34], [r * 0.97, l * 0.36], [r * 0.66, l * 0.18], [0, l * 0.05]], undefined, 20);
  s.rod(INK.brass, [0, 0, 0], [0, 0, l * 0.42], r * 0.06).ball(INK.brass, [0, 0, l * 0.42], [r * 0.14, r * 0.14, r * 0.14], 8);
  s.box(INK.darkSteel, [0, 0, -l * 0.25], [w * 0.6, h * 0.6, l * 0.45]);
}
function launcher(s: Sketch, m: ModuleDef) {
  along(s, m, flatLongest(m), (w, h, l) => {
    const d = Math.min(w, h) * 0.62, from = s.geos.length;
    projectile(s, 'ATGM', d, 12);
    s.fit(from, [0, 0, 0], [w * 0.8, h * 0.8, l * 0.94], true);
    s.box(INK.darkSteel, [0, h * 0.42, 0], [w * 0.3, h * 0.12, l * 0.7]);
    for (const z of [-0.3, 0.3]) s.ring(INK.steel, [0, 0, z * l], d * 0.62, d * 0.05, [0, 0, 0], 18);
  });
}
function track(s: Sketch, m: ModuleDef) {
  const [w, h, l] = m.size, r = h / 2, run = Math.max(0.1, l - h), per = 2 * run + PI * h, n = Math.max(20, Math.round(per / 0.16)), t = 0.045;
  for (let i = 0; i < n; i++) {
    let d = (i / n) * per, y = 0, z = 0, a = 0;
    if (d < run) { y = -r; z = -run / 2 + d; }
    else if ((d -= run) < PI * r) { a = -d / r; y = -Math.cos(a) * r; z = run / 2 - Math.sin(a) * r; }
    else if ((d -= PI * r) < run) { y = r; z = run / 2 - d; }
    else { a = -(d - run) / r; y = Math.cos(a) * r; z = -run / 2 + Math.sin(a) * r; }
    s.box(i % 2 ? INK.steel : INK.darkSteel, [m.center[0], m.center[1] + y * (1 - t / r), m.center[2] + z], [w * 0.94, t, (per / n) * 0.8], [a, 0, 0]);
  }
}
function wheels(s: Sketch, m: ModuleDef, r: number, n: number) {
  for (let i = 0; i < n; i++) {
    const z = m.center[2] + ((i + 0.5) / n - 0.5) * m.size[2], y = m.center[1] - m.size[1] / 2 + r, x = m.center[0], w = m.size[0];
    s.rod(INK.rubber, [x - w * 0.45, y, z], [x + w * 0.45, y, z], r, r, 22);
    s.rod(INK.steel, [x - w * 0.5, y, z], [x + w * 0.5, y, z], r * 0.5, r * 0.5, 16);
  }
}

interface Rib { a: number; z0: number; z1: number; prof: (z: number) => [number, number]; }
function lifting(s: Sketch, m: ModuleDef, skin: Float32Array | null, span: 'x' | 'y') {
  const ax = span === 'x' ? 0 : 1, th = 1 - ax, c = m.center[th], half = span === 'y' ? 0.22 : m.size[th] / 2 + 0.25;
  const a0 = m.center[ax] - m.size[ax] / 2, len = m.size[ax], n = Math.max(4, Math.min(14, Math.round(len / 0.55)));
  const ribs: Rib[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + (len * (i + 0.02)) / (n + 0.04);
    let segs: [number, number, number, number][] = [];
    if (skin) for (let k = 0; k < skin.length; k += 9) {
      const pts: number[] = [];
      for (let e = 0; e < 3; e++) {
        const p = k + e * 3, q = k + ((e + 1) % 3) * 3, u = skin[p + ax] - a, v = skin[q + ax] - a;
        if (u * v < 0) { const f = u / (u - v); pts.push(skin[p + th] + (skin[q + th] - skin[p + th]) * f, skin[p + 2] + (skin[q + 2] - skin[p + 2]) * f); }
      }
      if (pts.length === 4 && Math.abs(pts[0] - c) < half && Math.abs(pts[1] - m.center[2]) < m.size[2] * 0.9 + 0.4) segs.push(pts as [number, number, number, number]);
    }
    let my = 0, mw = 0, c0 = Infinity, c1 = -Infinity;
    for (const g of segs) { const q = Math.abs(g[1] - g[3]); my += q * (g[0] + g[2]) * 0.5; mw += q; c0 = Math.min(c0, g[1], g[3]); c1 = Math.max(c1, g[1], g[3]); }
    my /= mw || 1;
    const thick = 0.06 + (c1 - c0) * 0.11;
    segs = segs.filter((g) => Math.abs(g[0] - my) < thick && Math.abs(g[2] - my) < thick);
    let z0 = Infinity, z1 = -Infinity;
    for (const g of segs) { z0 = Math.min(z0, g[1], g[3]); z1 = Math.max(z1, g[1], g[3]); }
    if (!(z1 - z0 > 0.12)) {
      if (skin) continue;
      z0 = m.center[2] - m.size[2] / 2; z1 = m.center[2] + m.size[2] / 2;
    }
    const prof = (z: number): [number, number] => {
      let lo = Infinity, hi = -Infinity;
      for (const g of segs) if ((g[1] - z) * (g[3] - z) <= 0) {
        const f = g[3] === g[1] ? 0 : (z - g[1]) / (g[3] - g[1]), y = g[0] + (g[2] - g[0]) * f;
        lo = Math.min(lo, y); hi = Math.max(hi, y);
      }
      if (hi - lo > 0.015) return [lo, hi];
      return segs.length ? [my - 0.015, my + 0.015] : [c - m.size[th] * 0.3, c + m.size[th] * 0.3];
    };
    ribs.push({ a, z0, z1, prof });
  }
  if (ribs.length < 2) { s.box(INK.steel, m.center, m.size); return; }
  const P = (a: number, t: number, z: number): V3 => (span === 'x' ? [a, t, z] : [t, a, z]);
  for (const r of ribs) {
    const k = 9, ch = r.z1 - r.z0;
    for (let i = 0; i < k; i++) {
      const za = r.z0 + ch * (0.06 + (0.88 * i) / k), zb = r.z0 + ch * (0.06 + (0.88 * (i + 1)) / k), [la, ha] = r.prof(za), [lb, hb] = r.prof(zb);
      web(s, P(r.a, la, za), P(r.a, ha, za), P(r.a, hb, zb), P(r.a, lb, zb), span);
    }
  }
  for (const f of [0.28, 0.68]) for (let i = 0; i < ribs.length - 1; i++) {
    const p = ribs[i], q = ribs[i + 1], zp = p.z1 - (p.z1 - p.z0) * f, zq = q.z1 - (q.z1 - q.z0) * f, [lp, hp] = p.prof(zp), [lq, hq] = q.prof(zq);
    const tp = Math.max(0.012, (hp - lp) * 0.09), tq = Math.max(0.01, (hq - lq) * 0.09);
    s.rod(INK.copper, P(p.a, lp + tp, zp), P(q.a, lq + tq, zq), tp * 1.5, tq * 1.5, 6);
    s.rod(INK.copper, P(p.a, hp - tp, zp), P(q.a, hq - tq, zq), tp * 1.5, tq * 1.5, 6);
    s.rod(INK.steel, P(p.a, lp + tp, zp), P(q.a, hq - tq, zq), tp * 0.6, tq * 0.6, 5);
  }
}
function web(s: Sketch, a: V3, b: V3, c: V3, d: V3, span: 'x' | 'y'): void {
  const n: V3 = span === 'x' ? [1, 0, 0] : [0, 1, 0], g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(6).fill(n).flat(), 3));
  s.add(INK.steel, g);
}
function tail(s: Sketch, m: ModuleDef, skin: Float32Array | null) {
  const [w, h, l] = m.size, [x, y, z] = m.center;
  if (w > 1.2) for (const k of [1, -1]) lifting(s, { ...m, center: [x + k * w * 0.325, y, z], size: [w * 0.33, h, l] }, skin, 'x');
  if (h > 0.9) lifting(s, { ...m, center: [x, y + h * 0.12, z], size: [Math.min(w, 0.5), h * 0.74, l] }, skin, 'y');
}
function controls(s: Sketch, w: number, h: number, l: number) {
  const k = Math.min(w, h);
  for (const x of [-0.36, 0.36]) {
    s.rod(INK.brass, [x * w, 0, -l * 0.5], [x * w, 0, l * 0.5], k * 0.06, k * 0.06, 6);
    for (const z of [-0.4, 0, 0.4]) s.rod(INK.steel, [x * w, -h * 0.4, z * l], [x * w, h * 0.4, z * l], k * 0.09, k * 0.05, 8);
  }
  for (const z of [-0.4, 0, 0.4]) s.rod(INK.steel, [-w * 0.4, 0, z * l], [w * 0.4, 0, z * l], k * 0.05);
}
function gear(s: Sketch, w: number, h: number, l: number) {
  const r = Math.min(h, l) * 0.3, y = -h * 0.5 + r;
  s.rod(INK.rubber, [-w * 0.25, y, 0], [w * 0.25, y, 0], r, r, 20);
  s.rod(INK.steel, [-w * 0.28, y, 0], [w * 0.28, y, 0], r * 0.55, r * 0.55, 16);
  s.rod(INK.steel, [w * 0.35, y, 0], [w * 0.35, h * 0.5, 0], r * 0.2).rod(INK.darkSteel, [w * 0.35, 0, 0], [w * 0.35, h * 0.4, l * 0.45], r * 0.12);
}
function autoloader(s: Sketch, m: ModuleDef, shell: ShellDef | null) {
  if (m.shape === 'cylY') { ammo(s, { ...m, rounds: m.rounds ?? 22 }, shell); return; }
  along(s, m, flatLongest(m), (w, h, l) => {
    for (const x of [-0.46, 0.46]) for (const y of [-0.4, 0.4]) s.box(INK.steel, [x * w, y * h, 0], [w * 0.06, h * 0.08, l]);
    for (const z of [-0.45, 0, 0.45]) s.box(INK.darkSteel, [0, -h * 0.4, z * l], [w * 0.9, h * 0.07, l * 0.05]);
    for (const x of [-0.3, 0, 0.3]) for (let i = 0; i < 12; i++) s.box(INK.brass, [x * w, -h * 0.3, ((i + 0.5) / 12 - 0.5) * l * 0.94], [w * 0.07, h * 0.1, (l / 12) * 0.62]);
    s.rod(INK.steel, [-w * 0.5, -h * 0.3, l * 0.46], [w * 0.5, -h * 0.3, l * 0.46], h * 0.14, h * 0.14, 14);
  });
}

function barrels(s: Sketch, m: ModuleDef, def: GroundDef) {
  const axes = axesOf(def, def.modules.indexOf(m)), several = axes.length > 1, l = m.size[2];
  for (const [x, y] of several ? axes : [[m.center[0], m.center[1]] as const]) {
    const r = several ? def.gun.barrelRadius : m.size[0] / 2;
    s.turned(INK.steel, [[0, -l / 2], [r, -l / 2], [r, -l * 0.2], [r * 0.86, -l * 0.18], [r * 0.72, l * 0.5], [r * 0.5, l * 0.5], [r * 0.5, l * 0.47], [0, l * 0.47]], at([x, y, m.center[2]]), 16);
  }
}

export interface MachineContext { def: VehicleDef; shell: ShellDef | null; skin: Float32Array | null; }
export function machine(s: Sketch, m: ModuleDef, ctx: MachineContext): void {
  const { def } = ctx;
  if (def.kind === 'ground' && def.airscrew && sledPart(s, m, def)) return;
  if (def.kind === 'air' && def.rotor && rotorPart(s, m, def)) return;
  switch (m.type) {
    case 'engine': {
      const air = def.kind === 'air', traits = def.kind === 'air' ? AIR_TRAITS[def.id] : GROUND_TRAITS[def.id];
      const draw = { vee, radial, turbine: jet }[traits.engine];
      along(s, m, air ? 'z' : flatLongest(m), (w, h, l) => { draw(s, draw === vee ? w : Math.min(w, h), h, l); });
      break;
    }
    case 'transmission': along(s, m, m.size[2] > m.size[0] * 1.3 ? 'x' : 'z', (w, h, l) => { gearbox(s, w, h, l); }); break;
    case 'radiator': if (m.shape === 'cylZ') along(s, m, 'z', (w, _h, l) => { ringCooler(s, w / 2, l); }); else along(s, m, flatLongest(m), (w, h, l) => { radiator(s, w, h, l); }); break;
    case 'fuel': fuel(s, m); break;
    case 'ammo': ammo(s, m, ctx.shell); break;
    case 'breech': along(s, m, 'z', (w, h, l) => { breech(s, w, h, l); }); break;
    case 'barrel': if (def.kind === 'ground') barrels(s, m, def); break;
    case 'traverse': along(s, m, 'z', (w, h, l) => { traverse(s, w, h, l); }); break;
    case 'elevation': along(s, m, 'z', (w, h, l) => { elevation(s, w, h, l); }); break;
    case 'optics': along(s, m, m.shape === 'cylX' ? 'x' : m.size[1] > m.size[2] * 1.3 ? 'y' : 'z', (w, h, l) => { optics(s, w, h, l); }); break;
    case 'track_l': case 'track_r': if (def.kind === 'ground' && def.wheeled) wheels(s, m, def.running.wheelRadius, def.running.wheelCount); else track(s, m); break;
    case 'autoloader': autoloader(s, m, ctx.shell); break;
    case 'radio': along(s, m, 'z', (w, h, l) => { radio(s, w, h, l); }); break;
    case 'radar': along(s, m, 'z', (w, h, l) => { radar(s, w, h, l); }); break;
    case 'wing_l': case 'wing_r': lifting(s, m, ctx.skin, 'x'); break;
    case 'tail': tail(s, m, ctx.skin); break;
    case 'controls': along(s, m, flatLongest(m), (w, h, l) => { controls(s, w, h, l); }); break;
    case 'gear': along(s, m, 'z', (w, h, l) => { gear(s, w, h, l); }); break;
    case 'launcher': launcher(s, m); break;
  }
}
