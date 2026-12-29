import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import type { AirDef } from '../../src/core/types/vehicles.ts';
import { getDef } from '../../src/content/index.ts';
import { impactPoint } from '../../src/play/sights/airSight.ts';
import { BombCam } from '../../src/play/camera/bombCam.ts';
import { Bombsight } from '../../src/play/sights/bombsight.ts';
import { TICK } from '../../src/battle/match/index.ts';
import { NUKE, RESTART_S } from '../../src/battle/match/consts.ts';
import { launch } from '../../src/battle/match/shells.ts';
import { core, duel, field, inputOf, of, run } from '../helpers/match-range.ts';

for (const [id, weapon] of [['a10c', 'agm65'], ['su25', 'kh25']] as const) test(`${id}: a missile still finds its target while its camera is on`, () => {
  const { sim, map } = duel('modern'), def = getDef(id) as AirDef, v = field(sim, 'b', id, 0, 3400, Math.PI, 900), input = inputOf(sim, 'b'), rig = new BombCam(), wi = def.weapons.findIndex((w) => w.id === weapon);
  const target = new Vector3(120, 0, 100), aim = new Vector3();
  sim.act('b', { type: 'selectWeapon', weapon: wi });
  run(sim, 2.5, () => { input.aim.copy(aim.copy(target).sub(v.pos).normalize()); });
  input.fireSecondary = true;
  run(sim, 0.1);
  input.fireSecondary = false;
  assert.ok(rig.open(sim.world, v, map, aim.copy(target).sub(v.pos).normalize()));
  let low = Infinity, on = true;
  const ev = run(sim, 25, (_, last) => {
    for (const e of last) rig.onEvent(e);
    on &&= rig.update(sim.world, map, TICK);
    rig.fly(v, def, map, 0.8, input);
    low = Math.min(low, v.pos.y);
  });
  const hit = of(ev, 'explosion').find((e) => e.tntKg > 20);
  assert.ok(hit && Math.hypot(hit.pos[0] - target.x, hit.pos[2] - target.z) < 15, hit ? `landed ${Math.hypot(hit.pos[0] - target.x, hit.pos[2] - target.z).toFixed(0)} m off` : 'never went off');
  assert.ok(rig.hit.distanceTo(new Vector3(...hit.pos)) < 1, 'the camera stayed at the wrong place');
  assert.ok(!on && v.alive && low > 120, `camera ${on ? 'still on' : 'done'}, aircraft ${v.alive ? 'well' : 'lost'}, lowest ${low.toFixed(0)} m`);
});

for (const [id, era] of [['b29', 'ww2'], ['he177', 'ww2'], ['b2', 'modern'], ['tu160', 'modern']] as const) test(`${id}: a stick dropped when the mark meets the cross lands on the mark`, () => {
  const { sim, map } = duel(era), def = getDef(id) as AirDef, v = field(sim, 'b', id, 300, 5200, Math.PI, 1700), input = inputOf(sim, 'b'), sight = new Bombsight(), strike = new Vector3();
  const wi = def.weapons.findIndex((w) => w.kind === 'bombs'), w = def.weapons[wi], st = v.weapons[wi];
  sim.act('b', { type: 'selectWeapon', weapon: wi });
  sim.world.weather.wind[0] = 7;
  const fly = (): void => { impactPoint(map, v, w, st, w.ammo[0].shell, strike, sim.world.weather.wind); sight.update(v, strike, TICK); sight.fly(v, def, map, 0.8, input); };
  sight.open(v, 0);
  run(sim, 4, fly);
  sight.zoom = 1;
  const px = 1000 / (2 * sight.field(v));
  sight.steer(150 * px, 1200 * px, 0, 1000, v, map);
  const goal = sight.mark.clone(), had = st.ammo[0]!;
  run(sim, 40, () => { fly(); return Math.hypot(sight.hit.x - goal.x, sight.hit.z - goal.z) < 12; });
  input.fireSecondary = true;
  const ev = run(sim, 0.05, () => { fly(); input.fireSecondary = true; });
  ev.push(...run(sim, 40, () => { fly(); }));
  const hits = of(ev, 'explosion').filter((e) => e.tntKg > 50), mid = hits.reduce((a, e) => a.add(new Vector3(e.pos[0], 0, e.pos[2]).divideScalar(hits.length)), new Vector3()), off = Math.hypot(mid.x - goal.x, mid.z - goal.z);
  assert.ok(hits.length > 0 && hits.length === had - st.ammo[0] && off < 40, `${hits.length} bombs, middle ${off.toFixed(0)} m from the mark`);
});

test('after the nuclear bomb the clock leaves time for the view before the results', () => {
  const { sim } = duel('ww2'), p = sim.world.players.get('b')!;
  p.nukeReady = true;
  assert.equal(sim.spawn('b', 'b29', { point: 'air', nuke: true }), null);
  const v = sim.world.vehicles.get(p.vehicleId!)!;
  v.pos.set(0, 900, 0);
  inputOf(sim, 'b').aim.set(0, 0, 1);
  inputOf(sim, 'b').fireSecondary = true;
  const ev = run(sim, 45, () => sim.world.phase === 'ended');
  assert.equal(of(ev, 'nuke').filter((e) => e.stage === 'detonated' && e.pos).length, 1);
  assert.ok(sim.world.endReason === 'nuke' && sim.world.clock > NUKE.viewS + RESTART_S - 0.1 && NUKE.viewS >= 12);
  let left = 0;
  run(sim, NUKE.viewS, () => { left = sim.world.clock; return left <= RESTART_S; });
  assert.ok(sim.world.phase === 'ended' && left < RESTART_S + 0.1);
});

test('a normal gun shot or machine gun fire deactivates a falling enemy nuke in mid-air, while friendly fire does not', () => {
  const dropNuke = () => {
    const { sim } = duel('ww2'), b = sim.world.players.get('b')!, r = sim.world.players.get('r')!;
    b.nukeReady = true;
    assert.equal(sim.spawn('b', 'b29', { point: 'air', nuke: true }), null);
    assert.equal(sim.spawn('r', 't34_85', { point: 0 }), null);
    const bomber = sim.world.vehicles.get(b.vehicleId!)!, tank = sim.world.vehicles.get(r.vehicleId!)!;
    bomber.pos.set(0, 500, 0);
    bomber.vel.set(0, 0, 80);
    inputOf(sim, 'b').aim.set(0, 0, 1);
    inputOf(sim, 'b').fireSecondary = true;
    run(sim, 0.05);
    inputOf(sim, 'b').fireSecondary = false;
    const nuke = [...sim.world.shells.values()].find((s) => s.def.type === 'NUKE')!;
    assert.ok(nuke);
    return { sim, bomber, tank, nuke };
  };

  {
    const { sim, bomber, nuke } = dropNuke(), c = core(sim), gun = getDef('t34_85').weapons[0].ammo[0].shell;
    launch(c, { shell: gun, by: { playerId: bomber.playerId, vehicleId: bomber.id, name: bomber.name, team: 'blue', defId: bomber.defId, weapon: gun.name }, pos: nuke.pos.clone().add(new Vector3(0, 0, -40)), vel: new Vector3(0, 0, 800), advance: 0 });
    const ev = run(sim, 0.2);
    assert.equal(of(ev, 'nuke').filter((e) => e.stage === 'stopped').length, 0);
    assert.ok(sim.world.shells.has(nuke.id));
  }

  {
    const { sim, tank, nuke } = dropNuke(), c = core(sim), gun = getDef('t34_85').weapons[0].ammo[0].shell;
    launch(c, { shell: gun, by: { playerId: tank.playerId, vehicleId: tank.id, name: tank.name, team: 'red', defId: tank.defId, weapon: gun.name }, pos: nuke.pos.clone().add(new Vector3(0, 0, -40)), vel: new Vector3(0, 0, 800), advance: 0 });
    const ev = run(sim, 0.2);
    assert.equal(of(ev, 'nuke').filter((e) => e.stage === 'stopped' && e.by === tank.name).length, 1);
    assert.equal(of(ev, 'nuke').filter((e) => e.stage === 'detonated').length, 0);
    assert.ok(of(ev, 'reward').some((e) => e.to === tank.playerId && e.label === 'Strike stopped'));
    assert.equal(sim.world.shells.has(nuke.id), false);
    assert.equal(sim.world.phase, 'battle');
  }

  {
    const { sim, tank, nuke } = dropNuke(), c = core(sim), mg = getDef('t34_85').weapons.find((w) => w.kind === 'mg')!.ammo[0].shell;
    let stopped = false, impacts = 0;
    for (let i = 0; i < 6 && !stopped; i++) {
      const from = nuke.pos.clone().add(new Vector3(0, 0, -25));
      launch(c, { shell: mg, by: { playerId: tank.playerId, vehicleId: tank.id, name: tank.name, team: 'red', defId: tank.defId, weapon: mg.name }, pos: from, vel: new Vector3(0, 0, 800), advance: 0 });
      const ev = run(sim, 0.1);
      impacts += of(ev, 'impact').filter((e) => e.surface === 'metal').length;
      if (of(ev, 'nuke').some((e) => e.stage === 'stopped')) stopped = true;
    }
    assert.ok(stopped && impacts >= 3, `stopped=${stopped}, impacts=${impacts}`);
    assert.equal(sim.world.shells.has(nuke.id), false);
    assert.equal(sim.world.phase, 'battle');
  }
});
