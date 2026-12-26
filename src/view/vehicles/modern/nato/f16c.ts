import { flyer } from '../../../men/seats.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { F16_LINES as L } from '../../../../content/modern/nato/f16c.ts';
import { body } from '../../../../content/air/lines.ts';
import { bodyBays } from '../../air/bays.ts';
import { AirBuilder, type AirModel, bodySide, finFace, sub, wingFace } from '../../air/build.ts';
import { combiner, hud, tub } from '../../air/cockpit.ts';
import { hands } from '../../air/moves.ts';
import { barrel, burner, c, canopy, duct, gearLeg, light, nozzle, pitot, pylon, controls, seat, store, tank, type CanopySpec } from '../../air/details.ts';
import { type Dial, NATO } from '../../air/dials.ts';
import { fold, leg } from '../../air/live.ts';
import { facing, gauge, screen } from '../../air/panel.ts';

const GREY = 0x4a4f52, WHITE = 0xd3d6d2, GREEN = '#59e08c';
const glass = body([
  [5.62, 0.28, 0.2, 0.175, 0.1], [5.35, 0.29, 0.31, 0.34, 0.1], [5, 0.3, 0.385, 0.53, 0.1], [4.5, 0.31, 0.43, 0.75, 0.1], [4, 0.32, 0.45, 0.87, 0.1], [3.5, 0.33, 0.45, 0.86, 0.1], [3, 0.35, 0.44, 0.74, 0.1], [2.5, 0.38, 0.4, 0.55, 0.1], [2.05, 0.4, 0.32, 0.36, 0.1],
]);
const FRAMES: CanopySpec = { bows: [[2.92, 0.09, -0.1], [5.55, 0.04]], sill: 0.05 };

function airframe(b: AirBuilder) {
  b.loft(L.fuselage, {
    surf: 'fuselage', cuts: [6.35, 5.15, 2.95, 6.28], seg: 13, step: 0.35,
    skip: (z, s) => z < 5.15 && z > 2.95 && s > 0.45 && s < 1.55,
  });
  const bays = bodyBays(b, L.intake, [
    { at: [1.55, 2.62], over: [2.72, 3.28], open: 1.6, depth: 0.26 },
    { at: [-0.75, 0.95], over: [3.06, 3.62], open: 1.75, to: 0.35, depth: 0.3 }, { at: [-0.75, 0.95], over: [2.38, 2.94], open: -1.75, to: 0.35, depth: 0.3 },
  ], WHITE);
  b.loft(L.intake, { surf: 'intake', seg: 11, step: 0.4, ...bays.skin });
  bays.close();
  b.both(() => {
    b.wing(L.strake, { surf: 'strake', seg: 9, step: 0.2 });
    b.wing(L.wing, { surf: 'wing', seg: 11, step: 0.5, controls: [{ name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 1.32, to: 3.3, hinge: 0.79, gain: -0.32 }] });
    b.node('elevator', [0.86, -0.03, -4.7], [1, 0, 0], 0.32, () => b.wing(L.tailplane, { surf: 'tailplane', seg: 9, step: 0.5 }));
    b.wing(L.ventral, { surf: 'ventral', axis: 1, seg: 7 });
    b.loft(body([[0.2, 0, 0.12, 0.04, 0.06, 4], [-1.6, 0, 0.3, 0.09, 0.12, 4], [-3.6, 0, 0.3, 0.1, 0.13, 4], [-5.0, -0.02, 0.24, 0.075, 0.09, 4], [-5.45, -0.03, 0.22, 0.02, 0.03, 4]], 0.82), { surf: 'shelf', seg: 7, step: 0.5 });
  });
  b.wing(L.fin, { surf: 'fin', axis: 1, seg: 11, step: 0.45, controls: [{ name: 'rudder', from: 1.15, to: 2.95, hinge: 0.74, gain: 0.4 }] });
  b.loft(body([[-1.2, 0.62, 0.02, 0.02, 0.05], [-1.9, 0.62, 0.12, 0.14, 0.1], [-3.6, 0.6, 0.16, 0.22, 0.12], [-5.3, 0.62, 0.13, 0.2, 0.14], [-5.9, 0.64, 0.09, 0.12, 0.1]]), { surf: 'spine', seg: 7, step: 0.5, capR: { mat: 'dark' } });
}
function markings(b: AirBuilder) {
  b.mark(wingFace(L.wing, 3.1, -1.6, 1), 'usafLow', 0.5);
  b.both(() => { if (b.mirrored) b.mark(wingFace(L.wing, 3.1, -1.6, -1), 'usafLow', 0.5); });
  b.both(() => b.mark(wingFace(L.wing, 1.75, -2.25, 1), 'noStepLow', 0.07));
  for (const s of [1, -1] as const) {
    b.mark(bodySide(L.intake, 1.95, -0.6, s), 'usafLow', 0.34);
    b.mark(bodySide(L.intake, 3.5, -0.68, s), 'intake', 0.17);
    b.mark(bodySide(L.fuselage, 4.6, 0.22, s), 'rescue', 0.1);
    b.mark(bodySide(L.fuselage, 3.75, 0.24, s), 'ejection', 0.15);
    b.mark(bodySide(L.fuselage, 5.45, -0.12, s), 'dataMod', 0.09);
    b.mark(finFace(L.fin, 2.48, -4.7, s), 'hd', 0.4);
    b.mark(finFace(L.fin, 2.14, -4.4, s), 'af91', 0.16);
  }
}
export function buildF16(def: AirDef): AirModel {
  const b = new AirBuilder();
  airframe(b);
  markings(b);
  duct(b, L.intake, 4.02, 1.35, { shrink: 0.93, lipR: 0.03, wall: { mat: 'decal', color: 0xb9bcbb } });
  b.slab([[0.02, -0.5, 3.9], [0.02, -0.92, 3.9], [0.02, -0.92, 2.7], [0.02, -0.5, 2.7]], 0.03, c(0x9fa3a3));
  b.slab([[0.36, -0.44, 4.18], [-0.36, -0.44, 4.18], [-0.42, -0.42, 3.4], [0.42, -0.42, 3.4]], 0.02);
  pitot(b, [0, -0.02, 8], 8.6, 0.016);
  nozzle(b, [0, 0.05, -5.13], 0.545, 0.43, 0.95, 15);
  burner(b, [0, 0.05, -6.05], 0.4, 4.2, 1.5);
  b.outer(() => {
    tub(b, L.fuselage, 5.12, 2.95, 0.45, GREY, { floor: -0.32 });
    canopy(b, glass, FRAMES);
    seat(b, [0, 0.11, 4.09], { modern: true, h: 0.9, lean: -0.36 });
    controls(b, [[-0.35, 0.3, 4.205], [-0.344, 0.545, 4.197]], [[0.345, 0.2, 4.215], [0.333, 0.41, 4.2]]);
    b.box(c(0x17191a), [0, 0.5, 4.78], [0.56, 0.3, 0.3], 0.05);
    hud(b, [0, 0.98, 4.76], 0.18, 0.2, { base: 0.14 });
  });
  b.box(c(0x2a2d2e), [0, 0.42, 3.08], [0.6, 0.18, 0.3]);
  barrel(b, [0.66, 0.36, 3.3], 0.05, 0.3, { mat: 'dark' });
  b.loft(body([[3.34, 0.36, 0.05, 0.07, 0.07], [3.1, 0.36, 0.1, 0.11, 0.11], [2.5, 0.34, 0.12, 0.12, 0.12], [1.9, 0.32, 0.03, 0.03, 0.03]], 0.6), { seg: 6 });
  const sta = def.weapons[1].muzzles[2];
  b.both((side) => {
    const n = side > 0 ? 0 : 1;
    b.box({}, [4.62, 0, -0.75], [0.09, 0.1, 2.5], 0.03);
    b.store(1, n, () => store(b, 'aim9m', [4.74, 0, -0.6]));
    pylon(b, sta[0], -0.9, -2.3, 0, -0.16, 0.09);
    b.box({}, [sta[0], -0.2, -1.3], [0.07, 0.07, 2.2], 0.02);
    b.store(1, 2 + n, () => store(b, 'aim9m', [sta[0], -0.32, -1]));
    pylon(b, 2.95, 0.1, -2.1, -0.02, -0.42, 0.13);
    b.box({}, [2.95, -0.5, -0.85], [0.16, 0.16, 2], 0.04);
    ([[2.95, -0.76, -0.75], [2.7, -0.52, -0.75], [3.2, -0.52, -0.75]] as V3[]).forEach((p, i) => b.store(2, i * 2 + n, () => store(b, 'mk82', p)));
    pylon(b, 1.85, 0.5, -2.2, -0.02, -0.4, 0.14);
    tank(b, [1.85, -0.72, -0.9], 0.33, 5.2);
    for (const q of [1, -1]) b.slab([[1.85 + q * 0.2, -0.72, -2.7], [1.85 + q * 0.62, -0.72, -3.1], [1.85 + q * 0.62, -0.72, -3.45], [1.85 + q * 0.16, -0.72, -3.3]], 0.015);
    b.slab([[1.05, 0.02, -5.45], [0.62, 0.02, -5.45], [0.62, 0.02, -5.6], [1.02, 0.02, -5.6]], 0.03);
    const top: V3 = [0.42, -0.66, -0.5], axle: V3 = [1.15, 0.34 - def.gearHeight, -0.72], f = fold(sub(axle, top), [0.06, 0.1, 1]);
    b.own(leg(f.angle), top, f.axis, () => { gearLeg(b, top, axle, 0.34, 0.22, { inset: 0.18, dia: 0.06 }); b.rod(c(0xb9bdbb), [0.46, -0.72, 0.1], [0.88, -1.16, -0.62], 0.032); }, 'gear');
  });
  const top: V3 = [0, -0.8, 2.56], axle: V3 = [0, 0.23 - def.gearHeight, 2.36], f = fold(sub(axle, top), [0, 0.05, -1]);
  b.own(leg(f.angle), top, f.axis, () => { gearLeg(b, top, axle, 0.23, 0.15, { fork: true, dia: 0.045 }); b.rod(c(0xb9bdbb), [0, -0.86, 1.9], [0, -1.16, 2.44], 0.026); b.sphere({ mat: 'glow', color: 0x8f938c }, [0.07, -1.12, 2.52], 0.05, [1, 1, 0.5], 12); }, 'gear');
  light(b, [0.512, -0.68, 3.62], 0xff3020, 0.022);
  light(b, [-0.512, -0.68, 3.62], 0x30e060, 0.022);
  light(b, [0, 0.98, -5.62], 0xf4f0e0, 0.03);
  for (const [z, y] of [[5.7, 0.44], [1.6, 0.73], [-0.4, 0.69]] as const) b.slab([[0, y, z], [0, y, z - 0.24], [0, y + 0.13, z - 0.22], [0, y + 0.13, z - 0.12]], 0.012);
  b.both(() => b.rod({ mat: 'steel' }, [0.33, 0.02, 6.55], [0.42, 0.02, 6.75], 0.009));
  b.into('cockpit', () => cockpit(b, def));
  return { ...b.build(), men: [flyer({ tag: 'pilot', face: 'brandt', outfit: 'jet', seen: 'outside', eye: [0, def.cockpit[1] - 0.03, def.cockpit[2] - 0.1], lean: -0.36, stick: [-0.344, 0.49, 4.197], throttle: [0.333, 0.4, 4.2], pedal: [0.135, -0.045, 4.905], sway: 0.006 })] };
}

function cockpit(b: AirBuilder, def: AirDef) {
  const { s, o } = facing(def.cockpit, 0.6, 0.42, 0.6);
  const dials: [Dial, x: number, y: number, r: number][] = [
    [NATO.speed(800, def.vne), -0.049, 0.027, 0.04], [NATO.alt, 0.049, 0.027, 0.04], [NATO.attack, -0.079, -0.064, 0.0245], [NATO.horizon, 0, -0.066, 0.044], [NATO.climb, 0.079, -0.064, 0.0245], [NATO.course, 0, -0.166, 0.044],
    [NATO.oil(0), 0.324, 0.045, 0.0235], [NATO.nozzle, 0.324, -0.015, 0.0235], [NATO.rpm(0), 0.324, -0.075, 0.0235], [NATO.heat(0), 0.324, -0.135, 0.0235], [NATO.flow(0, 60000), -0.324, -0.135, 0.0235],
    [NATO.g, -0.166, -0.146, 0.031], [NATO.clock, -0.246, -0.146, 0.031], [NATO.fuel(7000, 1000), 0.166, -0.146, 0.031], [NATO.hydraulics, 0.246, -0.146, 0.031],
  ];
  for (const [d, x, y, r] of dials) gauge(b, s, x, y, r, d, null);
  screen(b, s, -0.207, -0.005, 0.145, 0.145, { kind: 'situation', tone: GREEN, metric: true, range: 5000 }, null);
  screen(b, s, 0.207, -0.005, 0.145, 0.145, { kind: 'stores', tone: GREEN, metric: false }, null);
  screen(b, s, -0.135, 0.135, 0.062, 0.062, { kind: 'warner', tone: GREEN, metric: false }, null);
  screen(b, s, 0.138, 0.135, 0.08, 0.048, { kind: 'steer', tone: GREEN, metric: false }, null);
  combiner(b, [0, 0.98, 4.74], 0.18, 0.2, true);
  b.cabin = {
    id: 'f16c', shape: { fuselage: L.fuselage, glass, panel: { o, n: s(0, 0).n } }, dials: dials.map(([, x, y, r]) => ({ p: s(x, y).p, r })),
    moves: hands(0.05, 0.05, [-0.24, 0.44], 0.22),
  };
}
