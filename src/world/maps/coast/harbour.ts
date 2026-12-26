import type { V3 } from '../../../core/types/ids.ts';
import { CLUTTER, type ClutterKind } from '../../props/clutter.ts';
import { alongX, lerp, local, type Pt } from '../../terrain/grid.ts';
import { hash2 } from '../../terrain/noise.ts';
import type { Scatter } from '../../design/scatter.ts';
import { SEASIDE } from '../../props/seaside.ts';
import type { BuildingShape } from '../../structures/index.ts';
import { airfield, bunker, landmark, skin, works } from './houses.ts';
import { QUAY_Y, RAIL_X, type Layout } from './layout.ts';
import { BREAKWATER, MOLE_HALF, SOUTH_MOLE } from './shore.ts';
import { set } from './town.ts';

const W = -Math.PI / 2, E = Math.PI / 2, WAGON = CLUTTER.wagon.half;
const SHIPS = [
  { x: -893, z: -80.6, yaw: 0, hull: [54, 5, 8], foot: -3.6, house: [8, 5.2, 6.6], u: -4, v: 0 },
  { x: -811, z: -158, yaw: E, hull: [49, 4.4, 7.2], foot: -3.4, house: [7, 5, 6], u: -36, v: 1 },
  { x: -1012, z: 455, yaw: 1.15, hull: [46, 4.6, 7.4], foot: -5.6, house: [7, 5, 6], u: -30, v: 2 },
] as const;

export class Harbour {
  private readonly s: Scatter;
  private readonly L: Layout;
  constructor(s: Scatter, L: Layout) { this.s = s; this.L = L; }
  private put(shape: BuildingShape, x: number, z: number, yaw: number, soft = 0, gap = 1) { return this.s.building(shape, x, z, yaw, { gap, margin: 0.8, soft, shore: -20, skin: shape.name === 'gru' ? undefined : { ...skin(Math.round(x + z)), wall: undefined } }); }
  build() {
    const crane = landmark.crane();
    for (const z of [-196, -132, 86, 152]) this.put(crane, -790.5, z, 0);
    for (const x of [-858, -932]) this.put(crane, x, -61, W);
    this.put(works('silos'), -776, 24, 0);
    this.put(works('magazzino'), -606, -176, W, 3, 3); this.put(works('magazzino'), -593, -122, W, 3, 3); this.put(works('magazzino'), -588, -66, W, 3, 3);
    this.put(works('magazzino'), -600, 150, W, 3, 3); this.put(works('dogana'), -588, 42, W, 3, 3); this.put(works('magazzino'), -588, 96, W, 3, 3);
    this.put(works('shed'), -712, 126, 0); this.put(works('shed'), -712, 158, Math.PI); this.put(works('shed'), -662, 124, E);
    this.put(works('pescheria'), -770, 190, W);
    this.put(works('squero'), -706, 208, Math.PI); this.put(works('squero'), -676, 206, Math.PI);
    this.put(works('capitaneria'), -776, -8, W);
    for (const [i, z] of [56, 64.5, 73, 81.5].entries()) this.put(airfield.tank(), i & 1 ? -766 : -774.5, z, 0);
    this.capes();
    this.beachWorks();
  }
  private capes() {
    const { s } = this;
    this.put(landmark.light(), -1216, -905, 2.4, 6);
    this.put(landmark.keep(), -1200, 905, 0.4, 6);
    this.put(landmark.curtain(18, 5), -1186, 931, 0.2, 3); this.put(landmark.curtain(18, 5), -1184, 880, Math.PI - 0.15, 3); this.put(landmark.curtain(18, 5), -1167, 922, E + 0.25, 3);
    this.put(landmark.pierLight(), -1099.6, 27, 0);
    s.building(bunker(), -962, -700, W + 0.4, { gap: 1, soft: 6 }); s.building(bunker(), -1018, 790, W - 0.5, { gap: 1, soft: 6 });
  }
  private beachWorks() {
    const { s, L } = this;
    for (const [z, d, shape] of [[486, 56, works('lido')], [328, 40, bunker()], [634, 40, bunker()], [712, 50, bunker()], [390, 40, works('pagliara')], [404, 42, works('pagliara')]] as const) {
      let x = -1100;
      while (L.natural(x, z) < d && x < -600) x += 1;
      const t = (L.natural(x, z + 6) - L.natural(x, z - 6)) / 12;
      s.building(shape, x, z, W + Math.asin(Math.max(-0.9, Math.min(0.9, t))), { gap: 0.6, soft: 5, shore: 10, skin: skin(z) });
    }
  }
  dress() {
    this.edges();
    this.ships();
    this.containers();
    this.yard();
    this.cargo();
    this.batteries();
    this.beach();
  }
  private thing(kind: ClutterKind, x: number, z: number, yaw: number, variant?: number) { return this.s.thing(kind, x, z, yaw, { variant, shore: -20, gap: 0.6, margin: 0.2 }) !== null; }
  private edges() {
    const { s } = this, rng = s.rng, half = SEASIDE.quayside.half;
    const wall = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number, top: number = QUAY_Y) => {
      const len = Math.hypot(bx - ax, bz - az), n = Math.round(len / 12), yaw = Math.atan2(nx, nz);
      for (let k = 0; k < n; k++) {
        const f = (k + 0.5) / n, x = lerp(ax, bx, f) + nx * 0.9, z = lerp(az, bz, f) + nz * 0.9;
        s.add({ kind: 'quayside', x, z, yaw, half: [len / n / 2, half[1], half[2]], hp: SEASIDE.quayside.hp, variant: rng.chance(0.07) ? 2 : k % 3 === 1 ? 1 : 0, y: top });
        if (k % 2 === 0) set(s, 'bollard', x - nx * 2.1, z - nz * 2.1, 0, { shore: -9 });
      }
    };
    wall(-800, -226, -800, -70, -1, 0); wall(-800, -30, -800, 218, -1, 0);
    wall(-800, -70, -982, -70, 0, -1); wall(-982, -30, -800, -30, 0, 1); wall(-982, -70, -982, -30, -1, 0);
    const blocks = (pts: readonly Pt[], out: number, kind: 'tetrapod' | 'rock') => {
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], len = Math.hypot(b.x - a.x, b.z - a.z), nx = ((b.z - a.z) / len) * out, nz = (-(b.x - a.x) / len) * out;
        for (let t = 0; t < len; t += 2.7) for (const [q, y] of [[MOLE_HALF + 1, 1.5], [MOLE_HALF + 3.6, 0], [MOLE_HALF + 6.2, -1.6]] as const) {
          const f = (t + rng.range(-0.5, 0.5)) / len, x = lerp(a.x, b.x, f) + nx * q, z = lerp(a.z, b.z, f) + nz * q, r = rng.range(1, 1.7);
          if (rng.chance(0.08)) continue;
          if (kind === 'rock') s.add({ kind, x, z, yaw: rng.range(0, 6), half: [r * 1.2, r * 0.8, r], solid: true, variant: rng.int(5), scale: r, y: Math.min(y - 0.6, -0.28 * r) });
          else s.add({ kind, x, z, yaw: rng.range(0, 6), half: [...SEASIDE.tetrapod.half], hp: SEASIDE.tetrapod.hp, variant: rng.int(3), y: y + rng.range(-0.3, 0.3) });
        }
      }
    };
    for (const [pts, half, side] of [[BREAKWATER, MOLE_HALF, 1], [SOUTH_MOLE, MOLE_HALF - 1.5, -1]] as const) for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], len = Math.hypot(b.x - a.x, b.z - a.z), nx = ((b.z - a.z) / len) * side, nz = (-(b.x - a.x) / len) * side;
      wall(a.x + nx * half, a.z + nz * half, b.x + nx * half, b.z + nz * half, nx, nz, QUAY_Y + 0.7);
    }
    blocks(BREAKWATER, -1, 'tetrapod');
    blocks(SOUTH_MOLE, 1, 'rock');
  }
  private ships(): void {
    const { s } = this;
    for (const q of SHIPS) {
      const c = Math.cos(q.yaw), n = -Math.sin(q.yaw), half: V3 = [...q.hull];
      s.add({ kind: 'ship', x: q.x, z: q.z, yaw: q.yaw, half, variant: q.v, y: q.foot });
      s.add({ kind: 'ship', x: q.x + c * q.u, z: q.z + n * q.u, yaw: q.yaw, half: [...q.house], variant: 3 + q.v, y: q.foot + 2 * q.hull[1] - 0.4 });
      s.mark(q.x, q.z, q.yaw, q.hull[0], q.hull[2]);
    }
    for (const [x, z, yaw, v] of [[-805.6, 24, E, 0], [-805.2, 44, E + 0.03, 1], [-806, 64, E - 0.04, 2], [-812, 122, E + 0.1, 1], [-805.6, 142, E, 0], [-805.4, 200, E + 0.05, 2], [-842, 214.6, 0.06, 0], [-866, 215.2, 0, 1], [-905, 213, -0.3, 3], [-900, -22.6, 0.02, 2], [-934, -23.2, 0, 1]] as const) this.float('trawler', x, z, yaw, v, -1.25);
    for (const [x, z, v] of [[-1128, 78, 0], [-1010, 196, 1], [-1190, 170, 1], [-1300, 250, 0], [-1080, 330, 0]] as const) this.float('buoy', x, z, 0, v, -0.9);
  }
  private float(kind: 'trawler' | 'buoy', x: number, z: number, yaw: number, variant: number, y: number) { const c = SEASIDE[kind]; this.s.add({ kind, x, z, yaw, half: [...c.half], hp: c.hp, variant, y }); }
  private stack(x: number, z: number, yaw: number, high: number) {
    const { s } = this, rng = s.rng, c = SEASIDE.container;
    for (let k = 0; k < high; k++) s.add({ kind: 'container', x: x + (k ? rng.range(-0.08, 0.08) : 0), z: z + (k ? rng.range(-0.05, 0.05) : 0), yaw, half: [...c.half], hp: k < high - 1 ? Infinity : c.hp, variant: rng.chance(0.08) ? 6 : k === high - 1 && k === 0 && rng.chance(0.25) ? 5 : rng.int(5), y: QUAY_Y + k * 2 * c.half[1] - (k ? 0 : 0.03) });
  }
  private containers() {
    const rng = this.s.rng, block = (x: number, z: number, yaw: number, wide: number, long: number, most: number) => {
      if (!this.s.claim(x, z, yaw, long * 3.13, wide * 1.28, { gap: 0.8, margin: 0.3, shore: 1 })) return;
      const c = Math.cos(yaw), n = Math.sin(yaw);
      for (let a = 0; a < long; a++) for (let b = 0; b < wide; b++) {
        const u = (a - (long - 1) / 2) * 6.25, v = (b - (wide - 1) / 2) * 2.56;
        if (!rng.chance(0.1)) this.stack(x + u * c + v * n, z - u * n + v * c, yaw, Math.max(1, Math.min(most, 1 + rng.int(most + 1))));
      }
    };
    for (const [i, x] of [-771, -729, -709, -689, -668, -647, -629].entries()) for (const [k, z] of [-205, -174, -133, -102].entries()) {
      if (x > -640 && z < -160) continue;
      block(x + rng.range(-1, 1), z + rng.range(-1.5, 1.5), E, i === 0 || rng.chance(0.4) ? 2 : 3, 4 - ((i + k) & 1), rng.chance(0.3) ? 2 : 3);
    }
    for (const [x, z, yaw, w, l, m] of [[-768, -72, 0, 2, 1, 2], [-722, -66, 0, 2, 2, 2], [-690, -72, 0, 2, 2, 3], [-660, -66, 0, 3, 2, 2], [-628, -52, E, 2, 2, 2], [-722, -34, E, 2, 2, 2], [-700, -40, 0, 1, 1, 1], [-690, -20, 0, 2, 2, 2], [-662, -36, E, 2, 2, 2], [-640, -20, 0, 1, 2, 2], [-722, 2, E, 3, 2, 2], [-698, 8, 1.1, 1, 1, 1], [-676, 0, 0, 1, 1, 1], [-650, 8, E, 2, 2, 2], [-628, 14, 0, 1, 2, 1], [-712, 32, 0, 2, 2, 3], [-684, 34, -0.5, 1, 1, 1], [-664, 44, 0, 2, 2, 2], [-636, 38, E, 2, 1, 2], [-722, 62, E, 2, 2, 2], [-692, 62, 0, 2, 2, 2], [-658, 74, E, 2, 2, 2], [-630, 70, 0, 2, 1, 2], [-722, 92, 0, 2, 2, 2], [-690, 92, 0, 1, 2, 1], [-890, -44, 0, 1, 2, 1], [-908, -40, 0, 2, 2, 2], [-832, -39, 0, 1, 2, 2], [-954, -40, 0.2, 1, 1, 1], [-640, 184, 0, 2, 2, 2], [-730, 186, E, 1, 2, 1], [-744, 198, 0.3, 1, 1, 1]] as const) block(x, z, yaw, w, l, m);
  }
  private fence(): void {
    const { s, L } = this, pts: Pt[] = [];
    for (let z = -232; z <= 226; z += 9) pts.push({ x: -557.5 - L.bend(z), z });
    for (let i = 1; i < pts.length; i++) if (![0, 122, -134].some((z) => Math.abs((pts[i].z + pts[i - 1].z) / 2 - z) < 13)) s.run([pts[i - 1], pts[i]], { piece: 4.5, keep: 0.9, gap: 0.2, put: (x, z, yaw) => { s.add({ kind: 'wall', x, z, yaw, half: [2.28, 0.85, 0.24], crushT: 28, hp: 1.1, variant: 2 }); } });
    for (const [x, z, yaw] of [[-694, 190, 0.3], [-686, 176, 1.7], [-656, 200, 0.1], [-642, 168, 1.4]] as const) { const c = SEASIDE.trawler; if (s.claim(x, z, yaw, c.half[0], c.half[2], { gap: 0.6, margin: 0.3 })) s.add({ kind: 'trawler', x, z, yaw, half: [...c.half], hp: c.hp, variant: s.rng.int(4), y: QUAY_Y + 0.15 }); }
  }
  private yard() {
    const { s } = this, rng = s.rng;
    const wagon = (x: number, z: number, yaw: number, v: number) => { const c = WAGON; if (s.free(x, z, yaw, c[0], c[2], -9)) { s.add({ kind: 'wagon', x, z, yaw, half: [...c], hp: 4, variant: v }); s.mark(x, z, yaw, c[0], c[2] + 0.4); } };
    for (const [k, z] of [-208, -199.2, -190.4, -166, -157.2, -26, -17.2, -8.4, 60, 68.8, 77.6, 150, 158.8].entries()) wagon(RAIL_X, z, E, k % 3);
    for (const [k, z] of [20, 28.8, 37.6, 46.4].entries()) wagon(RAIL_X + 5.4, z, E, (k + 1) % 3);
    for (const x of [-872, -880.8, -920]) wagon(x, -50, 0, 0);
    this.fence();
    for (const [kind, x, z, yaw, v] of [['lorry', -676, -84, 0.2, 0], ['lorry', -628, -8, 1.4, 2], ['lorry', -706, 58, 0.1, 1], ['lorry', -730, 142, 1.5, 0], ['lorry', -640, 104, 1.6, 1], ['hulk', -662, 40, 2.1, 0], ['hulk', -720, -52, 0.6, 2], ['car', -620, 66, 1.4, 4], ['car', -618, 72, 1.5, 1], ['fieldgun', -770, -34, W, 0], ['fieldgun', -768, 12, W, 1], ['tractor', -698, 86, 0.5, 0]] as const) this.thing(kind, x, z, yaw, v);
    for (const [x, z, yaw] of [[-694, -6, 0], [-690.8, -6, 0], [-676, -34, E], [-650, 34, E], [-646.4, 36, 0], [-728, -2, E], [-728, 1.3, E], [-774, -36, E], [-774, -32.6, E], [-772, 9, E], [-772, 15, E], [-660, -26, 0.4], [-640, -70, 0.1]] as const) this.thing('sandbags', x, z, yaw, rng.int(3));
    for (let k = 0; k < 420; k++) {
      const x = rng.range(-796, -590), z = rng.range(-222, 216), q = rng.next(), yaw = rng.range(0, 3);
      if (this.L.quay(x, z) < 3) continue;
      const n = q < 0.45 ? 1 + rng.int(4) : 0;
      for (let i = 0; i < n; i++) { const r = rng.range(0.4, 0.8), px = x + rng.range(-2, 2), pz = z + rng.range(-2, 2); if (s.claim(px, pz, yaw, r, r, { gap: 0.6, margin: 0.1 })) s.add({ kind: 'crate', x: px, z: pz, yaw, half: [r, r, r], crushT: 4, hp: 0.45, variant: rng.int(4) }); }
      if (q > 0.45 && q < 0.8) for (let i = 0; i < 3; i++) this.thing('barrel', x + rng.range(-1.2, 1.2), z + rng.range(-1.2, 1.2), yaw);
      if (q > 0.93) this.thing('boat', x, z, yaw);
    }
    for (const z of [-219, -153, -84, 14, 108, 176]) for (const x of [-783, -738, -678, -620]) this.thing('lamp', x + rng.range(-3, 3), z, 0, 1);
  }
  private cargo() {
    const { s } = this, rng = s.rng;
    const cases = (x: number, z: number, yaw: number, nu: number, nv: number, r: number) => {
      if (!s.claim(x, z, yaw, nu * r * 1.1, nv * r * 1.1, { gap: 0.8, margin: 0.2, shore: 1 })) return;
      const v = rng.int(4);
      for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) {
        const p = local(x, z, yaw, (a - (nu - 1) / 2) * r * 2.12, (b - (nv - 1) / 2) * r * 2.12), high = rng.chance(0.14) ? 0 : rng.chance(0.42) ? 2 : 1;
        for (let k = 0; k < high; k++) s.add({ kind: 'crate', x: p.x, z: p.z, yaw: yaw + rng.range(-0.06, 0.06), half: [r, r, r], crushT: 4, hp: 0.45, variant: v, lift: k * 2 * r });
      }
    };
    for (const [x, z, yaw, nu, nv, r] of [
      [-775, -40, 0.05, 4, 3, 0.8], [-776, -20, -0.04, 5, 2, 0.7], [-779, 70, 0.08, 3, 3, 0.8], [-778, 104, 0, 4, 3, 0.75], [-776, 134, E, 5, 2, 0.8], [-779, 168, 0.06, 3, 4, 0.7], [-778, -108, 0, 3, 3, 0.85], [-777, -150, 0.05, 4, 2, 0.8], [-778, -186, E, 4, 3, 0.7],
      [-764, 40, E, 4, 2, 0.8], [-735, 60, 0.1, 4, 3, 0.75], [-722, 84, 0, 5, 2, 0.8], [-690, 72, 0.4, 3, 3, 0.7], [-654, 78, 0, 4, 3, 0.8], [-632, 40, E, 4, 2, 0.75], [-706, 186, 0.1, 4, 2, 0.8], [-740, 184, 0, 3, 3, 0.75], [-622, 126, E, 4, 2, 0.7], [-612, 178, 0.2, 4, 3, 0.8], [-908, -36, 0, 5, 2, 0.75], [-954, -64, 0, 4, 2, 0.8], [-834, -36, 0, 4, 2, 0.8],
    ] as const) cases(x + rng.range(-1, 1), z + rng.range(-1, 1), yaw, nu, nv, r);
    for (const [x, z, yaw, n] of [[-781, 4, E, 3], [-760, 84, 0, 4], [-738, 104, E, 3], [-684, 100, 0, 3], [-640, 140, 0, 4], [-662, 184, E, 3], [-726, -18, E, 2], [-616, 8, 0, 3], [-604, -20, E, 3], [-870, -64, 0, 3]] as const) for (let k = 0; k < n; k++) { const p = local(x, z, yaw, 0, k * 2.6); this.thing('woodpile', p.x, p.z, yaw); }
    for (const [x, z, yaw, v] of [[-790, -28, 0.1, 0], [-768, 118, 1.5, 1], [-690, 30, 0.4, 2], [-676, -14, 1.2, 0], [-744, 172, 0.2, 1], [-632, 84, 1.5, 2], [-600, -150, 0.1, 0], [-604, 208, 0.8, 1]] as const) this.thing('lorry', x, z, yaw, v);
    for (const e of [1, -1]) {
      for (const [kind, x, z, yaw] of [['boat', -582, 13, 0.3], ['boat', -581, 17.5, 0.2], ['stall', -596, 16, E], ['stall', -596, 22, E], ['cart', -574, 24, 1.2], ['stall', -604, 14, E], ['sandbags', -611, 8.5, E], ['bench', -570, 12, W], ['lamp', -588, 8.4, 0], ['lamp', -612, 24, 0]] as const) this.thing(kind, x, z * e, yaw * e);
      for (const x of [-575, -589, -603]) if (s.claim(x, 9.8 * e, 0, 0.6, 0.6, { gap: 0.5, margin: 0.2 })) s.plant('palm', x, 9.8 * e, { scale: rng.range(0.85, 1.1) });
    }
    for (const [x, z] of [[-783, -6], [-783, 54], [-783, 120], [-776, -166], [-700, -48], [-650, 8], [-630, 156]] as const) for (let k = 0; k < 7; k++) this.thing('barrel', x + (k % 4) * 0.95, z + (k >> 2) * 0.95, k, k % 3);
  }
  private batteries() {
    const { s } = this, rng = s.rng;
    for (const [x, z, face, side] of [[-1160, -872, 4.7, -1], [-1122, -846, 4.9, -1], [-1098, -906, 4.5, -1], [-1150, 872, 4.6, 1], [-1108, 912, 4.7, 1], [-1080, 862, 4.4, 1]] as const) {
      this.thing('fieldgun', x, z, face, 0);
      for (let k = 0; k < 9; k++) { const a = face + (k - 4) * 0.52, r = 6.2; this.thing('sandbags', x + Math.sin(a) * r, z + Math.cos(a) * r, a, k & 1); }
      for (let k = 0; k < 5; k++) { const a = face + Math.PI + (k - 2) * 0.4, r = rng.range(8, 13), q = rng.range(0.4, 0.7), px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (s.claim(px, pz, a, q, q, { gap: 0.4, margin: 0.2 })) s.add({ kind: 'crate', x: px, z: pz, yaw: a, half: [q, q, q], crushT: 4, hp: 0.45, variant: rng.int(4) }); }
      this.thing('tent', x + 19, z - 12 * side, face + 0.2);
      this.thing(rng.chance(0.5) ? 'lorry' : 'hulk', x + 22, z + 9 * side, rng.range(0, 3), 1);
    }
  }
  private beach() {
    const { s, L } = this, rng = s.rng;
    const at = (z: number, d: number): Pt & { yaw: number } => {
      let x = -1150;
      while (L.natural(x, z) < d && x < -600) x += 0.5;
      const t = Math.max(-0.9, Math.min(0.9, (L.natural(x, z + 6) - L.natural(x, z - 6)) / 12));
      return { x, z, yaw: Math.asin(-t) };
    };
    for (const [z, d, v, k, a] of [[352, 6, 0, 1.15, 0.1], [398, 11, 1, 1, -0.3], [436, 3, 0, 1.45, 0.05], [474, 9, 2, 1, 0.5], [528, 5, 1, 1.35, -0.12], [566, 12, 0, 1, 0.24], [604, 2, 2, 1.45, -0.5], [646, 8, 1, 1.15, 0.1], [684, 5, 0, 1, -0.2]] as const) { const p = at(z, d); set(s, 'lander', p.x, p.z, p.yaw + a, { variant: v, scale: k, wade: true, lift: v === 2 ? -0.7 : -0.25 }); }
    for (let z = 326; z < 716; z += 7.5) for (const d of [15, 23]) {
      if (rng.chance(0.24)) continue;
      const p = at(z + rng.range(-2, 2) + (d > 20 ? 3.6 : 0), d + rng.range(-1.5, 1.5));
      if (s.free(p.x, p.z, 0, 1.2, 1.2)) { s.add({ kind: 'hedgehog', x: p.x, z: p.z, yaw: rng.range(0, 3), half: [0.85, 0.7, 0.85], crushT: 50, hp: 4, variant: rng.int(2) }); s.mark(p.x, p.z, 0, 1, 1); }
    }
    for (const [z, d, v] of [[418, 27, 0], [588, 30, 2], [668, 24, 1]] as const) { const p = at(z, d); this.thing('hulk', p.x, p.z, p.yaw + rng.range(-0.6, 0.6), v); }
    for (let z = 440; z < 468; z += 2.7) { const p = at(z, 46); set(s, 'cabin', p.x, p.z, p.yaw + W, {}); }
    for (let z = 506; z < 548; z += 2.7) { const p = at(z, 46); if (!rng.chance(0.15)) set(s, 'cabin', p.x, p.z, p.yaw + W, {}); }
    for (let k = 0; k < 46; k++) { const p = at(rng.range(425, 560), rng.range(26, 40)); set(s, 'parasol', p.x, p.z, rng.range(0, 6), { scale: rng.range(0.85, 1.1) }); }
    for (const z of [300, 306, 311.5, 366, 372, 377]) { const p = at(z, rng.range(18, 26)); this.thing('boat', p.x, p.z, p.yaw + rng.range(-0.3, 0.3)); }
    const line: Pt[] = [];
    for (let z = 318; z <= 716; z += 9) line.push(at(z, 52));
    s.run(line, { piece: 4.4, keep: 0.93, gap: 0.5, put: (x, z, yaw) => { s.add({ kind: 'wall', x, z, yaw, half: [2.25, 0.7, 0.3], crushT: 40, hp: 1.6, variant: 2 }); } });
    for (let i = 1; i < line.length; i += 3) {
      const a = line[i - 1], b = line[i], yaw = alongX(b.x - a.x, b.z - a.z);
      for (const e of [-1.6, 1.6]) this.thing('sandbags', b.x - 2 + Math.cos(yaw) * e, b.z - Math.sin(yaw) * e, yaw, rng.int(3));
    }
    for (let k = 0; k < 64; k++) {
      const r = (i: number) => hash2(k, 40 + i, s.plan.seed), p = at(k & 3 ? lerp(296, 720, r(0)) : lerp(-606, -528, r(0)), 6 + 13 * r(1)), high = s.t.height(p.x, p.z), f = 0.55 + 0.5 * r(2), yaw = p.yaw + E + (r(3) - 0.5) * 1.1;
      if (high > 0.55 && high < 3.2 && s.claim(p.x, p.z, yaw, 3.2 * f, 0.5, { shore: 0, margin: 0.2 })) s.plant('log', p.x, p.z, { yaw, scale: f, variant: k % 3 });
    }
  }
}
