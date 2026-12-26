import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import '../../src/view/vehicles/made/make.ts';
import type { Climate, VehicleId } from '../../src/core/types/ids.ts';
import { getDef, roster } from '../../src/content/index.ts';
import { botLook, cleanLook } from '../../src/content/looks.ts';
import { cleanPaints, PAINTS, paintOf, patternScale } from '../../src/content/paints.ts';
import { Rng } from '../../src/core/math.ts';
import { parseClientMsg } from '../../src/net/protocol.ts';
import { getModel } from '../../src/view/vehicles/index.ts';
import { liveryOf } from '../../src/view/vehicles/livery.ts';
import { dye, dyes, paintMaterial } from '../../src/view/vehicles/paint.ts';

const CLIMATES: Climate[] = ['temperate', 'coastal', 'arid', 'snow'], ALL = [...roster('ww2'), ...roster('modern')], tiger = getDef('tiger1');
const UNKNOWN = ['gold', '', 7, null, {}, ['grey'], '__proto__', 'constructor'], GONE = ['tropical', 'kursk', 'yellow', 'winter', 'normandy'];
const sent = (def: VehicleId, paint: unknown) => { const m = parseClientMsg(JSON.stringify({ t: 'spawn', req: 1, def, opts: { point: 1, look: { foliage: 0, decal: null, paint } } })); assert.ok(m?.t === 'spawn'); return m.opts.look?.paint; };

test('every vehicle takes every paint, and the server refuses unknown ones', () => {
  for (const { id } of ALL) {
    for (const p of PAINTS) assert.equal(sent(id, p.id), p.id, `${id} ${p.id}`);
    for (const bad of [...UNKNOWN, ...GONE]) assert.equal(sent(id, bad), null, `${id} ${String(bad)}`);
  }
});
test('a chosen paint has the same colours on every vehicle and map, automatic follows the map', () => {
  for (const def of ALL) for (const c of CLIMATES) {
    for (const p of PAINTS) assert.deepEqual(liveryOf(def, c, undefined, p.id), { ...p.livery, size: p.livery.size * patternScale(def), chosen: true });
    const automatic = liveryOf(def, c);
    assert.ok(!automatic.chosen);
    for (const bad of [...UNKNOWN, ...GONE]) assert.deepEqual(liveryOf(def, c, undefined, cleanLook({ paint: bad }, def).paint), automatic);
  }
  assert.equal(new Set(CLIMATES.map((c) => JSON.stringify(liveryOf(tiger, c)))).size, 3);
});
test('a pattern grows with the vehicle, but slower', () => {
  const long = (id: VehicleId) => { const d = getDef(id).dims; return Math.max(d[0], d[2]); }, by = [...ALL].sort((a, b) => long(a.id) - long(b.id)), [small, big] = [by[0]!, by.at(-1)!];
  assert.ok(patternScale(big) > patternScale(small));
  assert.ok(patternScale(big) / patternScale(small) < long(big.id) / long(small.id));
});
test('bots stay with the paint of the map', () => {
  const rng = new Rng(5);
  for (let i = 0; i < 200; i++) assert.equal(botLook(rng, tiger).paint, null);
});
test('the browser keeps one known paint for each vehicle, and a name that is gone falls back to automatic', () => {
  const ids = ALL.map((d) => d.id);
  assert.deepEqual(cleanPaints({ tiger1: 'grey', p51d: 'dazzle', nothing: 'grey' }, ids), { tiger1: 'grey', p51d: 'dazzle' });
  for (const paint of [...UNKNOWN, ...GONE]) assert.deepEqual(cleanPaints({ tiger1: paint, t34_85: 'sand' }, ids), { t34_85: 'sand' });
  for (const raw of [null, 'grey', undefined, 3, []]) assert.deepEqual(cleanPaints(raw, ids), {});
});
test('a new paint reaches materials that share the values, and automatic comes back exactly', () => {
  const automatic = liveryOf(tiger, 'temperate'), values = (m: THREE.Material) => m.userData.uniforms as Record<string, { value: unknown }>, read = (m: THREE.Material) => JSON.stringify(Object.keys(dyes(automatic)).map((k) => values(m)[k]!.value));
  const m = paintMaterial({ ...tiger.paint, livery: automatic }), first = read(m), colour = values(m).cA!.value;
  for (const p of PAINTS) { const livery = liveryOf(tiger, 'temperate', undefined, p.id); dye(m, livery); assert.equal(read(m), read(paintMaterial({ ...tiger.paint, livery }))); }
  assert.equal(values(m).cA!.value, colour);
  dye(m, automatic);
  assert.equal(read(m), first);
});
test('every paint has a name and a look of its own', () => {
  assert.equal(new Set(PAINTS.map((p) => p.id)).size, PAINTS.length);
  assert.equal(new Set(PAINTS.map((p) => p.name)).size, PAINTS.length);
  assert.equal(new Set(PAINTS.map((p) => JSON.stringify(p.livery))).size, PAINTS.length);
  for (const p of PAINTS) { assert.equal(paintOf(p.id), p); assert.ok(p.name.length < 11, p.name); }
});
test('numbers carry a rim that only a chosen paint shows', () => {
  for (const id of ['tiger1', 'sherman76', 't34_85', 'leopard2a7'] as const) {
    const rims = [...getModel(id).groups.values()].flatMap((parts) => parts.get('rim') ?? []);
    assert.ok(rims.length > 0, id);
    for (const g of rims) assert.ok((g.getAttribute('edge').array as Float32Array).every((e) => e === -1), id);
  }
  for (const c of CLIMATES) assert.equal(dyes(liveryOf(tiger, c)).wash.z, 0);
  for (const p of PAINTS) assert.equal(dyes(liveryOf(tiger, 'temperate', undefined, p.id)).wash.z, 1);
});
