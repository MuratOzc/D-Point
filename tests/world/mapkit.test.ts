import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { recipe } from '../../src/world/maps/sample.ts';
import { buildMap } from '../../src/world/make.ts';
import type { GameMap } from '../../src/world/map.ts';
import { effort } from '../helpers/pace.ts';

const NONE = new Set<number>();
let made: Promise<GameMap> | null = null;
const get = (): Promise<GameMap> => (made ??= buildMap('coast', recipe));
const length = (from: { x: number; z: number }, path: { x: number; z: number }[]) => {
  let l = 0, p = from;
  for (const q of path) { l += Math.hypot(q.x - p.x, q.z - p.z); p = q; }
  return l;
};

test('a small map with twice the detail is built from its recipe alone', async () => {
  const { made: m, units } = await effort(get);
  console.log(`buildMap ${units.toFixed(1)} units of work, ${m.props.length} props, ${m.buildings?.length} buildings, ${m.decks.length} decks`);
  assert.ok(units < 8, `${units.toFixed(1)} units of work`);
  assert.equal(m.core.cell, 1);
  assert.equal(m.groundHalf, recipe.size.ground);
  assert.ok(m.buildings!.length > 40);
  m.props.forEach((p, i) => assert.equal(p.id, i));
});

test('the sea is deep, its coast is where the recipe says and the town is dry', async () => {
  const m = await get();
  assert.ok(m.height(0, 700) < m.waterLevel - 2.5);
  assert.equal(m.surface(0, 700), 'water');
  for (let x = -600; x <= 600; x += 60) {
    let z = 0;
    while (m.height(x, z, -Infinity) > 0 && z < 900) z += 2;
    assert.ok(Math.abs(m.shore(x, z)) < 16, `coast at ${x}: ${m.shore(x, z).toFixed(1)} m off`);
  }
  assert.ok(m.height(40, 40) > 8);
});

test('a viaduct carries traffic above a street that stays open below', async () => {
  const m = await get(), top = m.height(0, -236), low = m.height(0, -236, 13);
  assert.equal(top, 21);
  assert.ok(low < 15, `street below at ${low}`);
  const deck = m.deckAt(4, -236, 21)!;
  assert.ok(deck?.deck && deck.kind === 'viaduct');
  assert.equal(m.deckAt(0, -236, low), null);
  assert.equal(m.surface(0, -236, 21), 'road');
  assert.equal(m.surface(0, -236, low), 'road');
  const down = m.raycastProps(new Vector3(4, 40, -236), new Vector3(0, -1, 0), 60, NONE);
  assert.ok(down && Math.abs(down.dist - 19) < 0.01 && down.prop === deck);
  assert.ok(m.props.some((p) => p.kind === 'pillar'));
  for (const p of m.props) if (p.kind === 'pillar') assert.ok(Math.abs(p.y + 2 * p.half[1] - (21 - 1.3)) < 0.3, 'pillars reach the deck');
});

test('a destroyed piece drops out of the road', async () => {
  const m = await get(), gone = new Set<number>(), piece = m.deckAt(4, -236, 21)!;
  m.bind(gone);
  gone.add(piece.id);
  assert.ok(m.height(4, -236, 21) < 15);
  assert.equal(m.height(-40, -236, 21), 21);
  assert.equal(m.raycastProps(new Vector3(4, 40, -236), new Vector3(0, -1, 0), 26.5, gone), null);
  m.bind(NONE);
});

test('underpass: the lower road dives below the slab', async () => {
  const m = await get(), top = m.height(250, 60), low = m.height(250, 60, 8);
  assert.equal(top, 13);
  assert.ok(top - low > 4.2, `clearance ${(top - low).toFixed(1)} m`);
});

test('ice carries what is light enough and is water once broken', async () => {
  const m = await get(), x = -122, z = 380, plate = m.deckAt(x, z, 1)!;
  assert.equal(plate.kind, 'icesheet');
  assert.equal(m.surface(x, z, 1), 'ice');
  assert.ok(m.height(x, z, 1) > m.waterLevel);
  assert.equal(plate.crushT, 45);
  m.bind(new Set([plate.id]));
  assert.ok(m.height(x, z, 1) < m.waterLevel - 1);
  assert.equal(m.surface(x, z, 1), 'water');
  m.bind(NONE);
});

test('streets have kerbs and paving, the strip outside the town is concrete', async () => {
  const m = await get();
  assert.equal(m.surface(84, 40), 'road');
  assert.equal(m.surface(84 + 5.5, 40), 'road');
  assert.equal(m.grass(84 + 5.5, 40), 0);
  const r = m.runways[0];
  assert.equal(m.surface(r.x, r.z), 'concrete');
  for (let s = -580; s <= 580; s += 40) assert.ok(Math.abs(m.height(r.x + s, r.z) - r.y) < 0.6, `strip at ${s}: ${m.height(r.x + s, r.z)}`);
});

test('bots find their way through the grid and around houses', async () => {
  const m = await get();
  for (const team of ['blue', 'red'] as const) for (const s of m.spawns[team].ground) for (const z of m.zones) {
    const path = m.findPath(s.x, s.z, z.x, z.z), end = path.at(-1);
    assert.ok(end && Math.hypot(end.x - z.x, end.z - z.z) < 12, `${team} to ${z.id}`);
    assert.ok(length(s, path) < Math.hypot(s.x - z.x, s.z - z.z) * 1.7, `${team} to ${z.id}: ${length(s, path).toFixed(0)} m`);
    for (const p of path) assert.ok(m.height(p.x, p.z) > m.waterLevel, 'dry');
  }
});

test('a fallen block opens the way through', async () => {
  const m = await get(), b = m.buildings!.find((q) => q.shape.name === 'flats')!, dx = Math.sin(b.yaw), dz = Math.cos(b.yaw), reach = b.shape.half[2] + 9;
  const from = { x: b.x + dx * reach, z: b.z + dz * reach }, to = { x: b.x - dx * reach, z: b.z - dz * reach };
  const round = length(from, m.findPath(from.x, from.z, to.x, to.z));
  const gone = new Set(b.shape.cells.map((_, k) => b.first + k));
  m.reopen(b.x, b.z, 30, gone);
  const through = length(from, m.findPath(from.x, from.z, to.x, to.z));
  m.reopen(b.x, b.z, 30, NONE);
  assert.ok(through < round - 8, `${through.toFixed(0)} m through, ${round.toFixed(0)} m round`);
});
