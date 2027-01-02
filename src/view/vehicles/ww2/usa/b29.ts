import type { AirDef } from '../../../../core/types/vehicles.ts';
import { pedal, stick, throttle, wheel as yokeWheel } from '../../air/moves.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { B29_LINES as L } from '../../../../content/ww2/usa/b29.ts';
import { foilAt, foilPoint, secAt, type Body } from '../../../../content/air/lines.ts';
import { type Bay, bodyBays } from '../../air/bays.ts';
import { AirBuilder, type AirModel, bodySide, finFace, mix, norm, roundTip, sub, wingFace } from '../../air/build.ts';
import { barrel, c, gearLeg, light, pitot, propeller, rectShape, seat, store } from '../../air/details.ts';
import { type Dial, US } from '../../air/dials.ts';
import { fold, leg, racked } from '../../air/live.ts';
import { CROUCHED, holding, onWheel, sitter } from '../../../men/seats.ts';
import type { Seat } from '../../../men/man.ts';
import { facing, gauge } from '../../air/panel.ts';
import { tailFin } from '../tailfin.ts';
import { cowlFace, cowlFlaps, hood, HOOD_GAP, nose, noseSkin, turbo } from './b29parts.ts';

const BAY = 0x838a5c;
const NACELLES: [Body, V3][] = [[L.inner, [4.33, 0.18, 4.19]], [L.outer, [9.49, 0.58, 3.59]]];
const HOLDS: [number, number][] = [[0.24, 4.54], [-5.6, -1.75]];
const FLAPS = [[1.75, 5.7], [5.7, 13.35]] as const, FLAP = { hinge: 0.765, gain: -0.6 }, CONE = -2.34, GEAR = -0.85;
const flapHinge = (x: number): V3 => {
  let i = 0;
  while (L.wing[i + 1].le[0] < x) i++;
  const f = foilAt(L.wing, i + (x - L.wing[i].le[0]) / (L.wing[i + 1].le[0] - L.wing[i].le[0]));
  return mix(foilPoint(f, FLAP.hinge, 1), foilPoint(f, FLAP.hinge, -1), 0.5);
};

function airframe(b: AirBuilder): void {
  const nose = bodyBays(b, L.fuselage, [{ at: [6.95, 9.45], over: [2.72, 3], open: -1.5, depth: 0.5 }, { at: [6.95, 9.45], over: [3, 3.28], open: 1.5, depth: 0.5 }], BAY);
  const holds = bodyBays(b, L.fuselage, HOLDS.flatMap((at) => [{ at, over: [2.55, 3], open: -1.35, depth: 0.9, bombs: true }, { at, over: [3, 3.45], open: 1.35, depth: 0.9, bombs: true }] as Bay[]), BAY);
  const doors = { cuts: [...nose.skin.cuts!, ...holds.skin.cuts!], sCuts: [...nose.skin.sCuts!, ...holds.skin.sCuts!], cell: (z: number, s: number, p: V3) => nose.skin.cell!(z, s, p) ?? holds.skin.cell!(z, s, p) };
  b.loft(L.fuselage, { surf: 'fuselage', z1: 7.85, seg: 13, step: 0.8, ...doors, cuts: [-17.95, -18.85, ...doors.cuts], skip: HOOD_GAP });
  noseSkin(b, 7.85, doors);
  nose.close();
  holds.close();
  b.both(() => {
    b.wing(roundTip(L.wing, 2, 0.42, 0.42), {
      surf: 'wing', step: 2.4, seg: 11,
      controls: [...FLAPS.map(([from, to]) => ({ name: 'flap' as const, from, to, ...FLAP })), { name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 13.45, to: 20.5, hinge: 0.765, gain: -0.3 }],
    });
    b.wing(roundTip(L.tailplane, 2, 0.58, 1.1), { surf: 'tailplane', step: 1.4, seg: 9, controls: [{ name: 'elevator', from: 0.75, to: 5.55, hinge: 0.58, gain: 0.35 }] });
    const main = bodyBays(b, L.inner, [{ at: [-1.15, 2.84], over: [2.45, 3], open: -1.5, depth: 0.8 }, { at: [-1.15, 2.84], over: [3, 3.55], open: 1.5, depth: 0.8 }], BAY);
    b.loft(L.inner, { surf: 'inner', z0: CONE, seg: 11, step: 1.2, ...main.skin, capR: { mat: 'dark' } });
    main.close();
    const from = flapHinge(FLAPS[0][0]), ax = norm(sub(flapHinge(FLAPS[0][1]), from));
    b.node('flap', from, b.mirrored ? [ax[0], -ax[1], -ax[2]] : ax, FLAP.gain, () => b.loft(L.inner, { surf: 'inner', z1: CONE - 0.02, seg: 9, step: 0.6, capF: {} }));
    b.loft(L.outer, { surf: 'outer', seg: 11, step: 1.2 });
  });
  tailFin(b, L.fin, -16.93, [2.2, 6]);
  hood(b);
}
function engine(b: AirBuilder, n: Body, p: V3) {
  const [x, y, z] = p;
  const surf = n === L.inner ? 'inner' : 'outer';
  b.on(surf, 'body', () => { cowlFace(b, n, p); cowlFlaps(b, n, z - 1.05); turbo(b, n, z - 2.7); });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.2;
    b.rod({ mat: 'steel' }, [x + Math.cos(a) * 0.2, y + Math.sin(a) * 0.2, z - 0.3], [x + Math.cos(a) * 0.5, y + Math.sin(a) * 0.5, z - 0.3], 0.085, 0.08, 9);
    b.rod(c(0x26282a), [x + Math.cos(a) * 0.4, y + Math.sin(a) * 0.4, z - 0.22], [x + Math.cos(a) * 0.5, y + Math.sin(a) * 0.5, z - 0.22], 0.05, 0.04, 6);
  }
  b.lathe(c(0x5b6064), [[0.27, -0.35], [0.25, -0.1], [0.17, 0.08], [0.13, 0.2], [0, 0.2]], [x, y, z - 0.12], [0, 0, 0], 20);
  propeller(b, [x, y, z + 0.2], { r: 2.52, blades: 4, chord: 0.45, root: 0.14, hub: true, twist: [54, 20], tip: 0xc9a12c, square: true });
}
function turret(b: AirBuilder, p: V3, up: 1 | -1, dir: 1 | -1, guns: number, lean = 0) {
  const [x, y, z] = p, r = 0.56;
  b.lathe({}, [[r * 1.1, -0.06], [r * 1.05, 0.03], [r * 0.98, 0.12], [r * 0.82, 0.22], [r * 0.5, 0.29], [0, 0.31]], [x, y, z], [(up > 0 ? -Math.PI / 2 : Math.PI / 2) + lean, 0, 0], 28);
  for (let i = 0; i < guns; i++) {
    const gx = x + (guns === 4 ? [-0.33, -0.12, 0.12, 0.33][i] : [-0.14, 0.14][i]), gy = y + up * 0.15;
    b.box({ mat: 'dark' }, [gx, gy, z + dir * 0.46], [0.09, 0.14, 0.18]);
    b.rod({ mat: 'steel' }, [gx, gy, z + dir * 0.4], [gx, gy, z + dir * 0.95], 0.032, 0.03, 10);
    b.rod({ mat: 'steel' }, [gx, gy, z + dir * 0.9], [gx, gy, z + dir * 1.15], 0.017, 0.017, 8);
  }
}
function markings(b: AirBuilder) {
  b.mark(wingFace(L.wing, 16.2, -1.3, 1), 'usaf44', 1.95, { lift: 0.012 });
  b.both(() => { if (b.mirrored) b.mark(wingFace(L.wing, 16.2, -1.3, -1), 'usaf44', 1.95, { lift: 0.012 }); });
  b.both(() => b.mark(wingFace(L.wing, 7, -1.6, 1), 'noStep', 0.1, { lift: 0.01 }));
  b.outer(() => {
    for (const s of [1, -1] as const) {
      b.mark(bodySide(L.fuselage, -8.8, 0.3, s), 'usaf44', 1.2, { lift: 0.01 });
      b.mark(finFace(L.fin, 3.65, -15.85, s), 'squareH', 1.6, { lift: 0.01 });
      b.mark(finFace(L.fin, 2.45, -15.5, s), 'serial29', 0.44, { lift: 0.01 });
      b.mark(bodySide(L.fuselage, 7.2, -0.35, s), 'nose29', 0.62, { lift: 0.008 });
      b.mark(bodySide(L.fuselage, 8.25, -0.62, s), 'dataB29', 0.13, { lift: 0.006 });
    }
    b.mark(bodySide(L.fuselage, 7.15, 0.2, 1), 'nightFerry', 0.24, { lift: 0.008 });
  });
  b.both(() => b.decal(bodySide(L.fuselage, 6.33, 0.7, 1), [{ ...rectShape(0, 0, 0.42, 0.44, 0x141c20), a: 0 }], 1, 0.008));
}
const YOKE = { stick: stick(0.14, 0), wheel: yokeWheel(1.1) };
const FLOOR = -0.52, HIPS: V3 = [-0.62, -0.165, 7.965], WHEEL: V3 = [-0.62, -0.005, 8.56];
const flying = (x: number): Seat['pose'] => {
  const rim = (a: number): V3 => [WHEEL[0] - HIPS[0] + Math.cos(a) * 0.172, WHEEL[1] - HIPS[1] + Math.sin(a) * 0.158, WHEEL[2] - HIPS[2]], hand = (k: number): Seat['pose']['left'] => ({ at: rim(k > 0 ? 0.3 : Math.PI - 0.3), along: [-0.25 * k, 0.35, 1], palm: [-k, 0, 0.35], around: 0.017 });
  return { left: hand(1), right: hand(-1), feet: [[0.14, FLOOR - HIPS[1] + 0.12, 0.76], [-0.14, FLOOR - HIPS[1] + 0.12, 0.76]], look: x, lean: 0.1 };
};
const AIMER = { tag: 'bombardier', face: 'brandt', outfit: 'flyer', eye: [0, -0.02, 9.4], lean: 0.08, ...holding(0.22, 0.42), feet: CROUCHED } as const;
const MEN: readonly Seat[] = [
  sitter({ ...AIMER, seen: 'inside' }), sitter({ ...AIMER, seen: 'outside' }),
  sitter({ tag: 'central_fire_control', face: 'hale', outfit: 'flyer', seen: 'outside', yaw: Math.PI, eye: [0, 1.42, -6.07], lean: 0, ...holding(0.56, 0.34), feet: CROUCHED }),
  sitter({ tag: 'tail_gunner', face: 'veit', outfit: 'flyer', seen: 'outside', yaw: Math.PI, eye: [0, 1.78, -18.3], lean: 0, ...holding(0.42, 0.36), feet: [[0.1, 0.1, 0.5], [-0.1, 0.1, 0.5]] }),
  { group: 'hull', tag: 'co_pilot', at: HIPS, face: 'hale', outfit: 'flyer', pose: flying(0), seen: 'inside', follow: onWheel(HIPS, WHEEL, [WHEEL[0], FLOOR, 8.64], YOKE.wheel, YOKE.stick) },
  { group: 'hull', tag: 'co_pilot', at: HIPS, face: 'hale', outfit: 'flyer', pose: flying(0), seen: 'outside' },
  { group: 'hull', tag: 'pilot', at: [-HIPS[0], HIPS[1], HIPS[2]], face: 'veit', outfit: 'flyer', pose: flying(0.1), seen: 'outside' },
];
export function buildB29(def: AirDef): AirModel {
  const b = new AirBuilder();
  airframe(b);
  markings(b);
  b.outer(() => {
    nose(b);
    b.both(() => {
      seat(b, [0.62, -0.42, 7.85], { h: 0.9 });
      b.box(c(0x24282a), [0.62, 0.05, 8.9], [0.66, 0.44, 0.06], [-0.35, 0, 0]);
    });
    b.box(c(0x2b2f2c), [0, -0.12, 9.85], [0.22, 0.3, 0.28]);
  });
  b.both(() => {
    for (const [n, p] of NACELLES) engine(b, n, p);
    b.sphere({ mat: 'glass' }, [1.41, 0.12, -6.36], 0.43, [1, 0.95, 1], 20);
    const top: V3 = [4.33, -0.38, GEAR], axle: V3 = [4.33, 0.71 - def.gearHeight, GEAR], f = fold(sub(axle, top), [0, 0.06, 1]);
    b.own(leg(f.angle), top, f.axis, () => { gearLeg(b, top, axle, 0.71, 0.4, { wheels: 2, inset: 0.45, dia: 0.13 }); for (const x of [-0.3, 0.3]) b.rod(c(0xb9bdbb), [4.33 + x, -0.35, GEAR + 1], [4.33 + x * 0.3, -1.25, GEAR + 0.1], 0.05); }, 'gear');
  });
  b.own(racked(1), [0, 0, 0], [0, 1, 0], () => b.both(() => {
    for (const [z0, z1] of HOLDS) for (const z of [0.27, 0.73]) for (const y of [-0.42, -0.86]) store(b, 'm64', [0.36, y, z0 + (z1 - z0) * z]);
  }));
  const top: V3 = [0, -0.93, 9.36], axle: V3 = [0, 0.457 - def.gearHeight, 9.5], f = fold(sub(axle, top), [0, 0, -1]);
  b.own(leg(f.angle), top, f.axis, () => { gearLeg(b, top, axle, 0.457, 0.26, { wheels: 2, inset: 0.24, dia: 0.085 }); for (const x of [-0.2, 0.2]) b.rod(c(0xb9bdbb), [x, -1, 8.6], [x * 0.3, -1.6, 9.36], 0.036); }, 'gear');
  const skid: V3 = [0, 0.05, -15.5], shoe: V3 = [0, -0.62, -15.95], t = fold(sub(shoe, skid), [0, 0.15, -1]);
  b.own(leg(t.angle), skid, t.axis, () => { b.rod({ mat: 'steel' }, skid, shoe, 0.04, 0.03, 8); b.rod({ mat: 'steel' }, [0, 0.05, -16.3], shoe, 0.04, 0.03, 8); b.box(c(0x6b2a20), shoe, [0.09, 0.05, 0.16]); }, 'gear');
  b.outer(() => {
    b.sphere({ mat: 'clear' }, [0, 1.38, -6.07], 0.36, [1, 0.8, 1.1], 18);
    b.sphere({ mat: 'clear' }, [0, 1.42, 4.12], 0.27, [1, 0.8, 1], 14);
    b.rod({}, [0, 1.45, 2.98], [0, 1.66, 2.98], 0.05, 0.05, 10);
    b.sphere({}, [0, 1.74, 2.95], 0.13, [1, 0.85, 1.9], 12);
    const at = (z: number, up: 1 | -1): V3 => { const s = secAt(L.fuselage, z); return [0, up > 0 ? s.y + s.t - 0.03 : s.y - s.b + 0.03, z]; };
    turret(b, at(6.37, 1), 1, 1, 4);
    turret(b, at(-7.52, 1), 1, -1, 2);
    turret(b, at(5.95, -1), -1, 1, 2);
    const low = at(-12.65, -1);
    turret(b, [0, low[1] + 0.1, low[2]], -1, -1, 2, -0.13);
    b.lathe(c(0x2a2d2e), [[0.42, 0], [0.42, 0.18], [0.34, 0.34], [0, 0.42]], [0, -1.42, -0.75], [Math.PI / 2, 0, 0], 22);
    for (const x of [0.13, -0.13]) { b.rod({ mat: 'steel' }, [x, 0.97, -19.4], [x, 0.97, -19.95], 0.03, 0.028, 10); b.rod({ mat: 'steel' }, [x, 0.97, -19.9], [x, 0.97, -20.2], 0.017, 0.017, 8); }
  });
  light(b, [21.42, 1.5, -1.3], 0xff3020, 0.06);
  light(b, [-21.42, 1.5, -1.3], 0x30e060, 0.06);
  pitot(b, [0.35, -1.2, 8.9], 9.5, 0.02);
  b.rod({ mat: 'steel' }, [0, 1.4, 1.9], [0, 2.15, 1.75], 0.025, 0.012);
  b.rod({ mat: 'dark' }, [0, 2.13, 1.75], [0, 6.46, -16.3], 0.007, 0.007, 4);
  b.into('cockpit', () => cockpit(b, def));
  return { ...b.build(), men: MEN };
}

function cockpit(b: AirBuilder, def: AirDef): void {
  const rows: [Dial, x: number, y: number, r: number][] = [
    [US.speed(def.vne), -0.224, 0.105, 0.045], [US.gyro, -0.112, 0.105, 0.045], [US.horizon, 0, 0.105, 0.045], [US.alt, 0.112, 0.105, 0.045], [US.climb, 0.224, 0.105, 0.045],
    [US.turn, -0.224, -0.007, 0.045], [US.boost, -0.112, -0.007, 0.045], [US.rpm(2800), 0, -0.007, 0.045], [US.clock, 0.112, -0.007, 0.045], [US.g, 0.224, -0.007, 0.045],
    [US.fuel(9000, 1500), -0.224, -0.119, 0.045], [US.oil, -0.112, -0.119, 0.045], [US.oilTemp, 0, -0.119, 0.045], [US.suction, 0.112, -0.119, 0.045], [US.volts, 0.224, -0.119, 0.045],
  ];
  const board = (x: number) => facing([x, def.cockpit[1], def.cockpit[2]], 0.66, 0.49, 0.6), own = board(0.62);
  for (const { s } of [own, board(-0.62)]) for (const [d, x, y, r] of rows) gauge(b, s, x, y, r, d, null);
  b.cabin = {
    id: 'b29', reach: 2.2, shape: { fuselage: L.fuselage, glass: L.fuselage, panel: { o: own.o, n: own.s(0, 0).n } }, dials: rows.map(([, x, y, r]) => ({ p: own.s(x, y).p, r })),
    moves: {
      stick: YOKE.stick, wheel: YOKE.wheel, stick_r: YOKE.stick, wheel_r: YOKE.wheel,
      throttle: throttle(-0.5, 0.9),
      pedal_l: pedal(-0.28),
      pedal_r: pedal(0.28),
    },
    rides: { wheel: 'stick', wheel_r: 'stick_r' },
  };
  for (const m of def.weapons[0].muzzles) barrel(b, m, 0.018, 0.4);
}
