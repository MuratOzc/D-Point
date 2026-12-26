import type { GroundDef } from '../../core/types/vehicles.ts';
import type { ModuleDef } from '../../core/types/armour.ts';
import { INK } from './palette.ts';
import type { Sketch } from './shapes.ts';

const TAU = Math.PI * 2;

function engine(s: Sketch, m: ModuleDef) {
  const [cx, cy, cz] = m.center, R = m.size[0] / 2, l = m.size[2], r = R * 0.19, from = s.geos.length;
  s.turned(INK.iron, [[0, -l * 0.5], [R * 0.26, -l * 0.5], [R * 0.36, -l * 0.4], [R * 0.36, l * 0.3], [R * 0.24, l * 0.5], [0, l * 0.5]], undefined, 22);
  for (let i = 0; i < 5; i++) {
    const a = Math.PI / 2 + (i / 5) * TAU, c = Math.cos(a), q = Math.sin(a), z = -l * 0.06;
    s.rod(INK.copper, [c * R * 0.34, q * R * 0.34, z], [c * R * 0.82, q * R * 0.82, z], r * 0.8, r * 0.8, 12);
    for (let k = 0; k < 6; k++) { const f = 0.45 + k * 0.066; s.rod(INK.copper, [c * R * f, q * R * f, z], [c * R * (f + 0.022), q * R * (f + 0.022), z], r, r, 12); }
    s.box(INK.steel, [c * R * 0.92, q * R * 0.92, z], [R * 0.16, r * 1.7, r * 2.1], [0, 0, a]);
    for (const k of [-1, 1]) s.rod(INK.steel, [c * R * 0.34 - q * k * r * 0.55, q * R * 0.34 + c * k * r * 0.55, z - r], [c * R * 0.88 - q * k * r * 0.55, q * R * 0.88 + c * k * r * 0.55, z - r * 0.8], r * 0.12, r * 0.12, 5);
  }
  s.fit(from, [cx, cy, cz], m.size);
}
function propeller(s: Sketch, m: ModuleDef, def: GroundDef) {
  const [cx, cy, cz] = m.center, R = def.airscrew!.diameterM / 2;
  s.rod(INK.steel, [cx, cy, cz - 0.09], [cx, cy, cz + 0.12], 0.085, 0.1, 18);
  for (const side of [1, -1]) for (let i = 0; i < 8; i++) {
    const t = (i + 0.5) / 8, x = side * R * (0.05 + 0.95 * t), w = 0.17 * (0.55 + 1.6 * t * (1 - t * t * 0.72));
    s.box(INK.copper, [cx + x * 0.94, cy + x * 0.34, cz], [(R * 0.97) / 8, w, 0.03 + 0.05 * (1 - t)], [side * (0.75 - 0.5 * t), 0, 0.347]);
  }
}
function skis(s: Sketch, m: ModuleDef) {
  const [w, h] = m.size, x = m.center[0], y = m.center[1] - h / 2, side = Math.sign(x) || 1;
  for (const z of [1.5, -1.5]) {
    const n = 10, a = -1.1, b = 1.4, lift = (q: number) => (q > 0.72 ? 0.2 * ((q - 0.72) / 0.68) ** 1.9 : q < -0.72 ? 0.075 * ((-0.72 - q) / 0.38) ** 1.8 : 0);
    for (let i = 0; i < n; i++) {
      const p = a + ((b - a) * i) / n, q = a + ((b - a) * (i + 1)) / n, yp = lift(p), yq = lift(q), mid = (p + q) / 2;
      s.box(i % 2 ? INK.steel : INK.darkSteel, [x, y + 0.03 + (yp + yq) / 2, mid + z], [w * (mid > 0.9 ? 0.72 : 0.96), 0.035, Math.hypot(q - p, yq - yp) * 0.96], [-Math.atan2(yq - yp, q - p), 0, 0]);
    }
    for (const k of [0.24, -0.24]) s.rod(INK.steel, [x, y + 0.05, z + k], [x, y + 0.36, z], 0.02, 0.02, 8);
    s.rod(INK.steel, [x, y + 0.36, z], [x - side * 0.45, y + 0.42, z], 0.03, 0.03, 10);
  }
}
function wheels(s: Sketch, m: ModuleDef, r: number) {
  const [w, h, l] = m.size, x = m.center[0], y = m.center[1] - h / 2 + r;
  for (const z of [l / 2 - r, r - l / 2]) {
    s.rod(INK.rubber, [x - w * 0.45, y, z], [x + w * 0.45, y, z], r, r, 22);
    s.rod(INK.steel, [x - w * 0.5, y, z], [x + w * 0.5, y, z], r * 0.62, r * 0.62, 18);
  }
}
export function sledPart(s: Sketch, m: ModuleDef, def: GroundDef): boolean {
  if (m.type === 'engine') engine(s, m);
  else if (m.type === 'transmission') propeller(s, m, def);
  else if (m.type === 'track_l' || m.type === 'track_r') { if (def.skis) skis(s, m); else wheels(s, m, def.running.wheelRadius); }
  else return false;
  return true;
}
