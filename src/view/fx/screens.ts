import type { SmokeCloud } from '../../core/types/state.ts';
import type { SimEvent } from '../../core/types/events.ts';
import { smokeAt, smokeShape } from '../../battle/match/smoke.ts';
import { CASE } from './bits.ts';
import { glow } from './blasts.ts';
import { rand, srand } from './common.ts';
import { GLOW, LIT } from './sprites.ts';
import type { FxStage } from './stage.ts';

const CORE = 9, WISPS = 9, WISP_S = 9, shape = smokeShape();
const SPOTS = Array.from({ length: CORE }, (_, i) => {
  const a = i * 2.39996, r = 0.62 * Math.sqrt(i / CORE);
  return { x: Math.cos(a) * r, y: 0.34 * ((i * 0.618) % 1) * (1 - i / CORE), z: Math.sin(a) * r, s: 0.62 + 0.2 * ((i * 0.382) % 1), q: (i * 0.618) % 1 };
});

export function throwSmoke(s: FxStage, { cloud: c, from: [x, y, z], vel: [vx, vy, vz] }: Extract<SimEvent, { t: 'smoke' }>, now: number): void {
  const flight = c.bornAt - now, l = Math.hypot(vx, vy, vz) || 1;
  if (flight > 0) {
    glow(s, x, y, z, 0.5, 5, 0.06);
    s.bits.add(CASE, x, y, z, vx, vy, vz, 0.07, 0.07, 0.1, flight).look(0.09, 0.1, 0.07, 0, 0);
    for (let i = 0; i < 4; i++) s.sp.add(LIT, x, y, z, rand(0.7, 1.4), 1).vel((vx / l) * rand(1, 6), (vy / l) * rand(1, 6), (vz / l) * rand(1, 6)).size(0.2, rand(0.8, 1.3), 2.4).move(3, 0.2, 1, 0.5).rgb(0.7, 0.7, 0.69).fade(0.75, 0.03, 0.15).tile(i & 1 ? 'wisp' : 'wisp2').spin(srand());
    for (let t = 0.05; t < flight; t += 0.07) s.sp.add(LIT, x + vx * t, y + vy * t - 4.905 * t * t, z + vz * t, rand(0.7, 1.3), 0).size(0.12, rand(0.4, 0.65), 2).move(1, 0.1, 1, 0.3).rgb(0.8, 0.8, 0.79).fade(0.8, 0.05, 0.2).tile('wisp').along(vx, vy - 9.81 * t, vz, 2.4).delay(t);
  }
  const late = Math.max(0, flight), { x: cx, y: cy, z: cz } = c.pos;
  s.sp.add(GLOW, cx, cy - 2, cz, 0.08, 3).size(2.4, 1.9).move(0).rgb(6, 3.7, 1.8).fade(1, 0, 0.05).soft(1.2).delay(late);
  for (let i = 0; i < 16; i++) {
    const a = Math.random() * 6.283, v = (c.radius * rand(2, 4.2)) / c.growS;
    s.sp.add(LIT, cx, cy - 2.2, cz, c.growS * rand(0.8, 1.5), 2).vel(Math.cos(a) * v, rand(0, 3), Math.sin(a) * v).size(0.5, c.radius * rand(0.3, 0.5), 2.2).move(2.4, 0, 1, 0.5).rgb(0.82, 0.82, 0.81).fade(0.9, 0.02, 0.4).tile(i & 1 ? 'billow' : 'billow2').spin(srand() * 0.6).delay(late);
  }
}

export function drawScreens(s: FxStage, smokes: readonly SmokeCloud[], now: number): void {
  let inside = 0;
  for (const c of smokes) {
    const { x: cx, y: cy, z: cz, radius: R, thick: op } = smokeAt(c, now, shape);
    if (op <= 0) continue;
    const age = now - c.bornAt, d = Math.hypot(cx - s.cam.x, cy - s.cam.y, cz - s.cam.z), seed = c.id * 1.7, old = Math.min(1, age / c.lifeS), w = Math.hypot(c.drift[0], c.drift[2]) || 1, wx = c.drift[0] / w, wz = c.drift[2] / w;
    const foot = (x: number, z: number) => Math.max(s.map.height(x, z), cy - R * 0.8);
    for (let i = 0; i < CORE; i++) {
      const p = SPOTS[i], a = seed + age * 0.03 * (1 - p.y), ca = Math.cos(a), sa = Math.sin(a), x = cx + (p.x * ca - p.z * sa) * R, z = cz + (p.x * sa + p.z * ca) * R, size = R * p.s * (1 + 0.15 * old), t = 0.8 + 0.05 * Math.sin(i * 2.3 + seed);
      s.sp.puffNow(i & 1 ? 'billow' : 'billow2', 6 + Math.abs(((now * 0.7 + p.q * 24 + seed) % 24) - 12), x, foot(x, z) + size * 0.5 + p.y * R, z, size, i * 1.3 + seed + now * 0.04 * (i & 1 ? 1 : -1), t, t, t * 0.99, (0.74 - 0.36 * (i / CORE) - 0.14 * old) * op * op, size, 0.8 + 0.3 * p.y);
    }
    for (let i = 0; i < WISPS; i++) {
      const k = (age / WISP_S + i / WISPS) % 1, turn = Math.floor(age / WISP_S + i / WISPS), a = seed + i * 2.4 + turn * 1.9, off = R * (0.5 + 0.35 * k), blown = R * 1.7 * k * k, x = cx + Math.cos(a) * off + wx * blown, z = cz + Math.sin(a) * off + wz * blown, size = R * (0.45 + 0.75 * k);
      s.sp.puffNow(i & 1 ? 'wisp' : 'wisp2', 2 + k * 12, x, foot(x, z) + size * 0.45 + R * (0.15 + 0.5 * ((i * 0.618) % 1)) * (0.6 + 1.6 * k), z, size, a + k * 0.5, 0.8, 0.8, 0.79, 0.95 * Math.min(1, k * 5) * (1 - k) ** 0.7 * op, size, 0.95);
    }
    const near = 1 - d / (R * 0.95);
    if (near > 0) inside = Math.max(inside, Math.min(1, near * 3.5) * op * op);
  }
  if (inside > 0.02) for (let i = 0; i < 5; i++) {
    const a = i * 1.2566 + now * 0.05;
    s.sp.puffNow('billow', 3 + i * 1.7 + Math.abs(((now * 0.6) % 12) - 6), s.cam.x + _f.x * 3.4 + Math.cos(a) * _f.z * 1.1, s.cam.y + _f.y * 3.4 + Math.sin(a) * 1.1, s.cam.z + _f.z * 3.4 - Math.cos(a) * _f.x * 1.1, 4.2, a, 0.8, 0.8, 0.79, inside * 2.4, 0.3, 0.8);
  }
}
const _f = { x: 0, y: 0, z: 1 };
export function setView(x: number, y: number, z: number): void { _f.x = x; _f.y = y; _f.z = z; }
