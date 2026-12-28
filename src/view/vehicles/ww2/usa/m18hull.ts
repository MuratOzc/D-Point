import * as THREE from 'three';
import type { V3 } from '../../../../core/types/ids.ts';
import { plate } from '../../../../content/blueprint.ts';
import { M18_CORNER, M18_HULL, m18Glacis, m18HalfW } from '../../../../content/ww2/usa/m18.ts';
import { plateGeometry } from '../../kit.ts';
import { star, stamp } from '../marks.ts';
import type { Shop } from '../shop.ts';
import { m18Suspension } from './m18gear.ts';
import { onPlane } from './m24hull.ts';

const H = M18_HULL, w = m18HalfW, D = H.roof, HALF = Math.PI / 2, SHEET = 0.034, FALL = Math.atan2(H.roof - H.nose, H.noseZ - H.roofZ), WALL = -(HALF - Math.atan(0.5));
const glacis = (x: number, y: number, up = 0): V3 => [x, y + up * Math.cos(FALL), m18Glacis(y) + up * Math.sin(FALL)];

function hoops(s: Shop, half: number, high: number): void {
  for (const x of [-half, half]) s.path('paint', [[x, -0.1, 0.17], [x, high * 0.6, 0.17], [x, high, 0.06], [x, high * 0.85, -0.08], [x, 0.03, -0.12]], 0.013, 6, 0.4, 4);
  for (const [y, z] of [[0.02, 0.17], [high * 0.62, 0.17]] as const) s.rod('paint', [-half, y, z], [half, y, z], 0.01, 5);
}

function front(s: Shop) {
  s.weld([-H.low, H.nose, H.noseZ + 0.003], [H.low, H.nose, H.noseZ + 0.003], 0.012).weld([-w(D), D, H.roofZ], [w(D), D, H.roofZ], 0.011).weld([-H.low, H.chin, H.chinZ], [H.low, H.chin, H.chinZ], 0.01);
  const t = 0.02, dz = (y: number) => H.chinZ - ((H.chin - y) * (H.chinZ - H.belly)) / (H.chin - H.floor), wide = 0.573;
  const cover: V3[][] = [
    [[-0.36, 1.3, m18Glacis(1.3)], [-wide, 1.16, m18Glacis(1.16)], [-wide, H.nose, H.noseZ], [wide, H.nose, H.noseZ], [wide, 1.16, m18Glacis(1.16)], [0.36, 1.3, m18Glacis(1.3)]],
    [[-wide, H.nose, H.noseZ], [-wide, H.chin, H.chinZ], [wide, H.chin, H.chinZ], [wide, H.nose, H.noseZ]],
    [[-wide, H.chin, H.chinZ], [-0.33, 0.41, dz(0.41)], [0.33, 0.41, dz(0.41)], [wide, H.chin, H.chinZ]],
  ], out: V3[] = [[0, Math.cos(FALL), Math.sin(FALL)], [0, -0.45, 0.9], [0, -0.82, 0.58]];
  cover.forEach((c, i) => {
    const n = out[i]!, lift = c.map((p): V3 => [p[0], p[1] + n[1] * t, p[2] + n[2] * t]);
    s.leaf('paint', lift, t + 0.01);
    lift.forEach((p, j) => { const q = lift[(j + 1) % lift.length]!, long = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (Math.abs(p[1] - q[1]) < 0.01 && (p[1] < 1.2 && p[1] > 0.5)) return; const m = long > 0.6 ? 5 : 2; for (let k = 0; k < m; k++) { const f = (k + 0.5) / m; s.bolt([(p[0] + (q[0] - p[0]) * f) * 0.94, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f], n, 0.015, 0.012); } });
  });
  s.at(glacis(0.03, 1.36), () => {
    s.slab('paint', [0, 0.05, 0], [0.05, 0.12, 0.05], 0.01).lathe('hull', 'paint', [[0, -0.12], [0.05, -0.11], [0.07, -0.05], [0.075, 0.03], [0.085, 0.08], [0.07, 0.085], [0, 0.05]], [0, 0.12, 0.03], 18);
    hoops(s, 0.11, 0.25);
  });
  s.both((k) => {
    s.at(glacis(0.755, 1.21), () => { s.slab('paint', [0, 0.06, 0], [0.05, 0.14, 0.05], 0.01).lamp([0, 0.13, 0.03], 0.07).lathe('hull', 'paint', [[0, -0.04], [0.026, -0.03], [0.03, 0.02], [0, 0.025]], [0, 0.225, 0.03], 10); hoops(s, 0.105, 0.29); });
    s.eye(glacis(0.43, 1.235, 0.02), [0.6, 0, 0], 0.045, 0.014);
    s.at([0.82, 0.93, 2.485], () => { s.slab('cast', [0, 0, 0.02], [0.05, 0.16, 0.12], 0.02).rod('steel', [-0.07, 0.0, 0.06], [0.07, 0.0, 0.06], 0.022, 8); s.add('hull', 'steel', new THREE.TorusGeometry(0.06, 0.02, 7, 14, Math.PI * 1.2).rotateZ(-Math.PI * 1.1).translate(0, -0.06, 0.065)); });
    const [a, b, c] = M18_CORNER;
    s.weld(a, b, 0.011).weld(b, c, 0.01).weld(a, c, 0.011).weld(a, [w(D), D, H.tail], 0.01).weld([w(H.sill), H.sill, H.tail], [w(D), D, H.tail], 0.011);
    if (k > 0) onPlane(s, M18_CORNER, 1.2, 1.87, () => {
      s.at([0, 0, 0], [0, 0.9, 0], () => { s.turn('paint', [[0.1, 0], [0.1, 0.02], [0.092, 0.026], [0, 0.028]], 26); for (let i = 0; i < 12; i++) { const q = (i / 12) * Math.PI * 2; s.bolt([Math.cos(q) * 0.082, 0.026, Math.sin(q) * 0.082], [0, 1, 0], 0.009, 0.01); } }, [1.5, 1, 1]);
    });
    s.leaf('paint', [[0.89, H.sill, 2.24], [0.89, H.sill, 2.56], [1.44, H.sill, 2.56], [1.44, H.sill, 1.73]], SHEET, 0.01).leaf('paint', [[0.89, H.sill, 2.56], [0.89, 0.98, 2.63], [1.44, 0.98, 2.63], [1.44, H.sill, 2.56]], SHEET, 0.01).leaf('paint', [[0.905, H.sill, 2.2], [0.905, H.sill, 2.56], [0.905, 0.98, 2.63], [0.905, 0.9, 2.44]], SHEET, 0.01);
    s.leaf('paint', [[0.89, 1.12, H.tail], [1.44, 1.12, H.tail], [1.44, 1.0, H.tail - 0.17], [0.89, 1.0, H.tail - 0.17]], SHEET, 0.01);
  });
  s.cable([[-0.8, 0.9, 2.58], [-0.55, 1.03, 2.47], [0, 1.22, 2.17], [0.6, 1.38, 1.9], [1.1, 1.51, 1.6], [1.235, 1.5, 1.2], [1.24, 1.5, 0], [1.24, 1.5, -1.3], [1.24, 1.5, -2.1]], 0.016);
}

function roof(s: Shop) {
  s.both(() => {
    s.at([0.64, D, 1.345], () => {
      for (const [x, wd] of [[-0.135, 0.255], [0.135, 0.255]] as const) s.slab('paint', [x, 0.012, 0], [wd, 0.026, 0.56], 0.008);
      for (const x of [-0.275, 0.275]) for (const z of [-0.2, 0.2]) s.rod('paint', [x, 0.024, z - 0.05], [x, 0.024, z + 0.05], 0.022, 8).slab('paint', [x * 0.86, 0.028, z], [0.08, 0.012, 0.05], 0.004);
      s.turn('cast', [[0.105, 0.02], [0.105, 0.035], [0.09, 0.044], [0, 0.046]], 22, [0.1, 0, 0.07]).scope([0.1, 0.04, 0.07], 0, [0.16, 0.055, 0.08]).handle([-0.05, 0.026, -0.12], [-0.05, 0.026, -0.02], [0, 1, 0], 0.03);
    });
    for (const [z, wing] of [[-1.48, 0], [-1.74, 1]] as const) {
      s.turn('cast', [[0.075, 0], [0.075, 0.03], [0.055, 0.045], [0, 0.05]], 18, [0.77, D, z]);
      if (wing) s.rod('steel', [0.66, D + 0.05, z], [0.88, D + 0.05, z], 0.012, 6);
    }
  });
  s.at([1.02, D, 0.93], () => { s.slab('paint', [0, 0.02, 0], [0.36, 0.04, 0.24], 0.008).mesh([0, 0.06, 0], 0.34, 0.22, 12, 7, [0.1, 0, 0]); });
  s.at([-0.98, D, -1.5], () => { s.tool('jack', [0, 0.01, 0]); });
  const lo: V3[] = [[0.42, D, -1.12], [0.72, D, -2.08], [-0.72, D, -2.08], [-0.42, D, -1.12]], hi: V3[] = [[0.3, D + 0.03, -1.24], [0.56, D + 0.1, -2.0], [-0.56, D + 0.1, -2.0], [-0.3, D + 0.03, -1.24]];
  s.add('hull', 'paint', plateGeometry([[hi[0]!, hi[1]!, hi[2]!, hi[3]!], ...lo.map((p, i) => [p, lo[(i + 1) % 4]!, hi[(i + 1) % 4]!, hi[i]!])].flatMap((v) => [plate('', 'hull', [v[0]!, v[1]!, v[2]!], { mm: 0 }, [0, D - 0.3, -1.7]), plate('', 'hull', [v[0]!, v[2]!, v[3]!], { mm: 0 }, [0, D - 0.3, -1.7])]), 0));
  s.at([0, D, -2.32], () => {
    s.mesh([0, 0.045, 0], 2.24, 0.4, 44, 8);
    for (const z of [-0.21, 0.21]) s.slab('paint', [0, 0.028, z], [2.3, 0.056, 0.03], 0.006);
    for (const x of [-1.14, -0.72, -0.24, 0.24, 0.72, 1.14]) s.slab('paint', [x, 0.03, 0], [0.03, 0.06, 0.42], 0.006);
  });
}

function sides(s: Shop) {
  s.both((k) => {
    m18Suspension(s);
    s.at([w(1.36), 1.36, 0], [0, 0, WALL], () => {
      if (k > 0) {
        for (const x of [-0.06, -0.015, 0.03]) s.rod('wood', [x, 0.03, 0.68], [x, 0.03, -0.84], 0.017, 6);
        for (const z of [0.45, -0.6]) s.slab('paint', [-0.015, 0.025, z], [0.16, 0.06, 0.04], 0.008);
        s.tool('bar', [-0.02, 0.05, -1.7]);
      } else s.tool('sledge', [0, 0.035, 0.55]).tool('axe', [0, 0.03, -0.3]);
    });
    s.slab('paint', [w(H.sill) + 0.003, H.sill + 0.012, -0.44], [0.014, 0.03, 4.34], 0.004).bolts([w(1.17) + 0.002, 1.17, 1.6], [w(1.17) + 0.002, 1.17, -2.5], 10, [0.9, 0.45, 0], 0.012);
  });
  for (const k of [1, -1]) stamp(s, 'white', star(0.13), [k * w(1.27), 1.27, -2.3], [k * 0.89, 0.45, 0], [0, 0, -k]);
}

function rear(s: Shop) {
  s.weld([-w(H.sill), H.sill, H.tail], [w(H.sill), H.sill, H.tail], 0.011);
  s.at([0, 0, H.tail], [0, Math.PI, 0], () => {
    s.rod('wood', [-0.12, 1.32, 0.045], [0.4, 1.32, 0.045], 0.022, 8).rod('wood', [0.4, 1.26, 0.045], [0.4, 1.38, 0.045], 0.018, 6).slab('paint', [-0.24, 1.32, 0.035], [0.28, 0.22, 0.034], 0.014);
    for (const x of [-0.05, 0.28]) s.slab('paint', [x, 1.32, 0.035], [0.035, 0.09, 0.07], 0.006);
    s.both((k) => {
      s.lathe('hull', 'cast', [[0.115, -0.03], [0.1, 0.03], [0.1, 0.11], [0.088, 0.115], [0.082, 0.09], [0, 0.085]], [1.16, 1.33, 0], 22).slab(k > 0 ? 'redlamp' : 'lens', [1.16, 1.34, 0.09], [0.09, 0.035, 0.012]);
      s.slab('cast', [0.78, 0.98, -0.03], [0.05, 0.14, 0.12], 0.02).shackle([0.78, 0.95, 0.02], [0.3, 0, 0], 0.95);
    });
  });
  const lean = Math.atan2(H.end - H.tail, H.sill - H.floor);
  s.at([0, 0.87, H.tail + 0.26 * Math.tan(lean)], [lean, Math.PI, 0], () => {
    s.slab('paint', [0, 0.02, 0.015], [1.16, 0.4, 0.05], 0.012);
    for (const y of [-0.15, 0.19]) s.bolts([-0.53, y, 0.04], [0.53, y, 0.04], 9, [0, 0, 1], 0.014);
    for (const x of [-0.55, 0.55]) s.bolts([x, -0.07, 0.04], [x, 0.11, 0.04], 3, [0, 0, 1], 0.014);
    s.path('steel', [[-0.42, 0.1, 0.075], [0.1, 0.07, 0.075], [0.13, 0.0, 0.08], [0.36, 0.05, 0.08]], 0.02, 7, 0.05, 3);
    for (const y of [-0.24, -0.38]) s.slab('paint', [0, y, 0.05], [1.62, 0.055, 0.08], 0.012);
    s.slab('cast', [0, -0.31, 0.09], [0.2, 0.24, 0.06], 0.02).slab('steel', [0, -0.3, 0.17], [0.11, 0.1, 0.16], 0.025).rod('steel', [0, -0.4, 0.23], [0, -0.2, 0.23], 0.022, 9);
  });
}

export function m18Body(s: Shop): void { front(s); roof(s); sides(s); rear(s); }
