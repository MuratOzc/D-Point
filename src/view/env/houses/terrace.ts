import type { V3 } from '../../../core/types/ids.ts';
import { LOST, type Shell } from './shell.ts';
import type { Site } from './site.ts';
import { BEAM, surf } from './surfaces.ts';
import { dice } from './torn.ts';

const UP: V3 = [0, 1, 0], CLOTH = [0xf4f1ea, 0xe9e4d8, 0x5f86a4, 0xb8503c, 0xd9a648, 0x6f8f6a, 0xf0ead8].map((hex) => surf('stucco', { hex, k: 1.45 }));
const RUG = [0x8c2f28, 0x27486a, 0xa8622c, 0x5a2f3a].map((hex) => surf('stucco', { hex, k: 1.1 })), BORDER = surf('stucco', { hex: 0xe8d6a8, k: 1.2 });
const CLAY = [0xb5663c, 0xc98a58, 0xd8c4a0].map((hex) => surf('stucco', { hex })), ROPE = surf('zinc', { hex: 0x3a3630, k: 0.5 }), REED = surf('thatch', { hex: 0xd8c08a, k: 0.9 });
type Spot = (u: number, v: number, h?: number) => V3;

function washing(k: Shell, at: Spot, long: number, v: number, rnd: () => number) {
  for (const e of [-1, 1]) k.beam(at((e * long) / 2, v), at((e * long) / 2, v, 1.9), 0.06, 0.06, [1, 0, 0], BEAM);
  k.beam(at(-long / 2, v, 1.82), at(long / 2, v, 1.82), 0.015, 0.015, UP, ROPE, { caps: false });
  for (let u = -long / 2 + 0.2; u < long / 2 - 0.5;) {
    const wide = 0.4 + 0.7 * rnd(), deep = 0.6 + 0.6 * rnd(), sway = (rnd() - 0.5) * 0.2, sf = CLOTH[Math.floor(rnd() * CLOTH.length)]!, e = Math.min(long / 2 - 0.1, u + wide), a = at(u, v, 1.82), b = at(e, v, 1.82), c = at(e, v + sway, 1.82 - deep), d = at(u, v + sway, 1.82 - deep), n = at(0, 1), o = at(0, 0);
    for (const z of [1, -1]) k.poly([a, b, c, d], sf, { face: [(n[0] - o[0]) * z, 0, (n[2] - o[2]) * z] });
    u = e + 0.06 + 0.2 * rnd();
  }
}
function shade(k: Shell, at: Spot, a: number, b: number, rnd: () => number) {
  const sf = rnd() < 0.5 ? REED : CLOTH[Math.floor(rnd() * CLOTH.length)]!, high = 2.05 + 0.2 * rnd(), top = (u: number, v: number) => at(u, v, high - 0.12 * (v / b + 1));
  for (const u of [-a, a]) for (const v of [-b, b]) k.beam(at(u, v), top(u, v), 0.09, 0.09, [1, 0, 0], BEAM, { caps: false });
  const roof = [top(-a - 0.2, -b - 0.2), top(a + 0.2, -b - 0.2), top(a + 0.2, b + 0.2), top(-a - 0.2, b + 0.2)];
  k.poly(roof, sf, { face: UP }); k.poly(roof, sf, { face: [0, -1, 0], ao: 0.6 });
}
function rug(k: Shell, at: Spot, a: number, b: number, rnd: () => number) {
  const flat = (u: number, v: number, h: number, sf: typeof BORDER) => k.poly([at(-u, -v, h), at(u, -v, h), at(u, v, h), at(-u, v, h)], sf, { face: UP });
  flat(a, b, 0.012, BORDER); flat(a - 0.1, b - 0.1, 0.02, RUG[Math.floor(rnd() * RUG.length)]!);
}
function jar(k: Shell, p: V3, r: number, sf: typeof BORDER) {
  k.lathe(p[0], p[2], [[p[1], r * 0.55], [p[1] + r * 1.1, r], [p[1] + r * 1.9, r * 0.85], [p[1] + r * 2.4, r * 0.42], [p[1] + r * 2.65, r * 0.55]], 8, sf, { lid: true });
}

/** What people keep on a flat roof: washing, a shade, rugs, jars. */
export function terraces(site: Site): void {
  const { k, shape } = site;
  for (const { id, cell } of site.cells) {
    const f = cell.form;
    if (id === LOST || f.t !== 'floor' || !f.deck || (f.cover !== 'adobe' && f.cover !== 'plaster')) continue;
    const hx = (f.x1 - f.x0) / 2 - 0.75, hz = (f.z1 - f.z0) / 2 - 0.75, cx = (f.x0 + f.x1) / 2, cz = (f.z0 + f.z1) / 2, rnd = dice(shape.seed, cx, cz, f.y, 77);
    const built = shape.walls.some((w) => !w.inner && w.levels[0]! > f.y - 0.4 && w.levels[0]! < f.y + 0.6 && [0, 0.5, 1].some((t) => Math.abs(w.o[0] + w.u[0] * w.length * t - cx) < hx + 0.75 && Math.abs(w.o[1] + w.u[1] * w.length * t - cz) < hz + 0.75));
    if (built || Math.min(hx, hz) < 0.7) continue;
    k.pen(id);
    const turn = hz > hx, a = Math.max(hx, hz), b = Math.min(hx, hz), at: Spot = (u, v, h = 0) => (turn ? [cx + v, f.y + h, cz + u] : [cx + u, f.y + h, cz + v]), pick = rnd(), v = (rnd() - 0.5) * b, side = rnd() < 0.5 ? -1 : 1;
    if (pick < 0.36) washing(k, at, Math.min(2 * a, 2.4 + 2.4 * rnd()), v, rnd);
    else if (pick < 0.6) { const w = Math.min(a, 1.3), d = Math.min(b, 1.1), off = side * (a - w) * 0.8, here: Spot = (u, z, h) => at(u + off, z, h); shade(k, here, w, d, rnd); rug(k, here, w * 0.8, d * 0.75, rnd); }
    else if (pick < 0.74) rug(k, (u, z, h) => at(u + side * a * 0.3, z + v * 0.4, h), 0.9, 0.6, rnd);
    if (rnd() < 0.7) for (let i = 0, n = 1 + Math.floor(rnd() * 3); i < n; i++) jar(k, at(-side * (a - 0.1 - 0.5 * i), (rnd() < 0.5 ? -1 : 1) * b), 0.17 + 0.12 * rnd(), CLAY[Math.floor(rnd() * CLAY.length)]!);
  }
}
