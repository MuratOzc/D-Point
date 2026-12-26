import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import { PZ4H, PZ4H_APRON, PZ4H_APRON_LOW, PZ4H_CUPOLA, PZ4H_MANTLET, PZ4H_SKIRT, PZ4H_TURRET, pz4hFront, pz4hHalf, pz4hSkirtX } from '../../../../content/ww2/germany/panzer4h.ts';
import { pz4Rear } from '../../../../content/ww2/germany/pz4.ts';
import { ringOf } from '../../../../content/ww2/shape.ts';
import type { VehicleModel } from '../../kit.ts';
import { brake, linkRack, mg34Barrel, paste } from '../german.ts';
import { crossBars, digits, stamp } from '../marks.ts';
import { spareLink } from '../running.ts';
import { shieldSkin, Shop } from '../shop.ts';
import { clip, rolled } from '../stow.ts';
import { PZ4_FENDER, PZ4_SPARE, pz4BowGun, pz4EngineHatch, pz4Fenders, pz4GlacisHatches, pz4LateRunning, pz4RearEnd, pz4TowHook, pz4Visor } from './pz4.ts';

const HALF = Math.PI / 2, FENDER = PZ4_FENDER;
const { wide: W, roof: ROOF, brow, flare, ledge, tail } = PZ4H;

function bow(s: Shop) {
  const front = (y: number) => pz4hFront(y);
  pz4Visor(s, [0.55, 1.41, front(1.41)]);
  for (const x of [0.52, 0.58]) s.lathe('hull', 'dark', [[0.013, 0.004], [0, 0.004]], [x, 1.555, front(1.555)], 8);
  pz4BowGun(s, [-0.58, 1.415, front(1.415)]);
  s.weld([-1.018, brow, front(brow) + 0.004], [1.018, brow, front(brow) + 0.004], 0.011).weld([-0.9, 0.92, 2.644], [0.9, 0.92, 2.644], 0.013).weld([-1, 1.172, 1.745], [1, 1.172, 1.745], 0.011);
  s.at([0, 1.045, 2.19], [0.271, 0, 0], () => {
    pz4GlacisHatches(s);
    linkRack(s, [0, 0.03, -0.17], [0, HALF, 0], 7, 0.124, () => { spareLink(s, PZ4_SPARE); });
    for (const x of [-0.47, 0.47]) s.slab('paint', [x, 0.05, -0.17], [0.03, 0.09, 0.3], 0.006);
    s.bolts([-0.8, 0.002, 0.41], [0.8, 0.002, 0.41], 7, [0, 1, 0], 0.013);
  });
  s.both(() => {
    pz4TowHook(s);
    s.weld([0.902, 0.42, 2.2], [0.902, 0.6, 2.56], 0.01).weld([0.902, 0.6, 2.56], [0.902, 0.92, 2.64], 0.01);
    s.weld([1.0, 1.18, 1.74], [1.018, brow, front(brow)], 0.012).weld([W, 1.2, flare], [W, ROOF, flare], 0.009).weld([1.018, brow, front(brow)], [W, ROOF, flare], 0.01).weld([W, ROOF, flare], [W, ROOF, -2], 0.01);
  });
}

function roof(s: Shop) {
  const slope = (ROOF - brow) / (pz4hFront(brow) - flare), at = (z: number) => ROOF - (z - flare) * slope;
  s.both((k) => {
    s.at([0.58, at(1.17), 1.17], [Math.atan(slope), 0, 0], () => {
      s.slab('paint', [0, 0.012, 0], [0.51, 0.026, 0.54], 0.012).turn('paint', [[0.068, 0.02], [0.068, 0.045], [0, 0.052]], 14, [0.04, 0, 0.04]).handle([-0.18, 0.024, -0.08], [-0.18, 0.024, 0.08], [0, 1, 0], 0.03);
      for (const x of [-0.16, 0.16]) s.rod('paint', [x - 0.055, 0.03, 0.28], [x + 0.055, 0.03, 0.28], 0.023, 8).slab('paint', [x, 0.03, 0.2], [0.05, 0.014, 0.16]);
    });
    const guard: [number, number][] = [[0.14, 0.88], [0.7, 0.735], [1.13, 0.26], [1.13, -0.62], [0.95, -0.94]];
    guard.slice(1).forEach(([x, z], i) => {
      const [x0, z0] = guard[i], l = Math.hypot(x - x0, z - z0);
      s.slab('paint', [(x + x0) / 2, ROOF + 0.014, (z + z0) / 2], [0.022, 0.05, l + 0.012], [0, Math.atan2(x - x0, z - z0), 0]);
    });
    s.eye([1.08, at(1.35) - 0.005, 1.35], [0, 0.3, 0], 0.035, 0.011);
    pz4EngineHatch(s, k);
    s.weld([W, ROOF, -2], [W, tail, pz4Rear(tail)], 0.01).weld([W, ledge, PZ4H.fire], [W, ledge, pz4Rear(ledge)], 0.009);
  });
  s.weld([-W, ROOF + 0.001, PZ4H.fire], [W, ROOF + 0.001, PZ4H.fire], 0.008);
  s.turn('cast', [[0.075, 0], [0.072, 0.022], [0.04, 0.03], [0, 0.032]], 14, [0.98, ROOF, -1.12]).turn('cast', [[0.06, 0], [0.056, 0.02], [0, 0.026]], 12, [-0.02, ROOF, -1.24]);
  s.slab('paint', [0.02, ROOF + 0.02, -1.8], [0.2, 0.05, 0.26]);
  rolled(s, [0.12, ROOF + 0.082, -2.2], 1.24, 0.09, [0.02, 0, 0], 'tarp', 2);
}

function skirts(s: Shop) {
  s.both((k) => {
    const x = (y: number, d = 0) => pz4hSkirtX(y) + d;
    s.path('paint', [[1.585, 1.52, 2.12], [1.6, 1.62, 1.55], [1.606, 1.7, 0.75], [1.606, 1.7, -1.5], [1.6, 1.6, -2.6]], 0.02, 6, 0.1, 2);
    for (const [z, y] of [[1.62, 1.61], [0.46, 1.7], [-0.92, 1.7], [-2.2, 1.63]] as const) {
      const w = pz4hHalf(z);
      s.rod('paint', [w - 0.01, Math.min(ROOF, y) - 0.03, z], [1.6, y, z], 0.017, 5).rod('paint', [w - 0.005, 1.32, z], [1.52, y - 0.05, z], 0.012, 4).block('paint', [w + 0.006, Math.min(ROOF, y) - 0.05, z], [0.014, 0.12, 0.1], 'XYyZz');
    }
    for (const z of [2.0, 1.33, 0.5, -0.73, -1.6, -2.2]) s.slab('paint', [1.53, FENDER - 0.02, z], [0.2, 0.012, 0.045]).slab('paint', [x(FENDER, -0.018), FENDER + 0.015, z], [0.012, 0.09, 0.045]);
    const cuts = [2.07, 1.215, 0.2285, -0.736, -1.7, -2.66];
    const along = (edge: [number, number][], z: number) => { for (let i = 0; i + 1 < edge.length; i++) { const [a, b] = [edge[i], edge[i + 1]]; if ((z - a[0]) * (z - b[0]) <= 1e-9) return a[1] + ((b[1] - a[1]) * (z - a[0])) / (b[0] - a[0]); } return edge[0][1]; };
    const high = PZ4H_SKIRT.slice(1, 5), low = [PZ4H_SKIRT[5], PZ4H_SKIRT[6], PZ4H_SKIRT[7], PZ4H_SKIRT[0]];
    const hung = (edge: [number, number][], out: number, bend: number): void => {
      const pts = edge.map(([z, y]): V3 => [x(y, out + bend * (1.7 - y)), y, z]);
      s.leaf('paint', pts, 0.007);
    };
    cuts.slice(1).forEach((z1, i) => {
      const z0 = cuts[i] - 0.006, z = z1 + 0.006, kink = high.filter((p) => p[0] < z0 - 0.01 && p[0] > z + 0.01), sink = low.filter((p) => p[0] < z0 - 0.01 && p[0] > z + 0.01), out = i % 2 ? 0.01 : 0, bend = [0.012, -0.008, 0.016, 0.004, -0.012][(i + (k < 0 ? 2 : 0)) % 5];
      hung([[z0, along(low, z0)], ...[[z, along(low, z)] as [number, number]].flatMap((p) => [...sink.slice().reverse(), p]), [z, along(high, z)], ...kink.slice().reverse(), [z0, along(high, z0)]], out, bend);
      for (const t of [0.2, 0.8]) {
        const q = z0 + (z - z0) * t, y = along(high, q);
        s.leaf('paint', [[x(y, out + 0.004), y - 0.07, q + 0.055], [x(y, out + 0.004), y - 0.07, q - 0.055], [x(y, out + 0.004), y + 0.035, q - 0.015], [x(y, out + 0.004), y + 0.035, q + 0.015]], 0.012, 0.012);
        for (const d of [-0.035, 0.035]) s.stud([x(y, out + 0.004), y - 0.05, q + d], [1, 0, 0], 0.011, 0.008);
        s.stud([x(y - 0.14, out + 0.002), y - 0.16, q], [1, 0, 0], 0.009, 0.006);
      }
      s.stud([x(FENDER, out), FENDER + 0.03, z0 - 0.09], [1, 0, 0], 0.013, 0.008);
    });
    hung([[2.56, 1.14], [2.3, 1.14], [2.24, 0.98], [2.076, 0.73], [2.076, 1.668], [2.56, 1.366]], 0.01, 0);
    for (const [z, y] of [[2.46, 1.24], [2.18, 1.24], [2.18, 1.5]] as const) s.stud([x(y, 0.01), y, z], [1, 0, 0], 0.012, 0.008);
  });
}

function stowage(s: Shop) {
  const f = FENDER + 0.035;
  s.tool('axe', [-1.2, f, 1.62], [0, Math.PI, 0]).tool('shovel', [-1.38, f, 0.95]).tool('jack', [-1.36, f - 0.02, -1.45]).tool('bar', [-1.4, f, -0.1]);
  s.slab('wood', [-1.36, f + 0.06, -1.95], [0.16, 0.16, 0.3], 0.01);
  for (const y of [1.33, 1.55]) s.lathe('hull', 'base', [[0, -0.32], [0.06, -0.32], [0.1, -0.3], [0.1, 0.28], [0.088, 0.31], [0, 0.32]], [-1.355, y, -0.35], 14);
  for (const z of [-0.55, -0.15]) s.slab('paint', [-1.35, 1.44, z], [0.22, 0.46, 0.025], 0.004);
  s.path('rubber', [[-1.355, 1.55, -0.66], [-1.34, 1.55, -0.8], [-1.26, 1.5, -1.0], [-1.18, 1.42, -1.06]], 0.045, 7, 0.4, 3);
  s.at([1.36, f + 0.17, 0.05], () => {
    for (const z of [0.24, -0.24]) s.spin('rubber', [[0.19, -0.07], [0.225, -0.06], [0.225, 0.05], [0.19, 0.06]], 20, [-0.01, 0.03, z]).spin('base', [[0.19, 0.045], [0.08, 0.01], [0.072, 0.05], [0, 0.055]], 14, [-0.01, 0.03, z]);
    s.slab('paint', [0.085, -0.02, 0], [0.01, 0.24, 1.0]).slab('paint', [-0.1, -0.02, 0], [0.01, 0.24, 1.0]).slab('paint', [-0.01, -0.13, 0], [0.2, 0.01, 1.0]);
  });
  s.at([1.27, f + 0.03, 1.55], () => { s.lathe('hull', 'red', [[0, -0.2], [0.05, -0.19], [0.058, -0.15], [0.058, 0.13], [0.03, 0.18], [0, 0.18]], [0, 0.03, 0], 10).rod('dark', [0, 0.03, 0.18], [0.03, 0.05, 0.24], 0.014, 6); clip(s, [0, -0.03, 0], [0, 0, 0], 0.1); });
  for (const [x, y] of [[1.33, 0], [1.38, 0]] as const) s.rod('wood', [x, f + y + 0.01, -0.85], [x, f + y + 0.01, -2.15], 0.02, 7).rod('steel', [x, f + y + 0.01, -2.15], [x, f + y + 0.01, -2.21], 0.024, 7);
  for (const z of [-1.1, -1.9]) clip(s, [1.355, FENDER + 0.005, z], [0, 0, 0], 0.13);
  s.cable([[-1.1, ROOF + 0.02, -1.15], [-1.12, ROOF + 0.02, -1.6], [-1.06, ROOF + 0.015, -1.98], [-0.5, ROOF + 0.005, -2.44], [0.9, ROOF + 0.005, -2.43], [1.12, ROOF + 0.02, -1.95], [1.12, ROOF + 0.02, -1.4]], 0.014);
}

function cupola(s: Shop) {
  const { at, r, h } = PZ4H_CUPOLA;
  s.at(at, () => {
    s.turn('cast', [[r + 0.045, -0.02], [r + 0.04, 0.022], [r + 0.012, 0.03], [r + 0.006, 0.05]], 30);
    for (let i = 0; i < 8; i++) s.stud([Math.cos(i * 0.7854) * (r + 0.026), 0.026, Math.sin(i * 0.7854) * (r + 0.026)], [0, 1, 0], 0.012);
    s.turn('cast', [[r - 0.012, 0.03], [r + 0.004, 0.085], [r + 0.004, 0.125], [r - 0.02, 0.14], [r - 0.02, 0.185], [r - 0.004, 0.198], [r - 0.045, 0.262], [r - 0.05, h], [r - 0.085, h]], 30);
    for (const a of [0, 1.2566, 2.5133, 3.7699, 5.0265]) s.at([0, 0, 0], [0, a, 0], () => {
      s.slab('cast', [0, 0.216, r - 0.03], [0.25, 0.055, 0.1], [-0.06, 0, 0], 0.014).slab('cast', [0, 0.103, r - 0.025], [0.25, 0.055, 0.1], [0.04, 0, 0], 0.014).block('dark', [0, 0.16, r - 0.055], [0.2, 0.07, 0.09], 'Z').block('lens', [0, 0.16, r - 0.006], [0.17, 0.03, 0.01], 'YZ');
      for (const x of [-0.115, 0.115]) s.block('cast', [x, 0.16, r - 0.035], [0.03, 0.17, 0.08], 'XxZ');
    });
    s.turn('paint', [[r - 0.09, h - 0.01], [r - 0.085, h + 0.012], [r - 0.1, h + 0.022], [0.12, h + 0.028], [0, h + 0.028]], 24);
    s.rod('paint', [-0.08, h + 0.02, -r + 0.07], [0.08, h + 0.02, -r + 0.07], 0.022, 8).slab('paint', [0, h + 0.03, -r + 0.16], [0.11, 0.012, 0.2], 0.004).handle([-0.06, h + 0.024, 0.14], [0.06, h + 0.024, 0.14], [0, 1, 0], 0.03);
    s.turn('dark', [[r + 0.01, h - 0.03], [r + 0.022, h - 0.018], [r + 0.01, h - 0.006], [r - 0.002, h - 0.018], [r + 0.01, h - 0.03]], 20);
    for (let i = 0; i < 6; i++) s.at([0, 0, 0], [0, 0.6 + i * 1.0472, 0], () => { s.slab('dark', [0, h - 0.018, r - 0.02], [0.02, 0.014, 0.06]); });
  });
}

function turret(s: Shop) {
  const [lo, hi] = PZ4H_TURRET.map(ringOf) as [V3[], V3[]], n = lo.length;
  s.turn('steel', [[0.84, -0.004], [0.84, 0.035]], 32);
  for (const i of [0, 2, 3, n - 1, n - 3, n - 4]) s.weld(lo[i], hi[i], 0.011);
  for (const i of [0, 1, 2, n - 1, n - 2, n - 3]) s.weld(hi[i], hi[(i + 1) % n], 0.009);
  cupola(s);
  s.turn('cast', [[0.135, 0], [0.13, 0.026], [0.115, 0.03], [0.09, 0.062], [0, 0.066]], 16, [-0.3, 0.612, 0.29]);
  s.at([0.36, 0.612, 0.3], [0.125, 0, 0], () => { s.turn('paint', [[0.06, 0], [0.06, 0.02], [0.045, 0.03], [0, 0.034]], 14); });
  s.at([0.53, 0.33, 0.842], [-0.19, 0, 0], () => {
    s.lathe('turret', 'cast', [[0.105, 0], [0.1, 0.03], [0.062, 0.062], [0, 0.068]], [0, 0, 0], [0, 0, 0.3], 5).slab('lens', [0, 0.004, 0.066], [0.06, 0.012, 0.008]);
  });
  s.lathe('turret', 'cast', [[0.075, 0], [0.07, 0.03], [0.045, 0.045], [0, 0.05]], [-0.56, 0.32, 0.842], [-0.19, 0, 0], 14);
  s.both((k) => {
    s.eye([0.62, 0.575, 0.63], [0, 0.5, 0], 0.036, 0.013).eye([0.46, 0.65, -0.62], [0, -0.6, 0], 0.036, 0.013);
    const p = lo[2], q = lo[3], u = hi[2], w = hi[3], c: V3 = [(p[0] + q[0] + u[0] + w[0]) / 4 + 0.006, (p[1] + q[1] + u[1] + w[1]) / 4, (p[2] + q[2] + u[2] + w[2]) / 4], yaw = HALF + Math.atan2(p[0] - q[0], p[2] - q[2]);
    s.at(c, [0, yaw, 0], () => {
      s.at([0, 0, 0], [-0.4, 0, 0], () => {
        for (const x of [-0.17, 0.17]) s.slab('paint', [x, 0, 0.012], [0.32, 0.46, 0.028], 0.01);
        s.slab('cast', [0.17, 0.06, 0.04], [0.16, 0.08, 0.04]).slab('lens', [0.17, 0.06, 0.062], [0.1, 0.014, 0.006]).turn('cast', [[0.04, 0], [0.035, 0.02], [0, 0.026]], 12, [-0.17, 0.05, 0.03]).handle([-0.04, -0.06, 0.026], [-0.04, 0.06, 0.026], [0, 0, 1], 0.03);
        for (const x of [-0.33, 0.33]) for (const y of [-0.15, 0.15]) s.rod('paint', [x, y - 0.045, 0.024], [x, y + 0.045, 0.024], 0.02, 5);
      });
    });
    for (const [a, b] of [[[1.03, 0.495, 0.72], [0.65, 0.585, 0.63]], [[1.15, 0.55, 0.12], [0.66, 0.655, 0.0]], [[1.12, 0.57, -0.92], [0.44, 0.655, -0.62]]] as [V3, V3][]) {
      s.rod('paint', a, b, 0.014, 6).turn('paint', [[0.03, -0.008], [0.03, 0.012], [0, 0.016]], 9, [b[0], b[1], b[2]]);
      if (k > 0) s.rod('steel', [b[0], b[1], b[2]], [b[0], b[1] + 0.024, b[2]], 0.011, 6);
    }
  });
  s.at([0, 0.13, -1.13], () => {
    const round = (w: number, d: number): [number, number][] => [[-w, 0.02], ...[180, 205, 232, 270, 308, 335, 360].map((a): [number, number] => { const r = (a * Math.PI) / 180; return [Math.cos(r) * w, -d * 0.42 + Math.sin(r) * d * 0.58]; }), [w, 0.02]];
    s.extrude('turret', 'paint', round(0.57, 0.44).map(([x, z]): [number, number] => [x, z]).reverse(), 0.49, [0, 0.49, 0], [HALF, 0, 0], 0.008);
    s.extrude('turret', 'paint', round(0.585, 0.455).reverse(), 0.014, [0, 0.512, 0], [HALF, 0, 0], 0.004);
    for (const x of [-0.36, 0, 0.36]) s.rod('paint', [x - 0.05, 0.52, -0.05], [x + 0.05, 0.52, -0.05], 0.014, 6);
  });
  apron(s);
}

function apron(s: Shop) {
  const curve: [number, number, number][] = [...PZ4H_APRON.slice(0, 2), ...Array.from({ length: 11 }, (_, i): [number, number, number] => { const a = (i / 10) * HALF; return [Math.cos(a) * 1.2, -0.55 - Math.sin(a) * 1.1, 0.594]; })], y0 = PZ4H_APRON_LOW;
  const shell = new Shop();
  const wall = (to: Shop) => {
    curve.slice(1).forEach(([x1, z1, t1], i) => {
      const [x0, z0, t0] = curve[i], flat = i < 2;
      if (flat) { to.leaf('paint', [[x0, y0, z0], [x1, y0, z1], [x1, t1, z1], [x0, t0, z0]], 0.009); return; }
      to.leaf('paint', [[x0, y0, z0], [x1, y0, z1], [x1, t1, z1], [x0, t0, z0]], 0.009, 0.004);
    });
    to.leaf('paint', [[0.97, y0, 1.05], [0.97, 0.483, 1.05], [0.62, y0, 1.12]], 0.009);
  };
  shell.both(() => { wall(shell); });
  s.both(() => {
    wall(s);
    const strap = (x: number, z: number, yaw: number) => { s.at([x, 0.332, z], [0, yaw, 0], () => { s.slab('paint', [0, 0, 0.008], [0.05, 0.5, 0.008]); for (const y of [-0.2, 0, 0.2]) s.stud([0, y, 0.012], [0, 0, 1], 0.01, 0.006); }); };
    for (const z of [-0.1, -0.86]) {
      const a = z < -0.55 ? Math.asin((-0.55 - z) / 1.1) : 0, x = Math.cos(a) * 1.2;
      for (const y of [0.17, 0.48]) s.rod('paint', [x + 0.012, y - 0.05, z], [x + 0.012, y + 0.05, z], 0.017, 7).slab('paint', [x + 0.008, y, z + (z < -0.5 ? 0.06 : -0.06)], [0.012, 0.045, 0.13], [0, z < -0.5 ? 0.18 : 0, 0]);
    }
    strap(1.203, -0.485, HALF);
    s.handle([1.206, 0.3, -0.44], [1.206, 0.4, -0.44], [1, 0, 0], 0.03, 0.008).slab('dark', [1.206, 0.33, -0.2], [0.004, 0.03, 0.09]);
    strap(0.012, -1.652, Math.PI);
    s.path('paint', [[0.96, y0 + 0.03, 0.98], [1.18, y0 + 0.03, -0.05], [1.185, y0 + 0.03, -0.5]], 0.01, 5);
    s.rod('paint', [0.77, 0.12, 0.88], [0.95, 0.12, 1.02], 0.014, 6).rod('paint', [0.94, 0.12, -0.35], [1.19, 0.12, -0.42], 0.014, 6).rod('paint', [0.6, 0.12, -1.05], [0.78, 0.12, -1.36], 0.014, 6);
  });
  const skin = shell.part().get('paint')!, c = crossBars(0.27);
  for (const k of [1, -1]) {
    const n: V3 = [k, 0, 0.2], u: V3 = [0.2, 0, -k];
    stamp(s, 'white', c.white, [k * 1.0, 0.29, k > 0 ? 0.86 : 0.18], n, u, skin, 0.006);
    stamp(s, 'black', c.black, [k * 1.0, 0.29, k > 0 ? 0.86 : 0.18], n, u, skin, 0.006);
    stamp(s, 'red', digits('723', 0.27), [k * 1.05, 0.29, k > 0 ? 0.33 : 0.68], n, u, skin, 0.006);
  }
  stamp(s, 'white', c.white, [0.42, 0.33, -1.6], [0.1, 0, -1], [-1, 0, -0.1], skin, 0.006);
  stamp(s, 'black', c.black, [0.42, 0.33, -1.6], [0.1, 0, -1], [-1, 0, -0.1], skin, 0.006);
}

function gun(s: Shop, muzzle: number) {
  s.into('gun', () => {
    s.add('gun', 'cast', shieldSkin(PZ4H_MANTLET, 0.385, 0.04, 14, 7, -0.04));
    s.slab('cast', [0, 0, 0.35], [0.42, 0.285, 0.5], 0.045).slab('cast', [0, 0, 0.62], [0.45, 0.315, 0.05], 0.03);
    for (const x of [-0.19, 0.19]) for (const y of [-0.12, 0.12]) s.bolt([x, y, 0.645], [0, 0, 1], 0.017);
    s.lathe('gun', 'cast', [[0.15, 0.62], [0.146, 0.67], [0.118, 0.69], [0.115, 0.72], [0.113, 1.15], [0.104, 1.185], [0.07, 1.19]], 24);
    s.lathe('gun', 'cast', [[0.05, 0.1], [0.045, 0.175], [0.026, 0.18]], [-0.345, 0, 0], 14);
    mg34Barrel(s, [-0.345, 0, 0.15], [0, 0, 1], 0.24);
    s.slab('cast', [0.3, 0.03, 0.155], [0.075, 0.05, 0.03], 0.01).lathe('gun', 'dark', [[0.016, 0.172], [0, 0.172]], [0.3, 0.03, 0], 9);
  });
  s.lathe('barrel', 'paint', [[0.076, 1.12], [0.076, 1.3], [0.073, 1.33], [0.06, muzzle - 0.43], [0.06, muzzle - 0.38]], 22);
  brake(s, muzzle, 0.092, 0.0375, 0.4);
}

export function buildPanzer4H(def: GroundDef): VehicleModel {
  const s = new Shop();
  s.plates(def.plates, paste);
  bow(s);
  pz4Fenders(s);
  roof(s);
  skirts(s);
  stowage(s);
  pz4RearEnd(s);
  s.slab('paint', [W + 0.03, 1.56, -2.2], [0.06, 0.03, 0.1], 0.006).whip([W + 0.05, 1.575, -2.2], 2, 0.07);
  s.into('turret', () => { turret(s); });
  gun(s, def.gun.barrelLength);
  return {
    groups: s.build(),
    stains: [[-0.14, 1.27, -3.08, 0.42], [0, 2.05, 3.95, 0.32], [0.8, 1.15, -2.94, 0.2], [0.3, 1.7, -1.5, -0.3]],
    running: pz4LateRunning(),
  };
}
