import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import type { VehicleId } from '../../src/core/types/ids.ts';
import { getDef } from '../../src/content/index.ts';
import { stepsOf } from '../../src/view/vehicles/lod.ts';
import { readVehicle } from '../../src/view/vehicles/made/file.ts';
import { recipeOf } from '../../src/view/vehicles/made/known.ts';
import { vehicleOf } from '../../src/view/vehicles/made/make.ts';
import type { AOVolume } from '../../src/view/vehicles/shadebake.ts';
import { shadesOf } from '../../src/view/vehicles/shades.ts';
import { stand } from '../../src/view/vehicles/stand.ts';
import { BUILT, madeVehicles } from '../../tools/made-vehicles.ts';

globalThis.fetch = () => new Promise(() => {});
export const names = madeVehicles();
export const open = (id: VehicleId) => { const b = readFileSync(join(BUILT, names[id])); return readVehicle(getDef(id), b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); };

/** Goes through both at once and tells where they part. */
function partings(a: unknown, b: unknown) {
  const found: string[] = [], pairs = new Map<unknown, unknown>();
  let numbers = 0;
  const walk = (x: unknown, y: unknown, at: string) => {
    if (typeof x !== 'object' && typeof x !== 'function' || x === null) { if (!Object.is(x, y)) found.push(`${at}: ${String(x)} ${String(y)}`); return; }
    if (pairs.has(x)) { if (pairs.get(x) !== y) found.push(`${at}: shared here, not there`); return; }
    pairs.set(x, y);
    if (typeof x === 'function') { const [p, q] = [recipeOf(x), recipeOf(y as object)]; if (!p || !q) found.push(`${at}: an unknown function`); else walk([p[0], p[1]], [q[0], q[1]], `${at}()`); return; }
    if (typeof y !== 'object' || y === null) { found.push(`${at}: missing`); return; }
    if (x instanceof THREE.BufferGeometry) {
      const g = y as THREE.BufferGeometry, lists = { ...x.attributes, ...(x.index && { index: x.index }) } as Record<string, THREE.BufferAttribute>, own = { ...g.attributes, ...(g.index && { index: g.index }) } as Record<string, THREE.BufferAttribute>;
      if (Object.keys(lists).join() !== Object.keys(own).join()) { found.push(`${at}: ${Object.keys(lists).join()} ${Object.keys(own).join()}`); return; }
      if (!x.boundingSphere!.equals(g.boundingSphere!)) found.push(`${at}: sphere`);
      for (const [name, p] of Object.entries(lists)) {
        const q = own[name], u = p.array, v = q.array;
        if (u.constructor !== v.constructor || u.length !== v.length || p.itemSize !== q.itemSize || p.count !== q.count) { found.push(`${at}.${name}: another list`); continue; }
        numbers += u.length;
        for (let i = 0; i < u.length; i++) if (!Object.is(u[i], v[i])) { found.push(`${at}.${name}[${i}]: ${u[i]} ${v[i]}`); break; }
      }
      return;
    }
    if (x instanceof Map) { const p = [...x], q = [...(y as typeof x)]; walk(p.length, q.length, `${at}.size`); p.forEach(([k, v], i) => { walk(k, q[i]?.[0], `${at}<${i}>`); walk(v, q[i]?.[1], `${at}.${typeof k === 'string' ? k : i}`); }); return; }
    if (x instanceof Uint8Array) { numbers += x.length; if (Buffer.compare(x, y as Uint8Array)) found.push(`${at}: other bytes`); return; }
    const keys = Object.keys(x).filter((k) => (x as Record<string, unknown>)[k] !== undefined);
    for (const k of new Set([...keys, ...Object.keys(y).filter((k) => (y as Record<string, unknown>)[k] !== undefined)])) walk((x as Record<string, unknown>)[k], (y as Record<string, unknown>)[k], `${at}.${k}`);
  };
  walk(a, b, '');
  return { found, numbers };
}

export function proveVehicle(id: VehicleId): void {
  const want = vehicleOf(id), got = open(id), def = getDef(id), rest = got.charred?.();
  const steps = [...want.steps.keys()].map((g) => [g, stepsOf(g)] as const), theirs = new Map<THREE.BufferGeometry, unknown>();
  const { found, numbers } = partings({ model: want.model, stand: want.stand, rest: want.rest && [want.rest.model, want.rest.stand] }, { model: { ...got, charred: undefined }, stand: stand(def, got), rest: rest && [rest, stand(def, rest)] });
  assert.deepEqual(found, []);
  assert.ok(numbers > 50_000, `${numbers} numbers compared`);
  for (const parts of [...got.groups.values(), ...(got.nodes ?? []).map((n) => n.parts)]) for (const g of parts.values()) theirs.set(g, stepsOf(g));
  const mine = new Map<THREE.BufferGeometry, unknown>();
  for (const parts of [...want.model.groups.values(), ...(want.model.nodes ?? []).map((n) => n.parts)]) for (const g of parts.values()) mine.set(g, steps.find(([s]) => s === g)![1]);
  assert.deepEqual(partings([...mine.values()], [...theirs.values()]).found, []);
  if (def.kind === 'ground') for (const part of ['hull', 'turret'] as const) {
    const a = want.shades![part], b: AOVolume = shadesOf(def, got)[part];
    assert.deepEqual([b.tex.image.data, b.min.toArray()], [a.data, a.min]);
  }
}
