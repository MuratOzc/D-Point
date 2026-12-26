import type { V3 } from '../../../core/types/ids.ts';
import { drumOf } from '../../../world/structures/place.ts';
import type { Cell } from '../../../world/structures/types.ts';
import type { Shell } from './shell.ts';
import { surf, type Layer, type Surf } from './surfaces.ts';

const SKIN: Record<Cell['mat'], Layer> = { stone: 'ashlar', brick: 'brick', plaster: 'stucco', adobe: 'adobe', timber: 'timber', tile: 'tile', sheet: 'corrugated', concrete: 'concrete', glass: 'zinc' };

export function drawBlock(k: Shell, cell: Cell, f: Extract<Cell['form'], { t: 'block' }>, fine: boolean): void {
  const [w, h, d] = f.size, [x, , z] = cell.c, y = cell.c[1] - cell.h[1], c = Math.cos(cell.yaw), s = Math.sin(cell.yaw), S: Surf = surf(SKIN[cell.mat], { hex: f.tint ?? 0xffffff, slot: f.tint === null && cell.mat !== 'timber' && cell.mat !== 'sheet' ? 'wall' : 'none' });
  const p = (a: number, b: number, e: number): V3 => [x + a * c + e * s, y + b + e * cell.slope, z - a * s + e * c], up: V3 = [0, 1, 0], side: V3 = [c, 0, -s];
  switch (f.look) {
    case 'fitted': return;
    case 'lattice': {
      const L = cell.mat === 'timber' ? surf('timber', { k: 1.1 }) : surf('zinc', { k: 0.45 }), t = Math.max(0.09, w * 0.4), solid = w < 0.6;
      if (solid) { k.beam(p(0, 0, 0), p(0, h, 0), t * 1.3, t * 1.3, side, L); if (fine) for (const [a, b] of [[-1, 1], [1, -1]]) k.beam(p(a! * w * 0.5, h * 0.08, 0), p(b! * w * 0.5, h * 0.92, 0), 0.05, 0.05, side, L, { caps: false }); return; }
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.beam(p((a! * (w - 0.1)) / 2, 0, (b! * (d - 0.1)) / 2), p((a! * (w - 0.1)) / 2, h, (b! * (d - 0.1)) / 2), 0.1, 0.1, side, L);
      const n = Math.max(1, Math.round(h / Math.max(w, 1)));
      for (let i = 0; i < n; i++) for (const [a, b, e, g] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
        const y0 = (h * i) / n, y1 = (h * (i + 1)) / n, q = (u: number, v: number, t0: number): V3 => p((u * (w - 0.1)) / 2, t0, (v * (d - 0.1)) / 2);
        k.beam(q(a!, b!, i % 2 ? y1 : y0), q(e!, g!, i % 2 ? y0 : y1), 0.06, 0.06, side, L, { caps: false }); k.beam(q(a!, b!, y1 - 0.04), q(e!, g!, y1 - 0.04), 0.07, 0.07, up, L, { caps: false });
      }
      return;
    }
    case 'tank': case 'pipe': {
      const M = surf(f.look === 'tank' ? 'corrugated' : 'zinc', { hex: f.tint ?? 0xffffff, k: 0.8 }), r = Math.min(w, d) / 2;
      if (drumOf(cell) === 'x') { const n = fine ? 14 : 8, R = h / 2; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, q = (g: number, e: number): V3 => p((e * w) / 2, R + Math.cos(g) * R, Math.sin(g) * R), m = (a + b) / 2, nn = (g: number): V3 => [Math.sin(g) * s, Math.cos(g), Math.sin(g) * c]; k.poly([q(a, -1), q(a, 1), q(b, 1), q(b, -1)], M, { face: nn(m), n: [nn(a), nn(a), nn(b), nn(b)], uv: [[-w / 2, a * R], [w / 2, a * R], [w / 2, b * R], [-w / 2, b * R]] }); for (const e of [-1, 1]) k.poly([p((e * w) / 2, R, 0), q(a, e), q(b, e)], M, { face: [c * e, 0, -s * e] }); } return; }
      k.lathe(x, z, [[y, r], [y + h, r], ...(f.last && f.look === 'tank' ? [[y + h + r * 0.18, r * 0.05] as const] : [])], fine ? 20 : 10, M);
      if (fine && f.look === 'tank') k.lathe(x, z, [[y + h * 0.5 - 0.05, r + 0.03], [y + h * 0.5 + 0.05, r + 0.03]], 20, surf('zinc', { k: 0.6 }), { lid: false });
      return;
    }
    case 'sandbags': {
      if (!fine) { k.box(x, y, z, w, h, d, cell.yaw, surf('adobe', { k: 0.9 })); return; }
      const rows = Math.max(1, Math.round(h / 0.2)), n = Math.max(1, Math.round(w / 0.5));
      for (let j = 0; j < rows; j++) for (let i = 0; i < n + (j % 2); i++) { const a = ((i + 0.5 - (j % 2) * 0.5) / n - 0.5) * w, g = ((i * 7 + j * 13) % 5) / 5 - 0.4, q = p(Math.max(-w / 2 + 0.2, Math.min(w / 2 - 0.2, a)), (j * h) / rows, 0); k.box(q[0], q[1], q[2], (w / n) * 0.98, (h / rows) * 1.04, d * (0.94 + g * 0.1), cell.yaw + g * 0.08, surf('adobe', { k: 0.8 + g * 0.2 }), { taper: 0.16 }); }
      return;
    }
    case 'awning': k.poly([p(-w / 2, h, -d / 2), p(w / 2, h, -d / 2), p(w / 2, 0, d / 2), p(-w / 2, 0, d / 2)], surf('stucco', { hex: f.tint ?? 0xb06040 }), { face: up }); k.poly([p(-w / 2, h - 0.03, -d / 2), p(w / 2, h - 0.03, -d / 2), p(w / 2, -0.03, d / 2), p(-w / 2, -0.03, d / 2)], surf('stucco', { hex: f.tint ?? 0xb06040, k: 0.6 }), { face: [0, -1, 0] }); return;
    case 'rail': {
      const I = surf('zinc', { hex: f.tint ?? 0xffffff, k: 0.35 }), n = Math.max(1, Math.round(w / 1.5));
      for (const e of [0.5, 1]) k.beam(p(-w / 2, h * e, 0), p(w / 2, h * e, 0), 0.05, 0.05, up, I);
      for (let i = 0; i <= n; i++) k.beam(p(((i / n) * 2 - 1) * (w / 2), 0, 0), p(((i / n) * 2 - 1) * (w / 2), h, 0), 0.05, 0.05, side, I, { caps: false });
      return;
    }
    case 'sail': {
      const W = surf('timber', { k: 0.8 }), tall = h > w, L = Math.max(w, h) / 2, B = Math.min(w, h) / 2, q = (a: number, b: number, e: number): V3 => (tall ? p(b, h / 2 + a, e) : p(a, h / 2 + b, e)), across = tall ? up : side, along = tall ? side : up, n = fine ? Math.round(L * 4) : 5;
      k.beam(q(-L, 0, 0), q(L, 0, 0), 0.2, 0.16, along, W);
      for (const b of [-B, B]) k.beam(q(-L, b, 0.05), q(L, b, 0.05), 0.07, 0.05, along, W);
      for (let i = 0; i <= n; i++) k.beam(q((i / n * 2 - 1) * L, -B, 0.05), q((i / n * 2 - 1) * L, B, 0.05), 0.06, 0.05, across, W, { caps: false });
      if (f.tint !== null) for (const g of [1, -1]) k.poly([q(-L, -B, 0.09 + g * 0.015), q(L, -B, 0.09 + g * 0.015), q(L, B, 0.09 + g * 0.015), q(-L, B, 0.09 + g * 0.015)], surf('stucco', { hex: f.tint }), { face: [s * g, 0, c * g] });
      return;
    }
    case 'column': k.box(x, y, z, w, h, d, cell.yaw, S); if (fine && f.last) k.box(x, y + h - 0.16, z, w * 1.35, 0.16, d * 1.35, cell.yaw, S, { foot: true }); if (fine && f.first) k.box(x, y, z, w * 1.3, 0.18, d * 1.3, cell.yaw, S); return;
    default: k.beam(p(0, h / 2, -d / 2), p(0, h / 2, d / 2), w, h, up, S);
  }
}
