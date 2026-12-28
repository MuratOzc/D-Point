import type { V3 } from '../../../core/types/ids.ts';
import type { Wall } from '../../../world/structures/types.ts';
import { onWall } from './face.ts';
import { unit, type Shell } from './shell.ts';
import { surf, type Surf, type WallLook } from './surfaces.ts';
import { dice, type P2 } from './torn.ts';

const STEP = 0.4, ARC = 3, STONE_H = 0.31;
const DRESS = surf('trim', { slot: 'trim' });
const DRESSED: ReadonlySet<string> = new Set(['stone', 'fieldstone', 'ashlar']);
const add = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

export const dressed = (look: WallLook, quoins: boolean) => quoins || DRESSED.has(look.out.layer);

export class Wear {
  private readonly w: Wall;
  private readonly most: number;
  constructor(w: Wall, look: WallLook) {
    this.w = w;
    this.most = w.trim || w.bend || w.inner || look.tear !== 'block' && look.out.layer !== 'adobe' || look.trim.layer === 'timber' ? 0 : look.out.layer.startsWith('brick') ? 0.035 : look.out.layer === 'adobe' ? 0.16 : look.out.slot === 'wall' && DRESSED.has(look.out.layer) ? 0.05 : 0.13;
  }
  private at(y: number, end: number) { return this.most * (0.35 + 0.65 * dice(this.w.o[0], this.w.o[1], end, Math.round(y * 50))()); }
  line(a: P2, b: P2): P2[] {
    const n = this.most ? Math.max(1, Math.round(Math.abs(b[1] - a[1]) / STEP)) : 1;
    return Array.from({ length: n + 1 }, (_, i): P2 => (i === 0 ? a : i === n ? b : [a[0], a[1] + ((b[1] - a[1]) * i) / n]));
  }
  front([s, y]: P2): P2 {
    if (!this.most) return [s, y];
    const L = this.w.length;
    return s < 0.02 ? [this.at(y, 0), y] : s > L - 0.02 ? [L - this.at(y, 1), y] : [s, y];
  }
  /** False where the corner stays sharp. */
  round(k: Shell, line: readonly P2[], end: number, u0: number, T: number, s: Surf, spall: boolean): boolean {
    if (!this.most) return false;
    const { w } = this, side = end < 0 ? 0 : 1, n: V3 = [w.n[0], 0, w.n[1]], u: V3 = [w.u[0] * end, 0, w.u[1] * end], corner = side ? w.length : 0;
    const rail = (i: number) => line.map(([, y]) => {
      const r = this.at(y, side), t = (Math.min(i, ARC) / ARC) * (Math.PI / 2), into = r * (1 - Math.sin(t)), d = i > ARC ? T : r * (1 - Math.cos(t));
      return { p: onWall(w, corner - end * into, y, d), n: unit(add([n[0] * Math.cos(t), 0, n[2] * Math.cos(t)], u, Math.sin(t))), uv: [u0 + corner - end * into + end * d, y] as P2 };
    });
    for (let i = 0; i <= ARC; i++) {
      const a = rail(i), b = rail(i + 1), all = [...a, ...b];
      k.band(a.map((q) => q.p), b.map((q) => q.p), s, { uv: all.map((q) => q.uv), n: all.map((q) => q.n), face: unit(add(a[0]!.n, b[0]!.n, 1)), spall });
    }
    return true;
  }
}

function pillow(k: Shell, at: (a: number, y: number, o: number) => V3, out: V3, along: V3, a0: number, a1: number, y0: number, y1: number, proud: number, soft: number, s: Surf) {
  const b = soft, up: V3 = [0, 1, 0], mix = (a: number, y: number): V3 => unit(add(add(out, along, a), up, y)), m = b * 0.3;
  const face: [number, number][] = [[a0 + b, y0 + b], [a1 - b, y0 + b], [a1 - b, y1 - b], [a0 + b, y1 - b]], rim: [number, number, number][] = [[a0 + m, y0, 0], [a1, y0, 0], [a1, y1, 0], [a0 + m, y1, 0]];
  const front = face.map(([a, y]) => at(a, y, proud)), uv = face.map(([a, y]): P2 => [a, y]);
  k.poly(front, s, { face: out, uv });
  const back = rim.map(([a, y], i) => at(a, y, i % 3 ? -0.01 : proud - m)), lip: V3[] = [mix(-1, -0.4), mix(0.9, -0.9), mix(0.9, 0.9), mix(-1, 0.4)];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    k.poly([back[i]!, back[j]!, front[j]!, front[i]!], s, { face: unit(add(lip[i]!, lip[j]!, 1)), n: [lip[i]!, lip[j]!, out, out], uv: [[rim[i]![0], rim[i]![1]], [rim[j]![0], rim[j]![1]], uv[j]!, uv[i]!], ao: i % 2 ? 1 : 0.8 });
  }
}

export function quoins(k: Shell, w: Wall, end: number, y0: number, y1: number, room: number, worn: boolean) {
  const n = Math.max(1, Math.round((y1 - y0) / STONE_H)), h = (y1 - y0) / n, front: V3 = [w.n[0], 0, w.n[1]], side: V3 = [w.u[0] * end, 0, w.u[1] * end], T = w.thick;
  for (let i = 0; i < n; i++) {
    const y = y0 + i * h, rnd = dice(w.o[0], w.o[1], end, y), long = Math.round(y / h) % 2 === 0, proud = 0.028 + (worn ? 0.022 * rnd() : 0.01), l1 = Math.min(room, (long ? 0.52 : 0.3) + 0.06 * (rnd() - 0.5)), l2 = Math.min(T, long ? 0.3 : 0.5), tone = 0.72 + 0.26 * rnd(), s = { ...DRESS, c: [tone, tone * 1.12, tone * 1.42] as const }, soft = worn ? 0.02 + 0.014 * rnd() : 0.02, e = end < 0 ? 0 : w.length, lo = y + 0.007, hi = y + h - 0.007;
    if (l1 < 0.12) continue;
    pillow(k, (a, v, o) => onWall(w, e - end * a, v, -o), front, [-side[0], 0, -side[2]], -proud, l1, lo, hi, proud, soft, s);
    pillow(k, (a, v, o) => onWall(w, e + end * o, v, a), side, [-front[0], 0, -front[2]], -proud, l2, lo, hi, proud, soft, s);
  }
}
