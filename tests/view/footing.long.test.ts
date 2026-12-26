import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera } from 'three';
import type { MapId } from '../../src/core/types/ids.ts';
import { Drifts } from '../../src/view/env/maps/snow/drifts.ts';
import { QUALITY } from '../../src/view/gpu/quality.ts';
import { createMap, type GameMap } from '../helpers/maps.ts';
import { feet, shells } from '../helpers/feet.ts';
import { footings, slots, stances } from '../helpers/ground.ts';

const MAPS: readonly MapId[] = ['valley', 'snow', 'city', 'desert', 'coast'];
const OVERHANG = new Set(['rock', 'avfence', 'quayside', 'tetrapod']);
const BANKED = new Set(['terrace', 'crag']);
const ROUGH = { rock: 0.15, crag: 1, stump: 0.15, log: 0.1, iceblock: 0.2 } as const;
const models = Promise.all((['rock', 'crag', 'stump', 'log', 'iceblock'] as const).map(async (kind) => [kind, await shells(kind)] as const));
let coast: GameMap | undefined;
const get = async (id: MapId) => (id === 'coast' ? (coast ??= await createMap(id, 7)) : createMap(id, 7));
const at = (v: { x: number; z: number }) => `${v.x.toFixed(0)},${v.z.toFixed(0)}`;

for (const id of MAPS) test(`${id}: no gutters beside walls and houses, nothing floats or sinks, floors are level`, async () => {
  const m = await get(id), { found, samples } = slots(m);
  assert.ok(samples > 10000);
  assert.deepEqual(found.map((f) => `${f.kind} ${f.deep.toFixed(2)} m at ${at(f)}`), []);

  const all = stances(m), air = all.filter((q) => q.air > 0.4 && !OVERHANG.has(q.prop.kind)), sunk = all.filter((q) => q.sunk > 0.3 && q.sunk > 1.4 * q.prop.half[1] && !OVERHANG.has(q.prop.kind) && !BANKED.has(q.prop.kind));
  assert.ok(air.length <= all.length / 1000, air.map((q) => `${q.prop.kind} ${q.air.toFixed(2)} m over the ground at ${at(q.prop)}`).join(' | '));
  assert.ok(sunk.length <= all.length / 1000, sunk.map((q) => `${q.prop.kind} ${q.sunk.toFixed(2)} m deep at ${at(q.prop)}`).join(' | '));

  const floors = footings(m), poke = floors.filter((f) => f.poke > 0.1);
  assert.ok(poke.length <= 3, poke.map((f) => `${f.name}: ground ${f.poke.toFixed(2)} m above the floor at ${at(f)}`).join(' | '));
  for (const f of floors) assert.ok(f.air < 4, `${f.name} stands ${f.air.toFixed(2)} m over the ground at ${at(f)}`);
  for (const b of m.buildings!) if (!b.rubble && b.shape.grounds.some((g) => Math.hypot(g.x, g.z) < 1)) assert.ok(Math.abs(m.height(b.x, b.z, b.y) - b.y) < 0.01, `${b.shape.name} at ${at(b)}`);
});

test('coast: the earth behind a fallen retaining wall is a ramp without a step or a hole', async () => {
  const m = await get('coast'), walls = m.ledges.filter((_, i) => i % 9 === 0);
  assert.ok(walls.length > 100);
  let rough = 0;
  for (const l of walls) {
    m.bind(new Set([l.prop.id]));
    const y: number[] = [];
    for (let w = -4; w <= 2.5; w += 0.1) y.push(m.height(l.prop.x + l.sin * w, l.prop.z + l.cos * w));
    if (y.some((v, i) => i > 0 && Math.abs(v - y[i - 1]!) > 0.25)) rough++;
  }
  m.bind(new Set());
  assert.ok(rough <= walls.length / 50, `${rough} of ${walls.length}`);
});

for (const id of MAPS) test(`${id}: no air shows under stones, crags, stumps, logs and ice blocks, and none is buried`, async () => {
  const m = await get(id);
  for (const [kind, looks] of await models) for (const { prop, air, out } of feet(m, kind, looks)) {
    assert.ok(air < 0.06, `${kind} ${prop.variant} at ${at(prop)}: ${air.toFixed(2)} m of air under its edge`);
    assert.ok(out > ROUGH[kind], `${kind} ${prop.variant} at ${at(prop)}: only ${out.toFixed(2)} m out of the ground`);
  }
});

test('snow: drifts lie on the land and do not reach up to a bridge, but for the snow on the viaduct, which goes down with its arches', async () => {
  let down = -1;
  const m = await get('snow'), drifts = new Drifts(Object.assign(Object.create(m) as typeof m, { fallen: (id: number) => id === down }), QUALITY.high), { attributes, index } = drifts.mesh.geometry, p = attributes.position, high: string[] = [];
  assert.ok(index!.count > 300000);
  const cells = drifts['at'], arches = m.decks.filter((d) => d.prop.kind === 'stonearch');
  cells.forEach(({ on }, c) => {
    const { start, count } = drifts.mesh.getGeometryRangeAt(c)!;
    for (let i = start; i < start + count; i += 3) {
      const k = [0, 1, 2].map((q) => index!.getX(i + q)), mid = (f: (v: number) => number) => k.reduce((n, v) => n + f(v) / 3, 0), x = mid((v) => p.getX(v)), z = mid((v) => p.getZ(v)), up = mid((v) => p.getY(v)) - (on ? m.height(x, z) : m.height(x, z, -Infinity));
      if (up > (on ? 0.6 : 3)) high.push(`${up.toFixed(1)} m at ${at({ x, z })}`);
    }
  });
  assert.deepEqual(high, []);
  assert.deepEqual(cells.flatMap(({ on }) => (on ? [on] : [])), arches);
  const eye = new PerspectiveCamera(), { x, deckY, z, prop } = arches[3]!, seen = () => { drifts.update(eye); return cells.flatMap(({ on }, c) => (on && drifts.mesh.getVisibleAt(c) ? [on.prop.id] : [])); };
  eye.position.set(x, deckY + 2, z);
  const all = seen();
  assert.ok(all.includes(prop.id));
  down = prop.id;
  assert.deepEqual(seen(), all.filter((id) => id !== prop.id));
  drifts.dispose();
});
