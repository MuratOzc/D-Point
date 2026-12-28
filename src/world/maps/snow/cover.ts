import type { Cover, FarCover } from '../../terrain/ground.ts';
import { clamp, smooth } from '../../terrain/grid.ts';
import { thin, type Layout } from './layout.ts';
import { TAG } from './land.ts';

export function cover(c: Cover, L: Layout): void {
  const lake = c.shore < 0 && c.h < 1.2, az = Math.abs(c.z), weak = lake ? thin(c.x, c.z) : -Infinity;
  c.crop = c.plough = c.sand = c.pave = 0;
  c.dry = clamp(0.35 + 0.55 * c.n2 + 0.3 * c.n1 + smooth(20, 60, c.h) * 0.15, 0, 1);
  c.rock = smooth(0.7, 1.05, c.slope + 0.16 * c.n1 + 0.1 * c.n3);
  c.dirt = c.cls && c.edge < 5 ? (1 - smooth(-0.5, 3.4, c.edge + 1.6 * c.n3)) * 0.8 : 0;
  c.gravel = smooth(0.42, 0.7, c.slope + 0.22 * c.n1 + 0.12 * c.n3) * (1 - c.rock) * 0.75;
  c.mud = lake ? 0 : (1 - smooth(1, 5, c.shore + 2 * c.n3)) * 0.7;
  c.ice = 0;
  if (lake) {
    const road = iceRoad(c.x, c.z);
    c.ice = clamp(Math.max(smooth(0.05, 0.5, 0.7 * c.n2 + 0.5 * c.n1 + 0.22 * c.n3) * 0.95, 1 - smooth(4, 9, road + 1.5 * c.n3), smooth(-9, -1, weak) * 0.8), 0, 1) * smooth(0, 9, -c.shore);
    c.dirt = c.gravel = c.rock = c.litter = 0;
    c.dry = clamp(0.6 + 0.4 * c.n1, 0, 1);
  }
  if (c.tag === TAG.slag) { c.gravel = clamp(0.62 + 0.4 * c.n3 + smooth(0.2, 0.5, c.slope) * 0.4, 0, 1); c.litter = c.rock = 0; }
  if (c.tag === TAG.yard) { c.dirt = Math.max(c.dirt, 0.5 + 0.45 * c.n1 + 0.2 * c.n3); c.gravel = Math.max(c.gravel, 0.34 + 0.4 * c.n3); }
  if (c.tag === TAG.sawdust) c.dirt = Math.max(c.dirt, 0.45 + 0.4 * c.n1 + 0.25 * c.n3);
  if (c.tag === TAG.spur) c.rock = Math.max(c.rock, smooth(0.35, 0.7, c.slope + 0.1 * c.n3));
  if (c.tag === TAG.path || c.tag === TAG.worn) c.dirt = Math.max(c.dirt, 0.62 + 0.3 * c.n3);
  if (Math.abs(c.x + 95) < 175 && az < 235) c.dirt = Math.max(c.dirt, 0.30 + 0.34 * c.n3 + 0.25 * c.n1);
  if (az > 1160) for (const p of L.spawns) { const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < 60) c.dirt = Math.max(c.dirt, (1 - smooth(20, 56, d)) * (0.55 + 0.4 * c.n3)); }
  c.wet = clamp((1 - smooth(-4, 26, c.shore)) * 0.6, 0, 1);
  if (lake) c.wet = smooth(-13, -3, weak);
  c.tint = c.tag === TAG.slag || c.tag === TAG.yard ? 0.05 : c.tag === TAG.sawdust ? 0.95 : 0.5;
  c.grass = lake ? 0 : clamp((0.4 * smooth(0.1, 0.55, 0.6 * c.n1 + 0.5 * c.n3) + 0.55 * smooth(0.0, 0.3, 0.7 * c.n2 + 0.4 * c.n1 + 0.15 * c.n3)) * (1 - Math.max(c.dirt, c.rock, c.gravel, c.litter * 0.7)), 0, 1);
}
export function coverFar(c: FarCover): void {
  c.rock = smooth(0.72, 1.12, c.slope);
  c.dry = clamp(c.dry, 0, 1);
}
const WAYS: readonly (readonly [number, number])[][] = [
  [[420, 716], [520, 600], [492, 470], [494, 340], [462, 220], [404, 104], [440, 34], [440, -34], [404, -104], [462, -220], [494, -340], [492, -470], [520, -600], [420, -716]],
  [[492, 470], [620, 520], [760, 500], [900, 450], [1000, 420]],
  [[492, -470], [620, -520], [760, -500], [900, -450], [1000, -420]],
];
export const ICE_WAYS = WAYS;
const LEGS = Float64Array.from(WAYS.flatMap((w) => w.slice(1).flatMap((b, i) => { const a = w[i], ex = b[0] - a[0], ez = b[1] - a[1]; return [a[0], a[1], ex, ez, ex * ex + ez * ez]; })));
export function iceRoad(x: number, z: number): number {
  let m = 1e6;
  for (let i = 0; i < LEGS.length; i += 5) {
    const ax = LEGS[i], az = LEGS[i + 1], ex = LEGS[i + 2], ez = LEGS[i + 3], t = clamp(((x - ax) * ex + (z - az) * ez) / LEGS[i + 4], 0, 1);
    const dx = x - ax - ex * t, dz = z - az - ez * t;
    m = Math.min(m, dx * dx + dz * dz);
  }
  return Math.sqrt(m);
}
