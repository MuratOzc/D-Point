import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import type { VehicleState } from '../../src/core/types/state.ts';
import '../../src/view/vehicles/made/make.ts';
import type { AirModel } from '../../src/view/vehicles/air/build.ts';
import { getAir } from '../../src/content/index.ts';
import { CABINS } from '../../src/view/vehicles/air/interior.ts';
import { getModel } from '../../src/view/vehicles/index.ts';

const DIR = 'public/assets/air/cabin', KIT = 2 ** 20 * 1.4, ONE = 2 ** 20 * 0.8, LETTERS = 2 ** 20 * 0.35;
interface Gltf { nodes: { name: string; mesh?: number }[]; meshes: { primitives: { indices: number; attributes: Record<string, number> }[] }[]; accessors: { count: number }[]; }
const read = (id: string) => { const d = readFileSync(`${DIR}/${id}.glb`); return JSON.parse(d.toString('utf8', 20, 20 + d.readUInt32LE(12))) as Gltf; };
const state = (stick: [number, number, number], throttle: number) => ({ stick: { x: stick[0], y: stick[1], z: stick[2] }, throttle }) as unknown as VehicleState;

test('the shared cockpit surfaces and every cockpit stay small', () => {
  const sheets = readdirSync(DIR).filter((f) => f.endsWith('.webp')), weigh = (all: string[]) => all.reduce((n, f) => n + statSync(`${DIR}/${f}`).size, 0);
  assert.equal(sheets.filter((f) => !f.startsWith('print_')).length, 12);
  assert.ok(weigh(sheets.filter((f) => !f.startsWith('print_'))) < KIT);
  for (const team of new Set(CABINS.values())) assert.ok(weigh([`print_${team}.webp`, `print_${team}_n.webp`]) < LETTERS, team);
  for (const id of CABINS.keys()) assert.ok(statSync(`${DIR}/${id}.glb`).size < ONE, id);
});

for (const id of CABINS.keys()) {
  test(`${id}: cockpit from the kit has its parts and keeps to the triangle limit`, () => {
    assert.ok(existsSync(`${DIR}/${id}.glb`));
    const g = read(id), { cabin } = getModel(id) as AirModel, names = g.nodes.filter((n) => n.mesh !== undefined).map((n) => n.name);
    assert.ok(cabin);
    for (const part of ['still', 'still+', 'shade', ...Object.keys(cabin.moves)]) assert.ok(names.includes(part), part);
    let drawn = 0;
    for (const n of g.nodes) if (n.mesh !== undefined) for (const p of g.meshes[n.mesh].primitives) {
      for (const a of ['POSITION', 'NORMAL', 'TEXCOORD_0', 'TEXCOORD_1', 'COLOR_0']) assert.ok(n.name === 'shade' || a in p.attributes, `${n.name} ${a}`);
      if (n.name !== 'shade') drawn += g.accessors[p.indices].count / 3;
    }
    assert.ok(drawn > 20000 && drawn < 62000, `${drawn} triangles`);
  });
  test(`${id}: stick, throttle and pedals follow the pilot`, () => {
    const m = (getModel(id) as AirModel).cabin!.moves, rest = state([0, 0, 0], 0.5);
    for (const part of ['stick', 'pedal_l', 'pedal_r']) assert.ok(m[part](rest, 0).every((a) => Math.abs(a) < 1e-9), part);
    assert.ok((m.throttle(state([0, 0, 0], 1), 0)[0] - m.throttle(state([0, 0, 0], 0), 0)[0]) * (getAir(id).rotor ? -1 : 1) > 0);
    if (m.gear) assert.ok(m.gear(rest, 0)[0] < 0 && m.gear(rest, 1)[0] > 0 && Math.abs(m.gear(rest, 0.5)[0]) < 0.1, 'gear lever');
    assert.ok(m.pedal_l(state([0, 1, 0], 0), 0)[0] * m.pedal_r(state([0, 1, 0], 0), 0)[0] < 0);
  });
}
