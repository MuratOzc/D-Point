import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Launch, type LaunchParts } from '../../src/play/session/launch.ts';
import { Losses } from '../../src/play/stage/losses.ts';
import { easier } from '../../src/play/stage/rescue.ts';
import type { GameSession } from '../../src/battle/session.ts';

test('the third loss within two minutes ends the tries, a rare one never does', () => {
  const often = new Losses(), rare = new Losses();
  often.lost(0);
  assert.deepEqual([often.again, often.spent], [false, false]);
  often.lost(50_000);
  assert.deepEqual([often.again, often.spent], [true, false]);
  often.lost(119_000);
  assert.equal(often.spent, true);
  for (let i = 0; i < 6; i++) { rare.lost(i * 121_000); assert.deepEqual([rare.again, rare.spent, rare.count], [false, false, i + 1]); }
});

test('five seconds of a page in view are enough waiting, a hidden page waits for ever', () => {
  const l = new Losses();
  l.lost(1000);
  assert.equal(l.overdue(4000, true), false);
  assert.equal(l.overdue(900_000, false), false);
  assert.equal(l.overdue(901_900, true), false);
  assert.equal(l.overdue(902_100, true), true);
  l.lost(903_000);
  assert.equal(l.overdue(904_000, true), false, 'a new loss waits anew');
});

test('a repeated loss takes one step down and ends at Low, on a handheld at Phone', () => {
  assert.equal(easier({ tier: 'ultra', phone: false }, false), 'high');
  assert.equal(easier({ tier: 'medium', phone: false }, true), 'low');
  assert.equal(easier({ tier: 'low', phone: false }, false), null);
  assert.equal(easier({ tier: 'low', phone: false }, true), 'phone');
  assert.equal(easier({ tier: 'low', phone: true }, true), null);
});

test('a battle that starts without a card waits for it, and one more loss leaves it to the next return', async () => {
  const battle = { session: null as GameSession | null, stage: null }, launch = new Launch({ battle, picture: { lost: false } } as unknown as LaunchParts), s = {} as GameSession;
  launch.halt();
  const start = launch.begin(s);
  await new Promise((r) => { setTimeout(r, 5); });
  assert.equal(battle.session, null);
  launch.halt();
  launch.free();
  await start;
  assert.equal(battle.session, null, 'the old start does nothing any more');
  assert.equal(launch.opening, s, 'the next return begins it again');
  assert.equal(launch.stageless, false);
});
