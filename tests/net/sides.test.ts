import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Team } from '../../src/core/types/ids.ts';
import type { LobbySeat, ServerMsg } from '../../src/net/protocol.ts';
import { sideFull } from '../../src/net/sides.ts';
import { TICK } from '../../src/battle/match/index.ts';
import { sidesOpenS } from '../../src/battle/match/seats.ts';
import { evenOut, type Sided } from '../../server/friends.ts';
import { Room } from '../../server/room.ts';
import type { RoomOptions } from '../../server/roomTypes.ts';
import { printOf } from '../helpers/maps.ts';
import { until } from '../helpers/netkit.ts';

const seat = (id: string, team: Team, friend: string | null = null, wish: Sided['wish'] = 'auto'): Sided => ({ id, team, friend, wish });
const teams = (list: Sided[]) => list.map((s) => `${s.id}${s.team[0]}`).join(' ');

interface Table { room: Room; told: Map<number, ServerMsg[]>; tick(s: number): void; seat(cid: number): LobbySeat; team(name: string): Team | undefined; }
async function table(o: Partial<RoomOptions>, joins: [name: string, side?: Sided['wish'], by?: string][]): Promise<Table> {
  const told = new Map<number, ServerMsg[]>();
  const room = new Room({ id: 't', name: 'T', official: false, private: false, era: 'ww2', max: 8, map: 'valley', first: 'valley', origin: null, warmupS: 0, ...o }, {
    send(cids, d) { if (typeof d === 'string') for (const c of cids) (told.get(c) ?? told.set(c, []).get(c)!).push(JSON.parse(d) as ServerMsg); }, drop() {}, info() {},
  });
  joins.forEach(([name, side, by], i) => room.join(i + 1, name, null, 40, `ip${i}`, side, by ?? null));
  await until('the battle', () => room.sim);
  const t: Table = {
    room, told, tick: (s) => { for (let i = 0; i < s / TICK; i++) room.tick(); },
    seat: (cid) => (told.get(cid)!.filter((m) => m.t === 'lobby').at(-1) as Extract<ServerMsg, { t: 'lobby' }>).l,
    team: (name) => [...room.sim!.world.players.values()].find((p) => p.name === name)?.team,
  };
  joins.forEach((_, i) => { room.message(i + 1, { t: 'ready', match: 1, map: printOf(room.sim!.map.id) }); room.message(i + 1, { t: 'here', match: 1 }); });
  return t;
}

describe('who fits on a side', () => {
  test('with bots a side takes its places, without them the sides differ by one at most, among friends everything goes', () => {
    const bots = { private: false, bots: 'mixed', max: 8 } as const, none = { ...bots, bots: 'off' } as const;
    assert.equal(sideFull(bots, { blue: 3, red: 0 }, 'blue'), null);
    assert.equal(sideFull(bots, { blue: 4, red: 0 }, 'blue'), 'Blue is full');
    assert.equal(sideFull(none, { blue: 1, red: 1 }, 'blue'), null);
    assert.match(sideFull(none, { blue: 2, red: 1 }, 'blue')!, /more players/);
    assert.equal(sideFull({ ...none, private: true }, { blue: 7, red: 0 }, 'blue'), null);
  });
  test('levelling moves whole groups of friends, and first those who did not choose', () => {
    const all = [seat('a', 'blue', null, 'blue'), seat('b', 'blue', 'a', 'blue'), seat('c', 'blue'), seat('d', 'blue', 'c'), seat('e', 'red')];
    assert.deepEqual(evenOut(all).map((s) => s.id).sort(), ['c', 'd']);
    assert.equal(teams(all), 'ab bb cr dr er');
    const trio = [seat('a', 'blue'), seat('b', 'blue', 'a'), seat('c', 'blue', 'b')];
    assert.deepEqual(evenOut(trio), [], 'three friends alone are not torn apart');
    const loose = [seat('a', 'red'), seat('b', 'red'), seat('c', 'red'), seat('d', 'red')];
    evenOut(loose);
    assert.equal(loose.filter((s) => s.team === 'red').length, 2);
  });
});

describe('choosing a side', () => {
  test('by hand, by the link of a friend, and with a reason when it does not fit', async () => {
    const t = await table({ bots: 'mixed', max: 4 }, [['Ann', 'red'], ['Ben', 'auto', 'p1'], ['Cid', 'auto', 'p1'], ['Dee', 'red']]);
    assert.deepEqual(['Ann', 'Ben', 'Cid', 'Dee'].map(t.team), ['red', 'red', 'blue', 'blue']);
    assert.equal(t.seat(2).side, 'red');
    assert.equal(t.seat(2).note, undefined);
    assert.equal(t.told.get(3)!.flatMap((m) => (m.t === 'lobby' && m.l.note ? [m.l.note] : []))[0], 'Red is full. You fight for Blue');
  });
  test('without bots nobody can pile onto the stronger side, except among friends', async () => {
    const open = await table({ bots: 'off' }, [['Ann', 'blue'], ['Ben', 'blue'], ['Cid', 'blue']]);
    assert.equal(open.team('Ann'), 'blue');
    const n = ['Ann', 'Ben', 'Cid'].filter((x) => open.team(x) === 'blue').length;
    assert.ok(n === 2 || n === 1);
    const friends = await table({ bots: 'off', private: true }, [['Ann', 'blue'], ['Ben', 'blue'], ['Cid', 'blue']]);
    assert.deepEqual(['Ann', 'Ben', 'Cid'].map(friends.team), ['blue', 'blue', 'blue']);
  });
  test('changing over in the battle: not while alive in a vehicle, points stay, ten seconds of waiting', async () => {
    const t = await table({ bots: 'mixed' }, [['Ann', 'blue'], ['Ben', 'red']]), me = t.room.sim!.world.players.get('p1')!;
    t.room.message(1, { t: 'side', side: 'red' });
    assert.equal(t.team('Ann'), 'red', 'free before the first fight');
    assert.ok(me.respawnAt <= t.room.sim!.world.time);
    t.room.message(1, { t: 'spawn', req: 1, def: 'm18', opts: { point: 1 } });
    assert.ok(me.vehicleId !== null);
    t.room.message(1, { t: 'side', side: 'blue' });
    assert.equal(t.team('Ann'), 'red');
    assert.match(t.seat(1).note!, /Leave your vehicle/);
    t.room.sim!.destroy(me.vehicleId, 'crew');
    Object.assign(me, { score: 480, sp: 700 });
    t.tick(1);
    t.room.message(1, { t: 'side', side: 'blue' });
    assert.equal(t.team('Ann'), 'blue');
    assert.equal(me.score, 480);
    assert.ok(me.sp >= 700);
    const wait = me.respawnAt - t.room.sim!.world.time;
    assert.ok(wait > 9.5 && wait <= 10, `${wait.toFixed(1)} s`);
    t.room.message(1, { t: 'spawn', req: 2, def: 'm18', opts: { point: 1 } });
    assert.ok(t.told.get(1)!.some((m) => m.t === 'spawnFail' && m.req === 2));
  });
  test('after the first minute the sides are locked, except for whoever has not chosen yet', async () => {
    const t = await table({ bots: 'mixed', durationS: 600 }, [['Ann', 'blue'], ['Ben', 'red'], ['Cid']]), w = t.room.sim!.world, me = w.players.get('p1')!;
    const change = (cid: number, side: Team) => { t.room.message(cid, { t: 'side', side }); return t.seat(cid).note; };
    t.room.message(1, { t: 'spawn', req: 1, def: 'm18', opts: { point: 1 } });
    t.room.sim!.destroy(me.vehicleId!, 'crew');
    t.tick(1);
    w.sidesUntil = w.time + 1;
    assert.ok(Math.abs(sidesOpenS(w, me) - 1) < 1e-6);
    assert.equal(change(1, 'red'), undefined);
    assert.equal(t.team('Ann'), 'red', 'one second before the end');
    t.tick(1.1);
    assert.equal(change(1, 'blue'), 'Sides can no longer be changed');
    assert.equal(t.team('Ann'), 'red');
    assert.equal(change(3, 'red'), undefined);
    assert.equal(t.team('Cid'), 'red', 'the first choice of somebody who came late');
    assert.match(change(3, 'blue')!, /no longer/, 'and only one');
    w.phase = 'ended';
    w.clock = 9;
    assert.equal(change(1, 'blue'), undefined);
    assert.equal(t.seat(1).side, 'blue', 'the choice for the next battle');
  });
  test('during the warm-up the first minute already runs', async () => {
    const t = await table({ bots: 'mixed', durationS: 600, warmupS: 8 }, [['Ann', 'blue']]), w = t.room.sim!.world;
    assert.ok(Math.abs(sidesOpenS(w, {}) - 60) < 0.1);
    t.tick(9);
    assert.equal(w.phase, 'battle');
    assert.ok(Math.abs(sidesOpenS(w, {}) - 51) < 0.1);
  });
  test('leaving and joining the other side is no way around the lock, nor is the link of a friend; a lost connection keeps the side', async () => {
    const t = await table({ bots: 'mixed', durationS: 600 }, [['Ann', 'blue'], ['Ben', 'red']]), w = t.room.sim!.world;
    t.room.message(1, { t: 'spawn', req: 1, def: 'm18', opts: { point: 1 } });
    const back = (cid: number, side: 'red' | 'auto', by: string | null) => { t.room.join(cid, 'Ann', null, 40, 'ip0', side, by); return t.seat(cid); };
    t.room.leave(1, true);
    const early = back(11, 'red', null);
    assert.deepEqual([early.side, early.note], ['red', undefined], 'within the first minute');
    t.room.message(11, { t: 'side', side: 'blue' });
    w.sidesUntil = w.time;
    t.room.leave(11, true);
    const late = back(12, 'red', null);
    assert.deepEqual([late.side, late.note], ['blue', 'Sides can no longer be changed. You fight for Blue']);
    t.room.leave(12, false);
    assert.equal(back(13, 'auto', 'p2').side, 'blue');
    t.room.leave(13, true);
    assert.equal(back(14, 'auto', null).side, 'blue');
    t.room.join(20, 'Dee', null, 40, 'ip9', 'red');
    assert.equal(t.seat(20).side, 'red', 'a newcomer chooses freely');
  });
  test('friends are together again in the next battle, and a choice made between the battles counts there', async () => {
    const t = await table({ bots: 'mixed', max: 8, durationS: 1e6 }, [['Ann', 'red'], ['Ben', 'auto', 'p1'], ['Cid', 'red'], ['Dee', 'blue']]), first = t.room.sim!;
    first.world.tickets.blue = 0;
    t.tick(1);
    assert.equal(first.world.phase, 'ended');
    t.room.message(4, { t: 'side', side: 'red' });
    assert.equal(t.team('Dee'), 'blue', 'the result still stands for the old side');
    assert.equal(t.seat(4).side, 'red');
    for (let i = 0; i < 400 && t.room.sim === first; i++) t.tick(0.25);
    await until('the next battle', () => t.room.sim && t.room.sim !== first);
    assert.deepEqual(['Ann', 'Ben', 'Cid', 'Dee'].map(t.team), ['red', 'red', 'red', 'red']);
    const all = [...t.room.sim!.world.players.values()].filter((p) => !p.choosing);
    assert.deepEqual([all.filter((p) => p.team === 'blue').length, all.filter((p) => p.team === 'red').length], [4, 4], 'bots level it');
  });
});
