import assert from 'node:assert/strict';
import { test } from 'node:test';

Object.assign(globalThis, { requestAnimationFrame: () => 0, reportError: () => {} });
const { Game } = await import('../../src/play/Game.ts');
const { Launch } = await import('../../src/play/session/launch.ts');
const { store } = await import('../../src/play/store.ts');

test('a button of the controller that leaves the battle ends the frame', () => {
  const battle = { session: {} as object | null, stage: { linked: true } as object | null };
  const game = {
    battle, picture: { secondsSinceLast: () => 0.016, lost: false }, pad: { update: () => { battle.session = battle.stage = null; } },
    rescue: { catchUp: () => { assert.fail('the frame went on without a battle'); } },
  };
  (Game.prototype as unknown as { frame(now: number): void }).frame.call(game as never, 0);
  assert.equal(battle.session, null);
});

test('a battle whose files cannot be read leads back to the menu with a word about it', async () => {
  const launch = new Launch({ battle: { session: null, stage: null }, picture: { lost: false } } as unknown as ConstructorParameters<typeof Launch>[0]);
  let left = 0;
  launch.begin = () => Promise.reject(new TypeError('Failed to fetch'));
  launch.leave = () => { left++; };
  await (launch as unknown as { start(s: object): Promise<void> }).start({});
  assert.equal(left, 1);
  assert.match(store.get().toast ?? '', /could not be loaded/);
});
