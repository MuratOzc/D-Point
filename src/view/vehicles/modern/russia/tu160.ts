import { flyer } from '../../../men/seats.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import type { VehicleState } from '../../../../core/types/state.ts';
import { TU160_LINES as L } from '../../../../content/modern/russia/tu160.ts';
import { body, foilAt, foilPoint, secAt, secPoint } from '../../../../content/air/lines.ts';
import { bodyBays, type Bay } from '../../air/bays.ts';
import { add, AirBuilder, type AirModel, bodyNormal, bodySide, finFace, ringAngle, sub, wingFace, type Surf } from '../../air/build.ts';
import { burner, c, duct, gearLeg, light, nozzle, pitot, rectShape, store, wheel } from '../../air/details.ts';
import { type Dial, SU } from '../../air/dials.ts';
import { fold, leg, racked, truck } from '../../air/live.ts';
import type { PageSpec } from '../../air/pages.ts';
import { facing, gauge, screen } from '../../air/panel.ts';

type P2 = [number, number];
const BAY = 0xb9bdb6, GREEN = '#66e08a', NOZZLE = -9.55, ENGINES = [4.05, 5.87];
const HOLDS: P2[] = [[1.3, 12.3], [-12.2, -1.1]];
const clamp = (t: number) => Math.max(0, Math.min(1, t)), smooth = (t: number) => { const k = clamp(t); return k * k * (3 - 2 * k); };

const roofAt = (x: number, z: number): V3 => { const s = secAt(L.fuselage, z); return [x, s.y + s.t * (1 - Math.min(1, Math.abs(x) / s.w) ** s.n) ** (1 / s.n), z]; };
const roof: Surf = (x, z) => { const p = roofAt(x, z); return { p, n: bodyNormal(L.fuselage, secAt(L.fuselage, z), p) }; };
const fillet = (x: number, z: number, upper: boolean) => {
  const g = L.glove, x0 = g[0].le[0];
  if (!upper) return 0.9 * (1 - smooth((x - 1.2) / 0.3)) * smooth((11.5 - z) / 3);
  if (x > x0 + 2.9) return 0;
  let i = 0;
  while (i < g.length - 2 && g[i + 1].le[0] < x) i++;
  const f = foilAt(g, i + clamp((x - g[i].le[0]) / (g[i + 1].le[0] - g[i].le[0]))), root = foilPoint(g[0], clamp((g[0].le[2] - z) / g[0].c), 1)[1];
  return Math.max(0, roofAt(x0, z)[1] - 0.02 - root) * (1 - (x - x0) / 2.9) ** 2 * smooth((f.le[2] - z) / 9) * smooth((z + 8.6) / 6);
};

const FRONT: P2[][] = [[[0.05, 21.22], [0.5, 21.12], [0.43, 20.42], [0.05, 20.5]], [[0.58, 21.09], [0.86, 20.93], [0.72, 20.28], [0.51, 20.4]]];
const SIDE: P2[][] = [[[20.5, 1.14], [20.14, 1.5], [19.98, 1.56], [19.98, 1.14]], [[19.9, 1.14], [19.9, 1.66], [19.55, 1.7], [19.4, 1.22]]];
const grow = (p: P2[], k: number): P2[] => {
  const m = p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0] as P2);
  return p.map((q) => { const l = Math.hypot(q[0] - m[0], q[1] - m[1]); return [m[0] + (q[0] - m[0]) * (1 + k / l), m[1] + (q[1] - m[1]) * (1 + k / l)]; });
};

function airframe(b: AirBuilder) {
  const bays: Bay[] = [
    { at: [12.6, 16.1], over: [36 / 13, 3], open: -1.5, depth: 0.9 }, { at: [12.6, 16.1], over: [3, 42 / 13], open: 1.5, depth: 0.9 },
    ...HOLDS.flatMap((at): Bay[] => [{ at, over: [34 / 13, 3], open: -1.4, bombs: true }, { at, over: [3, 44 / 13], open: 1.4, bombs: true }]),
    { at: [-6, -1.05], over: [29 / 13, 32 / 13], open: -1.45, depth: 0.22 }, { at: [-6, -1.05], over: [46 / 13, 49 / 13], open: 1.45, depth: 0.22 },
  ];
  const doors = bodyBays(b, L.fuselage, bays, BAY);
  b.loft(L.fuselage, { surf: 'fuselage', seg: 13, step: 0.9, ...doors.skin, cuts: [21.35, 25.2, ...doors.skin.cuts!] });
  doors.close();
  for (const [z0, z1] of HOLDS) {
    const at = (z: number, q: number) => { const k = secAt(L.fuselage, z); return secPoint(k, ringAngle(k, q)); }, row = Array.from({ length: 9 }, (_, i) => z0 + ((z1 - z0) * i) / 8);
    b.well([...row.map((z) => at(z, 44 / 13)), at(z1, 3), ...row.reverse().map((z) => at(z, 34 / 13)), at(z0, 3)], [0, 0.95, 0], c(BAY), c(0x969a94));
  }
  b.both(() => {
    b.wing(L.glove, { surf: 'glove', seg: 22, step: 0.3, bump: fillet });
    b.wing(L.wing, {
      surf: 'wing', seg: 11, step: 1.4,
      controls: [{ name: 'flap', from: 9.4, to: 17.9, hinge: 0.76, gain: -0.6 }, { name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 18.1, to: 21.9, hinge: 0.76, gain: -0.3 }],
    });
    b.loft(L.nacelle, { surf: 'nacelle', seg: 11, step: 0.9, capR: c(0x4b4a48) });
    for (const x of ENGINES) b.loft(body([[-7.6, -1.02, 0.84, 0.84, 0.84], [-8.6, -1.02, 0.9, 0.9, 0.9], [-9.2, -1.02, 0.9, 0.9, 0.9], [NOZZLE, -1.02, 0.87, 0.87, 0.87]], x), { surf: 'jacket', seg: 7, step: 0.5 });
    b.node('elevator', [0.45, 3.62, -20.6], [1, 0, 0], 0.3, () => b.wing(L.tailplane, { surf: 'tailplane', seg: 10, step: 0.9 }));
  });
  b.wing(L.fin.slice(0, 4), { surf: 'fin', axis: 1, seg: 15, step: 0.5 });
  b.node('rudder', [0, 4.1, -20.6], [0, 1, 0], 0.22, () => {
    b.wing(L.fin.slice(3), { surf: 'fin', axis: 1, seg: 12, step: 0.7 });
    for (const s of [1, -1] as const) b.mark(finFace(L.fin, 6.2, -20.95, s), 'star', 1.5, { lift: 0.012 });
  });
  b.loft(L.bullet, { surf: 'bullet', seg: 7, step: 0.6 });
}
function intake(b: AirBuilder) {
  const x = 4.85, tip = 4.62, z = 2.95, hi = -0.69, lo = -2.11, w = 1.33, dark = c(0x3a3d3e), grey = c(0x8d9291);
  duct(b, L.nacelle, z, 2.6, { shrink: 0.955, lipR: 0.02, wall: c(0x565a5a) });
  for (const [y, th] of [[hi, 0.07], [lo, 0.06]] as const) b.slab([[x + w, y, z], [x + w, y, z + 0.02], [x, y, tip], [x - w, y, z + 0.02], [x - w, y, z]], th);
  b.slab([[x, hi, tip], [x, lo, tip - 0.02], [x, lo, 2.2], [x, hi, 2.2]], 0.05, grey);
  for (const s of [1, -1]) {
    const q = (dx: number, y: number, zz: number): V3 => [x + s * dx, y, zz];
    b.poly([q(0.03, hi, tip - 0.1), q(0.03, lo, tip - 0.1), q(0.34, lo, 2.6), q(0.34, hi, 2.6)], q(9, -1.4, 6), grey);
    b.poly([q(0.34, hi, 2.6), q(0.34, lo, 2.6), q(0.5, lo, 0.6), q(0.5, hi, 0.6)], q(9, -1.4, 3), dark);
  }
  for (const s of [1, -1] as const) b.decal(bodySide(L.nacelle, 0.2, -1.32, s), Array.from({ length: 6 }, (_, i) => rectShape((i - 2.5) * 0.33, 0, 0.17, 0.78, 0x2b2d2d)), 1, 0.008);
}
function markings(b: AirBuilder) {
  b.both(() => { for (const s of [1, -1] as const) b.mark(wingFace(L.wing, 15.4, -5.2, s), 'star', 2, { lift: 0.014 }); });
  for (const s of [1, -1] as const) {
    b.mark(bodySide(L.fuselage, 18.75, 0.66, s), 'n09', 0.62, { lift: 0.008 });
    b.mark(bodySide(L.fuselage, 22.4, -0.42, s), 'dataRu', 0.14, { lift: 0.006 });
  }
  b.both(() => b.mark(wingFace(L.wing, 11, -2.6, 1), 'neStan', 0.16, { lift: 0.012 }));
}
function glazing(b: AirBuilder): void {
  const put = (s: Surf, p: P2[], color: number, lift: number) => { b.decal(s, [{ tris: [[p[0], p[1], p[2]], [p[0], p[2], p[3]]], color, a: color === 0x10191c ? 0 : 1 }], 3, lift); };
  b.outer(() => b.both(() => {
    for (const p of FRONT) { put(roof, grow(p, 0.06), 0x4a4e4d, 0.01); put(roof, p, 0x10191c, 0.016); }
    const flank: Surf = (z, y) => bodySide(L.fuselage, z, y, 1)(0, 0);
    for (const p of SIDE) { put(flank, grow(p, 0.05), 0x4a4e4d, 0.01); put(flank, p, 0x10191c, 0.016); }
  }));
}
function undercarriage(b: AirBuilder, def: AirDef): void {
  const low = def.gearHeight, white = c(0xb9bdbb);
  b.both((side) => {
    const r = 0.62, top: V3 = [2.25, -0.42, -1.75], axle: V3 = [2.85, r - low, -2.05], f = fold(sub(axle, top), [-0.2, 0.05, -1]), from = sub(axle, top);
    b.own(leg(f.angle), top, f.axis, () => {
      const hub = add(axle, [0, 0.16, 0]);
      b.rod(white, top, add(top, sub(hub, top), 0.6), 0.17, 0.16, 14);
      b.rod(c(0xe2e5e6, 0.5), add(top, sub(hub, top), 0.58), hub, 0.11, 0.11, 14);
      b.rod(white, [2.05, -0.5, -4], add(top, sub(hub, top), 0.62), 0.07);
      b.rod(white, [1.45, -0.6, -1.8], add(top, sub(hub, top), 0.55), 0.06);
      b.tube(c(0x1a1a1a), [add(top, [0.1, -0.3, 0.16]), add(top, [0.36, -1.5, 0.12]), add(hub, [0, 0.1, 0.14])], 0.014, 5);
    }, 'gear');
    b.own(truck(f.angle, [side * top[0], top[1], top[2]], [side * from[0], from[1], from[2]]), axle, f.axis, () => {
      b.rod(white, add(axle, [0, 0.05, 1.45]), add(axle, [0, 0.05, -1.45]), 0.12, 0.12, 10);
      for (const z of [1.38, 0, -1.38]) {
        b.rod({ mat: 'steel' }, add(axle, [-0.5, 0, z]), add(axle, [0.5, 0, z]), 0.075);
        for (const x of [-0.49, 0.49]) wheel(b, add(axle, [x, 0, z]), r, 0.42);
      }
    }, 'gear');
  });
  const top: V3 = [0, -0.5, 15.7], axle: V3 = [0, 0.54 - low, 15.8], f = fold(sub(axle, top), [0, 0.05, -1]);
  b.own(leg(f.angle), top, f.axis, () => {
    gearLeg(b, top, axle, 0.54, 0.36, { wheels: 2, inset: 0.35, dia: 0.13 });
    b.rod(white, [0, -0.6, 14.1], [0, -1.9, 15.68], 0.055);
    for (const x of [-0.24, 0.24]) b.sphere({ mat: 'glow', color: 0x8f938c }, [x, -1.15, 15.95], 0.1, [1, 1, 0.5], 14);
  }, 'gear');
}
export function buildTu160(def: AirDef): AirModel {
  const b = new AirBuilder();
  airframe(b);
  markings(b);
  glazing(b);
  b.both(() => {
    intake(b);
    for (const x of ENGINES) { nozzle(b, [x, -1.02, NOZZLE], 0.86, 0.6, 1.05, 14, 0x5d5852); burner(b, [x, -1.02, NOZZLE - 1.03], 0.56, 7, 1.7); }
    light(b, [25.45, -0.18, -11.95], b.mirrored ? 0x30e060 : 0xff3020, 0.06);
  });
  undercarriage(b, def);
  b.own(racked(1), [0, 0, 0], [0, 1, 0], () => b.both(() => { for (const [z0, z1] of HOLDS) for (const k of [0.2, 0.5, 0.8]) store(b, 'fab1500', [0.43, -0.3, z0 + (z1 - z0) * k]); }));
  b.loft(body([[20, -0.72, 0.08, 0.03, 0.03], [19.4, -0.74, 0.3, 0.05, 0.28], [18.5, -0.74, 0.34, 0.05, 0.22], [17.9, -0.74, 0.1, 0.03, 0.03]]), { ...c(0x3b4042), seg: 6 });
  pitot(b, [0.9, 0.45, 23.4], 24.1, 0.018);
  pitot(b, [-0.9, 0.45, 23.4], 24.1, 0.018);
  b.slab([[0, 2.02, 19.1], [0, 2.02, 18.75], [0, 2.5, 18.6], [0, 2.5, 18.78]], 0.03);
  light(b, [0, 1.18, -26.4], 0xf4f0e0, 0.05);
  b.into('cockpit', () => cockpit(b, def));
  return { ...b.build(), men: [flyer({ tag: 'co_pilot', face: 'brandt', outfit: 'jetBlue', seen: 'inside', eye: [-def.cockpit[0], def.cockpit[1] - 0.03, 19.65], lean: -0.14, stick: [-0.55, 0.92, 20.18], pedal: [-0.415, 0.64, 20.64] })] };
}

const PANEL = facing([0, 1.46, 19.75], 0.62, 0.43, 0.6);
function cockpit(b: AirBuilder, def: AirDef): void {
  const r = 0.045;
  const rows: [Dial[], y: number][] = [[[SU.attack, SU.speed(1200, def.vne), SU.horizon, SU.alt, SU.climb], 0.1], [[SU.g, SU.mach, SU.course, SU.clock, SU.rpm], -0.012], [[SU.fuel(150, 50), SU.heat, SU.hydraulics], -0.124]];
  const dials = [-0.89, 0.442].flatMap((x0) => rows.flatMap(([row, y]) => row.map((d, i): [Dial, number, number] => [d, x0 + i * 0.112, y])));
  for (const [d, x, y] of dials) gauge(b, PANEL.s, x, y, r, d, null);
  const wide: PageSpec = { kind: 'situation', tone: GREEN, metric: true, range: 9000 }, arms: PageSpec = { kind: 'stores', tone: GREEN, metric: true };
  for (const x of [-0.18, 0.18]) { screen(b, PANEL.s, x, 0.045, 0.2, 0.2, wide, null); screen(b, PANEL.s, x, -0.158, 0.13, 0.13, arms, null); }
  const lean = (s: VehicleState): V3 => [-s.stick.x * 0.14, 0, s.stick.z * 0.16], left = (s: VehicleState): V3 => [-s.stick.y * 0.24, 0, 0], right = (s: VehicleState): V3 => [s.stick.y * 0.24, 0, 0];
  b.cabin = {
    id: 'tu160', reach: 1.9, shape: { fuselage: L.fuselage, glass: L.fuselage, panel: { o: PANEL.o, n: PANEL.s(0, 0).n } }, dials: dials.map(([, x, y]) => ({ p: PANEL.s(x, y).p, r })),
    moves: { stick: lean, stick2: lean, throttle: (s) => [-0.4 + Math.min(1.1, s.throttle) * 0.7, 0, 0], pedal_l: left, pedal_r: right, pedal_l2: left, pedal_r2: right },
  };
}
