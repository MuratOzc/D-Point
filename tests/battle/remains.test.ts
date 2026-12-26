import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import type { BattleMap, MapProp, PropKind } from '../../src/world/types.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { getGround } from '../../src/content/index.ts';
import { stepGround } from '../../src/battle/ground/index.ts';
import { MatchSim, TICK, neutralInput } from '../../src/battle/match/index.ts';
import { explode } from '../../src/battle/match/blast.ts';
import type { Core } from '../../src/battle/match/core.ts';
import { createMap } from '../helpers/maps.ts';
import { fixedWeather } from '../../src/world/weather.ts';
import { FIT, makeVehicle, testMap } from '../helpers/dynamics.ts';

const DT = 1 / 60, TANKS = (['m18', 't34_85', 'kv2'] as const).map((id) => getGround(id));
const [snow, valley, coast] = await Promise.all((['snow', 'valley', 'coast'] as const).map((id): Promise<BattleMap> => createMap(id, 7))) as [BattleMap, BattleMap, BattleMap];
const arches = snow.props.filter((p) => p.kind === 'stonearch').sort((a, b) => a.x - b.x), top = (p: MapProp) => p.y + 2 * p.half[1];
const arch = arches.reduce((a, b) => (top(b) - snow.height(b.x, b.z, -Infinity) > top(a) - snow.height(a.x, a.z, -Infinity) ? b : a)), DECK = top(arch), HALF = arch.half[0];

function match(): { gone: ReadonlySet<number>; bomb(): void } {
  const sim = new MatchSim({ era: 'ww2', map: snow, weather: fixedWeather('fair', 17), seed: 4, warmupS: 0 }), c = (sim as unknown as { c: Core }).c;
  snow.reopen!(arch.x, arch.z, 60, sim.world.destroyed);
  return { gone: sim.world.destroyed, bomb: () => {
    explode(c, new Vector3(arch.x, DECK, arch.z), { tntKg: 260, surface: 'concrete', by: { playerId: 'x', vehicleId: -1, name: 'x', team: 'red', defId: 't34_85', weapon: 'x' }, shell: null, skip: -1, dist: 0 });
    for (let i = 0; i < 3; i++) sim.step(TICK);
    assert.ok(sim.world.destroyed.has(arch.id), 'the arch has fallen');
  } };
}
function drive(x: number, speed: number, seconds: number, gone: ReadonlySet<number>, each: (v: VehicleState) => void) {
  const def = TANKS[1], v = makeVehicle(def, { x, y: DECK, z: arch.z, yaw: Math.PI / 2, speed }), input = neutralInput();
  v.trackL = v.trackR = speed;
  input.throttle = speed ? 1 : 0;
  for (let t = 0; t < seconds; t += DT) { stepGround(v, def, input, FIT, snow, gone, [], 0, DT); each(v); }
  return v;
}

test('a tank crosses the viaduct while it stands and falls into the gap once an arch is down', () => {
  const { gone, bomb } = match(), from = arch.x - HALF - 14;
  let low = Infinity;
  const over = drive(from, 10, 5, gone, (v) => { low = Math.min(low, v.pos.y); });
  assert.ok(over.pos.x > arch.x + HALF && low > DECK - 0.3, `stands: x ${(over.pos.x - arch.x).toFixed(1)}, lowest ${(low - DECK).toFixed(2)}`);
  bomb();
  for (let u = -HALF + 0.1; u < HALF; u += 0.5) for (let v = -arch.half[2] + 0.1; v < arch.half[2]; v += 0.5) assert.ok(snow.height(arch.x + u, arch.z + v, DECK + 1) < DECK - 3, `floor in the air at ${u.toFixed(1)}, ${v.toFixed(1)}`);
  let far = -Infinity;
  const fell = drive(from, 6, 6, gone, (v) => { if (v.pos.y > DECK - 1) far = Math.max(far, v.pos.x - arch.x + HALF); });
  assert.ok(far < 6, `drives ${far.toFixed(1)} m on air`);
  assert.ok(fell.pos.y < DECK - 5, 'lies below');
  const stood = drive(arch.x, 0, 5, gone, () => {});
  assert.ok(stood.pos.y < DECK - 5, 'what stood on it falls with it');
});

test('no route leads over a fallen arch', () => {
  const span = (m: BattleMap) => m.props.filter((p) => p.kind === 'stonearch').sort((a, b) => a.x + a.z - b.x - b.z);
  for (const [m, used] of [[snow, false], [coast, true]] as const) {
    const row = span(m), mid = row[Math.floor(row.length / 2)], sim = new MatchSim({ era: 'ww2', map: m, weather: fixedWeather('fair', 17), seed: 4, warmupS: 0 }), c = (sim as unknown as { c: Core }).c;
    const along = (p: MapProp, u: number): [number, number] => [p.x + u * Math.cos(p.yaw), p.z - u * Math.sin(p.yaw)], s = Math.cos(mid.yaw) > 0.5 ? 1 : -1, ends = [along(row[0], -40 * s), along(row[row.length - 1], 40 * s)] as const;
    const way = (): { drop: number; onDeck: boolean } => {
      let [x, z] = ends[0], y = m.height(x, z), drop = 0, onDeck = false;
      for (const q of m.findPath(x, z, ...ends[1], y)) {
        const n = Math.max(1, Math.ceil(Math.hypot(q.x - x, q.z - z))), x0 = x, z0 = z;
        for (let k = 1; k <= n; k++) {
          x = x0 + ((q.x - x0) * k) / n; z = z0 + ((q.z - z0) * k) / n;
          const h = m.height(x, z, y + 1);
          drop = Math.max(drop, y - h);
          if (Math.hypot(x - mid.x, z - mid.z) < 5 && Math.abs(h - top(mid)) < 0.5) onDeck = true;
          y = h;
        }
      }
      return { drop, onDeck };
    };
    const whole = way();
    assert.ok(whole.onDeck === used && whole.drop < 2, `${m.id}, whole: ${JSON.stringify(whole)}`);
    explode(c, new Vector3(mid.x, top(mid), mid.z), { tntKg: 260, surface: 'concrete', by: { playerId: 'x', vehicleId: -1, name: 'x', team: 'red', defId: 't34_85', weapon: 'x' }, shell: null, skip: -1, dist: 0 });
    for (let i = 0; i < 3; i++) sim.step(TICK);
    assert.ok(sim.world.destroyed.has(mid.id));
    const cut = way();
    assert.ok(!cut.onDeck && cut.drop < 2, `${m.id}, fallen: ${JSON.stringify(cut)}`);
  }
});

for (const kind of ['wall', 'fence', 'gate'] as PropKind[]) test(`a tank rolls over what is left of a ${kind} without being held or thrown up`, (t) => {
  const one = valley.props.find((p) => p.kind === kind)!, said: string[] = [];
  for (const def of TANKS) for (const kmh of [12, 30, 45]) for (const yaw of [0, 0.5]) for (const broken of [true, false]) {
    const row = [-1, 0, 1].map((k, id): MapProp => ({ ...one, id, x: k * 2 * one.half[0], y: 0, z: 0, yaw: 0, lean: undefined })), speed = Math.min(kmh / 3.6, (0.9 * def.topKmh) / 3.6);
    const run = (props: MapProp[]) => {
      const v = makeVehicle(def, { x: -Math.sin(yaw) * 9, z: -Math.cos(yaw) * 9, yaw, speed }), input = neutralInput(), map = testMap({ props }), gone = new Set(broken ? props.map((p) => p.id) : []), out = { x: 0, z: 0, slow: Infinity, high: 0, up: 0, air: 0 };
      v.trackL = v.trackR = speed;
      input.throttle = 1;
      for (let s = 0; s < 18 / speed + 3; s += DT) {
        for (const id of stepGround(v, def, input, FIT, map, gone, [], 0, DT).crushed) gone.add(id);
        out.slow = Math.min(out.slow, v.vel.length()); out.high = Math.max(out.high, v.pos.y); out.up = Math.max(out.up, v.vel.y);
        if (!v.grounded) out.air += DT;
      }
      return { ...out, x: v.pos.x, z: v.pos.z };
    };
    const free = run([]), on = run(row), name = `${def.id} ${kmh} km/h ${broken ? 'remains' : 'whole'} ${yaw ? 'aslant' : 'straight'}`;
    if (broken) said.push(`${name}: slowest ${(on.slow / free.slow * 100).toFixed(0)} %, up ${on.high.toFixed(2)} m at ${on.up.toFixed(2)} m/s, air ${on.air.toFixed(2)} s`);
    assert.ok(on.z > 5, `${name}: held at ${on.z.toFixed(1)}`);
    if (broken) assert.ok(on.slow > 0.75 * free.slow, `${name}: slowed to ${on.slow.toFixed(1)} of ${free.slow.toFixed(1)} m/s`);
    assert.ok(on.high < 0.5 && on.up < 2 && on.air < 0.15, `${name}: thrown ${on.high.toFixed(2)} m up at ${on.up.toFixed(2)} m/s, ${on.air.toFixed(2)} s in the air`);
  }
  for (const s of said.filter((_, i) => i % 5 === 0)) t.diagnostic(s);
});
