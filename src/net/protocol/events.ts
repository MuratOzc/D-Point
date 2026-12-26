import type { SimEvent } from '../../core/types/events.ts';
import type { ShellTable } from './shells.ts';

export const compact = (v: unknown): unknown => {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : 0;
  if (Array.isArray(v)) return v.map(compact);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, compact(x)]));
  return v;
};
export const packEvent = (e: SimEvent, table: ShellTable): unknown => compact('shell' in e && e.shell ? { ...e, shell: table.ref(e.shell) } : e);
export const unpackEvent = (e: unknown, table: ShellTable): SimEvent | null => {
  const o = e as { shell?: number };
  if (typeof o.shell !== 'number') return e as SimEvent;
  const shell = table.get(o.shell);
  return shell && ({ ...o, shell } as unknown as SimEvent);
};
