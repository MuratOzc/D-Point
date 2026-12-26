import type { SmokeCloud } from '../../core/types/state.ts';
import { glow, sparks } from './blasts.ts';
import { rand, srand } from './common.ts';
import { LIT } from './sprites.ts';
import { frame, type FxStage } from './stage.ts';

const N = 26;
const SPOTS = Array.from({ length: N }, (_, i) => {
  const a = i * 2.39996, h = i / N, r = Math.sqrt(1 - h * h * 0.8) * (0.35 + 0.65 * Math.sqrt(((i * 7) % N) / N));
  return { x: Math.cos(a) * r, y: h * 0.92, z: Math.sin(a) * r, s: 0.62 - 0.16 * h + 0.1 * Math.sin(i * 5.1), q: (i * 0.618) % 1 };
});

export function popSmoke(s: FxStage, c: SmokeCloud): void {
  const { x, y, z } = c.pos;
  glow(s, x, y + 1, z, 2.4, 6, 0.08);
  frame(0, 1, 0);
  sparks(s, x, y + 1, z, 26, 14, 1.6, 0.9, 0.02);
  for (let i = 0; i < 16; i++) {
    const a = Math.random() * 6.283, v = c.radius * rand(1.4, 3);
    s.sp.add(LIT, x, y + 0.8, z, rand(1.6, 3), 2).vel(Math.cos(a) * v, rand(0, 3), Math.sin(a) * v).size(0.5, c.radius * rand(0.3, 0.5), 2.2).move(2.4, 0, 1, 0.5).rgb(0.82, 0.82, 0.81).fade(0.9, 0.02, 0.4).tile(i & 1 ? 'billow' : 'billow2').spin(srand() * 0.6);
  }
}

export function drawScreens(s: FxStage, smokes: readonly SmokeCloud[], now: number): void {
  let inside = 0;
  for (const c of smokes) {
    const age = now - c.bornAt, left = c.lifeS - age;
    if (age < 0 || left <= 0) continue;
    const grow = 1 - Math.exp(-age * 1.5), end = Math.min(1, left / 5), R = c.radius * (0.25 + 0.75 * grow) * (1 + 0.12 * (1 - end)), d = Math.hypot(c.pos.x - s.cam.x, c.pos.y - s.cam.y, c.pos.z - s.cam.z), n = d < 500 ? N : 13;
    const op = Math.min(1, age * 3) * end, seed = c.id * 1.7, drift = age * 0.12;
    for (let i = 0; i < n; i++) {
      const p = SPOTS[d < 500 ? i : i * 2], a = seed + age * 0.02 * (1 - p.y), ca = Math.cos(a), sa = Math.sin(a), bob = Math.sin(now * 0.35 + i * 1.9) * 0.07, x = c.pos.x + (p.x * ca - p.z * sa + bob) * R * 0.78 + s.sp.wind.x * drift, z = c.pos.z + (p.x * sa + p.z * ca) * R * 0.78 + s.sp.wind.z * drift, size = R * p.s * (d < 500 ? 1 : 1.25);
      const y = Math.max(s.map.height(x, z), c.pos.y - R * 0.8) + size * 0.42 + p.y * R * 0.72, t = 0.86 + 0.08 * Math.sin(i * 2.3);
      s.sp.puffNow(i & 1 ? 'billow' : 'billow2', 1 + Math.abs(((now * 0.55 + p.q * 24) % 24) - 12), x, y, z, size, i * 1.3 + now * 0.03 * (i & 1 ? 1 : -1), 0.84 * t, 0.84 * t, 0.83 * t, op * (1.7 - 0.7 * (1 - end)), size * 0.5, 0.62 + 0.4 * p.y);
    }
    const near = 1 - d / (R * 0.95);
    if (near > 0) inside = Math.max(inside, Math.min(1, near * 3.5) * op);
  }
  if (inside > 0.02) for (let i = 0; i < 5; i++) {
    const a = i * 1.2566 + now * 0.05;
    s.sp.puffNow('billow', 3 + i * 1.7 + Math.abs(((now * 0.6) % 12) - 6), s.cam.x + _f.x * 3.4 + Math.cos(a) * _f.z * 1.1, s.cam.y + _f.y * 3.4 + Math.sin(a) * 1.1, s.cam.z + _f.z * 3.4 - Math.cos(a) * _f.x * 1.1, 4.2, a, 0.8, 0.8, 0.79, inside * 2.4, 0.3, 0.8);
  }
}
const _f = { x: 0, y: 0, z: 1 };
export function setView(x: number, y: number, z: number): void { _f.x = x; _f.y = y; _f.z = z; }
