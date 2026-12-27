import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import type { HitReport } from '../../../src/core/types/hits.ts';
import type { SimEvent } from '../../../src/core/types/events.ts';
import { GROUND_IDS } from '../../../src/content/index.ts';
import { smokeBlocks } from '../../../src/battle/match/index.ts';
import { applyReport } from '../../../src/battle/match/kill.ts';
import { BOT_REPORT_S, HIT_AGAIN_S } from '../../../src/battle/match/marks.ts';
import { aimAt, core, duel, field, inputOf, of, run } from '../../helpers/match-range.ts';

test('smoke hides what is behind it once the grenades have burst, and clears', () => {
  const { sim } = duel('ww2'), from = new Vector3(0, 2, 0), to = new Vector3(0, 2, 400);
  field(sim, 'b', 'tiger1', 0, 0, 0);
  assert.equal(smokeBlocks(sim.world, from, to), false);
  sim.act('b', { type: 'smoke' });
  run(sim, 1);
  assert.equal(smokeBlocks(sim.world, from, to), false, 'the grenades still fly');
  run(sim, 3);
  assert.equal(smokeBlocks(sim.world, from, to), true);
  assert.equal(smokeBlocks(sim.world, from, new Vector3(0, 2, -400)), false);
  run(sim, 24);
  assert.equal(sim.world.smokes.length, 0);
});
test('modern smoke lands farther, spreads wider and faster and lasts longer than that of the war', () => {
  const salvo = (era: 'modern' | 'ww2', id: 'm1a2' | 'tiger1') => {
    const { sim } = duel(era);
    field(sim, 'b', id, 0, 0, 0);
    sim.act('b', { type: 'smoke' });
    const s = sim.world.smokes, reach = s.reduce((n, c) => n + Math.hypot(c.pos.x, c.pos.z), 0) / s.length;
    return { n: s.length, reach, wide: Math.max(...s.map((c) => c.pos.x)) - Math.min(...s.map((c) => c.pos.x)), growS: s[0]!.growS, lifeS: s[0]!.lifeS };
  };
  const now = salvo('modern', 'm1a2'), then = salvo('ww2', 'tiger1');
  assert.ok(Math.abs(now.reach - 30) < 4 && Math.abs(then.reach - 20) < 4, `${now.reach} m and ${then.reach} m`);
  assert.ok(now.n > then.n && now.wide > then.wide && now.growS < then.growS && now.lifeS > then.lifeS);
});
test('a smoke grenade bursts on the wall it meets', () => {
  const { sim, map } = duel('modern');
  map.add('wall', 0, 12, [60, 6, 0.5], 1e6);
  field(sim, 'b', 'm1a2', 0, 0, 0);
  sim.act('b', { type: 'smoke' });
  for (const s of sim.world.smokes) assert.ok(s.pos.z < 12, `${s.pos.z}`);
});
test('the hidden place moves with the wind and is gone before the cloud is thin', () => {
  const { sim } = duel('modern'), w = sim.world, cloud = { id: 9e6, pos: new Vector3(0, 3, 50), radius: 9, bornAt: w.time, lifeS: 25, growS: 2, drift: [0.8, 0, 0] as [number, number, number] };
  const hides = (x: number, age: number) => { cloud.bornAt = w.time - age; return smokeBlocks(w, new Vector3(x, 2, 0), new Vector3(x, 2, 100)); };
  w.smokes.push(cloud);
  assert.deepEqual([hides(0, 3), hides(16, 3), hides(0, 20), hides(16, 20), hides(19, 24)], [true, false, false, true, false]);
});

test('rangefinders measure along the sight whatever range it is set to: laser fast and exact, optical slow and rough', () => {
  for (const [era, id, wait, tol] of [['modern', 'm1a2', 0.6, 8], ['ww2', 'tiger1', 2.5, 115], ['ww2', 'sherman76', 2.5, 115]] as const) for (const zeroM of [0, 800, 1400, 3000]) {
    const { sim } = duel(era), v = field(sim, 'b', id, 0, 0, 0), aim = () => aimAt(sim, v, new Vector3(0, 1.2, 1400));
    field(sim, 'r', GROUND_IDS[era][0], 0, 1400, Math.PI / 2);
    inputOf(sim, 'b').zeroM = zeroM;
    run(sim, 3, aim);
    sim.act('b', { type: 'range' });
    run(sim, wait - 0.1, aim);
    assert.equal(v.rangeM, null);
    run(sim, 0.2, aim);
    assert.ok(v.rangeM !== null && Math.abs(v.rangeM - 1397) < tol, `${id} with ${zeroM} m set read ${v.rangeM}`);
  }
});

test('a modern crew learns that a laser touched them and roughly from where', () => {
  const lase = (x: number, team: 'blue' | 'red'): SimEvent[] => {
    const { sim } = duel('modern'), v = field(sim, 'b', 'm1a2', x, 0, 0);
    sim.addPlayer('t', 'Target', false, team);
    const o = field(sim, 't', 't90m', 0, 1000, Math.PI / 2), aim = () => aimAt(sim, v, o.pos.clone().add(new Vector3(0, 1.2, 0)));
    run(sim, 4, aim);
    sim.act('b', { type: 'range' });
    return of(run(sim, 0.7, aim), 'lased').map((e) => { assert.equal(e.victimId, o.id); return e; });
  };
  const [e, ...more] = lase(150, 'red') as Extract<SimEvent, { t: 'lased' }>[];
  assert.ok(e && !more.length);
  assert.ok(Math.abs(Math.abs(e.bearing) - (11 / 12) * Math.PI) < 1e-9 || Math.abs(Math.abs(e.bearing) - Math.PI) < 1e-9, `${e.bearing}`);
  assert.deepEqual(Object.keys(e).sort(), ['bearing', 't', 'victimId']);
  assert.equal(lase(150, 'blue').length, 0, 'not by their own side');
});

test('scouting marks a visible enemy for 20 s', () => {
  const { sim, map } = duel('ww2'), foe = field(sim, 'r', 't34_85', 0, 900, 0);
  field(sim, 'b', 'm18', 0, 0, 0);
  map.ridge = { z: 400, h: 30 };
  sim.act('b', { type: 'scout', targetId: foe.id });
  assert.equal(foe.spottedUntil, 0);
  map.ridge = null;
  run(sim, 2.1);
  sim.act('b', { type: 'scout', targetId: foe.id });
  assert.equal(foe.spottedUntil, sim.world.time + 20);
  const paid = () => { sim.act('b', { type: 'scout', targetId: foe.id }); return of(sim.drainEvents(), 'reward').filter((e) => e.label === 'Target scouted').length; };
  assert.equal(of(sim.drainEvents(), 'reward').length, 1);
  run(sim, 21);
  assert.deepEqual([paid(), foe.spottedUntil], [0, sim.world.time + 20], 'marked again, not paid again');
  run(sim, 40);
  assert.equal(paid(), 1);
});

test('a sighting and a hit each mark the place where the enemy was, for the own side only', () => {
  const { sim } = duel('ww2'), foe = field(sim, 'r', 't34_85', 0, 300, 0), me = field(sim, 'b', 'm18', 0, 0, 0), c = core(sim), rt = c.vehs.get(foe.id)!;
  run(sim, 4);
  const hit = (outcome: 'bounce' | 'splash', by = me) => applyReport(c, rt, { victimId: foe.id, shooterId: by.id, outcome, parts: [], shellType: 'AP', deathCause: null } as unknown as HitReport, { playerId: by.playerId, vehicleId: by.id, team: by.team, name: '', def: by.defId, weapon: '' } as never), marks = () => of(sim.drainEvents(), 'mark');
  sim.drainEvents();
  sim.act('b', { type: 'scout', targetId: foe.id });
  const [e, ...more] = marks();
  assert.ok(e && !more.length);
  assert.deepEqual([e.why, e.foe, e.team, e.by, e.pos[2]], ['spotted', foe.id, 'blue', 'b', Math.round(foe.pos.z * 10) / 10]);
  foe.pos.x = 60;
  assert.equal(of(run(sim, 5), 'mark').length, 0, 'driving on tells nothing');
  assert.equal(e.pos[0], 0);
  hit('bounce');
  hit('bounce');
  assert.deepEqual(marks().map((m) => [m.why, Math.round(m.pos[0])]), [['hit', 60]], 'a burst is one mark');
  run(sim, HIT_AGAIN_S + 0.1);
  sim.drainEvents();
  hit('splash');
  assert.equal(marks().length, 0, 'a blast that did nothing is no hit');
  hit('bounce', foe);
  assert.equal(marks().length, 0, 'own side');
  me.bot = true;
  sim.act('b', { type: 'scout', targetId: foe.id });
  assert.equal(marks().length, 1);
  assert.equal(of(run(sim, 2.1), 'mark').length, 0);
  sim.act('b', { type: 'scout', targetId: foe.id });
  assert.equal(marks().length, 0, 'bots of one side report rarely');
  run(sim, BOT_REPORT_S);
  sim.drainEvents();
  sim.act('b', { type: 'scout', targetId: foe.id });
  assert.equal(marks().length, 1);
});
