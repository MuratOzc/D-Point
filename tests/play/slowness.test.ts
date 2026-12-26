import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Slowness, floorFor, noteSlow, type Moment } from '../../src/play/slowness.ts';
import { store } from '../../src/play/store.ts';
import { Tuning, type TuningParts } from '../../src/play/tuning.ts';
import { preset } from '../../src/view/gpu/quality.ts';

function told(fps: number, seconds: number, moment: (t: number) => Partial<Moment> = () => ({}), w = new Slowness()): number[] {
  const out: number[] = [];
  for (let i = 0, t = 1000; i < fps * seconds; i++, t += 1000 / fps) {
    const n = w.tick(t, { cap: 0, programs: 5, fighting: true, ...moment(t) });
    if (n !== null) out.push(n);
  }
  return out;
}

test('a battle that stays slow is noticed, after ten seconds', () => {
  assert.deepEqual(told(28, 9), []);
  assert.deepEqual(told(28, 13), [28]);
  assert.deepEqual(told(45, 60), []);
});

test('pauses, new shaders and the limit of the player are no slow battle', () => {
  assert.deepEqual(told(28, 60, () => ({ fighting: false })), []);
  assert.deepEqual(told(28, 60, (t) => ({ programs: Math.floor(t / 500) })), []);
  assert.deepEqual(told(30, 60, () => ({ cap: 30 })), []);
  assert.deepEqual(told(18, 13, () => ({ cap: 30 })), [18]);
  assert.deepEqual(told(0.5, 60), [], 'a page in the background');
});

test('the frame rate to hold is one the device can get near', () => {
  assert.equal(floorFor(28, 0.55), 60);
  assert.equal(floorFor(28, 0.76), 45);
  assert.equal(floorFor(15, 0.76), 30);
});

test('the player is asked once, and either answer or an own choice settles it without leaving the preset', () => {
  const page = globalThis as { addEventListener?: unknown }, had = page.addEventListener;
  page.addEventListener = () => {};
  try {
    const nothing = () => {}, picture = { pace: { hold: nothing, reset: nothing, least: 0.76 }, finish: nothing, refit: nothing }, begin = { ...preset('medium'), preset: 'auto' as const };
    const tuning = new Tuning({ battle: {}, picture, launch: {}, audio: { setVolumes: nothing, setRadio: nothing }, input: { grip: {} } } as unknown as TuningParts), graphics = () => store.get().settings.graphics;
    for (const [settle, floor] of [[() => tuning.answer(true), 45], [() => tuning.answer(false), 0], [() => tuning.setGraphics({ floor: 90 }), 90]] as const) {
      store.set({ slow: null, settings: { ...store.get().settings, graphics: begin } });
      noteSlow(28);
      noteSlow(20);
      assert.equal(store.get().slow, 28);
      settle();
      assert.deepEqual([graphics().floor, graphics().floorSet, graphics().preset], [floor, true, 'auto']);
      noteSlow(20);
      assert.equal(store.get().slow, null, 'not again');
    }
  } finally { page.addEventListener = had; }
});
