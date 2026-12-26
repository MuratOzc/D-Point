import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { Quaternion, Vector3 } from 'three';
import type { IncomingMessage } from 'node:http';
import type { MapId, VehicleId } from '../../src/core/types/ids.ts';
import type { SimEvent } from '../../src/core/types/events.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { SenderClock } from '../../src/net/clock.ts';
import { packIds, unpackIds } from '../../src/net/ids.ts';
import type { OnlineSession } from '../../src/net/session.ts';
import type { Steps } from '../../src/net/poses.ts';
import { ByteReader, ByteWriter, STAMP_HZ } from '../../src/net/wire.ts';
import { applyChange, statChange, type StatWire, DATA_HASH, PROTOCOL, RESUME_S, ShellTable, cleanText, decodeBreaks, decodeInput, decodeSnapshot, encodeBreaks, encodeFx, encodeInput, encodeSnapshot, encodeVehicle, newPose, stepsOf, parseClientMsg, type ServerMsg } from '../../src/net/protocol.ts';
import { Track } from '../../src/net/track.ts';
import { getDef } from '../../src/content/index.ts';
import { MAPS } from '../../src/world/maps/list.ts';
import { inviteQuery, invitedTo } from '../../src/net/client.ts';
import { eraSpent, setEraSpent } from '../../src/battle/damage/index.ts';
import { TICK, hung, neutralInput } from '../../src/battle/match/index.ts';
import type { MatchSim } from '../../src/battle/match/index.ts';
import { blameOf } from '../../src/battle/match/core.ts';
import { stanceOf } from '../../src/battle/match/film.ts';
import { markFoe } from '../../src/battle/match/marks.ts';
import { launch } from '../../src/battle/match/shells.ts';
import { startServer, type RunningServer } from '../../server/index.ts';
import { clientIp } from '../../server/limits.ts';
import { Room } from '../../server/room.ts';
import type { Battle } from '../../server/room/battle.ts';
import type { MapVote } from '../../server/room/map-vote.ts';
import type { RoomOptions } from '../../server/roomTypes.ts';
import { runRoom } from '../../server/runner.ts';
import { mayShow } from '../../server/sight.ts';
import { core } from '../helpers/match-range.ts';
import { Bot, calm, sharedMap, sleep, undisturbed, until } from '../helpers/netkit.ts';

const ROOM: RoomOptions = { id: 'test', name: 'Test', official: true, private: false, era: 'ww2', max: 8, map: 'valley', first: 'valley', origin: null, seeds: [7], warmupS: 0 };
const roomOf = (s: RunningServer, id: string) => s.manager.lobbies.get(id)!.engine!.runner!.room;
const simOf = (s: RunningServer, id: string) => roomOf(s, id).sim!;

describe('wire format', () => {
  test('vehicle state survives quantisation', () => {
    for (let i = 0; i < 200; i++) {
      const r = (a: number) => (Math.random() * 2 - 1) * a, p = newPose();
      p.pos.set(r(9000), Math.random() * 7000, r(9000));
      p.quat.set(r(1), r(1), r(1), r(1)).normalize();
      p.vel.set(r(700), r(700), r(700));
      p.turretYaw = r(Math.PI); p.gunPitch = r(1); p.trackL = r(20);
      const w = new ByteWriter();
      w.bytes(encodeSnapshot(12.5, [encodeVehicle(3, 12.5, stepsOf(p, false, 12.5, 0.0213), null)], []));
      const s = decodeSnapshot(w.finish(), new ShellTable(), new Map()), q = s.vehicles[0].pose;
      assert.equal(s.vehicles[0].slot, 3);
      assert.ok(Math.abs(s.time - 12.5) < 1e-3 && Math.abs(s.vehicles[0].at - 12.4787) < 2e-4);
      assert.ok(q.pos.distanceTo(p.pos) < 0.005);
      assert.ok(q.quat.angleTo(p.quat) < 3e-4, `quaternion off by ${q.quat.angleTo(p.quat)}`);
      assert.ok(q.vel.distanceTo(p.vel) < 0.05);
      assert.ok(Math.abs(q.turretYaw - p.turretYaw) < 2e-4);
      assert.ok(Math.abs(q.trackL - p.trackL) < 0.01);
    }
  });
  test('a chain of changes arrives as exactly as whole poses do', () => {
    for (const air of [false, true]) {
      const bases = new Map<number, Steps>(), p = newPose(), r = (a: number) => (Math.random() * 2 - 1) * a;
      let base: Steps | null = null, whole = 0, told = 0;
      p.vel.set(9, 0, 4);
      for (let i = 0, time = 5; i < 600; i++, time += 1 / 30) {
        p.pos.addScaledVector(p.vel, 1 / 30);
        p.vel.x += r(0.2); p.angVel.y = r(0.4);
        p.quat.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), p.angVel.y / 30)).normalize();
        p.trackL = p.trackR = p.vel.length();
        if (i === 200) p.pos.set(-8000, 90, 8000);
        if (i > 300) p.turretYaw += 0.02;
        if (i === 400) p.turretYaw = p.gunPitch = 0;
        const ago = i % 7 ? 0.0131 : 0, now = stepsOf(p, air, time, ago), full = encodeVehicle(9, time, now, null), bytes = encodeVehicle(9, time, now, base);
        whole += full.length; told += bytes.length;
        const a = decodeSnapshot(encodeSnapshot(time, [bytes], []), new ShellTable(), bases).vehicles[0], b = decodeSnapshot(encodeSnapshot(time, [full], []), new ShellTable(), new Map()).vehicles[0];
        assert.deepEqual(a, b);
        base = now;
      }
      assert.ok(told < whole * 0.55, `${told} of ${whole} bytes`);
    }
  });
  test('a state told in changes ends up the same', () => {
    const was = { id: 4, alive: true, cause: null, mods: [1, 0.5], tow: [3, 5, [0, 0, 1], [0, 0, 2]], own: { fpe: 2, lock: [7, 0.5], range: 900 } } as unknown as StatWire;
    const now = { id: 4, alive: false, cause: 'ammo', mods: [1, 0], era: [2], own: { fpe: 2, lock: null, range: 900 } } as unknown as StatWire, news = statChange(was, now)!;
    assert.deepEqual(news, { id: 4, alive: false, cause: 'ammo', mods: [1, 0], era: [2], tow: null, own: { lock: null } });
    assert.deepEqual(applyChange(was, JSON.parse(JSON.stringify(news)) as typeof news), { ...now, tow: null });
    assert.equal(statChange(now, structuredClone(now)), null);
  });
  test('ids and shells survive', () => {
    const t = new ShellTable(), def = getDef('tiger1').weapons[0].ammo[0].shell;
    const b = encodeFx({ k: 'shell', id: 70_000, def, ownerId: 66_000, team: 'red', weapon: 2, pos: new Vector3(1, 2, 3), vel: new Vector3(800, -3, 20), age: 0.016 }, t);
    const f = decodeSnapshot(encodeSnapshot(1, [], [{ ago: 1, bytes: b }]), t, new Map()).fx[0];
    assert.ok(f.r.k === 'shell' && f.r.id === 70_000 && f.r.ownerId === 66_000 && f.r.def === def && f.r.weapon === 2 && f.r.team === 'red');
    assert.ok(Math.abs(f.at - (1 - 1 / 60)) < 1e-3);
    const w = new ByteWriter();
    w.i24(-1234567);
    assert.equal(new ByteReader(w.finish()).i24(), -1234567);
  });
  test('truncated, padded and random input packets are refused', () => {
    const ok = encodeInput({ fix: 1, vehicle: 9, view: 3, stamp: 1, input: neutralInput(), pose: newPose(), fate: null, shot: true }, false);
    assert.ok(decodeInput(ok));
    for (let n = 0; n < ok.length; n++) assert.equal(decodeInput(ok.slice(0, n)), null);
    assert.equal(decodeInput(new Uint8Array([...ok, 0])), null);
    for (let i = 0; i < 500; i++) {
      const b = crypto.getRandomValues(new Uint8Array(ok.length));
      b[0] = 1;
      const k = decodeInput(b);
      if (k) assert.ok([...k.pose.pos.toArray(), ...k.pose.quat.toArray(), ...k.input.aim.toArray(), k.input.throttle].every(Number.isFinite));
    }
  });
  test('json messages are rebuilt from checked fields only', () => {
    for (const bad of ['', '{', 'null', '[]', '5', '{"t":"nope"}', '{"t":"spawn","def":"__proto__","req":1,"opts":{"point":1}}', '{"t":"spawn","def":"tiger1","req":1,"opts":{"point":9}}',
      '{"t":"act","a":{"type":"artillery","x":1e999,"z":0}}', '{"t":"act","a":{"type":"selectAmmo","weapon":-1,"ammo":0}}', '{"t":"join","lobby":"../../x"}', '{"t":"create","era":"future","max":4,"map":null}', '{"t":"create","era":"ww2","max":4,"map":"moon"}', '{"t":"create","era":"ww2","max":4}', '{"t":"kick","player":"local"}']) assert.equal(parseClientMsg(bad), null, bad);
    const c = parseClientMsg('{"t":"create","name":"  A\\u0000\\u202eB  ","era":"ww2","max":900,"map":"city","private":1,"extra":1}');
    assert.deepEqual(c, { t: 'create', name: 'AB', era: 'ww2', max: 24, map: 'city', private: false, bots: 'mixed' });
    assert.equal(cleanText('x'.repeat(500), 18).length, 18);
    assert.equal(cleanText('\u200b\u3164 ', 18), '');
  });
});

describe('broken cells', () => {
  test('thousands of ids survive, in any order and with repeats', () => {
    const ids = new Set<number>();
    for (let b = 0; b < 60; b++) { const from = Math.floor(Math.random() * 40_000); for (let i = 0; i < 110; i++) if (Math.random() < 0.8) ids.add(from + i); }
    for (let i = 0; i < 800; i++) ids.add(Math.floor(Math.random() * 40_000));
    const list = [...ids], text = packIds([...list, ...list.slice(0, 50)]);
    assert.deepEqual(unpackIds(text), list.sort((a, b) => a - b));
    assert.ok(text.length < JSON.stringify(list).length / 4, `${text.length} characters for ${list.length} ids`);
    assert.deepEqual(unpackIds(packIds([])), []);
    assert.deepEqual(unpackIds(packIds([0, 127, 128, 2_000_000])), [0, 127, 128, 2_000_000]);
  });
  test('a collapse of 400 cells is one small message', () => {
    const list = Array.from({ length: 400 }, (_, i) => ({ t: 'prop' as const, propId: 9000 + i, dir: (i % 2 ? [0, -1, 0] : [0.6, 0, 0.8]) as [number, number, number] }));
    const b = encodeBreaks(77.5, list), d = decodeBreaks(b);
    assert.ok(b.length < 850, `${b.length} bytes`);
    assert.ok(Math.abs(d.time - 77.5) < 1e-3);
    assert.deepEqual(d.list.map((e) => e.propId).sort((x, y) => x - y), list.map((e) => e.propId));
    assert.ok(d.list.every((e) => Math.hypot(...e.dir.map((v, k) => v - list[e.propId - 9000].dir[k])) < 0.02));
    for (let n = 0; n < b.length; n++) assert.throws(() => decodeBreaks(b.slice(0, n)), RangeError);
  });
});

describe('interpolation', () => {
  const at = (x: number, v = 0) => { const p = newPose(); p.pos.x = x; p.vel.x = v; return p; };
  test('a teleport snaps instead of flying across the map', () => {
    const t = new Track(), out = newPose();
    t.push(1, at(0));
    t.push(1.033, at(3000));
    t.sample(1.016, 0.016, out);
    assert.equal(out.pos.x, 3000);
  });
  test('a late sample does not snap a vehicle that was being extrapolated', () => {
    const t = new Track(), out = newPose();
    t.push(1, at(0, 100));
    for (let s = 1; s < 1.1; s += 0.01) t.sample(s, 0.01, out);
    const last = out.pos.x;
    t.push(1.2, at(16, 80));
    t.sample(1.1, 0.01, out);
    assert.ok(Math.abs(out.pos.x - last - 0.9) < 0.6, `moved ${(out.pos.x - last).toFixed(2)} m in 10 ms`);
  });
  test('a long silence holds position, then moves', () => {
    const t = new Track(), out = newPose();
    t.push(1, at(0));
    t.push(5, at(0.5, 5));
    t.sample(4, 0.016, out);
    assert.equal(out.pos.x, 0);
  });
  test('a moving vehicle rolls on through a hole in the line, never backwards', () => {
    for (const hole of [0.28, 0.4, 0.6]) {
      const t = new Track(), out = newPose(), steps: number[] = [];
      let sent = 0, was = 0;
      for (let r = 0; r < 4; r += 0.016) {
        for (; sent <= r + 0.15; sent += 1 / 30) {
          if (sent > 2 && sent < 2 + hole) { if (r + 0.15 < 2 + hole) break; continue; }
          t.push(sent, at(sent * 10, 10));
        }
        t.sample(r, 0.016, out);
        if (r > 1) steps.push(out.pos.x - was);
        was = out.pos.x;
      }
      assert.ok(Math.min(...steps) > -0.001, `${hole} s: back by ${(-100 * Math.min(...steps)).toFixed(0)} cm`);
      assert.ok(Math.max(...steps) < 0.2 + 1.6 * Math.max(0, hole - 0.4), `${hole} s: a jump of ${(100 * Math.max(...steps)).toFixed(0)} cm`);
    }
  });
  test('extrapolation is capped and recovery is smooth', () => {
    const t = new Track(), out = newPose();
    t.push(1, at(0, 10));
    t.push(1.033, at(0.33, 10));
    let last = 0;
    for (let s = 1.02; s < 2; s += 0.016) { t.sample(s, 0.016, out); last = out.pos.x; }
    assert.ok(last < 0.33 + 10 * 0.26);
    t.push(2, at(4, 10));
    t.push(2.033, at(4.33, 10));
    t.sample(2.01, 0.016, out);
    assert.ok(Math.abs(out.pos.x - last) < 0.8, `jumped ${out.pos.x - last} m`);
  });
});

describe('sender clock', () => {
  test('poses keep the rhythm they were made in, whatever the line does to them', () => {
    const c = new SenderClock(), step = 1 / 30, spans: number[] = [];
    let due = 0, last = 0;
    for (let i = 0; i < 900; i++) {
      due = Math.max(due, i * step + 0.04 + Math.random() * 0.04);
      const t = c.time((i * step + 500) * STAMP_HZ, due);
      if (i > 120) { spans.push(t - last); assert.ok(t <= due + 0.002); }
      last = t;
    }
    assert.ok(spans.every((s) => Math.abs(s - step) < 0.001), `spacing ${Math.min(...spans)} to ${Math.max(...spans)}`);
  });
  test('it survives a wrapped stamp and a long silence', () => {
    const c = new SenderClock(), wrap = 0xffffff / STAMP_HZ;
    c.time((wrap - 0.02) * STAMP_HZ, 10);
    assert.ok(Math.abs(c.time((wrap + 0.02) * STAMP_HZ, 10.04) - 10.04) < 0.002);
    assert.equal(c.time(5 * STAMP_HZ, 60), 60);
  });
});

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
    const jerks: number[] = [], update = a.session!.update.bind(a.session);
    let last: { t: number; pos: Vector3; vel: Vector3 } | null = null;
    a.session!.update = (dt) => {
      update(dt);
      const v = a.sees(b)!, now = { t: a.session!.clock.render, pos: v.pos.clone(), vel: v.vel.clone() }, h = last ? now.t - last.t : 0;
      if (last && h > 1e-3) jerks.push(now.pos.distanceTo(last.pos.addScaledVector(last.vel.add(now.vel), h / 2)));
      last = now;
    };
    await undisturbed(3000, () => { jerks.length = 0; });
    delete (a.session as Partial<OnlineSession>).update;
    jerks.sort((x, y) => x - y);
    const p95 = jerks[Math.floor(jerks.length * 0.95)]!;
    assert.ok(jerks.length > 100 && p95 < 0.04, `the other tank moves unevenly: ${(p95 * 100).toFixed(1)} cm per frame`);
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
const sum = (n: number[]) => n.reduce((x, y) => x + y, 0);

describe('maps', () => {
  test('a lobby keeps its map, or goes through all of them before one comes back', () => {
    const next = (o: Partial<RoomOptions>, n: number): string[] => {
      const r = new Room({ ...ROOM, ...o }, { send() {}, drop() {}, info() {} }) as unknown as { vote: MapVote; stage: { map: MapId } };
      return Array.from({ length: n }, () => (r.stage.map = r.vote.next(r.stage.map)));
    };
    assert.deepEqual(next({ map: 'snow' }, 3), ['snow', 'snow', 'snow']);
    const order = next({ map: null, first: 'coast' }, 41);
    assert.equal(order[0], 'coast');
    assert.ok(order.every((m, i) => m !== order[i - 1]));
    assert.equal(new Set(order).size, MAPS.length);
  });
});

describe('what each client is told', () => {
  const setup = async (names: string[], o: Partial<RoomOptions> = {}): Promise<{ room: Room; sim: MatchSim; told: (cid: number) => ServerMsg[]; bytes: Map<number, number>; tick: (s: number) => void }> => {
    const log = new Map<number, ServerMsg[]>(), bytes = new Map<number, number>();
    const told = (cid: number) => log.get(cid) ?? log.set(cid, []).get(cid)!;
    const room = new Room({ ...ROOM, ...o }, {
      send: (cids, d) => { for (const c of cids) if (typeof d === 'string') told(c).push(JSON.parse(d) as ServerMsg); else bytes.set(c, (bytes.get(c) ?? 0) + d.length); },
      drop: () => {}, info: () => {},
    });
    names.forEach((n, i) => room.join(i + 1, n, null, 40, `ip${i + 1}`));
    await until('the map', () => room.sim);
    names.forEach((_, i) => room.message(i + 1, { t: 'ready', match: 1 }));
    return { room, sim: room.sim!, told, bytes, tick: (s) => { for (let i = 0; i < Math.round(s / TICK); i++) room.tick(); } };
  };
  const knows = (msgs: ServerMsg[], id: number): boolean => {
    let on = false;
    for (const m of msgs) {
      if (m.t === 'init') on = m.vehicles.some((v) => v.id === id);
      else if (m.t === 'v+' && m.v.id === id) on = true;
      else if (m.t === 'v-' && m.ids.includes(id)) on = false;
    }
    return on;
  };
  const vehicleOf = (sim: MatchSim, id: string) => sim.world.vehicles.get(sim.world.players.get(id)!.vehicleId!)!;
  const hide = (sim: MatchSim, a: VehicleState, b: VehicleState) => {
    const map = sim.map, w = sim.world, pa = w.players.get(a.playerId)!, pb = w.players.get(b.playerId)!;
    a.vel.set(0, 0, 0);
    b.vel.set(0, 0, 0);
    for (let i = 0; i < 20_000; i++) {
      for (const v of [a, b]) { const x = Math.random() * 3000 - 1500, z = Math.random() * 3000 - 1500; v.pos.set(x, map.height(x, z), z); }
      if (!mayShow(w, map, pa, a, b) && !mayShow(w, map, pb, b, a)) return;
    }
    assert.fail('no place to hide');
  };

  test('a tank far behind a hill stays secret until it fires, is near or hits someone', async () => {
    const { room, sim, told, tick } = await setup(['One', 'Two']);
    for (const cid of [1, 2]) room.message(cid, { t: 'spawn', def: 'm18', opts: { point: 1 }, req: 1 });
    const a = vehicleOf(sim, 'p1'), b = vehicleOf(sim, 'p2');
    assert.ok(knows(told(1), a.id) && knows(told(2), b.id), 'everyone knows their own at once');
    hide(sim, a, b);
    tick(12);
    assert.ok(!knows(told(1), b.id) && !knows(told(2), a.id));
    b.loudUntil = sim.world.time + 1;
    tick(TICK);
    assert.ok(knows(told(1), b.id) && !knows(told(2), a.id), 'a shot gives it away at once and one way');
    tick(8);
    assert.ok(knows(told(1), b.id), 'and does not flicker');
    tick(4);
    assert.ok(!knows(told(1), b.id));
    (room as unknown as { battle: Battle }).battle.sight.introduce(a.id, b.id);
    assert.ok(knows(told(1), b.id) && knows(told(2), a.id), 'a hit shows both sides');
    tick(11);
    assert.ok(!knows(told(1), b.id));
    b.pos.copy(a.pos).add(new Vector3(380, 0, 0));
    tick(0.3);
    assert.ok(knows(told(1), b.id), 'nothing within 400 m is ever held back');
    hide(sim, a, b);
    tick(11);
    assert.ok(!knows(told(1), b.id));
    sim.destroy(b.id, 'crew');
    tick(TICK);
    assert.ok(knows(told(1), b.id), 'wrecks are public');
  });

  test('a sighting tells the own team one place once, and the tank stays secret', async () => {
    const { room, sim, told, tick } = await setup(['One', 'Two', 'Three']);
    for (const cid of [1, 2, 3]) room.message(cid, { t: 'spawn', def: 'm18', opts: { point: 1 }, req: 1 });
    const ids = ['p1', 'p2', 'p3'], lone = ids.findIndex((id) => ids.every((o) => o === id || vehicleOf(sim, o).team !== vehicleOf(sim, id).team)), [one, two] = [0, 1, 2].filter((i) => i !== lone) as [number, number];
    const a = vehicleOf(sim, ids[one]), b = vehicleOf(sim, ids[lone]), c = vehicleOf(sim, ids[two]), marks = (cid: number) => told(cid).flatMap((m) => (m.t === 'ev' ? m.e : [])).filter((e) => (e as { t: string }).t === 'mark') as Extract<SimEvent, { t: 'mark' }>[];
    hide(sim, a, b);
    c.pos.copy(a.pos).add(new Vector3(8, 0, 0));
    tick(12);
    assert.ok(!knows(told(one + 1), b.id) && !knows(told(two + 1), b.id));
    const m = core(sim), was = b.pos.clone();
    b.spottedUntil = sim.world.time + 20;
    markFoe(m, m.vehs.get(b.id)!, 'spotted', a);
    for (let i = 0; i < 40; i++) { b.pos.x += 1; tick(0.25); }
    for (const cid of [one + 1, two + 1]) {
      assert.equal(marks(cid).length, 1, 'once, however long it is remembered');
      const e = marks(cid)[0];
      assert.deepEqual(Object.keys(e).sort(), ['by', 'def', 'foe', 'pos', 't', 'team', 'why']);
      assert.ok(Math.hypot(e.pos[0] - was.x, e.pos[2] - was.z) < 0.2, 'the place of the sighting, not where the tank is now');
      assert.ok(!knows(told(cid), b.id), 'and nothing else about it');
    }
    assert.equal(marks(lone + 1).length, 0, 'the enemy team hears nothing');
  });

  test('a second ready is ignored, a busy socket is forgotten on reconnect, and rejoining keeps the penalties', async () => {
    const { room, sim, told, bytes, tick } = await setup(['One', 'Two']);
    for (let i = 0; i < 5; i++) room.message(1, { t: 'ready', match: 1 });
    assert.equal(told(1).filter((m) => m.t === 'init').length, 1);
    for (const cid of [1, 2]) room.message(cid, { t: 'spawn', def: 'm18', opts: { point: 1 }, req: 1 });
    const token = told(1).flatMap((m) => (m.t === 'match' ? [m.token] : []))[0];
    room.setBusy(1, true);
    room.leave(1, false);
    room.join(3, 'One', token, 40, 'ip1');
    room.message(3, { t: 'ready', match: 1 });
    vehicleOf(sim, 'p2').loudUntil = 1e9;
    tick(0.5);
    assert.ok((bytes.get(3) ?? 0) > 100, 'snapshots flow again');
    sim.destroy(vehicleOf(sim, 'p2').id, 'crew');
    tick(TICK);
    const p = sim.world.players.get('p2')!, { respawnAt } = p, sp = p.sp;
    assert.ok(respawnAt > sim.world.time);
    room.leave(2, true);
    room.join(2, 'Two', null, 40, 'ip2');
    const q = [...sim.world.players.values()].find((x) => x.name === 'Two')!;
    assert.ok(q.id !== 'p2' && q.respawnAt === respawnAt && q.sp <= sp);
    room.message(2, { t: 'ready', match: 1 });
    tick(q.respawnAt - sim.world.time - 1);
    room.message(2, { t: 'spawn', def: 'm18', opts: { point: 1 }, req: 7 });
    assert.equal(q.vehicleId, null, 'a second early');
    tick(1.1);
    assert.ok(q.vehicleId !== null, 'a client whose clock runs ahead still gets its vehicle');
    assert.ok(!told(2).some((m) => m.t === 'spawnFail'));
  });

  test('a room too slow for its own tick rate still answers', async () => {
    const runner = runRoom(ROOM, () => {});
    let ticks = 0, beats = 0;
    runner.room.tick = () => { ticks++; const t = performance.now(); while (performance.now() - t < 25); };
    runner.receive({ k: 'join', cid: 1, name: 'One', token: null, ping: 0, who: 'ip1' });
    const beat = setInterval(() => beats++, 10);
    await until('the event loop to turn', () => ticks > 20 && beats > 2);
    clearInterval(beat);
    runner.stop();
  });

  test('an abandoned lobby is let go and starts again for the next player', async () => {
    const { room, sim, told, tick } = await setup(['One']);
    room.leave(1, false);
    tick(RESUME_S + 1);
    assert.ok(room.empty && room.sim === null);
    room.join(9, 'Late', null, 40, 'ip9');
    await until('a new battle', () => room.sim && room.sim !== sim);
    assert.equal(told(9).filter((m) => m.t === 'match').length, 1);
  });

  test('spent ERA and dropped stores reach the other screen', async () => {
    const srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, seeds: [7], quiet: true }), lobby = 'official-2';
    const a = await new Bot(srv.port, 'Alpha').online(), b = await new Bot(srv.port, 'Bravo').online();
    try {
      await Promise.all([a.join(lobby), b.join(lobby)]);
      const def = getDef('t90m'), tile = def.plates.findIndex((p) => p.material === 'era'), sim = simOf(srv, lobby);
      for (const p of sim.world.players.values()) p.sp = 5000;
      assert.equal(a.session!.spawn('t90m', { point: 1 }), null);
      await until('the tank', () => a.me);
      const tank = sim.world.vehicles.get(a.me!.id)!;
      setEraSpent(tank, [tile]);
      tank.loudUntil = 1e9;
      await until('ERA on both screens', () => a.sees(a) && b.sees(a) && eraSpent(a.me!, def)[0] === def.plates[tile].id && eraSpent(b.sees(a)!, def)[0] === def.plates[tile].id);
      a.events.length = b.events.length = 0;
      core(sim).events.push({ t: 'lased', victimId: tank.id, bearing: 0 });
      await until('the laser warning', () => a.events.some((e) => e.t === 'lased'));
      await sleep(200);
      assert.ok(!b.events.some((e) => e.t === 'lased'), 'and nobody else hears of it');
      const jet = getDef('su25'), i = jet.weapons.findIndex((w) => w.kind === 'bombs' || w.kind === 'rockets');
      assert.equal(b.session!.spawn('su25', { point: 'air' }), null);
      await until('the aircraft', () => b.me && a.sees(b));
      const w = jet.weapons[i], st = sim.world.vehicles.get(b.me!.id)!.weapons[i], count = () => hung(w, a.sees(b)!.weapons[i]).filter(Boolean).length;
      assert.equal(count(), w.muzzles.length);
      st.ammo.fill(0);
      await until('empty rails on the other screen', () => a.sees(b) && count() === 0);
    } finally { await a.stop(); await b.stop(); await srv.close(); }
  });
});

describe('lobbies and abuse', () => {
  let srv: RunningServer;
  before(async () => { srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, seeds: [7], quiet: true }); });
  after(() => srv.close());

  test('the list is pushed live as lobbies appear, fill and disappear', async () => {
    const watcher = await new Bot(srv.port, 'Watcher').online(), host = await new Bot(srv.port, 'Host').online();
    let list: { id: string; name: string; players: number; official: boolean; era: string; max: number; host: string }[] = [];
    watcher.lobby.onLobbies = (l) => { list = l; };
    watcher.lobby.refresh();
    await until('official lobbies', () => list.filter((l) => l.official).length >= 2);
    assert.deepEqual([...new Set(list.map((l) => l.era))].sort(), ['modern', 'ww2']);
    const sizes: number[] = [];
    watcher.lobby.onLobbies = (l) => { list = l; const x = l.find((y) => !y.official); if (x) sizes.push(x.players); };
    await host.enter(host.lobby.create({ name: 'Friday <b>night</b>', era: 'modern', max: 2, map: 'valley', private: false, bots: 'off' }, sharedMap));
    const mine = await until('the new lobby', () => list.find((l) => !l.official && l.players === 1));
    assert.equal(mine.name, 'Friday <b>night</b>');
    assert.equal(mine.host, 'Host');
    assert.ok(sizes.every((n) => n === 1), `the host counts from the first moment: ${sizes}`);
    const guest = await new Bot(srv.port, 'Host').online(), third = await new Bot(srv.port, 'Third').online();
    await guest.join(mine.id);
    assert.equal(guest.session!.world.players.get(guest.session!.localPlayerId)!.name, 'Host 2');
    await assert.rejects(third.join(mine.id), /full/);
    await assert.rejects(third.join('missing'), /no longer exists/);
    await guest.stop();
    await host.stop();
    await until('the empty lobby to vanish', () => !list.some((l) => l.id === mine.id), 15_000);
    await watcher.stop();
    await third.stop();
  });

  test('a private lobby is entered by its link only, and the host can remove a player for a while', async () => {
    const host = await new Bot(srv.port, 'Host').online(), friend = await new Bot(srv.port, 'Friend').online(), pest = await new Bot(srv.port, 'Pest').online();
    const seen: string[] = [];
    pest.lobby.onLobbies = (l) => { seen.push(...l.map((x) => x.id)); };
    await host.enter(host.lobby.create({ name: 'Secret', era: 'ww2', max: 4, map: 'valley', private: true, bots: 'off' }, sharedMap));
    const id = host.seat!.id;
    assert.deepEqual(host.seat, { id, name: 'Secret', host: true, private: true, origin: null, me: 'p1', max: 4, bots: 'off', side: host.team });
    assert.deepEqual(invitedTo(`?join=${id}`), { lobby: id, by: null });
    assert.deepEqual(invitedTo(inviteQuery({ lobby: id, by: 'p1' }).slice(1)), { lobby: id, by: 'p1' });
    assert.deepEqual(invitedTo(`?join=${id}&by=<b>`), { lobby: id, by: null });
    assert.equal(invitedTo('?join=../../x'), null);
    await friend.join(id);
    await pest.join(id);
    assert.equal(friend.seat!.host, false);
    pest.lobby.refresh();
    await sleep(700);
    assert.ok(!seen.includes(id), 'not in the list');
    assert.ok(!(await (await fetch(`http://127.0.0.1:${srv.port}/healthz`)).text()).includes(id), 'nor on the health page');

    const them = pest.session!.localPlayerId;
    friend.lobby.kick(them);
    await sleep(300);
    assert.equal(pest.lost, null, 'only the host may do that');
    host.lobby.kick(host.session!.localPlayerId);
    host.lobby.kick(them);
    await until('the pest to be gone', () => pest.lost);
    assert.match(pest.lost!, /host removed you/);
    assert.equal(pest.seat, null);
    await until('an empty chair', () => host.session!.world.players.size === 2);
    await assert.rejects(pest.join(id), /again in 5 min/);

    await host.stop();
    await until('a new host', () => friend.seat?.host);
    await until('the news', () => friend.events.some((e) => e.t === 'notice' && /now the host/.test(e.text)));
    await friend.stop();
    await until('the room to stop', () => srv.manager.lobbies.get(id)?.engine === null, 15_000);
    const late = await new Bot(srv.port, 'Late').online();
    await late.join(id);
    assert.equal(late.seat!.host, true, 'the link still works, and whoever comes first is the host');
    for (const b of [late, pest]) await b.stop();
  });

  test('an invite waits for the connection, or says why there is none', async () => {
    const a = new Bot(srv.port, 'Fast'), dead = new Bot(1, 'Nobody');
    a.lobby.connect('Fast');
    await a.lobby.whenOnline();
    await assert.rejects(a.join('gone'), /no longer exists/);
    for (let i = 0; i < 2; i++) { dead.lobby.connect('Nobody'); await assert.rejects(dead.lobby.whenOnline(), /did not answer/); }
    await a.stop();
    await dead.stop();
  });

  test('a proxy names the player, a player cannot name another', () => {
    const from = (remoteAddress: string, headers: Record<string, string>) => clientIp({ socket: { remoteAddress }, headers } as unknown as IncomingMessage);
    assert.deepEqual(from('203.0.113.5', { 'x-forwarded-for': '8.8.8.8' }), { ip: '203.0.113.5', shared: false });
    assert.deepEqual(from('127.0.0.1', { 'x-forwarded-for': '8.8.8.8, 203.0.113.9' }), { ip: '203.0.113.9', shared: false });
    assert.deepEqual(from('::ffff:127.0.0.1', { 'cf-connecting-ip': '8.8.8.8' }), { ip: '127.0.0.1', shared: true });
  });

  test('garbage never takes the server down', async () => {
    const open = async () => { const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`); await new Promise((ok) => { ws.onopen = ok; }); return ws; };
    const hello = JSON.stringify({ t: 'hello', v: PROTOCOL, data: DATA_HASH, name: 'Evil' });
    const ws = await open();
    ws.send(hello);
    ws.send(JSON.stringify({ t: 'join', lobby: 'official-1', token: null }));
    await sleep(200);
    ws.send(JSON.stringify({ t: 'ready', match: 1 }));
    for (const bad of ['', '{', '{"t":"spawn"}', '{"t":"spawn","req":1,"def":"tiger1","opts":null}', '{"t":"act","a":{"type":"chat","text":{"toString":1}}}', '{"t":"ready","match":-5}', '{"t":"hello"}', '[[[[']) ws.send(bad);
    for (let i = 0; i < 40; i++) ws.send(crypto.getRandomValues(new Uint8Array(1 + (i % 70))));
    await sleep(300);
    const big = await open(), closed = new Promise((ok) => { big.onclose = ok; });
    big.send('x'.repeat(200_000));
    await closed;
    const old = await open();
    const refused = new Promise<string>((ok) => { old.onmessage = (e) => ok(String(e.data)); });
    old.send(JSON.stringify({ t: 'hello', v: 1, data: 0, name: 'Old' }));
    assert.match(await refused, /Reload the page/);
    const stale = await open(), told = new Promise<string>((ok) => { stale.onmessage = (e) => ok(String(e.data)); });
    stale.send(JSON.stringify({ t: 'hello', v: PROTOCOL, data: DATA_HASH ^ 1, name: 'Another roster' }));
    assert.match(await told, /Reload the page/);
    ws.close();
    const good = await new Bot(srv.port, 'Fine').online();
    await good.join('official-2');
    assert.ok(good.session!.initialised);
    await good.stop();
  });

  test('static files: friendly page without a build, no path traversal', async () => {
    const base = `http://127.0.0.1:${srv.port}`;
    const page = await fetch(base);
    assert.ok([200, 503].includes(page.status));
    assert.match(page.headers.get('content-type') ?? '', /text\/html/);
    for (const p of ['/..%2f..%2fpackage.json', '/%2e%2e/package.json', '/..%5cpackage.json', '/.git/config']) assert.ok([400, 403, 404].includes((await fetch(base + p)).status), p);
    assert.equal((await fetch(`${base}/assets/none.js`)).status, 404);
    const health = (await (await fetch(`${base}/healthz`)).json()) as { ok: boolean };
    assert.equal(health.ok, true);
  });
});

describe('load', () => {
  test('16 players stay under 40 KB/s each and well inside the tick budget', { timeout: 120_000 }, async () => {
    const srv = await startServer({ port: 0, bots: 'off', countries: false, warmupS: 0, seeds: [7], quiet: true }), n = 16, bots: Bot[] = [];
    try {
      for (let i = 0; i < n; i++) bots.push(await new Bot(srv.port, `Player ${i + 1}`).online());
      await Promise.all(bots.map((b) => b.join('official-1')));
      await until('everyone listed', () => bots.every((b) => b.session!.world.players.size === n));
      const teams = bots.filter((b) => b.team === 'blue').length;
      assert.equal(teams, n / 2);
      for (const b of bots) srv.manager.post(srv.manager.lobbies.get('official-1')!, { k: 'test', o: { player: b.name, sp: 3000 } });
      await until('points for aircraft', () => bots.every((b) => [...b.session!.world.players.values()].some((p) => p.sp >= 3000)));
      const pick: VehicleId[] = ['t34_85', 'wirbelwind', 'tiger1', 'bf109k', 'sherman76', 'p51d', 'm18', 'panther_g'];
      bots.forEach((b, i) => {
        const id = pick[i % pick.length]!, air = getDef(id).kind === 'air';
        assert.equal(b.session!.spawn(id, { point: air ? 'air' : i % 3 }), null);
        b.input.throttle = 1;
        let t = i;
        const away = new Vector3(0, 0, 1), q = new Quaternion();
        b.onFrame = (dt) => {
          t += dt;
          b.input.steer = Math.sin(t * 0.5);
          b.input.aim.copy(away).applyQuaternion(q.setFromAxisAngle(new Vector3(0, 1, 0), (b.team === 'blue' ? Math.PI : 0) + Math.sin(t * 0.3))).setY(air ? 0.02 : 0.05).normalize();
          b.input.fire = b.input.fireSecondary = Math.sin(t * 2) > 0;
        };
      });
      await until('all deployed', () => bots.every((b) => b.me));
      await sleep(1500);
      const from = srv.stats().bytesOut, t0 = performance.now();
      await sleep(10_000);
      const s = srv.stats(), kbs = (s.bytesOut - from) / 1024 / ((performance.now() - t0) / 1000) / n, l = s.lobbies[0];
      console.log(`# ${n} players: ${kbs.toFixed(1)} KB/s per client, tick ${l.tickMs.toFixed(2)} ms average, ${l.tickMaxMs.toFixed(1)} ms peak, ${l.vehicles} vehicles, ${l.rejected} rejected poses`);
      assert.ok(kbs < 40, `${kbs.toFixed(1)} KB/s per client`);
      assert.ok(l.tickMs < 6, `${l.tickMs.toFixed(2)} ms per tick`);
      assert.ok(bots.every((b) => b.session!.world.vehicles.size >= n / 2 && b.lost === null));
    } finally {
      for (const b of bots) await b.stop();
      await srv.close();
    }
  });
});
