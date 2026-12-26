import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { syncBuiltinESMExports } from 'node:module';
import { afterEach, describe, test, type TestContext } from 'node:test';
import { Vector3 } from 'three';
import type { Team } from '../../src/core/types/ids.ts';
import { Rng } from '../../src/core/math.ts';
import { getDef } from '../../src/content/index.ts';
import { OnlineSession } from '../../src/net/session.ts';
import { otherSide } from '../../src/net/sides.ts';
import { mainGun } from '../../src/battle/match/index.ts';
import { Duo, strip, type Seat } from '../helpers/duo.ts';

let duo: Duo | null = null;
afterEach(() => { duo?.close(); duo = null; });
const open = async (pingMs: number, names: string[], era: 'ww2' | 'modern' = 'ww2', max = 10): Promise<Duo> => (duo = await Duo.open(pingMs, names, era, { bots: 'mixed', max }));
function fixedBattle(t: TestContext, seed: number) {
  const rng = new Rng(seed), { mock } = t.mock.method(crypto, 'randomInt', (max: number) => rng.int(max));
  syncBuiltinESMExports();
  t.after(() => { mock.restore(); syncBuiltinESMExports(); });
}
const count = (d: Duo, team: Team) => { const all = [...d.sim.world.players.values()].filter((p) => p.team === team); return { people: all.filter((p) => !p.bot).length, bots: all.filter((p) => p.bot).length }; };
const side = (d: Duo, s: Seat) => d.sim.world.players.get(s.id)!.team;
const alive = (d: Duo, s: Seat) => { const id = d.sim.world.players.get(s.id)?.vehicleId, v = id == null ? undefined : d.sim.world.vehicles.get(id); return v?.alive ? v : undefined; };
const said = (s: Seat) => s.events.flatMap((e) => (e.t === 'notice' ? [e.text] : []));
const spare = (d: Duo) => { for (const v of d.sim.world.vehicles.values()) v.invulnerableUntil = 1e9; };
const wait = (d: Duo, what: string, f: () => unknown, s = 20) => { for (let i = 0; i < s * 10; i++) { if (f()) return; d.run(100); } assert.fail(`never: ${what}`); };
const offered = (d: Duo, s: Seat, kind: 'ground' | 'air') => s.session.offers?.map((o) => d.sim.world.vehicles.get(o.id)!).find((v) => v?.alive && getDef(v.defId).kind === kind);
function watch(d: Duo, by: Seat, id: number, ms: number, during?: () => void, each?: () => void): number {
  let last: Vector3 | null = null, before: Vector3 | null = null, worst = 0, at = -1;
  const look = (): void => {
    const v = by.session.world.vehicles.get(id);
    if (!v || by.frameAt === at) return;
    at = by.frameAt;
    if (last && before) worst = Math.max(worst, v.pos.clone().sub(last).sub(last.clone().sub(before)).length());
    before = last; last = v.pos.clone();
  };
  d.run(400, look);
  during?.();
  d.run(ms, () => { look(); each?.(); });
  return worst;
}

describe('bots and people in one battle', () => {
  test('bots fill both sides, make room for people and come back when they leave', async (t) => {
    fixedBattle(t, 26);
    const d = await open(40, ['Alpha']), a = d.seats[0], mine = side(d, a);
    assert.deepEqual([count(d, mine), count(d, otherSide(mine))], [{ people: 1, bots: 4 }, { people: 0, bots: 5 }]);
    d.run(8000);
    assert.equal([...d.sim.world.vehicles.values()].filter((v) => v.alive).length, 9, 'everybody but the person has deployed');
    const b = d.enter('Bravo', otherSide(mine));
    assert.equal(side(d, b), otherSide(mine));
    assert.deepEqual(count(d, otherSide(mine)), { people: 1, bots: 5 }, 'whoever only looks takes no place yet');
    const names = [...d.sim.world.players.values()].map((p) => p.name.toLowerCase());
    assert.equal(new Set(names).size, names.length);
    b.session.spawn('m18', { point: 1 });
    wait(d, 'one bot to make room', () => count(d, otherSide(mine)).bots === 4, 60);
    assert.equal(b.session.offers, null, 'a new vehicle ends the choice');
    d.leave(b, true);
    d.run(400);
    assert.deepEqual(count(d, otherSide(mine)), { people: 0, bots: 5 });
  });

  test('taking over a moving tank in a fight: nothing appears, vanishes or jumps, and the crew keeps its state', async () => {
    const d = await open(80, ['Alpha', 'Bravo']), [a] = d.seats as [Seat, Seat];
    d.run(16_000);
    const c = d.enter('Charlie', side(d, a)), w = d.sim.world;
    let v = offered(d, c, 'ground')!;
    wait(d, 'a bot on the move', () => { spare(d); v = c.session.offers!.map((o) => w.vehicles.get(o.id)!).find((x) => getDef(x.defId).kind === 'ground' && x.vel.length() > 5)!; return v; });
    const gun = mainGun(getDef(v.defId)), bot = w.players.get(v.playerId)!, was = { name: bot.name, id: bot.id, vehicles: w.vehicles.size };
    v.weapons[gun].ammo[0] -= 3;
    const track = v.modules.findIndex((_, i) => getDef(v.defId).modules[i].type === 'optics');
    v.modules[track].hp = 1;
    d.run(300);
    const rounds = v.weapons[gun].ammo.join(), sp = bot.sp;
    bot.kills = 3; bot.score = 900;
    let turret = 0;
    const jump = watch(d, a, v.id, 1500, () => { turret = v.turretYaw; assert.equal(c.session.take(v.id), null); });
    const p = w.players.get(c.id)!;
    assert.equal(alive(d, c), v);
    assert.equal(w.vehicles.size, was.vehicles, 'as many vehicles as before');
    assert.equal(w.players.has(was.id), false, 'the bot has gone');
    assert.deepEqual([p.kills, p.score], [0, 0]);
    assert.ok(Math.abs(p.sp - sp) < 60, `spawn points of the bot: ${p.sp} for ${sp}`);
    assert.equal(v.weapons[gun].ammo.join(), rounds);
    assert.equal(c.me.modules[track].hp, v.modules[track].hp);
    assert.ok(Math.abs(v.turretYaw - turret) < 1.6);
    assert.ok(jump < 0.35, `a watcher sees a step of ${jump.toFixed(2)} m`);
    assert.ok(c.me.pos.distanceTo(v.pos) < 3, `own screen and server ${c.me.pos.distanceTo(v.pos).toFixed(2)} m apart`);
    assert.equal(c.session.corrections, 0);
    assert.equal(a.session.world.vehicles.get(v.id)!.name, 'Charlie', 'the new name on every screen');
    assert.equal(a.session.world.vehicles.get(v.id)!.playerId, c.id);
    assert.ok(said(c).some((t) => t === `You have taken over ${was.name}${was.name.endsWith('s') ? "'" : "'s"} ${getDef(v.defId).name}`), said(c).join());
    assert.equal(c.session.offers, null, 'once per entry');
    assert.deepEqual(count(d, side(d, c)).people + count(d, side(d, c)).bots, 5);
    c.input.throttle = 1;
    c.input.aim.set(0, 0, 1);
    const from = v.pos.clone();
    d.run(3000);
    assert.ok(v.pos.distanceTo(from) > 3, 'and it drives');
  });

  test('a tank with a broken track is taken over broken', async () => {
    const d = await open(60, ['Alpha']), a = d.seats[0];
    d.run(12_000);
    spare(d);
    const c = d.enter('Charlie', side(d, a)), v = offered(d, c, 'ground')!, def = getDef(v.defId), i = def.modules.findIndex((m) => m.type === 'track_l');
    v.modules[i].hp = 0;
    v.repair = { kind: 'none', left: 0, total: 0 };
    d.run(300);
    assert.equal(c.session.world.vehicles.get(v.id)!.modules[i].hp, 0, 'the list can say so');
    c.session.take(v.id);
    d.run(600);
    assert.equal(alive(d, c), v);
    assert.equal(c.me.modules[i].hp <= def.modules[i].hp * 0.5, true);
    assert.equal(c.me.repair.kind, v.repair.kind, 'a repair the bot had begun goes on');
    wait(d, 'the tank to stand', () => v.vel.length() < 0.05);
    if (v.repair.kind === 'none') c.session.act({ type: 'repair' });
    wait(d, 'the track to be mended by the new crew', () => c.me.modules[i].hp > 0, 60);
  });

  test('two people on one bot: the first gets it, the other is told and chooses again', async () => {
    const d = await open(60, ['Alpha']), a = d.seats[0];
    d.run(12_000);
    spare(d);
    const b = d.enter('Bravo', side(d, a)), c = d.enter('Charlie', side(d, a)), v = offered(d, b, 'ground')!;
    assert.deepEqual(b.session.offers!.map((o) => o.id), c.session.offers!.map((o) => o.id));
    b.session.take(v.id);
    c.session.take(v.id);
    d.run(800);
    assert.equal(alive(d, b), v);
    assert.equal(alive(d, c), undefined);
    assert.ok(said(c).some((t) => /just taken it/.test(t)), said(c).join());
    assert.equal(c.session.spawning, false);
    assert.ok(!c.session.offers!.some((o) => o.id === v.id), 'it has left the list');
    const next = offered(d, c, 'ground')!;
    c.session.take(next.id);
    d.run(800);
    assert.equal(alive(d, c), next);
    assert.equal(count(d, side(d, a)).bots, 2);
  });

  test('a bot that dies leaves the list at once', async () => {
    const d = await open(60, ['Alpha']), a = d.seats[0];
    d.run(12_000);
    const c = d.enter('Charlie', side(d, a)), v = offered(d, c, 'ground')!;
    d.sim.destroy(v.id, 'crew');
    d.run(150);
    assert.ok(!c.session.offers!.some((o) => o.id === v.id));
    c.session.take(v.id);
    d.run(300);
    assert.ok(said(c).some((t) => /just been lost/.test(t)), said(c).join());
  });

  for (const [ping, phase] of [[60, 0], [10, 25], [10, 40]] as const) test(`an aircraft is handed over in level flight and stays up, ${ping} ms away at 20 pictures a second, ${phase} ms on`, async () => {
    const d = await open(ping, ['Alpha'], 'modern'), a = d.seats[0], w = d.sim.world;
    d.run(9000);
    spare(d);
    const bot = [...w.players.values()].find((p) => p.bot && p.team === side(d, a))!;
    d.sim.destroy(bot.vehicleId!, 'crew');
    const mate = (d.runner.room as unknown as { battle: { crew: { find(id: string): { spawnAt: number } } } }).battle.crew.find(bot.id);
    mate.spawnAt = 1e9;
    d.run(6000);
    bot.sp = 5000;
    assert.equal(d.sim.spawn(bot.id, 'su25', { point: 'air' }), null);
    d.run(4000);
    const c = d.enter('Charlie', side(d, a)), v = w.vehicles.get(bot.vehicleId!)!, name = bot.name;
    v.invulnerableUntil = 1e9;
    v.quat.setFromAxisAngle(new Vector3(1, 0, 0), 0.6);
    v.vel.set(0, 0, 160).applyQuaternion(v.quat);
    v.pos.y = d.map.height(v.pos.x, v.pos.z) + 1400;
    const update = c.session.update.bind(c.session);
    let drawn = 0, sum = 0;
    c.session.update = (dt) => { sum += dt; if (++drawn % 3) return; update(sum); sum = 0; };
    d.run(600 + phase);
    c.input.throttle = 0.8;
    let climb = NaN;
    const on = watch(d, a, v.id, 8000, () => { c.session.take(v.id); }, () => {
      if (!Number.isNaN(climb) || alive(d, c) !== v) return;
      climb = v.vel.y / v.vel.length();
      c.input.aim.set(v.vel.x, 0, v.vel.z).normalize();
    });
    assert.ok(Math.abs(climb) < 0.25, `handed over climbing at ${climb.toFixed(2)}`);
    assert.ok(v.alive && v.vel.length() > 80);
    assert.ok(on < 0.8, `a watcher sees a step of ${on.toFixed(2)} m`);
    assert.equal(c.session.corrections, 0);
    assert.ok(c.me.pos.distanceTo(v.pos) < 25);
    assert.ok(said(c).some((t) => t.includes(name)), said(c).join());
  });

  test('a tank given back does not drive on alone while the first picture is still loading, nor is it thrown back', async () => {
    const d = await open(60, ['Alpha', 'Bravo']), b = d.seats[1], at = strip(d.map), update = OnlineSession.prototype.update;
    d.spawn(b, 'm18', at.x, at.z, at.yaw);
    spare(d);
    b.input.throttle = 1;
    d.run(2500);
    const v = alive(d, b)!, token = b.match!.token;
    d.leave(b, false);
    wait(d, 'the bot on its way', () => v.bot && v.vel.length() > 5, 30);
    v.invulnerableUntil = 1e9;
    const drawn = d.now + 6000, from = v.pos.clone(), old = d.seats[0].session;
    OnlineSession.prototype.update = function (dt) { if (this === old || d.now >= drawn) update.call(this, dt); };
    try {
      const back = d.enter('Bravo', 'auto', { token });
      assert.equal(v.playerId, back.id);
      d.run(4500);
      assert.ok(v.pos.distanceTo(from) < 25 && v.vel.length() < 0.5, `${v.pos.distanceTo(from).toFixed(0)} m without a driver, still at ${v.vel.length().toFixed(1)} m/s`);
      let jump = 0;
      const last = v.pos.clone();
      d.run(2500, () => { jump = Math.max(jump, v.pos.distanceTo(last)); last.copy(v.pos); });
      assert.ok(jump < 0.5, `thrown ${jump.toFixed(1)} m`);
      assert.ok(back.me.pos.distanceTo(v.pos) < 0.5);
    } finally { OnlineSession.prototype.update = update; }
  });
  test('whoever loses the line gets the same tank back from the bot; whoever leaves for good too, but no other one', async () => {
    const d = await open(60, ['Alpha', 'Bravo']), [a, b] = d.seats as [Seat, Seat], at = strip(d.map);
    d.spawn(a, 'tiger1', at.x, at.z, at.yaw);
    a.input.throttle = 1;
    d.run(2500);
    const v = alive(d, a)!, token = a.match!.token, id = a.id, w = d.sim.world, mine = side(d, a);
    v.invulnerableUntil = 1e9;
    v.weapons[mainGun(getDef('tiger1'))].ammo[0] -= 5;
    const rounds = v.weapons[mainGun(getDef('tiger1'))].ammo.join(), sp = w.players.get(id)!.sp;
    b.session.world.vehicles.get(v.id);
    const step = watch(d, b, v.id, 1200, () => d.leave(a, false));
    assert.ok(step < 0.35, `a watcher sees a step of ${step.toFixed(2)} m`);
    assert.ok(v.alive && v.bot && v.playerId.startsWith('b'), 'a bot drives on');
    assert.equal([...w.vehicles.values()].filter((x) => x.playerId === v.playerId).length, 1);
    assert.equal(count(d, mine).bots, 5);
    v.invulnerableUntil = 1e9;
    d.run(3000);
    const back = d.enter('Alpha', 'auto', { token });
    assert.equal(back.id, id);
    assert.equal(alive(d, back), v);
    assert.ok(said(back).includes('You are back in your Tiger I') || said(back).some((t) => /^You are back in your/.test(t)), said(back).join());
    assert.ok(Math.abs(w.players.get(id)!.sp - sp) < 400);
    assert.ok(v.weapons[mainGun(getDef('tiger1'))].ammo.join() <= rounds);
    assert.ok(back.me.pos.distanceTo(v.pos) < 3);
    d.leave(back, true);
    d.run(1000);
    assert.ok(v.alive && v.bot);
    const again = d.enter('Alpha');
    assert.equal(side(d, again), mine);
    assert.equal(alive(d, again), v);
    d.leave(again, true);
    d.run(300);
    v.invulnerableUntil = 0;
    d.sim.destroy(v.id, 'crew');
    const late = d.enter('Alpha');
    assert.equal(alive(d, late), undefined);
    assert.ok(said(late).some((t) => /was lost while you were away/.test(t)), said(late).join());
    assert.equal(late.session.offers, null, 'no second vehicle for coming back');
  });
});
