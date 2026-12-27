import { store } from '../../play/store.ts';

type Run = (...a: unknown[]) => Promise<unknown>;
const Script = Object.getPrototypeOf(async () => {}).constructor as unknown as new (...a: string[]) => Run;
const NAMES = ['d', 'g', 's', 'w', 'v', 'st', 'use'], DEEP = 4, MOST = 400;

export function plain(x: unknown, deep = 0, left = { n: MOST }): unknown {
  if (x === null || typeof x !== 'object') return typeof x === 'function' || typeof x === 'symbol' || typeof x === 'bigint' ? String(x).slice(0, 80) : x;
  const kind = (Object.getPrototypeOf(x) as { constructor?: { name?: string } } | null)?.constructor?.name ?? 'Object', list = Array.isArray(x);
  if ((!list && kind !== 'Object') || deep >= DEEP || left.n <= 0) return `[${kind}${list ? ` of ${x.length}` : ''}]`;
  const part = Object.entries(x).filter(() => left.n-- > 0).map(([k, v]) => [k, plain(v, deep + 1, left)] as const);
  return list ? part.map(([, v]) => v) : Object.fromEntries(part);
}
export function script(text: string): Run {
  let value: Run;
  try { value = new Script(...NAMES, `return (${text}\n)`); } catch { return new Script(...NAMES, `{${text}\n}`); }
  return async (...a) => plain(await value(...a));
}
// Written out, vite would add ?import to the address, and the page would get a second copy with a state of its own.
const load = new Script('at', 'return import(at)');
async function use(name: string): Promise<unknown> {
  const r = await fetch(`/__use?${encodeURIComponent(name)}`), at = await r.text();
  if (!r.ok) throw new Error(at);
  return load(at);
}
export const extras = [store, use];
