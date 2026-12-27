import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Material, type WebGLRenderer } from 'three';
import { linked } from '../../src/view/gpu/linked.ts';

const pause = (ms: number) => new Promise((f) => { setTimeout(f, ms); });

test('the wait for shaders ends when a material is disposed meanwhile, and not before the others are ready', async () => {
  const kept = new Material(), gone = new Material(), built = new Map<unknown, { currentProgram: { isReady(): boolean } }>();
  let ready = false, over = false;
  for (const m of [kept, gone]) {
    built.set(m, { currentProgram: { isReady: () => m === kept && ready } });
    m.addEventListener('dispose', () => { built.delete(m); });
  }
  const r = { properties: { get: (m: unknown) => built.get(m) ?? {} } } as unknown as WebGLRenderer;
  const wait = linked(r, new Set([kept, gone])).then(() => { over = true; });
  gone.dispose();
  await pause(40);
  assert.equal(over, false);
  ready = true;
  await wait;
});
