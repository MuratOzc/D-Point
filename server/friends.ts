import type { Team } from '../src/core/types/ids.ts';
import { otherSide, type Wish } from '../src/net/sides.ts';

export interface Sided { id: string; team: Team; wish: Wish; friend: string | null; }

export function evenOut<T extends Sided>(seats: T[]): T[] {
  const byId = new Map(seats.map((s) => [s.id, s])), moved = new Set<T>();
  const root = (s: T) => {
    const seen = new Set([s.id]);
    for (let at = s; ;) {
      const f = at.friend === null ? undefined : byId.get(at.friend);
      if (!f || f.team !== s.team || seen.has(f.id)) return at.id;
      seen.add(f.id);
      at = f;
    }
  };
  const groups = new Map<string, T[]>();
  for (const s of seats) { const r = root(s), g = groups.get(r); if (g) g.push(s); else groups.set(r, [s]); }
  for (;;) {
    const blue = seats.filter((s) => s.team === 'blue').length, gap = Math.abs(2 * blue - seats.length), big = 2 * blue > seats.length ? 'blue' : 'red';
    const chosen = (g: T[]) => g.filter((s) => s.wish === big).length;
    const able = [...groups.values()].filter((g) => g[0].team === big && g.length < gap).sort((a, b) => chosen(a) - chosen(b) || Math.abs(gap - 2 * a.length) - Math.abs(gap - 2 * b.length));
    if (gap < 2 || !able.length) return [...moved];
    for (const s of able[0]) { s.team = otherSide(big); if (moved.has(s)) moved.delete(s); else moved.add(s); }
  }
}
