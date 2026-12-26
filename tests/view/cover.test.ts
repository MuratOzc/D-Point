import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Raycaster, Vector3 } from 'three';
import { SKY_DIRS, covers, openShare, rock } from '../../src/view/env/sky/cover.ts';
import { createMap } from '../helpers/maps.ts';

const map = await createMap('snow'), NONE: ReadonlySet<number> = new Set(), from = new Vector3(), to = new Vector3();
const share = (x: number, y: number, z: number, gone = NONE): number => openShare((d) => map.visible(from.set(x, y, z), to.set(x + d[0] * 60, y + d[1] * 60, z + d[2] * 60), gone));
const shed = map.buildings!.find((b) => b.shape.name === 'snow_boathouse')!, C = Math.cos(shed.yaw), S = Math.sin(shed.yaw);
const at = (u: number, v: number): [number, number, number] => [shed.x + u * C + v * S, shed.y + 1, shed.z - u * S + v * C];
const cells = (part: string) => shed.shape.cells.flatMap((c, k) => (c.part === part ? [shed.first + k] : []));
const doors = new Set(cells('door')), front = Math.max(...shed.shape.cells.filter((c) => c.part === 'door').map((c) => c.c[2])), door = shed.shape.cells.find((c) => c.part === 'door')!.c[0];

test('the directions cover the upper half of the sky evenly and begin straight up', () => {
  assert.deepEqual(SKY_DIRS[0], [0, 1, 0]);
  for (const d of SKY_DIRS) assert.ok(Math.abs(Math.hypot(...d) - 1) < 1e-9 && d[1] > 0);
  const mean = [0, 1, 2].map((i) => SKY_DIRS.reduce((s, d) => s + d[i], 0) / SKY_DIRS.length);
  assert.ok(Math.hypot(mean[0], mean[2]!) < 0.03 && Math.abs(mean[1]! - 0.5) < 0.04, mean.join());
});

test('an open field and the foot of a wall have the whole sky', () => {
  assert.equal(share(...at(0, front + 25)), 1);
  assert.ok(share(...at(door, front + 1)) > 0.9);
});

test('the middle of a hall is dark, a step behind its open door lies between, and without the roof it is bright again', () => {
  const inside = share(...at(0, 0), doors), step = share(...at(door, front - 1.2), doors);
  assert.ok(inside < 0.2, `middle ${inside}`);
  assert.ok(step > inside + 0.15 && step < 0.95, `door ${step}`);
  assert.ok(share(...at(0, 0)) <= inside, 'closed doors let no more in');
  assert.equal(share(...at(0, 0), new Set([...doors, ...cells('roof')])), 1);
});

test('roofs, bridges and walls count, what a tank drives over does not', () => {
  const kind = (k: string) => map.props.filter((p) => p.kind === k && !p.part).map((p) => covers(p, map.height(p.x, p.z, -Infinity)));
  assert.ok(kind('stonearch').length > 9 && kind('stonearch').slice(1, -1).every(Boolean));
  assert.ok(map.props.filter((p) => p.part).every((p) => covers(p, p.y)));
  for (const k of ['crate', 'barrel', 'fence', 'sandbags']) assert.ok(!kind(k).some(Boolean), k);
});

test('the hill over the coast tunnel is solid behind the lining, and leaves the road and its top free', async () => {
  const coast = await createMap('coast'), decks = coast.decks.map((d) => d.prop), hill = rock(decks)!, d = coast.decks.find((q) => q.prop.kind === 'tunnel' && Math.abs(q.z - 890) < 10)!, c = Math.cos(d.yaw), n = Math.sin(d.yaw);
  hill.updateMatrixWorld();
  const hits = (side: number, below: number, x: number, y: number, z: number) => new Raycaster(from.set(d.x + side * n, d.deckY - below, d.z + side * c), to.set(x, y, z)).intersectObject(hill).length;
  for (const side of [-9, 9]) for (const [x, y, z] of [[0, 1, 0], [1, 0.2, 0], [-1, 0.2, 0], [0, 0.2, 1], [0, 0.2, -1]] as const) assert.ok(hits(side, 12, x, y, z) > 0, `${side}: ${x}, ${y}, ${z}`);
  assert.equal(hits(0, 14, c, 0, -n), 0, 'along the road');
  assert.equal(hits(0, 0, 0, 1, 0), 0, 'on top');
  assert.equal(rock(map.decks.map((q) => q.prop)), null);
});
