import { Kit, mat, type Mat, type P3 } from './kit.ts';

export const M = {
  plaster: (h: number) => mat('plaster', 3, h), worn: (h = 0xffffff) => mat('plaster_worn', 3, h), mossy: (h = 0xffffff) => mat('plaster_moss', 3, h),
  brick: mat('brick', 2.8), stone: mat('stone', 2.5), field: mat('fieldstone', 2.5), tile: mat('tile', 3.6), tileDark: mat('tile_dark', 3.6), slate: mat('slate', 2.5),
  planks: (h = 0xffffff) => mat('planks', 1.7, h), beam: (h = 0x8a7a68) => mat('beam', 0.9, h), concrete: mat('concrete', 3), trim: mat('concrete', 2.2, 0xe6ddca),
  corrugated: (h = 0xffffff) => mat('corrugated', 2, h, { m: 0.18 }), rust: mat('rust', 1.5, 0xc4b8ac, { m: 0.2 }), steel: (h: number, m = 0.2) => mat('rust', 3, h, { m }),
  zinc: mat('concrete', 2, 0x7d8488, { m: 0.2 }), dark: mat('beam', 2, 0x17130f), rubble: mat('rubble', 2.5),
};
interface Gable { L: number; R: number; y0: number; y1: number; over?: number; ends?: number; sag?: number; thick?: number; lod: number; barge?: Mat | null; ridge?: Mat | null; soffit?: Mat; }

export function gableRoof(k: Kit, m: Mat, g: Gable): void {
  const over = g.over ?? 0.4, L = g.L + (g.ends ?? 0.28), run = g.R + over, pitch = (g.y1 - g.y0) / g.R, yE = g.y0 - over * pitch, sag = g.sag ?? 0.12, th = g.thick ?? 0.13, slope = Math.hypot(run, g.y1 - yE), nu = g.lod ? 1 : 8, nv = g.lod ? 1 : 4;
  const at = (s: number, dy: number) => (u: number, v: number): P3 => [s * (2 * u - 1) * L, yE + (g.y1 - yE) * v - sag * 4 * u * (1 - u) * (0.35 + 0.65 * v) - 0.06 * Math.sin(v * Math.PI) + dy, s * run * (1 - v)];
  const eave = g.soffit ?? M.beam(0x5e5144);
  for (const s of [1, -1]) {
    k.sheet(nu, nv, at(s, th), m, { size: [2 * L, slope], off: [s * 0.21, 0] });
    k.sheet(nu, g.lod ? 1 : 2, at(s, -0.02), eave, { size: [2 * L, slope], flip: true, ao: 0.5 });
    const f = at(s, 0);
    for (let i = 0; i < nu; i++) {
      const a = f(i / nu, 0), b = f((i + 1) / nu, 0);
      k.poly([[a[0], a[1] - 0.02, a[2]], [b[0], b[1] - 0.02, b[2]], [b[0], b[1] + th, b[2]], [a[0], a[1] + th, a[2]]], m, { ao: 0.7 });
    }
    for (const u of [0, 1]) for (let j = 0; j < nv; j++) {
      const a = f(u, j / nv), b = f(u, (j + 1) / nv), q: P3[] = [[a[0], a[1] - 0.02, a[2]], [b[0], b[1] - 0.02, b[2]], [b[0], b[1] + th, b[2]], [a[0], a[1] + th, a[2]]];
      k.poly(u ? q : q.reverse(), eave);
      if (g.barge && !g.lod) { const o = (a[0] > 0 ? 1 : -1) * 0.02; k.beam([a[0] + o, a[1] - 0.04, a[2]], [b[0] + o, b[1] - 0.04, b[2]], 0.05, 0.24, g.barge, { caps: j === 0 }); }
    }
  }
  if (g.ridge && !g.lod) {
    const pts: P3[] = [], f = at(1, th - 0.02);
    for (let i = 0; i <= 8; i++) pts.push(f(i / 8, 1));
    k.tube(pts, 0.13, 7, g.ridge);
  }
}
export const chimney = (k: Kit, x: number, z: number, y0: number, y1: number, m: Mat, w = 0.75, d = 0.6, lod = 0): void => {
  k.box(x, (y0 + y1) / 2, z, w, y1 - y0, d, m, { skip: 'y' });
  if (lod) return;
  k.box(x, y1 - 0.34, z, w + 0.12, 0.1, d + 0.12, m);
  k.box(x, y1 + 0.04, z, w + 0.18, 0.1, d + 0.18, M.trim);
  for (const s of [-1, 1]) k.tube([[x + s * w * 0.24, y1 + 0.08, z], [x + s * w * 0.24, y1 + 0.42, z]], [0.12, 0.09], 7, M.tile);
};
