/** Judges what stands on a flat screen: nothing here knows the game. */
export interface Box { x: number; y: number; w: number; h: number; }
export interface Shown extends Box { text: string; size: number; }
export interface Edges { left: number; top: number; right: number; bottom: number; }

const DARK = 70;
const say = (b: Box) => `at ${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.w)}x${Math.round(b.h)}`;
export const shared = (a: Box, b: Box): number => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
export const outside = (b: Box, screen: Edges, slack = 1): boolean => b.x < screen.left - slack || b.y < screen.top - slack || b.x + b.w > screen.right + slack || b.y + b.h > screen.bottom + slack;

/** Texts drawn over each other or over the edge of the screen. The same words twice at one place are a shadow, not a fault. */
export function textFaults(list: readonly Shown[], screen: Edges): string[] {
  const seen = list.filter((t) => t.text.trim() && t.x + t.w > screen.left && t.x < screen.right && t.y + t.h > screen.top && t.y < screen.bottom), out: string[] = [];
  for (const t of seen) if (outside(t, screen, 2)) out.push(`text cut off by the screen: "${t.text}" ${say(t)}`);
  for (const [i, a] of seen.entries()) for (const b of seen.slice(i + 1)) if (a.text !== b.text && shared(a, b) > 0.2 * Math.min(a.w * a.h, b.w * b.h)) out.push(`texts over each other: "${a.text}" and "${b.text}" ${say(a)}`);
  return [...new Set(out)];
}
/** Patches of pure black, pure white or pink. No light in the game makes one: a material, a picture or a number is missing. */
export function patchFaults(data: Uint8ClampedArray, w: number, h: number, least = 400): string[] {
  const kind = new Uint8Array(w * h), out: string[] = [], stack: number[] = [];
  let light = 0;
  for (let i = 1; i < data.length; i += 4) light += data[i]!;
  const dark = light / kind.length < DARK, few = dark ? kind.length * 0.02 : least;
  for (let i = 0; i < kind.length; i++) {
    const r = data[i * 4]!, g = data[i * 4 + 1]!, b = data[i * 4 + 2]!;
    kind[i] = Math.max(r, g, b) <= (dark ? 0 : 3) ? 1 : Math.min(r, g, b) >= 252 ? 2 : r > 200 && b > 200 && g < 60 ? 3 : 0;
  }
  for (let i = 0; i < kind.length; i++) {
    const k = kind[i]!;
    if (!k) continue;
    let n = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
    kind[i] = 0;
    stack.push(i);
    while (stack.length) {
      const at = stack.pop()!, x = at % w, y = (at - x) / w;
      n++;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (const to of [x > 0 ? at - 1 : -1, x < w - 1 ? at + 1 : -1, at - w, at + w]) if (to >= 0 && to < kind.length && kind[to] === k) { kind[to] = 0; stack.push(to); }
    }
    if (n >= (k === 1 ? few : least)) out.push(`${['', 'black', 'white', 'pink'][k]} patch, ${((n / kind.length) * 100).toFixed(1)} % of the picture, from ${Math.round((x0 / w) * 100)}%,${Math.round((y0 / h) * 100)}% to ${Math.round(((x1 + 1) / w) * 100)}%,${Math.round(((y1 + 1) / h) * 100)}%`);
  }
  return out;
}
/** Pixels that jump in one step and are calm before and after: something came or went at once. Per step the share of the picture. */
export function pops(pictures: readonly Uint8ClampedArray[], jump = 40, calm = 10): number[] {
  const n = pictures[0]?.length ?? 0, out: number[] = [];
  for (let k = 1; k < pictures.length - 2; k++) {
    const [a, b, c, d] = pictures.slice(k - 1, k + 3) as [Uint8ClampedArray, Uint8ClampedArray, Uint8ClampedArray, Uint8ClampedArray];
    let bad = 0;
    for (let i = 0; i < n; i++) if (Math.abs(c[i]! - b[i]!) > jump && Math.abs(b[i]! - a[i]!) < calm && Math.abs(d[i]! - c[i]!) < calm) bad++;
    out.push(bad / n);
  }
  return out;
}
/** Pixels that turn back and forth from picture to picture: brightness of three in a row, in 0 to 255. */
export function flickers(pictures: readonly Uint8ClampedArray[], w: number, jump = 20): { share: number; worst: { x: number; y: number; times: number } | null; map: Uint8Array } {
  const n = pictures[0]?.length ?? 0, map = new Uint8Array(n);
  for (let k = 2; k < pictures.length; k++) {
    const a = pictures[k - 2]!, b = pictures[k - 1]!, c = pictures[k]!;
    for (let i = 0; i < n; i++) { const up = b[i]! - a[i]!, down = c[i]! - b[i]!; if (up * down < 0 && Math.min(Math.abs(up), Math.abs(down)) > jump) map[i]!++; }
  }
  let bad = 0, most = 0, at = -1;
  for (let i = 0; i < n; i++) { if (map[i]! > 1) bad++; if (map[i]! > most) { most = map[i]!; at = i; } }
  return { share: n ? bad / n : 0, worst: at < 0 ? null : { x: at % w, y: Math.floor(at / w), times: most }, map };
}
