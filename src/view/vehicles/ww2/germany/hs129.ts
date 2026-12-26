import { flyer } from '../../../men/seats.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import type { VehicleState } from '../../../../core/types/state.ts';
import { HS129_LINES as L } from '../../../../content/ww2/germany/hs129.ts';
import { body, wing } from '../../../../content/air/lines.ts';
import { bodyBays } from '../../air/bays.ts';
import { AirBuilder, type AirModel, bodySide, finFace, roundTip, sub, wingFace, type Surf } from '../../air/build.ts';
import { pane, tub } from '../../air/cockpit.ts';
import { barrel, c, controls, canopy, type CanopySpec, duct, gearLeg, HOT, light, pitot, propeller, pylon, seat, store, wheel } from '../../air/details.ts';
import { DE } from '../../air/dials.ts';
import { fold, leg } from '../../air/live.ts';
import { facing, gauge } from '../../air/panel.ts';

const GREY = 0x4f5658, BAY = 0x8a9186, GREEN = 0x232a24, X = 1.9;
const CUT = { z0: 0.14, z1: 1.5 }, PANES: [z0: number, z1: number, s0: number, s1: number][] = [[0.62, 1.02, 0.42, 0.74], [0.36, 0.56, 0.46, 0.7]];
const FRAMES: CanopySpec = { bows: [[1.08, 0.05], [1.44, 0.05]], rails: [[1, 0.05, 1.1, 1.5], [0.62, 0.04, 1.1, 1.44]], sill: 0.04 };
const spinner: [number, number][] = [[0, 0.44], [0.05, 0.43], [0.07, 0.38], [0.13, 0.32], [0.17, 0.16], [0.2, 0.02], [0.205, -0.04]];
const glazed = (z: number, s: number) => { const q = Math.min(s, 2 - s); return z > 1.08 || PANES.some(([a, b, d, e]) => z > a && z < b && q > d && q < e); };
const hoodCuts = { cuts: [1.08, ...PANES.flatMap(([a, b]) => [a, b])], sCuts: PANES.flatMap(([, , a, b]) => [a, b, 2 - b, 2 - a]) };

function hood(b: AirBuilder): void {
  b.loft(L.hood, { surf: 'hood', range: [0, 2], seg: 14, step: 0.12, ...hoodCuts, skip: glazed });
  b.loft(L.hood, { mat: 'clear', range: [0, 2], seg: 14, step: 0.12, ...hoodCuts, skip: (z, s) => !glazed(z, s) });
  canopy(b, L.hood, { ...FRAMES, bare: true, depth: 0.04 });
}
function airframe(b: AirBuilder) {
  b.loft(L.fuselage, { surf: 'fuselage', capF: {}, seg: 13, cuts: [CUT.z0, CUT.z1], skip: (z, s) => z < CUT.z1 && z > CUT.z0 && s > 0.6 && s < 1.4 });
  b.loft(L.pod, { surf: 'pod', seg: 7 });
  b.both(() => {
    b.wing([...wing([[0.36, -0.015, 0.832, 2.88, 0.17, 3]]), ...roundTip(L.wing, 2, 0.45, 0.7)], {
      surf: 'wing', controls: [{ name: 'flap', from: 0.6, to: 3.2, hinge: 0.79, gain: -0.65 }, { name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 3.28, to: 6.66, hinge: 0.77, gain: -0.32 }],
    });
    b.wing(roundTip(L.tailplane, 1, 0.5, 0.7), { surf: 'tailplane', controls: [{ name: 'elevator', from: 0.24, to: 1.98, hinge: 0.66, gain: 0.38 }] });
    const main = bodyBays(b, L.nacelle, [{ at: [-0.72, 0.72], over: [2.58, 3], open: -1.45, depth: 0.42 }, { at: [-0.72, 0.72], over: [3, 3.42], open: 1.45, depth: 0.42 }], BAY);
    b.loft(L.nacelle, { surf: 'nacelle', seg: 10, ...main.skin, cuts: [2.14, ...main.skin.cuts!] });
    main.close();
  });
  b.wing(roundTip(L.fin, 2, 0.6, 0.6), { surf: 'fin', axis: 1, controls: [{ name: 'rudder', from: 0.12, to: 1.36, hinge: 0.57, gain: 0.42 }] });
}
function markings(b: AirBuilder) {
  b.both(() => {
    b.mark(wingFace(L.wing, 5, -0.2, 1), 'crossWhite', 0.8);
    b.mark(wingFace(L.wing, 5, -0.2, -1), 'cross', 0.86);
    b.mark(wingFace(L.wing, 1.15, -1.45, 1), 'nichtBetreten', 0.05);
  });
  for (const s of [1, -1] as const) {
    b.mark(bodySide(L.fuselage, -3.2, 0.04, s), 'cross', 0.62);
    b.mark(bodySide(L.fuselage, -2.35, 0.04, s), 'seven', 0.46);
    b.mark(bodySide(L.fuselage, -5, -0.14, s), 'handHoch', 0.05);
    b.mark(finFace(L.fin, 0.72, -5.75, s), 'n09', 0.2);
  }
  b.mark(bodySide(L.fuselage, -0.75, 0.2, 1), 'sprit', 0.13);
  b.mark(bodySide(L.fuselage, 1.1, -0.12, 1), 'dataDe', 0.15);
}
function engine(b: AirBuilder, def: AirDef): void {
  const p: V3 = [X, -0.1, 2.4], n = L.nacelle;
  duct(b, n, 2.38, 0.3, { shrink: 0.9, lipR: 0.02 });
  propeller(b, p, { r: 1.3, blades: 3, chord: 0.24, root: 0.14, twist: [54, 20], blade: GREEN, tip: GREEN, spinner, spinStyle: { color: GREEN } });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, o: V3 = [Math.cos(a), Math.sin(a), 0], at = (r: number, z: number, t = 0): V3 => [X + o[0] * r - o[1] * t, p[1] + o[1] * r + o[0] * t, z];
    b.slab([at(0.05, 2.83), at(0.15, 2.82, 0.03), at(0.16, 2.74, -0.02), at(0.06, 2.75)], 0.01, c(0x3a3f3c));
  }
  const chin = body([[2.2, -0.45, 0.17, 0.1, 0.12, 4, 4], [2.02, -0.45, 0.19, 0.12, 0.17, 4, 4], [1.6, -0.48, 0.12, 0.05, 0.1, 3, 3]], X);
  b.loft(chin, { seg: 6 });
  duct(b, chin, 2.2, 0.3, { shrink: 0.88, lipR: 0.012 });
  const oil = body([[0.52, -0.74, 0.15, 0.04, 0.1, 3, 3], [0.1, -0.78, 0.19, 0.04, 0.15, 3, 3], [-0.6, -0.76, 0.16, 0.04, 0.1, 3, 3]], X);
  b.loft(oil, { seg: 6, capR: { mat: 'dark' }, skip: (z) => z < 0.72 && z > -0.72 && z > 0.53 });
  for (const q of [1, -1]) for (let i = 0; i < 3; i++) b.tube(c(0x4a3a30, HOT.soot), [[X + q * 0.33, -0.02 - i * 0.12, 1.02 - i * 0.05], [X + q * 0.415, -0.03 - i * 0.12, 0.96 - i * 0.05], [X + q * 0.425, -0.04 - i * 0.12, 0.8 - i * 0.05]], 0.035, 8);
  for (let i = 0; i < 9; i++) { const a = 0.15 + (i / 8) * (Math.PI - 0.3); b.box({}, [X + Math.cos(a) * 0.385, -0.27 + Math.sin(a) * 0.5, 1.16], [0.11, 0.012, 0.2], [0, 0, a + Math.PI / 2], 0.004); }
  b.box({ mat: 'dark' }, [X + 0.05, 0.225, 1.86], [0.1, 0.06, 0.26], [0.08, 0, 0], 0.02);
  const top: V3 = [X, -0.55, 0.62], axle: V3 = [2.06, 0.39 - def.gearHeight, 0.78], f = fold(sub(axle, top), [0, -0.14, -1]);
  b.own(leg(f.angle, 0.15, 0.9, true), top, f.axis, () => gearLeg(b, top, axle, 0.39, 0.2, { inset: 0.18, dia: 0.062, color: 0x7f8783, brace: [X, -0.6, 0.1] }), 'gear');
}
const instrumentsOutside = (b: AirBuilder, eye: V3): void => { b.both((side) => {
  const o: V3 = [X - 0.37, 0.06, 1.98], to = sub(eye, o), l = Math.hypot(to[0], to[2]), n: V3 = [to[0] / l, 0.12, to[2] / l], u: V3 = [-n[2], 0, n[0]];
  const s: Surf = (a, e) => ({ p: [o[0] + u[0] * a * -1, o[1] + e, o[2] + u[2] * a * -1], n });
  b.box(c(GREEN), [o[0] + 0.05, o[1], o[2] + 0.05], [0.14, 0.4, 0.16], [0, Math.atan2(n[0], n[2]), 0], 0.02);
  if (side > 0) [DE.rpm, DE.boost, DE.oil].forEach((d, i) => gauge(b, s, 0, 0.125 - i * 0.125, 0.052, d));
}); };
const gunBlister = (y: number, w: number, z: number): ReturnType<typeof body> => body([[z, y, w * 0.6, w * 0.6, w * 0.6, 2], [z - 0.3, y, w, w, w, 2], [z - 1.1, y, w, w, w, 2], [z - 1.9, y, w * 0.3, w * 0.4, w * 0.4, 2]], 0.43);

export function buildHs129(def: AirDef): AirModel {
  const b = new AirBuilder(), [big] = def.weapons[0].muzzles as [V3];
  airframe(b);
  markings(b);
  b.outer(() => {
    tub(b, L.fuselage, 1.48, CUT.z0, 0.62, GREY, { ribs: 3 });
    hood(b);
    seat(b, [0, -0.45, 0.76], { h: 0.8, lean: -0.1 });
    controls(b, [[0, -0.385, 1.1], [0, 0.095, 1.115]], [[0.266, -0.034, 1.03], [0.265, 0.113, 1.03]]);
    b.box(c(0x3b4043), [0, 0.2, 0.2], [0.42, 0.9, 0.015]);
    b.box(c(0x141514), [0, 0.2, 1.36], [0.5, 0.14, 0.16]);
    b.box({ mat: 'dark' }, [0, 0.4, 1.66], [0.07, 0.1, 0.16], 0.015);
    b.cyl({ mat: 'glass' }, [0, 0.49, 1.64], 0.03, 0.03, 0.05, 14);
    b.box({ mat: 'steel' }, [0, 0.33, 1.66], [0.04, 0.08, 0.05]);
  });
  b.lathe({}, [[0.2, 0], [0.18, 0.02], [0.1, 0.05], [0, 0.055]], [0, 0.71, 1.02], [-Math.PI / 2, 0, 0], 16);
  b.cyl({ mat: 'steel' }, [big[0], big[1], 2.2], 0.032, 0.027, 1.6, 14);
  b.cyl({ mat: 'dark' }, [big[0], big[1], big[2] - 0.08], 0.05, 0.046, 0.2, 14);
  for (const z of [-0.12, -0.05]) b.box({ mat: 'dark' }, [0, big[1], big[2] + z], [0.13, 0.03, 0.035]);
  barrel(b, big, 0.03, 0.06, { mat: 'dark' });
  b.both((side) => {
    engine(b, def);
    def.weapons.slice(1, 3).forEach((w, i) => {
      const m = w.muzzles[0], tube = gunBlister(m[1], i ? 0.11 : 0.085, i ? 1.92 : 1.96).map((q) => ({ ...q, x: m[0] - 0.01 }));
      b.loft(tube, { seg: 6 });
      duct(b, tube, tube[tube.length - 1].z, 0.12, { shrink: 0.8, lipR: 0.008 });
      barrel(b, [m[0], m[1], m[2] + 0.06], i ? 0.016 : 0.02, 0.2, { mat: 'dark' });
    });
    pylon(b, 3.35, 0.32, -0.42, -0.02, -0.24, 0.09);
    b.store(3, side > 0 ? 0 : 1, () => store(b, 'sc50', def.weapons[3].muzzles[0]));
    for (const x of [2.9, 4.3, 5.7]) b.box({}, [x, 0.02 + (x - 2.9) * 0.07, -1.1 + (x - 2.9) * 0.12], [0.035, 0.09, 0.26], 0.012);
  });
  const post: V3 = [0, -0.42, -5.72], hub: V3 = [0, -0.86, -5.93], t = fold(sub(hub, post), [0, 0.2, 1]);
  b.own(leg(t.angle * 0.35, 0.15, 0.9, true), post, t.axis, () => {
    b.rod({ mat: 'steel' }, post, [0, -0.66, -5.78], 0.03, 0.03, 10);
    b.both(() => b.rod({ mat: 'steel' }, [0.065, -0.64, -5.78], [0.065, hub[1], hub[2]], 0.013));
    wheel(b, hub, 0.175, 0.1);
  }, 'gear');
  b.own((o, m) => { o.visible = !m.first; }, [0, 0, 0], [0, 1, 0], () => {
    b.rod({ mat: 'steel' }, [0, 0.58, -1.98], [0, 1.6, -1.95], 0.035, 0.012, 8);
    b.rod({ mat: 'dark' }, [0, 1.59, -1.95], [0, 1.7, -5.8], 0.004, 0.004, 4);
  }, 'flush');
  light(b, [7.06, 0.44, -0.1], 0xff3020, 0.028);
  light(b, [-7.06, 0.44, -0.1], 0x30e060, 0.028);
  pitot(b, [-5.7, 0.31, 0.3], 1.35);
  b.into('cockpit', () => cockpit(b, def));
  return { ...b.build(), men: [flyer({ tag: 'pilot', face: 'hale', outfit: 'luftwaffe', seen: 'outside', eye: [def.cockpit[0], def.cockpit[1] - 0.03, def.cockpit[2] - 0.04], lean: -0.1, stick: [0, 0.035, 1.115], throttle: [0.265, 0.108, 1.03], pedal: [0.185, -0.12, 1.44] })] };
}

function cockpit(b: AirBuilder, def: AirDef) {
  const eye = def.cockpit, { s, o } = facing(eye, 0.5, 0.36, 0.6), rows = [
    [DE.speed(def.vne), DE.horizon, DE.compass, DE.climb], [DE.alt, DE.turn, DE.fuel, DE.clock], [DE.rounds('MK 103', 0, 100, 20), DE.rounds('MG 151', 1, 250, 50), DE.rounds('MG 131', 2, 500, 100)],
  ];
  const dials = rows.flatMap((row, j) => row.map((d, i): [typeof d, x: number, y: number, r: number] => [d, (i - (row.length - 1) / 2) * (j === 2 ? 0.092 : 0.1), 0.074 - j * 0.094, j === 2 ? 0.038 : 0.041]));
  for (const [d, x, y, r] of dials) gauge(b, s, x, y, r, d, null);
  pane(b, [0, 0.51, 1.683], 0.079, 0.115);
  instrumentsOutside(b, eye);
  const levers = (m: VehicleState): V3 => [-0.5 + Math.min(1.1, m.throttle) * 0.85, 0, 0];
  b.cabin = {
    id: 'hs129', shape: { fuselage: L.fuselage, glass: L.hood, panel: { o, n: s(0, 0).n } }, dials: dials.map(([, x, y, r]) => ({ p: s(x, y).p, r })),
    moves: {
      stick: (m) => [-m.stick.x * 0.2, 0, m.stick.z * 0.22],
      throttle: levers,
      pedal_l: (m) => [-m.stick.y * 0.28, 0, 0],
      pedal_r: (m) => [m.stick.y * 0.28, 0, 0],
    },
  };
}
