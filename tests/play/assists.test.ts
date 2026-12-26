import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startServer } from '../../server/index.ts';
import type { GameSession } from '../../src/battle/session.ts';
import type { PlayerState } from '../../src/core/types/state.ts';
import type { SimEvent } from '../../src/core/types/events.ts';
import type { Team } from '../../src/core/types/ids.ts';
import { assistsNow } from '../../src/play/hud/assists.ts';
import { Feeds } from '../../src/play/hud/feeds.ts';
import { fitKill, killLine } from '../../src/play/hud/kills.ts';
import type { MatchSim } from '../../src/battle/match/index.ts';
import { REWARD } from '../../src/battle/match/consts.ts';
import { core, field, make, of, run, vehicleOf } from '../helpers/match-range.ts';
import { Bot, until } from '../helpers/netkit.ts';

type Kill = Extract<SimEvent, { t: 'kill' }>;
type Reward = Extract<SimEvent, { t: 'reward' }>;
const PAID = REWARD.assist[0];

function hurt(sim: MatchSim, victim: string, by: string, amount: number) {
  const rt = core(sim).vehs.get(vehicleOf(sim, victim).id)!, v = vehicleOf(sim, by), p = sim.world.players.get(by)!;
  const e = { by: { playerId: by, vehicleId: v.id, name: p.name, team: v.team, defId: v.defId, weapon: 'x' }, amount, at: sim.world.time };
  rt.damage.set(by, e);
  rt.lastHitBy = e;
}
function stage() {
  const { sim } = make('ww2');
  for (const [i, id] of ['b1', 'b2', 'b3', 'b4'].entries()) { sim.addPlayer(id, id, false, 'blue'); field(sim, id, 'tiger1', 400 + i * 30, 600, 0); }
  sim.addPlayer('r', 'r', false, 'red');
  field(sim, 'r', 't34_85', 0, 600, 0);
  sim.drainEvents();
  return sim;
}
function fall(sim: MatchSim, by: string): { kill: Kill; paid: string[]; ev: SimEvent[]; counts: number[] } {
  sim.destroy(vehicleOf(sim, 'r').id, 'crew', by);
  const ev = sim.drainEvents();
  return { ev, kill: of(ev, 'kill')[0], paid: of(ev, 'reward').filter((e) => e.label === 'Assist').map((e) => e.to), counts: ['b1', 'b2', 'b3', 'b4'].map((id) => sim.world.players.get(id)!.assists) };
}

test('everybody who reaches the share gets the assist, the one with the most damage first, the killer never', () => {
  const sim = stage();
  hurt(sim, 'r', 'b1', 0.5);
  hurt(sim, 'r', 'b2', 0.7);
  hurt(sim, 'r', 'b3', 0.1);
  hurt(sim, 'r', 'b4', 0.6);
  const { kill, paid, ev, counts } = fall(sim, 'b4');
  assert.deepEqual([kill.killerName, kill.assist, kill.others], ['b4', 'b2', ['b1']]);
  assert.deepEqual([paid, counts], [['b2', 'b1'], [1, 1, 0, 0]]);
  assert.deepEqual(of(ev, 'reward').find((e) => e.to === 'b1'), { t: 'reward', to: 'b1', label: 'Assist', sp: PAID, score: REWARD.assist[1], fall: { id: kill.victimId, name: 'r', def: 't34_85', by: { name: 'b4', def: 'tiger1' } } });
});

test('damage of more than 30 s ago is no help', () => {
  const sim = stage();
  hurt(sim, 'r', 'b1', 0.9);
  run(sim, 31);
  hurt(sim, 'r', 'b2', 0.5);
  const { kill, paid } = fall(sim, 'b4');
  assert.deepEqual([kill.assist, kill.others, paid], ['b2', undefined, ['b2']]);
});

test('once the battle is decided nobody gets an assist', () => {
  const sim = stage();
  sim.world.tickets.red = 0;
  run(sim, 0.1);
  hurt(sim, 'r', 'b1', 0.5);
  const { ev, counts } = fall(sim, 'b2');
  assert.equal(of(ev, 'kill').length, 1);
  assert.deepEqual([of(ev, 'reward').length, counts], [0, [0, 0, 0, 0]]);
});

test('scouting a vehicle that somebody else finishes says which one', () => {
  const sim = stage(), rt = core(sim).vehs.get(vehicleOf(sim, 'r').id)!;
  rt.scout = { by: 'b1', until: sim.world.time + 5 };
  const r = of(fall(sim, 'b2').ev, 'reward').find((e) => e.label === 'Scout assist')!;
  assert.deepEqual([r.to, r.fall?.def, r.fall?.by?.name], ['b1', 't34_85', 'b2']);
});

const kill = (o: Partial<Kill> = {}): Kill => ({ t: 'kill', victimId: 50, victimName: 'Kestrel', victimTeam: 'red', victimDef: 't34_85', killerId: 9, killerName: 'Bram', killerTeam: 'blue', killerDef: 'tiger1', weapon: 'PzGr. 39', cause: 'crew', assist: null, pos: [0, 0, 0], ...o });
const reward = (label: string, sp: number, id?: number): Reward => ({ t: 'reward', to: 'local', label, sp, score: sp, ...(id !== undefined && { fall: { id, name: 'Kestrel', def: 't34_85', by: { name: 'Bram', def: 'tiger1' } } }) });
function screen(): { fd: Feeds; say: (...e: SimEvent[]) => void } {
  const player = (id: string, name: string, team: Team) => ({ id, name, team, vehicleId: 1, kills: 1, nukeUsed: false }) as PlayerState;
  const world = { time: 0, clock: 600, phase: 'battle', tickets: { blue: 800, red: 800 }, stake: 800, zones: [], players: new Map([['local', player('local', 'Me', 'blue')], ['foe', player('foe', 'Foe', 'red')]]), vehicles: new Map() };
  const s = { world, localPlayerId: 'local' } as unknown as GameSession, fd = new Feeds();
  return { fd, say: (...list) => { for (const e of list) fd.onEvent(e, s); } };
}

test('an own assist is a message of its own, not a small line, and leaves the points of an own kill alone', () => {
  const { fd, say } = screen();
  say(kill({ killerId: 1, killerName: 'Me' }), reward('Target destroyed', 120), kill({ victimId: 51, assist: 'Me' }), reward('Assist', 55, 51));
  assert.equal(fd.praise.tick(fd.clock)?.points, 120);
  assert.deepEqual([fd.rewards.length, fd.assists.map((a) => [a.label, a.points, a.team, a.fall.def, a.fall.by?.name])], [0, [['Assist', 55, 'red', 't34_85', 'Bram']]]);
  assert.deepEqual(fd.kills.map((k) => [k.mine, k.helped]), [[false, true], [true, false]]);
  fd.tick(1);
  say(reward('Scout assist', 13));
  assert.equal(fd.rewards.length, 1, 'a mere hit on a scouted vehicle stays a small line');
});

test('one vehicle makes one message, and a fourth waits until there is room', () => {
  const { fd, say } = screen();
  say(reward('Scout assist', 40, 60), reward('Assist', 55, 60));
  assert.deepEqual(fd.assists.map((a) => [a.label, a.points]), [['Assist', 95]]);
  say(reward('Assist', 55, 61), reward('Assist', 55, 62));
  assert.equal(assistsNow(fd.assists, fd.clock).length, 3);
  fd.tick(2);
  say(reward('Assist', 55, 63));
  assert.deepEqual(assistsNow(fd.assists, fd.clock).map((a) => a.fall.id), [60, 61, 62]);
  fd.tick(2.5);
  assert.deepEqual(assistsNow(fd.assists, fd.clock).map((a) => a.fall.id), [63]);
});

test('the line names the best helper, the player before all others, and nobody without a killer', () => {
  const line = (o: Partial<Kill>, foe: string | null = 'Me') => { const l = killLine(kill(o), 0, false, false, foe); return [l.helper, l.helped]; };
  assert.deepEqual(line({}), [null, false]);
  assert.deepEqual(line({ assist: 'Hale', others: ['Vetka'] }), ['Hale', false]);
  assert.deepEqual(line({ assist: 'Hale', others: ['Vetka', 'Me'] }), ['Me', true]);
  assert.deepEqual(line({ assist: 'Me' }, null), ['Me', false], 'an enemy of the same name');
  assert.deepEqual(line({ assist: 'Hale', killerId: null, killerName: null, killerTeam: null, killerDef: null }), [null, false]);
});

test('in a long line the helper goes before the ammunition', () => {
  const width = (s: string, size: number): number => Array.from(s).length * size * 0.55, l = killLine(kill({ assist: 'Hale' }), 0, false, false), fits = [600, 370, 330].map((room) => fitKill(l, room, width));
  assert.deepEqual(fits.map((f) => [f.helper, f.text]), [['+ Hale', 'PzGr. 39'], ['', 'PzGr. 39'], ['', '']]);
  assert.ok(fits.every((f) => f.killer === 'Bram' && f.victim === 'Kestrel'));
});

test('online two helpers each get their own message, and everybody the names', async () => {
  const srv = await startServer({ port: 0, bots: 'off', countries: false, threads: false, warmupS: 0, tickets: 400, seeds: [7], quiet: true }), LOBBY = 'official-1';
  const bots = await Promise.all(['Alpha', 'Bravo', 'Carol', 'Delta', 'Echo', 'Foxtrot'].map((n) => new Bot(srv.port, n, { ms: 40, jitter: 10 }).online()));
  try {
    for (const b of bots) await b.join(LOBBY);
    const sim = srv.manager.lobbies.get(LOBBY)!.engine!.runner!.room.sim!, w = sim.world;
    await until('the battle', () => w.phase === 'battle' && bots.every((b) => b.session!.world.phase === 'battle'));
    const side = bots.filter((b) => b.team === 'blue'), foe = bots.find((b) => b.team === 'red')!;
    assert.equal(side.length, 3);
    for (const b of [...side, foe]) assert.equal(b.session!.spawn('t34_85', { point: 0 }), null);
    await until('the vehicles', () => [...side, foe].every((b) => b.me?.alive));
    const id = (b: Bot) => b.session!.localPlayerId, [killer, one, two] = side as [Bot, Bot, Bot];
    hurt(sim, id(foe), id(one), 0.6);
    hurt(sim, id(foe), id(two), 0.5);
    const victim = vehicleOf(sim, id(foe)).id;
    sim.destroy(victim, 'crew', id(killer));
    const seen = (b: Bot) => b.events.find((e): e is Kill => e.t === 'kill' && e.victimId === victim), got = (b: Bot) => b.events.filter((e): e is Reward => e.t === 'reward' && e.fall !== undefined);
    await until('the kill', () => bots.every(seen) && got(one).length && got(two).length);
    for (const b of bots) assert.deepEqual([seen(b)!.killerName, seen(b)!.assist, seen(b)!.others], [killer.name, one.name, [two.name]]);
    for (const b of [one, two]) {
      assert.deepEqual(got(b).map((e) => [e.label, e.fall!.def, e.fall!.by!.name]), [['Assist', 't34_85', killer.name]]);
      assert.ok(b.events.indexOf(seen(b)!) < b.events.indexOf(got(b)[0]), 'the message comes with the wreck, not before it');
    }
    assert.ok([killer, foe].every((b) => got(b).length === 0));
  } finally {
    await Promise.all(bots.map((b) => b.stop()));
    await srv.close();
  }
});
