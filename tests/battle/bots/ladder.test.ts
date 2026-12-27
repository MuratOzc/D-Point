import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Crew } from '../../../server/crew.ts';
import { ladder } from '../../../src/battle/bots/index.ts';
import { SIZES } from '../../../src/battle/match/size.ts';
import type { Team } from '../../../src/core/types/ids.ts';
import { make } from '../../helpers/match-range.ts';

test('a mixed crew reaches from cook to veteran in even steps', () => {
  for (const size of SIZES) {
    const levels = ladder('mixed', size), step = 3 / (size - 1);
    assert.equal(levels[0], 0);
    assert.equal(levels.at(-1), 3);
    levels.slice(1).forEach((l, i) => assert.ok(Math.abs(l - levels[i]! - step) < 1e-9, `${size} a side: ${levels.join(' ')}`));
  }
});

test('both sides get the same mixed crew', () => {
  const { sim } = make('ww2'), crew = new Crew({ sim, grade: 'mixed', side: 6, people: () => ({ blue: 0, red: 0 }), taken: () => new Set(), watched: () => false });
  const levels = (team: Team) => [...sim.world.players.values()].filter((p) => p.team === team).flatMap((p) => crew.find(p.id)?.next ?? []).sort((a, b) => a - b);
  assert.deepEqual(levels('blue'), ladder('mixed', 6));
  assert.deepEqual(levels('red'), levels('blue'));
});
