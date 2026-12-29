import assert from 'node:assert/strict';
import { test } from 'node:test';
import { store } from '../../src/play/store.ts';
import { Tuning, type TuningParts } from '../../src/play/tuning.ts';
import { preset, type QualityTier } from '../../src/view/gpu/quality.ts';

test('Automatic tests the card again once the menu rests, and never during a battle', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = globalThis as { addEventListener?: unknown; document?: unknown }, had = [page.addEventListener, page.document];
  Object.assign(page, { addEventListener: () => {}, document: { hidden: false } });
  try {
    const nothing = () => {}, tests: QualityTier[] = ['low', 'low', 'medium'], asked: string[] = [], battle: { session: unknown } = { session: null };
    const adviser = { step: 'high' as QualityTier, knows: false, measure: () => { adviser.step = tests.shift()!; return Promise.resolve(); } };
    const picture = { adviser, stale: true, large: false, lost: false, pace: { hold: nothing, reset: nothing }, finish: nothing, refit: nothing, adopt: nothing };
    const launch = { change: { ask: () => { asked.push(store.get().settings.graphics.textures); return Promise.resolve(); }, ahead: nothing } };
    store.set({ screen: 'menu', settings: { ...store.get().settings, graphics: { ...preset('high'), preset: 'auto' } } });
    const tuning = new Tuning({ battle, picture, launch, audio: { setVolumes: nothing, setRadio: nothing }, input: { grip: {} } } as unknown as TuningParts), rest = async (s: number) => { for (let i = 0; i < s; i++) { t.mock.timers.tick(1000); for (let k = 0; k < 9; k++) await Promise.resolve(); } };
    await tuning.start();
    assert.equal(store.get().settings.graphics.textures, 'low', 'the page still loads');
    battle.session = {};
    await rest(30);
    assert.equal(tests.length, 2, 'a battle runs');
    battle.session = null;
    await rest(30);
    assert.deepEqual([store.get().settings.graphics.textures, store.get().settings.graphics.preset, asked], ['medium', 'auto', ['medium']]);
  } finally { Object.assign(page, { addEventListener: had[0], document: had[1] }); }
});
