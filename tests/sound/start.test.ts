import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AudioEngine } from '../../src/sound/index.ts';

test('a phone that refuses to start the sound is asked again at the next touch', async () => {
  const faults: unknown[] = [], hear = (e: unknown) => { faults.push(e); };
  process.on('unhandledRejection', hear);
  Object.assign(globalThis, { document: { hidden: false } });
  let asked = 0;
  const engine = new AudioEngine();
  Object.assign(engine, { live: { state: 'suspended', resume: () => { asked++; return Promise.reject(new DOMException('Failed to start the audio device', 'InvalidStateError')); } } });
  engine.resume();
  engine.resume();
  await new Promise((r) => { setTimeout(r, 5); });
  process.off('unhandledRejection', hear);
  assert.deepEqual([asked, faults.length], [2, 0]);
});
