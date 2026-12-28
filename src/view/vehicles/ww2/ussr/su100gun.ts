import type { V3 } from '../../../../core/types/ids.ts';
import { SU100, su100Front } from '../../../../content/ww2/ussr/su100.ts';
import { castSkin, lidSkin, smoothRing, type Shop } from '../shop.ts';

const [X, Y] = SU100.gun, MID = X + 0.045;

function cover(s: Shop) {
  const arc = (r: number, d: number, y: number): V3[] => [...Array.from({ length: 13 }, (_, i): V3 => { const a = (i / 12) * Math.PI; return [MID + Math.cos(a) * r, y, 2.0 + Math.sin(a) * d]; }), [MID - r, y, 1.88], [MID + r, y, 1.88]];
  const top = arc(0.36, 0.4, 1.992), brim = arc(0.425, 0.47, 1.885), low = top.map((p): V3 => [p[0], p[1] - 0.034, p[2]]), inner = arc(0.392, 0.435, 1.88);
  for (const g of [lidSkin([...top].reverse()), castSkin([brim, top].map((r) => [...r].reverse()), 1, 1).toNonIndexed(), castSkin([low, inner].map((r) => [...r].reverse()), 1, 1).toNonIndexed(), lidSkin(low), castSkin([inner, brim].map((r) => [...r].reverse()), 1, 1).toNonIndexed()]) s.add('hull', 'paint', g);
  for (const k of [-0.19, 0.19]) s.rod('paint', [MID + k - 0.07, 1.995, 1.87], [MID + k + 0.07, 1.995, 1.87], 0.018, 7);
}

export function su100Mount(s: Shop, lean: number): void {
  s.at([X, 1.535, su100Front(1.535)], [lean, 0, 0], () => {
    const edge = (q: number, y: number): V3[] => smoothRing(([[-0.46, -0.52], [-0.4, -0.63], [0.44, -0.63], [0.52, -0.54], [0.52, 0.32], [0.38, 0.55], [0.14, 0.64], [-0.12, 0.64], [-0.34, 0.54], [-0.46, 0.32]] as const).map(([a, b]): V3 => [a * q, y, b * q]), 3).reverse();
    s.add('hull', 'cast', castSkin([edge(1, 0), edge(1, 0.045), edge(0.985, 0.055), edge(0.02, 0.055)], 1, 1).toNonIndexed());
    for (const [a, b] of [[-0.35, -0.585], [-0.17, -0.585], [0.02, -0.585], [0.21, -0.585], [0.39, -0.585], [-0.415, -0.45], [-0.415, -0.24], [-0.415, -0.03], [-0.415, 0.16], [-0.37, 0.4], [-0.2, 0.575], [0.01, 0.6], [0.22, 0.56], [0.41, 0.38], [0.47, -0.48]] as const) s.bolt([a, 0.05, b], [0, 1, 0], 0.03, 0.026);
  });
  const ring = (z: number, w: number, top: number, low: number): V3[] => Array.from({ length: 24 }, (_, i): V3 => {
    const a = (i / 12) * Math.PI, c = Math.cos(a), q = Math.sin(a), p = 0.66;
    return [MID + Math.sign(c) * Math.abs(c) ** p * w, Y + (q > 0 ? q ** p * (top - Y) : -((-q) ** p) * (Y - low)), z];
  });
  s.add('hull', 'cast', castSkin([ring(1.46, 0.415, 1.93, 1.15), ring(1.8, 0.42, 1.945, 1.15), ring(2.08, 0.42, 1.945, 1.15), ring(2.22, 0.395, 1.9, 1.18), ring(2.25, 0.36, 1.85, 1.22), ring(2.15, 0.34, 1.83, 1.24)], 1, 2));
  cover(s);
  s.eye([MID, 1.95, 1.83], [0, 0, 0], 0.05, 0.02, 'cast');
}

export function piece(s: Shop, muzzle: number): void {
  s.into('gun', () => {
    const ring = (z: number, w: number, up: number, low: number, dx: number): V3[] => Array.from({ length: 28 }, (_, i): V3 => { const a = (i / 14) * Math.PI, c = Math.cos(a), q = Math.sin(a), p = 0.86; return [dx + Math.sign(c) * Math.abs(c) ** p * w, q > 0 ? q ** p * up : -((-q) ** p) * low, z]; });
    s.add('gun', 'cast', castSkin([ring(0.2, 0.39, 0.36, 0.35, 0.05), ring(0.34, 0.395, 0.37, 0.35, 0.05), ring(0.45, 0.35, 0.345, 0.315, 0.04), ring(0.54, 0.275, 0.285, 0.25, 0.015), ring(0.63, 0.22, 0.225, 0.21, 0), ring(0.71, 0.192, 0.195, 0.19, 0), ring(0.755, 0.185, 0.185, 0.185, 0), ring(0.762, 0.1, 0.1, 0.1, 0)], 1, 2));
    const lump = (c: V3, r: V3) => { s.at(c, [0, 0, 0], () => { s.turn('cast', Array.from({ length: 9 }, (_, i): [number, number] => { const a = (i / 8 - 0.5) * Math.PI; return [Math.max(0.0001, Math.cos(a)), Math.sin(a)]; }), 18); }, r); };
    lump([0.26, -0.01, 0.3], [0.185, 0.29, 0.225]);
    lump([-0.02, -0.27, 0.36], [0.24, 0.12, 0.2]);
    for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; s.rod('cast', [Math.cos(a) * 0.175, Math.sin(a) * 0.175, 0.63], [Math.cos(a) * 0.175, Math.sin(a) * 0.175, 0.775], 0.037, 9, 0.032).bolt([Math.cos(a) * 0.175, Math.sin(a) * 0.175, 0.775], [0, 0, 1], 0.022, 0.018); }
    s.lathe('gun', 'cast', [[0.04, 0.44], [0.038, 0.53], [0.026, 0.533]], [0.27, 0.02, 0], 12).lathe('gun', 'dark', [[0.027, 0.529], [0, 0.529]], [0.27, 0.02, 0], 10);
    s.path('cast', [[0, 0.24, 0.6], [0, 0.3, 0.62], [0, 0.32, 0.55], [0, 0.29, 0.49]], 0.02, 7, 0.4);
  });
  s.lathe('barrel', 'paint', [[0.132, 0.72], [0.13, 0.78], [0.1, 1.15], [0.097, 1.16], [0.069, muzzle - 0.1], [0.073, muzzle - 0.095], [0.073, muzzle - 0.01], [0.069, muzzle], [0.05, muzzle]], 28);
  s.lathe('barrel', 'dark', [[0.05, muzzle], [0.05, muzzle - 0.4], [0, muzzle - 0.4]], 18);
}
