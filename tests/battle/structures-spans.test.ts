import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import type { BattleMap, MapProp } from '../../src/world/types.ts';
import type { SimEvent } from '../../src/core/types/events.ts';
import type { V3 } from '../../src/core/types/ids.ts';
import { MatchSim, TICK } from '../../src/battle/match/index.ts';
import { explode } from '../../src/battle/match/blast.ts';
import type { Core } from '../../src/battle/match/core.ts';
import { createMap } from '../helpers/maps.ts';
import { fixedWeather } from '../../src/world/weather.ts';

const map: BattleMap = await createMap('valley');
const spans = map.props.filter((p) => p.kind === 'bridge');
const fresh = (): { sim: MatchSim; bomb(at: V3, tntKg: number): SimEvent[] } => {
  const sim = new MatchSim({ era: 'ww2', map, weather: fixedWeather('fair', 17), seed: 4, warmupS: 0 }), c = (sim as unknown as { c: Core }).c;
  map.clearCraters?.();
  for (const p of spans) map.reopen!(p.x, p.z, 40, sim.world.destroyed);
  return { sim, bomb: (at, tntKg) => {
    explode(c, new Vector3(...at), { tntKg, surface: 'concrete', by: { playerId: 'x', vehicleId: -1, name: 'x', team: 'red', defId: 't34_85', weapon: 'x' }, shell: null, skip: -1, dist: 0 });
    const out: SimEvent[] = [];
    for (let i = 0; i < 3; i++) { sim.step(TICK); out.push(...sim.drainEvents()); }
    return out;
  } };
};
const top = (p: MapProp) => p.y + 2 * p.half[1];
const along = (p: MapProp, u: number): [number, number] => [p.x + u * Math.cos(p.yaw), p.z - u * Math.sin(p.yaw)];

test('shells and near misses leave a bridge standing, two medium bombs on it do not', () => {
  const { sim, bomb } = fresh(), p = spans[0], side: V3 = [p.x + 18 * Math.sin(p.yaw), top(p), p.z + 18 * Math.cos(p.yaw)];
  for (let i = 0; i < 6; i++) bomb([p.x, top(p), p.z], 5.8);
  for (let i = 0; i < 3; i++) bomb(side, 121);
  assert.ok(!sim.world.destroyed.has(p.id));
  bomb([p.x, top(p), p.z], 121);
  assert.ok(!sim.world.destroyed.has(p.id));
  const ev = bomb([...along(p, 14).slice(0, 1), top(p), along(p, 14)[1]] as unknown as V3, 121);
  assert.ok(sim.world.destroyed.has(p.id) && ev.some((e) => e.t === 'prop' && e.propId === p.id));
  assert.ok(sim.world.craters.some((k) => k.depth < 0), 'stones lie in the river');
});

for (const [i, p] of spans.entries()) test(`traffic uses bridge ${i}, goes round it once it has fallen and still reaches the far bank`, () => {
  const { sim, bomb } = fresh(), [ax, az] = along(p, -p.half[0] - 25), [bx, bz] = along(p, p.half[0] + 25);
  const over = () => { let x = ax, z = az; for (const q of map.findPath(ax, az, bx, bz)) { for (let k = 0; k <= 1; k += 0.1) if (Math.hypot(x + (q.x - x) * k - p.x, z + (q.z - z) * k - p.z) < 8) return true; x = q.x; z = q.z; } return false; };
  assert.ok(over(), 'uses the bridge while it stands');
  bomb([p.x, top(p), p.z], 260);
  assert.ok(map.height(p.x, p.z) < top(p) - 3, 'nothing to drive on');
  const way = map.findPath(ax, az, bx, bz), end = way[way.length - 1];
  assert.ok(!over(), 'leads into the gap');
  assert.ok(way.length > 1 && Math.hypot(end.x - bx, end.z - bz) < 15, 'no way across');
  sim.world.destroyed.clear();
});

test('no grass grows on the floor of a house', () => {
  const inside = map.buildings!.flatMap((b) => b.shape.grounds.map((g) => [b.x + g.x * b.c + g.z * b.s, b.z - g.x * b.s + g.z * b.c] as const));
  assert.ok(inside.length > 100);
  assert.equal(inside.filter(([x, z]) => (map as unknown as { grass(x: number, z: number): number }).grass(x, z) > 0).length, 0);
});

test('shells pass cleanly along bridge roadways and through open steel truss sides', () => {
  const dead = new Set<number>();
  for (const p of spans) {
    const c = Math.cos(p.yaw), sn = Math.sin(p.yaw), deck = top(p);
    for (const lat of [-1.8, 0, 1.8]) {
      const o = new Vector3(p.x - (p.half[0] + 6) * c + lat * sn, deck + 0.8, p.z + (p.half[0] + 6) * sn + lat * c);
      const hit = map.raycastProps(o, new Vector3(c, 0, -sn), p.half[0] * 2 + 12, dead, true);
      assert.equal(hit?.prop.id === p.id, false, `bridge ${p.variant} roadway blocked at lat=${lat}`);
    }
  }
  const truss = spans.find((p) => p.variant === 1)!;
  const c = Math.cos(truss.yaw), sn = Math.sin(truss.yaw), deck = top(truss);
  let open = 0, total = 0;
  for (let u = -truss.half[0] + 4; u <= truss.half[0] - 4; u += 2) for (const dy of [0.6, 1.1]) {
    total++;
    const o = new Vector3(truss.x + u * c - (truss.half[2] + 5) * sn, deck + dy, truss.z - u * sn - (truss.half[2] + 5) * c);
    if (!map.raycastProps(o, new Vector3(sn, 0, c), truss.half[2] * 2 + 10, dead, true)) open++;
  }
  assert.ok(open / total > 0.5, `expected open truss gaps to pass rounds, got ${open}/${total}`);
});
