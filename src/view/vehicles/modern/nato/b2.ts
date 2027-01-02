import { flyer } from '../../../men/seats.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { B2_LINES as L, B2_SHAPE as SHAPE } from '../../../../content/modern/nato/b2.ts';
import { b2Edge, b2Lead } from '../../../../content/modern/nato/b2shape.ts';
import { AirBuilder, type AirModel, add, cross, norm, sub, wingFace, type Surf } from '../../air/build.ts';
import { c, gearLeg, light, store } from '../../air/details.ts';
import { hands, stick } from '../../air/moves.ts';
import { NATO } from '../../air/dials.ts';
import type { CabinDial } from '../../air/interior.ts';
import { fold, leg, racked } from '../../air/live.ts';
import { facing, gauge, screen } from '../../air/panel.ts';
import type { PageSpec } from '../../air/pages.ts';
import { skinB2 } from './b2skin.ts';

type P2 = [number, number];
const WHITE = 0xa5a8a4, GREEN = '#59e08c', TAU = Math.PI * 2, height = SHAPE.top;
const top = (x0 = 0, z0 = 0): Surf => (u, v) => {
  const x = x0 + u, z = z0 + v, e = 0.03, y = height(x, z);
  return { p: [x, y, z], n: norm(cross(sub([x, height(x, z + e), z + e], [x, y, z]), sub([x + e, height(x + e, z), z], [x, y, z]))) };
};
const PANES: P2[][] = [
  [[0.06, 8.37], [0.3, 8.3], [0.55, 8.14], [0.8, 7.9], [1, 7.64], [1.16, 7.35], [1.27, 7.08], [0.82, 6.86], [0.45, 7.1], [0.06, 7.33]],
  [[1.45, 6.9], [1.58, 6.3], [1.65, 5.74], [1.45, 5.7], [1.27, 6.24], [1.05, 6.77]],
];
const grow = (p: P2[], k: number): P2[] => {
  const m = p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0] as P2);
  return p.map((q) => { const l = Math.hypot(q[0] - m[0], q[1] - m[1]); return [m[0] + (q[0] - m[0]) * (1 + k / l), m[1] + (q[1] - m[1]) * (1 + k / l)]; });
};
function airframe(b: AirBuilder): void {
  b.both(() => {
    b.on('wing', 'wing', () => skinB2(b, WHITE));
    b.wing(L.wing.slice(3), {
      surf: 'wing', seg: 18, step: 0.9, cuts: [15.5, 19.5, 24.5],
      controls: [{ name: 'elevator', from: 13.75, to: 17.5, hinge: 0.75, gain: 0.3 }, { name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 17.6, to: 21.9, hinge: 0.75, gain: -0.3 }],
    });
  });
}
function markings(b: AirBuilder): void {
  b.mark(wingFace(L.wing, 17.2, -3.8, 1), 'usafDark', 1.1, { lift: 0.012 });
  b.both(() => {
    if (b.mirrored) b.mark(wingFace(L.wing, 17.2, -3.8, -1), 'usafDark', 1.1, { lift: 0.012 });
    b.mark(top(6.1, 1.2), 'noStepLow', 0.16, { lift: 0.012 });
    b.mark(top(1.75, 3.9), 'spirit', 0.24, { turn: b.mirrored ? 1.2 : -1.2, lift: 0.012 });
  });
}
export function buildB2(def: AirDef): AirModel {
  const b = new AirBuilder(), low = def.gearHeight;
  airframe(b);
  markings(b);
  b.outer(() => b.both(() => {
    for (const p of PANES) {
      const fan = (q: P2[]) => q.slice(2).map((_, i) => [q[0]!, q[i + 1]!, q[i + 2]!]);
      b.decal(top(), [{ tris: fan(grow(p, 0.06)), color: 0x4a5054 }], 4, 0.014);
      b.decal(top(), [{ tris: fan(p), color: 0x2a2a22, a: 0 }], 4, 0.022);
    }
  }));
  b.both(() => {
    light(b, [25, b2Lead(25) + 0.16, b2Edge(25).le - 0.45], b.mirrored ? 0x30e060 : 0xff3020, 0.05);
    const mount: V3 = [6.08, -0.2, -1.05], axle: V3 = [6.08, 0.53 - low, -1.05], f = fold(sub(axle, mount), [0, 0.02, 1]);
    b.own(leg(f.angle), mount, f.axis, () => {
      gearLeg(b, mount, axle, 0.53, 0.36, { wheels: 4, inset: 0.38, dia: 0.13 });
      for (const x of [-0.24, 0.24]) b.rod(c(0xb9bdbb), [6.08 + x, -0.35, 0.5], [6.08 + x * 0.3, -1.4, -1], 0.05);
      for (const x of [-0.2, 0.2]) b.sphere({ mat: 'glow', color: 0x8f938c }, [6.08 + x, -1.1, -0.8], 0.09, [1, 1, 0.5], 14);
    }, 'gear');
    for (const z of [1.9, -1.4]) b.own(racked(1), [0, 0, 0], [0, 1, 0], () => {
      b.rod(c(0x8f9390, 0.5), [1.25, -0.57, z + 1.6], [1.25, -0.57, z - 1.6], 0.14, 0.14, 12);
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + TAU / 8; store(b, 'mk84', [1.25 + Math.cos(a) * 0.42, -0.57 + Math.sin(a) * 0.34, z]); }
    });
  });
  const mount: V3 = [0, -0.35, 8], axle: V3 = [0, 0.43 - low, 8.42], f = fold(sub(axle, mount), [0, -0.12, -1]);
  b.own(leg(f.angle), mount, f.axis, () => {
    gearLeg(b, mount, axle, 0.43, 0.26, { wheels: 2, inset: 0.3, dia: 0.11 });
    b.rod(c(0xb9bdbb), [0, -0.45, 7.05], [0, -1.55, 8.2], 0.05);
    for (const x of [-0.13, 0.13]) b.sphere({ mat: 'glow', color: 0x8f938c }, [x * 1.6, -1.55, 8.42], 0.08, [1, 1, 0.5], 14);
  }, 'gear');
  light(b, [0, height(0, -2) + 0.02, -2], 0xc03020, 0.05);
  b.into('cockpit', () => cockpit(b, def));
  return { ...b.build(), men: [flyer({ tag: 'mission_commander', face: 'veit', outfit: 'jet', seen: 'inside', eye: [-def.cockpit[0], def.cockpit[1] - 0.03, def.cockpit[2] - 0.1], lean: -0.14, stick: [-0.612, 0.67, 6.692], pedal: [-0.465, 0.4, 7.14] })] };
}

const steps = (a: number, b: number, d: number) => Array.from({ length: Math.round((b - a) / d) + 1 }, (_, i) => a + i * d);
function cockpit(b: AirBuilder, def: AirDef) {
  const [ex, ey, ez] = def.cockpit, { s, o } = facing([ex, ey, ez], 0.62, 0.43, 0.6);
  const pages: PageSpec[] = [{ kind: 'flight', tone: GREEN, metric: false }, { kind: 'situation', tone: GREEN, metric: true, range: 9000 }, { kind: 'engine', tone: GREEN, metric: false }, { kind: 'stores', tone: GREEN, metric: false }];
  const spare = [NATO.speed(700, def.vne), NATO.horizon, NATO.alt, NATO.course, NATO.climb, NATO.clock, NATO.fuel(166000, 40000)], dials: CabinDial[] = [];
  for (const x of [0, -2 * ex]) {
    const on: Surf = (u, v) => { const q = s(u, v); return { p: [q.p[0] + x, q.p[1], q.p[2]], n: q.n }; };
    pages.forEach((p, i) => screen(b, on, (i - 1.5) * 0.222, 0.06, 0.172, 0.172, p, null));
    spare.forEach((d, i) => { gauge(b, on, (i - 3) * 0.09, -0.112, 0.037, d, null); dials.push({ p: on((i - 3) * 0.09, -0.112).p, r: 0.037 }); });
  }
  const x = steps(0, 2.4, 0.1), z = steps(4.6, 8.8, 0.1);
  b.cabin = {
    id: 'b2', reach: 2.1, shape: { fuselage: [], glass: [], panel: { o, n: s(0, 0).n }, roof: { x, z, y: z.map((q) => x.map((p) => height(p, q))), panes: PANES } }, dials,
    moves: { ...hands(0.2, 0.22, [-0.2, 0.38], 0.25), stick_r: stick(0.2, 0.22) },
  };
}
