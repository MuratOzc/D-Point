const told = new Set<string>();

/** Each fault is told once, however many frames repeat it. */
export function report(e: unknown): void {
  const key = e instanceof Error ? (e.stack ?? e.name).replace(e.message, '') : String(e);
  if (told.has(key)) return;
  told.add(key);
  if (typeof reportError === 'function') reportError(e); else console.error(e);
}
export function guard(job: () => void, failed?: () => void): void {
  try { job(); } catch (e) { report(e); failed?.(); }
}
