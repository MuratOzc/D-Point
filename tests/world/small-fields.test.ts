import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import { Vector3 } from 'three';
import { openMap } from '../../server/maps.ts';
import { SoloSession } from '../../src/battle/solo.ts';
import { TICK } from '../../src/battle/match/index.ts';
import type { MapId } from '../../src/core/types/ids.ts';
import type { GameMap } from '../../src/world/map.ts';
import { SMALL, smallField } from '../../src/world/maps/small.ts';
import { fixedWeather } from '../../src/world/weather.ts';
import { createMap } from '../helpers/maps.ts';
import { NONE, TEAMS, fairWays } from '../helpers/survey.ts';

const eye = (m: GameMap, p: { x: number; z: number }) => new Vector3(p.x, m.height(p.x, p.z) + 2.4, p.z);

for (const id of Object.keys(SMALL) as MapId[]) describe(`${id} for six a side`, () => {
  const field = SMALL[id]!;
  let big: GameMap, m: GameMap;
  before(async () => { big = await createMap(id); m = await openMap(id, field); });

  test('it is a part of the same land with a fingerprint of its own', () => {
    assert.deepEqual([m.groundHalf, m.landHalf, m.props.length], [field.half, big.groundHalf, big.props.length]);
    assert.ok(m.print !== big.print && m.print!.length <= 40);
    assert.deepEqual(m.zones.map((z) => z.id), big.zones.map((z) => z.id));
  });
  test('sites and starts lie well inside, dry and level, and the starts do not see each other', () => {
    for (const p of [...m.zones, ...TEAMS.flatMap((t) => m.spawns[t].ground)]) assert.ok(Math.max(Math.abs(p.x), Math.abs(p.z)) < m.groundHalf - 60 && m.height(p.x, p.z) > m.waterLevel + 1.5, `${p.x},${p.z}`);
    for (const t of TEAMS) for (const p of m.spawns[t].ground) assert.ok(m.normal(p.x, p.z, new Vector3()).y > 0.98, `${t} ${p.x},${p.z}`);
    for (const a of m.spawns.blue.ground) for (const b of m.spawns.red.ground) assert.ok(!m.visible(eye(m, a), eye(m, b), NONE), `${a.x},${a.z} sees ${b.x},${b.z}`);
  });
  test('both teams reach every site in about the same time and never leave the field', () => {
    fairWays(m, id, [0.8, 1.25], { check: (_, path) => { for (const q of path) assert.ok(Math.max(Math.abs(q.x), Math.abs(q.z)) <= m.groundHalf, `${q.x},${q.z}`); } });
  });
  test('a battle of six a side starts there with its own points', () => {
    assert.equal(smallField(id, 6, 6), field);
    assert.equal(smallField(id, 12, 12), undefined);
    const s = new SoloSession({ map: m, era: 'ww2', weather: fixedWeather('clear', 12), callsign: 'Me', own: 6, foes: 6, difficulty: 'regular', seed: 9, groundOnly: true });
    for (let i = 0; i < 12 / TICK; i++) s.update(TICK * 1.0001);
    assert.equal(s.world.stake, field.tickets);
    assert.ok([...s.world.vehicles.values()].filter((v) => v.alive).length >= 10);
  });
});
