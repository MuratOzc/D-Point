import type { Way } from '../play/input/pad/Pad.ts';

export interface Box { left: number; top: number; right: number; bottom: number; }
const gap = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, b0 - a1, a0 - b1);
const shared = (a0: number, a1: number, b0: number, b1: number) => (Math.min(a1, b1) - Math.max(a0, b0)) / Math.max(1, Math.min(a1 - a0, b1 - b0));
/** The nearest box in a direction, or -1. Boxes that stand above each other are never a step to the side, and the other way round. */
export function nextBox(from: Box, all: readonly Box[], way: Way): number {
  const side = way === 'left' || way === 'right', sign = way === 'left' || way === 'up' ? -1 : 1, mid = (b: Box, along: boolean) => (along === side ? b.left + b.right : b.top + b.bottom) / 2;
  let best = -1, least = Infinity;
  all.forEach((b, i) => {
    const on = (mid(b, true) - mid(from, true)) * sign, [a0, a1, b0, b1] = side ? [from.left, from.right, b.left, b.right] : [from.top, from.bottom, b.top, b.bottom], [c0, c1, d0, d1] = side ? [from.top, from.bottom, b.top, b.bottom] : [from.left, from.right, b.left, b.right];
    const across = gap(c0, c1, d0, d1);
    if (on < 4 || (across > 0 && shared(a0, a1, b0, b1) > 0.5)) return;
    const cost = gap(a0, a1, b0, b1) + on * 0.1 + across * 2.6 + Math.abs(mid(b, false) - mid(from, false)) * 0.12;
    if (cost < least) { least = cost; best = i; }
  });
  return best;
}
