import type { Cover, FarCover } from '../../terrain/ground.ts';
import { CROPS } from '../../terrain/ground.ts';
import { clamp, smooth } from '../../terrain/grid.ts';
import { TAG, type Land } from './land.ts';

const LUCERNE = CROPS.indexOf('beet');

export function cover(c: Cover, land: Land): void {
  const s = land.sand(c.x, c.z), bed = land.bedAt(c.x, c.z), hard = c.cls >= 128;
  c.litter = c.mud = c.crop = c.plough = 0;
  c.dry = clamp(0.42 + 0.5 * c.n2 + 0.35 * c.n1 + smooth(0, 0.08, s) * 0.7, 0, 1);
  c.sand = clamp(smooth(0.02, 0.17, s + 0.045 * c.n3 + 0.03 * c.n1) + smooth(0.52, 0.9, c.n1 * 0.7 + c.n3 * 0.5) * 0.7, 0, 1);
  c.rock = smooth(0.5, 0.86, c.slope + 0.1 * c.n1) * (1 - smooth(0.05, 0.2, s));
  c.gravel = bed * smooth(-0.35, 0.3, c.n1 + 0.4 * c.n3);
  c.sand = Math.max(c.sand * (1 - bed), bed * smooth(0.05, 0.5, -c.n1 - 0.3 * c.n3) * 0.9);
  c.wet = clamp((1 - smooth(1, 16, c.shore)) * 0.9, 0, 1);
  c.mud = Math.max(c.wet * 0.8, c.tag === TAG.pan ? smooth(-0.9, -0.35, c.n3 * 0.5 + c.n1 * 0.4) : 0);
  const grove = 1 - smooth(110, 225, Math.hypot(c.x + 712, 0.9 * (c.z - 230)));
  c.litter = grove * smooth(-0.3, 0.45, c.n1 + 0.4 * c.n3) * 0.8 * (1 - c.wet);
  c.sand *= 1 - 0.75 * grove;
  c.grass = Math.max(grove * smooth(-0.1, 0.5, c.n1 + 0.5 * c.n3) * 0.7, c.shore > 0 && c.shore < 26 ? 0.95 * (1 - smooth(9, 26, c.shore)) : 0, (1 - smooth(0.02, 0.1, s)) * smooth(0.05, 0.6, c.n1 + 0.4 * c.n3) * 0.4, bed * 0.35 * smooth(0, 0.6, c.n3), smooth(0.03, 0.12, s) * (1 - smooth(0.3, 0.6, s)) * smooth(0.25, 0.7, c.n1 * 0.6 + c.n3 * 0.6) * 0.22);
  if (c.tag === TAG.pan) { c.sand *= 0.35 * smooth(0.2, 0.7, c.n1); c.dry = 1; }
  if (c.tag === TAG.yardang) { c.rock = Math.max(c.rock, 0.9); c.sand *= 0.3; }
  if (c.tag === TAG.garden) { c.crop = 1; c.kind = LUCERNE; c.litter = c.sand = c.mud = 0; c.tint = 0.4; c.wet = 0.3; }
  if (c.tag === TAG.town) { c.dirt = 0.9; c.sand *= 0.4; c.rock = c.grass = 0; }
  if (c.tag === TAG.plant) { c.dirt = 0.95; c.gravel = 0.25 * smooth(0.1, 0.6, -c.n1); c.sand *= 0.4; c.grass = 0; }
  if (c.tag === TAG.oil) c.dirt = 0.95;
  if (c.tag === TAG.graves) { c.dirt = 0.6 + 0.3 * c.n3; c.gravel = 0.3 * smooth(-0.1, 0.8, c.n1 + 0.5 * c.n3); c.sand *= 0.2; c.grass = 0; }
  if (c.tag === TAG.camp) c.dirt = Math.max(c.dirt, 0.55 + 0.4 * c.n3);
  if (c.cls && c.edge < 6) c.sand = Math.max(c.sand * 0.8, hard ? smooth(5, 0.5, c.edge + 2 * c.n3) * 0.75 : 0);
  if (c.tag !== TAG.garden) c.tint = clamp(0.5 + 0.42 * c.n2 + 0.15 * c.n1, 0, 1);
}
export function coverFar(c: FarCover, land: Land): void {
  c.wood = 0;
  c.tint = smooth(0.05, 0.4, land.sand(c.x, c.z));
  c.dry = clamp(c.dry + 0.25, 0, 1);
  c.rock = smooth(0.5, 0.85, c.slope) * (1 - c.tint);
}
