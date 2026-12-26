import type { V3 } from '../../../core/types/ids.ts';
import type { MatKey } from '../kit.ts';
import type { Detailer } from './detail.ts';
import { cross3, mid3, sub3, unit3 } from './soup.ts';

const UP: V3 = [0, 1, 0], HALF = Math.PI / 2;

export function hinge(d: Detailer, c: V3, len: number, rot: V3 = [0, 0, 0], r = 0.013): void {
  d.place(c, rot, () => {
    d.turned('paint', [[0, -len / 2], [r, -len / 2], [r, len / 2], [0, len / 2]], [0, r, 0], [0, HALF, 0], 6);
    d.turned('dark', [[r * 1.05, -0.003], [r * 1.05, 0.003]], [0, r, 0], [0, HALF, 0], 6);
    for (const z of [-1, 1]) d.block('paint', [z * len * 0.22, 0, z * r * 2.2], [len * 0.42, 0.008, r * 3.4], { ch: 0 });
  });
}
export function latch(d: Detailer, c: V3, rot: V3 = [0, 0, 0], s = 1): void {
  d.place(c, rot, () => { d.block('paint', [0, 0, 0], [0.036 * s, 0.014 * s, 0.075 * s], { ch: 0.004 }).block('steel', [0, 0.013 * s, 0.012 * s], [0.016 * s, 0.012 * s, 0.05 * s], { ch: 0 }).bx('dark', [0, 0.012 * s, -0.045 * s], [0.026 * s, 0.022 * s, 0.012 * s]); });
}
export function eye(d: Detailer, c: V3, yaw = 0, s = 1): void {
  d.place(c, [0, yaw, 0], () => { d.block('paint', [0, 0, 0], [0.09 * s, 0.012 * s, 0.09 * s]).wire('paint', [[-0.032 * s, 0.005, 0], [-0.03 * s, 0.05 * s, 0], [0, 0.072 * s, 0], [0.03 * s, 0.05 * s, 0], [0.032 * s, 0.005, 0]], 0.012 * s, 5, 1); });
}
export function scope(d: Detailer, c: V3, yaw = 0, w = 0.15, h = 0.085): void {
  d.place(c, [0, yaw, 0], () => {
    d.prism('paint', [[-0.055, 0], [0.05, 0], [0.05, h * 0.35], [0.036, h * 0.94], [0.02, h], [-0.055, h]], 0, w, 0.005);
    d.pane([0, h * 0.63, 0.036], w * 0.74, h * 0.42, { rot: [-0.2, 0, 0], rim: 0.007, depth: 0.014 });
  });
}
export interface HatchPlan { h?: number; scopes?: number; arc?: [number, number]; hinge?: number; pad?: boolean; }
export function hatch(d: Detailer, c: V3, r: number, o: HatchPlan = {}): void {
  const h = o.h ?? 0.06, [a0, a1] = o.arc ?? [-Math.PI, Math.PI], n = o.scopes ?? 0;
  d.place(c, () => {
    d.vase('paint', [[r * 1.16, 0], [r * 1.16, h * 0.55], [r * 1.12, h], [r * 1.015, h]], 26).vase('dark', [[r * 1.015, h], [r * 1.0, h - 0.014], [r * 0.985, h - 0.014], [r * 0.985, h]], 26);
    d.vase('paint', [[r * 0.985, h - 0.01], [r * 0.985, h + 0.02], [r * 0.95, h + 0.032], [r * 0.72, h + 0.036], [r * 0.68, h + 0.05], [0, h + 0.056]], 26);
    if (n < 2) d.boltRing([0, h * 0.55, 0], r * 1.135, 12, 0.012);
    d.place([0, h, 0], [0, o.hinge ?? Math.PI, 0], () => {
      d.both(() => { d.block('paint', [r * 0.36, 0.028, r * 0.78], [0.06, 0.022, r * 0.55], { ch: 0.005 }).block('paint', [r * 0.36, -h * 0.4, r * 1.13], [0.085, h * 0.4 + 0.045, 0.07], { ch: 0.006 }).nut([r * 0.36, 0.05, r * 0.62], 0.012); });
      d.rod('steel', [-r * 0.5, 0.03, r * 1.13], [r * 0.5, 0.03, r * 1.13], 0.015, 8);
      for (let i = 0; i < 5; i++) d.rod('dark', [r * (-0.2 + i * 0.1) - 0.008, 0.03, r * 1.13], [r * (-0.2 + i * 0.1) + 0.008, 0.03, r * 1.13], 0.022, 8);
      d.handle([0, 0.046, -r * 0.5], 0.15, 0.04).block('paint', [0, 0.03, -r * 0.92], [0.05, 0.02, 0.05]);
      if (o.pad) d.block('rubber', [0, 0.05, 0.02], [r * 0.7, 0.012, r * 0.55]);
    });
    for (let i = 0; i < n; i++) { const a = a0 + ((i + 0.5) / n) * (a1 - a0); scope(d, [Math.sin(a) * r * 1.27, 0.004, Math.cos(a) * r * 1.27], a, 0.14, h + 0.045); }
  });
}
export function headlamp(d: Detailer, c: V3, r: number, rot: V3 = [0, 0, 0]): void {
  d.place(c, rot, () => {
    d.turned('paint', [[0, -r * 1.2], [r * 0.9, -r * 0.7], [r * 1.08, r * 0.1], [r * 1.12, r * 0.34], [r * 0.96, r * 0.34], [r * 0.94, r * 0.1]], 13);
    d.turned('steel', [[r * 0.94, r * 0.12], [0, -r * 0.4]], 13).turned('lamp', [[r * 0.95, r * 0.16], [0, r * 0.3]], 13);
  });
}
export function lampGroup(d: Detailer, w = 0.4, bars = 3): void {
  d.block('paint', [0, 0, -0.03], [w * 0.96, 0.05, 0.17]);
  headlamp(d, [-w * 0.25, 0.115, 0.01], 0.062); headlamp(d, [w * 0.12, 0.108, 0.01], 0.05);
  d.block('dark', [w * 0.38, 0.05, 0.0], [0.05, 0.05, 0.07]).pane([w * 0.38, 0.078, 0.035], 0.032, 0.028, { rim: 0.006, depth: 0.01, glass: 'redlamp' });
  for (let i = 0; i < bars; i++) { const x = -w / 2 + (w * i) / (bars - 1); d.wire('paint', [[x, 0, 0.17], [x, 0.17, 0.145], [x, 0.198, 0.09], [x, 0.198, -0.05], [x, 0, -0.14]], 0.0095, 5); }
  for (const [y, z] of [[0.19, 0.115], [0.085, 0.158]] as const) d.rod('paint', [-w / 2, y, z], [w / 2, y, z], 0.0085, 5);
}
export function tailLamp(d: Detailer, c: V3, w = 0.2): void {
  d.place(c, [0, Math.PI, 0], () => {
    d.stand([0, 0, 0], [0, 0, 1], () => { d.block('paint', [0, 0, 0], [w, 0.055, 0.13]); }, UP);
    d.pane([-w * 0.24, 0, 0.05], 0.06, 0.05, { rim: 0.008, depth: 0.014, glass: 'redlamp' }).pane([w * 0.2, 0.018, 0.05], 0.05, 0.028, { rim: 0.006, depth: 0.012 }).pane([w * 0.2, -0.028, 0.05], 0.05, 0.022, { rim: 0.006, depth: 0.012, glass: 'redlamp' });
    d.block('paint', [0, 0.065, 0.045], [w * 1.08, 0.012, 0.09], { rot: [0.15, 0, 0] });
  });
}
export function launchers(d: Detailer, c: V3, yaw: number, tubes: readonly [x: number, y: number, fan: number][], o: { r?: number; len?: number; pitch?: number; cap?: MatKey } = {}): void {
  const r = o.r ?? 0.04, len = o.len ?? 0.2, w = Math.max(...tubes.map((t) => Math.abs(t[0]))) * 2 + r * 2.6, ys = tubes.map((t) => t[1]), [lo, hi] = [Math.min(...ys) - r * 1.2, Math.max(...ys) + r * 1.2];
  d.place(c, [0, yaw, 0], () => {
    d.bb('paint', [0, (lo + hi) / 2, -0.05], [w, hi - lo, 0.035], 0.008);
    for (const [x, y, fan] of tubes) d.place([x, y, 0], [-(o.pitch ?? 0.45), fan, 0], () => {
      d.turned('paint', [[r * 0.7, -0.07], [r * 1.02, -0.045], [r * 1.02, len * 0.32], [r * 1.1, len * 0.33], [r * 1.1, len], [r * 0.9, len]], 12);
      d.turned(o.cap ?? 'rubber', [[r * 0.94, len - 0.004], [0, len + 0.01]], 12);
    });
    for (const [x, y] of tubes) d.nut([x + r * 1.1, y, -0.03], 0.008);
  });
}
export function aerial(d: Detailer, c: V3, h: number, lean: V3 = [0, 0, -0.06], mat: MatKey = 'dark'): void {
  d.vase('paint', [[0.062, 0], [0.062, 0.018], [0.045, 0.026], [0.042, 0.07], [0.03, 0.08]], c, 12).boltRing([c[0], c[1] + 0.018, c[2]], 0.052, 5, 0.009);
  d.vase(mat, [[0.028, 0.08], [0.03, 0.1], [0.022, 0.115], [0.03, 0.13], [0.022, 0.145], [0.03, 0.16], [0.022, 0.175], [0.026, 0.19], [0.014, 0.23], [0.011, 0.27]], c, 9);
  const at = (t: number): V3 => [c[0] + lean[0] * h * t * t, c[1] + 0.26 + (h - 0.26) * t, c[2] + lean[2] * h * t * t];
  d.rod(mat, at(0), at(0.36), 0.0095, 6, 0.0075).rod('steel', at(0.35), at(0.38), 0.0105, 6).rod(mat, at(0.37), at(0.72), 0.0062, 5, 0.0048).rod(mat, at(0.72), at(1), 0.0048, 4, 0.003);
}
export function mast(d: Detailer, c: V3, h: number): void {
  d.vase('paint', [[0.055, 0], [0.055, 0.02], [0.03, 0.035], [0.022, 0.12], [0.02, h - 0.06]], c, 10).boltRing([c[0], c[1] + 0.02, c[2]], 0.043, 4, 0.009);
  d.vase('dark', [[0.026, h - 0.08], [0.045, h - 0.06], [0.05, h - 0.02], [0.05, h + 0.035], [0.036, h + 0.05], [0, h + 0.055]], c, 12);
  for (const a of [0, 1.57, 3.14, 4.71]) d.bx('dark', [c[0] + Math.cos(a) * 0.056, c[1] + h, c[2] + Math.sin(a) * 0.056], [0.008, 0.06, 0.008]);
}
export function dome(d: Detailer, c: V3, r: number, h = r * 0.55, mat: MatKey = 'base'): void { d.vase('paint', [[r * 1.1, 0], [r * 1.1, 0.012], [r, 0.014]], c, 16).vase(mat, [[r, 0.012], [r, h * 0.35], [r * 0.9, h * 0.72], [r * 0.6, h * 0.95], [0, h]], c, 16); }

export function towEye(d: Detailer, c: V3, rot: V3 = [0, 0, 0], s = 1): void {
  d.place(c, rot, () => {
    d.both(() => { d.prism('paint', [[-0.04 * s, 0.09 * s], [0.06 * s, 0.075 * s], [0.115 * s, 0.03 * s], [0.115 * s, -0.03 * s], [0.06 * s, -0.075 * s], [-0.04 * s, -0.09 * s]], 0.062 * s, 0.034 * s, 0.007); });
    d.rod('steel', [-0.108 * s, 0, 0.066 * s], [0.108 * s, 0, 0.066 * s], 0.021 * s, 9).rod('steel', [0.1 * s, 0, 0.066 * s], [0.125 * s, 0, 0.066 * s], 0.032 * s, 6);
    d.wire('steel', [[0.03 * s, 0, 0.066 * s], [0.045 * s, -0.05 * s, 0.09 * s], [0.04 * s, -0.12 * s, 0.1 * s], [0, -0.155 * s, 0.1 * s], [-0.04 * s, -0.12 * s, 0.1 * s], [-0.045 * s, -0.05 * s, 0.09 * s], [-0.03 * s, 0, 0.066 * s]], 0.017 * s, 6, 1);
  });
}
export function towRope(d: Detailer, pts: V3[], r = 0.015, n: V3 = UP): void {
  d.wire('steel', pts, r, 6, 1);
  for (const [p, q] of [[pts[0]!, pts[1]!], [pts.at(-1)!, pts.at(-2)!]] as const) {
    const t = unit3(sub3(p, q)), s = unit3(cross3(n, t)), at = (i: number, j: number): V3 => [p[0] + t[0] * i + s[0] * j, p[1] + t[1] * i + s[1] * j, p[2] + t[2] * i + s[2] * j];
    d.rod('steel', at(-0.14, 0), at(0.02, 0), r * 1.7, 8, r * 1.9).wire('steel', [at(0, 0), at(0.06, 0.045), at(0.125, 0.04), at(0.15, 0), at(0.125, -0.04), at(0.06, -0.045), at(0, 0)], r * 1.05, 5, 1);
  }
  pts.slice(1, -1).forEach((p, i) => { const a = pts[i]!, b = pts[i + 2]!; d.stand(p, n, () => { d.block('paint', [0, -r, 0], [r * 5.5, 0.008, 0.045], { ch: 0 }).bx('paint', [0, r * 1.15, 0], [r * 2.6, 0.008, 0.035]).bx('paint', [r * 1.35, 0, 0], [0.006, r * 2.2, 0.035]).nut([-r * 2, -r + 0.008, 0], 0.009); }, sub3(b, a)); });
}
export function bin(d: Detailer, c: V3, [w, h, l]: V3, rot: V3 = [0, 0, 0], o: { latches?: number; mat?: MatKey; handles?: boolean; lid?: number } = {}): void {
  const mat = o.mat ?? 'paint', t = o.lid ?? 0.05, n = o.latches ?? Math.max(2, Math.round(w / 0.4));
  d.place(c, rot, () => {
    d.block(mat, [0, 0, 0], [w, h - t, l], { ch: 0.002 }).block(mat, [0, h - t, 0], [w + 0.018, t, l + 0.018], { ch: 0.012 });
    d.bx('dark', [0, h - t, 0], [w + 0.004, 0.007, l + 0.004]);
    for (let i = 0; i < n; i++) { const x = n > 1 ? -w * 0.36 + (w * 0.72 * i) / (n - 1) : 0; latch(d, [x, h - t, l / 2 + 0.002], [HALF, 0, 0]); }
    if (o.handles) for (const s of [-1, 1]) d.handle([(s * w) / 2, h * 0.5, 0], Math.min(0.14, l * 0.5), [0, HALF, -s * HALF], 0.03);
  });
}
export function cip(d: Detailer, w: number, l: number, n = 7): void {
  d.block('paint', [0, 0, 0], [w, 0.012, l], { ch: 0.003 });
  for (const s of [-1, 1]) d.bx('paint', [(s * (w - 0.02)) / 2, 0.026, 0], [0.02, 0.032, l]);
  for (let i = 0; i < n; i++) d.bar('paint', [-w / 2 + 0.02, 0.028, -l / 2 + (l * (i + 0.5)) / n], [w / 2 - 0.02, 0.028, -l / 2 + (l * (i + 0.5)) / n], (l / n) * 1.0, 0.005, [0, 0.86, 0.5], false);
}
export function panorama(d: Detailer, c: V3, r: number, h: number, o: { yaw?: number; box?: boolean; two?: boolean } = {}): void {
  d.place(c, [0, o.yaw ?? 0, 0], () => {
    d.vase('paint', [[r * 1.3, 0], [r * 1.3, h * 0.05], [r * 1.16, h * 0.07], [r * 1.16, h * 0.2]], 24).boltRing([0, h * 0.05, 0], r * 1.23, 10, 0.01).vase('dark', [[r * 1.16, h * 0.2], [r * 0.96, h * 0.21], [r * 0.96, h * 0.25]], 24);
    if (o.box) d.block('paint', [0, h * 0.25, 0], [r * 1.9, h * 0.72, r * 1.9], { ch: 0.018 }); else d.vase('paint', [[r * 1.03, h * 0.25], [r * 1.03, h * 0.86], [r * 0.94, h * 0.95], [r * 0.6, h], [0, h]], 24);
    d.bb('paint', [0, h * 0.6, r * 0.72], [r * 1.62, h * 0.56, r * 0.62], 0.01);
    if (o.two) d.pane([-r * 0.32, h * 0.61, r * 1.03], r * 0.66, h * 0.36, { rim: 0.012, depth: 0.026 }).pane([r * 0.44, h * 0.61, r * 1.03], r * 0.4, h * 0.3, { rim: 0.012, depth: 0.026 });
    else d.pane([0, h * 0.61, r * 1.03], r * 1.18, h * 0.38, { rim: 0.014, depth: 0.028 }).bar('dark', [-r * 0.2, h * 0.43, r * 1.03 + 0.032], [r * 0.1, h * 0.68, r * 1.03 + 0.032], 0.008, 0.006, [0, 0, 1]);
    d.bb('paint', [0, h * 0.885, r * 1.06], [r * 1.66, 0.012, r * 0.42], [0.1, 0, 0], 0.004).both(() => { d.bolts([r * 0.74, h * 0.61, r * 1.03], [r * 0.74, h * 0.61, r * 1.03], 1, 0.008); });
    d.handle([0, h, -r * 0.1], r * 0.8, 0.035);
  });
}
export function browning(d: Detailer, reach: number, o: { box?: 1 | -1; grips?: boolean } = {}): void {
  const s = o.box ?? 1;
  d.bb('dark', [0, -0.012, -0.26], [0.072, 0.135, 0.5], 0.006).block('dark', [0, 0.055, -0.27], [0.078, 0.022, 0.38], { top: [0.06, 0.36] }).block('steel', [0, 0.077, -0.18], [0.024, 0.02, 0.05]);
  d.turned('dark', [[0.03, -0.01], [0.038, 0.0], [0.038, 0.24], [0.03, 0.25], [0.021, 0.26], [0.02, reach - 0.12], [0.0175, reach - 0.1], [0.0175, reach - 0.004], [0.014, reach], [0.007, reach], [0.0065, reach - 0.05]], 12);
  for (let i = 0; i < 4; i++) for (const a of [0.35, 1.57, 2.8]) d.bx('black', [Math.cos(a) * 0.037, Math.sin(a) * 0.037, 0.035 + i * 0.053], [0.006, 0.014, 0.028], [0, 0, a]);
  d.wire('dark', [[0, 0.035, 0.27], [0, 0.085, 0.3], [0, 0.09, 0.4], [0, 0.07, 0.42]], 0.007, 5).block('dark', [0, 0.018, reach - 0.13], [0.006, 0.04, 0.03], { ch: 0 });
  d.bar('steel', [s * 0.036, 0.02, -0.12], [s * 0.095, 0.0, -0.12], 0.07, 0.016).rod('steel', [-s * 0.036, -0.01, -0.3], [-s * 0.08, -0.01, -0.3], 0.012, 7);
  if (o.grips ?? true) { d.bx('dark', [0, -0.01, -0.525], [0.075, 0.12, 0.02]); d.both(() => { d.rod('wood', [0.05, -0.06, -0.6], [0.05, 0.05, -0.6], 0.015, 8).bx('dark', [0.05, -0.06, -0.565], [0.02, 0.014, 0.08]).bx('dark', [0.05, 0.05, -0.565], [0.02, 0.014, 0.08]); }); }
}
export function machineGun(d: Detailer, reach: number, o: { box?: 1 | -1; stock?: boolean; jacket?: boolean; can?: MatKey } = {}): void {
  const s = o.box ?? 1;
  d.bb('dark', [0, -0.01, -0.2], [0.05, 0.095, 0.4], 0.005).block('dark', [0, 0.037, -0.17], [0.056, 0.02, 0.24], { top: [0.044, 0.23] });
  d.turned('dark', o.jacket ? [[0.02, 0], [0.026, 0.005], [0.026, reach - 0.13], [0.018, reach - 0.12], [0.012, reach - 0.1], [0.012, reach - 0.055], [0.019, reach - 0.05], [0.022, reach], [0.008, reach]] : [[0.02, 0], [0.015, 0.01], [0.0125, reach - 0.1], [0.0125, reach - 0.075], [0.018, reach - 0.07], [0.018, reach - 0.005], [0.006, reach]], 10);
  if (o.jacket) for (let i = 0; i < 6; i++) for (const a of [0.6, 2.54, 4.0, 5.4]) d.bx('black', [Math.cos(a) * 0.0255, Math.sin(a) * 0.0255, 0.05 + ((reach - 0.24) * i) / 5], [0.005, 0.012, 0.035], [0, 0, a]);
  else d.rod('dark', [0, -0.028, 0], [0, -0.028, reach * 0.58], 0.009, 6).block('dark', [0, 0.014, reach - 0.13], [0.005, 0.038, 0.02], { ch: 0 });
  d.block('dark', [0, -0.15, -0.31], [0.028, 0.1, 0.045], { slide: [0, 0.03], ch: 0.004 });
  if (o.stock ?? true) d.prism('dark', [[-0.4, 0.03], [-0.4, -0.03], [-0.66, -0.09], [-0.66, 0.035]], 0, 0.04, 0.006);
  d.block(o.can ?? 'base', [s * 0.095, -0.17, -0.12], [0.1, 0.165, 0.25], { ch: 0.006 }).bx('steel', [s * 0.05, 0.004, -0.12], [0.07, 0.012, 0.055], [0, 0, -s * 0.25]).block('paint', [0, -0.1, -0.08], [0.06, 0.05, 0.14]);
}
export function kord(d: Detailer, reach: number, o: { box?: 1 | -1 } = {}): void {
  const s = o.box ?? 1;
  d.bb('dark', [0, -0.01, -0.3], [0.085, 0.13, 0.6], 0.007).block('dark', [0, 0.055, -0.24], [0.09, 0.024, 0.34], { top: [0.07, 0.32] });
  d.turned('dark', [[0.034, 0], [0.04, 0.01], [0.04, 0.16], [0.03, 0.18], [0.0235, 0.19], [0.021, reach - 0.2], [0.03, reach - 0.19], [0.032, reach - 0.15], [0.026, reach - 0.145], [0.026, reach - 0.12], [0.034, reach - 0.115], [0.036, reach - 0.01], [0.028, reach], [0.008, reach]], 12);
  for (const z of [0.09, 0.06, 0.03]) d.bx('black', [0, 0, reach - z], [0.074, 0.03, 0.014]);
  d.rod('dark', [0, -0.045, -0.02], [0, -0.045, reach * 0.55], 0.014, 7).block('dark', [0, 0.02, reach - 0.26], [0.006, 0.045, 0.03], { ch: 0 });
  d.bar('steel', [s * 0.042, 0.015, -0.18], [s * 0.12, -0.02, -0.18], 0.08, 0.018);
}
export function cage(d: Detailer, a: V3, b: V3, h: number, rows: number, o: { depth?: number; posts?: number } = {}): void {
  const t = unit3(sub3(b, a)), out = unit3(cross3(UP, t)), depth = o.depth ?? 0.045, len = Math.hypot(...sub3(b, a)), posts = o.posts ?? Math.max(2, Math.round(len / 0.5) + 1), at = (k: number, y: number, z = 0): V3 => [a[0] + t[0] * len * k + out[0] * z, a[1] + y, a[2] + t[2] * len * k + out[2] * z];
  for (let i = 0; i < rows; i++) d.bar('paint', at(0, (h * i) / (rows - 1)), at(1, (h * i) / (rows - 1)), depth, 0.006);
  for (let i = 0; i < posts; i++) d.bar('paint', at(i / (posts - 1), -0.012, -depth * 0.4), at(i / (posts - 1), h + 0.012, -depth * 0.4), 0.022, 0.012, out);
}
export function fringe(d: Detailer, pts: readonly V3[], drop: number, step = 0.055): void {
  pts.slice(1).forEach((b, k) => {
    const a = pts[k]!, len = Math.hypot(...sub3(b, a)), n = Math.round(len / step), t = unit3(sub3(b, a)), out = unit3(cross3(UP, t));
    d.bar('paint', a, b, 0.012, 0.03);
    d.soup('steel', (s) => {
      for (let i = 0; i < n; i++) {
        const f = (i + 0.5) / n, x = a[0] + (b[0] - a[0]) * f, z = a[2] + (b[2] - a[2]) * f, y = a[1] + (b[1] - a[1]) * f, l = drop * (0.94 + 0.06 * Math.sin(i * 2.4)), w = 0.0045, q = (p: number, h: number): V3 => [x + t[0] * p, y - h, z + t[2] * p];
        s.quad(q(-w, 0), q(w, 0), q(w, l), q(-w, l), out);
        s.quad(q(-w, 0), q(w, 0), q(w, l), q(-w, l), [-out[0], 0, -out[2]]);
        const g = 0.017, c: V3 = [x, y - l, z], e = [0, 1, 2].map((j): V3 => [c[0] + g * Math.cos(j * 2.094), c[1], c[2] + g * Math.sin(j * 2.094)]);
        for (let j = 0; j < 3; j++) for (const v of [1, -1]) { const p = e[j]!, r = e[(j + 1) % 3]!, m = unit3([p[0] + r[0] - 2 * c[0], v * g, p[2] + r[2] - 2 * c[2]]); s.tri(p, r, [c[0], c[1] + v * g, c[2]], m, m, m); }
      }
    });
  });
}
export function drum(d: Detailer, c: V3, len = 0.86, r = 0.28, mat: MatKey = 'paint'): void {
  const h = len / 2;
  d.turned(mat, [[0, -h + 0.025], [r * 0.9, -h + 0.025], [r * 0.93, -h], [r, -h], [r, -h * 0.4], [r * 1.045, -h * 0.36], [r * 1.045, -h * 0.3], [r, -h * 0.26], [r, h * 0.26], [r * 1.045, h * 0.3], [r * 1.045, h * 0.36], [r, h * 0.4], [r, h], [r * 0.93, h], [r * 0.9, h - 0.025], [0, h - 0.025]], c, [0, HALF, 0], 20);
  for (const t of [-0.48, 0.48]) { d.turned('steel', [[r * 1.0, -0.022], [r * 1.03, -0.022], [r * 1.03, 0.022], [r * 1.0, 0.022]], [c[0] + t * h, c[1], c[2]], [0, HALF, 0], 20); latch(d, [c[0] + t * h, c[1] + r * 0.72, c[2] - r * 0.74], [-0.8, 0, 0]); }
  d.rod('steel', [c[0] + len * 0.2, c[1] + r * 0.96, c[2]], [c[0] + len * 0.2, c[1] + r * 1.1, c[2]], 0.045, 10).handle([c[0] - len * 0.2, c[1] + r, c[2]], 0.14, 0.03);
}
export function lid(d: Detailer, rx: number, rz: number, o: { scopes?: number; arm?: 1 | -1; wide?: number } = {}): void {
  const n = o.scopes ?? 3, arm = o.arm ?? 1, rim = (k: number, y: number): V3[] => Array.from({ length: 18 }, (_, i): V3 => { const a = (i / 18) * Math.PI * 2, [u, v] = [Math.cos(a), Math.sin(a)], q = (Math.abs(u) ** 3 + Math.abs(v) ** 3) ** (-1 / 3); return [u * q * rx * k, y, v * q * rz * k]; }).reverse();
  d.slab('dark', rim(1.06, 0), 0.008, 0).slab('paint', rim(1, 0.004), 0.04, 0.02).slab('paint', rim(0.62, 0.042), 0.012, 0.01);
  d.handle([0, 0.052, -rz * 0.37], rx * 0.5, 0.04).nut([rx * 0.75, 0.044, 0], 0.022, 0.02);
  for (let i = 0; i < n; i++) { const a = n > 1 ? (i / (n - 1) - 0.5) * 2 : 0; scope(d, [a * rx * 0.68, 0.004, rz * 1.3 - Math.abs(a) * 0.036], a * 0.3, o.wide ?? rx * 0.55, 0.09); }
  d.block('paint', [arm * rx * 1.18, 0, -0.1], [0.1, 0.06, 0.14]).rod('steel', [arm * rx * 1.18, 0.06, -0.1], [arm * rx * 0.9, 0.06, -0.06], 0.02, 8);
}
export function fanWell(d: Detailer, c: V3, r: number, o: { depth?: number; seg?: number; rings?: number[] } = {}): void {
  const n = o.seg ?? 20, q = r * 1.12, depth = o.depth ?? 0.2;
  d.place(c, () => {
    d.soup('paint', (s) => {
      for (let i = 0; i < n; i++) {
        const [a, b] = [i, i + 1].map((k) => { const t = (k / n) * Math.PI * 2, u = Math.cos(t), v = Math.sin(t), m = q / Math.max(Math.abs(u), Math.abs(v)); return { i: [u * r, 0.016, v * r] as V3, o: [u * m, 0.016, v * m] as V3, l: [u * m, 0, v * m] as V3 }; }) as [{ i: V3; o: V3; l: V3 }, { i: V3; o: V3; l: V3 }], m = mid3(a.o, b.o), out: V3 = Math.abs(m[0]) > Math.abs(m[2]) ? [Math.sign(m[0]), 0, 0] : [0, 0, Math.sign(m[2])];
        s.quad(a.i, b.i, b.o, a.o, UP, [1, 1, 0.3, 0.3]);
        s.quad(a.o, b.o, b.l, a.l, out);
      }
    });
    d.vase('dark', [[r, 0.016], [r, -depth], [0, -depth]], n).vase('steel', [[r * 0.24, -depth], [r * 0.24, -depth * 0.45], [r * 0.18, -depth * 0.35], [0, -depth * 0.33]], 12);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, u = Math.cos(a), v = Math.sin(a); d.bar('steel', [u * r * 0.2, -depth * 0.66, v * r * 0.2], [u * r * 0.96, -depth * 0.62, v * r * 0.96], r * 0.3, 0.006, [-v * 0.75, 0.66, u * 0.75], false); }
    for (const k of o.rings ?? [0.34, 0.56, 0.78]) d.vase('paint', [[r * k + 0.007, 0.004], [r * k + 0.007, 0.024], [r * k - 0.007, 0.024], [r * k - 0.007, 0.004]], n);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI + 0.39, u = Math.cos(a) * r, v = Math.sin(a) * r; d.bar('paint', [-u, 0.012, -v], [u, 0.012, v], 0.016, 0.02, UP, false); }
    d.vase('paint', [[r * 0.17, 0.004], [r * 0.17, 0.03], [r * 0.13, 0.036], [0, 0.036]], 12);
    for (const x of [-1, 1]) for (const z of [-1, 1]) d.nut([x * q * 0.9, 0.016, z * q * 0.9], 0.016);
  });
}
export function vent(d: Detailer, w: number, l: number, n: number, h = 0.1, o: { tilt?: number; slat?: number; ribs?: number; mat?: MatKey } = {}): void {
  const t = 0.03;
  for (const s of [-1, 1]) d.bar('paint', [-w / 2 - t, h / 2, s * (l + t) / 2], [w / 2 + t, h / 2, s * (l + t) / 2], t, h, UP).bar('paint', [s * (w + t) / 2, h / 2, -l / 2], [s * (w + t) / 2, h / 2, l / 2], t, h, UP, false);
  d.well([0, h, 0], w, l, n, { depth: h * 0.92, lip: 0.03, tilt: o.tilt ?? 0.95, slat: o.slat ?? 0.05, ribs: o.ribs ?? 1, mat: o.mat });
  for (const s of [-1, 1]) d.bolts([s * (w / 2 + t * 0.5), h + 0.012, -l * 0.36], [s * (w / 2 + t * 0.5), h + 0.012, l * 0.36], 3, 0.01);
}
export function toolset(d: Detailer): void {
  d.rod('wood', [0, 0.03, -0.48], [0, 0.03, 0.32], 0.016, 7).rod('wood', [-0.055, 0.03, -0.49], [0.055, 0.03, -0.49], 0.014, 6);
  d.skin('steel', [[0.28, 0.03], [0.34, 0.1], [0.52, 0.105], [0.6, 0.03]].map(([z, w]) => [-1, 0, 1].map((k): V3 => [k * w!, 0.018 + 0.026 * k * k, z!])), UP, { both: true });
  d.rod('wood', [0.17, 0.032, -0.42], [0.17, 0.032, 0.36], 0.017, 7).panel('steel', [[0.12, 0.014, 0.28], [0.12, 0.014, 0.37], [0.29, 0.014, 0.42], [0.29, 0.014, 0.23]], 0.036, { ch: 0.012 });
  d.rod('wood', [-0.17, 0.034, -0.4], [-0.17, 0.034, 0.34], 0.017, 7).bb('steel', [-0.17, 0.04, 0.36], [0.2, 0.07, 0.07], 0.012);
  d.wire('steel', [[-0.29, 0.05, -0.58], [-0.29, 0.025, -0.5], [-0.29, 0.025, 0.5], [-0.29, 0.04, 0.58]], 0.014, 6, 1);
  for (const z of [-0.26, 0.12]) { d.block('dark', [-0.06, 0.044, z], [0.56, 0.01, 0.035], { ch: 0.003 }); for (const x of [-0.33, 0.21, -0.09]) d.block('paint', [x, 0, z], [0.03, 0.05, 0.05], { ch: 0 }); latch(d, [0.05, 0.05, z], [0, HALF, 0], 0.8); }
}
export function cleats(d: Detailer, n: number, step = 0.13, l = 0.42): void {
  const w = n * step;
  d.block('paint', [0, 0, 0], [w + 0.04, 0.014, l + 0.05], { ch: 0.004 });
  for (let i = 0; i < n; i++) { const x = -w / 2 + step * (i + 0.5); d.block('track', [x, 0.014, 0], [step * 0.78, 0.032, l], { top: [step * 0.6, l * 0.96], edge: 0.5, ch: 0 }).block('track', [x, 0.044, 0], [step * 0.2, 0.03, l * 0.86], { top: [step * 0.09, l * 0.8], ch: 0, edge: 0.8 }); }
  for (const s of [-1, 1]) d.bar('paint', [-w / 2 - 0.03, 0.08, s * l * 0.24], [w / 2 + 0.03, 0.08, s * l * 0.24], 0.035, 0.01).nut([-w / 2 - 0.01, 0.085, s * l * 0.24], 0.016).nut([w / 2 + 0.01, 0.085, s * l * 0.24], 0.016);
}
export function station(d: Detailer, c: V3, reach = 1.05): void {
  d.place(c, () => {
    d.vase('paint', [[0.21, 0], [0.21, 0.035], [0.18, 0.05], [0.15, 0.055], [0.14, 0.12], [0.17, 0.13], [0.17, 0.16], [0, 0.16]], 20).boltRing([0, 0.035, 0], 0.195, 10, 0.011);
    for (const s of [-1, 1]) d.prism('paint', [[-0.13, 0.155], [0.14, 0.155], [0.1, 0.43], [-0.05, 0.43]], s * 0.115, 0.028, 0.008);
    d.rod('paint', [-0.17, 0.39, 0.02], [0.17, 0.39, 0.02], 0.038, 12).bb('paint', [0, 0.355, 0.04], [0.16, 0.045, 0.52], 0.008);
    d.place([-0.265, 0.24, 0.03], () => {
      d.block('paint', [0, 0, 0], [0.19, 0.27, 0.33], { ch: 0.018 }).pane([0.03, 0.18, 0.165], 0.085, 0.09, { rim: 0.012, depth: 0.03, glass: 'coat' }).pane([-0.055, 0.19, 0.165], 0.045, 0.05, { rim: 0.01, depth: 0.03 }).pane([0, 0.065, 0.165], 0.1, 0.045, { rim: 0.01, depth: 0.022 });
      d.bx('paint', [0, 0.285, 0.05], [0.21, 0.01, 0.38]).wire('dark', [[0, 0.05, -0.165], [0.05, -0.04, -0.21], [0.17, -0.1, -0.15]], 0.012, 5);
    });
    d.place([0.255, 0.21, -0.03], () => { d.block('paint', [0, 0, 0], [0.17, 0.25, 0.4], { ch: 0.01 }).bx('dark', [0, 0.205, 0], [0.174, 0.006, 0.404]); latch(d, [0.085, 0.195, 0], [HALF, HALF, 0]); });
    d.skin('steel', [[[0.22, 0.46, 0.08], [0.22, 0.46, 0]], [[0.16, 0.49, 0.12], [0.16, 0.49, 0.04]], [[0.05, 0.44, 0.2], [0.05, 0.44, 0.12]]], UP, { both: true });
    d.place([0, 0.44, 0.32], () => { browning(d, reach, { box: 1, grips: false }); });
  });
}
