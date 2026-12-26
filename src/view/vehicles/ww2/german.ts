import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { polyNormal } from '../../../content/blueprint.ts';
import type { MatKey } from '../kit.ts';
import type { Shop } from './shop.ts';

export const paste = (p: ArmorPlate): MatKey | undefined => (p.material !== 'cast' && Math.abs(polyNormal(p.verts)[1]) < 0.7 ? 'zimm' : undefined);
export function brake(s: Shop, z1: number, r: number, bore: number, len = 0.42): void {
  const z0 = z1 - len, a = z0 + len * 0.3, b = z0 + len * 0.47, c = z0 + len * 0.72, d = z0 + len * 0.86, g = 'barrel' as const;
  s.lathe(g, 'paint', [[r * 0.72, z0], [r * 0.8, z0 + 0.012], [r * 0.82, z0 + len * 0.14], [r * 1.16, a - 0.01], [r * 1.18, a], [r * 1.1, a + 0.012], [bore, a + 0.03]], 26);
  s.lathe(g, 'paint', [[bore, b - 0.012], [r * 0.95, b], [r * 1.22, c - 0.03], [r * 1.24, c - 0.01], [r * 1.12, c], [bore, c + 0.02]], 26);
  s.lathe(g, 'paint', [[bore, d - 0.02], [r * 1.06, d], [r * 1.12, d + 0.01], [r * 1.12, z1 - 0.008], [r * 1.04, z1], [bore, z1]], 26);
  for (const k of [1, -1]) s.box(g, 'paint', [0, k * r * 0.95, (a + z1) / 2 - 0.02], [r * 0.9, r * 0.26, z1 - a - 0.03], 0.012);
  s.lathe(g, 'dark', [[bore * 1.02, a], [bore * 1.02, z1 - 0.02]], 14).lathe(g, 'dark', [[bore, z1 - 0.001], [bore, z1 - 0.3], [0, z1 - 0.3]], 14);
}
export function cupola(s: Shop, c: V3, r: number, h: number, ring = true): void {
  s.at(c, () => {
    s.turn('cast', [[r * 1.08, -0.02], [r * 1.06, 0.02], [r, 0.04], [r * 0.97, h * 0.5], [r * 0.9, h * 0.92], [r * 0.82, h], [r * 0.7, h]], 32);
    s.turn('paint', [[r * 0.7, h - 0.01], [r * 0.7, h + 0.018], [r * 0.66, h + 0.028], [0, h + 0.032]], 26);
    for (let i = 0; i < 7; i++) s.at([0, 0, 0], [0, (i / 7) * Math.PI * 2, 0], () => {
      s.slab('cast', [0, h * 0.62, r * 0.96], [r * 0.52, h * 0.42, 0.1], [-0.25, 0, 0], 0.02).slab('lens', [0, h * 0.58, r * 0.96 + 0.052], [r * 0.34, h * 0.18, 0.012], [-0.25, 0, 0]);
    });
    if (ring) s.turn('dark', [[r * 0.8, h + 0.028], [r * 0.83, h + 0.04], [r * 0.8, h + 0.052], [r * 0.77, h + 0.04], [r * 0.8, h + 0.028]], 28);
    s.turn('paint', [[0.045, h + 0.03], [0.045, h + 0.07], [0, h + 0.075]], 10, [-r * 0.36, 0, -r * 0.42]);
    s.handle([0.08, h + 0.03, 0.06], [-0.08, h + 0.03, 0.06], [0, 1, 0], 0.035);
  });
}
export function kugelblende(s: Shop, c: V3, tilt: number, r = 0.19): void {
  s.at(c, [tilt, 0, 0], () => {
    s.turn('cast', [[r * 1.3, 0], [r * 1.28, 0.025], [r * 1.05, 0.05], [r, 0.07], [r * 0.93, r * 0.62], [r * 0.66, r * 0.95], [r * 0.32, r * 1.1], [0, r * 1.12]], 26);
    for (let i = 0; i < 6; i++) s.bolt([Math.cos(i * 1.047) * r * 1.18, 0.034, Math.sin(i * 1.047) * r * 1.18], [0, 1, 0], 0.014);
  });
}
export function mg34Barrel(s: Shop, c: V3, dir: V3, len = 0.34): void {
  const at = (t: number): V3 => [c[0] + dir[0] * t, c[1] + dir[1] * t, c[2] + dir[2] * t];
  s.rod('dark', c, at(len * 0.72), 0.021, 9).rod('steel', at(len * 0.72), at(len), 0.013, 7);
  for (let i = 1; i < 5; i++) s.rod('steel', at(len * 0.13 * i), at(len * 0.13 * i + 0.018), 0.0225, 9);
}
export function stack(s: Shop, c: V3, h: number, shield: boolean): void {
  s.at(c, () => {
    s.turn('cast', [[0.13, -0.12], [0.125, 0.02], [0.1, 0.06]], 16);
    s.turn('rust', [[0.075, 0], [0.078, h * 0.86], [0.075, h]], 14).turn('dark', [[0.066, h], [0.066, h - 0.06], [0, h - 0.06]], 12);
    if (shield) {
      const n = 7;
      for (let i = 0; i < n; i++) { const a = Math.PI + ((i / (n - 1)) * 2 - 1) * 1.35; s.slab('paint', [Math.sin(a) * 0.155, h * 0.5, Math.cos(a) * 0.155], [0.075, h * 0.86, 0.006], [0, a, 0]); }
      s.turn('cast', [[0.12, h * 0.99], [0.125, h * 1.03], [0.09, h * 1.09], [0, h * 1.1]], 14);
    }
  });
}
export function notek(s: Shop, c: V3): void {
  s.at(c, () => {
    s.rod('paint', [0, -0.16, 0], [0, 0, 0], 0.014, 6);
    s.lathe('hull', 'paint', [[0, -0.09], [0.05, -0.075], [0.075, -0.02], [0.078, 0.05], [0.07, 0.055]], [0, 0.02, 0], 14);
    s.slab('dark', [0, 0.012, 0.05], [0.12, 0.05, 0.014]).slab('lens', [0, 0.0, 0.058], [0.09, 0.018, 0.006]);
  });
}
export function linkRack(s: Shop, c: V3, rot: V3, n: number, pitch: number, link: () => void, bar: MatKey = 'paint'): void {
  s.at(c, rot, () => {
    for (let i = 0; i < n; i++) s.at([0, 0.035, (i - (n - 1) / 2) * pitch], [Math.PI, 0, 0], link);
    s.slab(bar, [0, 0.075, 0], [0.05, 0.012, n * pitch + 0.08]);
  });
}
