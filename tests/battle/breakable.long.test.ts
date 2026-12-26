import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MapId } from '../../src/core/types/ids.ts';
import type { MapProp, PropKind } from '../../src/world/types.ts';
import { getGround } from '../../src/content/index.ts';
import { MAPS } from '../../src/world/maps/list.ts';
import { stepGround } from '../../src/battle/ground/index.ts';
import { givesWay } from '../../src/battle/ground/collide.ts';
import { neutralInput } from '../../src/battle/match/index.ts';
import { KINDS } from '../../src/world/props/kinds.ts';
import { createMap } from '../helpers/maps.ts';
import { FIT, makeVehicle, testMap } from '../helpers/dynamics.ts';

const LOW_M = 3.5, MOST_T = 62, SPEED = 40 / 3.6, SECONDS = 4, DT = 1 / 60;
const M18 = getGround('m18');
const BRIDGES = new Set<PropKind>(['bridge', 'viaduct', 'pillar', 'pier', 'stonearch', 'stonepier', 'railtunnel', 'tunnel']);
const NATURE = new Set<PropKind>(['rock', 'iceblock', 'icesheet', 'snowbank', 'stump', 'log']);
const made = (p: MapProp) => !KINDS[p.kind].leafy && !NATURE.has(p.kind);
const high = (p: MapProp) => p.half[1] * 2;

function passes(p: MapProp) {
  const { half } = p, across = half[0] >= half[2], deep = across ? half[2] : half[0], thing: MapProp = { ...p, id: 0, x: 0, y: 0, z: 0, yaw: across ? 0 : Math.PI / 2 };
  const start = -deep - M18.dims[2] / 2 - 0.5, v = makeVehicle(M18, { z: start, speed: SPEED }), input = neutralInput(), map = testMap({ props: [thing] }), gone = new Set<number>();
  v.trackL = v.trackR = SPEED;
  input.throttle = 1;
  for (let t = 0; t < SECONDS; t += DT) for (const id of stepGround(v, M18, input, FIT, map, gone, [], 0, DT).crushed) gone.add(id);
  return gone.has(0) || v.pos.z > deep;
}

for (const id of MAPS.map((m) => m.id) as MapId[]) test(`${id}: whatever people made and a tank can look over breaks`, async (t) => {
  const map = await createMap(id, 7), kinds = new Map<string, MapProp>(), cells = new Map<string, number>(), firm = new Map<string, number>();
  let looked = 0;
  for (const p of map.props) {
    if (!p.solid) continue;
    const low = made(p) && high(p) <= LOW_M && !p.deck && !BRIDGES.has(p.kind);
    if (low) {
      looked++;
      assert.ok(Number.isFinite(p.hp), `${p.kind} at ${p.x.toFixed(0)}, ${p.z.toFixed(0)} survives any blast`);
      if (!p.part) assert.ok(p.crushT <= MOST_T, `${p.kind} at ${p.x.toFixed(0)}, ${p.z.toFixed(0)} needs ${p.crushT} t`);
    }
    if (p.deck) continue;
    if (p.part) { if (!givesWay(p, M18.massT, SPEED)) { const name = `${map.buildings![p.part.of].shape.name}/${p.kind}`; cells.set(name, (cells.get(name) ?? 0) + 1); } continue; }
    const key = `${p.kind}|${p.crushT.toFixed(0)}|${p.half.map((h) => h.toFixed(0)).join()}`;
    if (!kinds.has(key)) kinds.set(key, p);
    firm.set(key, (firm.get(key) ?? 0) + 1);
  }
  assert.ok(looked > 100, `only ${looked} things looked at`);
  const stops = new Map<string, number>(), low: string[] = [];
  for (const [key, p] of kinds) if (!passes(p)) {
    stops.set(p.kind, (stops.get(p.kind) ?? 0) + firm.get(key)!);
    if (made(p) && high(p) <= LOW_M && !BRIDGES.has(p.kind)) low.push(`${p.kind} ${p.crushT} t ${p.half.map((h) => (h * 2).toFixed(1)).join(' x ')}`);
  }
  const list = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ') || 'nothing';
  t.diagnostic(`${id}: ${looked} low things, ${kinds.size} sorts driven at; stop an M18: ${list(stops)}`);
  t.diagnostic(`${id}: building parts that stand a hit by an M18 at 40 km/h: ${list(cells)}`);
  assert.deepEqual(low, []);
});
