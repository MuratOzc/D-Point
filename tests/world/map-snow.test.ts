import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import type { MapProp } from '../../src/world/types.ts';
import type { VehicleId } from '../../src/core/types/ids.ts';
import { getDef } from '../../src/content/index.ts';
import { MatchSim } from '../../src/battle/match/index.ts';
import { createMap } from '../../src/world/map.ts';
import { createMap as stored } from '../helpers/maps.ts';
import { NONE, alongRoads, fairWays, goodStarts, hiddenStarts, mapsOf, repeats, roadAt, type Pt } from '../helpers/survey.ts';
import { ICE, THIN, TUNNEL, VIADUCT } from '../../src/world/maps/snow/layout.ts';
import { isPlant } from '../../src/world/props/plants.ts';
import { fixedWeather } from '../../src/world/weather.ts';
import { field, inputOf, of, run } from '../helpers/match-range.ts';

const SEEDS = [7, 42], get = mapsOf('snow');

test('snow: the same seed gives the same map within the time allowed', async () => {
  const a = await get(7), ms: number[] = [];
  let b = a;
  for (let k = 0; k < 3; k++) { const t = performance.now(); b = await createMap('snow', 7); ms.push(performance.now() - t); }
  repeats(a, b, await get(42));
  console.log(`createMap ${ms.map((x) => x.toFixed(0)).join(' ')} ms, ${a.props.filter((p) => !p.part).length} props, ${a.props.filter((p) => p.part).length} cells`);
  assert.ok(process.env.CI || Math.min(...ms) < 6000, `${ms} ms`);
});

test('snow: mine, village and sawmill hold what they are named for', async () => {
  for (const s of SEEDS) {
    const m = await get(s), [a, b, d] = m.zones, near = (name: string, z: Pt, r: number) => assert.ok(m.buildings!.some((x) => x.shape.name === `snow_${name}` && Math.hypot(x.x - z.x, x.z - z.z) < r), `${s}: no ${name}`);
    assert.deepEqual([a.id, b.id, d.id], ['A', 'B', 'D']);
    assert.ok(a.x < b.x - 400 && b.x < d.x - 400 && m.zones.every((z) => Math.abs(z.z) < 100));
    for (const k of ['headframe', 'winding', 'mill', 'ropeway']) near(k, a, 190);
    for (const k of ['church', 'station', 'inn', 'school', 'shop', 'ropeway']) near(k, b, 240);
    for (const k of ['sawhall', 'drying', 'boiler']) near(k, d, 190);
    for (const k of ['stonearch', 'stonepier', 'railtunnel', 'signal', 'snowbank', 'avfence', 'logstack', 'boards', 'trestle', 'orecart', 'loco', 'snowpole', 'sledge', 'iceblock', 'icesheet', 'lamp', 'spruce', 'pine'] as const) assert.ok(m.props.some((p) => p.kind === k), `${s}: no ${k}`);
    const cells = m.props.filter((p) => p.part).length, floes = m.props.filter((p) => p.floe).length, rest = m.props.length - cells - floes;
    assert.ok(cells <= 16000 && rest <= 16000 && floes <= 1300, `${cells} cells, ${rest} props, ${floes} floes`);
    m.props.forEach((p, i) => assert.equal(p.id, i));
  }
});

test('snow: spawns are flat, dry, clear and out of sight', async () => {
  for (const s of SEEDS) {
    const m = await get(s);
    goodStarts(m, `seed ${s}`);
    hiddenStarts(m, `seed ${s}`);
  }
});

test('snow: every spawn reaches every site, and both teams take equally long', async () => {
  for (const s of SEEDS) fairWays(await get(s), `seed ${s}`, [1 / 1.08, 1.08], { pace: (r) => (r.kind && r.edge < 64 ? 11 : 7) });
});

test('snow: nothing stands in water, on a road or in the air', async () => {
  for (const s of SEEDS) {
    const m = await get(s), H = m.core.half;
    for (const p of m.props) {
      if (['stonearch', 'stonepier', 'railtunnel', 'icesheet'].includes(p.kind) || p.part || Math.abs(p.x) > H - 2 || Math.abs(p.z) > H - 2) continue;
      const y = m.height(p.x, p.z), { kind, edge } = roadAt(m, p.x, p.z);
      assert.ok(y > m.waterLevel, `${p.kind} in water at ${p.x},${p.z}`);
      const parked = ['wagon', 'loco'].includes(p.kind) && Math.abs(Math.abs(p.z) - 13) < 0.1;
      assert.ok(!kind || edge / 16 - 4 > 0.3 || p.kind === 'barricade' || parked, `seed ${s}: ${p.kind} on road at ${p.x.toFixed(0)},${p.z.toFixed(0)}`);
      assert.ok(p.y - y < 0.6, `${p.kind} hangs ${(p.y - y).toFixed(2)} m at ${p.x.toFixed(0)},${p.z.toFixed(0)}`);
    }
  }
});

test('snow: the viaduct carries trains and tanks, and one can drive below it', async () => {
  const m = await get(7);
  for (let x = VIADUCT.x0 + 4; x < VIADUCT.x1 - 4; x += 4) {
    assert.ok(Math.abs(m.height(x, VIADUCT.z) - VIADUCT.y) < 0.4, `deck at ${x}: ${m.height(x, VIADUCT.z)}`);
    const y = m.height(x, VIADUCT.z, 1);
    if (x > 380 && x < 470) assert.ok(Math.abs(y - ICE) < 0.1, `no ice below the deck at ${x}: ${y}`);
    if (x > 300 && x < 760) assert.ok(VIADUCT.y - 2.6 - y > 20, `only ${(VIADUCT.y - 2.6 - y).toFixed(1)} m of room below the deck at ${x}`);
  }
  for (const [x, e] of [[VIADUCT.x0, -1], [VIADUCT.x1, 1]] as const) for (let d = -4, y = VIADUCT.y; d < 60; d++) { const h = m.height(x + e * d, VIADUCT.z); assert.ok(Math.abs(h - y) < 0.5, `step of ${(h - y).toFixed(2)} m at the abutment`); y = h; }
});

test('snow: a rockfall blocks the railway tunnel behind room for two tanks, and both get out again', async () => {
  const at = (x: number, y: number, z: number) => new Vector3(TUNNEL.x + x, VIADUCT.y + y, TUNNEL.z + z), dir = (x: number, y: number, z: number) => new Vector3(x, y, z).normalize();
  for (const s of SEEDS) {
    const m = await get(s);
    m.bind(NONE);
    for (let x = 4; x < 60; x += 4) assert.ok(m.height(TUNNEL.x + x, 0) - VIADUCT.y > (x < 6 ? 9 : 12), `seed ${s}: no rock above the tunnel ${x} m in`);
    for (let x = 1; x < TUNNEL.length; x += 3) assert.ok(Math.abs(m.height(TUNNEL.x + x, 0, VIADUCT.y + 1) - VIADUCT.y) < 0.1, `seed ${s}: no floor ${x} m in`);
    assert.ok(m.visible(at(-60, 2, 1), at(17, 2, 1), NONE), `seed ${s}: no sight into the tunnel`);
    assert.ok(!m.visible(at(-10, 30, 0), at(3, 2.5, 0), NONE) && !m.visible(at(-40, 2.5, 25), at(12, 2.5, 0), NONE), `seed ${s}: sight through rock`);
    for (const z of [-2.6, -0.9, 0.9, 2.6]) {
      let last = 0;
      for (const y of [0.4, 1, 1.6, 2.2]) {
        const hit = m.raycastProps(at(-5, y, z), dir(1, 0, 0), 60, NONE), d = (hit?.dist ?? Infinity) - 5;
        assert.ok(hit && d > 19.5 && d < 27 && d >= last - 0.4, `seed ${s}: a shell at ${y} m, ${z} m stops ${d.toFixed(1)} m in`);
        assert.ok(!Number.isFinite(hit.prop.hp) && !Number.isFinite(hit.prop.crushT));
        last = d;
      }
      assert.ok(last > 21.5, `seed ${s}: the stones are a wall at ${z} m`);
      assert.equal(m.raycastProps(at(-5, 4.9, z), dir(1, 0, 0), 50, NONE), null, `seed ${s}: something unseen over the stones at ${z} m`);
    }
    assert.ok(Math.abs(m.raycastTerrain(at(-5, 5, 0), dir(1, 0, 0), 90) - TUNNEL.length - 5) < 0.5, `seed ${s}: no end behind the stones`);
    const up = m.raycastTerrain(at(9, 2, 0), dir(0, 1, 0), 60), side = m.raycastTerrain(at(9, 2, 0), dir(0, 0, 1), 60), down = m.raycastTerrain(at(9, 2, 0), dir(0.2, -1, 0), 60);
    assert.ok(up > 3 && up < 9 && side > 3 && side < 9 && Math.abs(down - 2.04) < 0.2, `seed ${s}: rock ${up} m above, ${side} m beside, floor ${down} m below`);
    const way = m.findPath(TUNNEL.x - 90, 0, TUNNEL.x + 12, 0);
    assert.ok(!m.open(TUNNEL.x - 12, 0, TUNNEL.x + 12, 0) && way.every((p) => p.x < TUNNEL.x + 2), `seed ${s}: a way for bots leads into the tunnel`);
  }
  const map = await stored('snow', 7);
  for (const [def, back, z, askew] of [['tiger1', 1, 0.4, 0], ['tiger1', -1, -0.4, 0.02], ['m18', 1, -0.8, 0.04], ['m18', -1, 0.8, 0.04]] as const) {
    const sim = new MatchSim({ era: 'ww2', map, weather: fixedWeather('fair', 12), seed: 3, warmupS: 0 }), long = getDef(def).dims[2] / 2;
    sim.addPlayer('b', 'Blue', false, 'blue');
    sim.addPlayer('r', 'Red', false, 'red');
    const first = field(sim, 'b', def, TUNNEL.x - 14, z, (back * Math.PI) / 2 + askew), second = field(sim, 'r', def, TUNNEL.x - 34, -z, (back * Math.PI) / 2);
    for (const v of [first, second]) { v.pos.y = VIADUCT.y; v.vel.set(0, 0, 0); }
    const go = (b: number, r: number, s: number, there: () => boolean) => {
      run(sim, s, () => {
        inputOf(sim, 'b').throttle = b * back;
        inputOf(sim, 'r').throttle = r * back;
        for (const v of [first, second]) assert.ok(v.pos.x < TUNNEL.x - 8 || Math.abs(v.pos.y - VIADUCT.y) < 0.45, `${def} at height ${v.pos.y - VIADUCT.y}, ${v.pos.x - TUNNEL.x} m in`);
        return there();
      });
    };
    let still = 0;
    const stands = (v: typeof first) => () => (still = v.pos.x > TUNNEL.x - 10 && Math.abs(v.vel.x) < 0.05 ? still + 1 : 0) > 90;
    go(1, 0, 60, stands(first));
    const nose = first.pos.x + long - TUNNEL.x;
    assert.ok(first.alive && nose > 17.5 && nose < 21.5, `${def} ${back > 0 ? 'forward' : 'backward'} gets ${nose.toFixed(1)} m in, ${first.pos.z.toFixed(1)} m beside the middle`);
    go(0, 1, 60, stands(second));
    assert.ok(second.alive && second.pos.x - long > TUNNEL.x, `a second ${def} has its tail ${(TUNNEL.x - second.pos.x + long).toFixed(1)} m outside`);
    go(0, -1, 60, () => second.pos.x < TUNNEL.x - 34);
    go(-1, 0, 60, () => first.pos.x < TUNNEL.x - 14);
    assert.ok(first.alive && first.pos.x < TUNNEL.x - 14 && second.pos.x < TUNNEL.x - 14, `${def} is stuck ${(first.pos.x - TUNNEL.x).toFixed(1)} m in`);
  }
});

test('snow: marked thin ice carries light tanks and gives way under heavy ones', async () => {
  const cross = async (def: VehicleId) => {
    const map = await stored('snow', 7), sim = new MatchSim({ era: 'ww2', map, weather: fixedWeather('fair', 12), seed: 3, warmupS: 0 }), t = THIN[1], z0 = t.z + 70;
    sim.addPlayer('b', 'Blue', false, 'blue');
    sim.addPlayer('r', 'Red', false, 'red');
    const v = field(sim, 'b', def, t.x, z0, Math.PI);
    v.pos.y = map.height(t.x, z0);
    v.vel.set(0, 0, 0);
    let low = 9;
    const ev = run(sim, 26, () => { inputOf(sim, 'b').throttle = 1; low = Math.min(low, v.pos.y); return !v.alive || v.pos.z < t.z - 60; });
    return { broke: of(ev, 'prop').filter((e) => map.props[e.propId].kind === 'icesheet').length, y: low, alive: v.alive };
  };
  const light = await cross('t34_85'), heavy = await cross('tiger1');
  console.log('light', light, 'heavy', heavy);
  assert.equal(light.broke, 0);
  assert.ok(light.alive && light.y > ICE - 0.5);
  assert.ok(heavy.broke > 0 && heavy.y < -1.5, 'the heavy tank goes through');
});

test('snow: something to see and to hide behind along every road and over open ground', async () => {
  const COVER = new Set(['wall', 'rock', 'hulk', 'sandbags', 'woodpile', 'haystack', 'spoil', 'lorry', 'shrine', 'snowbank', 'logstack', 'boards', 'iceblock', 'orecart', 'loco', 'wagon', 'stonepier']);
  for (const s of SEEDS) {
    const m = await get(s), out: MapProp[] = [];
    const { n, bare, covered } = alongRoads(m, (p) => COVER.has(p.kind) || !!p.part || isPlant(p.kind));
    let empty = 0, seen = 0;
    const worst: string[] = [];
    for (let x = -900; x <= 1050; x += 30) for (let z = -1400; z <= 1400; z += 30) {
      seen++;
      if (!m.queryProps(x, z, 75, out).some((p) => COVER.has(p.kind) || p.part || (isPlant(p.kind) && p.scale > 0.5))) { empty++; if (worst.length < 12) worst.push(`${x},${z}`); }
    }
    console.log(`seed ${s}: ${n} stretches of 100 m, ${bare} bare, ${covered} with cover; ${empty} of ${seen} places without cover within 75 m: ${worst.join(' ')}`);
    assert.ok(empty / seen < 0.03, `${empty} of ${seen} places are empty`);
  }
});

test('snow: the mine lies equally high for both teams', async () => {
  for (const seed of SEEDS) {
    const m = await get(seed), a = m.zones[0], mean = [0, 0];
    let n = 0;
    for (let dz = 20; dz <= 160; dz += 10) for (let dx = -110; dx <= 110; dx += 10, n++) [1, -1].forEach((s, i) => { mean[i] += m.height(a.x + dx, a.z + s * dz); });
    const south = mean[0] / n, north = mean[1] / n;
    assert.ok(Math.abs(south - north) < 2, `seed ${seed}: south ${south.toFixed(1)} m, north ${north.toFixed(1)} m`);
  }
});
