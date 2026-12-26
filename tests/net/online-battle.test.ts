import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { Vector3 } from 'three';
import type { VehicleState } from '../../src/core/types/state.ts';
import type { OnlineSession } from '../../src/net/session.ts';
import { getDef } from '../../src/content/index.ts';
import { blameOf } from '../../src/battle/match/core.ts';
import { stanceOf } from '../../src/battle/match/film.ts';
import { TICK } from '../../src/battle/match/index.ts';
import { launch } from '../../src/battle/match/shells.ts';
import { startServer, type RunningServer } from '../../server/index.ts';
import { core } from '../helpers/match-range.ts';
import { Bot, calm, sharedMap, sleep, undisturbed, until } from '../helpers/netkit.ts';
import { roomOf, simOf } from '../helpers/rooms.ts';

const sum = (n: number[]) => n.reduce((x, y) => x + y, 0);

describe('online battle', () => {
  let srv: RunningServer, a: Bot, b: Bot, scout: ReturnType<typeof setInterval>;
  const LOBBY = 'official-1';
  let far = 0;
  const seenAt = new Map<number, Vector3>();
  before(async () => {
    srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, tickets: 40, seeds: [7, 21], quiet: true });
    a = await new Bot(srv.port, 'Alpha', { ms: 40, jitter: 10 }).online();
    b = await new Bot(srv.port, 'Bravo', { ms: 40, jitter: 10 }).online();
    scout = setInterval(() => {
      const w = srv.manager.lobbies.get(LOBBY)?.engine?.runner?.room.sim?.world;
      if (w) for (const v of w.vehicles.values()) v.loudUntil = w.time + 5;
    }, 50);
  });
  after(async () => { clearInterval(scout); await a.stop(); await b.stop(); await srv.close(); });

  test('two players join, get opposite teams and see each other move', async () => {
    await Promise.all([a.join(LOBBY), b.join(LOBBY)]);
    await until('both players listed', () => a.session!.world.players.size === 2 && b.session!.world.players.size === 2);
    assert.notEqual(a.team, b.team);
    assert.equal(a.session!.mode, 'online');
    a.onFrame = () => {
      for (const v of a.session!.world.vehicles.values()) {
        const p = seenAt.get(v.id);
        if (p) far = Math.max(far, p.distanceTo(v.pos));
        seenAt.set(v.id, v.pos.clone());
      }
    };
    assert.equal(a.session!.spawn('tiger1', { point: 1 }), null);
    assert.equal(b.session!.spawn('t34_85', { point: 1 }), null);
    assert.equal(a.session!.spawning, true);
    await until('vehicles', () => a.me && b.me && a.sees(b) && b.sees(a));
    assert.equal(a.session!.spawning, false);
    a.aimAt(b.me!.pos); b.aimAt(a.me!.pos);
    const start = b.me!.pos.clone();
    b.input.throttle = 1;
    b.input.steer = 0.3;
    await sleep(4000);
    assert.ok(b.me!.pos.distanceTo(start) > 5, 'the local vehicle drives');
    for (let i = 0; i < 40; i++) {
      await sleep(25);
      await calm();
      const err = a.sees(b)!.pos.distanceTo(b.me!.pos), v = b.me!.vel.length();
      assert.ok(err < v * 0.4 + 0.3, `position off by ${err.toFixed(2)} m at ${v.toFixed(1)} m/s`);
    }
    const jerks: number[] = [], STEPS = 180, update = a.session!.update.bind(a.session);
    let last: { t: number; pos: Vector3; vel: Vector3 } | null = null, from = 0;
    a.session!.update = (dt) => {
      update(dt);
      const v = a.sees(b)!, now = { t: a.session!.clock.render, pos: v.pos.clone(), vel: v.vel.clone() }, h = last ? now.t - last.t : 0;
      if (last && h > 1e-3) jerks.push(now.pos.distanceTo(last.pos.addScaledVector(last.vel.add(now.vel), h / 2)));
      last = now;
    };
    await undisturbed(STEPS * TICK * 1000, () => { jerks.length = 0; from = a.session!.clock.render; });
    await until('the steps of the battle', () => a.session!.clock.render - from >= STEPS * TICK);
    delete (a.session as Partial<OnlineSession>).update;
    jerks.sort((x, y) => x - y);
    const p95 = jerks[Math.floor(jerks.length * 0.95)]!;
    assert.ok(p95 < 0.04, `the other tank moves unevenly: ${(p95 * 100).toFixed(1)} cm per frame`);
    const srvB = simOf(srv, LOBBY).world.vehicles.get(b.me!.id)!;
    assert.ok(srvB.pos.distanceTo(b.me!.pos) < 3);
    assert.equal(b.session!.corrections, 0);
    b.input.throttle = b.input.steer = 0;
    b.input.brake = true;
  });

  test('round trip and interpolation delay settle for an 80 ms line with jitter', async () => {
    await calm();
    await until('delay to settle', () => a.session!.clock.delay >= 0.1 && a.session!.clock.delay < 0.16, 15_000);
    assert.ok(a.session!.rtt > 0.07 && a.session!.rtt < 0.2, `rtt ${a.session!.rtt}`);
  });

  test('a speed hack is refused and the client is put back', async () => {
    const own = (b.session as unknown as { own: { predictor: { body: VehicleState } } }).own.predictor, before = simOf(srv, LOBBY).world.vehicles.get(b.me!.id)!.pos.clone();
    own.body.pos.x += 220;
    await until('a correction', () => b.session!.corrections > 0);
    await sleep(300);
    assert.ok(simOf(srv, LOBBY).world.vehicles.get(b.me!.id)!.pos.distanceTo(before) < 5);
    assert.ok(b.me!.pos.distanceTo(before) < 5);
  });

  test('shots are resolved by the server; kill, score and tickets reach both players', async () => {
    const room = roomOf(srv, LOBBY), sim = room.sim!, map = await sharedMap(sim.world.mapId, sim.world.mapSeed), from = new Vector3(), to = new Vector3();
    const vb = sim.world.vehicles.get(b.me!.id)!, va = sim.world.vehicles.get(a.me!.id)!;
    let spot: { ax: number; az: number; bx: number; bz: number } | null = null;
    for (let i = 0; i < 4000 && !spot; i++) {
      const ax = Math.sin(i * 12.9898) * 1200, az = Math.sin(i * 78.233) * 1200, t = i * 2.4, bx = ax + Math.sin(t) * 160, bz = az + Math.cos(t) * 160;
      const flat = [[ax, az], [bx, bz]].every(([x, z]) => map.normal(x, z, from).y > 0.995 && map.height(x, z) > 1 && !map.queryProps(x, z, 8, []).length
        && [...map.spawns.blue.ground, ...map.spawns.red.ground].every((p) => Math.hypot(p.x - x, p.z - z) > 400));
      if (flat && map.visible(from.set(ax, map.height(ax, az) + 2, az), to.set(bx, map.height(bx, bz) + 0.8, bz), new Set()) && Math.abs(from.y - to.y) < 4) spot = { ax, az, bx, bz };
    }
    assert.ok(spot, 'no clear field of fire found');
    const yaw = Math.atan2(spot.bx - spot.ax, spot.bz - spot.az);
    seenAt.clear();
    a.onFrame = null;
    room.teleport(va.playerId, spot.ax, spot.az, yaw);
    room.teleport(vb.playerId, spot.bx, spot.bz, yaw + Math.PI / 2);
    await until('arrival', () => Math.hypot(a.me!.pos.x - spot.ax, a.me!.pos.z - spot.az) < 3 && a.sees(b)!.pos.distanceTo(vb.pos) < 1);
    await until('spawn protection to end', () => vb.invulnerableUntil < sim.world.time, 13000);

    const tickets = { ...a.session!.world.tickets }, victim = b.me!.id, loaded = sum(va.weapons[0].ammo);
    a.input.zeroM = 160;
    a.events.length = b.events.length = 0;
    a.onFrame = () => {
      const t = a.session!.world.vehicles.get(victim);
      if (vb.alive) { vb.fire = 0; for (const m of vb.crew) m.hp = Math.min(m.hp, 0.01); }
      if (t) a.aimAt(to.copy(t.pos).setY(t.pos.y + 1.1));
      a.input.fire = !!t?.alive && a.me!.gunPitch !== 0 && Math.abs(a.me!.turretYaw) < 0.2;
    };
    await sleep(2500);
    await until('a kill', () => a.events.find((e) => e.t === 'kill') && b.events.find((e) => e.t === 'kill'), 60_000);
    a.input.fire = false;
    a.onFrame = null;
    await sleep(700);
    const count = (): [number, number] => [a.events.filter((e) => e.t === 'shot' && e.vehicleId === a.me!.id).length, loaded - sum(va.weapons[0].ammo)];
    await until('the last shot to be confirmed', () => count()[0] === count()[1], 3000).catch(() => {});
    const [shots, fired] = count();
    assert.ok(shots >= 1 && fired === shots, `${shots} shots shown for ${fired} fired`);
    await sleep(300);
    assert.equal(b.events.filter((e) => e.t === 'shot' && e.vehicleId === a.me!.id).length, shots, 'each shot is shown exactly once on both screens');
    const hits = a.events.flatMap((e) => (e.t === 'hit' && e.report.victimId === victim ? [e.report] : []));
    assert.ok(hits.some((r) => r.plates.length + r.parts.length > 0 && r.shooterName === 'Alpha'), `the shooter gets the hit report: ${JSON.stringify(hits).slice(0, 400)}`);
    assert.ok(b.events.some((e) => e.t === 'hit' && e.report.victimId === victim), 'so does the victim');
    assert.ok(!b.events.some((e) => e.t === 'mark') && a.events.every((e) => e.t !== 'mark' || (e.why === 'hit' && e.foe === victim && e.by === a.session!.localPlayerId)), 'only the side that hit is told where');
    const films = b.events.filter((e) => e.t === 'film'), told = films[0]?.film;
    assert.ok(films.length === 1 && !a.events.some((e) => e.t === 'film'), `the kill cam goes to the victim alone and once: ${films.length}`);
    assert.ok(told.by.name === 'Alpha' && Math.hypot(told.shooter!.pos[0] - spot.ax, told.shooter!.pos[2] - spot.az) < 3 && JSON.stringify(told).length < 2500, JSON.stringify(told));
    assert.deepEqual([told.lateS, told.report], [0, b.events.flatMap((e) => (e.t === 'hit' && e.report.victimId === victim ? [e.report.id] : [])).at(-1)], 'killed at once: the victim has the hit already');
    await until('death on both screens', () => a.session!.world.vehicles.get(victim)?.alive === false && b.session!.world.vehicles.get(victim)?.alive === false);
    const lost = b.team as 'blue' | 'red';
    await until('tickets', () => a.session!.world.tickets[lost] < tickets[lost] && b.session!.world.tickets[lost] < tickets[lost]);
    await until('score', () => [...b.session!.world.players.values()].some((p) => p.name === 'Alpha' && p.kills === 1 && p.score > 0));
    assert.ok(b.session!.world.vehicles.get(victim)!.pos.distanceTo(vb.pos) < 1, 'the wreck stays where it died');
  });

  test('respawning never drags a vehicle across the map', async () => {
    far = 0;
    seenAt.clear();
    a.onFrame = () => {
      for (const v of a.session!.world.vehicles.values()) {
        const p = seenAt.get(v.id);
        if (p) far = Math.max(far, p.distanceTo(v.pos));
        seenAt.set(v.id, v.pos.clone());
      }
    };
    const old = b.me?.id;
    assert.match(b.session!.spawn('t34_85', { point: 0 }) ?? '', /Redeploying|in the field/);
    let refused: string | null = '';
    await until('respawn', () => b.session!.spawning || (refused = b.session!.spawn('m18', { point: 0 })) === null, 15_000).catch(() => assert.fail(`no respawn: ${refused}`));
    await until('new vehicle', () => b.me && b.me.id !== old && b.me.alive && a.sees(b));
    await sleep(500);
    assert.ok(far < 3, `a vehicle moved ${far.toFixed(1)} m in one frame`);
    a.onFrame = null;
  });

  test('chat respects teams, is cleaned and rate limited', async () => {
    a.events.length = b.events.length = 0;
    a.session!.act({ type: 'chat', text: '  hello\u0000 there ', teamOnly: false });
    await until('chat', () => b.events.find((e) => e.t === 'chat' && e.text === 'hello there' && e.by === 'Alpha'));
    await sleep(1000);
    a.session!.act({ type: 'chat', text: 'secret', teamOnly: true });
    await until('own chat', () => a.events.find((e) => e.t === 'chat' && e.text === 'secret'));
    for (let i = 0; i < 40; i++) a.session!.act({ type: 'chat', text: `spam ${i}`, teamOnly: false });
    await sleep(800);
    assert.ok(!b.events.some((e) => e.t === 'chat' && e.text === 'secret'));
    assert.ok(b.events.filter((e) => e.t === 'chat').length <= 3);
  });

  test('a dropped connection resumes with the same player and score', async () => {
    const id = a.session!.localPlayerId, score = a.session!.world.players.get(id)!.score, s = a.session;
    assert.ok(score > 0);
    a.socket!.close();
    a.socket!.onclose?.(undefined as never);
    assert.equal(a.session!.reconnecting, true);
    await until('reconnect', () => !a.session!.reconnecting, 10_000);
    assert.equal(a.session, s);
    assert.equal(a.session!.localPlayerId, id);
    assert.ok(a.session!.world.players.get(id)!.score >= score);
    assert.equal(a.lost, null);
    await until('snapshots again', () => a.sees(b) && a.session!.clock.server > 0);
  });

  test('a vehicle lost to its fire is told the whole hit that lit it, whatever hit it since', async () => {
    const sim = simOf(srv, LOBBY), c = core(sim), va = sim.world.vehicles.get(a.me!.id)!, vb = sim.world.vehicles.get(b.me!.id)!, { weapons } = getDef(va.defId), hits = () => b.events.flatMap((e) => (e.t === 'hit' && e.report.victimId === vb.id ? [e.report] : []));
    const shoot = (weapon: number) => {
      const { shell } = weapons[weapon].ammo[0], side = new Vector3(1, 0, 0).applyQuaternion(vb.quat);
      launch(c, { shell, by: blameOf(va, shell.name), pos: vb.pos.clone().addScaledVector(side, 8).setY(vb.pos.y + 1), vel: side.multiplyScalar(-shell.velocity), advance: 0, shot: { stance: stanceOf(va, va.vel), weapon } });
    };
    sim.world.tickets.red = sim.world.tickets.blue = 1000;
    vb.invulnerableUntil = 0;
    for (const w of vb.weapons) w.ammo.fill(0);
    for (const m of vb.crew) m.hp = 100;
    vb.fire = 0.1;
    a.events.length = b.events.length = 0;
    shoot(0);
    await until('the hit that lights it', () => hits().length === 1);
    shoot(weapons.findIndex((w) => w.kind === 'mg'));
    await until('a later hit', () => hits().length === 2);
    await sleep(1000);
    assert.ok(vb.alive && !b.events.some((e) => e.t === 'film'));
    sim.destroy(vb.id, 'ammo');
    await until('the film', () => b.events.some((e) => e.t === 'film'));
    await sleep(300);
    const films = b.events.filter((e) => e.t === 'film'), { film } = films[0], [lit, later] = hits();
    assert.ok(films.length === 1 && !a.events.some((e) => e.t === 'film'), `to the victim alone and once: ${films.length}`);
    assert.ok(film.cause === 'ammo' && film.lateS > 0.9 && film.by.name === 'Alpha', JSON.stringify(film));
    assert.notEqual(lit.id, later.id);
    assert.deepEqual(film.report, lit);
    const sent = JSON.stringify(film).length;
    assert.ok(sent < 9000, `${sent} characters`);
  });

  test('when tickets run out the next battle starts for everyone on a new map', async () => {
    const sim = simOf(srv, LOBBY), seed = sim.world.mapSeed, first = a.session!.match;
    sim.world.tickets.red = 0;
    await until('results', () => a.session!.world.phase === 'ended' && b.session!.world.phase === 'ended');
    assert.equal(a.session!.world.winner, 'blue');
    sim.world.clock = 0.2;
    await until('restart', () => [a, b].every((x) => x.restarts === 1 && x.session!.match > first && x.session!.initialised), 40_000);
    await until('fresh state', () => a.session!.world.phase === 'battle' && a.session!.world.tickets.red === 40);
    assert.notEqual(a.session!.world.mapSeed, seed);
    assert.notEqual(a.team, b.team);
    assert.equal(a.session!.world.players.get(a.session!.localPlayerId)!.score, 0);
    assert.equal(a.session!.spawn('tiger1', { point: 0 }), null);
    await until('spawn in the new battle', () => a.me?.alive && b.sees(a));
  });
});
