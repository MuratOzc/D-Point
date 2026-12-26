import type { AirDef } from '../../core/types/vehicles.ts';
import type { ModuleDef } from '../../core/types/armour.ts';
import type { V3 } from '../../core/types/ids.ts';
import { INK } from './palette.ts';
import type { Sketch } from './shapes.ts';

const TAU = Math.PI * 2, up = (list: [number, number][], y: number): [number, number][] => list.map(([r, h]) => [r, y + h]);
const standing = (s: Sketch, from: number, [x, y, z]: V3) => {
  for (const g of s.geos.slice(from)) g.rotateX(-Math.PI / 2).translate(x, y, z);
};

function head(s: Sketch, m: ModuleDef, def: AirDef): void {
  const r = def.rotor!, { hub: [x, low, z], blades, chord, coaxial = 0 } = r, top = m.center[1] > low + coaxial / 2 + 0.1, y = low + (top ? coaxial : 0), from = s.geos.length;
  s.turned(INK.steel, up([[0, -0.17], [0.27, -0.13], [0.3, 0], [0.27, 0.12], [0.16, 0.19], [0, 0.2]], 0), undefined, 22);
  s.turned(INK.darkSteel, up([[0.12, -0.04], [0.38, -0.03], [0.38, 0.03], [0.12, 0.05]], -0.45), undefined, 26);
  if (top) s.turned(INK.iron, up([[0.09, -coaxial], [0.09, -0.1]], 0), undefined, 16);
  else s.turned(INK.iron, up([[0.11, -0.95], [0.11, -0.1], [0.07, -0.1], [0.07, -0.95]], 0), undefined, 16);
  standing(s, from, [x, y, z]);
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * TAU + (top ? 1.1 : 0.42), c = Math.cos(a), d = Math.sin(a), p = (r: number, h: number, w = 0): V3 => [x + c * r + d * w, y + h, z - d * r + c * w];
    s.box(INK.darkSteel, p(0.62, 0), [0.7, 0.13, 0.24], [0, a, 0]);
    s.box(INK.copper, p(1.25, 0), [0.62, 0.045, chord * 0.6], [0, a, 0]);
    s.rod(INK.brass, p(0.36, -0.42, 0.2), p(0.46, -0.03, 0.24), 0.022);
    for (const w of [0.17, -0.17]) s.rod(INK.rubber, p(0.3, 0.02, w), p(0.66, 0.02, w), 0.05);
  }
}
function drive(s: Sketch, m: ModuleDef, def: AirDef): void {
  const [x, y, z] = m.center, [w, h, l] = m.size, from = s.geos.length;
  s.turned(INK.iron, [[0, -h * 0.5], [w * 0.4, -h * 0.5], [w * 0.5, -h * 0.3], [w * 0.5, 0], [w * 0.34, h * 0.24], [w * 0.2, h * 0.5], [0, h * 0.5]], undefined, 26);
  for (const k of [-0.3, 0]) s.ring(INK.darkSteel, [0, 0, h * k], w * 0.5, 0.022);
  standing(s, from, m.center);
  for (const e of def.modules) if (e.type === 'engine') {
    const side = Math.sign(e.center[0]) || 1, front = e.center[2] + e.size[2] * 0.62;
    s.rod(INK.steel, [e.center[0], e.center[1], front], [x + side * w * 0.46, y - h * 0.1, z + l * 0.1], 0.045);
    s.ball(INK.iron, [e.center[0], e.center[1], front], [0.11, 0.11, 0.13], 10);
  }
  const t = def.rotor!.tail;
  if (!t) return;
  const [tx, ty, tz] = t.hub, foot: V3 = [0, ty - 1.62, tz + 1.05], top: V3 = [0, ty, tz], deck: V3 = [0, y - h * 0.1, z - l * 0.5];
  s.rod(INK.steel, deck, foot, 0.042).rod(INK.steel, foot, top, 0.042).rod(INK.steel, top, [tx - 0.1, ty, tz], 0.05);
  for (const g of [foot, top]) s.ball(INK.iron, g, [0.14, 0.17, 0.19], 12);
  for (let i = 1; i < 5; i++) { const k = i / 5, p: V3 = [0, deck[1] + (foot[1] - deck[1]) * k, deck[2] + (foot[2] - deck[2]) * k]; s.box(INK.darkSteel, p, [0.17, 0.13, 0.07]); }
}
function boom(s: Sketch, m: ModuleDef): void {
  const [x, y, z] = m.center, [w, h, l] = m.size, n = 9, at = (i: number): [number, V3] => { const k = i / (n - 1); return [1 - 0.42 * k, [x, y + h * (0.1 - 0.34 * k), z + l * (0.5 - k)]]; };
  for (let i = 0; i < n; i++) {
    const [k, p] = at(i), from = s.geos.length;
    s.ring(INK.steel, [0, 0, 0], 0.5, 0.028, [0, 0, 0], 22);
    s.fit(from, p, [w * k, h * k, 0.05]);
  }
  for (const a of [0.8, 2.34, 3.94, 5.48]) for (let i = 0; i < n - 1; i++) {
    const [j, p] = at(i), [k, q] = at(i + 1), c = Math.cos(a) * 0.47, d = Math.sin(a) * 0.47;
    s.rod(INK.darkSteel, [p[0] + c * w * j, p[1] + d * h * j, p[2]], [q[0] + c * w * k, q[1] + d * h * k, q[2]], 0.016, 0.016, 6);
  }
}
function screw(s: Sketch, def: AirDef): void {
  const { hub: [x, y, z], radius, chord } = def.rotor!.tail!;
  s.rod(INK.steel, [x - 0.16, y, z], [x + 0.14, y, z], 0.07, 0.06, 14);
  [0.5, 0.5 + (55 * Math.PI) / 180].forEach((a, i) => {
    const e = x + (i - 0.5) * 0.15, r = radius * 0.62;
    s.box(INK.copper, [e, y, z], [0.03, r * 2, chord * 0.7], [a + Math.PI / 2, 0, 0]);
    s.box(INK.darkSteel, [e, y, z], [0.07, 0.62, 0.09], [a + Math.PI / 2, 0, 0]);
  });
}
function dome(s: Sketch, m: ModuleDef) {
  const [x, y, z] = m.center, [w, h] = m.size;
  s.box(INK.indigo, [x, y, z + 0.12], [w * 0.82, h * 0.6, 0.05]);
  for (let i = -3; i <= 3; i++) s.box(INK.brass, [x + (i * w * 0.78) / 7, y, z + 0.15], [0.05, h * 0.5, 0.02]);
  s.box(INK.darkSteel, [x, y, z - 0.08], [w * 0.5, h * 0.42, 0.26]);
  s.rod(INK.steel, [x, y - h * 0.5, z], [x, y - h * 0.2, z], 0.18, 0.18, 18);
}
export function rotorPart(s: Sketch, m: ModuleDef, def: AirDef): boolean {
  if (m.type === 'rotor') head(s, m, def);
  else if (m.type === 'tail_rotor') screw(s, def);
  else if (m.type === 'transmission') drive(s, m, def);
  else if (m.type === 'tail') boom(s, m);
  else if (m.type === 'radar' && m.shape === 'cylY') dome(s, m);
  else return false;
  return true;
}
