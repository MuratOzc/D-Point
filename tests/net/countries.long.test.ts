import assert from 'node:assert/strict';
import { afterEach, describe, test } from 'node:test';
import { Rng } from '../../src/core/math.ts';
import type { Bloc, Blocs, Team, VehicleId } from '../../src/core/types/ids.ts';
import type { VehicleDef } from '../../src/core/types/vehicles.ts';
import { BLOC, BLOCS, traded } from '../../src/content/blocs.ts';
import { enlisted, getDef, isSled, nukeCarrier, roster, startsForward } from '../../src/content/index.ts';
import { cleanSolo } from '../../src/play/store.ts';
import { parseClientMsg, type ServerMsg } from '../../src/net/protocol.ts';
import { TEAMS, otherSide } from '../../src/net/sides.ts';
import { pickSpawn } from '../../src/battle/bots/spawn.ts';
import { cheapestGround } from '../../src/battle/match/index.ts';
import { SoloSession } from '../../src/battle/solo.ts';
import { fixedWeather } from '../../src/world/weather.ts';
import { LobbyManager } from '../../server/lobbies.ts';
import { Room } from '../../server/room.ts';
import type { RoomInfo, RoomOptions } from '../../server/roomTypes.ts';
import { runBattle } from '../helpers/battle.ts';
import { Duo } from '../helpers/duo.ts';
import { createMap } from '../helpers/maps.ts';
import { AIRSPAWN, GROUND, duel, field, run } from '../helpers/match-range.ts';
import { until } from '../helpers/netkit.ts';

const WAR: Blocs = { blue: 'germany', red: 'allies' }, COLD: Blocs = { blue: 'nato', red: 'russia' }, WARS = [['ww2', WAR], ['modern', COLD]] as const;
const of = (b: Bloc, d: VehicleDef) => BLOC[b].nations.includes(d.nation);
const at = (d: VehicleDef) => (startsForward(d) ? GROUND : AIRSPAWN);

describe('the rule', () => {
  test('every vehicle belongs to exactly one of the two groups of its era', () => {
    for (const era of ['ww2', 'modern'] as const) for (const d of roster(era)) assert.equal(BLOCS[era].filter((b) => of(b, d)).length, 1, `${d.id}, ${d.nation}`);
  });
  for (const [era, war] of WARS) test(`${era}: each side takes out its own vehicles and sleds, and is told why nothing else`, () => {
    const { sim } = duel(era, { blocs: war });
    for (const [id, team] of [['b', 'blue'], ['r', 'red']] as const) for (const d of roster(era)) {
      const p = sim.world.players.get(id)!, own = isSled(d) || of(war[team], d);
      Object.assign(p, { sp: 5000, respawnAt: 0 });
      const why = sim.spawn(id, d.id, at(d));
      if (own) assert.equal(why, null, d.id); else assert.equal(why, `The ${d.name} does not fight for ${BLOC[war[team]].the}`);
      if (why === null) { sim.act(id, { type: 'bail' }); run(sim, 0.1); }
      assert.equal(enlisted(sim.world, team).includes(d), own, d.id);
    }
  });
  test('without country teams and with sleds only nothing changes', () => {
    for (const era of ['ww2', 'modern'] as const) for (const t of TEAMS) assert.deepEqual(enlisted({ era }, t), roster(era));
    assert.ok(enlisted({ era: 'ww2', sleds: true }, 'blue').every(isSled));
  });
  for (const [era, war] of WARS) test(`${era}: the bomb flies in the own bomber, and in no other`, () => {
    const { sim } = duel(era, { blocs: war }), strike = { ...AIRSPAWN, nuke: true };
    for (const [id, team] of [['b', 'blue'], ['r', 'red']] as const) {
      const p = sim.world.players.get(id)!, bombers = roster(era).filter((d) => d.weapons.some((w) => w.kind === 'nuke')), mine = bombers.find((d) => of(war[team], d))!;
      p.nukeReady = true;
      assert.equal(nukeCarrier(sim.world, team), mine.id);
      for (const d of bombers) if (d !== mine) assert.match(sim.spawn(id, d.id, strike)!, /carries the strike/);
      assert.equal(sim.spawn(id, mine.id, strike), null);
    }
  });
  for (const [era, war] of WARS) test(`${era}: whoever is broke is given enough for the cheapest tank of the own countries`, () => {
    const { sim } = duel(era, { blocs: war }), ps = ['b', 'r'].map((id) => sim.world.players.get(id)!);
    for (const p of ps) p.sp = 0;
    run(sim, 30);
    for (const p of ps) assert.ok(p.sp >= cheapestGround(sim.world, p.team), `${p.team} has ${p.sp}`);
  });
});

describe('bots', () => {
  for (const [era, war] of WARS) test(`${era}: ten a side fight with their own vehicles and not all with the same`, async (t) => {
    for (const blocs of [war, traded(war)]) {
      const taken: Record<Team, Map<VehicleId, number>> = { blue: new Map(), red: new Map() }, seen = new Set<number>();
      runBattle({ map: await createMap('valley'), era, blocs, seed: 11, seconds: 150, onTick: ({ world }) => {
        for (const v of world.vehicles.values()) if (!seen.has(v.id)) { seen.add(v.id); taken[v.team].set(v.defId, (taken[v.team].get(v.defId) ?? 0) + 1); }
      } });
      for (const team of TEAMS) {
        const list = [...taken[team]], all = list.reduce((n, [, k]) => n + k, 0), most = Math.max(...list.map(([, k]) => k));
        t.diagnostic(`${blocs[team]}: ${list.map(([id, k]) => `${id} ${k}`).join(', ')}`);
        for (const [id] of list) assert.ok(of(blocs[team], getDef(id)), `${id} for ${blocs[team]}`);
        assert.ok(list.length >= 4 && most <= all * 0.45, `${list.length} kinds, ${most} of ${all} the same`);
      }
    }
  });
  for (const [era, war] of WARS) test(`${era}: planes overhead bring out the anti-air of the own countries`, () => {
    for (const blocs of [war, traded(war)]) {
      const own = enlisted({ era, blocs }, 'red').filter((d) => d.cls === 'spaa').map((d) => d.id), { sim } = duel(era, { blocs }), rng = new Rng(5);
      const plane = enlisted(sim.world, 'blue').find((d) => d.cls === 'fighter')!, foe = field(sim, 'b', plane.id, 0, 0, 0, 900), p = sim.world.players.get('r')!;
      p.sp = 400;
      const board = { air: { blue: [foe], red: [] } } as unknown as Parameters<typeof pickSpawn>[1];
      const picks = Array.from({ length: 60 }, () => pickSpawn(sim, board, 'r', 'regular', rng, { lastId: null, airLosses: 9, favourite: 0, saves: null }).defId);
      assert.ok(picks.filter((id) => own.includes(id as never)).length > 15, `${own}: ${picks.filter((id) => own.includes(id as never)).length} of 60`);
    }
  });
});

describe('from battle to battle', () => {
  test('alone the seed decides, and then the sides trade countries while everybody stays', async () => {
    const map = await createMap('valley'), solo = (seed: number, o = {}) => new SoloSession({ map, era: 'ww2', weather: fixedWeather('clear', 12), callsign: 'Me', own: 3, foes: 3, difficulty: 'regular', seed, countries: true, ...o });
    const first = Array.from({ length: 24 }, (_, i) => solo(i).world.blocs!.blue);
    assert.deepEqual([...new Set(first)].sort(), ['allies', 'germany']);
    assert.equal(solo(3).world.blocs!.blue, first[3]);
    for (const o of [{ countries: false }, { sleds: true }, { foes: 0 }]) assert.equal(solo(3, o).world.blocs, undefined, JSON.stringify(o));
    assert.deepEqual([...new Set(first.map((_, i) => solo(i, { era: 'modern' }).world.blocs!.blue))].sort(), ['nato', 'russia']);
    const s = solo(4), w = s.world, sides = () => [...w.players.values()].map((p) => p.id + p.team).sort(), before = sides();
    for (let n = 0, was = w.blocs!; n < 3; n++) {
      s.sim.onOver!();
      assert.deepEqual(w.blocs, traded(was));
      assert.deepEqual(sides(), before);
      was = w.blocs;
    }
  });
  test('online too, and the list names the countries of the next battle once one is over', async () => {
    let info: RoomInfo | null = null;
    const told: ServerMsg[] = [], room = new Room({ id: 't', name: 'T', official: false, private: false, era: 'ww2', max: 8, map: 'valley', first: 'valley', origin: null, warmupS: 0, bots: 'mixed', blocs: WAR } satisfies RoomOptions, {
      send(cids, d) { if (typeof d === 'string' && cids.includes(1)) told.push(JSON.parse(d) as ServerMsg); }, drop() {}, info(i) { info = i; },
    });
    const now = (): RoomInfo => info!, match = () => told.filter((m) => m.t === 'match').at(-1)!;
    room.join(1, 'Ann', null, 40, 'a', 'blue');
    room.join(2, 'Ben', null, 40, 'b', 'red');
    await until('the battle', () => room.sim);
    assert.deepEqual([room.sim!.world.blocs, match().blocs, now().blocs], [WAR, WAR, WAR]);
    const old = room.sim!;
    old.world.tickets.red = 0;
    for (let i = 0; i < 40; i++) room.tick();
    assert.equal(old.world.phase, 'ended');
    assert.deepEqual([old.world.blocs, now().blocs], [WAR, traded(WAR)]);
    old.world.clock = 0.01;
    for (let i = 0; i < 3; i++) room.tick();
    await until('the next battle', () => room.sim && room.sim !== old);
    assert.deepEqual([room.sim!.world.blocs, match().blocs, now().blocs], [traded(WAR), traded(WAR), traded(WAR)]);
    assert.deepEqual(['Ann', 'Ben'].map((n) => [...room.sim!.world.players.values()].find((p) => p.name === n)!.team), ['blue', 'red']);
  });
});

describe('the switch', () => {
  test('is on for official lobbies and new solo battles, and off only where somebody turned it off', async () => {
    const m = new LobbyManager({ threads: false, maxCustom: 9, perIp: 9 }, { out() {}, drop() {}, crashed() {}, note() {}, changed() {} }), o = { host: 'Ann', hostIp: 'x', max: 8, map: null, private: false } as const;
    try {
      m.create({ ...o, name: 'on', era: 'ww2', countries: true });
      m.create({ ...o, name: 'off', era: 'ww2', countries: false });
      m.create({ ...o, name: 'sleds', era: 'ww2', countries: true, sleds: true });
      m.create({ ...o, name: 'modern', era: 'modern', countries: true });
      const list = m.list(), named = (n: string) => list.find((l) => l.name === n)!.blocs;
      for (const l of list.filter((x) => x.official && !x.sleds)) assert.deepEqual(Object.values(l.blocs!).sort(), [...BLOCS[l.era]].sort(), l.name);
      for (const l of list.filter((x) => x.official && x.sleds)) assert.equal(l.blocs, undefined, l.name);
      assert.deepEqual([!!named('on'), named('off'), named('sleds'), !!named('modern')], [true, undefined, undefined, true]);
    } finally { await m.close(); }
    const old = cleanSolo({ sleds: true, map: 'snow', home: 'city' });
    assert.deepEqual([old.sleds, old.map, cleanSolo({ sleds: true, map: 'snow' }).sleds], [false, 'city', false], 'sleds are never remembered');
    assert.deepEqual([cleanSolo(undefined).countries, cleanSolo({ countries: false }).countries, cleanSolo({ map: 'city' }).countries], [true, false, true]);
  });
  test('survives the wire', () => {
    const ask = (countries: unknown) => (parseClientMsg(JSON.stringify({ t: 'create', name: 'X', era: 'ww2', max: 8, map: null, private: false, bots: 'mixed', countries })) as { countries?: boolean }).countries;
    assert.deepEqual([ask(true), ask(false), ask('yes')], [true, undefined, undefined]);
  });
});

describe('two people on different sides', () => {
  let duo: Duo | null = null;
  afterEach(() => { duo?.close(); duo = null; });
  for (const [era, war, one, two] of [['ww2', WAR, 'tiger1', 't34_85'], ['modern', COLD, 'm1a2', 't80bvm']] as const) test(`${era}: each drives for the own countries, and the server turns down everything else`, async () => {
    const d = (duo = await Duo.open(60, ['Alpha', 'Bravo'], era, { blocs: war })), [a, b] = d.seats as [Duo['seats'][0], Duo['seats'][0]], teamOf = (s: typeof a): Team => d.sim.world.players.get(s.id)!.team;
    assert.equal(teamOf(a), otherSide(teamOf(b)));
    for (const s of [a, b]) {
      const p = d.sim.world.players.get(s.id)!, [good, bad] = teamOf(s) === 'blue' ? [one, two] : [two, one];
      assert.deepEqual(s.session.world.blocs, war);
      p.sp = 1e6;
      d.run(400);
      assert.match(s.session.spawn(bad, { point: 1 })!, /does not fight for/);
      d.runner.receive({ k: 'msg', cid: s.cid, m: { t: 'spawn', req: 99, def: bad, opts: { point: 1 } } });
      d.run(600);
      assert.equal(p.vehicleId, null);
      assert.equal(s.session.spawn(good, { point: 1 }), null);
      d.run(600);
      assert.equal(d.truth(s).defId, good);
    }
    assert.equal(b.session.world.blocs![teamOf(a)], war[teamOf(a)]);
  });
  for (const [era, war] of WARS) test(`${era}: a newcomer is offered bots of the own countries only, and after a change of sides those of the others`, async () => {
    const d = (duo = await Duo.open(60, ['Alpha'], era, { blocs: war, bots: 'mixed', max: 12 }));
    d.run(9000);
    const s = d.enter('Late', 'red'), kinds = () => s.session.offers!.map((o) => getDef(d.sim.world.vehicles.get(o.id)!.defId));
    d.run(1500);
    for (const team of ['red', 'blue'] as const) {
      if (team === 'blue') { d.runner.receive({ k: 'msg', cid: s.cid, m: { t: 'side', side: 'blue' } }); d.run(1500); }
      assert.ok(kinds().length > 1, team);
      for (const k of kinds()) assert.ok(of(war[team], k), `${k.id} offered to ${war[team]}`);
    }
    const o = s.session.offers!.find((x) => getDef(d.sim.world.vehicles.get(x.id)!.defId).kind === 'ground')!;
    s.session.take(o.id);
    d.run(1000);
    assert.equal(d.truth(s).id, o.id);
    assert.ok(of(war.blue, getDef(d.truth(s).defId)));
  });
});
