import { flyer } from '../../../men/seats.ts';
import { hands } from '../../air/moves.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { HS129_LINES as L } from '../../../../content/ww2/germany/hs129.ts';
import { hood, hull, hullSide, inside } from './hs129hull.ts';
import { body, wing } from '../../../../content/air/lines.ts';
import { bodyBays } from '../../air/bays.ts';
import { AirBuilder, type AirModel, finFace, sub, wingFace, type Surf } from '../../air/build.ts';
import { pane } from '../../air/cockpit.ts';
import { barrel, c, controls, duct, gearLeg, HOT, light, pitot, propeller, pylon, seat, store, wheel } from '../../air/details.ts';
import { DE } from '../../air/dials.ts';
import { fold, leg, outside } from '../../air/live.ts';
import { facing, gauge } from '../../air/panel.ts';

const GREY = 0x4f5658, BAY = 0x8a9186, GREEN = 0x232a24, X = L.nacelle[0].x, HUB = -0.275;
const spinner: [number, number][] = [[0, 0.42], [0.035, 0.405], [0.085, 0.355], [0.145, 0.26], [0.195, 0.15], [0.235, 0.03], [0.258, -0.07], [0.264, -0.14], [0.25, -0.15]];
const cover = body([
  [-0.58, 0.1, 0.05, 0.07, 0.1, 2.4, 2.4, 0.35], [-0.61, 0.1, 0.085, 0.1, 0.14, 2.4, 2.4, 0.35], [-0.72, 0.1, 0.1, 0.115, 0.16, 2.4, 2.4, 0.355], [-1.7, 0.1, 0.1, 0.19, 0.24, 2.4, 2.4, 0.37],
  [-2, 0.05, 0.085, 0.16, 0.2, 2.2, 2.2, 0.385], [-2.25, 0, 0.055, 0.08, 0.11, 2, 2, 0.405], [-2.4, -0.03, 0.015, 0.02, 0.03, 2, 2, 0.4],
]);

function airframe(b: AirBuilder) {
  hull(b);
  b.loft(L.pod, { surf: 'pod', seg: 9 });
  b.both(() => {
    b.loft(cover, { surf: 'cover', seg: 6, step: 0.5, capF: {} });
    b.wing([...wing([[0.2, -0.305, 0.745, 2.865, 0.18, 2]]), ...L.wing], {
      surf: 'wing', controls: [{ name: 'flap', from: 0.6, to: 3.42, hinge: 0.855, gain: -0.65 }, { name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 3.48, to: 6.84, hinge: 0.83, gain: -0.32 }],
    });
    b.wing(L.tailplane, { surf: 'tailplane', controls: [{ name: 'elevator', from: 0.24, to: 2.19, hinge: 0.66, gain: 0.38 }] });
    const main = bodyBays(b, L.nacelle, [{ at: [-1.1, 0.6], over: [2.56, 3], open: -1.45, depth: 0.5 }, { at: [-1.1, 0.6], over: [3, 3.44], open: 1.45, depth: 0.5 }], BAY);
    b.loft(L.nacelle, { surf: 'nacelle', seg: 11, ...main.skin });
    main.close();
  });
  b.wing(L.fin, { surf: 'fin', axis: 1, step: 0.3, controls: [{ name: 'rudder', from: 0.34, to: 1.795, hinge: 0.6, gain: 0.42 }] });
}
function markings(b: AirBuilder) {
  b.both(() => {
    b.mark(wingFace(L.wing, 4.9, -0.3, 1), 'crossWhite', 0.8);
    b.mark(wingFace(L.wing, 4.9, -0.3, -1), 'cross', 0.86);
    b.mark(wingFace(L.wing, 1.2, -1.45, 1), 'nichtBetreten', 0.05);
  });
  for (const s of [1, -1] as const) {
    b.mark(hullSide(-3.5, 0.03, s), 'cross', 0.84);
    b.mark(hullSide(-2.68, 0.05, s), 'seven', 0.5);
    b.mark(hullSide(-5.45, 0.02, s), 'handHoch', 0.05);
    b.mark(finFace(L.fin, 0.95, -6.12, s), 'n09', 0.24);
  }
  b.mark(hullSide(-0.3, 0.4, 1), 'sprit', 0.13);
  b.mark(hullSide(0.75, 0.02, 1), 'dataDe', 0.12);
}
function engine(b: AirBuilder, def: AirDef): void {
  const p: V3 = [X, HUB, 1.97], n = L.nacelle;
  duct(b, n, 1.84, 0.42, { shrink: 0.95, lipR: 0.014 });
  propeller(b, p, { r: 1.3, blades: 3, chord: 0.27, root: 0.2, twist: [54, 20], blade: GREEN, tip: GREEN, spinner, spinStyle: { color: GREEN } });
  b.lathe(c(0x1f2223), [[0.24, 1.5], [0.19, 1.66], [0.1, 1.74], [0.1, 1.84]], [X, HUB, 0], [0, 0, 0], 18);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2, o = [Math.cos(a), Math.sin(a)], r = i % 2 ? [0.2, 0.4, 1.5, 0.05] : [0.2, 0.395, 1.62, 0.058], at = (q: number, z: number): V3 => [X + o[0] * q, HUB + o[1] * q, z];
    b.rod(c(i % 2 ? 0x101111 : 0x191b1b), at(r[0], r[2]), at(r[1], r[2]), r[3], r[3], 8);
    if (i % 2 === 0) b.rod(c(0x4a4d4a), at(0.17, 1.7), at(0.39, 1.68), 0.008, 0.008, 5);
  }
  b.loft(body([[1.845, -0.7, 0.145, 0.03, 0.045, 6, 6], [1.75, -0.731, 0.148, 0.054, 0.088, 5.6, 5.6], [1.65, -0.762, 0.152, 0.078, 0.132, 5.3, 5.3], [1.56, -0.79, 0.155, 0.1, 0.172, 5, 5], [1.25, -0.8, 0.165, 0.1, 0.168, 4, 4], [0.85, -0.79, 0.14, 0.05, 0.07, 3, 3], [0.6, -0.8, 0.08, 0.02, 0.03, 2, 2]], X), { surf: 'chin', seg: 7, capF: {} });
  const mouth = (x0: number, x1: number): void => { b.poly([[X + x0, -0.752, 1.853], [X + x1, -0.752, 1.853], [X + x1, -0.95, 1.585], [X + x0, -0.95, 1.585]], [X, -3, 5], { mat: 'dark' }); };
  mouth(-0.125, -0.012);
  mouth(0.012, 0.125);
  const oil = body([[-0.58, -0.43, 0.14, 0.12, 0.1, 9, 9], [-1.16, -0.43, 0.14, 0.14, 0.09, 9, 9]], 2.57);
  b.loft(oil, { surf: 'oil', seg: 5 });
  duct(b, oil, -0.58, 0.2, { shrink: 0.9, lipR: 0.008 });
  duct(b, oil, -1.16, 0.12, { front: false, shrink: 0.9, lipR: 0.008 });
  b.cyl({ mat: 'dark' }, [X, -0.28, 0.83], 0.485, 0.485, 0.05, 28);
  for (const q of [1, -1]) {
    b.tube(c(0x33291f, HOT.soot), [[X + q * 0.3, 0.07, 0.86], [X + q * 0.32, 0.11, 0.7], [X + q * 0.32, 0.1, 0.5], [X + q * 0.32, 0.085, 0.28]], 0.05, 10);
    for (let i = 0; i < 4; i++) { const a = -0.25 + i * 0.27, r = 0.49; b.tube(c(0x33291f, HOT.soot), [[X + q * Math.cos(a) * 0.46, HUB + Math.sin(a) * 0.46, 0.87], [X + q * Math.cos(a) * r, HUB + Math.sin(a) * r, 0.8], [X + q * Math.cos(a) * r, HUB + Math.sin(a) * r, 0.68]], 0.03, 7); }
    b.box({}, [X + q * 0.27, HUB + 0.425, 1.2], [0.27, 0.05, 0.09], [0, 0, -q * 0.57], 0.02);
  }
  const top: V3 = [X - 0.11, -0.72, 0.5], axle: V3 = [2.04, 0.41 - def.gearHeight, 0.64], f = fold(sub(axle, top), [0, 0.05, -1]);
  b.own(leg(f.angle, 0.15, 0.9, true), top, f.axis, () => gearLeg(b, top, axle, 0.41, 0.32, { inset: 0.215, dia: 0.066, color: 0x7f8783, brace: [X - 0.08, -0.72, 0] }), 'gear');
}
const instrumentsOutside = (b: AirBuilder, eye: V3): void => { b.both((side) => {
  const o: V3 = [X - 0.42, 0.04, 1.6], to = sub(eye, o), l = Math.hypot(to[0], to[2]), n: V3 = [to[0] / l, 0.12, to[2] / l], u: V3 = [-n[2], 0, n[0]];
  const s: Surf = (a, e) => ({ p: [o[0] + u[0] * a * -1, o[1] + e, o[2] + u[2] * a * -1], n });
  b.box(c(GREEN), [o[0] - n[0] * 0.082, o[1], o[2] - n[2] * 0.082], [0.14, 0.4, 0.16], [0, Math.atan2(n[0], n[2]), 0], 0.02);
  if (side > 0) [DE.rpm, DE.boost, DE.oil].forEach((d, i) => gauge(b, s, 0, 0.125 - i * 0.125, 0.052, d));
}); };

export function buildHs129(def: AirDef): AirModel {
  const b = new AirBuilder(), [big] = def.weapons[0].muzzles as [V3];
  airframe(b);
  markings(b);
  b.outer(() => {
    inside(b, GREY);
    hood(b);
    seat(b, [0, -0.53, 1], { h: 0.8, lean: -0.1 });
    controls(b, [[0, -0.465, 1.4], [0, 0.015, 1.415]], [[0.266, -0.114, 1.33], [0.265, 0.033, 1.33]]);
    b.box(c(0x141514), [0, 0.13, 1.5], [0.46, 0.14, 0.12]);
    b.box({ color: 0x3b4438 }, [0, 0.37, 1.64], [0.105, 0.17, 0.15], [-0.12, 0, 0], 0.02);
    b.box({ mat: 'dark' }, [0, 0.43, 1.6], [0.07, 0.06, 0.1], 0.012);
    b.both(() => b.rod({ mat: 'steel' }, [0.035, 0.24, 1.66], [0.035, 0.32, 1.65], 0.012));
  });
  b.cyl({ mat: 'steel' }, [0, big[1], 0.98], 0.032, 0.028, 0.8, 14);
  b.cyl({ mat: 'dark' }, [0, big[1], 0.66], 0.07, 0.06, 0.2, 14);
  b.cyl({ mat: 'dark' }, [0, big[1], big[2] - 0.19], 0.05, 0.055, 0.38, 14);
  for (let i = 0; i < 4; i++) b.box({ mat: 'steel' }, [0, big[1], big[2] - 0.06 - i * 0.08], [0.118, 0.03, 0.035]);
  barrel(b, big, 0.034, 0.05, { mat: 'dark' });
  b.both((side) => {
    engine(b, def);
    def.weapons.slice(1, 3).forEach((w, i) => {
      const m = w.muzzles[0];
      b.cyl({ mat: 'dark' }, [m[0], m[1], m[2] - 0.08], 0.042, 0.042, 0.03, 12);
      barrel(b, m, i ? 0.016 : 0.02, 0.14, { mat: 'dark' });
    });
    const bomb = def.weapons[3].muzzles[0];
    pylon(b, bomb[0], 0.3, -0.25, -0.19, -0.35, 0.09);
    b.store(3, side > 0 ? 0 : 1, () => store(b, 'sc50', bomb));
    for (const x of [1.3, 2.85, 3.7, 4.7, 5.7, 6.65]) b.box({}, [x, -0.37 + x * 0.063, -1.98 + (x - 0.5) * 0.249], [0.035, 0.09, 0.2], 0.012);
  });
  const hub: V3 = [0, -0.685, -6.36], knee: V3 = [0, -0.47, -6.08];
  b.rod({ mat: 'steel' }, [0, -0.24, -5.95], knee, 0.032, 0.032, 10);
  b.both(() => { b.rod({ mat: 'steel' }, [0.02, -0.46, -6.07], [0.085, -0.52, -6.15], 0.016); b.rod({ mat: 'steel' }, [0.085, -0.52, -6.15], [0.085, hub[1], hub[2]], 0.016); });
  wheel(b, hub, 0.195, 0.125);
  b.own(outside, [0, 0, 0], [0, 1, 0], () => {
    b.rod({ mat: 'steel' }, [0, 0.63, -2.1], [0, 1.58, -2.21], 0.038, 0.016, 10);
    b.rod({ mat: 'dark' }, [0, 1.56, -2.21], [0, 1.87, -6.16], 0.004, 0.004, 4);
  }, 'flush');
  light(b, [7.08, 0.107, 0.2], 0xff3020, 0.028);
  light(b, [-7.08, 0.107, 0.2], 0x30e060, 0.028);
  pitot(b, [-5.92, 0.035, 0.66], 1.72);
  b.into('cockpit', () => cockpit(b, def));
  return { ...b.build(), men: [flyer({ tag: 'pilot', face: 'hale', outfit: 'luftwaffe', seen: 'outside', eye: [def.cockpit[0], def.cockpit[1] - 0.03, def.cockpit[2] - 0.04], lean: -0.1, stick: [0, -0.045, 1.415], throttle: [0.265, 0.028, 1.33], pedal: [0.185, -0.2, 1.74] })] };
}

function cockpit(b: AirBuilder, def: AirDef) {
  const eye = def.cockpit, { s, o } = facing(eye, 0.5, 0.36, 0.66), rows = [
    [DE.speed(def.vne), DE.horizon, DE.compass, DE.climb], [DE.alt, DE.turn, DE.fuel, DE.clock], [DE.rounds('MK 103', 0, 100, 20), DE.rounds('MG 151', 1, 250, 50), DE.rounds('MG 131', 2, 500, 100)],
  ];
  const dials = rows.flatMap((row, j) => row.map((d, i): [typeof d, x: number, y: number, r: number] => [d, (i - (row.length - 1) / 2) * (j === 2 ? 0.092 : 0.1), 0.074 - j * 0.094, j === 2 ? 0.038 : 0.041]));
  for (const [d, x, y, r] of dials) gauge(b, s, x, y, r, d, null);
  pane(b, [0, 0.43, 1.62], 0.079, 0.115);
  instrumentsOutside(b, eye);
  b.cabin = {
    id: 'hs129', shape: { fuselage: L.fuselage, glass: L.fuselage, panel: { o, n: s(0, 0).n } }, dials: dials.map(([, x, y, r]) => ({ p: s(x, y).p, r })),
    moves: hands(0.2, 0.22, [-0.5, 0.85], 0.28),
  };
}
