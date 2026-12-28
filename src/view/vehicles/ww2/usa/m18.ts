import * as THREE from 'three';
import type { Seat } from '../../../men/man.ts';
import { rightOnGun } from '../../../men/seats.ts';
import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { M18_TURRET } from '../../../../content/ww2/usa/m18.ts';
import { plate } from '../../../../content/blueprint.ts';
import { ringOf } from '../../../../content/ww2/shape.ts';
import { plateGeometry, type VehicleModel } from '../../kit.ts';
import { m2 } from '../american.ts';
import { digits, stamp } from '../marks.ts';
import { castSkin, Shop, smoothRing } from '../shop.ts';
import { m18Running } from './m18gear.ts';
import { m18Body } from './m18hull.ts';

const HALF = Math.PI / 2, RIM = 0.69, N = 6;

function shell(s: Shop): THREE.BufferGeometry {
  const STEPS = 4, fine = M18_TURRET.map((r) => smoothRing(ringOf(r), STEPS, [0, N - 1, N, 2 * N - 1])), n = fine[0]!.length, top = fine.at(-1)!, upper = castSkin(fine.slice(2), 1, 1);
  s.add('turret', 'paint', castSkin(fine.slice(0, 2), 1, 1)).add('turret', 'paint', castSkin(fine.slice(1, 3), 1, 1)).add('turret', 'paint', upper);
  const other = (i: number) => top[(2 * N - 1) * STEPS - i]!;
  for (let i = 0; i < (N - 1) * STEPS; i++) {
    const [p, q] = [top[i]!, top[i + 1]!];
    if (q[2] < 0.4 && p[2] > -0.93) continue;
    const quad = [p, q, other(i + 1), other(i)], under = quad.map((v): V3 => [v[0], v[1] - 0.02, v[2]]);
    s.add('turret', 'paint', plateGeometry([plate('', 'turret', quad, { mm: 0 }, [0, 0, p[2]]), plate('', 'turret', under, { mm: 0 }, [0, 2, p[2]])], 0));
  }
  for (let i = 0; i < n; i++) s.rod('paint', top[i]!, top[(i + 1) % n]!, 0.014, 5);
  for (const j of [0, 5 * STEPS, 6 * STEPS, 11 * STEPS]) s.weld(fine[2]![j]!, top[j]!, 0.01);
  const half = (y: number, pts: [number, number][]) => ringOf({ y, pts });
  const inner = [half(0.034, [[0.52, 0.9], [0.78, 0.67], [0.97, 0.14], [0.95, -0.4], [0.76, -0.93]]), half(RIM - 0.01, [[0.47, 0.73], [0.68, 0.55], [0.825, 0.09], [0.825, -0.36], [0.72, -0.94]])].map((r) => smoothRing(r, 3, [0, 4, 5, 9]));
  s.add('turret', 'base', castSkin(inner.map((r) => [...r].reverse()), 1, 1));
  const r = 0.84, floor = inner[0]!;
  s.add('turret', 'base', castSkin([floor, floor.map((p): V3 => { const l = Math.hypot(p[0], p[2]); return [(p[0] / l) * r, p[1], (p[2] / l) * r]; })], 1, 1));
  s.turn('dark', [[r, 0.034], [r, -0.94], [0, -0.94]], 28).turn('steel', [[1.03, 0.002], [1.02, 0.02], [0.8, 0.022]], 36);
  return upper;
}

function inside(s: Shop) {
  for (let i = 0; i < 9; i++) s.lathe('turret', 'steel', [[0, 0], [0.045, 0], [0.045, 0.42], [0.036, 0.48], [0.036, 0.6], [0.012, 0.76], [0, 0.78]], [-0.6 - 0.1 * (i % 2), 0.12 + 0.09 * Math.floor(i / 2), -0.28], [0, -0.05, 0], 9);
  s.slab('base', [-0.68, 0.28, -0.24], [0.26, 0.42, 0.03]).slab('base', [-0.66, 0.28, 0.3], [0.26, 0.42, 0.03]);
  for (const [x, y, z] of [[0.46, -0.32, -0.36], [0.46, -0.44, 0.24], [-0.46, -0.4, -0.35]] as const) s.turn('canvas', [[0, -0.02], [0.17, -0.02], [0.18, 0.02], [0.16, 0.05], [0, 0.06]], 14, [x, y, z]).rod('dark', [x, y - 0.5, z], [x, y, z], 0.03, 7);
  s.slab('base', [0, 0.36, -0.85], [0.8, 0.34, 0.16], 0.02).slab('dark', [0.18, 0.4, -0.765], [0.3, 0.18, 0.012]);
  for (const x of [-0.3, -0.2, -0.1]) s.lathe('turret', 'steel', [[0.024, 0], [0.024, 0.02], [0, 0.022]], [x, 0.42, -0.768], 10);
  s.slab('dark', [0.72, 0.3, 0.3], [0.1, 0.2, 0.28], 0.02);
}

function basket(s: Shop) {
  const high: V3[] = [[0.9, 0.475, -0.1], [1.07, 0.475, -0.2], [1.06, 0.475, -0.7], [0.96, 0.475, -1.2], [0.8, 0.475, -1.55], [0.62, 0.475, -1.58]], low: V3[] = [[0.93, 0.335, -0.18], [1.01, 0.335, -0.28], [1.0, 0.335, -0.72], [0.9, 0.335, -1.2], [0.76, 0.335, -1.48], [0.6, 0.335, -1.52]];
  s.path('paint', high, 0.015, 6, 0.4, 3).path('paint', low, 0.013, 6, 0.4, 3);
  for (let i = 1; i < 5; i++) { const [a, b] = [high[i]!, low[i]!]; s.rod('paint', a, b, 0.011, 5).rod('paint', b, [b[0] - 0.12, 0.33, b[2] + 0.02], 0.011, 5); }
}

function turret(s: Shop) {
  const skin = shell(s);
  inside(s);
  s.at([0.53, RIM, -0.53], () => {
    s.turn('paint', [[0.345, 0.02], [0.385, 0.02], [0.385, 0.075], [0.345, 0.075], [0.345, 0.02]], 36);
    for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.4; s.turn('steel', [[0.026, 0.01], [0.026, 0.085], [0, 0.09]], 9, [Math.sin(a) * 0.325, 0, Math.cos(a) * 0.325]); }
    s.slab('canvas', [0, 0.05, 0.33], [0.3, 0.06, 0.04], 0.015);
    for (const x of [-0.055, 0.055]) s.extrude('turret', 'paint', [[0.4, 0.05], [0.28, 0.05], [0.33, 0.36], [0.39, 0.36]], 0.02, [x - 0.01, 0, 0], [0, HALF, 0], 0.003);
  });
  s.at([0.53, 1.12, -0.88], () => { m2(s, 1.0); });
  s.both(() => {
    basket(s);
    s.slab('paint', [0.92, 0.245, 0.46], [0.18, 0.25, 0.56], [0, -0.55, 0], 0.012).slab('paint', [0.92, 0.375, 0.46], [0.19, 0.014, 0.57], [0, -0.55, 0], 0.004);
    s.eye([0.635, 0.52, 0.725], [0, 0.72, 0.2], 0.075, 0.021, 'cast');
    for (const [x, z] of [[0.875, 0.3], [0.898, 0.03], [0.9, -0.27]] as const) for (const [a, b] of [[[0, 0.63, 0.05], [0, 0.5, 0.05]], [[0, 0.5, 0.05], [0, 0.5, -0.05]], [[0, 0.5, -0.05], [0, 0.63, -0.05]]] as [V3, V3][]) s.rod('paint', [x + (0.63 - a[1]) * 0.22, a[1], z + a[2]], [x + (0.63 - b[1]) * 0.22, b[1], z + b[2]], 0.012, 5);
  });
  s.path('paint', [[-0.76, 0.69, 0.4], [-0.76, 0.81, 0.4], [-0.38, 0.81, 0.4], [-0.38, 0.69, 0.4]], 0.015, 6, 0.1, 3).path('paint', [[0.15, 0.69, 0.4], [0.15, 0.83, 0.4], [0.7, 0.83, 0.38], [0.8, 0.82, 0.1], [0.8, 0.69, -0.06]], 0.015, 6, 0.15, 3);
  s.at([0, RIM, -1.28], () => { s.slab('paint', [0, 0.012, 0], [0.86, 0.024, 0.42], 0.006); for (const x of [-0.25, 0.25]) s.rod('paint', [x - 0.05, 0.025, 0.21], [x + 0.05, 0.025, 0.21], 0.018, 7); s.handle([-0.07, 0.024, -0.1], [0.07, 0.024, -0.1], [0, 1, 0], 0.03); });
  s.at([0.36, RIM, 0.62], () => { s.scope([0, 0, 0], 0, [0.2, 0.08, 0.13], 'cast'); });
  s.at([0, 0.5, -1.688], [-0.23, Math.PI, 0], () => {
    for (let i = 0; i < 6; i++) s.at([-0.375 + i * 0.15, 0, 0.035], () => { s.slab('steel', [0, 0, 0], [0.125, 0.29, 0.03], 0.006).slab('steel', [0, 0, 0.035], [0.035, 0.27, 0.05], 0.008); });
    for (const y of [-0.12, 0.12]) s.slab('paint', [0, y, 0.066], [0.96, 0.028, 0.012], 0.003);
  });
  s.whip([-0.55, RIM, -1.2], 1.8, 0.08);
  for (const k of [1, -1]) stamp(s, 'white', digits('14', 0.17), [k * 0.8, 0.585, -1.0], [k, 0.22, -0.18], [-0.18, 0, -k], skin, 0.006);
}

const STANDING: Seat['pose']['feet'] = [[0.12, -0.8, 0.0], [-0.13, -0.8, -0.04]];
const COMMANDER: V3 = [0.41, -0.06, -0.36];
const MEN: readonly Seat[] = [
  { group: 'turret', tag: 'gunner', at: [0.42, -0.3, 0.22], face: 'brandt', outfit: 'americanGoggles', pose: { lean: 0.08, nod: 0.1, left: { at: [0.13, 0.26, 0.4], along: [-0.2, 0.2, 1], palm: [-0.4, -1, 0], around: 0.02 }, right: { at: [-0.16, 0.3, 0.38], along: [0.1, 0.2, 1], palm: [0.4, -1, 0], around: 0.02 }, feet: [[0.14, -0.38, 0.4], [-0.14, -0.38, 0.4]] } },
  { group: 'turret', tag: 'commander', at: COMMANDER, yaw: 0.15, face: 'hale', outfit: 'american', pose: { look: 0.35, left: { at: [0.217, 0.83, 0.205], along: [0.9, 0.1, 0.5], palm: [0, -1, 0], around: 0.02 }, right: { at: [-0.276, 0.62, 0.42], along: [0.1, -0.35, 1], palm: [0, -1, -0.35], around: 0.009 }, feet: STANDING }, follow: rightOnGun(COMMANDER, [0, 0.41, 0.72]) },
  { group: 'turret', tag: 'loader', at: [-0.44, -0.16, -0.02], yaw: -0.5, face: 'veit', outfit: 'americanGoggles', pose: { look: -0.3, nod: 0.2, left: { at: [0.14, 0.2, 0.34], along: [-0.4, 0.1, 1], palm: [-1, 0.2, 0], around: 0.034 }, right: { at: [-0.14, 0.2, 0.36], along: [0.4, 0.1, 1], palm: [1, 0.2, 0], around: 0.034 }, feet: STANDING } },
];

/** The low cast shield with round shoulders: one rounded outline, drawn in and forward ring by ring. */
function shield(): THREE.BufferGeometry {
  const W = 0.475, T = 0.19, B = -0.275, C = 0.13, outline = (inset: number, z: number): V3[] => {
    const c = Math.min(C - inset * 0.3, (T - B) / 2 - inset), out: V3[] = [];
    for (const [x, y, a0] of [[W - inset - c, T - inset - c, 0], [-(W - inset - c), T - inset - c, 1], [-(W - inset - c), B + inset + c, 2], [W - inset - c, B + inset + c, 3]] as const) for (let i = 0; i <= 5; i++) { const a = (a0 + i / 5) * HALF; out.push([x + Math.cos(a) * c, y + Math.sin(a) * c, z]); }
    return out;
  };
  const rows = [[0, 0.02], [0, 0.2], [0.01, 0.255], [0.035, 0.305], [0.075, 0.34], [0.13, 0.36], [0.2, 0.37]].map(([i, z]) => outline(i!, z!)), n = rows[0]!.length;
  rows.push(rows.at(-1)!.map((): V3 => [0, (T + B) / 2, 0.373]));
  const idx: number[] = [];
  for (let r = 0; r + 1 < rows.length; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + ((i + 1) % n); idx.push(a, b, b + n, a, b + n, a + n); }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function gun(s: Shop, muzzle: number) {
  s.into('gun', () => {
    s.add('gun', 'cast', shield());
    s.slab('cast', [0.01, -0.055, 0.36], [0.54, 0.43, 0.09], 0.03);
    s.lathe('gun', 'cast', [[0.165, 0.38], [0.16, 0.425], [0.12, 0.44], [0.115, 0.52], [0.1, 0.535], [0.08, 0.537]], 28);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.52; s.bolt([Math.cos(a) * 0.14, Math.sin(a) * 0.14, 0.425], [0, 0, 1], 0.024, 0.024, 'cast'); }
    s.slab('cast', [0.235, 0.1, 0.41], [0.11, 0.12, 0.06], 0.025).slab('lens', [0.235, 0.095, 0.442], [0.055, 0.045, 0.006]).slab('cast', [0.235, 0.165, 0.43], [0.13, 0.02, 0.09], [0.15, 0, 0], 0.006);
    s.slab('cast', [-0.13, 0.2, 0.25], [0.17, 0.05, 0.16], [0.4, 0, 0], 0.018);
    s.both(() => { s.handle([0.385, -0.02, 0.335], [0.385, 0.08, 0.335], [0.3, 0, 0.95], 0.045, 0.014, 'cast').slab('base', [0.2, 0, -0.35], [0.018, 0.3, 0.8], 0.006); });
    s.slab('base', [0, -0.05, -0.76], [0.42, 0.2, 0.02]).slab('base', [0.16, 0.2, -0.05], [0.1, 0.1, 0.4], 0.02);
  });
  s.lathe('barrel', 'steel', [[0.11, -0.2], [0.11, 0.1]], 18).box('barrel', 'steel', [0, 0, -0.35], [0.27, 0.27, 0.3], 0.02).box('barrel', 'dark', [0, 0.02, -0.505], [0.14, 0.2, 0.014]);
  s.lathe('barrel', 'paint', [[0.09, 0.5], [0.088, 1.0], [0.064, muzzle - 0.4], [0.064, muzzle - 0.33]], 24);
  const at = (z: number) => muzzle - 0.36 + z, BORE = 0.039;
  s.lathe('barrel', 'paint', [[0.064, at(0)], [0.084, at(0.012)], [0.094, at(0.04)], [0.1, at(0.095)], [BORE, at(0.1)]], 22).lathe('barrel', 'paint', [[BORE, at(0.255)], [0.1, at(0.26)], [0.1, at(0.32)], [0.086, muzzle], [BORE, muzzle]], 22);
  for (const k of [1, -1]) s.box('barrel', 'paint', [0, k * 0.074, at(0.178)], [0.15, 0.052, 0.2], 0.018);
  s.lathe('barrel', 'dark', [[BORE, muzzle - 0.001], [BORE, at(0.255)]], 14).lathe('barrel', 'dark', [[BORE, at(0.101)], [0, at(0.099)]], 14);
}

export function buildM18(def: GroundDef): VehicleModel {
  const s = new Shop();
  s.plates(def.plates);
  m18Body(s);
  s.into('turret', () => { turret(s); });
  gun(s, def.gun.barrelLength);
  return {
    groups: s.build(),
    men: MEN,
    stains: [[0, 1.1, -2.7, 0.5], [0, 1.88, 4.2, 0.26], [0.5, 1.5, -2.3, -0.3]],
    running: m18Running(),
  };
}
