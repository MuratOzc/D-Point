import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Change, type Site } from '../../src/play/session/change.ts';
import type { ChangeParts } from '../../src/play/session/change.ts';
import { store } from '../../src/play/store.ts';
import { preset, qualityOf, type Graphics, type Quality } from '../../src/view/gpu/quality.ts';

const choose = (g: Partial<Graphics>) => { const { settings } = store.get(); store.set({ settings: { ...settings, graphics: { ...settings.graphics, ...g } } }); };
const pause = () => new Promise((r) => { setTimeout(r, 2); });

function stand(mode: 'solo' | 'online' | null, site: Partial<Site> = {}) {
  store.set({ settings: { ...store.get().settings, graphics: preset('low') }, toast: null, changing: null });
  const log: string[] = [], signs: string[] = [], picture = {
    lost: false, built: store.get().settings.graphics, quality: qualityOf(preset('low')),
    get wanted() { return qualityOf(store.get().settings.graphics); },
    get stale() { return this.wanted !== this.quality; },
    adopt() { this.built = store.get().settings.graphics; this.quality = this.wanted; },
  };
  const own: Site = {
    prepare: async (q: Quality) => { log.push(`prepare ${q.tier}`); await pause(); }, drop: () => { log.push('drop'); },
    build: async (_, part, seen) => { log.push(`build ${picture.quality.tier}`); part(0.5); await pause(); seen(); part(1); }, leave: () => { log.push('leave'); }, ...site,
  };
  const battle = { session: mode && ({ mode } as ChangeParts['battle']['session']) }, change = new Change({ battle, picture, input: { release: () => {} }, site: own });
  const stop = store.subscribe(() => { const c = store.get().changing; if (c) signs.push(c.held ? 'held' : 'free'); });
  return { log, signs, picture, change, battle, end: () => { stop(); console.warn = warn; } };
}
const { warn } = console;

test('many choices make one new scene, and the sign goes when it stands', async () => {
  const t = stand('solo');
  choose({ shadows: 'medium' }); choose({ debris: 'high' }); choose({ effects: 'high' });
  await Promise.all([t.change.ask(), t.change.ask()]);
  assert.deepEqual(t.log, ['prepare low', 'drop', 'build low']);
  assert.equal(t.picture.quality.levels.effects, 'high');
  assert.equal(store.get().changing, null);
  assert.equal(t.signs[0], 'free', 'the old picture goes on');
  assert.equal(t.signs.at(-1), 'held', 'solo waits until all is done');
  await t.change.ask();
  assert.equal(t.log.length, 3, 'nothing to do');
  t.end();
});

test('what is chosen is prepared while the settings are open, once, and a new choice ends the old work', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const going: { q: Quality; live: () => boolean; done: () => void }[] = [];
  const s = stand('online', { prepare: (q, live) => new Promise((done) => { going.push({ q, live, done }); }) }), rest = async () => { for (let i = 0; i < 20; i++) { t.mock.timers.tick(200); await Promise.resolve(); } };
  choose(preset('high')); s.change.ahead();
  choose(preset('ultra')); s.change.ahead();
  await rest();
  assert.deepEqual(going.map((x) => x.q.tier), ['ultra'], 'not what was only passed');
  choose(preset('medium')); s.change.ahead();
  assert.equal(going[0]!.live(), false);
  await rest();
  assert.deepEqual(s.log, [], 'the battle keeps its scene');
  const run = s.change.ask();
  await rest();
  assert.deepEqual(going.map((x) => x.q.tier), ['ultra', 'medium']);
  assert.equal(going[1]!.live(), true);
  going[1]!.done();
  await rest();
  await run;
  assert.deepEqual(s.log, ['drop', 'build medium']);
  choose(preset('high')); s.change.ahead();
  choose(preset('medium')); s.change.ahead();
  await rest();
  assert.equal(going.length, 2, 'back at the start there is nothing to do');
  s.end();
});

test('online the old picture lives until the new scene is built, and what was chosen meanwhile follows', async () => {
  const t = stand('online');
  choose(preset('high'));
  const run = t.change.ask();
  await pause();
  assert.equal(t.signs[0], 'free');
  while (!t.log.includes('build high')) await pause();
  choose(preset('medium'));
  await run;
  assert.deepEqual(t.log, ['prepare high', 'drop', 'build high', 'prepare medium', 'drop', 'build medium']);
  assert.equal(t.signs.at(-1), 'free');
  t.end();
});

test('a scene that cannot be built gives the former graphics back and says so', async () => {
  const t = stand('solo', { build: async () => { t.log.push(`build ${t.picture.quality.tier}`); if (t.picture.quality.tier === 'ultra') throw new Error('no memory'); } });
  console.warn = () => {};
  choose({ ...preset('ultra'), brightness: 1.2 });
  await t.change.ask();
  assert.deepEqual(t.log, ['prepare ultra', 'drop', 'build ultra', 'drop', 'build low']);
  const { graphics } = store.get().settings;
  assert.deepEqual([graphics.preset, graphics.brightness], ['low', 1.2]);
  assert.match(store.get().toast!, /former/);
  assert.equal(store.get().changing, null);
  t.end();
});

test('when nothing can be built any more the player gets the menu and no dark battle', async () => {
  const t = stand('solo', { build: () => Promise.reject(new Error('gone')) });
  console.warn = () => {};
  choose(preset('high'));
  await t.change.ask();
  assert.equal(t.log.at(-1), 'leave');
  assert.match(store.get().toast!, /Load the page again/);
  t.end();
});

test('a loading page ends the change, and without a battle nothing is built', async () => {
  const t = stand('online');
  choose(preset('high'));
  const run = t.change.ask();
  await pause();
  t.change.stop();
  t.picture.adopt();
  await run;
  assert.deepEqual(t.log, ['prepare high']);
  t.end();
  const menu = stand(null);
  choose(preset('medium'));
  await menu.change.ask();
  assert.deepEqual([menu.log, menu.picture.stale], [['prepare medium'], false]);
  menu.end();
});

test('a card lost while the new scene is built brings the former graphics back, and one lost before only stops the change', async () => {
  const t = stand('solo');
  choose(preset('ultra'));
  void t.change.ask();
  await pause();
  t.picture.lost = true;
  t.change.shut();
  await t.change.ask();
  assert.equal(store.get().settings.graphics.preset, 'ultra');
  assert.equal(t.change.takeUndone(), null);
  t.picture.lost = false;
  void t.change.open();
  while (!t.log.includes('build ultra')) await pause();
  t.picture.lost = true;
  t.change.shut();
  assert.equal(store.get().settings.graphics.preset, 'low');
  assert.equal(store.get().changing, null);
  assert.match(t.change.takeUndone()!, /former/);
  t.picture.lost = false;
  t.picture.adopt();
  const before = t.log.length;
  await t.change.open();
  await pause();
  assert.equal(t.log.length, before, 'the rescue has built the scene already');
  choose(preset('high'));
  await t.change.ask();
  assert.equal(t.log.at(-1), 'build high', 'later changes work again');
  choose(preset('medium'));
  void t.change.ask();
  while (!t.log.includes('build medium')) await pause();
  t.change.shut();
  assert.equal(store.get().settings.graphics.preset, 'medium', 'a lighter choice stays');
  t.end();
});
