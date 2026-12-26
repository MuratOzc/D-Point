import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Quaternion, Vector3 } from 'three';
import { Breaking, add, crashes, stuffOf, type Fall } from '../../src/sound/breaking.ts';
import { LARGE, SMALL } from '../../src/sound/impacts.ts';
import { MANIFEST } from '../../src/content/sounds/manifest.ts';
import type { BattleMap, MapProp } from '../../src/world/types.ts';
import type { SurfaceKind } from '../../src/core/types/events.ts';
import { KINDS } from '../../src/world/props/kinds.ts';
import { stage, tank, hull } from '../helpers/sound.ts';

test('every ground and every thing has a sound of its own kind', () => {
  for (const { surface } of Object.values(KINDS)) assert.ok(stuffOf(surface), surface);
  const heard = (k: SurfaceKind) => SMALL[k].name;
  assert.equal(new Set([heard('wood'), heard('brick'), heard('metal'), heard('glass'), heard('dirt'), heard('snow')]).size, 6);
  for (const t of [SMALL, LARGE]) for (const n of Object.values(t)) assert.ok(MANIFEST[n.name], n.name);
});
const pile = (...parts: [Parameters<typeof add>[2], number][]): Fall => {
  const f: Fall = { at: { x: 0, y: 0, z: 0 }, tonnes: 0, pieces: 0, by: { masonry: 0, concrete: 0, earth: 0, wood: 0, metal: 0, glass: 0, straw: 0 }, panes: 0 };
  for (const [stuff, t] of parts) add(f, { x: 0, y: 0, z: 0 }, stuff, t);
  return f;
};
test('a fall sounds like what it is made of and how much of it there is', () => {
  assert.deepEqual(crashes(pile(['masonry', 1])).map((c) => c.name), ['break_brick']);
  assert.deepEqual(crashes(pile(['masonry', 30], ['wood', 12], ['glass', 0.05])).map((c) => c.name), ['collapse_brick', 'collapse_timber', 'break_glass']);
  assert.deepEqual(crashes(pile(['metal', 20])).map((c) => c.name), ['collapse_sheet']);
  assert.deepEqual(crashes(pile(['glass', 0.05])).map((c) => c.name), ['break_glass']);
  const lufs = [0.1, 1, 6, 20, 200, 5000].map((t) => crashes(pile(['masonry', t]))[0].lufs);
  assert.deepEqual(lufs, [...lufs].sort((a, b) => a - b));
  assert.ok(lufs.at(-1)! <= -14);
});

const cell = (id: number, of: number, n: number, x: number): MapProp => ({ id, kind: 'brick_cell', x, y: 0, z: -10, yaw: 0, scale: 1, half: [1, 1, 0.2], crushT: 5, hp: 1, solid: true, variant: 0, part: { of, cell: n } });
const block = (cells: number, massT: number) => ({ props: Array.from({ length: cells }, (_, i) => cell(i, 0, i, i)), buildings: [{ shape: { cells: Array.from({ length: cells }, () => ({ massT })) } }] }) as unknown as BattleMap;
test('cells of one building that break together are one collapse', () => {
  const b = new Breaking(), g = stage();
  b.setMap(block(40, 1.5));
  for (let i = 0; i < 40; i++) b.prop(g.s, i);
  b.update(g.s);
  g.s.travel.flush(1);
  assert.deepEqual(g.names(), ['collapse_brick']);
  assert.ok(b.covers({ x: 19.5, y: 1, z: -10 }), 'the shell that did it is not heard on top');
});
test('a building that crumbles on is not voiced for every stone', () => {
  const b = new Breaking(), g = stage();
  b.setMap(block(40, 1.5));
  for (let i = 0; i < 40; i++) { g.s.now = i * 0.05; b.prop(g.s, i); b.update(g.s); }
  g.s.travel.flush(2.1);
  assert.ok(g.s.travel.waiting <= 1 && g.played.length <= 7, `${g.played.length} sounds`);
});
test('a tank driving through a wall is heard as such, from inside in the hull', () => {
  for (const cabin of ['open', 'hull'] as const) {
    const b = new Breaking(), g = stage({ own: tank(-8, 5), cabin });
    b.setMap(block(3, 1));
    b.prop(g.s, 0);
    b.prop(g.s, 1);
    b.update(g.s);
    g.s.travel.flush(0.1);
    assert.deepEqual(g.names(), [cabin === 'hull' ? 'breach_in' : 'breach_out']);
  }
  const b = new Breaking(), still = stage({ own: tank(-8, 0) });
  b.setMap(block(3, 1));
  b.prop(still.s, 0);
  b.update(still.s);
  still.s.travel.flush(0.1);
  assert.deepEqual(still.names(), ['break_brick']);
});

test('something burning close by is heard, far away it is not', () => {
  const b = new Breaking(), g = stage();
  b.setMap(block(3, 1));
  g.s.world.burning.set(1, 50);
  b.update(g.s);
  assert.deepEqual(g.loops, ['fire_loop']);
  g.s.ear.place(new Vector3(0, 0, 400), new Quaternion(), 0);
  b.update(g.s);
  assert.equal(g.loops.length, 1);
});
