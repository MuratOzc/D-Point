import { Rng, lerp } from '../../../core/math.ts';

type P3 = [x: number, y: number, z: number];
export interface Strand { at: Float32Array; bright: (f: number) => number; from: number; to: number; limb: boolean; }
export interface Channel { ground: boolean; heart: P3; strands: Strand[]; }

/** The open land around a map is drawn at this height; a bolt that ended above it would hang in the air. */
export const FOOT_Y = -40;
const LOW_Y = 35, MAIN = 9, FLAT = 0.4;

function crooked(a: P3, b: P3, halvings: number, bend: number, rng: Rng, flat = 1): Float32Array {
  const n = 1 << halvings, at = new Float32Array((n + 1) * 3);
  at.set(a, 0);
  at.set(b, n * 3);
  for (let step = n; step > 1; step >>= 1) {
    for (let i = 0; i < n; i += step) {
      const p = i * 3, q = (i + step) * 3, m = (i + step / 2) * 3, dx = at[q] - at[p], dy = at[q + 1] - at[p + 1], dz = at[q + 2] - at[p + 2], long = dx * dx + dy * dy + dz * dz || 1;
      let x = rng.next() - 0.5, y = rng.next() - 0.5, z = rng.next() - 0.5;
      const along = (x * dx + y * dy + z * dz) / long;
      x -= along * dx; y -= along * dy; z -= along * dz;
      const u = rng.next(), off = bend * (0.5 + 1.4 * u * u) * Math.sqrt(long / (x * x + y * y + z * z || 1)), f = rng.range(0.38, 0.62);
      at[m] = at[p] + dx * f + x * off;
      at[m + 1] = at[p + 1] + dy * f + y * off * flat;
      at[m + 2] = at[p + 2] + dz * f + z * off;
    }
  }
  return at;
}

export function boltChannel(x: number, z: number, base: number): Channel {
  const rng = new Rng(Math.imul(Math.round(x), 73856093) ^ Math.imul(Math.round(z), 19349663)), strands: Strand[] = [];
  const ground = !rng.chance(Math.hypot(x, z) > 3500 ? 0.45 : 0.25), flat = ground ? 1 : FLAT;
  const line = (a: P3, b: P3, halvings: number, bright: Strand['bright'], from: number, to: number, limb: boolean) => {
    const s: Strand = { at: crooked(a, b, halvings, limb ? 0.15 : 0.12, rng, flat), bright, from, to, limb };
    strands.push(s);
    return s;
  };
  const height = base - FOOT_Y, way = rng.range(0, Math.PI * 2), lean = ground ? rng.range(0.1, 0.45) * height : rng.range(500, 1100), dx = Math.sin(way) * lean, dz = Math.cos(way) * lean;
  const top: P3 = ground ? [x + dx, base + 160, z + dz] : [x + dx, base + rng.range(-70, 30), z + dz], end: P3 = ground ? [x, FOOT_Y, z] : [x - dx, base + rng.range(-130, 10), z - dz];
  const reach = Math.hypot(top[0] - end[0], top[1] - end[1], top[2] - end[2]), main = line(top, end, MAIN, ground ? () => 1 : (f) => Math.sin(Math.PI * f) ** 0.7, 0, 1, false);

  const grow = (of: Strand, f: number, most: number, bright: number, halvings: number, forks: number) => {
    const n = of.at.length / 3 - 1, i = Math.round(f * n) * 3, a: P3 = [of.at[i], of.at[i + 1], of.at[i + 2]];
    if (a[1] < LOW_Y + 40) return;
    const back = Math.max(0, i - 3 * (n >> 3)), hx = a[0] - of.at[back], hz = a[2] - of.at[back + 2];
    const turn = Math.atan2(hx, hz) + rng.range(0.5, 1.9) * (rng.chance(0.5) ? 1 : -1), dip = ground ? rng.range(0.35, 1.15) : rng.range(1.25, 1.75);
    const long = Math.min(most, (a[1] - LOW_Y) / Math.max(Math.cos(dip), 0.05)), drop = Math.cos(dip) * long, side = Math.sin(dip) * long;
    const b: P3 = [a[0] + Math.sin(turn) * side, a[1] - drop, a[2] + Math.cos(turn) * side], from = lerp(of.from, of.to, f), s = line(a, b, halvings, (g) => bright * (1 - g), from, from + long / reach, true);
    for (let k = 0; k < forks; k++) grow(s, rng.range(0.12, 0.8), long * rng.range(0.22, 0.5), bright * rng.range(0.4, 0.7), Math.max(3, halvings - 1), Math.max(0, forks - 2));
  };
  const count = 5 + rng.int(5);
  for (let k = 0; k < count; k++) {
    const f = lerp(0.2, 0.9, (k + rng.next()) / count);
    grow(main, f, reach * rng.range(0.14, 0.42) * (1.15 - 0.5 * f), rng.range(0.22, 0.6), 6, 1 + rng.int(3));
  }
  if (ground && rng.chance(0.2)) {
    const i = Math.round(rng.range(0.3, 0.6) * (1 << MAIN)), turn = rng.range(0, Math.PI * 2), away = rng.range(90, 280), from = i / (1 << MAIN);
    line([main.at[i * 3], main.at[i * 3 + 1], main.at[i * 3 + 2]], [x + Math.sin(turn) * away, FOOT_Y, z + Math.cos(turn) * away], 8, () => 0.75, from, 1, false);
  }
  return { ground, heart: ground ? [top[0], base + 60, top[2]] : [x, base + 60, z], strands };
}
