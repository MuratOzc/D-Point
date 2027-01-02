import { flyer } from '../../../men/seats.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { body, secAt } from '../../../../content/air/lines.ts';
import { SU27_LINES as L } from '../../../../content/modern/russia/su27.ts';
import { bodyBays } from '../../air/bays.ts';
import { AirBuilder, type AirModel, bodySide, finFace, sub, wingFace } from '../../air/build.ts';
import { combiner, hud, sill, tub } from '../../air/cockpit.ts';
import { hands } from '../../air/moves.ts';
import { barrel, burner, c, canopy, duct, gearLeg, light, nozzle, pitot, pod, pylon, controls, seat, store, type CanopySpec } from '../../air/details.ts';
import { type Dial, SU } from '../../air/dials.ts';
import { fold, leg } from '../../air/live.ts';
import { facing, gauge, screen } from '../../air/panel.ts';

const TEAL = 0x5a8380, BAY = 0x9aa79f, GREEN = '#66e08a', SOOT = c(0x4b4a46), FLAT: V3 = [-Math.sqrt(1 / 3), -Math.sqrt(1 / 3), Math.sqrt(1 / 3)];
const glass = L.glass, FRAMES: CanopySpec = { bows: [[8.14, 0.07, 0.15], [6.97, 0.06], [6.25, 0.06]], sill: 0.05 }, OPEN = 0.62, CABIN = [8.72, 6.55] as const;
const buried = (z: number, _s: number, p: V3) => {
  const q = secAt(L.fuselage, z), dy = p[1] - q.y, up = dy > 0;
  return (Math.abs(p[0]) / q.w) ** (up ? q.n : q.m) + (Math.abs(dy) / (up ? q.t : q.b)) ** (up ? q.n : q.m) < 0.9 || (Math.abs(p[0]) < 0.5 && z > 2.9);
};

function airframe(b: AirBuilder) {
  const nose = bodyBays(b, L.fuselage, [{ at: [4.95, 7.27], over: [2.78, 3.22], open: -1.5, depth: 0.14 }], BAY);
  b.loft(L.fuselage, {
    surf: 'fuselage', seg: 13, step: 0.4, ...nose.skin, cuts: [9.85, ...CABIN, ...nose.skin.cuts!], sCuts: [OPEN, 2 - OPEN, ...nose.skin.sCuts!],
    skip: (z, s) => z < CABIN[0] && z > CABIN[1] && s > OPEN && s < 2 - OPEN,
  });
  nose.close();
  b.loft(L.glove, { surf: 'glove', seg: 11, step: 0.3, skip: buried, capR: {} });
  b.loft(L.chine, { surf: 'chine', seg: 6, step: 0.5, capR: {} });
  b.both(() => {
    b.wing(L.wing, { surf: 'wing', seg: 11, step: 0.55, controls: [{ name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 2.32, to: 5.35, hinge: 0.82, gain: -0.32 }] });
    b.loft(L.nacelle, { surf: 'nacelle', seg: 11, step: 0.45 });
    const main = bodyBays(b, L.boom, [{ at: [-1.15, 0.75], over: [2.6, 3.4], open: 1.5, to: 0.35, depth: 0.2 }], BAY);
    b.loft(L.boom, { surf: 'boom', seg: 7, step: 0.45, ...main.skin });
    main.close();
    b.node('elevator', [2.2, -0.5, -5.9], [1, 0, 0], 0.34, () => b.wing(L.tailplane, { surf: 'tailplane', seg: 9, step: 0.5 }));
    b.wing(L.fin, { surf: 'fin', axis: 1, seg: 11, step: 0.45, controls: [{ name: 'rudder', from: 0.3, to: 2.33, hinge: 0.7, gain: 0.4 }] });
    b.wing(L.ventral, { surf: 'ventral', axis: 1, seg: 7 });
  });
}
function intake(b: AirBuilder) {
  duct(b, L.nacelle, 2.56, 2.2, { shrink: 0.93, lipR: 0.02, wall: SOOT });
  const side = (x: number, th: number, cut: number, st = {}) => b.slab([[x, -0.1 - cut, 4.1 - cut * 2], [x, -0.8, 2.66 - cut], [x, -1.03, 2.53 - cut], [x, -1.03, 2.3], [x, -0.1 - cut, 2.3]], th, st);
  side(0.6, 0.035, 0);
  side(1.48, 0.035, 0);
  side(0.626, 0.018, 0.03, SOOT);
  side(1.454, 0.018, 0.03, SOOT);
  b.slab([[0.61, -0.17, 4], [1.47, -0.14, 4], [1.47, -0.36, 2.5], [0.61, -0.36, 2.5]], 0.05);
  b.slab([[0.63, -0.21, 3.94], [1.45, -0.18, 3.94], [1.45, -0.4, 2.5], [0.63, -0.4, 2.5]], 0.04, SOOT);
  for (let i = 0; i < 7; i++) { const z = 3.28 - i * 0.12; b.slab([[1.505, -0.17, z], [1.505, -0.3 - i * 0.04, z], [1.505, -0.3 - i * 0.04, z - 0.07], [1.505, -0.17, z - 0.07]], 0.008, c(0x23282a)); }
}
const ramp = (v: number, a: number, b: number) => Math.min(1, Math.max(0, (v - a) / (b - a)));
function cant(m: AirModel): AirModel {
  for (const g of m.groups.get('hull')!.values()) for (const name of ['position', 'hpos']) {
    const a = g.getAttribute(name);
    if (a) for (let i = 0; i < a.count; i++) {
      const x = a.getX(i), y = a.getY(i), z = a.getZ(i), k = ramp(z, 0.8, 1.7) * ramp(z, 4.3, 4.15) * ramp(Math.abs(x), 0.45, 0.58), low = Math.max(0, -0.28 - y);
      a.setX(i, x + Math.sign(x) * k * 0.125 * low);
      a.setY(i, y + k * 0.1 * (Math.abs(x) - 1.1) * Math.min(1, low * 2));
    }
  }
  return m;
}
function markings(b: AirBuilder) {
  b.both(() => {
    b.mark(wingFace(L.wing, 5.3, -2.35, 1), 'star', 1.05);
    b.mark(wingFace(L.wing, 5.3, -2.35, -1), 'star', 1.05);
    b.mark(finFace(L.fin, 2.05, -4.5, 1), 'star', 0.8);
    b.mark(finFace(L.fin, 2.05, -4.5, -1), 'star', 0.8);
    b.mark(wingFace(L.wing, 3.4, -2.3, 1), 'neStan', 0.09);
    b.mark(bodySide(L.nacelle, 1.9, -0.7, 1), 'intake', 0.24);
  });
  for (const s of [1, -1] as const) {
    b.mark(bodySide(L.fuselage, 9.05, 0.3, s), 'n27', 0.52);
    b.mark(bodySide(L.fuselage, 7.4, 0.62, s), 'katapult', 0.2);
    b.mark(bodySide(L.fuselage, 9.55, -0.3, s), 'dataRu', 0.13);
  }
}
export function buildSu27(def: AirDef): AirModel {
  const b = new AirBuilder();
  airframe(b);
  markings(b);
  pitot(b, [0, -0.38, 12.7], 13.5, 0.018);
  b.outer(() => {
    tub(b, L.fuselage, 8.74, 6.53, OPEN, TEAL, { floor: -0.05 });
    sill(b, L.fuselage, glass, OPEN, 8.72, 6.55, {});
    canopy(b, glass, FRAMES);
    b.loft(glass, { z1: 6.25, range: [0, 2], seg: 12, step: 0.15, offset: 0.006 });
    seat(b, [0, 0.27, 7.54], { modern: true, h: 0.9, lean: -0.22 });
    controls(b, [[0, 0.03, 8.005], [0, 0.69, 8]], [[0.41, 0.4, 7.8], [0.43, 0.55, 7.8]]);
    b.box(c(0x17191a), [0, 0.7, 8.4], [0.66, 0.38, 0.34], 0.05);
    hud(b, [0, 1.16, 8.36], 0.19, 0.2, { base: 0.12 });
  });
  b.sphere({ mat: 'glass' }, [0, 0.82, 9.44], 0.12, [1, 1, 1], 18);
  b.loft(body([[9.44, 0.78, 0.125, 0.125, 0.15], [9.2, 0.77, 0.125, 0.14, 0.15], [8.95, 0.75, 0.1, 0.12, 0.1]]), { seg: 6, capF: c(0x3a4144) });
  b.loft(body([[6.12, 0.23, 0.04, 0.05, 0.05], [5.85, 0.23, 0.1, 0.11, 0.11], [5.2, 0.25, 0.11, 0.12, 0.12], [4.5, 0.27, 0.03, 0.03, 0.03]], -1.0), { seg: 6 });
  barrel(b, def.weapons[0].muzzles[0], 0.034, 0.3);
  const m1 = def.weapons[1].muzzles[2], pod8 = def.weapons[2].muzzles[0][0], bomb = def.weapons[3].muzzles[0];
  b.both((side) => {
    const n = side > 0 ? 0 : 1;
    intake(b);
    nozzle(b, [1.205, -0.46, -5.9], 0.6, 0.47, 1.14, 18);
    burner(b, [1.205, -0.46, -7.02], 0.44, 5.4, 1.75);
    b.loft(body([[-4.32, 0, 0.055, 0.07, 0.07, 5], [-0.95, 0, 0.055, 0.07, 0.07, 5], [-0.78, 0, 0.03, 0.04, 0.04, 3]], 7.345), { seg: 5, capF: {}, capR: {} });
    b.store(1, n, () => store(b, 'r73', [7.345, -0.19, -2.25]));
    pylon(b, m1[0], -1.25, -3.3, 0.02, -0.2, 0.1);
    b.box({}, [m1[0], -0.25, -2.25], [0.09, 0.1, 2.3], 0.02);
    b.store(1, 2 + n, () => store(b, 'r73', [m1[0], m1[1], -2.25]));
    pylon(b, pod8, -0.1, -2.7, 0.07, -0.28, 0.12);
    pod(b, [pod8, -0.52, -0.95], 0.26, 1.75, 20, 0x8f9896);
    pylon(b, bomb[0], 0.75, -1.1, -1.2, -1.5, 0.14);
    b.store(3, n, () => store(b, 'fab500', [bomb[0], bomb[1], -0.1]));
    const top: V3 = [1.84, -0.3, -1], axle: V3 = [2.17, 0.51 - def.gearHeight, -0.965];
    b.own(leg((Math.PI * 2) / 3), top, FLAT, () => { gearLeg(b, top, axle, 0.51, 0.36, { inset: 0.32, dia: 0.09 }); b.rod(c(0xb9bdbb), [1.8, -0.35, 0.3], [1.84, -1.05, -0.94], 0.045); }, 'gear');
    light(b, [7.345, 0.09, -2.5], b.mirrored ? 0x30e060 : 0xff3020, 0.03);
    b.rod({ mat: 'steel' }, [0.64, 0, 9.7], [0.76, 0.02, 9.95], 0.011);
    b.slab([[0.5, 0.88, 6.7], [0.5, 0.88, 6.5], [0.72, 1.08, 6.42], [0.72, 1.08, 6.5]], 0.014, c(0x5f6c72));
    for (const [y, l] of [[2.55, 0.3], [2.38, 0.22], [2.22, 0.14]] as const) b.rod(c(0x3b4145), [2.17, y, -5.56], [2.17, y, -5.66 - l * 0.7], 0.022, 0.012, 8);
  });
  const heel: V3 = [0, -0.32, 3.9], brace = fold([0, -0.63, 1.02], [0, 0.02, 1]);
  b.own(leg(brace.angle), heel, brace.axis, () => b.rod(c(0xb9bdbb), heel, [0, -0.95, 4.92], 0.04), 'gear');
  const top: V3 = [0, -0.3, 4.98], axle: V3 = [0, 0.34 - def.gearHeight, 4.835], f = fold(sub(axle, top), [0, 0.02, 1]);
  b.own(leg(f.angle), top, f.axis, () => {
    gearLeg(b, top, axle, 0.34, 0.2, { fork: true, dia: 0.07 });
    b.slab([[0.2, 0.62 - def.gearHeight, 4.53], [-0.2, 0.62 - def.gearHeight, 4.53], [-0.17, 0.2 - def.gearHeight, 4.38], [0.17, 0.2 - def.gearHeight, 4.38]], 0.015, c(0x8a9290));
    for (const x of [-0.12, 0.12]) b.sphere({ mat: 'glow', color: 0xd8d6c4 }, [x, -0.85, 5.04], 0.055, [1, 1, 0.5], 12);
  }, 'gear');
  b.slab([[0, 1.1, 5], [0, 1.1, 4.86], [0, 1.45, 4.62], [0, 1.45, 4.68]], 0.014);
  light(b, [0, -0.25, -9.13], 0xf4f0e0, 0.03);
  b.into('cockpit', () => cockpit(b, def));
  return { ...cant(b.build()), men: [flyer({ tag: 'pilot', face: 'hale', outfit: 'jetBlue', seen: 'outside', eye: [0, def.cockpit[1] - 0.03, def.cockpit[2] - 0.1], lean: -0.22, stick: [0, 0.64, 8], throttle: [0.43, 0.54, 7.8], pedal: [0.205, 0.385, 8.395] })] };
}

const PANEL = facing([0, 1.22, 7.58], 0.62, 0.43, 0.6);
function cockpit(b: AirBuilder, def: AirDef) {
  const dials: [Dial, x: number, y: number, r: number][] = [
    [SU.attack, -0.345, 0.1, 0.04], [SU.speed(1600, def.vne), -0.25, 0.1, 0.04], [SU.alt, -0.155, 0.1, 0.04], [SU.horizon, -0.045, 0.092, 0.051], [SU.climb, 0.066, 0.1, 0.04],
    [SU.g, -0.345, 0.004, 0.04], [SU.mach, -0.25, 0.004, 0.04], [SU.clock, -0.155, 0.004, 0.04], [SU.course, -0.045, -0.032, 0.051], [SU.rpm, 0.066, 0.004, 0.04],
    [SU.hydraulics, -0.345, -0.092, 0.04], [SU.fuel(9, 1), -0.25, -0.092, 0.04], [SU.heat, 0.066, -0.092, 0.04],
  ];
  for (const [d, x, y, r] of dials) gauge(b, PANEL.s, x, y, r, d, null);
  screen(b, PANEL.s, 0.238, 0.075, 0.17, 0.17, { kind: 'situation', tone: GREEN, metric: true, range: 6000 }, null);
  screen(b, PANEL.s, 0.187, -0.108, 0.108, 0.108, { kind: 'stores', tone: GREEN, metric: true }, null);
  screen(b, PANEL.s, 0.33, -0.105, 0.085, 0.085, { kind: 'warner', tone: GREEN, metric: true }, null);
  combiner(b, [0, 1.17, 8.36], 0.19, 0.21);
  b.cabin = {
    id: 'su27', shape: { fuselage: L.fuselage, glass, panel: { o: PANEL.o, n: PANEL.s(0, 0).n } }, dials: dials.map(([, x, y, r]) => ({ p: PANEL.s(x, y).p, r })),
    moves: hands(0.18, 0.2, [-0.42, 0.75], 0.26),
  };
}
