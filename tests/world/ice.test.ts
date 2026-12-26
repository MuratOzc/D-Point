import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Quaternion, Vector3 } from 'three';
import type { Crater } from '../../src/core/types/state.ts';
import type { MapProp } from '../../src/world/types.ts';
import type { VehicleId } from '../../src/core/types/ids.ts';
import { getDef } from '../../src/content/index.ts';
import { breakIce } from '../../src/battle/ground/collide.ts';
import { explode } from '../../src/battle/match/blast.ts';
import type { Core } from '../../src/battle/match/core.ts';
import { MatchSim } from '../../src/battle/match/sim.ts';
import { IceSheet, rim, seams } from '../../src/world/terrain/ice.ts';
import { buildMap } from '../../src/world/make.ts';
import type { GameMap } from '../../src/world/map.ts';
import { recipe } from '../../src/world/maps/sample.ts';
import { ICE, THIN, THIN_T, thin } from '../../src/world/maps/snow/layout.ts';
import { fixedWeather } from '../../src/world/weather.ts';

const NONE: ReadonlySet<number> = new Set();
const sheet = (seed = 7) => {
  let id = 0;
  return new IceSheet({ y: ICE + 0.02, thick: 0.3, crushT: THIN_T, hp: 1.2, fields: THIN.map(({ x, z }) => ({ x, z, half: 42 })), inside: thin }, seed, (x, z, hx, hz) => ({ id: id++, x, z, half: [hx, 0.15, hz] }) as unknown as MapProp);
};
const points = function* (n: number): Generator<[number, number]> { for (let i = 0; i < n; i++) { const t = THIN[i % 3]; yield [t.x + Math.sin(i * 12.9898) * 36, t.z + Math.cos(i * 78.233) * 36]; } };

test('ice: floes are irregular, differ in size and cover all of the thin ice', () => {
  const ice = sheet(), area = ice.floes.filter((f) => f.prop).map((f) => f.pts.length / 8).sort((a, b) => a - b);
  for (const [x, z] of points(6000)) if (thin(x, z) > -1) assert.ok(ice.carries(x, z, NONE), `a gap at ${x},${z}`);
  assert.ok(area[Math.floor(area.length * 0.9)]! > 2 * area[Math.floor(area.length * 0.1)]!, `${area[0]} to ${area.at(-1)} m2`);
  assert.ok(area.length < 1500, `${area.length} floes`);
  const t = performance.now();
  for (const [x, z] of points(60000)) ice.carries(x, z, NONE);
  assert.ok((performance.now() - t) / 60000 < 0.004, 'cheap enough for every wheel of every tank');
});

test('ice: server and client have the same floes, another seed has others', () => {
  const a = sheet(), b = sheet(), c = sheet(8);
  let other = 0, n = 0;
  for (const [x, z] of points(3000)) {
    assert.equal(a.carries(x, z, NONE)?.id, b.carries(x, z, NONE)?.id);
    const p = a.carries(x, z, NONE), q = c.carries(x, z, NONE);
    if (!p || !q) continue;
    n++;
    if (p.x !== q.x || p.z !== q.z) other++;
  }
  assert.ok(other > 0.8 * n);
});

test('ice: a seam is where the floe changes, so the picture ends where one falls in', () => {
  const ice = sheet();
  let near = 0;
  for (const [x, z] of points(4000)) {
    const own = ice.floeAt(x, z, 0.6), rivals = Array.from({ length: seams.n }, (_, i) => [seams.floe[i], seams.gap[i]] as const).sort((a, b) => a[1] - b[1]);
    if (!rivals.length || rivals[0][1] > 0.05) continue;
    near++;
    let least = Infinity;
    for (let a = 0; a < 6.28; a += 0.2) for (let r = 0.01; r < 0.6; r += 0.01) if (ice.floeAt(x + Math.cos(a) * r, z + Math.sin(a) * r) !== own) { least = Math.min(least, r); break; }
    assert.ok(least < 0.2, `seam said to be ${rivals[0][1].toFixed(2)} m away, is ${least.toFixed(2)}`);
  }
  assert.ok(near > 60, `${near}`);
});

test('ice: a shell leaves a round hole of its size, and two holes join', () => {
  const ice = sheet(), { x, z } = THIN[1], hole = (dx: number, radius: number): Crater => ({ x: x + dx, z, radius, depth: 0 });
  ice.holes.push(hole(0, 1.5));
  for (let a = 0; a < 6.28; a += 0.1) {
    const r = rim(ice.holes[0]!, a);
    assert.ok(r > 1.2 && r < 1.8, `${r}`);
    assert.equal(ice.carries(x + Math.cos(a) * (r - 0.05), z + Math.sin(a) * (r - 0.05), NONE), null);
    assert.ok(ice.carries(x + Math.cos(a) * (r + 0.05), z + Math.sin(a) * (r + 0.05), NONE));
  }
  assert.ok(ice.carries(x + 2.2, z, NONE));
  ice.holes.push(hole(2.4, 1.3));
  for (let d = -1; d <= 3.4; d += 0.1) assert.equal(ice.carries(x + d, z, NONE), null, `a bridge ${d.toFixed(1)} m along`);
});

let made: Promise<GameMap> | null = null;
const get = (): Promise<GameMap> => (made ??= buildMap('valley', recipe));
const X = -122, Z = 373;
const battle = (map: GameMap) => {
  map.clearCraters!();
  const sim = new MatchSim({ era: 'ww2', map, weather: fixedWeather('fair', 12), seed: 3, warmupS: 0 });
  sim.addPlayer('b', 'Blue', false, 'blue');
  return { sim, c: (sim as unknown as { c: Core }).c };
};
const bang = (c: Core, dx: number, dz: number, tntKg: number) => explode(c, new Vector3(X + dx, 0.25, Z + dz), { tntKg, surface: c.map.surface(X + dx, Z + dz), by: { vehicleId: -1, playerId: 'x', team: 'red', name: 'x', weapon: 'x' } as never, shell: null, skip: -1, dist: 0 });

test('ice: the sheet stops shells, a hole lets them through, and small arms leave it whole', async () => {
  const map = await get(), { sim, c } = battle(map), from = new Vector3(X, 20, Z), down = new Vector3(0, -1, 0);
  assert.ok(Math.abs(map.raycastTerrain(from, down, 60) - 19.75) < 0.01);
  bang(c, 0, 0, 0.02);
  assert.equal(map.ice!.holes.length, 0);
  bang(c, 0, 0, 2);
  assert.equal(map.ice!.holes.length, 1);
  assert.ok(map.raycastTerrain(from, down, 60) > 21, 'through the hole down to the bed');
  assert.ok(map.height(X, Z, 1) < map.waterLevel && map.height(X + 3, Z, 1) === 0.25);
  assert.equal(sim.world.craters.length, 1);
  bang(c, 0.2, 0, 0.3);
  assert.equal(sim.world.craters.length, 1, 'nothing left to break inside a hole');
});

test('ice: whoever joins later stands on the same ice', async () => {
  const map = await get(), { sim, c } = battle(map);
  for (const [dx, dz, t] of [[0, 0, 2], [2, 1, 3], [-9, 4, 12], [8, -9, 200], [14, -12, 60]] as const) bang(c, dx, dz, t);
  const { craters, destroyed } = sim.world, at: (string | null)[] = [], spots: [number, number][] = [];
  for (let dx = -30; dx <= 30; dx += 0.5) for (let dz = -24; dz <= 24; dz += 0.5) spots.push([X + dx, Z + dz]);
  for (const [x, z] of spots) at.push(map.surface(x, z, 1));
  assert.ok(craters.length === 5 && destroyed.size > 3 && at.includes('water') && at.includes('ice'), `${craters.length} holes, ${destroyed.size} floes`);
  const late = await buildMap('valley', recipe);
  late.bind(new Set(JSON.parse(JSON.stringify([...destroyed])) as number[]));
  for (const k of JSON.parse(JSON.stringify(craters)) as Crater[]) late.applyCrater(k);
  spots.forEach(([x, z], i) => assert.equal(late.surface(x, z, 1), at[i], `${x},${z}`));
  for (const p of map.props) if (p.floe && !destroyed.has(p.id)) assert.ok(map.ice!.left(p) >= 0.28, 'splinters do not hang on');
});

test('ice: it groans for a moment, then gives way under all of a heavy hull and never under a light one', async () => {
  const map = await get(), at = { pos: new Vector3(X, 0.25, Z), quat: new Quaternion() };
  battle(map);
  const stand = (id: VehicleId): { after: number; floes: number } => {
    const def = getDef(id), m = { strain: 0 };
    if (def.kind !== 'ground') throw new Error(id);
    for (let t = 1 / 60; t < 5; t += 1 / 60) {
      const under = breakIce(at, def, m, map, NONE, 1 / 60);
      if (under.length) return { after: t, floes: under.length };
    }
    return { after: Infinity, floes: 0 };
  };
  const tiger = stand('tiger1');
  assert.ok(tiger.after > 0.7 && tiger.after < 1.2, `${tiger.after} s`);
  assert.ok(tiger.floes >= 3, `${tiger.floes} floes`);
  assert.equal(stand('t34_85').floes, 0);
});
