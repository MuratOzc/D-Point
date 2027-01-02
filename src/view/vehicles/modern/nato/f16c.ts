import { flyer } from '../../../men/seats.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { F16_LINES as L } from '../../../../content/modern/nato/f16c.ts';
import { body, secAt } from '../../../../content/air/lines.ts';
import { bodyBays } from '../../air/bays.ts';
import { AirBuilder, type AirModel, bodySide, finFace, sub, wingFace } from '../../air/build.ts';
import { combiner, hud, sill, tub } from '../../air/cockpit.ts';
import { hands } from '../../air/moves.ts';
import { barrel, burner, c, canopy, duct, gearLeg, light, nozzle, pitot, pylon, controls, seat, store, type CanopySpec } from '../../air/details.ts';
import { type Dial, NATO } from '../../air/dials.ts';
import { fold, leg } from '../../air/live.ts';
import { facing, gauge, screen } from '../../air/panel.ts';

const TANK: [number, number][] = [[0, -2.6], [0.19, -2.6], [0.225, -2.1], [0.285, -1.4], [0.325, -0.7], [0.33, 0], [0.33, 0.7], [0.315, 1.15], [0.27, 1.6], [0.2, 2.05], [0.11, 2.42], [0.035, 2.6], [0, 2.63]];
const GREY = 0x4a4f52, WHITE = 0xd3d6d2, GREEN = '#59e08c';
const glass = L.glass, FRAMES: CanopySpec = { bows: [[3.345, 0.09, -0.37]], sill: 0.05 }, OPEN = 0.55, CABIN = [5.1, 2.97] as const;
const buried = (z: number, _s: number, p: V3) => { const q = secAt(L.fuselage, z), dy = p[1] - q.y; return (Math.abs(p[0]) / q.w) ** (dy > 0 ? q.n : q.m) + (Math.abs(dy) / (dy > 0 ? q.t : q.b)) ** (dy > 0 ? q.n : q.m) < 0.9; };

function airframe(b: AirBuilder) {
  b.loft(L.fuselage, {
    surf: 'fuselage', cuts: [6.18, ...CABIN], sCuts: [OPEN, 2 - OPEN], seg: 14, step: 0.3,
    skip: (z, s) => z < CABIN[0] && z > CABIN[1] && s > OPEN && s < 2 - OPEN,
  });
  const bays = bodyBays(b, L.intake, [
    { at: [1.85, 3.25], over: [2.72, 3.28], open: 1.6, depth: 0.26 },
    { at: [-0.85, 0.85], over: [3.06, 3.62], open: 1.75, to: 0.35, depth: 0.3 }, { at: [-0.85, 0.85], over: [2.38, 2.94], open: -1.75, to: 0.35, depth: 0.3 },
  ], WHITE);
  b.loft(L.intake, { surf: 'intake', seg: 12, step: 0.35, ...bays.skin });
  bays.close();
  b.loft(L.glove, { surf: 'glove', seg: 10, step: 0.25, skip: buried });
  b.both(() => {
    b.wing(L.wing, { surf: 'wing', seg: 11, step: 0.5, controls: [{ name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 1.1, to: 3.6, hinge: 0.81, gain: -0.32 }] });
    b.node('elevator', [1.06, 0.06, -4.95], [1, 0, 0], 0.32, () => b.wing(L.tailplane, { surf: 'tailplane', seg: 9, step: 0.5 }));
    b.wing(L.ventral, { surf: 'ventral', axis: 1, seg: 7 });
    b.loft(L.shelf, { surf: 'shelf', seg: 7, step: 0.4, capR: {} });
  });
  b.wing(L.fin, { surf: 'fin', axis: 1, seg: 11, step: 0.45, controls: [{ name: 'rudder', from: 1.28, to: 3.1, hinge: 0.68, gain: 0.4 }] });
  b.loft(L.spine, { surf: 'spine', seg: 8, step: 0.4, capR: {} });
}
function markings(b: AirBuilder) {
  b.mark(wingFace(L.wing, 3.1, -1.6, 1), 'usafLow', 0.5);
  b.both(() => { if (b.mirrored) b.mark(wingFace(L.wing, 3.1, -1.6, -1), 'usafLow', 0.5); });
  b.both(() => b.mark(wingFace(L.wing, 1.75, -2.0, 1), 'noStepLow', 0.07));
  for (const s of [1, -1] as const) {
    b.mark(bodySide(L.intake, 2.3, -0.5, s), 'usafLow', 0.34);
    b.mark(bodySide(L.intake, 3.35, -0.45, s), 'intake', 0.17);
    b.mark(bodySide(L.fuselage, 4.75, 0.36, s), 'rescue', 0.1);
    b.mark(bodySide(L.fuselage, 3.8, 0.42, s), 'ejection', 0.15);
    b.mark(bodySide(L.fuselage, 5.45, -0.06, s), 'dataMod', 0.09);
    b.mark(finFace(L.fin, 2.5, -5.08, s), 'hd', 0.4);
    b.mark(finFace(L.fin, 2.14, -4.82, s), 'af91', 0.16);
  }
}
export function buildF16(def: AirDef): AirModel {
  const b = new AirBuilder();
  airframe(b);
  markings(b);
  duct(b, L.intake, 3.75, 1.35, { shrink: 0.95, lipR: 0.03, wall: { mat: 'decal', color: 0xb9bcbb } });
  b.slab([[0, -0.33, 3.5], [0, -0.82, 3.5], [0, -0.82, 2.5], [0, -0.33, 2.5]], 0.035, c(0x9fa3a3));
  b.slab([[0.42, -0.272, 4.12], [-0.42, -0.272, 4.12], [-0.64, -0.272, 3.9], [-0.69, -0.285, 3.7], [0.69, -0.285, 3.7], [0.64, -0.272, 3.9]], 0.022);
  b.loft(body([[3.72, -0.24, 0.04, 0.06, 0.05, 4], [3.2, -0.24, 0.24, 0.06, 0.05, 4], [2.6, -0.24, 0.5, 0.06, 0.06, 4]]), { seg: 5, capF: {} });
  pitot(b, [0, -0.2, 7.78], 8.36, 0.018);
  nozzle(b, [0, 0.06, -5.48], 0.5, 0.42, 0.64, 15);
  burner(b, [0, 0.06, -6.1], 0.39, 4.2, 1.5);
  b.outer(() => {
    tub(b, L.fuselage, 5.12, 2.95, OPEN, GREY, { floor: -0.06 });
    sill(b, L.fuselage, glass, OPEN, 5.1, 2.97, {});
    canopy(b, glass, FRAMES);
    seat(b, [0, 0.11, 4.09], { modern: true, h: 0.9, lean: -0.36 });
    controls(b, [[-0.35, 0.3, 4.205], [-0.344, 0.545, 4.197]], [[0.345, 0.2, 4.215], [0.333, 0.41, 4.2]]);
    b.box(c(0x17191a), [0, 0.5, 4.78], [0.56, 0.3, 0.3], 0.05);
    hud(b, [0, 0.95, 4.74], 0.17, 0.18, { base: 0.14 });
  });
  b.box(c(0x2a2d2e), [0, 0.42, 3.08], [0.6, 0.18, 0.3]);
  barrel(b, [0.7, 0.21, 3.28], 0.045, 0.3, { mat: 'dark' });
  b.loft(body([[3.42, 0.21, 0.03, 0.05, 0.05], [3.1, 0.22, 0.085, 0.09, 0.08], [2.5, 0.24, 0.09, 0.09, 0.08], [1.6, 0.25, 0.03, 0.03, 0.03]], 0.66), { seg: 6 });
  const sta = def.weapons[1].muzzles[2], bombs = def.weapons[2].muzzles[0][0];
  b.both((side) => {
    const n = side > 0 ? 0 : 1;
    b.loft(body([[-2.75, 0.1, 0.045, 0.075, 0.075, 5], [-0.62, 0.1, 0.045, 0.075, 0.075, 5], [-0.16, 0.085, 0.035, 0.03, 0.03, 5]], 4.605), { seg: 4, capF: {}, capR: {} });
    b.store(1, n, () => store(b, 'aim9m', [4.72, 0.1, -0.95]));
    pylon(b, sta[0], -1.1, -2.45, 0.06, -0.1, 0.09);
    b.box({}, [sta[0], -0.14, -1.5], [0.07, 0.07, 2.2], 0.02);
    b.store(1, 2 + n, () => store(b, 'aim9m', [sta[0], -0.26, -1.15]));
    pylon(b, bombs, -0.35, -2.4, 0.05, -0.36, 0.13);
    b.box({}, [bombs, -0.44, -1.15], [0.16, 0.16, 2], 0.04);
    ([[bombs, -0.7, -1.05], [bombs - 0.25, -0.46, -1.05], [bombs + 0.25, -0.46, -1.05]] as V3[]).forEach((p, i) => b.store(2, i * 2 + n, () => store(b, 'mk82', p)));
    pylon(b, 1.8, 0.75, -2.1, 0.04, -0.4, 0.14);
    b.lathe({}, TANK, [1.8, -0.66, 0.25], [0, 0, 0], 24);
    for (const q of [1, -1]) b.slab([[1.8 + q * 0.2, -0.66, -1.75], [1.8 + q * 0.44, -0.7, -2.05], [1.8 + q * 0.44, -0.7, -2.35], [1.8 + q * 0.17, -0.66, -2.35]], 0.018);
    const top: V3 = [0.42, -0.58, -0.72], axle: V3 = [1.19, 0.345 - def.gearHeight, -0.94], f = fold(sub(axle, top), [0.06, 0.1, 1]);
    b.own(leg(f.angle), top, f.axis, () => { gearLeg(b, top, axle, 0.345, 0.22, { inset: 0.18, dia: 0.06 }); b.rod(c(0xb9bdbb), [0.46, -0.64, -0.1], [0.9, -1.1, -0.84], 0.032); }, 'gear');
    light(b, [0.715, -0.42, 3.3], side > 0 ? 0xff3020 : 0x30e060, 0.022);
    b.loft(body([[6.02, 0.19, 0.01, 0.02, 0.02], [5.9, 0.19, 0.035, 0.05, 0.05], [5.72, 0.19, 0.03, 0.045, 0.045], [5.52, 0.19, 0.01, 0.015, 0.015]], 0.5), { seg: 5, ...c(0x3b4145) });
    b.rod({ mat: 'steel' }, [0.44, -0.03, 6.35], [0.53, -0.04, 6.5], 0.01);
  });
  const top: V3 = [0, -0.78, 3.06], axle: V3 = [0, 0.23 - def.gearHeight, 3.02], f = fold(sub(axle, top), [0, 0.05, -1]);
  b.own(leg(f.angle), top, f.axis, () => { gearLeg(b, top, axle, 0.23, 0.15, { fork: true, dia: 0.045 }); b.rod(c(0xb9bdbb), [0, -0.82, 2.4], [0, -1.14, 3.0], 0.026); b.sphere({ mat: 'glow', color: 0x8f938c }, [0.07, -1.1, 3.16], 0.05, [1, 1, 0.5], 12); }, 'gear');
  b.loft(body([[-5.5, 3.25, 0.03, 0.05, 0.05], [-5.9, 3.25, 0.055, 0.075, 0.09, 3], [-6.6, 3.24, 0.055, 0.08, 0.09, 3], [-6.68, 3.24, 0.045, 0.06, 0.07, 3]]), { seg: 5, capR: {} });
  light(b, [0, 1.05, -5.69], 0xf4f0e0, 0.03);
  b.slab([[0, 0.9, -1.2], [0, 0.87, -1.5], [0, 1.11, -1.56], [0, 1.11, -1.46]], 0.014);
  for (const [z, y] of [[1.55, 0.87], [0.6, 0.82]] as const) b.slab([[0, y, z], [0, y, z - 0.16], [0, y + 0.06, z - 0.15], [0, y + 0.06, z - 0.08]], 0.012);
  for (const x of [-0.17, -0.06, 0.06, 0.17]) b.slab([[x, 0.47, 5.84], [x, 0.5, 5.62], [x, 0.56, 5.64], [x, 0.535, 5.78]], 0.022, c(0x2b2f31));
  b.slab([[0, -0.3, 6.18], [0, -0.3, 6.04], [0, -0.44, 6.06], [0, -0.44, 6.13]], 0.02);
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
  combiner(b, [0, 0.955, 4.72], 0.17, 0.18, true);
  b.cabin = {
    id: 'f16c', shape: { fuselage: L.fuselage, glass, panel: { o, n: s(0, 0).n } }, dials: dials.map(([, x, y, r]) => ({ p: s(x, y).p, r })),
    moves: hands(0.05, 0.05, [-0.24, 0.44], 0.22),
  };
}
