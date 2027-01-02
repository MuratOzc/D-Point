import { flyer } from '../../../men/seats.ts';
import { pedal, stick, throttle } from '../../air/moves.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { TU160_LINES as L } from '../../../../content/modern/russia/tu160.ts';
import { body } from '../../../../content/air/lines.ts';
import { add, AirBuilder, type AirModel, bodySide, sub, wingFace, type Surf } from '../../air/build.ts';
import { c, gearLeg, light, pitot, store, wheel } from '../../air/details.ts';
import { type Dial, SU } from '../../air/dials.ts';
import { fold, leg, racked, truck } from '../../air/live.ts';
import type { PageSpec } from '../../air/pages.ts';
import { facing, gauge, screen } from '../../air/panel.ts';
import { HOLDS, roof, skinTu160 } from './tu160skin.ts';

type P2 = [number, number];
const GREEN = '#66e08a';
const TOP: P2[][] = [
  [[0.21, 21.25], [0.48, 21.27], [0.75, 21.17], [0.82, 20.9], [0.85, 20.62], [0.75, 20.5], [0.62, 20.42], [0.47, 20.4], [0.32, 20.44]],
  [[0.32, 20.19], [0.5, 20.15], [0.56, 19.9], [0.37, 19.87]],
];
const MIDDLE: P2[] = [[-0.15, 21.33], [0.15, 21.33], [0.16, 20.9], [0.18, 20.47], [0, 20.45], [-0.18, 20.47], [-0.16, 20.9]];
const SIDE: P2[][] = [[[20.36, 1.2], [20.22, 1.58], [19.87, 1.68], [19.83, 1.34]], [[19.74, 1.38], [19.74, 1.77], [19.62, 1.74], [19.32, 1.45]]];
const grow = (p: P2[], k: number): P2[] => {
  const m = p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0] as P2);
  return p.map((q) => { const l = Math.hypot(q[0] - m[0], q[1] - m[1]); return [m[0] + (q[0] - m[0]) * (1 + k / l), m[1] + (q[1] - m[1]) * (1 + k / l)]; });
};

function markings(b: AirBuilder) {
  b.both(() => { for (const s of [1, -1] as const) b.mark(wingFace(L.wing, 21.6, -5, s), 'star', 1.5, { lift: 0.014 }); });
  for (const s of [1, -1] as const) {
    b.mark(bodySide(L.fuselage, 17.15, 0.95, s), 'n09', 0.55, { lift: 0.008 });
    b.mark(bodySide(L.fuselage, 22.4, -0.42, s), 'dataRu', 0.14, { lift: 0.006 });
  }
  b.both(() => b.mark(wingFace(L.wing, 12, -2, 1), 'neStan', 0.16, { lift: 0.012 }));
}
function glazing(b: AirBuilder): void {
  const fan = (q: P2[]) => q.slice(2).map((_, i) => [q[0]!, q[i + 1]!, q[i + 2]!]);
  const pane = (s: Surf, p: P2[]) => { b.decal(s, [{ tris: fan(grow(p, 0.035)), color: 0x4a4e4d, a: 1 }], 2, 0.012); b.decal(s, [{ tris: fan(p), color: 0x10191c, a: 0 }], 3, 0.02); };
  const flank: Surf = (z, y) => bodySide(L.fuselage, z, y, 1)(0, 0);
  b.outer(() => {
    pane(roof, MIDDLE);
    b.both(() => { for (const p of TOP) pane(roof, p); for (const p of SIDE) pane(flank, p); });
  });
}
function undercarriage(b: AirBuilder, def: AirDef): void {
  const low = def.gearHeight, white = c(0xb9bdbb);
  b.both((side) => {
    const r = 0.62, top: V3 = [2.25, -0.42, -1.75], axle: V3 = [2.85, r - low, -2.05], f = fold(sub(axle, top), [-0.01, 0.05, -1]), from = sub(axle, top);
    b.own(leg(f.angle), top, f.axis, () => {
      const hub = add(axle, [0, 0.16, 0]);
      b.rod(white, top, add(top, sub(hub, top), 0.6), 0.17, 0.16, 14);
      b.rod(c(0xe2e5e6, 0.5), add(top, sub(hub, top), 0.58), hub, 0.11, 0.11, 14);
      b.rod(white, [2.22, -0.85, -2.75], add(top, sub(hub, top), 0.62), 0.07);
      b.rod(white, [2.5, -0.8, -2.5], add(top, sub(hub, top), 0.55), 0.06);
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
    for (const x of [-0.45, 0.45]) b.rod(white, [x, -0.66, 15.95], [x * 0.18, -2, 15.72], 0.05);
    for (const x of [-0.26, 0.26]) b.sphere({ mat: 'glow', color: 0x8f938c }, [x, -1.1, 15.98], 0.1, [1, 1, 0.5], 14);
  }, 'gear');
}
export function buildTu160(def: AirDef): AirModel {
  const b = new AirBuilder();
  skinTu160(b);
  markings(b);
  glazing(b);
  b.both(() => light(b, [27.35, 0.97, -6.1], b.mirrored ? 0x30e060 : 0xff3020, 0.06));
  undercarriage(b, def);
  b.own(racked(1), [0, 0, 0], [0, 1, 0], () => b.both(() => { for (const [z0, z1] of HOLDS) for (const k of [0.2, 0.5, 0.8]) store(b, 'fab1500', [0.43, -0.3, z0 + (z1 - z0) * k]); }));
  const chin = body([[20.05, -0.7, 0.16, 0.03, 0.02], [19.36, -0.7, 0.3, 0.05, 0.28, 2, 4], [18.6, -0.7, 0.27, 0.05, 0.2, 2, 3], [17.85, -0.7, 0.1, 0.03, 0.02]]);
  b.loft(chin, { z0: 19.38, ...c(0x23282a), seg: 7, step: 0.2 });
  b.loft(chin, { z1: 19.38, seg: 7, step: 0.3 });
  b.slab([[0, -0.72, 18.07], [0, -0.72, 17.8], [0, -1.17, 17.62], [0, -1.17, 17.86]], 0.03);
  pitot(b, [0.9, 0.45, 23.4], 24.1, 0.018);
  pitot(b, [-0.9, 0.45, 23.4], 24.1, 0.018);
  b.slab([[0, 2.02, 19.1], [0, 2.02, 18.75], [0, 2.5, 18.6], [0, 2.5, 18.78]], 0.03);
  for (const x of [-0.17, 0.17]) b.sphere({ mat: 'glow', color: 0x8f938c }, [x, -0.73, 22.5], 0.1, [1, 0.6, 1], 10);
  light(b, [0, 1.2, -26.4], 0xf4f0e0, 0.05);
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
  const lean = stick(0.14, 0.16), left = pedal(-0.24), right = pedal(0.24);
  b.cabin = {
    id: 'tu160', reach: 1.9, shape: { fuselage: L.fuselage, glass: L.fuselage, panel: { o: PANEL.o, n: PANEL.s(0, 0).n } }, dials: dials.map(([, x, y]) => ({ p: PANEL.s(x, y).p, r })),
    moves: { stick: lean, stick2: lean, throttle: throttle(-0.4, 0.7), pedal_l: left, pedal_r: right, pedal_l2: left, pedal_r2: right },
  };
}
