import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type * as THREE from 'three';
import type { VehicleId } from '../../src/core/types/ids.ts';
import { fielded, getDef, roster } from '../../src/content/index.ts';
import { stepsOf } from '../../src/view/vehicles/lod.ts';
import { readVehicle } from '../../src/view/vehicles/made/file.ts';
import { Rig } from '../../src/view/vehicles/rig.ts';
import { names, open, proveVehicle } from '../helpers/made-vehicles.ts';

const SOME: readonly VehicleId[] = ['tiger1', 'm19', 'nkl42', 't90m', 'p51d', 'ah64d'];

test('every vehicle that can be fielded has a file', () => {
  const ids = (['ww2', 'modern'] as const).flatMap((era) => roster(era).flatMap((d) => [d.id, fielded(d.id, 'snow'), fielded(d.id, 'temperate')]));
  assert.deepEqual([...new Set(ids)].filter((id) => !names[id]), []);
});

describe('a vehicle read from its file is the computed one to the last bit', () => {
  for (const id of SOME) test(id, () => proveVehicle(id));
});

test('nothing is computed or unpacked when a vehicle from a file takes the field', () => {
  for (const id of SOME) {
    const model = open(id), read = new Set<string>(), watch = (g: THREE.BufferGeometry | undefined, name: string) => { for (const [k, a] of Object.entries({ ...g?.attributes, index: g?.index })) if (a && !Object.getOwnPropertyDescriptor(a, 'array')!.get) read.add(`${name}.${k}`); };
    new Rig(getDef(id), model).enlist(true);
    for (const [group, parts] of model.groups) for (const [mat, g] of parts) { watch(g, `${id} ${group} ${mat}`); stepsOf(g).forEach((s, i) => { if (s && s !== g) watch(s, `${id} ${group} ${mat} step ${i}`); }); }
    for (const [i, n] of (model.nodes ?? []).entries()) for (const g of n.parts.values()) { watch(g, `${id} node ${i}`); stepsOf(g).forEach((s, k) => { watch(s, `${id} node ${i} step ${k}`); }); }
    assert.deepEqual([...read], []);
  }
});

test('a page that is no file of a vehicle is refused', () => {
  assert.throws(() => readVehicle(getDef('tiger1'), new TextEncoder().encode('<!doctype html><title>D Point</title>').buffer as ArrayBuffer), /no file/);
});
