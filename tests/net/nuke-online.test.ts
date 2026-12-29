import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { startServer } from '../../server/index.ts';
import type { SimEvent } from '../../src/core/types/events.ts';
import { getDef } from '../../src/content/index.ts';
import { NUKE, RESTART_S } from '../../src/battle/match/consts.ts';
import { releaseNuke } from '../../src/battle/match/nuke.ts';
import { launch } from '../../src/battle/match/shells.ts';
import { core } from '../helpers/match-range.ts';
import { Bot, until } from '../helpers/netkit.ts';

test('online every player gets the warning, the place of the flash and the time to watch it, with or without a vehicle', async () => {
  const srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, tickets: 400, quiet: true }), LOBBY = 'official-1';
  const bots = await Promise.all(['Alpha', 'Bravo', 'Choosing'].map((n) => new Bot(srv.port, n, { ms: 40, jitter: 10 }).online())), [tank, bomber] = bots as [Bot, Bot, Bot];
  try {
    for (const b of bots) await b.join(LOBBY);
    const sim = srv.manager.lobbies.get(LOBBY)!.engine!.runner!.room.sim!, w = sim.world;
    await until('the battle', () => w.phase === 'battle' && bots.every((b) => b.session!.world.phase === 'battle'));
    assert.equal(tank.session!.spawn('t34_85', { point: 0 }), null);
    const p = w.players.get(bomber.session!.localPlayerId)!;
    p.nukeReady = true;
    await until('the reward', () => bomber.session!.world.players.get(p.id)!.nukeReady);
    assert.equal(bomber.session!.spawn('b29', { point: 'air', nuke: true }), null);
    await until('the bomber', () => bomber.me?.alive);
    const rt = core(sim).vehs.get(p.vehicleId!)!;
    rt.v.pos.set(0, 900, 0);
    assert.ok(releaseNuke(core(sim), rt));
    const of = (b: Bot, stage: string) => b.events.find((e) => e.t === 'nuke' && e.stage === stage) as Extract<SimEvent, { t: 'nuke' }> | undefined;
    await until('the release', () => bots.every((b) => of(b, 'released')));
    await until('the falling bomb reaches every client', () => bots.every((b) => [...b.session!.world.shells.values()].some((s) => s.def.type === 'NUKE')));
    const startT = sim.world.time;
    await until('several seconds of parachute descent', () => sim.world.time - startT >= 3);
    const serverNuke = [...w.shells.values()].find((s) => s.def.type === 'NUKE')!;
    for (const b of bots) {
      const seen = [...b.session!.world.shells.values()].find((s) => s.def.type === 'NUKE');
      assert.ok(seen, `${b.name} lost the falling bomb`);
      const ground = b.session!.map.height(seen.pos.x, seen.pos.z);
      assert.ok(seen.pos.y > ground + NUKE.burstAglM, `${b.name} saw nuke at y=${seen.pos.y.toFixed(1)} vs ground ${ground.toFixed(1)}`);
      assert.ok(seen.pos.distanceTo(serverNuke.pos) < 35, `${b.name} drifted ${seen.pos.distanceTo(serverNuke.pos).toFixed(1)} m from server`);
    }
    for (const s of w.shells.values()) if (s.def.type === 'NUKE') s.pos.y = NUKE.burstAglM + 80;
    await until('the flash', () => bots.every((b) => of(b, 'detonated') && b.session!.world.endReason === 'nuke'));
    for (const b of bots) {
      const clock = b.session!.world.clock, at = of(b, 'detonated')!.pos;
      assert.ok(at && at.every(Number.isFinite), `${b.name} does not know where`);
      assert.ok(clock > RESTART_S + NUKE.viewS - 1 && clock <= RESTART_S + NUKE.viewS + 0.1, `${b.name}: ${clock.toFixed(1)} s left`);
    }
  } finally {
    await Promise.all(bots.map((b) => b.stop()));
    await srv.close();
  }
});

test('online an enemy shot deactivates the falling nuke and notifies every player without ending the battle', async () => {
  const srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, tickets: 400, quiet: true }), LOBBY = 'official-1';
  const bots = await Promise.all(['Defender', 'Bomber'].map((n) => new Bot(srv.port, n, { ms: 30, jitter: 5 }).online())), [defender, bomber] = bots as [Bot, Bot];
  try {
    for (const b of bots) await b.join(LOBBY);
    const sim = srv.manager.lobbies.get(LOBBY)!.engine!.runner!.room.sim!, w = sim.world;
    await until('the battle', () => w.phase === 'battle' && bots.every((b) => b.session!.world.phase === 'battle'));
    assert.equal(defender.session!.spawn('t34_85', { point: 0 }), null);
    await until('the defender', () => defender.me?.alive);
    const bp = w.players.get(bomber.session!.localPlayerId)!, dp = w.players.get(defender.session!.localPlayerId)!;
    assert.notEqual(bp.team, dp.team);
    bp.nukeReady = true;
    await until('nuke ready', () => bomber.session!.world.players.get(bp.id)!.nukeReady);
    assert.equal(bomber.session!.spawn('b29', { point: 'air', nuke: true }), null);
    await until('the bomber', () => bomber.me?.alive);
    const brt = core(sim).vehs.get(bp.vehicleId!)!, dv = w.vehicles.get(dp.vehicleId!)!;
    brt.v.pos.set(0, 700, 0);
    assert.ok(releaseNuke(core(sim), brt));
    const of = (b: Bot, stage: string) => b.events.find((e) => e.t === 'nuke' && e.stage === stage) as Extract<SimEvent, { t: 'nuke' }> | undefined;
    await until('the bomb is seen falling', () => bots.every((b) => of(b, 'released') && [...b.session!.world.shells.values()].some((s) => s.def.type === 'NUKE')));
    const nuke = [...w.shells.values()].find((s) => s.def.type === 'NUKE')!, gun = getDef('t34_85').weapons[0].ammo[0].shell;
    launch(core(sim), { shell: gun, by: { playerId: dv.playerId, vehicleId: dv.id, name: dv.name, team: dv.team, defId: dv.defId, weapon: gun.name }, pos: nuke.pos.clone().add(new Vector3(0, 0, -40)), vel: new Vector3(0, 0, 800), advance: 0 });
    await until('every client hears the nuke stopped', () => bots.every((b) => of(b, 'stopped') && ![...b.session!.world.shells.values()].some((s) => s.def.type === 'NUKE')));
    assert.equal(w.phase, 'battle');
    assert.equal(w.endReason, null);
  } finally {
    await Promise.all(bots.map((b) => b.stop()));
    await srv.close();
  }
});
