import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Hands, type Reply } from '../../src/view/gpu/hands.ts';
import { atOnce, inPieces, type Pieces } from '../../src/view/gpu/pieces.ts';

function* build(log: string[], n: number): Pieces<string> {
  let whole = false;
  try {
    for (let i = 0; i < n; i++) { log.push(`piece ${i}`); yield; }
    whole = true;
    return 'built';
  } finally { if (!whole) log.push('cleaned up'); }
}

test('work in pieces gives what it gives at once, and lets other tasks in between', async () => {
  const once: string[] = [], slow: string[] = [];
  assert.equal(atOnce(build(once, 3)), 'built');
  const tick = setInterval(() => slow.push('other'), 0), made = await inPieces(build(slow, 3), () => true);
  clearInterval(tick);
  assert.equal(made, 'built');
  assert.deepEqual(slow.filter((x) => x !== 'other'), once);
  assert.ok(slow.includes('other'));
});

test('work nobody wants any more stops at the next piece and cleans up', async () => {
  const log: string[] = [];
  assert.equal(await inPieces(build(log, 5), () => log.length < 2), null);
  assert.deepEqual(log, ['piece 0', 'piece 1', 'cleaned up']);
});

class Fake {
  static live = 0;
  static most = 0;
  onmessage: ((e: { data: Reply<number> }) => void) | null = null;
  onerror: ((e: { message: string }) => void) | null = null;
  constructor() { Fake.most = Math.max(Fake.most, ++Fake.live); }
  postMessage(n: number) { setTimeout(() => { if (n === 13) this.onerror?.({ message: 'broken' }); else this.onmessage?.({ data: n < 0 ? { fault: 'negative' } : { made: n * 2 } }); }, 1); }
  terminate() { Fake.live--; }
}

test('hands answer every question with at most so many workers, and a broken one is replaced', async () => {
  const had = globalThis.Worker, page = globalThis.window;
  Object.assign(globalThis, { Worker: Fake, window: { setTimeout: (f: () => void) => setTimeout(f, 5) } });
  try {
    const hands = new Hands<number, number>(() => new Fake() as unknown as Worker, 2), got = await Promise.allSettled([1, 13, -1, 4, 5].map((n) => hands.ask(n)));
    assert.deepEqual(got.map((r) => (r.status === 'fulfilled' ? r.value : (r.reason as Error).message)), [2, 'broken', 'negative', 8, 10]);
    assert.equal(Fake.most, 2);
    await new Promise((r) => { setTimeout(r, 30); });
    assert.equal(Fake.live, 0);
    assert.equal(await hands.ask(6), 12);
  } finally { Object.assign(globalThis, { Worker: had, window: page }); }
});
