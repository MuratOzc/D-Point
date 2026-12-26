import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getDef } from '../../../src/content/index.ts';
import { duel, field, inputOf, of, run, total } from '../../helpers/match-range.ts';

test('firing through a destroyed barrel hurts the crew instead of the enemy', () => {
  const { sim } = duel('ww2'), v = field(sim, 'b', 'tiger1', 0, 0, 0), crew = () => total(v.crew.map((c) => c.hp)), before = crew();
  v.modules[getDef('tiger1').modules.findIndex((m) => m.type === 'barrel')].hp = 0;
  inputOf(sim, 'b').fire = true;
  const ev = run(sim, 0.3);
  assert.ok(crew() < before);
  assert.equal(of(ev, 'shot').length + sim.world.shells.size, 0);
});

test('a broken track takes 8 to 14 s to repair', () => {
  const { sim } = duel('ww2'), v = field(sim, 'b', 't34_85', 300, 300, 0), k = getDef('t34_85').modules.findIndex((m) => m.type === 'track_l');
  v.modules[k].hp = 0;
  sim.act('b', { type: 'repair' });
  const s = v.repair.total;
  assert.ok(v.repair.kind === 'repair' && s >= 8 && s <= 14.01, `${s} s`);
  run(sim, s - 0.5);
  assert.equal(v.modules[k].hp, 0);
  run(sim, 1);
  assert.ok(v.modules[k].hp > 0);
  assert.equal(v.repair.kind, 'none');
});
