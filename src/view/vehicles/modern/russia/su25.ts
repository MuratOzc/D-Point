import { flyer } from '../../../men/seats.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import { body, type SecRow } from '../../../../content/air/lines.ts';
import { SU25_LINES as L } from '../../../../content/modern/russia/su25.ts';
import { bodyBays } from '../../air/bays.ts';
import { AirBuilder, type AirModel, bodySide, finFace, wingFace, type Style } from '../../air/build.ts';
import { combiner, hud, sill, tub } from '../../air/cockpit.ts';
import { hands } from '../../air/moves.ts';
import { c, canopy, duct, HOT, light, pod, controls, seat, store } from '../../air/details.ts';
import { type Dial, SU } from '../../air/dials.ts';
import { facing, gauge, screen } from '../../air/panel.ts';
import { bow, fittings, gun, mainGear, mouth, noseCap, noseGear, posts, pylons, SKIN, TROUGH } from './su25-parts.ts';

const METAL: Style = { color: 0x75726a }, TEAL = 0x5a8380, BAY = 0x9aa79f, GREEN = '#66e08a', TAU = Math.PI * 2;
const OPEN = 0.45, CABIN: [front: number, rear: number] = [4.92, 3.6];
const glassRows: SecRow[] = [
  [5.36, 0.49, 0.2, 0.07, 0.1, 3], [5.2, 0.5, 0.285, 0.172, 0.1, 3], [5, 0.53, 0.35, 0.273, 0.1, 2.7], [4.75, 0.57, 0.42, 0.395, 0.1, 2.5], [4.5, 0.61, 0.455, 0.518, 0.1, 2.3], [4.36, 0.63, 0.47, 0.582, 0.1, 2.15],
  [4.14, 0.66, 0.48, 0.604, 0.1, 2.1], [3.88, 0.725, 0.485, 0.558, 0.1, 2.15], [3.6, 0.8, 0.485, 0.484, 0.1, 2.3],
];
const glass = body(glassRows), roofed = body([...glassRows, [3.18, 0.89, 0.485, 0.392, 0.1, 2.4]]);

function airframe(b: AirBuilder) {
  const nose = bodyBays(b, L.fuselage, [{ at: [2.2, 3.5], over: [2.92, 3.1], open: -1.5, depth: 0.66 }, { at: [2.2, 3.5], over: [3.1, 3.3], open: 1.5, depth: 0.66 }], BAY);
  b.loft(L.fuselage, {
    surf: 'fuselage', seg: 12, step: 0.45, ...nose.skin, cuts: [...CABIN, ...TROUGH.z, ...nose.skin.cuts!], sCuts: [OPEN, 2 - OPEN, ...TROUGH.s, ...nose.skin.sCuts!],
    skip: (z, s) => (z < CABIN[0] && z > CABIN[1] && s > OPEN && s < 2 - OPEN) || (z > TROUGH.z[0] && z < TROUGH.z[1] && s > TROUGH.s[0] && s < TROUGH.s[1]),
  });
  nose.close();
  noseCap(b);
  b.loft(L.belly, { surf: 'belly', seg: 7, step: 0.6, range: [2, 4] });
  b.wing(L.fin, { surf: 'fin', axis: 1, seg: 11, step: 0.45, controls: [{ name: 'rudder', from: 1.53, to: 2.44, hinge: 0.68, gain: 0.4 }, { name: 'rudder', from: 2.49, to: 2.86, hinge: 0.645, gain: 0.4 }] });
  b.both(() => {
    b.wing(L.wing, {
      surf: 'wing', seg: 14, step: 0.6,
      controls: [{ name: 'flap', from: 1.26, to: 2.72, hinge: 0.85, gain: -0.5 }, { name: 'flap', from: 2.76, to: 4.22, hinge: 0.8, gain: -0.5 }, { name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 4.27, to: 6.32, hinge: 0.77, gain: -0.33 }],
    });
    b.wing(L.tailplane, { surf: 'tailplane', seg: 11, step: 0.45, controls: [{ name: 'elevator', from: 0.42, to: 2.1, hinge: 0.63, gain: 0.35 }] });
    const main = bodyBays(b, L.nacelle, [{ at: [-0.14, 1.26], over: [2.6, 3], open: -1, depth: 0.5 }, { at: [0.36, 1.26], over: [3, 3.34], open: 2.5, depth: 0.5, shut: [0.7, 1] }, { at: [-0.14, 0.36], over: [3, 3.34], open: 1.45, depth: 0.5 }], BAY);
    b.loft(L.nacelle, { surf: 'nacelle', seg: 11, step: 0.45, ...main.skin, cuts: main.skin.cuts });
    main.close();
    b.loft(L.tip, { surf: 'tip', seg: 7, step: 0.35 });
  });
}
function markings(b: AirBuilder) {
  b.both(() => {
    b.mark(wingFace(L.wing, 5.5, -1.05, 1), 'star', 0.76);
    b.mark(wingFace(L.wing, 5.5, -1.05, -1), 'star', 0.7);
    b.mark(wingFace(L.wing, 1.9, -0.9, 1), 'neStan', 0.07);
    b.mark(bodySide(L.nacelle, 2.15, 0.25, 1), 'intake', 0.18);
  });
  for (const s of [1, -1] as const) {
    b.mark(finFace(L.fin, 2.45, -4.42, s), 'star', 0.78);
    b.mark(bodySide(L.fuselage, 4.85, 0.06, s), 'n09', 0.44);
    b.mark(bodySide(L.fuselage, 3.72, 0.55, s), 'katapult', 0.17);
    b.mark(bodySide(L.fuselage, 5.75, -0.12, s), 'dataRu', 0.1);
    b.mark(bodySide(L.fuselage, -3.9, 0.55, s), 'air150', 0.07);
    b.mark(bodySide(L.fuselage, -4.4, 0.75, s), 'zazem', 0.06);
  }
}
export function buildSu25(def: AirDef): AirModel {
  const b = new AirBuilder(), low = def.gearHeight;
  airframe(b);
  markings(b);
  b.outer(() => {
    tub(b, L.fuselage, ...CABIN, OPEN, TEAL, { floor: -0.44 });
    b.loft(L.fuselage, { z0: 3.18, z1: CABIN[1], range: [OPEN, 2 - OPEN], mat: 'decal', color: 0x3e4b49, inside: true, offset: -0.03, seg: 8 });
    sill(b, L.fuselage, glass, OPEN, ...CABIN, SKIN);
    canopy(b, glass, { bows: [[3.625, 0.05]], sill: 0.07, frame: SKIN });
    bow(b, glass, 4.14, 0.085);
    posts(b, glass, [0.14, 4.42], [0.2, 5.28], 0.045);
    seat(b, [0, -0.02, 3.82], { modern: true, h: 0.9 });
    controls(b, [[0, -0.19, 4.34], [0, 0.44, 4.335]], [[0.38, 0.17, 4.12], [0.39, 0.32, 4.12]]);
    b.box(c(0x17191a), [0, 0.5, 4.64], [0.6, 0.32, 0.32], 0.05);
    hud(b, [0, 0.86, 4.62], 0.16, 0.18, { base: 0.13 });
    b.box(SKIN, [0, 1.18, 4.27], [0.2, 0.08, 0.12], [0.1, 0, 0], 0.03);
    b.box({ mat: 'glass' }, [0, 1.18, 4.205], [0.16, 0.05, 0.01], [0.1, 0, 0], 0.002);
  });
  gun(b, L.fuselage, def.weapons[0].muzzles);
  fittings(b);
  const [kh, s8, fab, r60] = [def.weapons[1].muzzles, def.weapons[2].muzzles, def.weapons[3].muzzles, def.weapons[4].muzzles];
  b.both((side) => {
    const n = side > 0 ? 0 : 1;
    mouth(b, L.nacelle, 2.585, 2.49);
    duct(b, L.nacelle, 2.44, 1.1, { shrink: 0.872, lipR: 0.01, wall: { mat: 'decal', color: 0x8f958c } });
    duct(b, L.nacelle, -3.32, 0.7, { front: false, shrink: 0.94, lip: METAL, wall: c(0x1b1c1a, HOT.soot), face: c(0x1b1c1a, HOT.soot) });
    b.lathe(c(0x4e4b46, HOT.metal), [[0, -0.2], [0.06, -0.14], [0.13, 0.05], [0.15, 0.3]], [0.79, 0.173, -3.02], [0, 0, 0], 18);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; b.rod(c(0x3b3631, HOT.metal), [0.79 + Math.cos(a) * 0.14, 0.173 + Math.sin(a) * 0.14, -2.85], [0.79 + Math.cos(a) * 0.255, 0.173 + Math.sin(a) * 0.255, -2.8], 0.018, 0.018, 6); }
    pylons(b);
    b.box(SKIN, [kh[0][0], 0.13, 0.35], [0.12, 0.1, 2], 0.02);
    b.store(1, n, () => store(b, 'kh25', [kh[0][0], -0.07, 0.3]));
    pod(b, [s8[0][0], s8[0][1], 0.3], 0.255, 1.7, 20, 0x8f9896);
    b.store(3, n, () => store(b, 'fab250', [fab[0][0], 0.04, 0.5]));
    b.box(SKIN, [r60[0][0], 0.13, -0.5], [0.07, 0.09, 1.7], 0.02);
    b.store(4, n, () => store(b, 'r60m', [r60[0][0], 0.02, -0.5]));
    mainGear(b, low);
  });
  noseGear(b, low);
  light(b, [0, 3.2, -5.57], 0xf4f0e0, 0.028);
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
    id: 'su25', shape: { fuselage: L.fuselage, glass: roofed, panel: { o: PANEL.o, n: PANEL.s(0, 0).n } }, dials: dials.map(([, x, y, r]) => ({ p: PANEL.s(x, y).p, r })),
    moves: hands(0.18, 0.2, [-0.42, 0.75], 0.26),
  };
}
