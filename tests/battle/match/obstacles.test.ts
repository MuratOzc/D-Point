import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import type { PropKind } from '../../../src/world/types.ts';
import type { ShellDef } from '../../../src/core/types/weapons.ts';
import type { V3, VehicleId } from '../../../src/core/types/ids.ts';
import { getDef } from '../../../src/content/index.ts';
import { MatchSim } from '../../../src/battle/match/index.ts';
import { explode } from '../../../src/battle/match/blast.ts';
import { launch } from '../../../src/battle/match/shells.ts';
import { createMap } from '../../helpers/maps.ts';
import { aimAt, core, duel, field, inputOf, of, run } from '../../helpers/match-range.ts';
import { fixedWeather } from '../../../src/world/weather.ts';

test('the machine gun meets the lamp post in the sight, not the wall behind it', () => {
  for (const def of ['t34_85', 'm1a2'] as const) {
    const { sim, map } = duel(getDef(def).era), v = field(sim, 'b', def, 0, 0, 0), lamp = map.add('lamp', 0, 25, [0.1, 2.5, 0.1], 0.3, 7), at = new Vector3(0, 2.2, 25);
    lamp.solid = false;
    map.add('wall', 0, 400, [40, 20, 0.5], Infinity);
    run(sim, 1.5, () => { aimAt(sim, v, at); });
    inputOf(sim, 'b').fireSecondary = true;
    run(sim, 0.5, () => { aimAt(sim, v, at); });
    assert.ok(sim.world.destroyed.has(lamp.id), def);
  }
});

test('solid shot goes through a fence, high explosive takes the house down', () => {
  const { sim, map } = duel('ww2'), house = map.add('house', 60, 60, [5, 3, 5], 1.5), ap = getDef('tiger1').weapons[0].ammo[0].shell;
  map.add('fence', 0, 40, [3, 0.7, 0.05], 0.05);
  const v = field(sim, 'b', 'tiger1', 0, 0, 0), t = field(sim, 'r', 't34_85', 0, 100, Math.PI / 2);
  const by = { playerId: 'b', vehicleId: v.id, name: 'Blue', team: 'blue', defId: v.defId, weapon: 'x' } as const;
  launch(core(sim), { shell: ap, by, pos: new Vector3(0, 1, 10), vel: new Vector3(0, 0, 770), advance: 0 });
  const ev = run(sim, 0.4);
  assert.ok(of(ev, 'impact').some((e) => e.surface === 'wood'));
  assert.ok(of(ev, 'hit').some((e) => e.report.victimId === t.id), 'the round carries on into the tank behind the fence');
  launch(core(sim), { shell: { ...ap, id: 'test_he', type: 'HE', tntKg: 6 }, by, pos: new Vector3(60, 2, 10), vel: new Vector3(0, 0, 500), advance: 0 });
  assert.ok(of(run(sim, 0.4), 'prop').some((e) => e.propId === house.id));
});

function hitsToBreak(kind: PropKind, half: V3, hp: number, crushT: number, shell: ShellDef, most: number): number {
  const { sim, map } = duel('ww2'), p = map.add(kind, 0, 100, half, hp, crushT);
  if (kind.endsWith('_cell')) {
    p.part = { of: 0, cell: 0 };
    const cell = { part: 'wall', mat: 'brick', c: [0, half[1], 0], h: half, yaw: 0, slope: 0, massT: 0.1, need: 0.5, sup: [], form: { t: 'block' } };
    Object.assign(map, { buildings: [{ index: 0, first: p.id, count: 1, x: 0, y: 0, z: 100, yaw: 0, c: 1, s: 0, shape: { cells: [cell], topples: [], half: [2, 2, 2] } }] });
  }
  for (let n = 1; n <= most; n++) {
    launch(core(sim), { shell, by: { playerId: 'b', vehicleId: 1, name: 'Blue', team: 'blue', defId: 't34_85', weapon: 'x' }, pos: new Vector3(0, 0.7, 0), vel: new Vector3(0, 0, shell.velocity), advance: 0 });
    const ev = run(sim, 0.25, () => !core(sim).shells.size);
    if (!sim.world.destroyed.has(p.id)) continue;
    assert.equal(of(ev, 'prop').length, 1, 'one event when it breaks');
    return n;
  }
  return -1;
}

test('fire wears objects down by what they are made of', () => {
  const gun = (id: VehicleId, w: number, k = 0) => getDef(id).weapons[w].ammo[k].shell;
  const rifle = gun('tiger1', 1), fifty = gun('sherman76', 2), he20 = gun('wirbelwind', 0), ap30 = gun('bmp2m', 0), ap85 = gun('t34_85', 0);
  const cell: V3 = [1.25, 1.25, 0.2];
  const table: [PropKind, V3, number, number, [ShellDef, number, number][]][] = [
    ['glass_cell', [0.6, 0.6, 0.02], 0.0004, 0.2, [[rifle, 1, 1]]],
    ['fence', [3, 0.6, 0.08], 0.15, 5, [[rifle, 1, 4], [ap85, 1, 1]]],
    ['crate', [0.8, 0.8, 0.8], 0.45, 4, [[rifle, 1, 4], [fifty, 1, 2], [he20, 1, 1]]],
    ['car', [0.9, 0.7, 2.1], 1.2, 4, [[rifle, 10, 30], [fifty, 2, 8]]],
    ['hay', [0.8, 0.75, 0.7], 0.4, 3, [[rifle, 8, 25]]],
    ['birch', [0.15, 6.5, 0.15], 0.95, 15, [[rifle, 3, 12], [fifty, 3, 5]]],
    ['oak', [0.34, 6, 0.34], 1.5, 36, [[rifle, 8, 20], [ap30, 1, 3]]],
    ['bush', [1.25, 0.95, 1.25], 0.2, 3, [[rifle, 1, 3], [fifty, 1, 1]]],
    ['hedge', [2.25, 1.05, 0.9], 0.3, 6, [[rifle, 1, 3], [fifty, 1, 1]]],
    ['timber_cell', [1.25, 1.25, 0.1], 0.25, 7, [[rifle, 25, 80]]],
    ['brick_cell', cell, 0.6, 20, [[rifle, 300, 600], [fifty, 50, 130], [ap85, 1, 2]]],
    ['stone_cell', [1.25, 1.25, 0.3], 0.9, 30, [[rifle, -1, -1], [fifty, -1, -1], [ap85, 1, 3]]],
    ['hedgehog', [0.85, 0.7, 0.85], 4, 50, [[fifty, -1, -1]]],
  ];
  for (const [kind, half, hp, crushT, rows] of table) for (const [shell, lo, hi] of rows) {
    const n = hitsToBreak(kind, half, hp, crushT, shell, 620);
    assert.ok(n >= lo && n <= hi, `${kind}, ${shell.name}: ${n} hits, wanted ${lo} to ${hi}`);
  }
});

test('blasts too weak to break a wall add up, faint ones never do, and a new battle forgets it all', () => {
  const { sim, map } = duel('ww2'), wall = map.add('wall', 0, 0, [2.25, 0.8, 0.22], 1, 25), by = { playerId: 'b', vehicleId: 1, name: 'Blue', team: 'blue', defId: 't34_85', weapon: 'x' } as const;
  const blow = (tntKg: number) => explode(core(sim), new Vector3(0, 0.5, -1), { tntKg, surface: 'dirt', by, shell: null, skip: -1, dist: 0 });
  for (let i = 0; i < 200; i++) blow(0.1);
  assert.equal(core(sim).wear.size, 0);
  let n = 0;
  while (!sim.world.destroyed.has(wall.id) && n < 50) { blow(0.6); n++; }
  assert.ok(n > 2 && n < 12, `${n} charges`);
  const other = map.add('wall', 30, 0, [2.25, 0.8, 0.22], 1, 25);
  explode(core(sim), new Vector3(30, 0.5, -1), { tntKg: 0.6, surface: 'dirt', by, shell: null, skip: -1, dist: 0 });
  assert.ok(core(sim).wear.get(other.id)! > 0);
  sim.restart();
  assert.equal(core(sim).wear.size + sim.world.destroyed.size, 0);
});

test('shells fly under bridges', async () => {
  const map = await createMap('valley', 7), deck = map.props.find((p) => p.kind === 'bridge')!, sim = new MatchSim({ era: 'ww2', map, weather: fixedWeather('fair', 17), seed: 1, warmupS: 0 });
  sim.addPlayer('b', 'Blue', false, 'blue');
  const v = field(sim, 'b', 'tiger1', 0, 0, 0), top = map.height(deck.x, deck.z), y = Math.max(map.waterLevel, top - map.raycastTerrain(new Vector3(deck.x, top - 1.5, deck.z), new Vector3(0, -1, 0), 50) - 1.5) + 0.9;
  assert.ok(top - y > 1.5, `deck at ${top}, shell at ${y}`);
  const along = new Vector3(Math.sin(deck.yaw), 0, Math.cos(deck.yaw)), across = new Vector3(along.z, 0, -along.x);
  const flow = [along, across].map((d) => ({ d, open: [-11, 11].every((s) => map.height(deck.x + d.x * s, deck.z + d.z * s) < y) })).find((o) => o.open);
  assert.ok(flow);
  launch(core(sim), { shell: getDef('tiger1').weapons[0].ammo[0].shell, by: { playerId: 'b', vehicleId: v.id, name: 'Blue', team: 'blue', defId: v.defId, weapon: 'x' }, pos: new Vector3(deck.x, y, deck.z).addScaledVector(flow.d, -11), vel: flow.d.clone().multiplyScalar(770), advance: 0 });
  assert.equal(of(run(sim, 0.03), 'impact').length, 0);
});
