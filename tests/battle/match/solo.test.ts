import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TICK, neutralInput } from '../../../src/battle/match/index.ts';
import { SoloSession } from '../../../src/battle/solo.ts';
import { createMap } from '../../helpers/maps.ts';
import { GROUND, of, vehicleOf, total } from '../../helpers/match-range.ts';
import { fixedWeather } from '../../../src/world/weather.ts';

test('solo session: smooth between ticks, survives stalls, rolls into the next battle', async () => {
  const s = new SoloSession({ map: await createMap('valley'), era: 'ww2', weather: fixedWeather('fair', 17), callsign: 'Me', own: 4, foes: 4, difficulty: 'regular', seed: 9 });
  assert.equal(s.world.players.size, 8);
  assert.equal(s.spawn('t34_85', GROUND), null);
  const v = vehicleOf(s.sim, 'local'), input = neutralInput();
  input.throttle = 1;
  input.aim.set(0, 0, 1).applyQuaternion(v.quat);
  s.setInput(input);
  for (let i = 0; i < 480; i++) s.update(1 / 144);
  const moved: number[] = [];
  for (let i = 0; i < 40; i++) {
    const was = v.pos.clone();
    s.update(1 / 144);
    moved.push(was.distanceTo(v.pos));
  }
  const mean = total(moved) / moved.length;
  assert.ok(mean > 0.005 && moved.every((d) => d > mean * 0.3 && d < mean * 1.9), 'even frame to frame motion at 144 fps');
  const t = s.world.time;
  s.update(30);
  assert.ok(s.world.time - t < 0.2, 'a stall is dropped, not replayed');
  s.drainEvents();
  s.world.tickets.red = 0;
  let restarted = false;
  for (let i = 0; i < 60 * 30 && !restarted; i++) {
    s.update(1 / 60);
    restarted = of(s.drainEvents(), 'phase').some((e) => e.phase === 'warmup');
  }
  assert.ok(restarted);
  assert.equal(s.world.winner, null);
  assert.equal(s.spawn('t34_85', GROUND), null);
});

test('no bot carries the callsign of the player', async () => {
  const map = await createMap('valley');
  for (const callsign of ['Kestrel', ' kestrel ']) {
    const s = new SoloSession({ map, era: 'ww2', weather: fixedWeather('fair', 17), callsign, own: 10, foes: 10, difficulty: 'regular', seed: 9 }), names = [...s.world.players.values()].map((p) => p.name.trim().toLowerCase());
    assert.equal(new Set(names).size, names.length);
  }
});

test('a one-frame trigger pull is not lost between ticks', async () => {
  const s = new SoloSession({ map: await createMap('valley'), era: 'ww2', weather: fixedWeather('fair', 17), callsign: 'Me', own: 1, foes: 0, difficulty: 'regular', seed: 9 });
  assert.equal(s.spawn('t34_85', GROUND), null);
  for (let i = 0; i < 600; i++) s.update(TICK);
  s.drainEvents();
  s.setInput({ ...neutralInput(), fire: true });
  s.update(0.0001);
  s.setInput(neutralInput());
  s.update(TICK);
  s.update(TICK);
  assert.equal(of(s.drainEvents(), 'shot').length, 1);
});

test('alone the battle waits for the side, whole teams trade places, and the vote picks the next map', async () => {
  const s = new SoloSession({ map: await createMap('valley'), era: 'ww2', weather: fixedWeather('fair', 17), callsign: 'Me', own: 2, foes: 3, difficulty: 'regular', seed: 9, choose: true }), w = s.world, me = w.players.get('local')!;
  const on = (t: string) => [...w.players.values()].filter((p) => p.team === t).length, other = me.team === 'blue' ? 'red' : 'blue', next: string[] = [];
  s.onNext = (map, side) => { next.push(map, side); };
  s.update(0.1);
  assert.equal(w.time, 0);
  assert.equal(s.chooseSide(other), null);
  assert.deepEqual([me.team, on(other), !!me.choosing], [other, 2, false]);
  s.update(0.1);
  assert.ok(w.time > 0);
  assert.equal(s.chooseSide(other === 'blue' ? 'red' : 'blue'), null);
  assert.notEqual(me.team, other);
  assert.equal(w.players.size, 5);
  w.phase = 'ended';
  w.clock = 1;
  s.update(0.1);
  s.vote('valley');
  s.vote('snow');
  const { ballot } = s as unknown as { ballot: { maps: string[]; mine: string | null } };
  assert.ok(ballot.maps.length === 3 && !ballot.maps.includes('valley'));
  for (let i = 0; i < 30; i++) s.update(0.1);
  assert.equal(next.length, 2);
  assert.ok(ballot.maps.includes(next[0]!));
});
