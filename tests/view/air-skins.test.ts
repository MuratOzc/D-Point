import assert from 'node:assert/strict';
import { test } from 'node:test';
import { airSkin, loadAirSkin, withoutPaint } from '../../src/view/vehicles/air/skins.ts';

interface Picture { width: number; height: number; closed: boolean; close(): void; }
let read = 0;
Object.assign(globalThis, {
  fetch: async () => { read++; return { ok: true, blob: async () => ({}) }; },
  createImageBitmap: async (_: unknown, o: ImageBitmapOptions) => { const p: Picture = { width: o.resizeWidth ?? 2048, height: o.resizeHeight ?? 1280, closed: false, close(this: Picture) { this.closed = true; } }; return p; },
});
const shown = () => airSkin('p51d').skin.value.image as unknown as Picture;

test('what nobody sees yet reads no pictures', async () => {
  await withoutPaint(() => loadAirSkin('p51d'));
  assert.equal(read, 0);
});

test('the battle and the hangar each get the size they name, and the other one is let go', async () => {
  await loadAirSkin('p51d', true);
  const half = shown();
  assert.equal(half.width, 1024);
  await loadAirSkin('p51d', false);
  assert.equal(shown().width, 2048);
  assert.ok(half.closed);
  const before = read;
  await loadAirSkin('p51d');
  assert.equal(shown().width, 2048);
  assert.equal(read, before);
  await loadAirSkin('p51d', true);
  assert.equal(shown().width, 1024);
});
