import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { getDef } from '../../../src/content/index.ts';
import { BotBrain } from '../../../src/battle/bots/index.ts';
import { MatchSim, TICK } from '../../../src/battle/match/index.ts';
import { launch } from '../../../src/battle/match/shells.ts';
import { createMap } from '../../helpers/maps.ts';
import { core, scripted, total } from '../../helpers/match-range.ts';
import { fixedWeather } from '../../../src/world/weather.ts';

function checkFinite(sim: MatchSim) {
  for (const v of sim.world.vehicles.values()) assert.ok(Number.isFinite(total([...v.pos.toArray(), ...v.quat.toArray(), ...v.vel.toArray(), v.turretYaw, v.gunPitch])), `${v.defId} is NaN`);
  for (const s of sim.world.shells.values()) assert.ok(Number.isFinite(total([...s.pos.toArray(), ...s.vel.toArray()])), `${s.def.id} is NaN`);
  for (const p of sim.world.players.values()) assert.ok(Number.isFinite(p.sp) && p.sp >= 0, `${p.name} has ${p.sp} SP`);
}

test('ten a side for six minutes: no NaN, tickets fall, sites change hands, nobody is stuck', async () => {
  for (const era of ['ww2', 'modern'] as const) {
    const sim = new MatchSim({ era, map: await createMap('valley', 7), weather: fixedWeather('clear', 12), seed: 11, warmupS: 1 }), w = sim.world;
    for (let i = 0; i < 20; i++) sim.addPlayer(`p${i}`, `P${i}`, true);
    const drive = scripted(sim), counts: Record<string, number> = {}, idle = new Map<string, number>();
    for (let k = 0; k < 6 * 60 * 60 && w.phase !== 'ended'; k++) {
      drive(k);
      sim.step(TICK);
      for (const e of sim.drainEvents()) counts[e.t] = (counts[e.t] ?? 0) + 1;
      if (k % 60) continue;
      checkFinite(sim);
      assert.ok([...w.vehicles.values()].filter((v) => !v.alive && getDef(v.defId).kind === 'ground').length <= 24);
      assert.ok(w.shells.size <= 700 && w.craters.filter((c) => !c.wall).length <= 200 && w.craters.length <= 800);
      for (const p of w.players.values()) {
        const s = p.vehicleId !== null && w.vehicles.get(p.vehicleId)?.alive ? 0 : (idle.get(p.id) ?? 0) + 1;
        idle.set(p.id, s);
        assert.ok(s <= 25, `${p.name} out of play for ${s} s with ${p.sp} SP`);
      }
    }
    assert.ok(w.tickets.blue < 1000 && w.tickets.red < 1000, `${era} tickets ${JSON.stringify(w.tickets)}`);
    for (const t of ['shot', 'hit', 'kill', 'zone', 'reward', 'spawn']) assert.ok((counts[t] ?? 0) > 0, `${era}: no ${t} events in ${JSON.stringify(counts)}`);
  }
});

test('the same seed replays the same battle', async () => {
  const play = async (seed: number) => {
    const sim = new MatchSim({ era: 'ww2', map: await createMap('valley', 7), weather: fixedWeather('fair', 17), seed, warmupS: 1 }), w = sim.world, bots: BotBrain[] = [];
    for (let i = 0; i < 12; i++) {
      sim.addPlayer(`b${i}`, `B${i}`, true);
      bots.push(new BotBrain(`b${i}`, 'regular', seed + i));
    }
    for (let k = 0; k < 75 * 60; k++) {
      for (const b of bots) {
        const p = w.players.get(b.playerId)!;
        if (p.vehicleId === null || !w.vehicles.get(p.vehicleId)?.alive) {
          if (w.time < p.respawnAt) continue;
          const c = b.chooseSpawn(sim);
          sim.spawn(p.id, c.defId, c.opts);
          continue;
        }
        const r = b.think(sim, TICK);
        sim.setInput(p.id, r.input);
        for (const a of r.actions) sim.act(p.id, a);
      }
      sim.step(TICK);
      sim.drainEvents();
    }
    return JSON.stringify([
      [...w.vehicles.values()].map((v) => [v.id, v.defId, ...v.pos.toArray(), v.turretYaw, v.weapons.map((s) => s.ammo), v.crew.map((c) => c.hp)]),
      [...w.players.values()].map((p) => [p.team, p.sp, p.score]), w.tickets, w.craters, [...w.destroyed],
    ]);
  };
  const first = await play(5);
  assert.equal(await play(5), first);
  assert.notEqual(await play(6), first);
});

test('benchmark: 20 vehicles and 300 shells stay under 2.5 ms per tick', async (ctx) => {
  const sim = new MatchSim({ era: 'ww2', map: await createMap('valley', 7), weather: fixedWeather('fair', 17), seed: 4, warmupS: 0, tickets: 1e6 });
  for (let i = 0; i < 20; i++) sim.addPlayer(`p${i}`, `P${i}`, true);
  const drive = scripted(sim), kinds = (['p51d', 'wirbelwind', 'tiger1'] as const).map((id) => getDef(id).weapons[0].ammo[0].shell);
  const cost: number[] = [], vel = new Vector3(), pos = new Vector3();
  let shells = 0;
  for (let k = 0; k < 1800; k++) {
    drive(k);
    const vs = [...sim.world.vehicles.values()];
    for (let n = 0; sim.world.shells.size < 300 && vs.length; n++) {
      const v = vs[(k + n) % vs.length], shell = kinds[n % 3], a = (k * 7 + n) * 0.61;
      pos.copy(v.pos).setY(v.pos.y + 2.5);
      vel.set(Math.sin(a), 0.03 + (n % 5) * 0.02, Math.cos(a)).multiplyScalar(shell.velocity);
      launch(core(sim), { shell, by: { playerId: v.playerId, vehicleId: v.id, name: v.name, team: v.team, defId: v.defId, weapon: shell.name }, pos, vel, advance: 0 });
    }
    const t = performance.now();
    sim.step(TICK);
    if (k > 300) { cost.push(performance.now() - t); shells += sim.world.shells.size; }
    sim.drainEvents();
  }
  cost.sort((a, b) => a - b);
  const at = (f: number): string => cost[Math.floor(cost.length * f)].toFixed(2);
  ctx.diagnostic(`step: mean ${(total(cost) / cost.length).toFixed(2)} ms, median ${at(0.5)}, p95 ${at(0.95)}, ${(shells / cost.length).toFixed(0)} shells in flight`);
  assert.ok(Number(at(0.5)) < 2.5, `median ${at(0.5)} ms`);
});
