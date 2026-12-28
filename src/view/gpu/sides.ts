/** Triangles of one shape that all look along the same axis of it (+x, +z, -x, -z, +y, -y), or any way (6). The eye can see them only from beyond `low`, metres along that axis. */
export interface Side { start: number; count: number; way: number; low: number; }

const ANY = 6, ORDER = [0, 1, 2, 3, ANY, 4, 5], AXIS = [0, 2, 0, 2, 1, 1], SIGN = [1, 1, -1, -1, 1, -1], SLACK_M = 0.01, SHORT = 36;
export const MOST_SIDES = 16;

function wayOf(at: ArrayLike<number>, a: number, b: number, c: number): number {
  for (let k = 0; k < 3; k++) {
    if (at[a + k] !== at[b + k] || at[a + k] !== at[c + k]) continue;
    const u = (k + 1) % 3, v = (k + 2) % 3, turn = (at[b + u] - at[a + u]) * (at[c + v] - at[a + v]) - (at[b + v] - at[a + v]) * (at[c + u] - at[a + u]);
    if (turn !== 0) return (k === 0 ? 0 : k === 2 ? 1 : 4) + (turn > 0 ? 0 : k === 1 ? 1 : 2);
  }
  return ANY;
}
/** Sorts the triangles of a part of an index by the way they look; those of one way keep their order. */
export function bySide(index: Uint16Array | Uint32Array, at: ArrayLike<number>, from: number, to: number): Side[] {
  const lists: number[][] = ORDER.map(() => []), low = ORDER.map(() => Infinity), out: Side[] = [];
  for (let i = from; i < to; i += 3) {
    const a = index[i] * 3, way = wayOf(at, a, index[i + 1] * 3, index[i + 2] * 3);
    lists[way].push(index[i], index[i + 1], index[i + 2]);
    if (way !== ANY) low[way] = Math.min(low[way], SIGN[way] * at[a + AXIS[way]]);
  }
  let start = from;
  for (const way of ORDER) {
    const list = lists[way];
    if (!list.length) continue;
    index.set(list, start);
    out.push({ start, count: list.length, way, low: way === ANY ? -Infinity : low[way] });
    start += list.length;
  }
  return out;
}
/** One bit for each side the eye can see, given in the shape's own metres. A short hidden side between is drawn along: a gap costs a drawing call. */
export function facing(sides: readonly Side[], x: number, y: number, z: number): number {
  let bits = 0, on = false;
  for (let i = 0; i < sides.length; i++) {
    const { way, low, count } = sides[i], v = way === 0 ? x : way === 1 ? z : way === 2 ? -x : way === 3 ? -z : way === 4 ? y : -y;
    on = way === ANY || v > low - SLACK_M || (on && count < SHORT);
    if (on) bits |= 1 << i;
  }
  return bits;
}
export const runsIn = (bits: number): number => { let n = 0; for (let b = bits & ~(bits << 1); b; b &= b - 1) n++; return n; };
export const partsIn = (bits: number): number => { let n = 0; for (let b = bits; b; b &= b - 1) n++; return n; };
