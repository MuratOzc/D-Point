import { flyer } from '../../../men/seats.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { A10_LINES as L } from '../../../../content/modern/nato/a10c.ts';
import { body, wing } from '../../../../content/air/lines.ts';
import { bodyBays } from '../../air/bays.ts';
import { AirBuilder, type AirModel, bodyRim, bodySide, finFace, roundTip, sub, wingFace } from '../../air/build.ts';
import { combiner, hud, tub } from '../../air/cockpit.ts';
import { hands } from '../../air/moves.ts';
import { c, canopy, type CanopySpec, duct, gearLeg, HOT, light, pitot, pod, pylon, controls, seat, store } from '../../air/details.ts';
import { type Dial, NATO } from '../../air/dials.ts';
import { fold, leg } from '../../air/live.ts';
import { facing, gauge, screen } from '../../air/panel.ts';

const GREY = 0x3f4446, WHITE = 0xcfd2ce, GREEN = '#59e08c', TAU = Math.PI * 2;
const glass = body([
  [6.1, 0.3, 0.24, 0.15, 0.1], [5.75, 0.32, 0.36, 0.42, 0.1, 2.3], [5.3, 0.34, 0.42, 0.72, 0.1, 2.5], [4.9, 0.36, 0.45, 0.9, 0.1, 2.5], [4.3, 0.36, 0.46, 0.97, 0.1, 2.4], [3.7, 0.37, 0.45, 0.88, 0.1, 2.3], [3.1, 0.4, 0.4, 0.66, 0.1, 2.2], [2.55, 0.44, 0.3, 0.42, 0.1],
]);
const FRAMES: CanopySpec = { bows: [[5.0, 0.075, -0.08], [3.2, 0.07, -0.05], [6.02, 0.05]], rails: [[0.62, 0.05, 5.0, 6.04]], sill: 0.07 };
const FIN = roundTip(L.fin, 1, 0.6, 0.5), WHEEL: [number, number] = [0.2, 1.32];

function airframe(b: AirBuilder) {
  const nose = bodyBays(b, L.fuselage, [{ at: [5.45, 7.15], over: [2.42, 2.66], open: -1.7, depth: 0.2 }, { at: [5.45, 7.15], over: [2.66, 2.88], open: 1.4, depth: 0.2 }], WHITE);
  b.loft(L.fuselage, {
    surf: 'fuselage', seg: 12, step: 0.5, ...nose.skin, cuts: [5.42, 3.2, 7.35, ...nose.skin.cuts!],
    skip: (z, s) => z < 5.42 && z > 3.2 && s > 0.48 && s < 1.52,
  });
  nose.close();
  b.both(() => {
    b.wing([...wing([[0.4, -0.56, 0.95, 3.35, 0.19, -1], [0.95, -0.56, 0.88, 3.1, 0.165, -1]]), ...L.wing.slice(1, 3), ...roundTip(L.wing.slice(2, 4), 1, 0.4, 0.5).slice(1, -1), L.wing[4]], {
      surf: 'wing', seg: 14, step: 0.7,
      controls: [{ name: 'flap', from: 1.1, to: 4.9, hinge: 0.72, gain: -0.5 }, { name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 5, to: 8.1, hinge: 0.7, gain: -0.35 }],
    });
    b.wing(L.tailplane, { surf: 'tailplane', seg: 11, step: 0.6, controls: [{ name: 'elevator', from: 0.3, to: 2.72, hinge: 0.68, gain: 0.35 }] });
    b.wing(FIN, { surf: 'fin', axis: 1, seg: 11, step: 0.5, controls: [{ name: 'rudder', from: -0.05, to: 1.86, hinge: 0.7, gain: 0.4 }] });
    b.loft(L.nacelle, { surf: 'nacelle', seg: 11, step: 0.35 });
    b.loft(L.pod, { surf: 'pod', seg: 9, step: 0.3, cuts: WHEEL, sCuts: [2.6, 3.4], skip: (z, s) => z > WHEEL[0] && z < WHEEL[1] && s > 2.6 && s < 3.4 });
    b.well(bodyRim(L.pod, ...WHEEL, 2.6, 3.4), [0, 0.38, 0], c(WHITE), c(0x9a9d99));
    b.wing(wing([[0.42, 0.72, -1.7, 2.3, 0.14, 0, 0], [0.9, 1.05, -1.85, 2.2, 0.12, 0, 0]]), { surf: 'stub', seg: 8 });
  });
}
function markings(b: AirBuilder) {
  b.mark(wingFace(L.wing, 6.3, -0.55, 1), 'usafLow', 0.62);
  b.both(() => { if (b.mirrored) b.mark(wingFace(L.wing, 6.3, -0.55, -1), 'usafLow', 0.62); });
  b.both(() => b.mark(wingFace(L.wing, 1.9, 0.42, 1), 'noStepLow', 0.08));
  for (const s of [1, -1] as const) {
    b.mark(bodySide(L.fuselage, 6.95, -0.2, s), 'shark', 0.62);
    b.mark(bodySide(L.fuselage, 6.72, 0.14, s), 'eye', 0.17);
    b.mark(bodySide(L.fuselage, -3.9, 0.16, s), 'usafLow', 0.36);
    b.mark(bodySide(L.fuselage, 4.75, 0.3, s), 'rescue', 0.11);
    b.mark(bodySide(L.fuselage, 3.75, 0.3, s), 'ejection', 0.15);
    b.mark(bodySide(L.fuselage, 5.6, 0.06, s), 'dataMod', 0.1);
    b.mark(bodySide(L.nacelle, -1.75, 1.24, s), 'intake', 0.2);
    const f = s > 0 ? FIN : FIN.map((q) => ({ ...q, le: [-q.le[0], q.le[1], q.le[2]] as const }));
    b.mark(finFace(f, 1.2, -7.05, s), 'wm', 0.46);
    b.mark(finFace(f, 0.72, -7.05, s), 'af80', 0.21);
  }
}
function gau8(b: AirBuilder, [x, y, z]: V3) {
  b.loft(body([[z - 0.36, y, 0.16, 0.16, 0.16], [z - 0.7, y, 0.21, 0.21, 0.2], [z - 1.8, y + 0.02, 0.2, 0.2, 0.2]]), { seg: 8, capF: { mat: 'dark' } });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + Math.PI / 2, bx = x + Math.cos(a) * 0.088, by = y + Math.sin(a) * 0.088;
    b.cyl({ mat: 'steel' }, [bx, by, z - 0.35], 0.027, 0.025, 0.7, 10);
    b.disc({ mat: 'dark' }, [bx, by, z + 0.002], 0.016, [0, 0, 0], 8);
  }
  for (const dz of [-0.06, -0.26]) b.lathe({ mat: 'steel' }, [[0.06, -0.02], [0.124, -0.018], [0.124, 0.018], [0.06, 0.02]], [x, y, z + dz], [0, 0, 0], 20);
}
function fan(b: AirBuilder): void {
  const [x, y] = [1.38, 1.24], at = (r: number, a: number, z: number): V3 => [x + Math.cos(a) * r, y + Math.sin(a) * r, z];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU, tone = c(i % 2 ? 0x7b7f80 : 0x65696a, 0.5);
    b.poly([at(0.17, a, -1.68), at(0.17, a + 0.17, -1.74), at(0.36, a + 0.24, -1.75), at(0.36, a + 0.08, -1.67)], [x, y, 0], tone);
    b.poly([at(0.36, a + 0.08, -1.67), at(0.36, a + 0.24, -1.75), at(0.56, a + 0.34, -1.73), at(0.56, a + 0.19, -1.66)], [x, y, 0], tone);
  }
  b.lathe(c(0x2d3031), [[0.18, -0.05], [0.13, 0.12], [0.05, 0.22], [0, 0.23]], [x, y, -1.66], [0, 0, 0], 18);
  b.tube(c(0xd9dbd6), Array.from({ length: 9 }, (_, i): V3 => { const k = i / 8, a = k * 4.4; return [x + Math.cos(a) * 0.155 * (1 - k * 0.75), y + Math.sin(a) * 0.155 * (1 - k * 0.75), -1.6 + 0.16 * k]; }), 0.007, 5);
}
export function buildA10(def: AirDef): AirModel {
  const b = new AirBuilder(), low = def.gearHeight;
  airframe(b);
  markings(b);
  gau8(b, def.weapons[0]!.muzzles[0]!);
  b.outer(() => {
    tub(b, L.fuselage, 5.4, 3.2, 0.48, GREY, { floor: -0.42 });
    canopy(b, glass, FRAMES);
    seat(b, [0, 0.03, 4.44], { modern: true, h: 0.9 });
    controls(b, [[0, -0.36, 4.945], [0, 0.32, 4.937]], [[0.455, 0.1, 4.735], [0.451, 0.37, 4.72]]);
    b.box(c(0x17191a), [0, 0.46, 5.2], [0.68, 0.34, 0.36], 0.05);
    hud(b, [0, 0.93, 5.18], 0.2, 0.22, { base: 0.16 });
  });
  b.sphere(c(0x2c3032), [0, 0.74, 5.95], 0.05, [1, 0.8, 1.6], 10);
  const [agm, mk, hy, aa] = [def.weapons[1].muzzles, def.weapons[2].muzzles, def.weapons[3].muzzles, def.weapons[4].muzzles];
  b.both((side) => {
    const n = side > 0 ? 0 : 1;
    duct(b, L.nacelle, -1.35, 0.4, { shrink: 0.95, lipR: 0.035, wall: { mat: 'decal', color: 0x9da2a3 } });
    fan(b);
    duct(b, L.nacelle, -4.3, 0.5, { front: false, shrink: 0.94, wall: c(0x1b1c1a, HOT.soot), face: c(0x1b1c1a, HOT.soot) });
    b.lathe(c(0x5c5a55, HOT.metal), [[0, -0.62], [0.08, -0.5], [0.2, -0.05], [0.24, 0.35]], [1.38, 1.29, -4.2], [0, 0, 0], 20);
    b.lathe(c(0x6a6863, HOT.metal), [[0.33, -0.28], [0.355, -0.24], [0.4, 0.25]], [1.38, 1.29, -4.2], [0, 0, 0], 28);
    pylon(b, 4.55, 0.75, -1.35, -0.42, -0.76, 0.13);
    b.box({}, [4.55, -0.86, -0.1], [0.12, 0.14, 2.3], 0.03);
    b.store(1, n, () => store(b, 'agm65', [agm[0][0], agm[0][1], 0.1]));
    pylon(b, 3.55, 0.75, -1.3, -0.52, -0.84, 0.13);
    b.store(2, n, () => store(b, 'mk82', [3.55, mk[0][1] + 0.12, -0.2]));
    pylon(b, 1.15, 0.7, -1.3, -0.72, -0.98, 0.13);
    b.store(2, 2 + n, () => store(b, 'mk82', [1.15, mk[2][1] + 0.06, -0.2]));
    pylon(b, 5.75, 0.6, -1.1, -0.3, -0.56, 0.12);
    pod(b, [hy[0][0], -0.72, -0.05], 0.155, 1.45, 7, 0x767d72);
    pylon(b, 7.03, 0.5, -0.8, -0.1, -0.3, 0.1);
    b.box({}, [7.03, -0.33, -0.1], [0.42, 0.06, 1.5], 0.02);
    const top: V3 = [2.62, -0.84, -0.12], axle: V3 = [2.62, 0.45 - low, 0.4], f = fold(sub(axle, top), [0, -0.33, 0.9]);
    b.own(leg(f.angle, 0.05, 0.95, true), top, f.axis, () => { gearLeg(b, top, axle, 0.45, 0.28, { inset: 0.2, dia: 0.07, brace: [2.5, -0.9, 0.55] }); }, 'gear');
    light(b, [8.7, 0.02, 0.1], b.mirrored ? 0x30e060 : 0xff3020, 0.035);
    light(b, [2.87, 2.18, -8.3], 0xf4f0e0, 0.025);
  });
  aa.forEach((m, i) => b.store(4, i, () => store(b, 'aim9m', [m[0], -0.42, -0.3])));
  b.loft(body([[1.2, -0.52, 0.02, 0.02, 0.02], [1.1, -0.52, 0.12, 0.12, 0.12], [-0.6, -0.52, 0.12, 0.12, 0.12], [-1.1, -0.5, 0.06, 0.06, 0.06]], -7.03), { seg: 6 });
  const top: V3 = [-0.32, -0.52, 5.62], axle: V3 = [-0.32, 0.3 - low, 5.82], f = fold(sub(axle, top), [0, 0.06, 1]);
  b.own(leg(f.angle), top, f.axis, () => {
    gearLeg(b, top, axle, 0.3, 0.19, { fork: true, dia: 0.055 });
    b.rod(c(0xb9bdbb), [-0.32, -0.58, 6.5], [-0.32, -1.02, 5.76], 0.03);
    b.sphere({ mat: 'glow', color: 0x8f938c }, [-0.32, -0.98, 5.84], 0.055, [1, 1, 0.5], 12);
  }, 'gear');
  pitot(b, [-8.35, 0.02, 0.4], 1.25, 0.013);
  b.both(() => b.rod({ mat: 'steel' }, [0.36, 0.05, 6.9], [0.45, 0.05, 7.12], 0.009));
  for (const [z, y] of [[1.6, 0.76], [-2.4, 0.72]] as const) b.slab([[0, y, z], [0, y, z - 0.3], [0, y + 0.2, z - 0.28], [0, y + 0.2, z - 0.16]], 0.014);
  b.into('cockpit', () => cockpit(b, def));
  return { ...b.build(), men: [flyer({ tag: 'pilot', face: 'hale', outfit: 'jet', seen: 'outside', eye: [0, def.cockpit[1] - 0.03, def.cockpit[2] - 0.1], lean: -0.18, stick: [0, 0.26, 4.937], throttle: [0.451, 0.365, 4.72], pedal: [0.17, -0.035, 5.235] })] };
}

function cockpit(b: AirBuilder, def: AirDef): void {
  const { s, o } = facing(def.cockpit, 0.6, 0.42, 0.6);
  const row = (y: number, r: number, x0: number, step: number, of: readonly Dial[]): [Dial, number, number, number][] => of.map((d, i) => [d, x0 + i * step, y, r]);
  const dials = [
    ...row(0.05, 0.038, -0.088, 0.088, [NATO.speed(500, def.vne), NATO.horizon, NATO.alt]), ...row(-0.038, 0.038, -0.088, 0.088, [NATO.attack, NATO.course, NATO.climb]), ...row(-0.126, 0.038, -0.088, 0.088, [NATO.g, NATO.clock, NATO.hydraulics]),
    ...row(-0.09, 0.031, 0.19, 0.0715, [NATO.rpm(0), NATO.rpm(1), NATO.flow(0, 6000)]), ...row(-0.162, 0.031, 0.19, 0.0715, [NATO.heat(0), NATO.heat(1), NATO.flow(1, 6000)]), ...row(-0.09, 0.031, -0.333, 0.0715, [NATO.fuel(11000, 2000), NATO.oil(0), NATO.oil(1)]),
  ];
  for (const [d, x, y, r] of dials) gauge(b, s, x, y, r, d, null);
  screen(b, s, -0.262, 0.045, 0.15, 0.15, { kind: 'situation', tone: GREEN, metric: true, range: 5000 }, null);
  screen(b, s, 0.262, 0.045, 0.15, 0.15, { kind: 'stores', tone: GREEN, metric: false }, null);
  screen(b, s, -0.112, 0.138, 0.062, 0.062, { kind: 'warner', tone: GREEN, metric: false }, null);
  screen(b, s, 0.116, 0.138, 0.08, 0.048, { kind: 'steer', tone: GREEN, metric: false }, null);
  combiner(b, [0, 0.97, 5.22], 0.19, 0.21);
  b.cabin = {
    id: 'a10c', shape: { fuselage: L.fuselage, glass, panel: { o, n: s(0, 0).n } }, dials: dials.map(([, x, y, r]) => ({ p: s(x, y).p, r })),
    moves: hands(0.2, 0.22, [-0.2, 0.38], 0.25),
  };
}
