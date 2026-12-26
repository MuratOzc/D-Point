import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { MapId } from '../../src/core/types/ids.ts';
import { MAPS } from '../../src/world/maps/list.ts';
import { parseClientMsg, type ServerMsg } from '../../src/net/protocol.ts';
import { until } from '../helpers/netkit.ts';
import { table } from '../helpers/table.ts';

describe('the vote on the next map', () => {
  test('the most wanted map is played next, and votes can change but not be made up', async () => {
    const t = await table(4, 'ww2', null), w = t.sim.world, say = (i: number, map: string) => { const m = parseClientMsg(JSON.stringify({ t: 'vote', map })); if (m) t.room.message(i + 1, m); };
    const seen = (i: number): Extract<ServerMsg, { t: 'ballot' }>['b'] | undefined => t.told[i].filter((m) => m.t === 'ballot').at(-1)?.b;
    say(0, 'city');
    t.tick(1);
    assert.equal(seen(0), undefined, 'no vote during a battle');
    w.tickets.blue = 0;
    t.tick(1);
    const { maps, votes } = seen(0)!, [first, second, third] = maps as [MapId, MapId, MapId], off = MAPS.find((m) => !maps.includes(m.id))!.id;
    assert.equal(new Set(maps).size, 3);
    assert.ok(!maps.includes('valley'), 'not the same map again');
    assert.deepEqual(votes, [0, 0, 0]);
    say(0, first); say(1, second); say(2, second); say(3, third);
    say(0, third); say(0, off); say(0, 'atlantis');
    t.tick(1);
    assert.deepEqual([seen(0)!.votes, seen(0)!.mine, seen(1)!.mine], [[0, 2, 2], third, second]);
    t.room.leave(4, true);
    t.tick(1);
    assert.deepEqual(seen(0)!.votes, [0, 2, 1], 'whoever leaves takes the vote along');
    t.told[0]!.length = 0;
    t.tick(w.clock + 1);
    const next = t.told[0]!.find((m) => m.t === 'match');
    assert.equal(next?.t === 'match' && next.map, second);
    await until('the next battle', () => t.room.sim && t.room.sim !== t.sim);
  });
  test('a lobby that keeps its map has nothing to vote on', async () => {
    const t = await table(1);
    t.sim.world.tickets.blue = 0;
    t.tick(2);
    assert.ok(!t.told[0]!.some((m) => m.t === 'ballot'));
  });
});
