import { flyer } from '../../../men/seats.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { A10_LINES as L } from '../../../../content/modern/nato/a10c.ts';
import { body, type Foil, wing } from '../../../../content/air/lines.ts';
import { bodyBays } from '../../air/bays.ts';
import { AirBuilder, type AirModel, bodyRim, bodySide, finFace, sub, wingFace } from '../../air/build.ts';
import { combiner, hud, sill, tub } from '../../air/cockpit.ts';
import { hands } from '../../air/moves.ts';
import { c, canopy, duct, gearLeg, HOT, light, pitot, pod, pylon, controls, seat, store } from '../../air/details.ts';
import { type Dial, NATO } from '../../air/dials.ts';
import { fold, leg } from '../../air/live.ts';
import { facing, gauge, screen } from '../../air/panel.ts';
import { bow, engine, exhaust, fittings, gau8, posts } from './a10c-parts.ts';

const GREY = 0x3f4446, WHITE = 0xcfd2ce, GREEN = '#59e08c', OPEN = 0.56;
const glass = body([
  [6.3, 0.33, 0.16, 0.05, 0.1], [6.1, 0.33, 0.27, 0.2, 0.1, 2.6], [5.8, 0.36, 0.345, 0.417, 0.1, 2.7], [5.5, 0.4, 0.4, 0.623, 0.1, 2.6], [5.23, 0.445, 0.43, 0.8, 0.1, 2.4], [4.99, 0.487, 0.45, 0.825, 0.1, 2.2], [4.68, 0.55, 0.455, 0.786, 0.1, 2.1],
  [4.26, 0.637, 0.44, 0.669, 0.1, 2.1], [3.96, 0.7, 0.41, 0.552, 0.1, 2.1], [3.66, 0.758, 0.355, 0.402, 0.1, 2], [3.36, 0.82, 0.26, 0.24, 0.1, 2], [3.12, 0.87, 0.12, 0.09, 0.1, 2],
]);
const FIN = L.fin, NACELLE: V3 = [1.43, 0.7, -2.4], WHEEL: [number, number] = [0.72, 1.64];
const flip = (w: Foil[]): Foil[] => w.map((q) => ({ ...q, le: [-q.le[0], q.le[1], q.le[2]] }));

function airframe(b: AirBuilder) {
  const nose = bodyBays(b, L.fuselage, [{ at: [4.55, 6.55], over: [2.58, 2.72], open: -1.7, depth: 0.42 }, { at: [4.55, 6.55], over: [2.72, 2.86], open: 1.4, depth: 0.42 }], WHITE);
  b.loft(L.fuselage, {
    surf: 'fuselage', seg: 12, step: 0.5, ...nose.skin, cuts: [5.42, 3.2, 7.35, ...nose.skin.cuts!], sCuts: [OPEN, 2 - OPEN, ...nose.skin.sCuts!],
    skip: (z, s) => z < 5.42 && z > 3.2 && s > OPEN && s < 2 - OPEN,
  });
  nose.close();
  b.both(() => {
    b.wing([...wing([[0.45, -0.61, 1.02, 3.55, 0.155, -1, 0.045], [1.15, -0.61, 0.99, 3.1, 0.16, -1, 0.045]]), ...L.wing.slice(1)], {
      surf: 'wing', seg: 14, step: 0.7,
      controls: [{ name: 'flap', from: 1.2, to: 2.8, hinge: 0.74, gain: -0.5 }, { name: 'flap', from: 2.95, to: 4.98, hinge: 0.74, gain: -0.5 }, { name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 5.1, to: 8, hinge: 0.66, gain: -0.35 }],
    });
    b.wing(L.tailplane, { surf: 'tailplane', seg: 11, step: 0.6, controls: [{ name: 'elevator', from: 0.5, to: 2.7, hinge: 0.66, gain: 0.35 }] });
    b.wing(FIN, { surf: 'fin', axis: 1, seg: 11, step: 0.5, controls: [{ name: 'rudder', from: -0.45, to: 1.88, hinge: 0.7, gain: 0.4 }] });
    b.loft(L.nacelle, { surf: 'nacelle', seg: 11, step: 0.35 });
    const pods = bodyBays(b, L.pod, [{ at: [-0.34, 0.7], over: [2.8, 3.2], open: -1.5, depth: 0.3 }], WHITE);
    b.loft(L.pod, { surf: 'pod', seg: 12, step: 0.25, ...pods.skin, cuts: [...WHEEL, ...pods.skin.cuts!], sCuts: [2.72, 3.4, ...pods.skin.sCuts!], skip: (z, s) => z > WHEEL[0] && z < WHEEL[1] && s > 2.72 && s < 3.4 });
    pods.close();
    b.well(bodyRim(L.pod, ...WHEEL, 2.72, 3.4), [0, 0.42, 0], c(WHITE), c(0x9a9d99));
    b.wing(wing([[0.3, 0.3, -2.22, 3.66, 0.075, 0, 0], [0.5, 0.35, -2.24, 3.45, 0.075, 0, 0], [0.62, 0.38, -2.26, 3.2, 0.075, 0, 0], [0.8, 0.43, -2.3, 2.85, 0.085, 0, 0], [0.98, 0.5, -2.36, 2.7, 0.1, 0, 0]]), { surf: 'stub', seg: 9 });
  });
}
function markings(b: AirBuilder) {
  b.mark(wingFace(L.wing, 6.3, -0.55, 1), 'usafLow', 0.62);
  b.both(() => { if (b.mirrored) b.mark(wingFace(L.wing, 6.3, -0.55, -1), 'usafLow', 0.62); });
  b.both(() => b.mark(wingFace(L.wing, 1.9, 0.5, 1), 'noStepLow', 0.08));
  for (const s of [1, -1] as const) {
    b.mark(bodySide(L.fuselage, 6.95, -0.5, s), 'shark', 0.62);
    b.mark(bodySide(L.fuselage, 6.85, -0.12, s), 'eye', 0.17);
    b.mark(bodySide(L.fuselage, 2.05, 0.18, s), 'usafLow', 0.5);
    b.mark(bodySide(L.fuselage, 3.45, -0.5, s), 'rescue', 0.11);
    b.mark(bodySide(L.fuselage, 4.35, 0.34, s), 'ejection', 0.15);
    b.mark(bodySide(L.fuselage, 5.6, 0.06, s), 'dataMod', 0.1);
    b.mark(bodySide(L.nacelle, -2.5, 0.7, s), 'intake', 0.2);
    const f = s > 0 ? FIN : flip(FIN);
    b.mark(finFace(f, 0.95, -7.2, s), 'wm', 0.46);
    b.mark(finFace(f, 0.48, -7.2, s), 'af80', 0.21);
  }
}
export function buildA10(def: AirDef): AirModel {
  const b = new AirBuilder(), low = def.gearHeight;
  airframe(b);
  markings(b);
  gau8(b, def.weapons[0]!.muzzles[0]!);
  b.outer(() => {
    tub(b, L.fuselage, 5.4, 3.2, OPEN, GREY, { floor: -0.42 });
    sill(b, L.fuselage, glass, OPEN, 5.42, 3.2, {});
    canopy(b, glass, { sill: 0.07 });
    bow(b, glass, 4.99, 0.085);
    posts(b, glass, 0.2, 5.24, 6.1, 0.05);
    seat(b, [0, 0.03, 4.44], { modern: true, h: 0.9 });
    controls(b, [[0, -0.36, 4.945], [0, 0.32, 4.937]], [[0.455, 0.1, 4.735], [0.451, 0.37, 4.72]]);
    b.box(c(0x17191a), [0, 0.46, 5.2], [0.68, 0.34, 0.36], 0.05);
    hud(b, [0, 0.93, 5.18], 0.2, 0.22, { base: 0.16 });
  });
  fittings(b, L.fuselage);
  const [agm, mk, hy, aa] = [def.weapons[1].muzzles, def.weapons[2].muzzles, def.weapons[3].muzzles, def.weapons[4].muzzles];
  b.both((side) => {
    const n = side > 0 ? 0 : 1;
    duct(b, L.nacelle, -1.77, 0.68, { shrink: 0.9, lipR: 0.06, wall: { mat: 'decal', color: 0x9da2a3 } });
    engine(b, NACELLE);
    duct(b, L.nacelle, -5.07, 0.45, { front: false, shrink: 0.95, wall: c(0x1b1c1a, HOT.soot), face: c(0x1b1c1a, HOT.soot) });
    exhaust(b, [1.43, 0.575, -5.12]);
    pylon(b, 3.65, 0.95, -1.25, -0.5, -0.98, 0.13);
    b.box({}, [3.65, -1.06, -0.05], [0.12, 0.14, 2.3], 0.03);
    b.store(1, n, () => store(b, 'agm65', [agm[0][0], agm[0][1], 0.1]));
    pylon(b, 1.68, 1.1, -1.05, -0.65, -1.07, 0.13);
    b.store(2, n, () => store(b, 'mk82', [mk[0][0], mk[0][1] + 0.05, -0.1]));
    pylon(b, 0.58, 1.1, -1.05, -0.8, -1.19, 0.13);
    b.store(2, 2 + n, () => store(b, 'mk82', [mk[2][0], mk[2][1] + 0.05, -0.1]));
    pylon(b, 4.79, 0.85, -0.95, -0.36, -0.83, 0.12);
    pod(b, [hy[0][0], hy[0][1], 0], 0.155, 1.45, 7, 0x767d72);
    pylon(b, 5.89, 0.8, -0.9, -0.22, -0.7, 0.13);
    b.box({}, [5.89, -0.72, -0.05], [0.42, 0.06, 1.6], 0.02);
    const top: V3 = [2.45, -0.69, -0.13], axle: V3 = [2.61, 0.45 - low, -0.45], f = fold([0, axle[1] - top[1], axle[2] - top[2]], [0, -0.42, 1.262]);
    b.own(leg(f.angle, 0.05, 0.95, true), top, f.axis, () => {
      gearLeg(b, top, axle, 0.45, 0.28, { inset: 0.16, dia: 0.075 });
      b.slab([[2.39, -0.95, -0.3], [2.39, -0.95, -0.5], [2.39, -1.72, -0.62], [2.39, -1.72, -0.56]], 0.02, c(WHITE));
    }, 'gear');
    light(b, [2.87, 2.1, -7.62], 0xf4f0e0, 0.02);
  });
  aa.forEach((m, i) => b.store(4, i, () => store(b, 'aim9m', [m[0], m[1], -0.15])));
  const top: V3 = [-0.34, -0.56, 4.68], axle: V3 = [-0.34, 0.3 - low, 4.8], f = fold(sub(axle, top), [0, -0.02, 1]);
  b.own(leg(f.angle), top, f.axis, () => {
    gearLeg(b, top, axle, 0.3, 0.19, { fork: true, dia: 0.06 });
    b.rod(c(0xb9bdbb), [-0.34, -0.8, 4.18], [-0.34, -1.42, 4.72], 0.032);
    for (const y of [-1.05, -1.5]) b.sphere({ mat: 'glow', color: 0x8f938c }, [-0.34, y, 4.84], 0.06, [1, 1, 0.5], 12);
    b.slab([[-0.5, -0.9, 4.2], [-0.18, -0.9, 4.2], [-0.18, -1.75, 4.34], [-0.5, -1.75, 4.34]], 0.02, c(WHITE));
  }, 'gear');
  pitot(b, [-8.3, 0.09, 0.3], 1.45, 0.013);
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
