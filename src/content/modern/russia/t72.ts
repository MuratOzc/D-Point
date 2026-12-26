import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { plate, type PlateSpec } from '../../blueprint.ts';
import { at, bothSides, carve, hullShell, punch, shift, sidePanel, solid } from '../build.ts';

const steel = (mm: number, name?: string): PlateSpec => ({ mm, name });
export const hull72: ArmorPlate[] = (() => {
  let p = hullShell({
    yb: 0.47, ys: 0.86, yd: 1.32, wt: 1.08, ws: 1.09, wd: 1.09,
    belly: [2.62, -3.05], nose: 3.24, glacis: 2.08, rear: [-3.24, -3.3],
    ufp: { mm: 215, mat: 'composite', ke: 0.98, ce: 1.4 }, lfp: steel(85), bellyMm: steel(20), floor: steel(80), rearUp: steel(45), rearLow: steel(40),
    stops: [1.4, -1.15],
    side: [steel(80, 'Left side, driver'), steel(80, 'Left side, fighting compartment'), steel(70, 'Left side, engine')],
    lower: [steel(70), steel(60), steel(50)],
    deck: [steel(40), steel(40), steel(20, 'Engine deck')],
  });
  p = punch(p, 'hull_deck', 0, 0.18, 1.05);
  p = carve(p, 'hull_deck_0', 'hatch_driver', steel(22, "Driver's hatch"), { x: [-0.32, 0.32], z: [1.44, 1.98] });
  return carve(p, 'hull_ufp', 'vision_notch', { mm: 130, mat: 'composite', ke: 0.9, ce: 1.2, name: "Driver's vision notch" }, { x: [-0.24, 0.24], z: [2.08, 2.4] });
})();
export const glacis72: ArmorPlate[] = ([[[0.34, 1.02], [0.03, 0.5]], [[-0.33, 0.33], [0.03, 0.5]], [[-1.02, -0.34], [0.03, 0.5]], [[0.34, 1.02], [0.52, 0.96]], [[-1.02, -0.34], [0.52, 0.96]]] as [[number, number], [number, number]][])
  .map(([x, t], i): ArmorPlate => {
    const p = (px: number, k: number): V3 => [px, 0.86 + 0.46 * k, 3.24 - 1.16 * k];
    const flat = plate(`era_glacis_${i}`, 'hull', [p(x[1], t[0]), p(x[1], t[1]), p(x[0], t[1]), p(x[0], t[0])], { mm: 20, mat: 'era', ke: 3, ce: 11, hidden: true, name: 'Glacis reactive armour' }, [0, 0.6, 1.5]);
    return { ...flat, verts: shift(flat.verts, 0.07) };
  });

const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export type Edge = [V3, V3];
export function wedges(tip: Edge, top: Edge, low: Edge, n: number, spec: PlateSpec, inside: V3, gap = 0): ArmorPlate[] {
  const out: ArmorPlate[] = [];
  for (let i = 0; i < n; i++) {
    const [a, b] = [i / n, (i + 1) / n];
    for (const [id, edge, name] of [['up', top, 'Left turret reactive armour'], ['low', low, 'Left lower reactive armour']] as const) {
      const [p, q, r, s] = [mix(...tip, a), mix(...tip, b - gap), mix(...edge, b), mix(...edge, a)];
      out.push(...bothSides(`era_${id}_${i}a`, 'turret', [p, q, r], { ...spec, name }, inside), ...bothSides(`era_${id}_${i}b`, 'turret', [p, r, s], { ...spec, name }, inside));
    }
  }
  return out;
}
export const mantlet72: ArmorPlate[] = solid('mantlet', 'gun', [0, 0, 0.5], [
  { id: 'front', at: [[0, -0.24, 0.78], [1, -0.24, 0.78], [0, 0.22, 0.7]], mm: 180, mat: 'cast', name: 'Gun mantlet' },
  { id: 'side', sym: true, at: at(0, 0.32), mm: 90, mat: 'cast', name: 'Left mantlet side' },
  { id: 'top', at: at(1, 0.22), mm: 45, mat: 'cast', name: 'Mantlet top' },
  { id: 'under', at: at(1, -0.24), mm: 45, mat: 'cast', name: 'Mantlet underside' },
  { id: 'back', at: at(2, 0.35), mm: 30, mat: 'cast', name: 'Gun rotor' },
]);

type XZ = readonly [x: number, z: number];
export interface CastPlan {
  brow: XZ; ear: XZ; hip: XZ; tail: XZ;
  browY: number; roofY: number; tailY: number; ring: number;
  front: PlateSpec; cheek: PlateSpec; side: PlateSpec; quarter: PlateSpec; rear: PlateSpec; slope: PlateSpec; roof: PlateSpec;
}
const FOOT = 0.04;
export function castTurret(c: CastPlan): ArmorPlate[] {
  const [xb, zb] = c.brow, [xe, ze] = c.ear, [xh, zh] = c.hip, [xt, zt] = c.tail, back = 0.12;
  const p = solid('turret', 'turret', [0, 0.4, 0], [
    { id: 'front', at: [[0, FOOT, zb], [1, FOOT, zb], [0, c.browY, zb - back]], name: 'Gun embrasure', ...c.front },
    { id: 'cheek', sym: true, at: [[xb, FOOT, zb], [xe, FOOT, ze], [xb, c.browY, zb - back]], name: 'Left turret cheek', ...c.cheek },
    { id: 'side', sym: true, at: [[xe, FOOT, ze], [xh, FOOT, zh], [xe - 0.08, 0.7, ze]], name: 'Left turret side', ...c.side },
    { id: 'quarter', sym: true, at: [[xh, FOOT, zh], [xt, FOOT, zt], [xh - 0.06, 0.7, zh]], name: 'Left turret rear quarter', ...c.quarter },
    { id: 'roof_front', at: [[0, c.browY, zb - back], [1, c.browY, zb - back], [0, c.roofY, ze]], name: 'Turret roof, front slope', ...c.slope },
    { id: 'roof', at: [[0, c.roofY, ze], [1, c.roofY, ze], [0, c.tailY, zt]], name: 'Turret roof', ...c.roof },
    { id: 'rear', at: at(2, zt), name: 'Turret rear', ...c.rear },
    { id: 'floor', at: at(1, FOOT), mm: 20, name: 'Turret underside' },
  ]);
  const roofed = carve(punch(p, 'turret_floor', 0, 0, c.ring), 'turret_roof', 'hatch_commander', steel(25, "Commander's hatch"), { x: [-0.86, -0.3], z: [-0.58, -0.02] });
  return carve(roofed, 'turret_roof', 'hatch_gunner', steel(25, "Gunner's hatch"), { x: [0.3, 0.84], z: [-0.54, -0.02] });
}
export function skirtPanels(front: number, step: number, n: number, x: number, y0: number, y1: number, nose: number, spec: PlateSpec): ArmorPlate[] {
  return Array.from({ length: n }, (_, i) => {
    const z = front - i * step;
    return sidePanel(`era_skirt_${i}`, x, [[z, i ? y1 : nose], [z, y0], [z - step + 0.03, y0], [z - step + 0.03, y1]], { mat: 'era', name: 'Left skirt reactive armour', ...spec });
  }).flat();
}
