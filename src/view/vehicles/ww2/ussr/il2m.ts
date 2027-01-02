import { flyer, holding, SEATED, sitter } from '../../../men/seats.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { IL2_LINES as L } from '../../../../content/ww2/ussr/il2m.ts';
import { body, secAt, secPoint, wing } from '../../../../content/air/lines.ts';
import { bodyBays } from '../../air/bays.ts';
import { AirBuilder, type AirModel, bodySide, finFace, mix, ringAngle, sub, wingFace, type Style } from '../../air/build.ts';
import { pane, reflector, tub } from '../../air/cockpit.ts';
import { gearLever, hands } from '../../air/moves.ts';
import { barrel, c, controls, duct, HOT, light, pitot, propeller, seat, store, wheel } from '../../air/details.ts';
import { type Dial, RU } from '../../air/dials.ts';
import { fold, leg } from '../../air/live.ts';
import { facing, gauge } from '../../air/panel.ts';

const RED: Style = { color: 0x9c2420 }, GREY = 0x5f676a, BAY = 0x8d958f;
const glass = body([
  [0.06, 0.1, 0.3, 0.6, 0.1, 2.7], [0, 0.1, 0.34, 0.66, 0.1, 2.8], [-0.07, 0.1, 0.4, 0.757, 0.1, 2.75], [-0.14, 0.1, 0.46, 0.855, 0.1, 2.65], [-0.21, 0.1, 0.505, 0.952, 0.1, 2.5], [-0.3, 0.1, 0.525, 0.962, 0.1, 2.4],
  [-0.44, 0.1, 0.53, 0.962, 0.1, 2.4], [-1.02, 0.1, 0.53, 0.945, 0.1, 2.4], [-1.1, 0.1, 0.525, 0.89, 0.1, 2.4], [-1.6, 0.1, 0.52, 0.875, 0.1, 2.5], [-2.13, 0.1, 0.5, 0.865, 0.1, 2.5], [-2.36, 0.1, 0.44, 0.8, 0.1, 2.4],
]);
const LOW = c(0x7f9fb1);
const OPEN = { z0: -2.5, z1: 0.06, s: 0.54 }, SILL = 0.31, ARCH = -0.43, D = -0.42;
const hump = body([[1.44, 0.4, 0.31, 0.225, 0.1, 3], [1, 0.4, 0.34, 0.26, 0.1, 3], [0.5, 0.38, 0.38, 0.32, 0.1, 2.9], [0.04, 0.35, 0.44, 0.375, 0.1, 2.8]]);
const spinner: [number, number][] = [[0, 0.53], [0.05, 0.53], [0.05, 0.47], [0.036, 0.47], [0.036, 0.445], [0.09, 0.42], [0.15, 0.34], [0.205, 0.24], [0.26, 0.13], [0.305, 0.03], [0.335, -0.05], [0.355, -0.12], [0.35, -0.16]];

function airframe(b: AirBuilder) {
  b.loft(L.fuselage, {
    surf: 'fuselage', cuts: [OPEN.z0, OPEN.z1], capF: { mat: 'dark' }, seg: 16,
    skip: (z, s) => z < OPEN.z1 && z > OPEN.z0 && s > OPEN.s && s < 2 - OPEN.s,
  });
  b.loft(hump, { surf: 'tunnel', seg: 9, range: [0, 2] });
  b.both(() => {
    b.wing([...wing([[0.2, -0.36, 1.19, 3.92, 0.155, 2, 0.032]]), ...L.wing], {
      surf: 'wing', step: 0.5,
      controls: [{ name: 'flap', from: 0.62, to: 3.84, hinge: 0.8, gain: -0.7 }, { name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 3.9, to: 6.86, hinge: 0.83, gain: -0.32 }],
    });
    b.wing(L.tailplane, { surf: 'tailplane', controls: [{ name: 'elevator', from: 0.42, to: 2.47, hinge: 0.59, gain: 0.38 }] });
    const pod = bodyBays(b, L.pod, [{ at: [-0.42, 0.85], over: [2.5, 3], open: -1.45, depth: 0.3 }, { at: [-0.42, 0.85], over: [3, 3.5], open: 1.45, depth: 0.3 }], BAY);
    b.loft(L.pod, { surf: 'pod', seg: 9, ...pod.skin });
    pod.close();
  });
  b.wing(L.fin, { surf: 'fin', axis: 1, step: 0.3, controls: [{ name: 'rudder', from: 0.36, to: 1.85, hinge: 0.565, gain: 0.42 }] });
}
function markings(b: AirBuilder) {
  b.both(() => b.mark(wingFace(L.wing, 5, -0.75, -1), 'star', 1.2));
  for (const s of [1, -1] as const) {
    b.mark(bodySide(L.fuselage, -4.5, -0.09, s), 'star', 0.62, { lift: 0.01 });
    b.mark(bodySide(L.fuselage, -3.55, -0.07, s), 'n24', 0.46, { lift: 0.008 });
    b.mark(bodySide(L.fuselage, -2.15, 0.2, s), 'zaRodinu', 0.19);
    b.mark(finFace(L.fin, 1, -6.75, s), 'star', 0.74);
    b.mark(bodySide(L.fuselage, 1.02, 0.34, s), 'dataRu', 0.12);
    b.mark(bodySide(L.fuselage, -0.7, 0.28, s), 'air150', 0.07);
  }
  b.both(() => b.mark(wingFace(L.wing, 1.2, -1.3, 1), 'neStan', 0.07));
}
export function buildIl2(def: AirDef): AirModel {
  const b = new AirBuilder();
  airframe(b);
  markings(b);
  duct(b, hump, 1.44, 0.3, { shrink: 0.93, lipR: 0.012 });
  propeller(b, [0, -0.01, 3.05], { r: 1.7, blades: 3, chord: 0.35, root: 0.27, twist: [52, 20], blade: 0x1b1d1c, tip: 0xc9a12c, spinner, spinStyle: RED });
  b.outer(() => {
    tub(b, L.fuselage, OPEN.z1, OPEN.z0, OPEN.s, GREY, { ribs: 5 });
    hood(b);
    seat(b, [0, -0.08, -0.25 + D], { h: 0.8, lean: -0.1 });
    controls(b, [[0, -0.105, 0.02 + D], [0, 0.39, -0.01 + D]], [[0.308, 0.276, -0.02 + D], [0.306, 0.425, -0.012 + D]]);
    b.box(c(0x4e5558), [0, 0.42, -0.65 + D], [0.58, 0.98, 0.02]);
    gunner(b);
    b.box(c(0x141514), [0, 0.5, 0.22 + D], [0.62, 0.18, 0.22]);
    reflector(b, [0, 0.82, 0.2 + D]);
  });
  b.both((side) => {
    const n = side > 0 ? 0 : 1;
    for (let i = 0; i < 6; i++) { const z = 2.28 - i * 0.18; b.tube(c(0x2b2827, HOT.soot), [[0.44, 0.13, z], [0.515, 0.135, z - 0.02], [0.565, 0.135, z - 0.08], [0.585, 0.135, z - 0.17]], 0.043, 9); }
    const v = def.weapons[0].muzzles[0], s = def.weapons[1].muzzles[0];
    b.loft(body([[1.06, v[1], 0.05, 0.05, 0.05], [1, v[1], 0.085, 0.085, 0.085], [0.8, v[1], 0.11, 0.12, 0.1], [0.5, v[1], 0.11, 0.14, 0.1], [0.1, v[1], 0.03, 0.1, 0.05]], v[0]), { seg: 7 });
    barrel(b, v, 0.024, 0.7);
    b.cyl({ mat: 'steel' }, [v[0], v[1], 1.1], 0.036, 0.036, 0.12, 12);
    barrel(b, s, 0.012, 0.25);
    b.cyl({ mat: 'dark' }, [s[0], s[1], 1], 0.04, 0.04, 0.08, 12);
    def.weapons[3].muzzles.filter((q) => q[0] > 0).forEach((m, i) => {
      b.store(3, i * 2 + n, () => store(b, 'rs132', m));
      b.box({ mat: 'steel' }, [m[0], m[1] + 0.085, m[2] - 0.1], [0.03, 0.04, 0.95]);
      for (const z of [0.18, -0.4]) b.box(LOW, [m[0], m[1] + 0.13, m[2] + z], [0.03, 0.1, 0.08]);
    });
    b.store(4, n, () => store(b, 'fab100', def.weapons[4].muzzles[0]));
    b.box(LOW, [0.92, -0.6, 0.1], [0.07, 0.14, 0.5]);
    
    const X = L.pod[0].x, top: V3 = [X, -0.5, 0.8], axle: V3 = [X, 0.444 - def.gearHeight, 0.75], f = fold(sub(axle, top), [0, -0.14, -1]);
    b.own(leg(f.angle, 0.15, 0.9, true), top, f.axis, () => {
      const strut = c(0x8f9698), chrome = c(0xdfe2e3, 0.5);
      for (const q of [1, -1]) {
        const x = X + q * 0.215, mid: V3 = [x, -1.2, 0.77];
        b.rod(strut, [x, -0.5, 0.8], mid, 0.05, 0.05, 12);
        b.rod(chrome, mid, [x, axle[1], axle[2]], 0.034, 0.034, 12);
        b.sphere(strut, [x, axle[1], axle[2]], 0.055, [1, 1, 1], 10);
      }
      for (const q of [1, -1]) b.rod(strut, [X + q * 0.2, -1.12, 0.775], [X - q * 0.2, -0.78, 0.785], 0.018);
      b.rod({ mat: 'steel' }, [X - 0.215, axle[1], axle[2]], [X + 0.215, axle[1], axle[2]], 0.03);
      wheel(b, axle, 0.444, 0.28);
    }, 'gear');
  });
  const oil = body([[0.56, -0.8, 0.45, 0.16, 0.16, 12], [0, -0.8, 0.45, 0.16, 0.17, 12], [-0.28, -0.8, 0.45, 0.16, 0.14, 12]]);
  b.loft(oil, { ...LOW, mat: 'decal', seg: 10 });
  duct(b, oil, 0.56, 0.3, { shrink: 0.95, lipR: 0.01, lip: LOW });
  duct(b, oil, -0.28, 0.2, { front: false, shrink: 0.95, lipR: 0.01, lip: LOW });
  for (const y of [-0.75, -0.85]) b.box(LOW, [0, y, 0.5], [0.86, 0.012, 0.09]);
  for (const x of [-0.44, 0.44]) b.slab([[x, -0.62, 0.55], [x, -0.62, 0.78], [x, -0.96, 0.55]], 0.014, LOW);
  b.cyl(c(0x6f6a62, HOT.metal), [-0.76, -0.35, 1.36], 0.112, 0.112, 0.36, 24);
  for (let i = 0; i < 9; i++) b.cyl(c(0x5d5247, HOT.metal), [-0.76, -0.35, 1.2 + i * 0.04], 0.116, 0.116, 0.014, 24);
  const drum = body([[1.68, -0.35, 0.05, 0.05, 0.05], [1.655, -0.35, 0.085, 0.085, 0.085], [1.6, -0.35, 0.115, 0.115, 0.115], [1.52, -0.35, 0.122, 0.122, 0.122]], -0.76), root = body([[1.18, -0.35, 0.123, 0.123, 0.123], [1.13, -0.35, 0.15, 0.15, 0.15], [1.05, -0.37, 0.165, 0.165, 0.18], [0.85, -0.4, 0.13, 0.1, 0.17], [0.65, -0.42, 0.05, 0.05, 0.1]], -0.76);
  b.loft(drum, { seg: 8, capF: {}, capR: {} });
  b.loft(root, { seg: 8, capF: {} });
  for (const q of [1, -1]) b.sphere({ mat: 'dark' }, [-0.76 + q * 0.036, -0.35, 1.673], 0.036, [0.72, 1.5, 0.5], 10);
  b.both(() => b.rod({ mat: 'steel' }, [0.07, -0.22, -7.3], [0.075, -0.38, -7.62], 0.02));
  b.rod({ mat: 'steel' }, [0, -0.1, -7.38], [0, -0.3, -7.4], 0.03, 0.03, 10);
  b.box({ mat: 'steel' }, [0, -0.24, -7.32], [0.17, 0.06, 0.1]);
  wheel(b, [0, -0.38, -7.62], 0.205, 0.12);
  light(b, [7.25, -0.05, -0.5], 0xff3020);
  light(b, [-7.25, -0.05, -0.5], 0x30e060);
  pitot(b, [-5.62, -0.16, 0.2], 1.1, 0.014);
  b.rod({ mat: 'steel' }, [0, 0.95, -1.57], [0, 1.9, -1.6], 0.026, 0.014);
  b.rod({ mat: 'dark' }, [0, 1.88, -1.6], [0, 1.84, -6.7], 0.004, 0.004, 4);
  b.rod({ mat: 'steel' }, [0, 0.66, 0.77], [0, 0.92, 0.77], 0.007, 0.005);
  b.into('cockpit', () => cockpit(b, def));
  return { ...b.build(), men: [REAR, flyer({ tag: 'pilot', face: 'hale', outfit: 'soviet', seen: 'outside', eye: [def.cockpit[0], def.cockpit[1] - 0.03, def.cockpit[2] - 0.04], lean: -0.1, stick: [0, 0.335, -0.01 + D], throttle: [0.306, 0.42, -0.012 + D], pedal: [0.14, -0.05, 0.4 + D] })] };
}
const REAR = sitter({ tag: 'rear_gunner', face: 'veit', outfit: 'soviet', seen: 'outside', yaw: Math.PI, eye: [0, 0.78, -1.85], lean: 0.05, ...holding(0.5, 0.36, 0.07), feet: SEATED });
function hood(b: AirBuilder) {
  const top: [number, number] = [SILL, 2 - SILL], rest: [number, number] = [0.5, 1.5];
  const bow = (z: number, width: number, range = top) => { b.bow(glass, z, width, { range, depth: 0.03, seg: 20 }); };
  b.loft(glass, { mat: 'clear', range: top, step: 0.14, seg: 16, z0: -2.13, z1: ARCH, cuts: [-1.6, -1.08, -0.95], sCuts: [0.66, 1.34], skip: (z, s) => (z > -1.08 && z < -0.95) || (z > -1.6 && z < -1.08 && s > 0.66 && s < 1.34) });
  b.loft(glass, { mat: 'clear', range: rest, step: 0.12, seg: 16, z1: -2.13 });
  b.loft(glass, { range: top, z0: -1.1, z1: -0.94, offset: 0.012, seg: 16, step: 0.05 });
  b.loft(glass, { range: [0.64, 1.36], z0: -1.62, z1: -1.06, offset: 0.006, seg: 16 });
  bow(ARCH, 0.06); bow(-0.935, 0.03); bow(-1.105, 0.03); bow(-1.6, 0.06); bow(-2.13, 0.05); bow(-2.345, 0.03, rest);
  for (const k of [0, 1]) {
    const rail = (s: number, z0: number, z1: number, width: number) => { b.rail(glass, k ? 2 - s : s, z0, z1, width, { depth: 0.03, step: 0.06 }); };
    rail(SILL, -2.13, ARCH, 0.06); rail(0.66, -2.13, ARCH, 0.045); rail(0.36, -2.13, -1.1, 0.05); rail(0.5, -2.36, -2.13, 0.03);
  }
  b.rail(glass, 1, -0.95, ARCH, 0.05, { depth: 0.03 });
  const both = (q: V3[], st: Style) => { for (const up of [1, -1]) b.poly(q, [q[0][0], up * 9, q[0][2]], st); };
  const quilt = (u: V3[], v: V3[], st: Style) => { for (let i = 1; i < u.length; i++) both([u[i - 1], u[i], v[i], v[i - 1]], st); };
  b.both(() => { quilt(run(-2.13, ARCH, (z) => at(L.fuselage, z, OPEN.s)), run(-2.13, ARCH, (z) => at(glass, z, SILL)), {}); });
  windscreen(b, both, quilt);
}
const at = (q: typeof glass, z: number, s: number): V3 => { const r = secAt(q, z); return secPoint(r, ringAngle(r, s)); };
const run = (a: number, z: number, f: (z: number) => V3, n = 14) => Array.from({ length: n + 1 }, (_, i) => f(a + ((z - a) * i) / n));
const along = (p: V3[], n: number) => Array.from({ length: n + 1 }, (_, i): V3 => { const t = (i / n) * (p.length - 1), k = Math.min(p.length - 2, Math.floor(t)); return mix(p[k], p[k + 1], t - k); });
function windscreen(b: AirBuilder, both: (q: V3[], st: Style) => void, quilt: (u: V3[], v: V3[], st: Style) => void) {
  const N = 12, foot: V3 = [0.2, 0.708, 0.05], peak: V3 = [0.2, 1.045, -0.2], clear: Style = { mat: 'clear' }, roof = [0.8, 0.86, 0.93, 1].map((s) => at(glass, ARCH, s));
  const side = [0.4, 0.5, 0.6, 0.7, 0.8].map((s) => at(glass, ARCH, s)), low = along([foot, [0.33, 0.68, -0.06], [0.435, 0.635, -0.22], side[0]], N), high = along([peak, side[4]], N);
  const edge = along([foot, at(L.fuselage, OPEN.z1, 0.68), at(L.fuselage, OPEN.z1, OPEN.s), at(L.fuselage, -0.18, OPEN.s), at(L.fuselage, ARCH, OPEN.s)], N);
  const bar = (p: V3[], r: number) => { b.tube({}, p, r, 6, 3); };
  both([foot, peak, [-0.2, peak[1], peak[2]], [-0.2, foot[1], foot[2]]], clear);
  b.both(() => {
    let last = low;
    for (let k = 1; k <= 4; k++) {
      const next = low.map((p, i): V3 => { const q = mix(p, high[i], k / 4), e = mix(side[0], side[4], k / 4), bulge = sub(side[k], e), w = (i / N) ** 2; return [q[0] + bulge[0] * w, q[1] + bulge[1] * w, q[2]]; });
      quilt(last, next, clear);
      last = next;
    }
    quilt(edge, low, {});
    quilt(roof, along([peak, [0, peak[1] + 0.008, peak[2]]], 3), {});
    bar(along([foot, peak], 3), 0.021); bar([low[5], mix(high[3], high[4], 0.5)], 0.013); bar(low, 0.015); bar(high, 0.016);
  });
  for (const p of [foot, peak]) bar([p, [-p[0], p[1], p[2]]], 0.019);
  for (const q of [1, -1]) b.box({ mat: 'steel' }, [q * 0.49, 0.47, -1.35], [0.02, 0.03, 0.5]);
}
function gunner(b: AirBuilder) {
  b.box({ mat: 'dark' }, [0, 0.64, -2.34], [0.11, 0.13, 0.55]);
  b.rod({ mat: 'steel' }, [0, 0.66, -2.55], [0, 0.66, -3.2], 0.02, 0.016, 10);
  b.rod({ mat: 'dark' }, [0, 0.66, -2.55], [0, 0.66, -2.85], 0.032, 0.03, 10);
  b.box({ mat: 'steel' }, [0.13, 0.56, -2.24], [0.14, 0.2, 0.26]);
  b.rod({ mat: 'steel' }, [0, 0.25, -2.36], [0, 0.6, -2.36], 0.025);
  b.rod({ mat: 'steel' }, [-0.44, 0.47, -2.36], [0.44, 0.47, -2.36], 0.018);
}
function cockpit(b: AirBuilder, def: AirDef) {
  const panel = facing(def.cockpit, 0.58, 0.4, 0.6), dials: [Dial, x: number, y: number, r: number][] = [
    [RU.speed(def.vne), -0.104, 0.114, 0.041], [RU.turn, 0, 0.114, 0.041], [RU.climb, 0.104, 0.114, 0.041],
    [RU.compass, -0.104, 0.01, 0.041], [RU.alt, 0, 0.01, 0.041], [RU.horizon, 0.106, 0.01, 0.044],
    [RU.rpm, -0.228, 0.068, 0.036], [RU.clock, -0.29, -0.016, 0.034], [RU.boost, -0.205, -0.016, 0.036],
    [RU.fuel(730, 200), -0.3, -0.105, 0.032], [RU.oilTemp, -0.217, -0.105, 0.032], [RU.oil, -0.134, -0.105, 0.032], [RU.coolant, -0.051, -0.105, 0.032], [RU.air, 0.268, 0.025, 0.03],
  ];
  for (const [d, x, y, r] of dials) gauge(b, panel.s, x, y, r, d, null);
  pane(b, [0, 0.865, 0.29 + D], 0.092, 0.105);
  b.cabin = {
    id: 'il2m', shape: { fuselage: L.fuselage, glass, panel: { o: panel.o, n: panel.s(0, 0).n } }, dials: dials.map(([, x, y, r]) => ({ p: panel.s(x, y).p, r })),
    moves: { ...hands(0.18, 0.2, [-0.55, 0.95], -0.3), gear: gearLever(-0.5, 1.05) },
  };
}
