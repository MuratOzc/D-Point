import { flyer, holding, SEATED, sitter } from '../../../men/seats.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { IL2_LINES as L } from '../../../../content/ww2/ussr/il2m.ts';
import { body, wing } from '../../../../content/air/lines.ts';
import { bodyBays } from '../../air/bays.ts';
import { AirBuilder, type AirModel, bodySide, finFace, roundTip, sub, wingFace, type Style } from '../../air/build.ts';
import { pane, reflector, tub } from '../../air/cockpit.ts';
import { gearLever, hands } from '../../air/moves.ts';
import { barrel, c, controls, canopy, type CanopySpec, duct, HOT, light, pitot, propeller, seat, store, wheel } from '../../air/details.ts';
import { type Dial, RU } from '../../air/dials.ts';
import { fold, leg } from '../../air/live.ts';
import { facing, gauge } from '../../air/panel.ts';

const RED: Style = { color: 0x9c2420 }, GREY = 0x5f676a, BAY = 0x8d958f;
const glass = body([[0.82, 0.4, 0.28, 0.2, 0.1], [0.55, 0.4, 0.33, 0.4, 0.1, 2.6], [0.28, 0.4, 0.36, 0.63, 0.1, 2.9], [-0.1, 0.4, 0.375, 0.68, 0.1, 2.9], [-0.65, 0.4, 0.375, 0.67, 0.1, 2.8], [-1.1, 0.4, 0.37, 0.62, 0.1, 2.6], [-1.5, 0.4, 0.365, 0.58, 0.1, 2.5]]);
const FRAMES: CanopySpec = { bows: [[0.26, 0.055, -0.02], [-0.66, 0.06], [-1.47, 0.05], [0.77, 0.045]], rails: [[0.6, 0.04, 0.26, 0.78], [1, 0.035, -1.47, 0.2]], sill: 0.07 };
const tunnel = body([[2.62, 0.5, 0.26, 0.14, 0.12, 3.2, 3], [2.3, 0.5, 0.29, 0.18, 0.12, 3, 3], [1.6, 0.52, 0.27, 0.14, 0.1, 2.8, 3], [0.95, 0.54, 0.2, 0.06, 0.1, 2.6, 3]]);
const spinner: [number, number][] = [[0, 0.54], [0.06, 0.525], [0.15, 0.45], [0.25, 0.3], [0.32, 0.12], [0.34, 0], [0.336, -0.05]];

function airframe(b: AirBuilder) {
  b.loft(L.fuselage, {
    surf: 'fuselage', cuts: [0.52, -1.9, 3.0], capF: { mat: 'dark' }, seg: 13,
    skip: (z, s) => z < 0.52 && z > -1.9 && s > 0.54 && s < 1.46,
  });
  b.loft(tunnel, { surf: 'tunnel', seg: 8 });
  b.both(() => {
    b.wing([...wing([[0, -0.52, 1.1, 3.6, 0.19, 1], [0.56, -0.52, 1.09, 3.32, 0.16, 1]]), ...roundTip(L.wing, 2, 0.42, 0.75).slice(1)], {
      surf: 'wing',
      controls: [{ name: 'flap', from: 0.75, to: 4.5, hinge: 0.8, gain: -0.7 }, { name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 4.6, to: 6.75, hinge: 0.76, gain: -0.32 }],
    });
    b.wing(roundTip(L.tailplane, 1, 0.55, 0.75), { surf: 'tailplane', controls: [{ name: 'elevator', from: 0.14, to: 2.02, hinge: 0.62, gain: 0.38 }] });
    const pod = bodyBays(b, L.pod, [{ at: [-0.95, 1.28], over: [2.5, 3], open: -1.45, depth: 0.3 }, { at: [-0.95, 1.28], over: [3, 3.5], open: 1.45, depth: 0.3 }], BAY);
    b.loft(L.pod, { surf: 'pod', seg: 9, ...pod.skin });
    pod.close();
  });
  b.wing(roundTip(L.fin, 2, 0.6, 0.7), { surf: 'fin', axis: 1, controls: [{ name: 'rudder', from: 0.34, to: 1.28, hinge: 0.55, gain: 0.42 }] });
}
function markings(b: AirBuilder) {
  b.both(() => b.mark(wingFace(L.wing, 5, -0.85, -1), 'star', 1.2));
  for (const s of [1, -1] as const) {
    b.mark(bodySide(L.fuselage, -4.35, 0.14, s), 'star', 0.7);
    b.mark(bodySide(L.fuselage, -3.4, 0.1, s), 'n24', 0.5);
    b.mark(bodySide(L.fuselage, -2.3, 0.18, s), 'zaRodinu', 0.19);
    b.mark(finFace(L.fin, 1.02, -6.6, s), 'star', 0.62);
    b.mark(bodySide(L.fuselage, 0.9, -0.3, s), 'dataRu', 0.13);
    b.mark(bodySide(L.fuselage, -0.9, -0.3, s), 'air150', 0.07);
  }
  b.both(() => b.mark(wingFace(L.wing, 1.2, -1.3, 1), 'neStan', 0.07));
}
export function buildIl2(def: AirDef): AirModel {
  const b = new AirBuilder();
  airframe(b);
  markings(b);
  duct(b, tunnel, 2.62, 0.5, { shrink: 0.88, lipR: 0.025 });
  propeller(b, [0, 0, 3.24], { r: 1.7, blades: 3, chord: 0.36, root: 0.27, twist: [52, 20], blade: 0x1b1d1c, tip: 0xc9a12c, spinner, spinStyle: RED });
  b.outer(() => {
    tub(b, L.fuselage, 0.5, -1.9, 0.54, GREY, { ribs: 4 });
    canopy(b, glass, FRAMES);
    seat(b, [0, -0.08, -0.25], { h: 0.8, lean: -0.1 });
    controls(b, [[0, -0.105, 0.02], [0, 0.39, -0.01]], [[0.308, 0.276, -0.02], [0.306, 0.425, -0.012]]);
    b.box(c(0x4e5558), [0, 0.44, -0.65], [0.7, 1.05, 0.02]);
    gunner(b);
    b.box(c(0x141514), [0, 0.54, 0.24], [0.62, 0.18, 0.22]);
    reflector(b, [0, 0.84, 0.24]);
  });
  b.both((side) => {
    const n = side > 0 ? 0 : 1;
    for (let i = 0; i < 6; i++) b.tube(c(0x4a3a30, HOT.soot), [[0.46, 0.24, 2.62 - i * 0.2], [0.55, 0.25, 2.59 - i * 0.2], [0.585, 0.245, 2.5 - i * 0.2]], 0.037, 8);
    const v = def.weapons[0].muzzles[0];
    b.box({}, [v[0], v[1], 0.86], [0.17, 0.17, 0.5], 0.05);
    barrel(b, v, 0.024, 0.85);
    b.cyl({ mat: 'steel' }, [v[0], v[1], 1.62], 0.034, 0.034, 0.14, 12);
    barrel(b, def.weapons[1].muzzles[0], 0.012, 0.3);
    def.weapons[3].muzzles.filter((q) => q[0] > 0).forEach((m, i) => {
      b.store(3, i * 2 + n, () => store(b, 'rs132', m));
      b.box({ mat: 'steel' }, [m[0], m[1] + 0.09, m[2] - 0.15], [0.03, 0.05, 1.1]);
      for (const z of [0.2, -0.45]) b.box({}, [m[0], m[1] + 0.17, m[2] + z], [0.03, 0.18, 0.08]);
    });
    b.store(4, n, () => store(b, 'fab100', [0.42, -0.98, -0.2]));
    b.box({}, [0.42, -0.78, -0.15], [0.07, 0.16, 0.5]);
    for (const x of [0.72, 1.12]) b.box({ mat: 'dark' }, [x, -0.735, -0.25], [0.34, 0.012, 0.95]);
    const top: V3 = [1.72, -0.72, 0.62], axle: V3 = [1.72, 0.41 - def.gearHeight, 0.95], f = fold(sub(axle, top), [0, -0.12, -1]);
    b.own(leg(f.angle, 0.15, 0.9, true), top, f.axis, () => {
      const strut = c(0x8f9698), chrome = c(0xdfe2e3, 0.5);
      for (const q of [1, -1]) {
        const x = 1.72 + q * 0.21, mid: V3 = [x, -1.22, 0.8];
        b.rod(strut, [x, -0.72, 0.62], mid, 0.05, 0.05, 12);
        b.rod(chrome, mid, [x, axle[1], axle[2]], 0.034, 0.034, 12);
        b.sphere(strut, [x, axle[1], axle[2]], 0.055, [1, 1, 1], 10);
      }
      b.rod(strut, [1.93, -1.15, 0.78], [1.51, -0.86, 0.67], 0.02);
      b.rod(strut, [1.51, -1.15, 0.78], [1.93, -0.86, 0.67], 0.02);
      b.rod({ mat: 'steel' }, [1.51, axle[1], axle[2]], [1.93, axle[1], axle[2]], 0.03);
      wheel(b, axle, 0.41, 0.24);
    }, 'gear');
  });
  const oil = body([[1.35, -0.72, 0.28, 0.1, 0.16, 4, 3], [1, -0.72, 0.31, 0.1, 0.2, 4, 3], [0.45, -0.72, 0.29, 0.1, 0.15, 4, 3], [0.2, -0.7, 0.25, 0.08, 0.08, 4, 3]]);
  b.loft(oil, { seg: 8 });
  duct(b, oil, 1.35, 0.3, { shrink: 0.88 });
  duct(b, oil, 0.2, 0.2, { front: false, shrink: 0.88 });
  const filter = body([[1.45, -0.42, 0.17, 0.15, 0.17, 3], [1.25, -0.42, 0.2, 0.18, 0.2, 3], [0.7, -0.42, 0.2, 0.17, 0.2, 3], [0.2, -0.45, 0.08, 0.08, 0.08, 3]], -0.72);
  b.loft(filter, { seg: 7 });
  duct(b, filter, 1.45, 0.25, { shrink: 0.88 });
  b.both(() => b.rod({ mat: 'steel' }, [0.07, -0.36, -5.82], [0.07, -0.5, -5.88], 0.016));
  b.rod({ mat: 'steel' }, [0, 0, -5.6], [0, -0.3, -5.78], 0.034, 0.034, 10);
  b.box({ mat: 'steel' }, [0, -0.32, -5.8], [0.18, 0.06, 0.08]);
  wheel(b, [0, -0.5, -5.88], 0.19, 0.11);
  light(b, [7.26, -0.05, -0.75], 0xff3020);
  light(b, [-7.26, -0.05, -0.75], 0x30e060);
  pitot(b, [-6.2, -0.2, -0.1], 0.65);
  b.rod({ mat: 'steel' }, [-0.2, 0.55, 0.95], [-0.2, 1.16, 0.75], 0.018, 0.01);
  b.rod({ mat: 'dark' }, [-0.2, 1.14, 0.75], [0, 1.72, -6.55], 0.004, 0.004, 4);
  b.into('cockpit', () => cockpit(b, def));
  return { ...b.build(), men: [REAR, flyer({ tag: 'pilot', face: 'hale', outfit: 'soviet', seen: 'outside', eye: [def.cockpit[0], def.cockpit[1] - 0.03, def.cockpit[2] - 0.04], lean: -0.1, stick: [0, 0.335, -0.01], throttle: [0.306, 0.42, -0.012], pedal: [0.14, -0.05, 0.4] })] };
}
const REAR = sitter({ tag: 'rear_gunner', face: 'veit', outfit: 'soviet', seen: 'outside', yaw: Math.PI, eye: [0, 0.8, -1.4], lean: 0.05, ...holding(0.5, 0.36, 0.07), feet: SEATED });
function gunner(b: AirBuilder) {
  b.box({ mat: 'dark' }, [0, 0.62, -1.82], [0.11, 0.13, 0.55], [-0.08, 0, 0]);
  b.rod({ mat: 'steel' }, [0, 0.65, -2.05], [0, 0.76, -2.95], 0.02, 0.016, 10);
  b.rod({ mat: 'dark' }, [0, 0.655, -2.05], [0, 0.7, -2.45], 0.032, 0.03, 10);
  b.box({ mat: 'steel' }, [0.13, 0.55, -1.75], [0.14, 0.2, 0.26]);
  b.rod({ mat: 'steel' }, [0, 0.3, -1.85], [0, 0.6, -1.85], 0.025);
}
function cockpit(b: AirBuilder, def: AirDef) {
  const panel = facing(def.cockpit, 0.58, 0.4, 0.6), dials: [Dial, x: number, y: number, r: number][] = [
    [RU.speed(def.vne), -0.104, 0.114, 0.041], [RU.turn, 0, 0.114, 0.041], [RU.climb, 0.104, 0.114, 0.041],
    [RU.compass, -0.104, 0.01, 0.041], [RU.alt, 0, 0.01, 0.041], [RU.horizon, 0.106, 0.01, 0.044],
    [RU.rpm, -0.228, 0.068, 0.036], [RU.clock, -0.29, -0.016, 0.034], [RU.boost, -0.205, -0.016, 0.036],
    [RU.fuel(730, 200), -0.3, -0.105, 0.032], [RU.oilTemp, -0.217, -0.105, 0.032], [RU.oil, -0.134, -0.105, 0.032], [RU.coolant, -0.051, -0.105, 0.032], [RU.air, 0.268, 0.025, 0.03],
  ];
  for (const [d, x, y, r] of dials) gauge(b, panel.s, x, y, r, d, null);
  pane(b, [0, 0.865, 0.36], 0.092, 0.105);
  b.cabin = {
    id: 'il2m', shape: { fuselage: L.fuselage, glass, panel: { o: panel.o, n: panel.s(0, 0).n } }, dials: dials.map(([, x, y, r]) => ({ p: panel.s(x, y).p, r })),
    moves: { ...hands(0.18, 0.2, [-0.55, 0.95], -0.3), gear: gearLever(-0.5, 1.05) },
  };
}
