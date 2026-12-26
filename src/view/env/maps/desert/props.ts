import type { PropKind } from '../../../../world/types.ts';
import { M } from '../../props/buildings.ts';
import { Kit, fitUv, fitting, mat, type Mat, type P3 } from '../../props/kit.ts';
import type { Maker, PropArt } from '../../props/registry.ts';
import { rag } from '../../props/yard.ts';

const h = (seed: number, i: number) => { const x = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453; return x - Math.floor(x); };
const MUD = M.worn(0xfae4d1), TRUNK = M.beam(0x7a6248), SACK = mat('plaster', 0.7, 0xb9a27a), TILE = mat('plaster', 1, 0x3f8a80);
const cloth = (hex: number) => mat('plaster', 0.9, hex);
const both = (k: Kit, nu: number, nv: number, f: (u: number, v: number) => P3, m: Mat, size: readonly [number, number], under = 0.55) => { k.sheet(nu, nv, f, m, { size }); k.sheet(nu, nv, f, m, { size, flip: true, ao: under }); };

const AWN = [[0xb9482e, 0xe8d8b4], [0x2f5a72, 0xe6d9ba], [0xc98a34, 0xdcc9a0], [0xe2d3ad, 0xcbb588], [0x4f6a4a, 0xe0cfa4]] as const;
const awning: Maker = (half, variant, seed, lod) => {
  const k = new Kit(), [hx, hy, hz] = half, [a, b] = AWN[variant % 5].map(cloth) as [Mat, Mat], n = Math.max(4, Math.round(hz / 0.36)), sag = 0.55 + 0.35 * h(seed, 2), lift = (h(seed, 5) - 0.5) * 0.5;
  const f = (x: number, w: number): P3 => { const t = x / hx, y = hy * 2 - sag * (1 - t * t) + lift * (w / hz) * (1 - t * t) + 0.05 * Math.sin(x * 2.3 + w * 3 + seed); return [x, y, w * (1 - 0.12 * (1 - Math.abs(t)))]; };
  for (let i = 0; i < n; i++) both(k, lod ? 4 : 12, 1, (u, v) => f((2 * u - 1) * (hx - 0.5), hz - ((i + v) * 2 * hz) / n), i & 1 ? a : b, [hx * 2, (2 * hz) / n], 0.62);
  for (const sx of [1, -1]) for (const sz of [1, 0, -1]) { const p = f(sx * (hx - 0.5), sz * hz * 0.98); k.beam(p, [sx * (hx + 0.4), p[1] + 0.35, p[2] * 1.05], 0.03, 0.03, SACK, { caps: false }); }
  return k;
};
const sabat: Maker = (half, variant, seed, lod) => {
  const k = new Kit(), [hx, hy, hz] = half, H = hy * 2, m = [MUD, M.worn(0xf6e6cc), M.worn(0xecdac8)][variant % 3], L = hx * 2;
  k.occ = (_x, y) => (y < 0.02 ? 0.5 : 1);
  k.box(0, H / 2 + 0.12, 0, L, H - 0.24, hz * 2, m, { skip: 'yxX' });
  k.box(0, 0.12, 0, L, 0.1, hz * 2 - 0.1, M.planks(0x6a543e), { along: 0 });
  for (let i = 0, n = Math.max(3, Math.round(hz * 2)); i < n; i++) k.beam([-hx, 0, -hz + 0.15 + (i * (2 * hz - 0.3)) / (n - 1)], [hx, 0.03, -hz + 0.15 + (i * (2 * hz - 0.3)) / (n - 1)], 0.17, 0.2, TRUNK, { ao: 0.7, seed: i });
  for (const s of [1, -1]) {
    k.push(0, 0, s * hz, s > 0 ? 0 : Math.PI);
    const w = 0.9;
    for (const x of L > 4.8 ? [-1.1, 1.1] : [0]) {
      k.box(x, 1.25, 0.02, w + 0.3, 1.45, 0.1, m, { skip: 'z' });
      k.poly([[x - w / 2, 0.72, 0.08], [x + w / 2, 0.72, 0.08], [x + w / 2, 1.8, 0.08], [x - w / 2, 1.8, 0.08]], { ...fitting(0x8a6a4a) }, { uv: fitUv('shutter') });
      if (!lod) k.box(x, 1.9, 0.12, w + 0.4, 0.1, 0.26, TRUNK, { along: 0, skip: 'z' });
    }
    if (!lod) for (let i = 0; i < 5; i++) k.beam([-hx + 0.5 + (i * (L - 1)) / 4, H - 0.42, -0.1], [-hx + 0.5 + (i * (L - 1)) / 4, H - 0.44, 0.42], 0.13, 0.13, TRUNK);
    k.box(0, H + 0.12, -0.12, L, 0.42 + 0.1 * h(seed, s + 3), 0.26, m, { skip: 'y' });
    k.pop();
  }
  return k;
};
const gatearch: Maker = (half, _variant, _seed, lod) => {
  const k = new Kit(), [hx, hy, hz] = half, H = hy * 2, stone = M.worn(0xd8b080), n = lod ? 8 : 20, spring = -1.7, crown = 1.5, open = hx - 0.95;
  k.occ = (_x, y, z) => (Math.abs(z) < hz - 0.3 && y < 1.4 ? 0.6 : 1);
  const curve = (i: number): [number, number] => { const t = (i / n) * 2 - 1, a = Math.abs(t); return [t * open, spring + (crown - spring) * Math.max(0, 1 - a ** 2.3) ** 0.55]; };
  for (let i = 0; i < n; i++) {
    const [x0, y0] = curve(i), [x1, y1] = curve(i + 1);
    for (const s of [1, -1]) { const z = s * hz; k.poly(s > 0 ? [[x0, y0, z], [x1, y1, z], [x1, H, z], [x0, H, z]] : [[x1, y1, z], [x0, y0, z], [x0, H, z], [x1, H, z]], stone); if (!lod) { const g = 0.42, d = s * (hz + 0.05), u0: P3 = [x0, y0, d], u1: P3 = [x1, y1, d], w1: P3 = [x1 * (1 + g / open), y1 + g * 0.9, d], w0: P3 = [x0 * (1 + g / open), y0 + g * 0.9, d]; k.poly(s > 0 ? [u0, u1, w1, w0] : [u1, u0, w0, w1], i & 1 ? mat('stone', 1.6, 0xead2a4) : mat('stone', 1.6, 0xc08a58)); } }
    k.poly([[x0, y0, -hz], [x1, y1, -hz], [x1, y1, hz], [x0, y0, hz]], stone, { ao: 0.75 });
  }
  for (const s of [1, -1]) { k.box(s * (hx - 0.45), spring / 2 - 1.9 + H / 2, 0, 1.0, H - spring + 3.8, hz * 2, stone); }
  for (const s of [1, -1]) { k.box(0, H - 0.95, s * (hz + 0.03), hx * 1.5, 0.5, 0.08, TILE); k.box(0, H - 0.05, s * (hz - 0.2), hx * 2, 1.3, 0.5, stone); for (let x = -hx + 0.6; x < hx; x += 1.7) k.box(x, H + 1.0, s * (hz - 0.2), 0.95, 0.85, 0.5, stone, { taper: 0.25, skip: 'y' }); }
  if (!lod) for (let x = -open + 0.7; x < open; x += 1.5) k.beam([x, H - 1.5, -hz - 0.4], [x, H - 1.5, hz + 0.4], 0.16, 0.16, TRUNK);
  return k;
};
export const ARID_ART: Partial<Record<PropKind, PropArt>> = {
  awning: { make: awning, wreck: rag, range: [80, 900] },
  sabat: { make: sabat, range: [90, 1500] },
  gatearch: { make: gatearch, range: [140, 3000] },
};
