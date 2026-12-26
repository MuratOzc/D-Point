import type { Changes, StatChange, StatWire } from './messages.ts';

function alike(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (!Array.isArray(a) || !Array.isArray(b)) return JSON.stringify(a) === JSON.stringify(b);
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (!alike(a[i], b[i])) return false;
  return true;
}
export function changes<T extends object>(was: T, now: T): Changes<T> | null {
  let out: Changes<T> | null = null;
  for (const k in now) if (!alike(was[k] ?? null, now[k] ?? null)) (out ??= {} as Changes<T>)[k] = now[k] ?? null;
  for (const k in was) if (!(k in now) && was[k] !== undefined) (out ??= {} as Changes<T>)[k] = null;
  return out;
}
export function statChange(was: StatWire, now: StatWire): StatChange | null {
  const { own: a, ...x } = was, { own: b, ...y } = now, all = changes(x, y), own = a && b && changes(a, b);
  return all || own ? { ...all, id: now.id, ...(own && { own }) } : null;
}
export const applyChange = (s: StatWire, c: StatChange): StatWire => ({ ...s, ...c, own: s.own && { ...s.own, ...c.own } }) as StatWire;
