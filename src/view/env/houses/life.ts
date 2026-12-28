import type { V3 } from '../../../core/types/ids.ts';
import type { Opening, Wall } from '../../../world/structures/types.ts';
import { onWall } from './face.ts';
import type { Shell } from './shell.ts';
import { surf } from './surfaces.ts';
import { dice } from './torn.ts';

const CLOTH = [0xf4f1ea, 0xe9e4d8, 0x7fa3c0, 0xc4574a, 0xf0ead8, 0xd9b25c, 0x5f7f96, 0xe3c4bc].map((hex) => surf('stucco', { hex, k: 1.5 }));
const LEAF = [surf('thatch', { hex: 0x5f8a3c, k: 0.9 }), surf('thatch', { hex: 0x4a7436, k: 0.9 })];
const BLOOM = [0xd8342c, 0xe0607a, 0xf2efe6, 0xe8a32c].map((hex) => surf('stucco', { hex, k: 1.3 }));
const POT = surf('stucco', { hex: 0xb5623c }), ROPE = surf('zinc', { hex: 0x3a3630, k: 0.5 }), IRON = surf('zinc', { k: 0.3 }), LAMP = surf('stucco', { hex: 0xf3e2b0, k: 1.6 });
const UP: V3 = [0, 1, 0];

function flowers(k: Shell, w: Wall, s: number, y: number, d: number, wide: number, rnd: () => number) {
  const yaw = Math.atan2(-w.u[1], w.u[0]), box = (x: number, h: number, z: number, a: number, b: number, c: number, sf: typeof POT, taper = 0) => { const p = onWall(w, x, h, z); k.box(p[0], p[1], p[2], a, b, c, yaw + (taper ? rnd() - 0.5 : 0), sf, { taper, foot: true }); };
  box(s, y, d, wide, 0.17, 0.2, POT);
  const n = Math.max(2, Math.round(wide / 0.2)), bloom = BLOOM[Math.floor(rnd() * BLOOM.length)]!;
  for (let i = 0; i < n; i++) {
    const x = s + ((i + 0.5) / n - 0.5) * wide, h = 0.14 + 0.16 * rnd();
    box(x, y + 0.13, d - 0.03 * rnd(), 0.26, h, 0.26, LEAF[i % 2]!, 0.45);
    for (let j = 0; j < 2; j++) box(x + (rnd() - 0.5) * 0.2, y + 0.1 + h * (0.6 + 0.5 * rnd()), d - 0.06 - 0.08 * rnd(), 0.07, 0.06, 0.07, bloom, 0.3);
  }
}
function washing(k: Shell, w: Wall, a: number, b: number, y: number, d: number, rnd: () => number) {
  k.beam(onWall(w, a, y, d), onWall(w, b, y, d), 0.015, 0.015, UP, ROPE, { caps: false });
  for (let s = a + 0.1; s < b - 0.3;) {
    const wide = 0.32 + 0.5 * rnd(), long = 0.45 + 0.55 * rnd(), sway = (rnd() - 0.5) * 0.14, sf = CLOTH[Math.floor(rnd() * CLOTH.length)]!, e = Math.min(b - 0.05, s + wide), out: V3 = [w.n[0], 0, w.n[1]];
    if (rnd() < 0.86) for (const z of [1, -1]) k.poly([onWall(w, s, y, d - 0.006 * z), onWall(w, e, y, d - 0.006 * z), onWall(w, e - 0.02, y - long, d - 0.006 * z - sway), onWall(w, s + 0.02, y - long * (0.94 + 0.06 * rnd()), d - 0.006 * z - sway)], sf, { face: [out[0] * z, 0, out[2] * z] });
    s = e + 0.05 + 0.12 * rnd();
  }
}
function lantern(k: Shell, w: Wall, s: number, y: number) {
  const at = onWall(w, s, y - 0.34, -0.42), yaw = Math.atan2(-w.u[1], w.u[0]);
  k.beam(onWall(w, s, y, 0), onWall(w, s, y, -0.45), 0.035, 0.035, UP, IRON);
  k.beam(onWall(w, s, y - 0.3, 0), onWall(w, s, y, -0.3), 0.025, 0.025, UP, IRON, { caps: false });
  k.box(...at, 0.17, 0.26, 0.17, yaw, LAMP, { taper: -0.25, foot: true });
  k.box(at[0], at[1] + 0.26, at[2], 0.26, 0.09, 0.26, yaw, IRON, { taper: 0.7, foot: true });
}

export function lived(k: Shell, w: Wall, q: Opening) {
  const rnd = dice(w.o[0], w.o[1], q.s0, q.y0, 21), m = (q.s0 + q.s1) / 2, wide = q.s1 - q.s0;
  if (w.bend) return;
  if (q.balcony) {
    const a = q.s0 - 0.45, b = q.s1 + 0.45, t = rnd();
    if (t < 0.45) washing(k, w, a, b, q.y0 + 0.93, -1.02, rnd);
    else if (t < 0.85) for (const s of [a + 0.35, b - 0.35]) flowers(k, w, s, q.y0, -0.72, 0.5, rnd);
    return;
  }
  if (q.kind === 'casement' && rnd() < 0.38) flowers(k, w, m, q.y0 - 0.02, -0.17, wide * 0.8, rnd);
  else if ((q.kind === 'door' || q.kind === 'double') && q.storey === 0) { if (rnd() < 0.6) lantern(k, w, q.s1 + 0.45, q.y1 + 0.25); if (rnd() < 0.5) flowers(k, w, q.s0 - 0.5, q.y0, -0.32, 0.4, rnd); }
}
