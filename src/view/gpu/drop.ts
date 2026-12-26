type Movable = ArrayBuffer & { transfer?(size: number): ArrayBuffer };

/** Gives the memory of numbers back at once; left to the browser, tens of megabytes wait for its next clean-up. Every other view of the same memory is empty afterwards. */
export function drop(...list: (ArrayBufferView | null | undefined)[]): void {
  for (const a of list) if (a) (a.buffer as Movable).transfer?.(0);
}
export function dropCanvas(g: { canvas: { width: number; height: number } }): void { g.canvas.width = g.canvas.height = 0; }

/** Works through a list with only a few things in memory at a time. */
export async function few<T>(list: readonly T[], most: number, work: (x: T, i: number) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(most, list.length) }, async () => { while (next < list.length) { const i = next++; await work(list[i], i); } }));
}

const LANES = 12, waiting: (() => void)[] = [];
let busy = 0;
/** All pictures are unpacked through here: whole they weigh up to a hundred times their file, also those that are only wanted small. `work` must not ask for a second lane. */
export async function unpacking<T>(work: () => Promise<T>): Promise<T> {
  if (busy >= LANES) await new Promise<void>((go) => { waiting.push(go); }); else busy++;
  try { return await work(); } finally { const go = waiting.shift(); if (go) go(); else busy--; }
}
