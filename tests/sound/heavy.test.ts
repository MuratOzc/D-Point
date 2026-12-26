import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Quaternion, Vector3 } from 'three';
import { Heavy } from '../../src/sound/heavy.ts';
import type { Stage } from '../../src/sound/stage.ts';
import type { Play } from '../../src/sound/voices.ts';
import type { BattleMap, MapProp } from '../../src/world/types.ts';
import type { SurfaceKind } from '../../src/core/types/events.ts';
import { getDef } from '../../src/content/index.ts';
import { MatchSim } from '../../src/battle/match/index.ts';
import { explode } from '../../src/battle/match/blast.ts';
import type { Core } from '../../src/battle/match/core.ts';
import { tripS } from '../../src/world/props/heft.ts';
import { boundsOf } from '../../src/world/props/shape.ts';
import { fixedWeather } from '../../src/world/weather.ts';
import { createMap } from '../helpers/maps.ts';
import { field, inputOf, run } from '../helpers/match-range.ts';
import { stage, tank } from '../helpers/sound.ts';

const thing = (kind: MapProp['kind'], o: Partial<MapProp> = {}) => ({ id: 0, kind, x: 0, y: 0, z: 0, half: [1.3, 1.3, 3], yaw: 0, scale: 1, solid: true, ...o }) as unknown as MapProp;
const lies = (p: MapProp, to: Partial<{ x: number; y: number; z: number; tip: number }>) => ({ x: to.x ?? p.x, z: to.z ?? p.z, radius: 0, depth: 0, shift: { id: p.id, y: to.y ?? p.y, yaw: p.yaw, tip: to.tip ?? 0, lean: [0, 0] as const } });
function shoved(kind: MapProp['kind'], to: Parameters<typeof lies>[1], o: { surface?: SurfaceKind; at?: number; from?: Partial<MapProp>; setup?: (g: ReturnType<typeof stage>) => void } = {}) {
  const p = thing(kind, { z: o.at ?? 0, ...o.from }), h = new Heavy(), g = stage(), loops: { t: number; name: string; lufs: number }[] = [], hits: { t: number; p: Play }[] = [];
  g.s.loops = { want: (_k: number, name: string, _b: string, lufs: number) => { loops.push({ t: g.s.now, name, lufs }); } } as unknown as Stage['loops'];
  o.setup?.(g);
  h.setMap({ props: [p], surface: () => o.surface ?? 'grass' } as unknown as BattleMap);
  h.shift(g.s, lies(p, { z: p.z, ...to }));
  for (let t = 0; t < 3; t += 1 / 60) { g.s.now = t; h.update(g.s); g.s.travel.flush(t); for (const q of g.played.splice(0)) hits.push({ t, p: q }); }
  return { loops, hits, names: hits.map((x) => x.p.name) };
}
test('a heavy thing that is shoved grinds for as long as it moves, by weight, speed and ground', () => {
  const slow = shoved('hulk', { x: 0.4 }), fast = shoved('hulk', { x: 2 }), light = shoved('orecart', { x: 2 }), road = shoved('container', { x: 2 }, { surface: 'road' }), stone = shoved('tetrapod', { x: 2 });
  assert.deepEqual([slow.loops[0].name, road.loops[0].name, stone.loops[0].name], ['push_loop', 'scrape_loop', 'stone_drag']);
  assert.ok(Math.abs(fast.loops.at(-1)!.t - tripS(0, 0)) < 0.04, `${fast.loops.at(-1)!.t}`);
  assert.ok(fast.loops[0].lufs > slow.loops[0].lufs + 4 && fast.loops[0].lufs > light.loops[0].lufs + 4);
  assert.deepEqual(fast.names, [], 'nobody ran into it');
  assert.ok(shoved('hulk', { x: 2 }, { at: 150 }).loops[0].lufs < fast.loops[0].lufs - 15);
  assert.ok(shoved('hulk', { x: 2 }, { at: 600 }).loops.every((l) => l.lufs < -66));
});
test('what is thrown over or dropped lands once, when the picture has it down, by weight and height', () => {
  const over = shoved('hulk', { x: 1.5, tip: 1 }), small = shoved('orecart', { x: 1.5, tip: 1 }), deep = shoved('wagon', { y: -6 }), low = shoved('wagon', { y: -0.4 }), stone = shoved('tetrapod', { y: -2 });
  assert.deepEqual([over.names, stone.names, deep.names], [['heavy_fall'], ['stone_fall'], ['heavy_fall', 'break_wood']]);
  assert.ok(Math.abs(over.hits[0].t - tripS(1, 0)) < 0.05 && Math.abs(deep.hits[0].t - tripS(0, 6)) < 0.05, `${over.hits[0].t} ${deep.hits[0].t}`);
  assert.ok(over.hits[0].p.lufs > small.hits[0].p.lufs + 4 && deep.hits[0].p.lufs > low.hits[0].p.lufs + 4);
  assert.equal(over.loops.length, 0, 'it does not scrape in the air');
  assert.deepEqual(shoved('hulk', { x: 1.5, tip: 1 }, { setup: (g) => g.s.world.destroyed.add(0) }).names, [], 'what broke on the way does not land');
});
test('whoever joins or comes back hears nothing of what was shoved before', () => {
  const p = thing('hulk'), h = new Heavy(), g = stage();
  h.setMap({ props: [p], surface: () => 'grass' } as unknown as BattleMap);
  p.x = 5;
  h.reset();
  h.shift(g.s, lies(p, {}));
  h.update(g.s);
  assert.deepEqual([g.names(), g.loops], [[], []]);
});
test('in a real battle: a tank runs into a wreck and pushes it, a charge throws it over', async () => {
  const map = await createMap('valley', 7), flat = (p: MapProp) => map.queryProps(p.x, p.z, 14, []).filter((q) => q.solid && q !== p).length === 0 && Math.abs(map.height(p.x + 8, p.z) - map.height(p.x - 8, p.z)) + Math.abs(map.height(p.x, p.z + 8) - map.height(p.x, p.z - 8)) < 2;
  const hulk = map.props.find((p) => p.kind === 'hulk' && flat(p))!, yaw = hulk.yaw + (hulk.half[2] >= hulk.half[0] ? Math.PI / 2 : 0);
  const listen = (sec: number, begin: (sim: MatchSim) => void, drive: (sim: MatchSim) => void) => {
    map.clearCraters!();
    const sim = new MatchSim({ era: 'modern', map, weather: fixedWeather('fair', 17), seed: 3, warmupS: 0 }), h = new Heavy(), g = stage();
    g.s.ear.place(new Vector3(hulk.x + 12, hulk.y + 2, hulk.z), new Quaternion(), 0);
    g.s.world = sim.world;
    h.setMap(map);
    begin(sim);
    let sliding = 0, frames = 0;
    const heard: string[] = [];
    run(sim, sec, (_t, events) => {
      drive(sim);
      g.s.now = sim.world.time;
      for (const e of events) if (e.t === 'crater') h.shift(g.s, e.crater);
      g.loops.length = 0;
      h.update(g.s);
      frames++;
      if (g.loops.length) sliding++;
      g.s.travel.flush(g.s.now);
      heard.push(...g.played.splice(0).map((p) => p.name));
    });
    return { heard, sliding: sliding / frames };
  };
  const off = Math.min(hulk.half[0], hulk.half[2]) + getDef('m1a2').dims[2] / 2 + 6, x = hulk.x - Math.sin(yaw) * off, z = hulk.z - Math.cos(yaw) * off;
  const pushed = listen(5, (sim) => { sim.addPlayer('b', 'Blue', false, 'blue'); const v = field(sim, 'b', 'm1a2', x, z, yaw); v.pos.y = map.height(x, z) + 0.1; }, (sim) => { inputOf(sim, 'b').throttle = 1; });
  assert.equal(pushed.heard.filter((n) => n.startsWith('ram_')).length, 1, pushed.heard.join());
  assert.ok(pushed.sliding > 0.2 && pushed.sliding < 0.95, `${pushed.sliding}`);
  const blown = listen(3, (sim) => {
    const c = (sim as unknown as { c: Core }).c, b = boundsOf(hulk, { x: 0, z: 0, hx: 0, hz: 0, y0: 0, y1: 0 }), r = Math.min(b.hx, b.hz) + 0.2;
    explode(c, new Vector3(b.x - Math.sin(yaw) * r, b.y0 + 0.8, b.z - Math.cos(yaw) * r), { tntKg: 8.5, surface: 'dirt', by: { playerId: 'x', vehicleId: -1, team: 'red', name: 'x', defId: 'tiger1', weapon: 'x' }, shell: null, skip: -1, dist: 0 });
  }, () => {});
  assert.deepEqual(blown.heard, ['heavy_fall']);
  map.clearCraters!();
});
