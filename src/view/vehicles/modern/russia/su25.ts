import { flyer } from '../../../men/seats.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { body } from '../../../../content/air/lines.ts';
import { SU25_LINES as L } from '../../../../content/modern/russia/su25.ts';
import { bodyBays } from '../../air/bays.ts';
import { AirBuilder, type AirModel, bodySide, finFace, roundTip, sub, wingFace, type Style } from '../../air/build.ts';
import { combiner, hud, tub } from '../../air/cockpit.ts';
import { hands } from '../../air/moves.ts';
import { barrel, c, canopy, type CanopySpec, duct, gearLeg, HOT, light, pitot, pod, pylon, controls, seat, store } from '../../air/details.ts';
import { type Dial, SU } from '../../air/dials.ts';
import { fold, leg } from '../../air/live.ts';
import { facing, gauge, screen } from '../../air/panel.ts';

const METAL: Style = { color: 0x75726a }, TEAL = 0x5a8380, BAY = 0x9aa79f, GREEN = '#66e08a', TAU = Math.PI * 2;
const glass = body([
  [5.36, 0.3, 0.26, 0.13, 0.1, 2.6], [5.05, 0.33, 0.34, 0.36, 0.1, 2.8], [4.6, 0.36, 0.4, 0.68, 0.1, 2.8], [4.2, 0.38, 0.43, 0.84, 0.1, 2.6], [3.7, 0.4, 0.44, 0.88, 0.1, 2.5], [3.1, 0.42, 0.43, 0.8, 0.1, 2.4],
]);
const spine = body([[3.14, 0.42, 0.43, 0.8, 0.1, 2.4], [2.3, 0.44, 0.42, 0.74, 0.1, 2.3], [0.6, 0.48, 0.38, 0.52, 0.1, 2.2], [-1.6, 0.5, 0.3, 0.36, 0.1, 2.1], [-3.8, 0.52, 0.16, 0.24, 0.1], [-5, 0.55, 0.04, 0.08, 0.05]]);
const FRAMES: CanopySpec = { bows: [[4.56, 0.08, -0.12], [3.14, 0.09], [5.3, 0.05]], rails: [[0.66, 0.06, 4.56, 5.3]], sill: 0.08 };

function airframe(b: AirBuilder) {
  const nose = bodyBays(b, L.fuselage, [{ at: [3.45, 5.1], over: [3.03, 3.18], open: -1.5, depth: 0.2 }, { at: [3.45, 5.1], over: [3.18, 3.34], open: 1.5, depth: 0.2 }], BAY);
  b.loft(L.fuselage, {
    surf: 'fuselage', seg: 12, step: 0.45, ...nose.skin, cuts: [4.95, 3.1, 6.6, -6.7, ...nose.skin.cuts!],
    skip: (z, s) => z < 4.95 && z > 3.1 && s > 0.46 && s < 1.54,
    capF: { mat: 'glass' },
  });
  nose.close();
  b.loft(spine, { surf: 'spine', seg: 9, step: 0.5, range: [0, 2], capF: c(0x3c4a47) });
  b.wing(roundTip(L.fin, 1, 0.55, 0.45), { surf: 'fin', axis: 1, seg: 11, step: 0.45, controls: [{ name: 'rudder', from: 0.95, to: 1.72, hinge: 0.72, gain: 0.4 }, { name: 'rudder', from: 1.76, to: 2.55, hinge: 0.72, gain: 0.4 }] });
  b.both(() => {
    b.wing(L.wing, {
      surf: 'wing', seg: 14, step: 0.6,
      controls: [{ name: 'flap', from: 1.35, to: 4.7, hinge: 0.72, gain: -0.5 }, { name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 4.8, to: 6.75, hinge: 0.72, gain: -0.33 }],
    });
    b.wing(roundTip(L.tailplane, 1, 0.6, 0.5), { surf: 'tailplane', seg: 11, step: 0.45, controls: [{ name: 'elevator', from: 0.35, to: 2.15, hinge: 0.66, gain: 0.35 }] });
    const main = bodyBays(b, L.nacelle, [{ at: [-0.6, 1.3], over: [2.7, 3], open: -1.5, depth: 0.32 }, { at: [-0.6, 1.3], over: [3, 3.3], open: 1.5, depth: 0.32 }], BAY);
    b.loft(L.nacelle, { surf: 'nacelle', seg: 11, step: 0.45, ...main.skin, cuts: [-3.3, ...main.skin.cuts!] });
    main.close();
    b.loft(L.tip, { surf: 'tip', seg: 7, step: 0.35 });
  });
}
function markings(b: AirBuilder) {
  b.both(() => {
    b.mark(wingFace(L.wing, 5.6, -1.45, 1), 'star', 0.76);
    b.mark(wingFace(L.wing, 5.9, -1.5, -1), 'star', 0.7);
    b.mark(wingFace(L.wing, 1.9, -0.95, 1), 'neStan', 0.07);
    b.mark(bodySide(L.nacelle, 2.05, 0.05, 1), 'intake', 0.18);
  });
  for (const s of [1, -1] as const) {
    b.mark(finFace(L.fin, 1.85, -6.05, s), 'star', 0.72);
    b.mark(bodySide(L.fuselage, 5.5, 0, s), 'n09', 0.42);
    b.mark(bodySide(L.fuselage, 4.35, 0.3, s), 'katapult', 0.17);
    b.mark(bodySide(L.fuselage, 6.2, -0.3, s), 'dataRu', 0.1);
    b.mark(bodySide(L.fuselage, -2.3, -0.12, s), 'air150', 0.07);
    b.mark(bodySide(L.fuselage, -2.75, 0.3, s), 'zazem', 0.06);
  }
}
export function buildSu25(def: AirDef): AirModel {
  const b = new AirBuilder(), low = def.gearHeight;
  airframe(b);
  markings(b);
  for (const [x, tip, vanes] of [[-0.17, 7.85, true], [0.17, 7.45, false]] as const) {
    pitot(b, [x, -0.12, 6.6], tip, 0.022);
    if (vanes) for (const a of [0, Math.PI / 2]) b.box({ mat: 'steel' }, [x, -0.12, tip - 0.35], [0.16, 0.006, 0.09], [0, 0, a], 0.002);
  }
  b.outer(() => {
    tub(b, L.fuselage, 4.93, 3.1, 0.46, TEAL, { floor: -0.44 });
    canopy(b, glass, FRAMES);
    seat(b, [0, -0.02, 3.82], { modern: true, h: 0.9 });
    controls(b, [[0, -0.19, 4.34], [0, 0.44, 4.335]], [[0.38, 0.17, 4.12], [0.39, 0.32, 4.12]]);
    b.box(c(0x17191a), [0, 0.5, 4.64], [0.6, 0.32, 0.32], 0.05);
    hud(b, [0, 0.86, 4.62], 0.16, 0.18, { base: 0.13 });
    b.box({}, [0, 1.25, 4.18], [0.2, 0.09, 0.2], [0.1, 0, 0], 0.03);
    b.box({ mat: 'glass' }, [0, 1.25, 4.075], [0.16, 0.055, 0.01], [0.1, 0, 0], 0.002);
  });
  b.loft(body([[5.5, -0.53, 0.05, 0.05, 0.05], [5.3, -0.54, 0.13, 0.12, 0.13], [3.6, -0.55, 0.14, 0.12, 0.14], [3, -0.5, 0.04, 0.04, 0.04]], -0.275), { seg: 6 });
  for (const m of def.weapons[0].muzzles) barrel(b, m, 0.03, 0.75);
  b.box({ mat: 'steel' }, [-0.275, -0.62, 5.62], [0.17, 0.09, 0.07], 0.015);
  const [kh, s8, fab, r60] = [def.weapons[1].muzzles, def.weapons[2].muzzles, def.weapons[3].muzzles, def.weapons[4].muzzles];
  const wingY = (x: number) => 0.53 - (x - 0.45) * 0.0465, wingZ = (x: number) => 1.35 - (x - 0.45) * 0.363;
  b.both((side) => {
    const n = side > 0 ? 0 : 1, hang = (x: number, y: number, th = 0.12) => pylon(b, x, wingZ(x) + 0.05, wingZ(x) - 1.75, wingY(x) - 0.03, y, th);
    duct(b, L.nacelle, 2.7, 1.9, { shrink: 0.93, lipR: 0.03, wall: { mat: 'decal', color: 0x8f958c } });
    duct(b, L.nacelle, -3.8, 0.7, { front: false, shrink: 0.92, lip: METAL, wall: c(0x1b1c1a, HOT.soot), face: c(0x1b1c1a, HOT.soot) });
    b.lathe(c(0x4e4b46, HOT.metal), [[0, -0.5], [0.07, -0.4], [0.17, 0], [0.2, 0.3]], [0.86, -0.08, -3.95], [0, 0, 0], 18);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; b.rod(c(0x3b3631, HOT.metal), [0.86 + Math.cos(a) * 0.17, -0.08 + Math.sin(a) * 0.17, -3.62], [0.86 + Math.cos(a) * 0.36, -0.08 + Math.sin(a) * 0.36, -3.56], 0.02, 0.02, 6); }
    b.slab([[0.5, 0.4, 2.78], [0.5, -0.36, 2.78], [0.53, -0.36, 1.9], [0.53, 0.4, 1.9]], 0.025);
    hang(kh[0][0], 0.06);
    b.box({}, [kh[0][0], 0.01, -0.35], [0.12, 0.1, 2], 0.02);
    b.store(1, n, () => store(b, 'kh25', [kh[0][0], kh[0][1], -0.75]));
    hang(s8[0][0], 0.03);
    pod(b, [s8[0][0], -0.2, -0.15], 0.24, 1.7, 20, 0x8f9896);
    hang(fab[0][0], 0.02, 0.13);
    b.store(3, n, () => store(b, 'fab250', [fab[0][0], -0.15, -0.35]));
    hang(r60[0][0], 0.1, 0.09);
    b.box({}, [r60[0][0], 0.04, -0.75], [0.07, 0.09, 1.7], 0.02);
    b.store(4, n, () => store(b, 'r60m', [r60[0][0], -0.06, -0.8]));
    b.rod({ mat: 'steel' }, [7.05, 0.21, -0.5], [7.05, 0.21, -0.05], 0.012);
    light(b, [7.2, 0.21, -0.75], b.mirrored ? 0x30e060 : 0xff3020, 0.04);
    for (const y of [0.27, 0.15]) b.slab([[7.19, y, -2.0], [6.95, y, -2.0], [6.97, y, -2.65], [7.17, y, -2.65]], 0.012, c(0x5c6348));
    const top: V3 = [1.0, -0.4, -0.4], axle: V3 = [1.25, 0.42 - low, -0.62], f = fold(sub(axle, top), [-0.12, 0.1, 1]);
    b.own(leg(f.angle), top, f.axis, () => { gearLeg(b, top, axle, 0.42, 0.26, { inset: 0.21, dia: 0.075 }); b.rod(c(0xb9bdbb), [0.98, -0.42, 0.35], [1.07, -1.0, -0.48], 0.036); }, 'gear');
  });
  const top: V3 = [0.17, -0.48, 4.95], axle: V3 = [0.17, 0.33 - low, 4.72], f = fold(sub(axle, top), [0, 0.03, -1]);
  b.own(leg(f.angle), top, f.axis, () => {
    gearLeg(b, top, axle, 0.33, 0.19, { fork: true, dia: 0.06 });
    b.rod(c(0xb9bdbb), [0.17, -0.5, 4.3], [0.17, -1.02, 4.84], 0.032);
    b.slab([[0.32, axle[1] + 0.3, 4.44], [0.02, axle[1] + 0.3, 4.44], [0.04, axle[1] - 0.05, 4.32], [0.3, axle[1] - 0.05, 4.32]], 0.015, c(0x3a3d3e));
    b.sphere({ mat: 'glow', color: 0x8f938c }, [0.17, -0.95, 4.98], 0.05, [1, 1, 0.5], 12);
  }, 'gear');
  b.loft(body([[-4.15, 0.98, 0.085, 0.09, 0.1], [-5, 1.0, 0.12, 0.09, 0.1], [-6.1, 1.04, 0.03, 0.03, 0.03]]), { seg: 6, capF: { mat: 'dark' } });
  b.cyl(c(0x3a3d38), [0, 0.44, -7.42], 0.075, 0.06, 0.2, 16);
  b.slab([[0, 1.0, -0.3], [0, 0.98, -0.62], [0, 1.22, -0.66], [0, 1.22, -0.5]], 0.014);
  light(b, [0, 2.62, -7.02], 0xf4f0e0, 0.028);
  b.into('cockpit', () => cockpit(b, def));
  return { ...b.build(), men: [flyer({ tag: 'pilot', face: 'veit', outfit: 'jetGreen', seen: 'outside', eye: [0, def.cockpit[1] - 0.03, def.cockpit[2] - 0.1], lean: -0.18, stick: [0, 0.385, 4.335], throttle: [0.39, 0.31, 4.12], pedal: [0.188, 0.17, 4.665] })] };
}

const PANEL = facing([0, 0.95, 3.88], 0.6, 0.42, 0.6);
function cockpit(b: AirBuilder, def: AirDef) {
  const dials: [Dial, x: number, y: number, r: number][] = [
    [SU.attack, -0.315, 0.095, 0.0378], [SU.speed(1200, def.vne), -0.225, 0.095, 0.0378], [SU.alt, -0.135, 0.095, 0.0378], [SU.horizon, -0.034, 0.088, 0.048], [SU.climb, 0.068, 0.095, 0.0378],
    [SU.g, -0.315, 0.004, 0.0378], [SU.mach, -0.225, 0.004, 0.0378], [SU.clock, -0.135, 0.004, 0.0378], [SU.course, -0.034, -0.03, 0.048], [SU.rpm, 0.068, 0.004, 0.0378],
    [SU.hydraulics, -0.315, -0.087, 0.0378], [SU.fuel(3, 0.5), -0.225, -0.087, 0.0378], [SU.heat, 0.068, -0.087, 0.0378],
  ];
  for (const [d, x, y, r] of dials) gauge(b, PANEL.s, x, y, r, d, null);
  screen(b, PANEL.s, 0.23, 0.07, 0.155, 0.155, { kind: 'situation', tone: GREEN, metric: true, range: 5000 }, null);
  screen(b, PANEL.s, 0.178, -0.094, 0.1, 0.1, { kind: 'stores', tone: GREEN, metric: true }, null);
  screen(b, PANEL.s, 0.31, -0.088, 0.078, 0.078, { kind: 'warner', tone: GREEN, metric: true }, null);
  combiner(b, [0, 0.92, 4.62], 0.18, 0.2);
  b.cabin = {
    id: 'su25', shape: { fuselage: L.fuselage, glass, panel: { o: PANEL.o, n: PANEL.s(0, 0).n } }, dials: dials.map(([, x, y, r]) => ({ p: PANEL.s(x, y).p, r })),
    moves: hands(0.18, 0.2, [-0.42, 0.75], 0.26),
  };
}
