import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { polyNormal } from '../../../../content/blueprint.ts';
import { ringOf } from '../../../../content/ww2/shape.ts';
import { FLAK_BARRELS, WIRBEL_FRONT, WIRBEL_TURRET } from '../../../../content/ww2/germany/wirbelwind.ts';
import { PZ4_HULL } from '../../../../content/ww2/germany/pz4hull.ts';
import type { Seat } from '../../../men/man.ts';
import { nods } from '../../../men/seats.ts';
import type { VehicleModel } from '../../kit.ts';
import { paste } from '../german.ts';
import { crossBars, digits, stamp } from '../marks.ts';
import { castSkin, Shop } from '../shop.ts';
import { clip } from '../stow.ts';
import { pz4Running } from './pz4gear.ts';
import { PZ4_FENDER, pz4Bow, pz4EngineDeck, pz4Fenders, pz4RearEnd, pz4Superstructure } from './pz4hull.ts';

const f = PZ4_FENDER + 0.035, RINGS = WIRBEL_TURRET.map(ringOf) as [V3[], V3[], V3[]], SIDES = RINGS[0].length, BASKET = 0.82;

function hull(s: Shop) {
  pz4Bow(s);
  pz4Superstructure(s);
  pz4Fenders(s);
  pz4EngineDeck(s);
  pz4RearEnd(s, { links: true });
  s.tool('axe', [-1.2, f, 1.62], [0, Math.PI, 0]).tool('shovel', [-1.37, f, 0.95]).tool('bar', [-1.4, f, -0.2]).tool('jack', [-1.34, f - 0.02, -1.7]);
  for (const [x, z0, z1] of [[1.34, -0.9, -2.2], [1.4, -0.9, -2.2]] as const) s.rod('wood', [x, f + 0.01, z0], [x, f + 0.01, z1], 0.02, 7);
  for (const z of [-1.15, -1.95]) clip(s, [1.37, PZ4_FENDER + 0.005, z], [0, 0, 0], 0.13);
  s.at([PZ4_HULL.wide, 1.5, 0.35], () => { s.slab('cast', [0.05, 0, 0], [0.11, 0.26, 0.2], 0.03); }).whip([1.31, 1.62, 0.35], 1.5, 0.07);
}

function onWall(s: Shop, side: number, level: 0 | 1, u: number, v: number, build: () => void) {
  const j = (side + 1) % SIDES, q = [RINGS[level][side]!, RINGS[level][j]!, RINGS[level + 1]![j]!, RINGS[level + 1]![side]!], mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const n = polyNormal(q), c = mix(mix(q[0]!, q[1]!, u), mix(q[3]!, q[2]!, u), v), k = n[0] * c[0] + n[2] * (c[2] + 0.2) > 0 ? 1 : -1;
  s.at(c, [-Math.asin(n[1] * k), Math.atan2(n[0] * k, n[2] * k), 0], build);
}

function shell(s: Shop) {
  const [lo, mid, hi] = RINGS, inside = (verts: V3[]) => {
    const n = polyNormal(verts), c = verts[0]!, k = n[0] * c[0] + n[2] * (c[2] + 0.2) > 0 ? 1 : -1;
    s.leaf('base', (k > 0 ? verts : [...verts].reverse()).map((p): V3 => [p[0] - n[0] * k * 0.004, p[1] - n[1] * k * 0.004, p[2] - n[2] * k * 0.004]), 0.034, 0.006);
  };
  for (let i = 1; i < SIDES - 1; i++) { inside([lo[i]!, lo[i + 1]!, mid[i + 1]!, mid[i]!]); inside([mid[i]!, mid[i + 1]!, hi[i + 1]!, hi[i]!]); }
  for (const p of WIRBEL_FRONT) if (!p.slot) { inside(p.verts); inside(p.verts.map(([x, y, z]): V3 => [-x, y, z]).reverse()); }
  for (let i = 0; i < SIDES; i++) {
    const j = (i + 1) % SIDES;
    s.weld(lo[i]!, mid[i]!, 0.011).weld(mid[i]!, hi[i]!, 0.011);
    if (i && i < SIDES - 1) s.weld(mid[i]!, mid[j]!, 0.012);
  }
  const y0 = lo[0]![1] + 0.004, floor = lo.map((p): V3 => [p[0], y0, p[2]]), rim = floor.map((p): V3 => { const l = Math.hypot(p[0], p[2]); return [(p[0] / l) * BASKET, y0, (p[2] / l) * BASKET]; });
  s.add(s.g, 'base', castSkin([floor, rim], 1, 1)).turn('dark', [[BASKET, y0], [BASKET, y0 - 1], [0, y0 - 1]], 28).turn('steel', [[0.88, -0.004], [0.88, 0.095]], 32);
}

function turret(s: Shop) {
  shell(s);
  for (const [side, u, v] of [[1, 0.5, 0.5], [7, 0.5, 0.5], [3, 0.62, 0.52], [5, 0.38, 0.52]] as const) onWall(s, side, 1, u, v, () => { s.lathe('turret', 'cast', [[0.036, 0], [0.034, 0.016], [0.016, 0.02], [0.014, 0.034], [0, 0.036]], 12); });
  for (const side of [3, 5]) onWall(s, side, 0, side === 3 ? 0.1 : 0.9, 0.3, () => { s.lathe('turret', 'dark', [[0.02, 0.003], [0, 0.003]], 10); });
  onWall(s, 0, 1, 0.22, 0.56, () => {
    s.slab('paint', [0, 0, 0.008], [0.16, 0.15, 0.018], 0.005);
    for (const x of [-0.05, 0.05]) s.rod('cast', [x - 0.02, 0.08, 0.018], [x + 0.02, 0.08, 0.018], 0.014, 7).slab('cast', [x, 0.045, 0.02], [0.03, 0.06, 0.012], 0.003);
  });
  s.both((k) => {
    for (let i = 0; i < 4; i++) s.at([0.69 + i * 0.07, 0.11, 0.08], [0, 0.1, 0], () => { magazine(s); });
    s.slab('base', [0.795, 0.17, 0.08], [0.32, 0.04, 0.26]).slab('base', [0.795, 0.23, -0.05], [0.32, 0.16, 0.016]).slab('base', [0.795, 0.23, 0.21], [0.32, 0.16, 0.016]);
    s.slab('base', [0.2, -0.2, 0.3], [0.05, 0.9, 0.42], 0.02).slab('base', [0.2, 0.4, 0.3], [0.06, 0.42, 0.24], 0.03).spin('steel', [[0.09, 0], [0.09, 0.03], [0.05, 0.05], [0, 0.05]], 14, [0.22, 0.6, 0.3]);
    if (k > 0) s.at([0.12, 0.36, -0.12], () => { s.spin('dark', [[0.12, 0], [0.13, -0.01], [0.145, 0], [0.13, 0.01], [0.12, 0]], 18, [0.08, 0, 0]).rod('steel', [0, 0, 0], [0.1, 0, 0], 0.016, 7).rod('steel', [0.08, -0.12, 0], [0.08, 0.12, 0], 0.01, 5).rod('wood', [0.08, 0.12, 0], [0.16, 0.12, 0], 0.017, 7); });
  });
  s.at([0, -0.18, -0.42], () => {
    s.slab('canvas', [0, 0.02, 0], [0.4, 0.06, 0.34], 0.025).slab('canvas', [0, 0.24, -0.2], [0.38, 0.34, 0.05], [-0.15, 0, 0], 0.02).rod('dark', [0, -0.7, 0], [0, 0, 0], 0.04, 9);
    for (const x of [-0.12, 0.12]) s.slab('steel', [x, -0.36, 0.38], [0.1, 0.02, 0.2], [-0.5, 0, 0]);
  });
  const skin = castSkin(RINGS, 1, 1), c = crossBars(0.26);
  for (const k of [1, -1]) {
    const n: V3 = [k * 0.82, 0.42, -0.38], u: V3 = [-0.42, 0, -k * 0.9];
    stamp(s, 'black', digits('52', 0.24), [k * 0.86, 0.8, k > 0 ? -0.42 : -0.95], n, u, skin, 0.006);
    stamp(s, 'white', c.white, [k * 0.7, 0.8, k > 0 ? -0.95 : -0.42], n, u, skin, 0.006);
    stamp(s, 'black', c.black, [k * 0.7, 0.8, k > 0 ? -0.95 : -0.42], n, u, skin, 0.006);
  }
}
function magazine(s: Shop): void {
  s.slab('dark', [0, 0.18, 0], [0.045, 0.26, 0.17], [0.12, 0, 0], 0.008).slab('steel', [0, 0.31, -0.012], [0.03, 0.02, 0.12], [0.12, 0, 0]);
}

const standing: Seat['pose']['feet'] = [[0.12, -0.82, 0.0], [-0.13, -0.82, -0.04]];
const MEN: readonly Seat[] = [
  {
    group: 'turret', tag: 'gunner', at: [0, -0.02, -0.36], face: 'brandt', outfit: 'gunner',
    pose: { left: { at: [0.25, 0.5, 0.24], along: [-0.1, 0.45, 1], palm: [0, -1, 0.45], around: 0.018 }, right: { at: [-0.13, 0.13, 0.33], along: [0.15, -0.1, 1], palm: [0, -1, -0.1] }, feet: [[0.18, -0.4, 0.33], [-0.18, -0.4, 0.33]] },
    follow: nods(0.55, 0.12),
  },
  { group: 'turret', tag: 'loader', at: [0.52, 0.0, -0.31], yaw: -0.35, face: 'hale', outfit: 'gunner', pose: { look: -0.1, nod: 0.18, left: { at: [0.12, 0.36, 0.36], along: [-0.4, 0.1, 1], palm: [-1, 0.1, 0], around: 0.03 }, right: { at: [-0.16, 0.3, 0.36], along: [0.4, 0.1, 1], palm: [1, 0.1, 0], around: 0.03 }, feet: standing } },
  { group: 'turret', tag: 'loader2', at: [-0.52, 0.0, -0.31], yaw: 0.35, face: 'veit', outfit: 'loader', pose: { look: 0.35, left: { at: [0.14, 0.26, 0.36], along: [-0.4, 0.1, 1], palm: [-1, 0.1, 0], around: 0.03 }, right: { at: [-0.12, 0.36, 0.34], along: [0.4, 0.1, 1], palm: [1, 0.1, 0], around: 0.03 }, feet: standing } },
];

function gun(s: Shop, muzzle: number) {
  s.into('gun', () => {
    s.both(() => {
      s.slab('base', [0.265, 0, 0.02], [0.03, 0.42, 0.56], 0.02);
      s.slab('base', [0.14, 0, 0.27], [0.28, 0.05, 0.06], 0.01);
    });
    for (const [x, y] of FLAK_BARRELS) {
      const k = Math.sign(x);
      s.slab('dark', [x, y, -0.18], [0.085, 0.115, 0.74], 0.012).slab('steel', [x, y + 0.062, -0.1], [0.05, 0.014, 0.46]).slab('dark', [x, y, -0.58], [0.06, 0.09, 0.1], 0.015);
      s.slab('steel', [x, y - 0.02, 0.24], [0.1, 0.1, 0.14], 0.012);
      s.at([x + k * 0.12, y, -0.1], [0, 0, k * -1.35], () => { s.slab('dark', [0, 0.03, 0], [0.045, 0.25, 0.17], 0.008); });
      s.rod('steel', [x + k * 0.045, y + 0.03, -0.32], [x + k * 0.11, y + 0.03, -0.32], 0.012, 6);
    }
    s.rod('dark', [0, 0.16, -0.05], [0, 0.42, -0.3], 0.018, 7).slab('dark', [0, 0.44, -0.3], [0.2, 0.13, 0.16], 0.02).slab('lens', [0, 0.45, -0.212], [0.11, 0.07, 0.01]);
    for (const r of [0.05, 0.09]) s.lathe('gun', 'steel', [[r - 0.004, 0], [r, -0.004], [r + 0.004, 0], [r, 0.004], [r - 0.004, 0]], [0, 0.62, -0.24], 18);
    s.rod('steel', [0, 0.5, -0.24], [0, 0.71, -0.24], 0.005, 5).rod('steel', [-0.09, 0.62, -0.24], [0.09, 0.62, -0.24], 0.005, 5);
  });
  for (const [x, y] of FLAK_BARRELS) {
    s.lathe('barrel', 'dark', [[0.034, 0.28], [0.036, 0.4], [0.03, 0.44], [0.027, 0.5], [0.022, muzzle - 0.24], [0.022, muzzle - 0.2]], [x, y, 0], 14);
    s.lathe('barrel', 'dark', [[0.026, muzzle - 0.2], [0.028, muzzle - 0.17], [0.044, muzzle - 0.01], [0.044, muzzle], [0.036, muzzle], [0.012, muzzle - 0.14], [0, muzzle - 0.14]], [x, y, 0], 14);
    for (let i = 0; i < 3; i++) s.lathe('barrel', 'dark', [[0.029, 0.56 + i * 0.05], [0.033, 0.57 + i * 0.05], [0.029, 0.58 + i * 0.05]], [x, y, 0], 12);
  }
}

export function buildWirbelwind(def: GroundDef): VehicleModel {
  const s = new Shop();
  s.plates(def.plates, (p) => (p.group === 'hull' ? paste(p) : undefined));
  hull(s);
  s.into('turret', () => { turret(s); });
  gun(s, def.gun.barrelLength);
  return {
    groups: s.build(),
    men: MEN,
    stains: [[-0.12, 1.32, -2.82, 0.42], [0, 2.28, 1.7, 0.4], [0.3, 1.7, -1.6, -0.3]],
    running: pz4Running(true),
  };
}
