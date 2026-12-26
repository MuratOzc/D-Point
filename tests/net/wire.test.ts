import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Quaternion, Vector3 } from 'three';
import { packIds, unpackIds } from '../../src/net/ids.ts';
import type { Steps } from '../../src/net/poses.ts';
import { ByteReader, ByteWriter } from '../../src/net/wire.ts';
import { applyChange, statChange, ShellTable, cleanText, decodeBreaks, decodeInput, decodeSnapshot, encodeBreaks, encodeFx, encodeInput, encodeSnapshot, encodeVehicle, newPose, stepsOf, parseClientMsg, type StatWire } from '../../src/net/protocol.ts';
import { getDef } from '../../src/content/index.ts';
import { neutralInput } from '../../src/battle/match/index.ts';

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
