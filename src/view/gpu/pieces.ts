export type Pieces<T> = Generator<void, T, void>;

export function atOnce<T>(work: Pieces<T>): T {
  let x = work.next();
  while (!x.done) x = work.next();
  return x.value;
}
/** A hidden page runs its timers once a second, and nobody sees it stand still. */
export const breathe = (): Promise<void> => (typeof document !== 'undefined' && document.hidden ? Promise.resolve() : new Promise((r) => { setTimeout(r); }));
/** Breathes when the page has worked for `ms` since the last time: a breath behind every small step would let in the whole queue each time. */
export function rests(ms: number): () => Promise<void> {
  let t = performance.now();
  return async () => { if (performance.now() - t > ms) { await breathe(); t = performance.now(); } };
}
/** Null when `live` said no between two pieces; what was made by then is for the `finally` of the work. Many small pieces need a breath only every `ms`. */
export async function inPieces<T>(work: Pieces<T>, live: () => boolean, ms = 0): Promise<T | null> {
  let t = performance.now();
  for (let x = work.next(); ; x = work.next()) {
    if (x.done) return x.value;
    if (performance.now() - t < ms) continue;
    await breathe();
    t = performance.now();
    if (!live()) { work.return(undefined as T); return null; }
  }
}
