import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { SMALL } from '../../src/world/maps/small.ts';
import type { LobbyInfo } from '../../src/core/types/lobby.ts';
import { enlisted, getDef, isSled } from '../../src/content/index.ts';
import { spawnError } from '../../src/battle/match/spawn.ts';
import { held } from '../../src/battle/match/consts.ts';
import { sideShut } from '../../src/battle/match/seats.ts';
import { leftS, quickest } from '../../src/net/battles.ts';
import { TICK } from '../../src/battle/match/index.ts';
import { Room } from '../../server/room.ts';
import { startServer, type RunningServer } from '../../server/index.ts';
import type { RoomInfo } from '../../server/roomTypes.ts';
import { Bot, until } from '../helpers/netkit.ts';
import { ROOM } from '../helpers/rooms.ts';

const run = (r: Room, s: number) => { for (let i = 0; i < s / TICK; i++) r.tick(); };
async function room(o: Partial<typeof ROOM>) {
  const infos: RoomInfo[] = [], r = new Room({ ...ROOM, warmupS: undefined, bots: 'mixed', ...o }, { send() {}, drop() {}, info(i) { infos.push(i); } });
  r.join(100, 'First', null, 40, 'first', 'blue');
  await until('the battle', () => r.sim);
  return { r, infos };
}

describe('the official battles', () => {
  let srv: RunningServer;
  before(async () => { srv = await startServer({ port: 0, threads: false, quiet: true }); });
  after(() => srv.close());
  test('the list has both eras in three sizes plus the sled event, with places and time', async () => {
    const a = await new Bot(srv.port, 'Alpha').online();
    let list: LobbyInfo[] = [];
    a.lobby.onLobbies = (l) => { list = l; };
    a.lobby.refresh();
    await until('the list', () => list.length);
    assert.deepEqual(list.map((l) => `${l.era} ${l.size} ${l.max}${l.sleds ? ' sleds' : ''}`).sort(), ['modern 12 24', 'modern 32 64', 'modern 6 12', 'ww2 12 24', 'ww2 12 24 sleds', 'ww2 32 64', 'ww2 6 12']);
    assert.ok(list.every((l) => l.official && l.bots === 'mixed' && leftS(l) > 0 && leftS(l) <= 15));
    const maps = list.map((l) => list.filter((o) => o.playing === l.playing).length);
    assert.ok(new Set(list.map((l) => l.playing)).size === 5 && Math.max(...maps) === 2, 'all five maps are played');
    const event = list.find((l) => l.sleds)!;
    assert.deepEqual([event.id, event.playing, event.map, event.blocs, event.size, event.max], ['official-sleds', 'snow', null, undefined, 12, 24]);
    await a.join('official-5');
    assert.equal(a.session!.world.groundOnly, true);
    assert.equal(a.session!.world.places, 6);
    assert.equal(a.session!.map.groundHalf, SMALL[a.session!.map.id].half);
    await until('the choice', () => a.session!.world.players.get(a.session!.localPlayerId)?.choosing);
    assert.equal(a.session!.chooseSide('red'), null);
    await until('the side', () => a.team === 'red' && !a.session!.world.players.get(a.session!.localPlayerId)!.choosing);
    await a.stop();

    const s = await new Bot(srv.port, 'Sledder').online();
    await s.join('official-sleds');
    const sw = s.session!.world;
    assert.deepEqual([sw.sleds, sw.blocs, sw.places, s.session!.map.id], [true, undefined, 12, 'snow']);
    assert.ok(enlisted(sw, 'blue').every(isSled));
    assert.equal(spawnError(sw, s.session!.map, s.session!.localPlayerId, 'tiger1', { point: 0 }), 'Only sleds in this battle');
    await s.stop();
  });
  test('quick join takes the fullest regular battle with room, sooner one that is about to start', () => {
    const b = (id: string, players: number, max: number, o: Partial<LobbyInfo> = {}) => ({ id, players, max, size: max / 2, official: true, phase: 'battle', ...o }) as LobbyInfo;
    assert.equal(quickest([b('a', 64, 64), b('b', 40, 64), b('c', 5, 24)])?.id, 'b');
    assert.equal(quickest([b('a', 40, 64), b('c', 0, 24, { phase: 'warmup' })])?.id, 'c');
    assert.equal(quickest([b('a', 40, 64), b('c', 0, 24, { phase: 'warmup', asleep: true })])?.id, 'a', 'people before a sleeping battle');
    assert.equal(quickest([b('ev', 20, 24, { sleds: true }), b('a', 4, 64)])?.id, 'a', 'quick join does not pull players into the sled event');
    assert.equal(quickest([b('a', 64, 64), b('ev', 10, 24, { sleds: true }), b('mine', 1, 8, { official: false })]), null);
  });
});

test('a battle nobody plays sleeps, stays in the list and wakes for the first one who joins', async () => {
  const { r, infos } = await room({ size: 6, max: 12, map: null }), first = r.sim!;
  assert.deepEqual([first.world.players.size, first.world.clock, first.world.sidesUntil - first.world.time], [12, 15, 15], 'six a side wait 15 seconds');
  r.leave(100, true);
  assert.deepEqual([r.empty, r.sim, infos.at(-1)!.phase, infos.at(-1)!.clock], [true, null, 'warmup', 15]);
  r.join(1, 'Ann', null, 40, 'ip', 'red');
  await until('the next battle', () => r.sim);
  assert.equal(r.sim!.world.players.size, 12);
});

test('the time before the battle starts once the first player has it on the screen', async () => {
  const { r, infos } = await room({ size: 6, max: 12 }), w = r.sim!.world;
  r.message(100, { t: 'ready', match: 1, map: r.sim!.map.print });
  run(r, 30);
  assert.deepEqual([w.phase, Math.round(w.clock), Math.round(w.sidesUntil - w.time), infos.at(-1)!.waits], ['warmup', 15, 15, true]);
  r.message(100, { t: 'here', match: 1 });
  run(r, 10);
  assert.deepEqual([w.phase, Math.round(w.clock), infos.at(-1)!.waits], ['warmup', 5, undefined]);
  run(r, 6);
  assert.equal(w.phase, 'battle');
});

test('a player who never finishes loading does not hold the battle for ever', async () => {
  const { r } = await room({ size: 6, max: 12 });
  run(r, 145);
  assert.equal(r.sim!.world.phase, 'battle');
});

test('six a side fly nothing, not even with ten kills', async () => {
  const { r } = await room({ size: 6, max: 12, era: 'modern' }), w = r.sim!.world, p = [...w.players.values()][0]!;
  assert.ok(enlisted(w, 'blue').length > 3 && enlisted(w, 'blue').every((d) => d.kind === 'ground'));
  p.sp = 3000;
  assert.equal(spawnError(w, r.sim!.map, p.id, 'ka52', { point: 0 }), 'No aircraft in this battle');
  p.nukeReady = true;
  assert.equal(spawnError(w, r.sim!.map, p.id, 'tu160', { point: 'air', nuke: true }), 'No aircraft in this battle');
  run(r, 90);
  assert.ok([...w.vehicles.values()].every((v) => getDef(v.defId).kind === 'ground'));
});

test('whoever comes late chooses once, and only a side with room', async () => {
  const { r } = await room({ size: 6, max: 12 }), w = r.sim!.world;
  for (let i = 0; i < 6; i++) r.join(i + 1, `P${i}`, null, 40, `ip${i}`, 'red');
  r.join(9, 'Late', null, 40, 'ip9');
  const late = [...w.players.values()].find((p) => p.name === 'Late')!;
  assert.equal(late.choosing, true);
  w.sidesUntil = 0;
  w.phase = 'battle';
  assert.match(sideShut(w, late, 'red')!, /full/);
  r.message(9, { t: 'side', side: 'red' });
  assert.equal(late.choosing, true);
  r.message(9, { t: 'side', side: 'blue' });
  assert.deepEqual([late.choosing, late.team], [false, 'blue']);
  assert.match(sideShut(w, late, 'red')!, /no longer/);
});

test('in the seconds before the battle tanks wait at the start, and a change of side gives the points back', async () => {
  const { r } = await room({ size: 12, max: 24 }), w = r.sim!.world;
  r.join(1, 'Ann', null, 40, 'ip', 'blue');
  const p = [...w.players.values()].find((x) => x.name === 'Ann')!, sp = p.sp;
  assert.ok(held(w));
  assert.equal(r.sim!.spawn(p.id, enlisted(w, 'blue').filter((d) => d.kind === 'ground').sort((a, b) => a.cost - b.cost)[0]!.id, { point: 1 }), null);
  const v = w.vehicles.get(p.vehicleId!)!, at = v.pos.clone(), input = r.sim!.inputOf(p.id)!;
  r.sim!.setInput(p.id, { ...input, throttle: 1, brake: false });
  run(r, 5);
  assert.ok(v.pos.distanceTo(at) < 1);
  r.message(1, { t: 'side', side: 'red' });
  assert.deepEqual([p.team, p.vehicleId, Math.round(p.sp)], ['red', null, sp]);
});

test('a page with the big valley is sent away from six a side, one with the small valley gets in', async () => {
  const dropped: number[] = [], r = new Room({ ...ROOM, bots: 'mixed', size: 6, max: 12, map: 'valley' }, { send() {}, drop(cid) { dropped.push(cid); }, info() {} });
  r.join(1, 'Old', null, 40, 'a', 'blue');
  r.join(2, 'New', null, 40, 'b', 'red');
  const { map } = await until('the battle', () => r.sim);
  r.message(1, { t: 'ready', match: 1, map: map.print!.split('-')[0]! });
  r.message(2, { t: 'ready', match: 1, map: map.print! });
  assert.deepEqual(dropped, [1]);
  assert.deepEqual(r.sim!.world.zones.map((z) => z.x), SMALL.valley.zones.map((z) => z.x));
});
