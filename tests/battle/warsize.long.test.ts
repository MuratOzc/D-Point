import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MapId, Team } from '../../src/core/types/ids.ts';
import type { SimEvent } from '../../src/core/types/events.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { AIR_IDS, GROUND_IDS, getDef } from '../../src/content/index.ts';
import { MAPS, mapInfo } from '../../src/world/maps/list.ts';
import { SMALL } from '../../src/world/maps/small.ts';
import { cleanSolo } from '../../src/play/store.ts';
import { TICK, neutralInput, spawnCost, spawnError } from '../../src/battle/match/index.ts';
import { SIDE_MAX, freeRoam, stakesFor } from '../../src/battle/match/size.ts';
import { SoloSession, type SoloOptions } from '../../src/battle/solo.ts';
import { createMap } from '../helpers/maps.ts';
import { fixedWeather } from '../../src/world/weather.ts';

const solo = async (o: Partial<SoloOptions> & { own: number; foes: number }, id: MapId = 'valley') =>
  new SoloSession({ map: await createMap(id), era: 'ww2', weather: fixedWeather('clear', 12), callsign: 'Me', difficulty: 'regular', seed: 9, ...o });
const count = (s: SoloSession) => { const n = { blue: 0, red: 0 }; for (const p of s.world.players.values()) n[p.team]++; return n; };
const sideOf = (s: SoloSession) => s.world.players.get('local')!.team;
const other = (t: Team) => (t === 'blue' ? 'red' : 'blue');
function run(s: SoloSession, seconds: number, each?: (e: SimEvent[]) => void) {
  for (let i = 0; i < seconds / TICK; i++) { s.update(TICK * 1.0001); const e = s.drainEvents(); each?.(e); }
}

test('alone, five minutes pass without an end, an enemy or a bill', async () => {
  const s = await solo({ own: 1, foes: 0 }), w = s.world, me = w.players.get('local')!, seen: SimEvent[] = [];
  assert.ok(freeRoam(w) && w.phase === 'battle' && w.zones.every((z) => z.owner === me.team));
  for (const id of [...GROUND_IDS.ww2, ...AIR_IDS.ww2]) {
    const def = getDef(id), point = def.kind === 'air' ? 'air' : 1;
    assert.equal(spawnError(w, s.map, 'local', id, { point }), null, id);
    assert.ok(spawnCost(def) <= me.sp);
  }
  assert.equal(s.spawn('t34_85', { point: 1 }), null);
  s.setInput({ ...neutralInput(), throttle: 1, fire: true });
  run(s, 150, (e) => seen.push(...e));
  if (w.vehicles.get(me.vehicleId!)?.alive) s.act({ type: 'bail' });
  run(s, 6);
  assert.equal(s.spawn('b29', { point: 'air' }), null, 'the dearest aircraft right after a loss');
  run(s, 150, (e) => seen.push(...e));
  assert.deepEqual([w.phase, w.winner, w.players.size], ['battle', null, 1]);
  assert.ok(w.clock > 300, 'the clock counts up');
  assert.ok(!seen.some((e) => e.t === 'phase' || e.t === 'zone' || e.t === 'nuke'));
});

test('a duel is one against one, ends, and stays a duel in the next battle', async () => {
  const s = await solo({ own: 1, foes: 1 }), w = s.world;
  assert.deepEqual(count(s), { blue: 1, red: 1 });
  assert.equal(w.stake, 150);
  run(s, 60);
  assert.ok([...w.vehicles.values()].some((v) => v.bot && v.alive), 'the enemy is in the field');
  for (let i = 0; i < 12 && w.phase === 'battle'; i++) {
    const foe = [...w.vehicles.values()].find((v) => v.bot && v.alive);
    if (foe) s.sim.destroy(foe.id, 'crew');
    run(s, 14);
  }
  assert.deepEqual([w.phase, w.winner], ['ended', sideOf(s)]);
  run(s, 22);
  assert.ok(w.phase !== 'ended');
  assert.deepEqual(count(s), { blue: 1, red: 1 });
});

test('uneven sides keep their sizes and the player keeps the team mates', async () => {
  const s = await solo({ own: 3, foes: 9 }), w = s.world, mates = () => [...w.players.values()].filter((p) => p.team === sideOf(s)).map((p) => p.id).sort().join(), before = mates();
  assert.deepEqual([count(s)[sideOf(s)], count(s)[other(sideOf(s))]], [3, 9]);
  for (let i = 0; i < 4; i++) {
    w.phase = 'ended';
    w.clock = 0.01;
    run(s, 0.1);
    assert.deepEqual([count(s)[sideOf(s)], mates()], [3, before]);
  }
});

const boxes = (a: VehicleState, b: VehicleState) => {
  const half = (v: VehicleState): [number, number] => { const d = getDef(v.defId).dims; return [d[0] / 2, d[2] / 2]; };
  const yaw = (v: VehicleState) => Math.atan2(2 * (v.quat.x * v.quat.z + v.quat.w * v.quat.y), 1 - 2 * (v.quat.x ** 2 + v.quat.y ** 2));
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, ha = half(a), hb = half(b), ya = yaw(a), yb = yaw(b);
  const axes = [ya, ya + Math.PI / 2, yb, yb + Math.PI / 2].map((t) => [Math.sin(t), Math.cos(t)] as const);
  const reach = (h: readonly [number, number], t: number, [x, z]: readonly [number, number]) => h[1] * Math.abs(Math.sin(t) * x + Math.cos(t) * z) + h[0] * Math.abs(Math.cos(t) * x - Math.sin(t) * z);
  return axes.every((n) => Math.abs(dx * n[0] + dz * n[1]) < reach(ha, ya, n) + reach(hb, yb, n));
};
for (const { id } of MAPS) test(`${id}: ${SIDE_MAX} against ${SIDE_MAX}, nobody comes in inside another`, async (t) => {
  const s = await solo({ own: SIDE_MAX, foes: SIDE_MAX, era: 'modern' }, id), w = s.world;
  assert.deepEqual(count(s), { blue: SIDE_MAX, red: SIDE_MAX });
  assert.equal(new Set([...w.players.values()].map((p) => p.name)).size, SIDE_MAX * 2);
  let spawns = 0, nearest = 1e9;
  run(s, 12, (events) => {
    for (const e of events) {
      if (e.t !== 'spawn') continue;
      const v = w.vehicles.get(e.vehicleId)!, air = getDef(v.defId).kind === 'air';
      spawns++;
      for (const o of w.vehicles.values()) {
        if (o === v || !o.alive) continue;
        const d = o.pos.distanceTo(v.pos);
        nearest = Math.min(nearest, d);
        assert.ok(air ? d > 15 : Math.abs(o.pos.y - v.pos.y) > 8 || !boxes(v, o), `${v.defId} stands in ${o.defId}, ${d.toFixed(1)} m apart`);
      }
    }
  });
  t.diagnostic(`${spawns} spawns, nearest ${nearest.toFixed(1)} m`);
  assert.ok(spawns >= SIDE_MAX * 2 - 1, `${spawns} came in`);
});

test('one spawn point holds a whole team of the largest size', async () => {
  const s = await solo({ own: SIDE_MAX, foes: 0 }), w = s.world, at: VehicleState[] = [];
  for (const p of w.players.values()) {
    assert.equal(s.sim.spawn(p.id, 'tiger1', { point: 0 }), null);
    const v = w.vehicles.get(p.vehicleId!)!;
    assert.ok(at.every((o) => !boxes(v, o)));
    at.push(v);
  }
});

test('tickets follow the size of the war', () => {
  for (const { id } of MAPS) {
    const t = (own: number, foes: number) => stakesFor(id, own, foes).tickets;
    assert.equal(t(10, 10), mapInfo(id).tickets);
    assert.equal(t(1, 1), 150);
    if (SMALL[id]) assert.equal(t(6, 6), SMALL[id].tickets);
    assert.equal(t(5, 0), 0);
    assert.ok(t(32, 32) > t(10, 10) * 3 && t(4, 4) < t(10, 10) / 2 && t(1, 32) < t(10, 10));
  }
});

test('waiting buys an aircraft in a duel within eight minutes, and never in a full battle', async () => {
  const dearest = Math.min(...AIR_IDS.ww2.map((id) => getDef(id).cost));
  for (const [n, can] of [[1, true], [10, false]] as const) {
    const s = await solo({ own: n, foes: n, difficulty: 'cook' }), me = s.world.players.get('local')!;
    me.sp = 0;
    let t = 0;
    for (; t < (can ? 480 : 60) && me.sp < dearest; t += 20) { if (!can) me.sp = Math.max(me.sp, 299); run(s, 20); }
    assert.equal(me.sp >= dearest, can, `${n} a side: ${me.sp} points after ${t} s`);
  }
});

test('old saved setups load, broken ones are repaired', () => {
  const old = cleanSolo({ map: 'city', difficulty: 'veteran', botsPerTeam: 12 });
  assert.deepEqual([old.map, old.difficulty, old.own, old.foes, 'botsPerTeam' in old], ['city', 'veteran', 12, 12, false]);
  const size = (o: Parameters<typeof cleanSolo>[0]): [number, number] => { const s = cleanSolo(o); return [s.own, s.foes]; };
  assert.deepEqual(size(undefined), [12, 12]);
  assert.deepEqual(size({ own: 1, foes: 0 }), [1, 0]);
  assert.deepEqual(size({ own: 0, foes: 900 }), [1, SIDE_MAX]);
  assert.deepEqual(size({ own: NaN, foes: 2.4 }), [12, 2]);
});
