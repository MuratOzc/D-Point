/** Triangles too thin for the picture. Runs of an index are sorted from wide to thin, so that a far thing is drawn with the first of them only. */
export const WIDTHS = 18;
const LEAST_M = 0.02, LOSS = 0.3;

/** A triangle thinner than this share of a pixel is left out; 0 draws all. */
export const fine = { pixels: 0 };

/** Twice the area of a triangle, and its longest side. */
function spread(at: ArrayLike<number>, a: number, b: number, c: number): readonly [area: number, side: number] {
  const ux = at[b] - at[a], uy = at[b + 1] - at[a + 1], uz = at[b + 2] - at[a + 2], vx = at[c] - at[a], vy = at[c + 1] - at[a + 1], vz = at[c + 2] - at[a + 2];
  return [Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx), Math.max(1e-6, Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(at[c] - at[b], at[c + 1] - at[b + 1], at[c + 2] - at[b + 2]))];
}
/** How thin a triangle is. */
export function across(at: ArrayLike<number>, a: number, b: number, c: number): number { const [area, side] = spread(at, a, b, c); return area / side; }
/** The step of a width, not rounded; from step k on a run keeps the triangles that are at least as wide. */
export const stepOf = (metres: number): number => 2 * Math.log2(metres / LEAST_M) + 1;

/** Sorts a run, those of one step in their old order, and gives for each step how many corners it keeps. What is all thin, like a post, stays: a run never loses more than a third of its surface. */
export function byWidth(index: Uint16Array | Uint32Array, at: ArrayLike<number>, start: number, count: number): Uint32Array {
  const was = index.slice(start, start + count), steps = new Uint8Array(count / 3), kept = new Uint32Array(WIDTHS), areas = new Float64Array(WIDTHS);
  for (let t = 0; t < steps.length; t++) {
    const [area, side] = spread(at, was[t * 3] * 3, was[t * 3 + 1] * 3, was[t * 3 + 2] * 3), s = steps[t] = Math.max(0, Math.min(WIDTHS - 1, Math.floor(stepOf(area / side))));
    kept[s] += 3;
    areas[s] += area;
  }
  for (let k = WIDTHS - 2; k >= 0; k--) kept[k] += kept[k + 1];
  const next = Array.from(kept, (_, k) => start + (kept[k + 1] ?? 0));
  for (let t = 0; t < steps.length; t++) { const o = next[steps[t]]; next[steps[t]] = o + 3; index[o] = was[t * 3]; index[o + 1] = was[t * 3 + 1]; index[o + 2] = was[t * 3 + 2]; }
  const all = areas.reduce((a, b) => a + b, 0);
  for (let k = 1, lost = areas[0]; k < WIDTHS; lost += areas[k++]) if (lost > all * LOSS) kept[k] = kept[k - 1];
  return kept;
}
