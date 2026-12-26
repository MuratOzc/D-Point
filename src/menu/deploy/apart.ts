export interface Spot { left: number; top: number; }
export function apart(at: readonly Spot[], gap: number): Spot[] {
  const out = at.map((p) => ({ ...p }));
  for (let n = 0, moved = true; moved && n < 60; n++) {
    moved = false;
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      const a = out[i], b = out[j], d = Math.hypot(b.left - a.left, b.top - a.top);
      if (d > gap - 0.5) continue;
      const turn = d > 0.01 ? Math.atan2(b.top - a.top, b.left - a.left) : j * 2.4, push = (gap - d) / 2;
      a.left -= Math.cos(turn) * push; a.top -= Math.sin(turn) * push;
      b.left += Math.cos(turn) * push; b.top += Math.sin(turn) * push;
      moved = true;
    }
  }
  return out;
}
