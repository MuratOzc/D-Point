import { CROUCHED, flyer, holding, SEATED, sitter } from '../../../men/seats.ts';
import type { Seat } from '../../../men/man.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { HE177_LINES as L } from '../../../../content/ww2/germany/he177.ts';
import { body, secAt } from '../../../../content/air/lines.ts';
import { type Bay, bodyBays, wingBays } from '../../air/bays.ts';
import { AirBuilder, type AirModel, bodySide, finFace, roundTip, sub, wingFace } from '../../air/build.ts';
import { tub } from '../../air/cockpit.ts';
import { hands, wheel as yokeWheel } from '../../air/moves.ts';
import { barrel, c, controls, duct, gearLeg, HOT, light, pitot, propeller, seat, store, wheel } from '../../air/details.ts';
import { DE } from '../../air/dials.ts';
import { fold, leg, racked } from '../../air/live.ts';
import { facing, gauge } from '../../air/panel.ts';

const GREY = 0x43494b, BAY = 0x7d857d, BLACK = 0x1d211f, FRAME = 7.03, X = 3.65;
const HOLDS: [number, number][] = [[1.25, 3.85], [-3.3, -0.7]];
const PANES: [z0: number, z1: number, s0: number, s1: number][] = [[6.12, 6.46, 0.34, 0.54], [6.54, 6.88, 0.34, 0.54], [6.12, 6.46, 0.6, 0.86], [6.54, 6.88, 0.6, 0.86]];
const pane = (z: number, s: number) => { const q = Math.min(s, 2 - s); return s < 2 && PANES.some(([a, b, d, e]) => z > a && z < b && q > d && q < e); };
const CUTS = { cuts: PANES.flatMap(([a, b]) => [a, b]), sCuts: [0.34, 0.54, 0.6, 0.86].flatMap((s) => [s, 2 - s]) };
const TAIL_HOOD = body([[-12.7, 0.26, 0.38, 0.24, 0.2, 2.4], [-12.95, 0.24, 0.37, 0.33, 0.2, 2.4], [-13.4, 0.18, 0.33, 0.32, 0.2, 2.3], [-13.78, 0.13, 0.28, 0.2, 0.18, 2.2]]);
const solidNose = (z: number, s: number) => z < 7.36 && s > 2.5 && s < 3.5;
const spinner: [number, number][] = [[0, 0.86], [0.09, 0.82], [0.18, 0.7], [0.27, 0.5], [0.33, 0.25], [0.36, 0], [0.355, -0.04]];

function airframe(b: AirBuilder): void {
  const holds = bodyBays(b, L.fuselage, HOLDS.flatMap((at) => [{ at, over: [2.6, 3], open: -1.4, depth: 0.85, bombs: true }, { at, over: [3, 3.4], open: 1.4, depth: 0.85, bombs: true }] as Bay[]), BAY);
  b.loft(L.fuselage, { surf: 'fuselage', z1: 5.6, seg: 12, step: 0.75, ...holds.skin, cuts: [-13.7, -12.75, ...holds.skin.cuts!], capR: {}, skip: (z, s) => z < -12.75 && z > -13.7 && s > 0.58 && s < 1.42 });
  holds.close();
  b.loft(L.fuselage, { surf: 'fuselage', z0: 5.6, z1: FRAME, seg: 15, step: 0.35, ...CUTS, skip: pane });
  b.loft(L.fuselage, { surf: 'fuselage', z0: FRAME, z1: 7.36, seg: 14, skip: (z, s) => !solidNose(z, s) });
  b.both(() => {
    const main = wingBays(b, L.wing, [{ at: [1.05, 2.55], over: [0.08, 0.42], open: -1.45, depth: 0.26 }, { at: [4.95, 6.4], over: [0.08, 0.42], open: 1.45, depth: 0.22 }], BAY);
    b.wing(roundTip(L.wing, 2, 0.4, 0.65), {
      surf: 'wing', step: 1.9, seg: 11, ...main.skin,
      controls: [{ name: 'flap', from: 1.05, to: 9.9, hinge: 0.77, gain: -0.6 }, { name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 10, to: 14.9, hinge: 0.78, gain: -0.3 }],
    });
    main.close();
    b.wing(roundTip(L.tailplane, 1, 0.5, 0.6), { surf: 'tailplane', step: 1.2, seg: 9, controls: [{ name: 'elevator', from: 0.6, to: 4.3, hinge: 0.62, gain: 0.35 }] });
    b.loft(L.nacelle, { surf: 'nacelle', seg: 11, step: 0.5, cuts: [2.62] });
  });
  b.wing(roundTip(L.fin, 2, 0.55, 0.6), { surf: 'fin', axis: 1, step: 0.6, seg: 13, controls: [{ name: 'rudder', from: 0.95, to: 3.06, hinge: 0.5, gain: 0.38 }] });
}
function noseFrames(b: AirBuilder) {
  const depth = 0.03;
  for (const [z, w] of [[FRAME + 0.03, 0.08], [7.36, 0.045], [7.6, 0.04]] as const) b.bow(L.fuselage, z, w, { range: z < 7.2 ? [-0.52, 2.52] : [0, 4], depth, seg: 12 });
  for (let i = 0; i < 12; i++) { const s = i / 3; b.rail(L.fuselage, s, s > 2.4 && s < 3.6 ? 7.36 : FRAME, i % 3 === 0 ? 7.74 : 7.6, 0.036, { depth, step: 0.09 }); }
  for (const [x, y] of [[0.25, 0], [0, 0.25]] as const) b.tube({}, [[-x, 0.17 - y, 7.745], [-x / 2, 0.17 - y / 2, 7.785], [0, 0.17, 7.805], [x / 2, 0.17 + y / 2, 7.785], [x, 0.17 + y, 7.745]], 0.018, 6, 6);
}
const noseFloor = (b: AirBuilder) => { b.poly([[0.8, -0.5, 6.1], [-0.8, -0.5, 6.1], [-0.7, -0.5, 6.7], [-0.52, -0.5, FRAME], [-0.1, -0.5, 7.37], [0.1, -0.5, 7.37], [0.52, -0.5, FRAME], [0.7, -0.5, 6.7]], [0, 1, 6.7], c(0x2b3032)); };
function engine(b: AirBuilder, side: 1 | -1) {
  const n = L.nacelle, y = 0.16;
  duct(b, n, 3.03, 0.4, { shrink: 0.9, lipR: 0.04 });
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; b.rod(c(0x3a3f3f), [X + Math.cos(a) * 0.36, y + Math.sin(a) * 0.36, 2.8], [X + Math.cos(a) * 0.5, y + Math.sin(a) * 0.5, 2.78], 0.016, 0.016, 5); }
  propeller(b, [X, y, 3.16], { r: 2.26, blades: 4, chord: 0.42, root: 0.24, twist: [56, 22], blade: 0x20261f, tip: 0x20261f, spinner, spinStyle: { color: BLACK }, dir: side });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, w = Math.PI / 17, at = (q: number, r: number, z: number): V3 => [X + Math.cos(q) * r, y + Math.sin(q) * r, z];
    b.slab([at(a - w, 0.672, 2.12), at(a + w, 0.672, 2.12), at(a + w, 0.725, 1.88), at(a - w, 0.725, 1.88)], 0.012);
  }
  for (const [e, up] of [[1, 0.1], [-1, 0.1], [1, -0.32], [-1, -0.32]] as const) for (let i = 0; i < 6; i++) {
    const r = up > 0 ? 0.665 : 0.61, z = 1.84 - i * 0.13;
    b.tube(c(0x4a3a30, HOT.soot), [[X + e * (r - 0.06), y + up, z], [X + e * (r + 0.04), y + up, z - 0.03], [X + e * (r + 0.075), y + up, z - 0.12]], 0.036, 6, 2);
  }
  const chin = body([[2.42, -0.52, 0.24, 0.05, 0.16, 3], [2.1, -0.52, 0.27, 0.05, 0.22, 3], [1.2, -0.55, 0.22, 0.05, 0.18, 3], [0.6, -0.52, 0.1, 0.03, 0.06, 2.5]], X);
  b.loft(chin, { seg: 6 });
  duct(b, chin, 2.42, 0.3, { shrink: 0.88, lipR: 0.02 });
  const oil = body([[1.24, -0.06, 0.34, 0.08, 0.16, 4], [0.9, -0.08, 0.36, 0.06, 0.2, 4], [0.2, -0.1, 0.3, 0.05, 0.1, 3]], 6.75);
  b.loft(oil, { seg: 6, capR: { mat: 'dark' } });
  duct(b, oil, 1.24, 0.25, { shrink: 0.88, lipR: 0.02 });
}
function dorsal(b: AirBuilder, p: V3, w: number, h: number, guns: readonly number[], glazed: boolean): void {
  const [x, y, z] = p, prof: [number, number][] = [[w * 1.12, -0.05], [w * 1.06, 0.03], [w, h * 0.45], [w * 0.8, h * 0.8], [w * 0.4, h * 0.97], [0, h]];
  b.lathe(glazed ? c(0x10191c, 0) : {}, prof, [x, y, z], [-Math.PI / 2, 0, 0], 24);
  if (glazed) {
    b.lathe({}, prof.slice(0, 3).map(([r, q]) => [r * 1.02, q] as [number, number]), [x, y, z], [-Math.PI / 2, 0, 0], 24);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI; b.tube({}, Array.from({ length: 9 }, (_, k): V3 => { const q = (k / 8) * Math.PI; return [x + Math.cos(q) * Math.cos(a) * w, y + Math.sin(q) ** 0.8 * h * 1.01, z + Math.cos(q) * Math.sin(a) * w]; }), 0.014, 5, 1); }
  }
  for (const g of guns) {
    b.box({ mat: 'dark' }, [x + g, y + h * 0.5, z - w * 0.85], [0.08, 0.13, 0.24]);
    b.rod({ mat: 'steel' }, [x + g, y + h * 0.5, z - w * 0.9], [x + g, y + h * 0.55, z - w - 0.75], 0.022, 0.018, 9);
  }
}
function markings(b: AirBuilder) {
  b.both(() => {
    b.mark(wingFace(L.wing, 12.4, -0.45, 1), 'crossWhite', 1.35, { lift: 0.01 });
    b.mark(wingFace(L.wing, 11.6, -0.4, -1), 'cross', 1.5, { lift: 0.01 });
  });
  for (const s of [1, -1] as const) {
    b.mark(bodySide(L.fuselage, -6.35, -0.1, s), 'cross', 1.2, { lift: 0.008 });
    b.mark(bodySide(L.fuselage, -5.05, -0.1, s), 'hl', 0.78, { lift: 0.008 });
    b.mark(bodySide(L.fuselage, -7.75, -0.08, s), 'p', 0.78, { lift: 0.008 });
    b.mark(finFace(L.fin, 2.2, -11.35, s), 'n09', 0.34, { lift: 0.008 });
    b.mark(bodySide(L.fuselage, 5.2, -0.5, s), 'handHoch', 0.07);
  }
}
const at = (z: number, up: 1 | -1): V3 => { const s = secAt(L.fuselage, z); return [0, up > 0 ? s.y + s.t : s.y - s.b, z]; };

export function buildHe177(def: AirDef): AirModel {
  const b = new AirBuilder(), [bola, nose] = def.weapons.map((w) => w.muzzles[0]) as [V3, V3];
  airframe(b);
  markings(b);
  b.outer(() => {
    b.loft(L.fuselage, { z0: FRAME, mat: 'clear', seg: 10, step: 0.12, skip: solidNose });
    b.loft(L.fuselage, { z0: 5.6, z1: FRAME, mat: 'clear', seg: 15, step: 0.35, ...CUTS, skip: (z, s) => !pane(z, s) });
    noseFrames(b);
    b.loft(L.fuselage, { z0: 5.3, z1: FRAME, mat: 'decal', color: GREY, inside: true, offset: -0.05, seg: 15, step: 0.35, ...CUTS, skip: pane });
    tub(b, L.fuselage, 6.1, 5.3, 0.06, GREY, { floor: -0.5, ribs: 3, bulkF: false });
    noseFloor(b);
    seat(b, [0.42, -0.42, 6.32], { h: 0.9 });
    controls(b, [[0.42, -0.45, 6.82], [0.42, 0.08, 6.84]]);
    b.box(c(0x151616), [0.42, 0.13, 6.83], [0.32, 0.035, 0.035], 0.01);
    b.box(c(0x24282a), [0.42, 0.02, 7.1], [0.5, 0.3, 0.05], [-0.35, 0, 0]);
    b.box(c(0x2b2f2c), [-0.25, -0.25, 7.25], [0.2, 0.3, 0.24]);
  });
  b.cyl({ mat: 'steel' }, [nose[0], nose[1], nose[2] - 0.35], 0.014, 0.012, 0.7, 9);
  b.sphere(c(0x2a2d2e), [nose[0], nose[1], 7.52], 0.07, [1, 1, 1], 10);
  b.cyl({ mat: 'steel' }, [bola[0], bola[1], 7.05], 0.024, 0.02, 1, 10);
  barrel(b, bola, 0.022, 0.12, { mat: 'dark' });
  const rim = c(0x8a9a9d);
  b.loft(L.fuselage, { z0: 6.92, z1: 7.2, mat: 'glass', offset: 0.008, range: [2.7, 3.3], seg: 24, step: 0.07 });
  for (const z of [6.92, 7.2]) b.bow(L.fuselage, z, 0.035, { ...rim, range: [2.68, 3.32], out: 0.02, depth: 0.025, seg: 24 });
  for (const s of [2.7, 2.9, 3.1, 3.3]) b.rail(L.fuselage, s, 6.92, 7.2, s === 2.7 || s === 3.3 ? 0.035 : 0.022, { ...rim, out: 0.019, depth: 0.022, step: 0.07 });
  b.sphere(c(0x2a2d2e), [bola[0], bola[1], 6.82], 0.085, [1, 1, 1], 14);
  b.both((side) => {
    engine(b, side);
    const r = 0.57, y = r - def.gearHeight;
    for (const [q, foot] of [[1, 4.27], [-1, 3.03]] as const) {
      const top: V3 = [X + q * 0.2, -0.12, 0.72], axle: V3 = [foot, y, 1.1], f = fold(sub(axle, top), [q, 0.07, -0.18]);
      b.own(leg(f.angle), top, f.axis, () => { gearLeg(b, top, axle, r, 0.38, { inset: 0.34 * q, dia: 0.09, color: 0x7f8783 }); b.rod(c(0x7f8783), [X + q * 0.2, -0.2, 0.1], [X + q * 0.38, -1.15, 0.88], 0.045); }, 'gear');
    }
  });
  b.own(racked(2), [0, 0, 0], [0, 1, 0], () => b.both(() => { for (const [z0, z1] of HOLDS) for (const y of [-0.38, -0.84]) store(b, 'sc500', [0.34, y, (z0 + z1) / 2]); }));
  const post: V3 = [0, -0.5, -11.15], hub: V3 = [0, -1.03, -11.33], t = fold(sub(hub, post), [0, 0.25, 1]);
  b.own(leg(t.angle), post, t.axis, () => { b.rod({ mat: 'steel' }, post, [0, -0.72, -11.2], 0.06, 0.06, 10); b.both(() => b.rod({ mat: 'steel' }, [0.12, -0.66, -11.2], [0.12, hub[1], hub[2]], 0.026)); wheel(b, hub, 0.33, 0.18); }, 'gear');
  b.outer(() => {
    const top = at(5.3, 1);
    b.sphere({ mat: 'clear' }, [0.1, top[1] - 0.02, 5.3], 0.34, [1, 0.85, 1.1], 18);
    dorsal(b, at(1.9, 1), 0.4, 0.26, [0.09, -0.09], false);
    dorsal(b, at(-4.2, 1), 0.42, 0.34, [0], true);
    const low = at(4.5, -1);
    b.box({ mat: 'dark' }, [0, low[1] + 0.1, 4.32], [0.34, 0.2, 0.05], [0.5, 0, 0]);
    b.rod({ mat: 'steel' }, [0, low[1] + 0.08, 4.35], [0, low[1] - 0.2, 3.72], 0.02, 0.017, 9);
    tub(b, L.fuselage, -12.75, -13.7, 0.58, GREY, { floor: -0.12, ribs: 0 });
    b.loft(TAIL_HOOD, { mat: 'clear', range: [0, 2], seg: 9, capR: { mat: 'glass' } });
    for (const z of [-12.72, -13.1, -13.45, -13.76]) b.bow(TAIL_HOOD, z, 0.035, { seg: 8 });
    b.sphere({}, [0, -0.03, -14.3], 0.25, [1, 1, 0.7], 14);
    b.rod({ mat: 'dark' }, [0, -0.02, -14.35], [0, -0.02, -14.7], 0.045, 0.038, 10);
    b.rod({ mat: 'steel' }, [0, -0.02, -14.6], [0, -0.02, -15.25], 0.022, 0.018, 9);
  });
  light(b, [15.6, 0.95, 0], 0xff3020, 0.05);
  light(b, [-15.6, 0.95, 0], 0x30e060, 0.05);
  pitot(b, [-12.8, 0.72, 0.6], 1.9, 0.018);
  b.rod({ mat: 'steel' }, [0, 0.86, -1.95], [0, 1.96, -1.95], 0.045, 0.02);
  b.rod({ mat: 'dark' }, [0, 1.95, -1.95], [0, 3.4, -11.3], 0.006, 0.006, 4);
  b.rod({ mat: 'dark' }, [0, 1.92, -1.95], [0, 0.95, -0.6], 0.012, 0.012, 5);
  b.into('cockpit', () => cockpit(b, def));
  return { ...b.build(), men: MEN };
}

const AIMER = { tag: 'bombardier', face: 'veit', outfit: 'luftwaffe', eye: [-0.42, 0.33, 6.72], lean: 0.05, ...holding(0.2, 0.42), feet: SEATED } as const;
const MEN: readonly Seat[] = [
  flyer({ tag: 'pilot', face: 'hale', outfit: 'luftwaffe', seen: 'outside', eye: [0.42, 0.53, 6.46], stick: [0.42, 0.14, 6.82], grip: 'wheel', pedal: [0.55, -0.18, 7] }),
  sitter({ ...AIMER, seen: 'inside' }), sitter({ ...AIMER, seen: 'outside' }),
  sitter({ tag: 'forward_turret_gunner', face: 'brandt', outfit: 'luftwaffe', seen: 'outside', eye: [0.1, 1.1, 5.28], lean: 0.05, ...holding(0.45, 0.32), feet: CROUCHED }),
  sitter({ tag: 'tail_gunner', face: 'hale', outfit: 'luftwaffe', seen: 'outside', yaw: Math.PI, eye: [0, 0.33, -13.2], lean: 0.1, ...holding(0.3, 0.4), feet: CROUCHED }),
];
function cockpit(b: AirBuilder, def: AirDef) {
  const { s, o } = facing(def.cockpit, 0.6, 0.5, 0.6);
  const rows = [[DE.alt, DE.speed(def.vne), DE.horizon, DE.climb], [DE.turn, DE.compass, DE.clock, DE.boost, DE.rpm], [DE.fuel, DE.coolant, DE.oil, DE.rounds('MG 151', 0, 300, 50), DE.rounds('SC 500', 2, 10, 2)]];
  const dials = rows.flatMap((row, j) => row.map((d, i): [typeof d, x: number, y: number, r: number] => [d, (i - (row.length - 1) / 2) * 0.112, 0.096 - j * 0.11, 0.046]));
  for (const [d, x, y, r] of dials) gauge(b, s, x, y, r, d, null);
  b.cabin = {
    id: 'he177', shape: { fuselage: L.fuselage, glass: L.fuselage, panel: { o, n: s(0, 0).n } }, dials: dials.map(([, x, y, r]) => ({ p: s(x, y).p, r })), reach: 1.6, rides: { wheel: 'stick' },
    moves: { ...hands(0.13, 0, [-0.5, 0.85], 0.28), wheel: yokeWheel(0.6) },
  };
}
