import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameSession } from '../../src/battle/session.ts';
import { duel, field, run } from '../helpers/match-range.ts';

Object.assign(globalThis, { addEventListener: () => {}, location: { search: '' } });
const { LINGER_S, Ride } = await import('../../src/play/ride.ts');
const { Life } = await import('../../src/play/life.ts');
const { store } = await import('../../src/play/store.ts');
const { Battle } = await import('../../src/play/session/battle.ts');
type LifeParts = import('../../src/play/life.ts').LifeParts;
type Station = import('../../src/play/station.ts').Station;

const setup = () => {
  const { sim, map } = duel('ww2'), battle = new Battle(), told: (number | null)[] = [], station = { view: 'spectate', ride() { this.view = 'ride'; } };
  sim.addPlayer('bot', 'Pike', true, 'blue');
  sim.addPlayer('far', 'Rook', false, 'blue');
  sim.addPlayer('near', 'Kestrel', false, 'blue');
  battle.session = { mode: 'online', world: sim.world, map, localPlayerId: 'b', watch: (id: number | null) => { told.push(id); } } as unknown as GameSession;
  const own = field(sim, 'b', 'tiger1', 0, 0, 0), foe = field(sim, 'r', 't34_85', 20, 0, 0), bot = field(sim, 'bot', 'm18', 40, 0, 0), far = field(sim, 'far', 'm18', 900, 0, 0), near = field(sim, 'near', 'm18', 300, 0, 0);
  sim.destroy(own.id, 'crew');
  return { sim, battle, station, told, own, foe, bot, far, near, ride: new Ride(battle, station as unknown as Station) };
};

test('a ride starts with the nearest player and goes round the living teammates only', () => {
  const { battle, told, own, bot, far, near, ride } = setup(), seen = new Set<number>();
  assert.ok(ride.start(own.pos));
  assert.equal(battle.watched, near, 'players before bots, the near one first');
  for (let i = 0; i < 3; i++) { ride.turn(1); seen.add(battle.watched!.id); }
  assert.deepEqual([...seen].sort((a, b) => a - b), [bot.id, far.id, near.id].sort((a, b) => a - b));
  assert.equal(battle.watched, near, 'once around');
  ride.turn(1);
  ride.turn(-1);
  assert.equal(battle.watched, near, 'back is the other way');
  assert.equal(told[0], near.id, 'the server hears whom');
});

test('after a loss the ride stays on the wreck for a moment, goes on, and ends when nobody is left', () => {
  const { sim, battle, station, told, bot, far, near, own, ride } = setup();
  ride.start(own.pos);
  sim.destroy(near.id, 'crew');
  run(sim, LINGER_S - 0.5);
  assert.ok(ride.update());
  assert.equal(battle.watched!.id, near.id);
  run(sim, 1);
  assert.ok(ride.update());
  assert.ok(battle.watched!.alive && battle.watched!.id !== near.id);
  sim.destroy(bot.id, 'crew');
  sim.destroy(far.id, 'crew');
  run(sim, LINGER_S + 0.5);
  assert.equal(ride.update(), false);
  assert.equal(ride.possible, false);
  ride.stop();
  assert.deepEqual([ride.on, station.view, told.at(-1)], [false, 'spectate', null]);
});

test('a crashed aircraft is gone from the world at once, and the ride still stays there for a moment', () => {
  const { sim, battle, own, near, ride } = setup();
  ride.start(own.pos);
  sim.destroy(near.id, 'crash');
  sim.world.vehicles.delete(near.id);
  assert.ok(ride.update());
  assert.equal(battle.watched!.id, near.id);
  run(sim, LINGER_S + 0.5);
  assert.ok(ride.update());
  assert.ok(battle.watched!.alive);
});

test('the ride is asked for, leads back to the deploy menu, and ends when the player returns', () => {
  const { sim, battle, own, foe, near } = setup(), idle = () => {}, held = new Set<string>(), view = { view: 'chase', ride() { this.view = 'ride'; }, stepOut() { this.view = 'spectate'; }, board() { this.view = 'chase'; return false; } };
  battle.stage = { rigs: new Map() } as never;
  const life = new Life({
    battle, station: view, commands: { board: idle }, input: { release: () => { held.clear(); }, grip: { state: 'free', drop: idle } }, overlays: { takeMouse: idle },
    film: { on: false, rolling: false, stop: idle }, hud: { feeds: { ownDeath: null } }, audio: { ui: idle },
  } as unknown as LifeParts);
  const me = sim.world.players.get('b')!, later = (s: number) => { run(sim, s); life.track(); };
  own.alive = true;
  store.set({ screen: 'battle' });
  life.track();
  assert.equal(life.canRide, false, 'not while alive');
  own.alive = false;
  life.track();
  later(3.5);
  assert.deepEqual([store.get().screen, life.ride.on, life.canRide], ['deploy', false, true], 'nobody is put into a ride');
  life.rideAlong();
  later(4);
  assert.deepEqual([store.get().screen, view.view, battle.watched?.id], ['battle', 'ride', near.id]);
  held.add('Space');
  life.endRide();
  life.track();
  assert.equal(held.size, 0, 'a key still down does not reach the next vehicle');
  assert.deepEqual([store.get().screen, life.ride.on], ['deploy', false]);
  life.rideAlong();
  assert.notEqual(battle.watched!.id, foe.id);
  me.vehicleId = null;
  field(sim, 'b', 'tiger1', 0, 50, 0);
  life.track();
  assert.deepEqual([store.get().screen, view.view, life.ride.on], ['battle', 'chase', false]);
});

test('who can pay for nothing watches at once, chooses when a vehicle can be paid, and may go back to watching', () => {
  const { sim, battle, own, near } = setup(), idle = () => {}, view = { view: 'chase', ride() { this.view = 'ride'; }, stepOut() { this.view = 'spectate'; }, board() { return false; } };
  battle.stage = { rigs: new Map() } as never;
  const life = new Life({
    battle, station: view, commands: { board: idle }, input: { release: idle, grip: { state: 'free', drop: idle } }, overlays: { takeMouse: idle },
    film: { on: false, rolling: false, stop: idle }, hud: { feeds: { ownDeath: null } }, audio: { ui: idle },
  } as unknown as LifeParts);
  const me = sim.world.players.get('b')!, now = () => [store.get().screen, life.ride.on];
  own.alive = true;
  store.set({ screen: 'battle' });
  life.track();
  own.alive = false;
  me.sp = 0;
  life.track();
  run(sim, 3.5);
  me.sp = 0;
  life.track();
  assert.deepEqual([...now(), battle.watched?.id], ['battle', true, near.id]);
  me.sp = 1000;
  life.track();
  assert.deepEqual(now(), ['battle', true], 'points alone take nobody away from watching');
  life.choose();
  life.track();
  assert.deepEqual(now(), ['deploy', false]);
  life.rideAlong();
  assert.deepEqual(now(), ['battle', true]);
  life.choose();
  assert.deepEqual(now(), ['deploy', false]);
});

test('the end of the battle takes the eye off the sight, and it stays off on the result screen', () => {
  const { sim, battle, own } = setup(), idle = () => {}, firstPerson: boolean[] = [], view = { view: 'chase', board() { return false; }, lookUp() { this.view = 'chase'; } };
  battle.stage = { rigs: new Map([[own.id, { setFirstPerson: (on: boolean) => { firstPerson.push(on); } }]]) } as never;
  const life = new Life({
    battle, station: view, commands: { board: idle }, input: { release: idle, grip: { state: 'free', drop: idle } }, overlays: { takeMouse: idle },
    film: { on: false, rolling: false, stop: idle }, hud: { feeds: { ownDeath: null } }, audio: { ui: idle },
  } as unknown as LifeParts);
  own.alive = true;
  store.set({ screen: 'battle' });
  view.view = 'sight';
  life.track();
  assert.equal(view.view, 'sight', 'not while the battle runs');
  Object.assign(sim.world, { phase: 'ended', clock: 10 });
  life.track();
  assert.deepEqual([store.get().screen, view.view, firstPerson.at(-1)], ['results', 'chase', false]);
  view.view = 'sight';
  life.track();
  assert.equal(view.view, 'chase', 'a key pressed on the result screen does not bring it back');
});
