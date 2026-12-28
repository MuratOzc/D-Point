import { clamp, smooth } from '../../terrain/grid.ts';
import { CROPS, type Cover } from '../../terrain/ground.ts';
import type { Noise } from '../../terrain/noise.ts';
import { PARK, SQUARE, STATION, TAG, WORKS, type Layout } from './layout.ts';

const BEET = CROPS.indexOf('beet');
export const inPark = (x: number, z: number): number => 1 - smooth(0.86, 1.06, Math.max(Math.abs(x - PARK.x - 26) / 100, Math.abs(z - PARK.z) / 74));
const box = (x: number, z: number, cx: number, cz: number, hx: number, hz: number, soft: number) => 1 - smooth(0, soft, Math.max(Math.abs(x - cx) - hx, Math.abs(z - cz) - hz));

export function cover(c: Cover, L: Layout, n: Noise): void {
  const { x, z } = c, town = Math.max(L.town(x, z), 1 - smooth(1180, 1300, Math.hypot(x, z))), park = inPark(x, z), patch = n.n(x / 23 + 40, z / 23), fine = n.n(x / 7, z / 7 + 9), yard = box(x, z, 492, 0, 66, 300, 16), works = box(x, z, WORKS.x - 10, WORKS.z, 100, 128, 14), forecourt = box(x, z, STATION.x - 56, STATION.z, 24, 70, 5), square = 1 - smooth(46, 56, Math.hypot(x - SQUARE.x, z - SQUARE.z)), ash = Math.max(yard, works), open = town * (1 - park);
  let green = 0;
  c.crop = c.plough = c.litter = 0;
  if (town > 0.02) {
    const court = smooth(0.28, 0.42, n.n(x / 41 + 7, z / 41 - 3) + 0.12 * fine) * (1 - ash), paved = Math.max(square, forecourt, court * 0.9, works * smooth(0.1, 0.4, patch + 0.7 * fine));
    c.pave = open * clamp(paved - 0.8 * smooth(0.08, 0.36, n.n(x / 4.3, z / 4.3 + 31) + 0.45 * patch), 0, 1);
    c.litter = open * clamp(0.25 + 0.9 * patch + 0.5 * fine - 0.5 * ash, 0, 0.8);
    c.dirt = Math.max(open * 0.62, park * (0.25 + smooth(-0.1, 0.4, patch)));
    c.plough = open * ash * clamp(0.62 + 0.8 * patch + 0.4 * fine, 0, 1);
    c.gravel = Math.max(c.gravel, open * 0.7 * smooth(0.15, 0.5, -patch + 0.3 * fine));
    let camp = 0;
    for (const p of L.yards) if (Math.abs(x - p.x) < 70 && Math.abs(z - p.z) < 70) camp = Math.max(camp, 1 - smooth(38, 52, Math.hypot(x - p.x, z - p.z) + 6 * fine));
    if (camp > 0) { c.litter *= 1 - camp; c.pave = Math.max(c.pave * (1 - camp), camp * smooth(0, 0.3, patch) * 0.8); c.gravel = Math.max(c.gravel, 0.75 * camp); }
    const wild = smooth(-0.34, 0.06, n.n(x / 46 + 11, z / 46) + 0.3 * patch + 0.2 * fine) * smooth(3, 9, c.edge) * (1 - ash) * (1 - Math.max(square, forecourt, camp));
    c.pave *= 1 - 0.85 * wild; c.gravel *= 1 - 0.8 * wild; c.litter *= 1 - 0.75 * wild; c.dirt *= 1 - 0.55 * wild;
    if (c.tag === TAG.lawn) { c.pave = c.gravel = c.litter = 0; c.dirt = 0.25; }
    if (c.tag === TAG.bed) { c.crop = 1; c.kind = BEET; c.pave = c.gravel = c.litter = c.dirt = 0; }
    if (c.tag === TAG.dug) { c.plough = 1; c.pave = c.gravel = c.litter = c.dirt = 0; }
    if (c.tag === TAG.court) { c.pave = clamp(0.62 - 0.9 * patch - 0.6 * fine, 0, 0.8); c.dirt = 0.6; c.gravel = 0; c.litter = 0.15; }
    green = c.tag === TAG.lawn ? 0.9 : c.tag === TAG.court ? 0.6 * (1 - c.pave) * smooth(-0.1, 0.3, fine) : c.tag === 0 ? 0.85 * wild * open : 0;
    if (c.tag === TAG.rubble) { c.litter = 1; c.dirt = 0.1; c.pave = c.gravel = 0; }
    if (c.tag === TAG.crater) { c.dirt = 1; c.mud = 0.35; c.litter = 0.3; c.pave = c.gravel = c.plough = 0; }
    if (c.tag === TAG.coal) { c.plough = 1; c.dirt = c.pave = c.litter = c.gravel = 0; }
    if (c.tag === TAG.slag) { c.plough = clamp(0.5 + patch + fine * 0.5, 0, 1); c.gravel = 0.8; c.pave = c.litter = 0; }
  }
  if (c.shore < 0) { c.pave = c.litter = c.plough = 0; c.gravel = 0.2; c.mud = 0.9; c.dirt = 0.4; }
  c.grass = town > 0.5 ? clamp((park * 0.75 + 0.3 * smooth(0.1, 0.5, n.n(x / 17, z / 17 + 60)) * open) * (1 - c.pave) * (1 - 0.8 * c.litter) * (1 - c.plough), 0, 1) : -1;
  if (green > 0) c.grass = Math.max(c.grass, green);
  c.tint = 0.5 + 0.25 * c.n2 + 0.15 * c.n3;
}
