import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runBattle } from '../helpers/battle.ts';
import { createMap } from '../helpers/maps.ts';

test('twenty sled bots fight a whole battle, and next to none of them stays stuck', async (t) => {
  for (const [id, seed] of [['snow', 3], ['valley', 5]] as const) {
    const s = runBattle({ map: await createMap(id), era: 'ww2', sleds: true, seed, seconds: 300 });
    t.diagnostic(`${id}: kills ${s.kills.blue}/${s.kills.red}, sites ${s.sitesTaken}, stuck ${s.stuckBots}, worst ${s.worstStuck.toFixed(0)} s, spawned ${JSON.stringify(s.spawns)}`);
    assert.deepEqual([Object.keys(s.spawns), s.airSpawns], [['light'], 0]);
    assert.ok(s.stuckBots <= 1, `${s.stuckBots} stuck for more than 20 s`);
    assert.ok(s.kills.blue > 1 && s.kills.red > 1 && s.sitesTaken >= 2, `kills ${s.kills.blue}/${s.kills.red}, sites ${s.sitesTaken}`);
  }
});
