import { flyer } from '../../../men/seats.ts';
import type { AirDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { B2_LINES as L, b2Edge } from '../../../../content/modern/nato/b2.ts';
import { body, foilAt, foilPoint, secPoint, type Body } from '../../../../content/air/lines.ts';
import { wingBays } from '../../air/bays.ts';
import { AirBuilder, type AirModel, add, cross, foilRim, norm, ringAngle, sub, wingFace, type Surf } from '../../air/build.ts';
import { c, duct, gearLeg, light, store } from '../../air/details.ts';
import { hands } from '../../air/cockpit.ts';
import { NATO } from '../../air/dials.ts';
import type { CabinDial } from '../../air/interior.ts';
import { fold, leg, racked } from '../../air/live.ts';
import { facing, gauge, screen } from '../../air/panel.ts';
import type { PageSpec } from '../../air/pages.ts';

type P2 = [number, number];
const WHITE = 0xc9ccc9, GREEN = '#59e08c', NOSE: [number, number] = [0.146, 0.274], TAU = Math.PI * 2;
const smooth = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
const hump = (x: number, z: number, upper: boolean) => {
  if (!upper) return 0;
  const w = 2.3 + 1.1 * smooth((8 - z) / 3) - 1.2 * smooth((-1 - z) / 7), u = Math.min(1, Math.abs(x) / w);
  return 0.92 * smooth((8.1 - z) / 2.3) * (1 - smooth((3 - z) / 11.5)) * (1 - u * u) ** 2;
};
const height = (x: number, z: number) => {
  const w = L.wing, ax = Math.abs(x);
  let i = 0;
  while (i < w.length - 2 && w[i + 1].le[0] < ax) i++;
  const f = foilAt(w, i + (ax - w[i].le[0]) / (w[i + 1].le[0] - w[i].le[0]));
  return foilPoint(f, Math.max(0, Math.min(1, (f.le[2] - z) / f.c)), 1)[1] + hump(ax, z, true);
};
const top = (x0 = 0, z0 = 0): Surf => (u, v) => {
  const x = x0 + u, z = z0 + v, e = 0.03, y = height(x, z);
  return { p: [x, y, z], n: norm(cross(sub([x, height(x, z + e), z + e], [x, y, z]), sub([x + e, height(x + e, z), z], [x, y, z]))) };
};
const PANES: P2[][] = [
  [[0.05, 7.5], [1.14, 7.2], [1.02, 6.3], [0.05, 6.42]],
  [[1.24, 7.14], [2.02, 6.4], [1.72, 5.72], [1.12, 6.26]],
];
const grow = (p: P2[], k: number): P2[] => {
  const m = p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0] as P2);
  return p.map((q) => { const l = Math.hypot(q[0] - m[0], q[1] - m[1]); return [m[0] + (q[0] - m[0]) * (1 + k / l), m[1] + (q[1] - m[1]) * (1 + k / l)]; });
};
const nacelle = body([
  [2.5, 0.95, 1.38, 0.74, 0.5, 3.4], [1.4, 0.96, 1.5, 0.78, 0.6, 3], [-0.6, 0.85, 1.56, 0.66, 0.6, 2.7], [-2.6, 0.62, 1.5, 0.46, 0.6, 2.7], [-4.5, 0.42, 1.32, 0.24, 0.5, 3],
], 3.72);

function airframe(b: AirBuilder): void {
  const centre = L.wing.slice(0, 2), lap = foilAt(L.wing, 0.985), outer = [{ ...lap, tc: lap.tc * 0.995 }, ...L.wing.slice(1)];
  b.both(() => {
    const bays = wingBays(b, L.wing, [
      { at: [0, 0.42], over: NOSE, open: 1.55 },
      { at: [3.02, 4.75], over: [0.178, 0.41], open: 1.6, to: 0.35, depth: 0.75 },
      { at: [0.14, 1], over: [0.31, 0.64], open: -1.4, depth: 0.95, bombs: true }, { at: [1, 1.86], over: [0.31, 0.64], open: 1.4, depth: 0.95, bombs: true },
    ], WHITE);
    b.wing(centre, { surf: 'wing', seg: 36, step: 0.32, bump: hump, ...bays.skin, controls: [{ name: 'elevator', from: 0.06, to: 1.7, hinge: 0.93, gain: 0.3 }] });
    bays.close();
    b.wing(outer, {
      surf: 'wing', seg: 18, step: 0.9, cuts: [6.6, 10.8, 15.2, 20, 22],
      controls: [{ name: 'elevator', from: 8.8, to: 12.9, hinge: 0.85, gain: 0.3 }, { name: b.mirrored ? 'aileron_r' : 'aileron_l', from: 13.1, to: 17.3, hinge: 0.74, gain: -0.3 }],
    });
    b.loft(nacelle, { surf: 'nacelle', seg: 10, step: 0.5, range: [0, 2] });
    jaws(b, nacelle, 2.5, 0.62);
  });
  const r = foilRim(L.wing, 0, 0.42, ...NOSE, -1), h = r.length / 2, other = r.map((p): V3 => [-p[0], p[1], p[2]]);
  b.well([...other.slice(1, h).reverse(), ...r, ...other.slice(h, -1).reverse()], [0, 0.6, 0], c(WHITE), c(0x9a9d99));
}
function jaws(b: AirBuilder, n: Body, z: number, ext: number) {
  const s = n[n.length - 1], N = 24, at = (i: number, k: number): V3 => { const p = secPoint(s, ringAngle(s, 0.2 + (1.6 * i) / N)); return [p[0] * k + s.x * (1 - k), p[1] * k + s.y * (1 - k), z]; };
  const e = (i: number) => ext * (1 - Math.abs(((i / N) * 2) % 1 - 0.5) * 2);
  for (let i = 0; i < N; i++) {
    const a = at(i, 1), d = at(i + 1, 1), a2 = at(i, 0.965), d2 = at(i + 1, 0.965);
    const fa: V3 = [a[0], a[1] - 0.05 * e(i), z + e(i)], fd: V3 = [d[0], d[1] - 0.05 * e(i + 1), z + e(i + 1)];
    b.poly([a, d, fd, fa], add(a, [0, 5, 0]), {});
    b.poly([a2, d2, fd, fa], [s.x, s.y - 5, z], c(0x24272a));
  }
}
function markings(b: AirBuilder): void {
  b.mark(wingFace(L.wing, 15.5, -3.6, 1), 'usafDark', 1.3, { lift: 0.012 });
  b.both(() => {
    if (b.mirrored) b.mark(wingFace(L.wing, 15.5, -3.6, -1), 'usafDark', 1.3, { lift: 0.012 });
    b.mark(wingFace(L.wing, 6.9, -4.6, 1), 'noStepLow', 0.16, { lift: 0.012 });
    b.mark(top(2.62, 4.9), 'spirit', 0.24, { turn: b.mirrored ? 1.2 : -1.2, lift: 0.012 });
  });
}
export function buildB2(def: AirDef): AirModel {
  const b = new AirBuilder(), low = def.gearHeight;
  airframe(b);
  markings(b);
  b.outer(() => b.both(() => {
    for (const p of PANES) {
      const q = grow(p, 0.09);
      b.decal(top(), [{ tris: [[q[0]!, q[1]!, q[2]!], [q[0]!, q[2]!, q[3]!]], color: 0x202326 }], 3, 0.012);
      b.decal(top(), [{ tris: [[p[0]!, p[1]!, p[2]!], [p[0]!, p[2]!, p[3]!]], color: 0x2a2a22, a: 0 }], 3, 0.02);
    }
  }));
  b.both(() => {
    duct(b, nacelle, 2.5, 2.2, { shrink: 0.955, lipR: 0.02, wall: c(0x565b5e) });
    duct(b, nacelle, -4.5, 0.9, { front: false, shrink: 0.94, wall: c(0x55504a) });
    light(b, [25.7, 0.12, b2Edge(25.7).le - 0.25], b.mirrored ? 0x30e060 : 0xff3020, 0.05);
    const mount: V3 = [3.85, -0.45, 1.35], axle: V3 = [3.85, 0.5 - low, 1.1], f = fold(sub(axle, mount), [0, 0.02, 1]);
    b.own(leg(f.angle), mount, f.axis, () => {
      gearLeg(b, mount, axle, 0.5, 0.36, { wheels: 4, inset: 0.29, dia: 0.13 });
      for (const x of [-0.24, 0.24]) b.rod(c(0xb9bdbb), [3.85 + x, -0.6, 2.9], [3.85 + x * 0.3, -1.5, 1.32], 0.05);
    }, 'gear');
    for (const z of [2.6, -0.95]) b.own(racked(1), [0, 0, 0], [0, 1, 0], () => {
      b.rod(c(0x8f9390, 0.5), [1, -0.36, z + 1.6], [1, -0.36, z - 1.6], 0.14, 0.14, 12);
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + TAU / 8; store(b, 'mk84', [1 + Math.cos(a) * 0.42, -0.36 + Math.sin(a) * 0.36 - 0.02, z]); }
    });
  });
  const mount: V3 = [0, -0.6, 6.55], axle: V3 = [0, 0.4 - low, 6.35], f = fold(sub(axle, mount), [0, 0.02, -1]);
  b.own(leg(f.angle), mount, f.axis, () => {
    gearLeg(b, mount, axle, 0.4, 0.24, { wheels: 2, inset: 0.2, dia: 0.1 });
    b.rod(c(0xb9bdbb), [0, -0.7, 5.3], [0, -1.6, 6.42], 0.045);
    for (const x of [-0.13, 0.13]) b.sphere({ mat: 'glow', color: 0x8f938c }, [x, -1.5, 6.62], 0.08, [1, 1, 0.5], 14);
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
  const x = steps(0, 2.4, 0.1), z = steps(4.6, 8.4, 0.1);
  b.cabin = {
    id: 'b2', reach: 2.1, shape: { fuselage: [], glass: [], panel: { o, n: s(0, 0).n }, roof: { x, z, y: z.map((q) => x.map((p) => height(p, q))), panes: PANES } }, dials,
    moves: { ...hands(0.2, 0.22, [-0.2, 0.38], 0.25), stick_r: (v) => [-v.stick.x * 0.2, 0, v.stick.z * 0.22] },
  };
}
