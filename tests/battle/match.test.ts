import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { Rng } from '../../src/core/math.ts';
import type { AirDef, GroundDef } from '../../src/core/types/vehicles.ts';
import type { HitReport } from '../../src/core/types/hits.ts';
import type { PropKind } from '../../src/world/types.ts';
import type { ShellDef } from '../../src/core/types/weapons.ts';
import type { SimEvent } from '../../src/core/types/events.ts';
import type { V3, VehicleId } from '../../src/core/types/ids.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { AIR_IDS, GROUND_IDS, nukeCarrier, NUKE_KILLS, getDef } from '../../src/content/index.ts';
import { BotBrain } from '../../src/battle/bots/index.ts';
import { MatchSim, TICK, cheapestGround, hung, neutralInput, rackRounds, roomFor, smokeBlocks, spawnCost, spawnError } from '../../src/battle/match/index.ts';
import { artilleryOffer, artilleryRadius } from '../../src/battle/match/actions.ts';
import { destroyProp, explode } from '../../src/battle/match/blast.ts';
import { ARTY, SP } from '../../src/battle/match/consts.ts';
import { decoyChance } from '../../src/battle/match/guide.ts';
import { applyReport } from '../../src/battle/match/kill.ts';
import { BOT_REPORT_S, HIT_AGAIN_S } from '../../src/battle/match/marks.ts';
import { launch } from '../../src/battle/match/shells.ts';
import { SoloSession } from '../../src/battle/solo.ts';
import { createMap } from '../helpers/maps.ts';
import { predictImpact, stepShell } from '../../src/battle/ballistics.ts';
import { AIRSPAWN, GROUND, Range, aimAt, core, duel, field, inputOf, make, of, run, scripted, vehicleOf } from '../helpers/match-range.ts';
import { fixedWeather } from '../../src/world/weather.ts';

const total = (n: number[]) => n.reduce((a, b) => a + b, 0);

test('teams are balanced as players join', () => {
  const { sim } = make('ww2');
  for (let i = 0; i < 20; i++) sim.addPlayer(`p${i}`, `P${i}`, true);
  assert.equal([...sim.world.players.values()].filter((p) => p.team === 'blue').length, 10);
});

test('spawn rejections are readable', () => {
  const { sim } = duel('ww2'), p = sim.world.players.get('b')!;
  assert.match(sim.spawn('b', 'm1a2', GROUND)!, /does not serve/);
  assert.match(sim.spawn('b', 'tiger1', AIRSPAWN)!, /ground spawn/);
  assert.match(sim.spawn('b', 'p51d', GROUND)!, /airspawn/);
  assert.match(sim.spawn('b', 'b29', { ...AIRSPAWN, nuke: true })!, /unlocks at 10/);
  p.sp = 10;
  assert.match(sim.spawn('b', 'tiger1', GROUND)!, /Not enough spawn points/);
  p.sp = 450;
  assert.match(sim.spawn('b', 't34_85', { point: 7 })!, /ground spawn/);
  assert.equal(sim.spawn('b', 't34_85', GROUND), null);
  assert.equal(p.sp, 450 - getDef('t34_85').cost);
  assert.match(sim.spawn('b', 't34_85', GROUND)!, /already in the field/);
  sim.act('b', { type: 'bail' });
  assert.match(sim.spawn('b', 't34_85', GROUND)!, /Redeploying in 5 s/);
  assert.ok(spawnCost(getDef('p51d'), { point: 'runway', stores: 'guns' }, p) < getDef('p51d').cost);
});

test('twenty vehicles fan out from one spawn point without touching', () => {
  const { sim, map } = make('ww2');
  map.add('house', 10, 1300, [6, 4, 6], 5);
  for (let i = 0; i < 20; i++) {
    sim.addPlayer(`p${i}`, `P${i}`, true, 'blue');
    assert.equal(sim.spawn(`p${i}`, 't34_85', GROUND), null);
  }
  const vs = [...sim.world.vehicles.values()];
  for (const a of vs) {
    assert.ok(Math.hypot(a.pos.x - 10, a.pos.z - 1300) > 9, 'clear of the house');
    for (const b of vs) if (a !== b) assert.ok(a.pos.distanceTo(b.pos) > 6.5);
  }
});

test('a broke player can always field the cheapest tank within 20 s of dying', () => {
  for (const era of ['ww2', 'modern'] as const) {
    const { sim } = duel(era), p = sim.world.players.get('b')!, id = GROUND_IDS[era].find((g) => getDef(g).cost === cheapestGround(sim.world, 'blue'))!;
    for (let life = 0; life < 4; life++) {
      const v = field(sim, 'b', id, 0, 1300, 0);
      p.sp = 0;
      sim.destroy(v.id, 'crew');
      const died = sim.world.time;
      run(sim, 25, () => sim.spawn('b', id, GROUND) === null);
      assert.ok(vehicleOf(sim, 'b').alive && sim.world.time - died <= 20, `${era} waited ${sim.world.time - died}`);
      sim.act('b', { type: 'bail' });
    }
  }
});

test('reload takes reloadS and switching ammo keeps the chambered round', () => {
  const { sim } = duel('ww2'), v = field(sim, 'b', 'tiger1', 0, 800, 0), w = getDef('tiger1').weapons[0], st = v.weapons[0];
  sim.act('b', { type: 'selectAmmo', weapon: 0, ammo: 1 });
  assert.deepEqual([st.loaded, st.next], [0, 1]);
  const full = total(st.ammo), at: number[] = [], shells: string[] = [];
  inputOf(sim, 'b').fire = true;
  run(sim, w.reloadS * 3 + 1, (t, last) => { for (const e of of(last, 'shot')) { at.push(t); shells.push(e.shell.id); } });
  assert.deepEqual(shells, [0, 1, 1, 1].map((k) => w.ammo[k]!.shell.id));
  for (let i = 1; i < at.length; i++) assert.ok(Math.abs(at[i]! - at[i - 1]! - w.reloadS) < 0.05, `gap ${at[i]! - at[i - 1]!}`);
  assert.equal(total(st.ammo), full - 4);
});

test('swapping a round that is still being loaded restarts the reload', () => {
  const { sim } = duel('ww2'), v = field(sim, 'b', 'tiger1', 0, 800, 0), st = v.weapons[0], full = getDef('tiger1').weapons[0].reloadS;
  inputOf(sim, 'b').fire = true;
  run(sim, TICK * 2);
  inputOf(sim, 'b').fire = false;
  run(sim, full * 0.6);
  assert.ok(st.reload < full * 0.5 && st.loaded === 0);
  sim.act('b', { type: 'selectAmmo', weapon: 0, ammo: 1 });
  assert.deepEqual([st.loaded, st.reload], [1, full]);
});

test('any ammunition mix up to the room in the vehicle, scarce rounds capped', () => {
  const { sim } = duel('ww2'), p = sim.world.players.get('b')!, say = (ammo: number[], id: 'tiger1' | 'sherman76' = 'tiger1') => spawnError(sim.world, sim.map, 'b', id, { point: 1, ammo });
  const def = getDef('tiger1'), counts = def.weapons[0].ammo.map((a) => a.count), room = roomFor(def);
  assert.equal(room, total(counts));
  for (const ok of [[room, 0, 0, 0], [0, room, 0, 0], [0, 0, counts[2], 0], [1, 0, 0, 0], [room - 6, 0, 6, 0], counts]) assert.equal(say(ok), null, String(ok));
  assert.match(say([room, 1, 0, 0])!, /Too much ammunition: 93 rounds, room for 92/);
  assert.match(say([0, 0, counts[2] + 1, 0])!, /Only 6 rounds of .*40/);
  assert.match(say([0, 0, 0, 0])!, /at least one/);
  for (const bad of [[1, 1], [1.5, 0, 0, 0], [-1, 5, 0, 0], [NaN, 1, 0, 0]]) assert.match(say(bad)!, /again/);
  assert.equal(sim.spawn('b', 'tiger1', { point: 1, ammo: [0, 3, 6, 0] }), null);
  const st = vehicleOf(sim, 'b').weapons[0];
  assert.deepEqual([st.ammo, st.loaded, st.next], [[0, 3, 6, 0], 1, 1]);
  assert.equal(p.sp, SP.start - def.cost);
});

test('an own site brings back the chosen mix, not the usual one', () => {
  const { sim } = duel('ww2'), p = sim.world.players.get('b')!, z = sim.world.zones[0];
  assert.equal(sim.spawn('b', 'tiger1', { point: 1, ammo: [40, 0, 6, 0] }), null);
  const v = vehicleOf(sim, 'b'), st = v.weapons[0];
  v.pos.set(z.x, 0, z.z);
  z.owner = p.team;
  z.control = 1;
  st.ammo = [2, 0, 0, 0];
  run(sim, 34);
  assert.deepEqual(st.ammo, [40, 0, 6, 0]);
});

test('starting points and waiting buy tanks only', () => {
  for (const era of ['ww2', 'modern'] as const) {
    const dearest = Math.max(...GROUND_IDS[era].map((id) => getDef(id).cost)), fresh = { sorties: 0 };
    const cheapest = Math.min(...AIR_IDS[era].map((id) => spawnCost(getDef(id), { point: 'runway', stores: 'guns' }, fresh)));
    assert.ok(SP.start >= dearest && SP.idleCap >= dearest, `${era} start ${SP.start} pays the dearest tank ${dearest}`);
    assert.ok(cheapest > Math.max(SP.start, SP.idleCap) + 100, `${era} cheapest aircraft ${cheapest}`);
    const { sim } = make(era, { durationS: 4000 }), p = sim.addPlayer('b', 'Blue', false, 'blue');
    run(sim, 1500);
    assert.equal(p.sp, SP.start);
    p.sp = 0;
    run(sim, 1500);
    assert.equal(Math.round(p.sp), SP.idleCap);
  }
});

test('a fighter costs about two good kills, or a site and a kill; a bomber much more', () => {
  for (const [era, tank, mate, fighter, bomber] of [['ww2', 't34_85', 'panther_g', 'p51d', 'b29'], ['modern', 't90m', 'm1a2', 'f16c', 'b2']] as const) {
    const earn = (kills: number, sites: number) => {
      const { sim } = duel(era), p = sim.world.players.get('b')!, own = sim.spawn('b', tank, GROUND);
      assert.equal(own, null);
      for (let k = 0; k < kills; k++) { const foe = field(sim, 'r', mate, 700, 900, 0); sim.destroy(foe.id, 'crew', 'b'); }
      for (let k = 0; k < sites; k++) {
        const z = sim.world.zones[k];
        vehicleOf(sim, 'b').pos.set(z.x, 0, z.z);
        z.owner = 'red';
        z.control = -1;
        run(sim, 31);
        assert.equal(z.owner, 'blue');
      }
      return p.sp;
    };
    const guns = spawnCost(getDef(fighter), { point: 'runway', stores: 'guns' }, { sorties: 0 }), big = spawnCost(getDef(bomber), { point: 'runway' }, { sorties: 0 });
    const [one, two, both, four] = [earn(1, 0), earn(2, 0), earn(1, 1), earn(4, 0)];
    assert.ok(one < guns && four > guns && four < big, `${era}: 1 kill ${one}, 4 kills ${four}, fighter ${guns}, bomber ${big}`);
    assert.ok(two > guns * 0.8 && both > guns * 0.8, `${era}: 2 kills ${two}, site and kill ${both}, fighter ${guns}`);
  }
});

test('bombs cost extra and every further sortie costs more', () => {
  const { sim } = duel('ww2'), p = sim.world.players.get('b')!, def = getDef('p51d') as AirDef;
  const price = (stores: 'guns' | 'full', sorties = 0) => spawnCost(def, { point: 'air', stores }, { sorties });
  assert.equal(price('full') - price('guns'), def.storesCost);
  assert.ok(price('guns', 1) > price('guns') * 1.2 && price('guns', 2) > price('guns', 1));
  p.sp = 3000;
  assert.equal(sim.spawn('b', 'p51d', { point: 'air', stores: 'guns' }), null);
  assert.equal(p.sp, 3000 - price('guns'));
  const v = vehicleOf(sim, 'b');
  assert.deepEqual(def.weapons.map((w, i) => [w.kind, total(v.weapons[i].ammo) > 0]), [['mg', true], ['bombs', false], ['rockets', false]]);
  sim.act('b', { type: 'bail' });
  p.respawnAt = 0;
  assert.equal(p.sorties, 1);
  p.sp = price('guns');
  assert.match(sim.spawn('b', 'p51d', { point: 'air', stores: 'guns' })!, /Not enough spawn points/);
  p.sp = 3000;
  assert.match(sim.spawn('b', 'b29', { point: 'air', stores: 'guns' })!, /without its bombs/);
});

test('a light mix leaves whole racks empty, whatever it is made of', () => {
  const { sim } = duel('ww2'), def = getDef('t34_85'), p = sim.world.players.get('b')!;
  const racks = (ammo?: number[]) => {
    p.respawnAt = 0;
    p.sp = 450;
    assert.equal(sim.spawn('b', 't34_85', { point: 1, ammo }), null);
    const v = vehicleOf(sim, 'b'), held = def.modules.flatMap((m, i) => (m.type === 'ammo' ? [rackRounds(v, def, i)] : []));
    sim.act('b', { type: 'bail' });
    return held;
  };
  const full = racks(), light = racks([0, 15, 0]);
  assert.deepEqual(racks([roomFor(def), 0, 0]), full);
  assert.deepEqual(racks([15, 0, 0]), light);
  assert.ok(full.every((n) => n > 0));
  assert.ok(light.some((n) => n <= 0) && total(light) < total(full) * 0.4);
});

test('autocannons keep their rate of fire and stop to change magazines', () => {
  const { sim } = duel('modern'), v = field(sim, 'b', 'bmp2m', 0, 800, 0), w = getDef('bmp2m').weapons[0];
  const full = total(v.weapons[0].ammo), spent = () => full - total(v.weapons[0].ammo);
  inputOf(sim, 'b').fire = true;
  run(sim, 3);
  assert.ok(Math.abs(spent() - (3 * w.rpm!) / 60) <= 2, `${spent()} rounds in 3 s`);
  run(sim, (w.magazine! / w.rpm!) * 60 - 3 + 0.3);
  assert.equal(spent(), w.magazine!);
  run(sim, w.reloadS * 0.8);
  assert.equal(spent(), w.magazine!);
  run(sim, w.reloadS * 0.3);
  assert.ok(spent() > w.magazine!);
});

test('swapping belts and back does not fill the magazine', () => {
  const { sim } = duel('modern'), v = field(sim, 'b', 'bmp2m', 0, 800, 0), w = getDef('bmp2m').weapons[0], input = inputOf(sim, 'b');
  input.fire = true;
  run(sim, 6);
  input.fire = false;
  const left = v.weapons[0].magazine;
  assert.ok(left > 0 && left < w.magazine! - 20);
  for (const ammo of [1, 0]) {
    sim.act('b', { type: 'selectAmmo', weapon: 0, ammo });
    run(sim, w.reloadS + 1);
  }
  assert.ok(v.weapons[0].magazine <= left, `${v.weapons[0].magazine} rounds after ${left}`);
});

test('released stores are known to be gone, muzzle by muzzle', () => {
  const { sim } = duel('ww2'), plane = field(sim, 'b', 'p51d', 0, 0, 0, 900), def = getDef('p51d'), i = def.weapons.findIndex((w) => w.kind === 'bombs' || w.kind === 'rockets');
  const w = def.weapons[i], st = plane.weapons[i], count = () => hung(w, st).filter(Boolean).length;
  assert.equal(count(), w.muzzles.length);
  sim.act('b', { type: 'selectWeapon', weapon: i });
  inputOf(sim, 'b').fireSecondary = true;
  run(sim, 8, () => { plane.pos.y = 900; return total(st.ammo) < w.muzzles.length; });
  assert.equal(count(), total(st.ammo));
  assert.ok(count() < w.muzzles.length);
});

test('a hit on a protected vehicle says so', () => {
  const { sim } = duel('ww2'), a = field(sim, 'b', 'tiger1', 0, 0, 0), t = field(sim, 'r', 'm18', 0, 100, Math.PI / 2);
  t.invulnerableUntil = 99;
  launch(core(sim), { shell: getDef('tiger1').weapons[0].ammo[0].shell, by: { playerId: 'b', vehicleId: a.id, name: 'Blue', team: 'blue', defId: a.defId, weapon: 'x' }, pos: new Vector3(0, 1, 10), vel: new Vector3(0, 0, 770), advance: 0 });
  const hit = of(run(sim, 0.4), 'hit')[0].report;
  assert.equal(hit.spawnProtected, true);
  assert.ok(t.alive && hit.outcome !== 'pen' && hit.outcome !== 'kill');
});

test('enemies beside a spawn point do not close it, and cannot hurt who arrives there', () => {
  const { sim, map } = duel('ww2'), s = map.spawns.blue.ground[1], foe = field(sim, 'r', 'tiger1', s.x, s.z - 60, 0);
  assert.equal(sim.spawn('b', 't34_85', GROUND), null);
  const v = vehicleOf(sim, 'b');
  assert.ok(v.pos.distanceTo(foe.pos) < 120);
  launch(core(sim), { shell: getDef('tiger1').weapons[0].ammo[0].shell, by: { playerId: 'r', vehicleId: foe.id, name: 'Red', team: 'red', defId: foe.defId, weapon: 'x' }, pos: v.pos.clone().add(new Vector3(0, 1, -20)), vel: new Vector3(0, 0, 770), advance: 0 });
  assert.equal(of(run(sim, 0.3), 'hit')[0].report.spawnProtected, true);
  assert.ok(v.alive && v.modules.every((m) => m.hp === m.max));
});

test('the machine gun meets the lamp post in the sight, not the wall behind it', () => {
  for (const def of ['t34_85', 'm1a2'] as const) {
    const { sim, map } = duel(getDef(def).era), v = field(sim, 'b', def, 0, 0, 0), lamp = map.add('lamp', 0, 25, [0.1, 2.5, 0.1], 0.3, 7), at = new Vector3(0, 2.2, 25);
    lamp.solid = false;
    map.add('wall', 0, 400, [40, 20, 0.5], Infinity);
    run(sim, 1.5, () => { aimAt(sim, v, at); });
    inputOf(sim, 'b').fireSecondary = true;
    run(sim, 0.5, () => { aimAt(sim, v, at); });
    assert.ok(sim.world.destroyed.has(lamp.id), def);
  }
});

test('spawn protection holds until the first shot', () => {
  const { sim } = duel('ww2');
  assert.equal(sim.spawn('b', 't34_85', GROUND), null);
  const v = vehicleOf(sim, 'b');
  assert.equal(v.invulnerableUntil, 10);
  inputOf(sim, 'b').fire = true;
  run(sim, 0.1);
  assert.ok(v.invulnerableUntil <= sim.world.time);
});

test('a kill is reported, credited, paid for and costs tickets', () => {
  const { sim } = duel('ww2'), a = field(sim, 'b', 'panther_g', 0, 300, Math.PI), b = field(sim, 'r', 't34_85', 0, 0, Math.PI / 2);
  const p = sim.world.players.get('b')!, tickets = sim.world.tickets.red, sp = p.sp;
  inputOf(sim, 'b').fire = true;
  const ev = run(sim, 60, () => { aimAt(sim, a, new Vector3(0, 1.1, 0), 0.002); return !b.alive; });
  assert.ok(of(ev, 'hit').length > 0 && of(ev, 'armorHit').length > 0);
  const kill = of(ev, 'kill')[0];
  assert.deepEqual([kill.killerName, kill.victimName, p.kills], ['Blue', 'Red', 1]);
  assert.ok(sim.world.tickets.red < tickets && p.sp > sp + 80);
  assert.ok(of(ev, 'reward').some((r) => r.to === 'b' && r.label === 'Target destroyed'));
});

test('bailing out credits the last damager within 30 s, with an assist for the other', () => {
  const { sim } = make('ww2');
  for (const [id, team] of [['b', 'blue'], ['b2', 'blue'], ['r', 'red']] as const) sim.addPlayer(id, id, false, team);
  field(sim, 'b', 'tiger1', 400, 600, 0);
  field(sim, 'b2', 'tiger1', 430, 600, 0);
  const hurt = (id: string, amount: number) => {
    const rt = core(sim).vehs.get(vehicleOf(sim, 'r').id)!, v = vehicleOf(sim, id);
    const e = { by: { playerId: id, vehicleId: v.id, name: id, team: v.team, defId: v.defId, weapon: 'x' }, amount, at: sim.world.time };
    rt.damage.set(id, e);
    rt.lastHitBy = e;
  };
  field(sim, 'r', 't34_85', 0, 600, 0);
  hurt('b', 0.6);
  run(sim, 2);
  hurt('b2', 0.4);
  sim.act('r', { type: 'bail' });
  let k = of(sim.drainEvents(), 'kill')[0];
  assert.deepEqual([k.killerName, k.assist, k.cause], ['b2', 'b', 'bailout']);
  assert.equal(sim.world.players.get('b')!.assists, 1);
  field(sim, 'r', 't34_85', 0, 600, 0);
  hurt('b', 0.6);
  run(sim, 31);
  sim.act('r', { type: 'bail' });
  k = of(sim.drainEvents(), 'kill')[0];
  assert.deepEqual([k.killerName, k.assist], [null, null]);
});

test('missiles go where the gunner looks, and nowhere once the launcher or its sight line is gone', () => {
  const shoot = (mode: 'track' | 'away' | 'dead' | 'smoke') => {
    const { sim } = duel('modern'), a = field(sim, 'b', 'bmp2m', 0, 0, 0), b = field(sim, 'r', 't90m', 60, 1200, Math.PI / 2);
    sim.act('b', { type: 'selectWeapon', weapon: getDef('bmp2m').weapons.findIndex((w) => w.kind === 'atgm') });
    const target = new Vector3(60, 1.1, 1200), wrong = new Vector3(-60, 3, 1200);
    run(sim, 4, () => aimAt(sim, a, wrong));
    let miss = Infinity, hit = false;
    run(sim, 14, (t, last) => {
      inputOf(sim, 'b').fire = t < 0.2;
      if (of(last, 'hit').some((e) => e.report.victimId === b.id && e.report.shellType === 'ATGM')) hit = true;
      if (a.alive) aimAt(sim, a, mode === 'away' || t < 1 ? wrong : target);
      if (t > 1 && mode === 'dead') sim.destroy(a.id, 'crew');
      if (t > 1 && mode === 'smoke' && !sim.world.smokes.length) sim.world.smokes.push({ id: 9e6, pos: new Vector3(-1, 3, 30), radius: 12, bornAt: sim.world.time - 3, lifeS: 60 });
      for (const s of sim.world.shells.values()) miss = Math.min(miss, s.pos.distanceTo(target));
      return hit;
    });
    return { hit, miss };
  };
  assert.equal(shoot('track').hit, true);
  for (const mode of ['away', 'dead', 'smoke'] as const) {
    const r = shoot(mode);
    assert.equal(r.hit, false, mode);
    assert.ok(r.miss > 25 && r.miss < 1000, `${mode} passed ${r.miss.toFixed(1)} m away`);
  }
});

const chase = (ridge?: Range['ridge']) => {
  const { sim, map } = duel('modern');
  map.ridge = ridge ?? null;
  return { sim, map, f: field(sim, 'b', 'f16c', 0, 0, 0, 1500), t: field(sim, 'r', 'su25', 0, 1500, 0, 1500) };
};

test('a heat seeker needs a lock before it leaves the rail, then reaches a target flying straight', () => {
  const { sim, f, t } = chase();
  const press = () => {
    inputOf(sim, 'b').fireSecondary = true;
    const ev = run(sim, 0.1);
    inputOf(sim, 'b').fireSecondary = false;
    return [...ev, ...run(sim, 0.05)];
  };
  sim.act('b', { type: 'selectWeapon', weapon: getDef('f16c').weapons.findIndex((w) => w.kind === 'aam') });
  const blind = press();
  assert.equal(of(blind, 'shot').length, 0);
  assert.ok(of(blind, 'notice').some((e) => e.to === 'b' && e.text === 'No lock'));
  sim.act('b', { type: 'lock' });
  assert.equal(f.lock!.targetId, t.id);
  assert.equal(of(press(), 'shot').length, 0, 'half a lock is not enough');
  run(sim, 2);
  assert.equal(f.lock!.progress, 1);
  assert.equal(of(press(), 'shot').length, 1);
  assert.equal([...sim.world.shells.values()][0].targetId, t.id);
  const ev = run(sim, 16, () => !t.alive);
  assert.ok(of(ev, 'hit').some((e) => e.report.victimId === t.id));
});

test('locks break behind terrain and outside the cone', () => {
  const { sim, f, t, map } = chase();
  sim.act('b', { type: 'lock' });
  run(sim, 1.6);
  assert.equal(f.lock!.progress, 1);
  map.ridge = { z: (f.pos.z + t.pos.z) / 2, h: 4000 };
  run(sim, 1);
  assert.equal(f.lock, null);
  map.ridge = null;
  sim.act('b', { type: 'lock' });
  run(sim, 1);
  assert.ok(f.lock);
  t.pos.set(4000, 1500, f.pos.z);
  run(sim, 1);
  assert.equal(f.lock, null);
  const hidden = chase({ z: 700, h: 3000 });
  hidden.sim.act('b', { type: 'lock' });
  assert.equal(hidden.f.lock, null);
});

test('flares pull missiles off, less so with the burner lit, from astern or too early', () => {
  const { sim, f, t } = chase(), shell = getDef('f16c').weapons.find((w) => w.kind === 'aam')!.ammo[0].shell;
  const missile = { pos: new Vector3(0, 1500, -900), vel: new Vector3(0, 0, 700) };
  f.pos.set(4000, 1500, 0);
  t.pos.set(0, 1500, 0);
  t.quat.identity();
  t.vel.set(0, 0, 200);
  const cold = decoyChance(shell, missile, t);
  t.afterburner = true;
  assert.ok(decoyChance(shell, missile, t) < cold * 0.6);
  t.afterburner = false;
  assert.ok(decoyChance(shell, { ...missile, pos: new Vector3(0, 1500, -6500) }, t) < cold * 0.5);
  assert.ok(decoyChance(shell, { pos: new Vector3(0, 1500, 900), vel: new Vector3(0, 0, -700) }, t) > cold);

  t.flares = 200;
  let fooled = 0;
  for (let i = 0; i < 60; i++) {
    const m = launch(core(sim), { shell, by: { playerId: 'b', vehicleId: f.id, name: 'Blue', team: 'blue', defId: 'f16c', weapon: 'x' }, pos: missile.pos, vel: missile.vel, advance: 0, targetId: t.id });
    run(sim, 0.3);
    t.pos.set(0, 1500, 0);
    m.s.pos.copy(missile.pos);
    m.s.vel.copy(missile.vel);
    sim.act('r', { type: 'flares' });
    if (m.s.targetId === null) fooled++;
    core(sim).shells.clear();
    sim.world.shells.clear();
  }
  assert.equal(t.flares, 80);
  assert.ok(fooled > 15 && fooled < 45, `${fooled} of 60 decoyed`);
});

test('the strike unlocks at exactly ten kills, needs the right aircraft and ends the battle', () => {
  const { sim } = duel('ww2'), p = sim.world.players.get('b')!;
  field(sim, 'b', 'tiger1', 800, 900, 0);
  for (let i = 1; i <= NUKE_KILLS; i++) {
    assert.equal(p.nukeReady, false);
    sim.destroy(field(sim, 'r', 't34_85', 0, 0, 0).id, 'crew', 'b');
    assert.equal(p.kills, i);
  }
  assert.equal(p.nukeReady, true);
  assert.equal(of(sim.drainEvents(), 'nuke').filter((e) => e.stage === 'ready').length, 1);
  sim.act('b', { type: 'bail' });
  run(sim, 5.1);
  assert.match(sim.spawn('b', 'p51d', { ...AIRSPAWN, nuke: true })!, /carries the strike/);
  p.sp = 0;
  assert.equal(sim.spawn('b', nukeCarrier(sim.world, 'blue'), { ...AIRSPAWN, nuke: true }), null);
  const v = vehicleOf(sim, 'b');
  assert.ok(of(sim.drainEvents(), 'nuke').some((e) => e.stage === 'inbound' && e.vehicleId === v.id));
  sim.destroy(field(sim, 'r', 't34_85', 0, 0, 0).id, 'crew', 'b');
  assert.equal(p.nukeReady, false, 'only once per battle');

  const release = () => {
    inputOf(sim, 'b').fireSecondary = true;
    const ev = run(sim, 0.1);
    inputOf(sim, 'b').fireSecondary = false;
    return [...ev, ...run(sim, 0.1)];
  };
  inputOf(sim, 'b').aim.set(0, 0, -1);
  assert.ok(of(release(), 'notice').some((e) => /battle area/.test(e.text)));
  assert.equal(sim.world.shells.size, 0);
  v.pos.set(0, 1500, 200);
  const doomed = field(sim, 'r', 't34_85', 900, -900, 0);
  assert.ok(of(release(), 'nuke').some((e) => e.stage === 'released'));
  const t0 = sim.world.time, ev = run(sim, 45, () => sim.world.phase === 'ended'), fell = sim.world.time - t0;
  assert.ok(fell > 18 && fell < 32, `fell for ${fell.toFixed(1)} s`);
  assert.ok(of(ev, 'nuke').some((e) => e.stage === 'detonated'));
  assert.deepEqual([doomed.alive, doomed.deathCause, v.alive], [false, 'nuke', true]);
  assert.deepEqual([sim.world.winner, sim.world.endReason], ['blue', 'nuke']);
});

test('a bomb already falling lands before tickets or time can end the battle', () => {
  for (const last of ['tickets', 'time'] as const) {
    const { sim } = duel('ww2'), w = sim.world;
    w.players.get('b')!.nukeReady = true;
    assert.equal(sim.spawn('b', nukeCarrier(sim.world, 'blue'), { ...AIRSPAWN, nuke: true }), null);
    vehicleOf(sim, 'b').pos.set(0, 1500, 200);
    inputOf(sim, 'b').fireSecondary = true;
    run(sim, 0.1);
    inputOf(sim, 'b').fireSecondary = false;
    if (last === 'tickets') w.tickets.blue = 0; else w.clock = 0.5;
    run(sim, 5);
    assert.equal(w.phase, 'battle');
    run(sim, 40, () => w.phase === 'ended');
    assert.deepEqual([w.winner, w.endReason], ['blue', 'nuke'], last);
  }
});

test('shooting the carrier down loses the strike', () => {
  const { sim } = duel('modern');
  sim.world.players.get('b')!.nukeReady = true;
  assert.equal(sim.spawn('b', 'b2', { ...AIRSPAWN, nuke: true }), null);
  sim.destroy(vehicleOf(sim, 'b').id, 'breakup');
  assert.ok(of(sim.drainEvents(), 'notice').some((e) => e.to === null && /brought down/.test(e.text)));
  run(sim, 6);
  assert.equal(sim.world.phase, 'battle');
  assert.match(sim.spawn('b', 'b2', { ...AIRSPAWN, nuke: true })!, /already been used/);
});

test('sites take 15 s, are blocked by the enemy, go faster in numbers and bleed tickets', () => {
  const { sim } = make('ww2'), w = sim.world, z = w.zones[1];
  for (let i = 0; i < 5; i++) sim.addPlayer(`b${i}`, `B${i}`, false, 'blue');
  sim.addPlayer('r', 'R', false, 'red');
  field(sim, 'b0', 't34_85', 5, 5, 0);
  const took = run(sim, 20, () => z.owner === 'blue');
  assert.ok(Math.abs(w.time - 15) < 0.2, `took ${w.time}`);
  assert.deepEqual([of(took, 'zone')[0].state, of(took, 'zone')[0].by, w.players.get('b0')!.captures], ['captured', ['B0'], 1]);
  const { red, blue } = w.tickets;
  run(sim, 20);
  assert.ok(w.tickets.red < red - 5 && w.tickets.blue === blue);
  const foe = field(sim, 'r', 't34_85', -20, 0, 0);
  run(sim, 5);
  assert.equal(z.control, 1);
  sim.act('b0', { type: 'bail' });
  assert.deepEqual(of(run(sim, 40, () => z.owner === 'red'), 'zone').map((e) => e.state), ['neutralized', 'captured']);
  sim.destroy(foe.id, 'crew');
  const a = w.zones[0], t0 = w.time;
  for (let i = 1; i < 5; i++) field(sim, `b${i}`, 't34_85', -600 + i * 9, 0, 0);
  run(sim, 20, () => a.owner === 'blue');
  assert.ok(Math.abs(w.time - t0 - 7.5) < 0.2, `four tanks took ${w.time - t0}`);
});

test('leaving the battle area is fatal after ten seconds, coming back is not', () => {
  const { sim } = duel('ww2'), tank = field(sim, 'b', 't34_85', 1950, 0, 0), plane = field(sim, 'r', 'p51d', 8100, -500, 0, 1500);
  const ev = run(sim, 9);
  for (const id of ['b', 'r']) assert.ok(of(ev, 'notice').some((e) => e.to === id && /battle area/.test(e.text)));
  assert.ok(tank.alive && plane.alive);
  tank.pos.x = 1800;
  const kill = of(run(sim, 1.2), 'kill')[0];
  assert.ok(tank.alive && !plane.alive);
  assert.deepEqual([kill.leftArea, kill.weapon], [true, 'Left the battle area']);
});

test('wrecks are capped and cleaned up; aircraft fall and explode', () => {
  const { sim } = make('ww2', { tickets: 1e6 });
  for (let i = 0; i < 40; i++) {
    sim.addPlayer(`p${i}`, `P${i}`, true, i % 2 ? 'red' : 'blue');
    sim.destroy(field(sim, `p${i}`, 't34_85', -500 + (i % 10) * 20, -100 + Math.floor(i / 10) * 20, 0).id, 'crew');
  }
  assert.equal([...sim.world.vehicles.values()].filter((v) => !v.alive).length, 24);
  sim.addPlayer('air', 'Air', false, 'blue');
  const plane = field(sim, 'air', 'p51d', 700, 700, 0, 400);
  sim.destroy(plane.id, 'breakup');
  const ev = run(sim, 25, () => !sim.world.vehicles.has(plane.id));
  assert.ok(sim.world.time > 3 && of(ev, 'explosion').some((e) => e.pos[1] < 3));
  assert.equal(sim.world.players.get('air')!.vehicleId, null);
  run(sim, 91);
  assert.equal(sim.world.vehicles.size, 0);
});

test('smoke hides what is behind it and clears', () => {
  const { sim } = duel('ww2'), from = new Vector3(0, 2, 0), to = new Vector3(0, 2, 400);
  field(sim, 'b', 'tiger1', 0, 0, 0);
  assert.equal(smokeBlocks(sim.world, from, to), false);
  sim.act('b', { type: 'smoke' });
  run(sim, 2);
  assert.equal(smokeBlocks(sim.world, from, to), true);
  assert.equal(smokeBlocks(sim.world, from, new Vector3(0, 2, -400)), false);
  run(sim, 26);
  assert.equal(sim.world.smokes.length, 0);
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

test('artillery lands twelve rounds after six seconds, then cools down or costs points', () => {
  const { sim } = duel('ww2'), p = sim.world.players.get('b')!;
  field(sim, 'b', 'tiger1', 0, 900, 0);
  const call = (x: number, z: number) => { sim.act('b', { type: 'artillery', x, z }); return of(sim.drainEvents(), 'artillery').length; };
  p.sp = 100;
  assert.equal(call(5000, 0), 0);
  assert.equal(call(0, 0), 1);
  assert.equal(of(run(sim, 6), 'explosion').length, 0);
  const booms = of(run(sim, 15), 'explosion');
  assert.equal(booms.length, 12);
  assert.ok(booms.every((e) => Math.hypot(e.pos[0], e.pos[2]) < 60));
  assert.equal(sim.world.craters.length, 12);
  p.sp = 100;
  assert.equal(call(0, 0), 0);
  p.sp = 200;
  assert.equal(call(0, 0), 1);
  assert.equal(p.sp, 50);
});

test('artillery spreads wider the farther the target, over exactly the circle that everybody is shown', () => {
  const from = { x: 0, z: 0 }, at = (m: number) => artilleryRadius(from, 0, m);
  assert.deepEqual([0, 300, 1400, 2500, 5000].map(at), [20, 20, 50, 80, 80]);
  for (let m = 0; m < 3000; m += 50) assert.ok(at(m + 50) >= at(m));
  for (const far of [250, 1400, 3000]) {
    const { sim } = duel('ww2'), v = field(sim, 'b', 'tiger1', 300, 1800, 0), z = v.pos.z - far;
    let widest = 0;
    for (let n = 0; n < 6; n++) {
      sim.world.players.get('b')!.artilleryAt = 0;
      const want = artilleryRadius(v.pos, 300, z);
      sim.act('b', { type: 'artillery', x: 300, z });
      const [told] = of(sim.drainEvents(), 'artillery');
      assert.equal(told.r, want);
      const booms = of(run(sim, 20), 'explosion');
      assert.equal(booms.length, ARTY.rounds);
      for (const b of booms) widest = Math.max(widest, Math.hypot(b.pos[0] - 300, b.pos[2] - z) / told.r);
    }
    assert.ok(widest <= 1.03 && widest > 0.85, `${far} m: the farthest shell at ${widest.toFixed(2)} of the circle`);
  }
});

test('artillery costs exactly what it showed before the click, and shows why it will not fire', () => {
  const { sim } = duel('ww2'), w = sim.world, p = w.players.get('b')!, offer = () => artilleryOffer(w, p);
  assert.match(offer().reason!, /No vehicle/);
  field(sim, 'b', 'tiger1', 0, 900, 0);
  for (const sp of [0, 150, 400]) {
    for (const wait of [0, 20, 300]) {
      p.artilleryAt = 0;
      sim.act('b', { type: 'artillery', x: 0, z: 0 });
      run(sim, wait);
      p.sp = sp;
      sim.drainEvents();
      const shown = offer();
      sim.act('b', { type: 'artillery', x: 0, z: 0 });
      const ev = sim.drainEvents(), fired = of(ev, 'artillery').length;
      assert.equal(fired, shown.can ? 1 : 0, `${sp} SP after ${wait} s: ${shown.reason}`);
      assert.equal(sp - p.sp, shown.can ? shown.cost : 0);
      assert.equal(shown.cost > 0, shown.readyInS > 0);
      if (!shown.can) assert.ok(of(ev, 'notice').some((e) => e.text === shown.reason), shown.reason!);
    }
  }
  w.phase = 'ended';
  assert.match(offer().reason!, /over/);
});

test('solid shot goes through a fence, high explosive takes the house down', () => {
  const { sim, map } = duel('ww2'), house = map.add('house', 60, 60, [5, 3, 5], 1.5), ap = getDef('tiger1').weapons[0].ammo[0].shell;
  map.add('fence', 0, 40, [3, 0.7, 0.05], 0.05);
  const v = field(sim, 'b', 'tiger1', 0, 0, 0), t = field(sim, 'r', 't34_85', 0, 100, Math.PI / 2);
  const by = { playerId: 'b', vehicleId: v.id, name: 'Blue', team: 'blue', defId: v.defId, weapon: 'x' } as const;
  launch(core(sim), { shell: ap, by, pos: new Vector3(0, 1, 10), vel: new Vector3(0, 0, 770), advance: 0 });
  const ev = run(sim, 0.4);
  assert.ok(of(ev, 'impact').some((e) => e.surface === 'wood'));
  assert.ok(of(ev, 'hit').some((e) => e.report.victimId === t.id), 'the round carries on into the tank behind the fence');
  launch(core(sim), { shell: { ...ap, id: 'test_he', type: 'HE', tntKg: 6 }, by, pos: new Vector3(60, 2, 10), vel: new Vector3(0, 0, 500), advance: 0 });
  assert.ok(of(run(sim, 0.4), 'prop').some((e) => e.propId === house.id));
});

test('firing through a destroyed barrel hurts the crew instead of the enemy', () => {
  const { sim } = duel('ww2'), v = field(sim, 'b', 'tiger1', 0, 0, 0), crew = () => total(v.crew.map((c) => c.hp)), before = crew();
  v.modules[getDef('tiger1').modules.findIndex((m) => m.type === 'barrel')].hp = 0;
  inputOf(sim, 'b').fire = true;
  const ev = run(sim, 0.3);
  assert.ok(crew() < before);
  assert.equal(of(ev, 'shot').length + sim.world.shells.size, 0);
});

test('a broken track takes 8 to 14 s to repair', () => {
  const { sim } = duel('ww2'), v = field(sim, 'b', 't34_85', 300, 300, 0), k = getDef('t34_85').modules.findIndex((m) => m.type === 'track_l');
  v.modules[k].hp = 0;
  sim.act('b', { type: 'repair' });
  const s = v.repair.total;
  assert.ok(v.repair.kind === 'repair' && s >= 8 && s <= 14.01, `${s} s`);
  run(sim, s - 0.5);
  assert.equal(v.modules[k].hp, 0);
  run(sim, 1);
  assert.ok(v.modules[k].hp > 0);
  assert.equal(v.repair.kind, 'none');
});

test('client poses are accepted when plausible and refused when not', () => {
  const { sim } = duel('ww2', { externalMovement: true }), v = field(sim, 'b', 't34_85', 0, 300, 0);
  run(sim, 0.5);
  const at = { pos: v.pos.clone(), quat: v.quat.clone(), vel: new Vector3(0, 0, 10) };
  for (let i = 0; i < 60; i++) {
    at.pos.z += 10 * TICK;
    assert.equal(sim.applyPose('b', at), true);
    run(sim, TICK);
  }
  assert.ok(Math.abs(v.pos.z - at.pos.z) < 1e-6, 'the server does not move it as well');
  assert.equal(sim.applyPose('b', { ...at, pos: at.pos.clone().setX(200) }), false);
  assert.equal(sim.applyPose('b', { ...at, vel: new Vector3(0, 0, 90) }), false);
  assert.equal(sim.applyPose('b', { ...at, pos: new Vector3(NaN, 0, 0) }), false);
  assert.equal(sim.applyPose('b', { ...at, pos: at.pos.clone().setY(60) }), false);
  const p = v.pos.clone(), from = p.z;
  for (let i = 0; i < 300; i++) {
    p.z += 1;
    if (!sim.applyPose('b', { ...at, pos: p.clone() })) p.copy(v.pos);
    run(sim, TICK);
  }
  assert.ok(v.pos.z - from < 5 * 30, `speed hack gained ${v.pos.z - from} m in 5 s`);
});

test('a claimed crash has to look like one, but a client that insists is let go', () => {
  const { sim, map } = duel('ww2', { externalMovement: true }), tank = field(sim, 'b', 't34_85', 0, 300, 0), plane = field(sim, 'r', 'p51d', 0, 0, 0, 900);
  const report = (id: string, v: VehicleState, fate: 'crash' | 'breakup' | 'drowned') => sim.applyPose(id, { pos: v.pos.clone(), quat: v.quat.clone(), vel: v.vel.clone(), fate });
  assert.equal(report('b', tank, 'drowned'), false, 'dry land');
  assert.equal(report('b', tank, 'crash'), false);
  assert.equal(report('r', plane, 'crash'), false, '900 m up');
  assert.equal(report('r', plane, 'breakup'), false, 'slow and level');
  assert.ok(tank.alive && plane.alive);
  assert.equal(report('r', plane, 'crash'), false);
  assert.equal(report('r', plane, 'crash'), true, 'fourth time within seconds');
  assert.equal(plane.deathCause, 'crash');
  (map as { waterLevel: number }).waterLevel = 3;
  assert.equal(report('b', tank, 'drowned'), true);
  assert.equal(tank.deathCause, 'drowned');
  sim.world.players.get('r')!.respawnAt = 0;
  const low = field(sim, 'r', 'p51d', 0, 0, 0, 6);
  assert.equal(report('r', low, 'crash'), true, 'at once near the ground');
});

test('a stalled but honest client is not put back, and stalling is no speed hack', () => {
  const play = (speed: number, stall: number): { refused: number; gained: number } => {
    const { sim } = duel('ww2', { externalMovement: true }), v = field(sim, 'b', 'm18', 0, -900, 0), p = v.pos.clone(), held: Vector3[] = [], from = p.z;
    let refused = 0;
    run(sim, 12, (t) => {
      p.z += speed * TICK;
      held.push(p.clone());
      if (t % 3 < stall) return;
      for (const pos of held.splice(0)) if (!sim.applyPose('b', { pos, quat: v.quat.clone(), vel: new Vector3(0, 0, Math.min(speed, 20)) })) { refused++; p.copy(v.pos); held.length = 0; break; }
    });
    return { refused, gained: v.pos.z - from };
  };
  assert.deepEqual(play(18, 0).refused + play(18, 1.5).refused, 0);
  const top = (getDef('m18') as GroundDef).topKmh / 3.6, cheat = play(80, 1.5);
  assert.ok(cheat.refused > 0 && cheat.gained < 12 * top * 2.4, `gained ${cheat.gained.toFixed(0)} m in 12 s`);
});

test('online tanks hurt each other when they ram, not when they touch', () => {
  const meet = (speed: number) => {
    const { sim } = duel('ww2', { externalMovement: true }), a = field(sim, 'b', 'tiger1', 0, 0, 0), b = field(sim, 'r', 't34_85', 0, 22, Math.PI);
    const gap = (getDef('tiger1').dims[2] + getDef('t34_85').dims[2]) / 2 + 0.2, hp = (v: VehicleState) => total(v.modules.map((m) => m.hp)) + total(v.crew.map((c) => c.hp)), before = hp(b);
    let bounced = false;
    const seen = run(sim, 6, () => {
      const room = b.pos.z - a.pos.z - gap;
      bounced ||= room < speed * TICK;
      const vel = new Vector3(0, 0, bounced ? -0.5 : speed);
      sim.applyPose('b', { pos: a.pos.clone().addScaledVector(vel, bounced ? 0 : TICK), quat: a.quat.clone(), vel, grounded: true });
      sim.applyPose('r', { pos: b.pos.clone(), quat: b.quat.clone(), vel: new Vector3(), grounded: true });
    });
    assert.ok(bounced);
    return { track: before - hp(b), seen };
  };
  assert.ok(meet(10).track > 1, 'a Tiger at 36 km/h');
  assert.equal(meet(3).track, 0);
});

test('an aircraft inside a hangar crashed, whatever its client says', () => {
  const { sim, map } = duel('ww2', { externalMovement: true }), plane = field(sim, 'b', 'p51d', 0, 0, 0, 5);
  map.add('house', 0, 40, [12, 8, 12], 50);
  run(sim, 2, () => { if (plane.alive) sim.applyPose('b', { pos: plane.pos.clone().add(new Vector3(0, 0, 100 * TICK)), quat: plane.quat.clone(), vel: new Vector3(0, 0, 100) }); });
  assert.equal(plane.deathCause, 'crash');
});

test('lag compensation tests shells against where the shooter saw the target', () => {
  const hits = (ping: number) => {
    const { sim } = duel('ww2', { externalMovement: true }), a = field(sim, 'b', 'tiger1', 0, 0, 0), b = field(sim, 'r', 't34_85', -40, 60, Math.PI / 2);
    sim.setPing('b', ping);
    b.vel.set(14, 0, 0);
    const at = { pos: b.pos.clone(), quat: b.quat.clone(), vel: b.vel.clone() }, by = { playerId: 'b', vehicleId: a.id, name: 'Blue', team: 'blue', defId: a.defId, weapon: 'x' } as const;
    let fired = false;
    const ev = run(sim, 4, () => {
      at.pos.x += 14 * TICK;
      sim.applyPose('r', at);
      if (fired || b.pos.x < 4.6) return;
      fired = true;
      launch(core(sim), { shell: getDef('tiger1').weapons[0].ammo[0].shell, by, pos: new Vector3(0, 1, 2), vel: new Vector3(0, 0, 770), advance: 0, rewind: ping / 1000 });
    });
    assert.ok(fired);
    return of(ev, 'hit').length;
  };
  assert.equal(hits(0), 0, 'the hull has already gone past');
  assert.ok(hits(300) > 0, 'but 300 ms ago it was in the way');
});

test('a fast aircraft whose poses come every other tick has no gaps', () => {
  let struck = 0;
  for (let k = 0; k < 24; k++) {
    const { sim } = duel('ww2', { externalMovement: true }), a = field(sim, 'b', 'tiger1', 0, 0, 0), b = field(sim, 'r', 'p51d', -200, 400, Math.PI / 2, 300), speed = 180, ap = getDef('tiger1').weapons[0].ammo[0].shell;
    sim.setPing('r', 60);
    b.vel.set(speed, 0, 0);
    const at = { pos: b.pos.clone(), quat: b.quat.clone(), vel: b.vel.clone() };
    let tick = 0, fired = false;
    const ev = run(sim, 2.2, () => {
      at.pos.x += speed * TICK;
      if (tick++ % 2 === 0) sim.applyPose('r', at);
      if (tick < 40 + k || fired) return;
      fired = true;
      const vel = new Vector3(0, 0, 770), t = 100 / 770;
      launch(core(sim), { shell: { ...ap, drag: 0 }, by: { playerId: 'b', vehicleId: a.id, name: 'Blue', team: 'blue', defId: a.defId, weapon: 'x' }, pos: new Vector3(at.pos.x + speed * t + 3, 300 + 4.9 * t * t, 300), vel, advance: 0 });
    });
    if (of(ev, 'hit').length) struck++;
  }
  assert.equal(struck, 24);
});

test('halting on an owned site restores ammunition and smoke', () => {
  const { sim } = duel('ww2'), v = field(sim, 'b', 't34_85', 5, 5, 0), full = [...v.weapons[0].ammo];
  Object.assign(sim.world.zones[1], { owner: 'blue', control: 1 });
  v.weapons[0].ammo = full.map(() => 1);
  v.smoke = 0;
  run(sim, 90);
  assert.deepEqual(v.weapons[0].ammo, full);
  assert.equal(v.smoke, (getDef('t34_85') as GroundDef).smokeSalvos);
});

test('a runway start sits still, rearms there and takes off', () => {
  const { sim } = duel('modern');
  sim.world.players.get('b')!.sp = 3000;
  assert.equal(sim.spawn('b', 'su25', { point: 'runway' }), null);
  const v = vehicleOf(sim, 'b'), x = v.pos.x, z = v.pos.z, full = v.weapons.map((w) => [...w.ammo]), input = inputOf(sim, 'b');
  v.flares = 0;
  for (const w of v.weapons) w.ammo = w.ammo.map((n) => Math.min(n, 1));
  input.aim.set(0, 0, 1).applyQuaternion(v.quat);
  run(sim, 60);
  assert.ok(v.alive && v.grounded && Math.hypot(v.pos.x - x, v.pos.z - z) < 1.5);
  assert.deepEqual(v.weapons.map((w) => w.ammo), full);
  assert.equal(v.flares, (getDef('su25') as AirDef).flares);
  input.throttle = 1;
  run(sim, 45, (t) => { if (t > 8) { input.aim.set(0, 0, -1).setY(0.12).normalize(); } return v.pos.y > 60; });
  assert.ok(v.alive && v.pos.y > 60, `at ${v.pos.y.toFixed(1)} m doing ${v.vel.length().toFixed(0)} m/s`);
});

test('the airfield repairs, rearms and refuels in fair time and says how far it is', () => {
  for (const [era, id, most] of [['ww2', 'p51d', 26], ['ww2', 'b29', 42], ['modern', 'su25', 28]] as const) {
    const { sim } = duel(era), p = sim.world.players.get('b')!, def = getDef(id) as AirDef;
    p.sp = 3000;
    assert.equal(sim.spawn('b', id, { point: 'runway' }), null);
    const v = vehicleOf(sim, 'b'), full = v.weapons.map((w) => [...w.ammo]), bar: number[] = [];
    run(sim, 1);
    assert.deepEqual(v.service, { repair: 1, rearm: 1, fuel: 1, left: 0 });
    for (const w of v.weapons) w.ammo.fill(0);
    for (const m of [...v.modules, ...v.crew]) m.hp = 0.1 * m.max;
    v.flares = 0;
    v.fuel = 0;
    let took = 0;
    run(sim, 60, (t) => { if (v.service && t > 0) { bar.push(v.service.rearm); if (v.service.left === 0) { took = t; return true; } } return false; });
    assert.ok(took > 12 && took <= most, `${id}: ${took.toFixed(0)} s`);
    assert.ok(bar.every((b, i) => i === 0 || b >= bar[i - 1]!) && bar.some((b) => b > 0.4 && b < 0.6), 'progress runs evenly');
    assert.deepEqual([v.weapons.map((w) => w.ammo), v.flares, v.fuel], [full, def.flares, 1]);
    assert.ok([...v.modules, ...v.crew].every((m) => m.hp === m.max));
  }
});

test('a pilot with unsteady hands can land every aircraft on either field and is served there', async () => {
  const map = await createMap('valley', 2), rng = new Rng(11);
  for (const era of ['ww2', 'modern'] as const) for (const id of AIR_IDS[era].filter((i) => !(getDef(i) as AirDef).rotor)) for (const team of ['blue', 'red'] as const) {
    const sim = new MatchSim({ era, map, weather: fixedWeather('fair', 12), seed: 1, warmupS: 0 }), def = getDef(id) as AirDef, f = map.spawns[team].airfield;
    sim.addPlayer('b', 'Blue', false, team);
    sim.world.players.get('b')!.sp = 3000;
    assert.equal(sim.spawn('b', id, AIRSPAWN), null);
    const v = vehicleOf(sim, 'b'), input = inputOf(sim, 'b'), inX = Math.sin(f.yaw), inZ = Math.cos(f.yaw), y0 = map.height(f.x, f.z), touch = f.length * 0.3;
    const place = () => { const dx = v.pos.x - f.x, dz = v.pos.z - f.z; return { d: dx * inX + dz * inZ - touch, across: dx * inZ - dz * inX }; };
    v.pos.set(f.x + inX * (touch + 3000) + inZ * 60, y0 + 200, f.z + inZ * (touch + 3000) - inX * 60);
    v.quat.setFromAxisAngle(new Vector3(0, 1, 0), f.yaw + Math.PI);
    v.vel.set(-inX, 0, -inZ).multiplyScalar(def.stallMs * 1.6);
    v.throttle = 0.4;
    v.fuel = 0.5;
    sim.act('b', { type: 'gear' });
    let yaw = 0, pitch = 0, sink = 0;
    run(sim, 140, (t) => {
      const { d, across } = place(), high = v.pos.y - map.height(v.pos.x, v.pos.z) - def.gearHeight, speed = v.vel.length();
      if (Math.round(t / TICK) % 20 === 0) { yaw = rng.gauss() * 0.008; pitch = rng.gauss() * 0.006; }
      const h = f.yaw + Math.PI + Math.max(-0.2, Math.min(0.2, across / (speed * 6))) + yaw;
      const el = v.grounded ? 0 : high < 15 ? -0.022 + pitch * 0.5 : Math.max(-0.12, Math.min(0.03, -0.07 + (y0 + Math.max(0, d) * 0.07 - v.pos.y) / 400)) + pitch;
      input.aim.set(Math.sin(h) * Math.cos(el), Math.sin(el), Math.cos(h) * Math.cos(el));
      input.throttle = v.grounded || high < 8 ? 0 : speed > def.stallMs * 1.35 ? 0.1 : 0.7;
      input.brake = v.grounded || speed > def.stallMs * 1.45;
      if (!v.grounded) sink = -v.vel.y;
      return !v.alive || v.service?.left === 0;
    });
    assert.ok(v.alive && v.service?.left === 0, `${id} ${team}: ${v.deathCause ?? 'not served'}, ${place().d.toFixed(0)} m past, ${sink.toFixed(1)} m/s down, ${v.vel.length().toFixed(0)} m/s`);
    assert.equal(v.fuel, 1);
  }
});

test('bombs come back on the airfield only, and guns-only sorties get no bombs there', () => {
  const high = duel('ww2').sim, air = field(high, 'b', 'p51d', 0, 0, 0, 900);
  for (const w of air.weapons) w.ammo.fill(0);
  run(high, 30);
  assert.ok(air.alive && air.weapons.every((w) => total(w.ammo) === 0) && !air.service);
  const { sim } = duel('ww2');
  sim.world.players.get('b')!.sp = 3000;
  assert.equal(sim.spawn('b', 'p51d', { point: 'runway', stores: 'guns' }), null);
  const v = vehicleOf(sim, 'b');
  for (const w of v.weapons) w.ammo.fill(0);
  run(sim, 30);
  assert.deepEqual(v.weapons.map((w) => total(w.ammo)), [1880, 0, 0]);
});

test('fuel lasts for a long flight, leaks from holed tanks and ends the engine', () => {
  const { sim } = duel('modern'), v = field(sim, 'b', 'f16c', 0, 0, 0, 1500), input = inputOf(sim, 'b');
  const fly = (s: number) => { run(sim, s, () => { if (v.pos.length() > 3000) v.pos.set(0, 1500, 0); return false; }); };
  input.throttle = 1;
  fly(60);
  assert.ok(v.fuel! > 0.95 && v.fuel! < 0.98, `cruise ${v.fuel}`);
  const before = v.fuel!;
  input.throttle = 1.1;
  fly(30);
  assert.ok(v.alive && before - v.fuel! > 0.05, 'the afterburner drinks');
  v.fuel = 0;
  fly(2);
  assert.ok(!v.afterburner && v.rpm < 0.3);
  const old = duel('ww2').sim, holed = field(old, 'b', 'p51d', 0, 0, 0, 1500);
  getDef('p51d').modules.forEach((m, i) => { if (m.type === 'fuel') holed.modules[i].hp = 0.2 * holed.modules[i].max; });
  run(old, 10);
  assert.ok(holed.alive && holed.fuel! < 0.95, 'holed tanks leak');
});

function hitsToBreak(kind: PropKind, half: V3, hp: number, crushT: number, shell: ShellDef, most: number): number {
  const { sim, map } = duel('ww2'), p = map.add(kind, 0, 100, half, hp, crushT);
  if (kind.endsWith('_cell')) {
    p.part = { of: 0, cell: 0 };
    const cell = { part: 'wall', mat: 'brick', c: [0, half[1], 0], h: half, yaw: 0, slope: 0, massT: 0.1, need: 0.5, sup: [], form: { t: 'block' } };
    Object.assign(map, { buildings: [{ index: 0, first: p.id, count: 1, x: 0, y: 0, z: 100, yaw: 0, c: 1, s: 0, shape: { cells: [cell], topples: [], half: [2, 2, 2] } }] });
  }
  for (let n = 1; n <= most; n++) {
    launch(core(sim), { shell, by: { playerId: 'b', vehicleId: 1, name: 'Blue', team: 'blue', defId: 't34_85', weapon: 'x' }, pos: new Vector3(0, 0.7, 0), vel: new Vector3(0, 0, shell.velocity), advance: 0 });
    const ev = run(sim, 0.25, () => !core(sim).shells.size);
    if (!sim.world.destroyed.has(p.id)) continue;
    assert.equal(of(ev, 'prop').length, 1, 'one event when it breaks');
    return n;
  }
  return -1;
}

test('fire wears objects down by what they are made of', () => {
  const gun = (id: VehicleId, w: number, k = 0) => getDef(id).weapons[w].ammo[k].shell;
  const rifle = gun('tiger1', 1), fifty = gun('sherman76', 2), he20 = gun('wirbelwind', 0), ap30 = gun('bmp2m', 0), ap85 = gun('t34_85', 0);
  const cell: V3 = [1.25, 1.25, 0.2];
  const table: [PropKind, V3, number, number, [ShellDef, number, number][]][] = [
    ['glass_cell', [0.6, 0.6, 0.02], 0.0004, 0.2, [[rifle, 1, 1]]],
    ['fence', [3, 0.6, 0.08], 0.15, 5, [[rifle, 1, 4], [ap85, 1, 1]]],
    ['crate', [0.8, 0.8, 0.8], 0.45, 4, [[rifle, 1, 4], [fifty, 1, 2], [he20, 1, 1]]],
    ['car', [0.9, 0.7, 2.1], 1.2, 4, [[rifle, 10, 30], [fifty, 2, 8]]],
    ['hay', [0.8, 0.75, 0.7], 0.4, 3, [[rifle, 8, 25]]],
    ['birch', [0.15, 6.5, 0.15], 0.95, 15, [[rifle, 3, 12], [fifty, 3, 5]]],
    ['oak', [0.34, 6, 0.34], 1.5, 36, [[rifle, 8, 20], [ap30, 1, 3]]],
    ['bush', [1.25, 0.95, 1.25], 0.2, 3, [[rifle, 1, 3], [fifty, 1, 1]]],
    ['hedge', [2.25, 1.05, 0.9], 0.3, 6, [[rifle, 1, 3], [fifty, 1, 1]]],
    ['timber_cell', [1.25, 1.25, 0.1], 0.25, 7, [[rifle, 25, 80]]],
    ['brick_cell', cell, 0.6, 20, [[rifle, 300, 600], [fifty, 50, 130], [ap85, 1, 2]]],
    ['stone_cell', [1.25, 1.25, 0.3], 0.9, 30, [[rifle, -1, -1], [fifty, -1, -1], [ap85, 1, 3]]],
    ['hedgehog', [0.85, 0.7, 0.85], 4, 50, [[fifty, -1, -1]]],
  ];
  for (const [kind, half, hp, crushT, rows] of table) for (const [shell, lo, hi] of rows) {
    const n = hitsToBreak(kind, half, hp, crushT, shell, 620);
    assert.ok(n >= lo && n <= hi, `${kind}, ${shell.name}: ${n} hits, wanted ${lo} to ${hi}`);
  }
});

test('blasts too weak to break a wall add up, faint ones never do, and a new battle forgets it all', () => {
  const { sim, map } = duel('ww2'), wall = map.add('wall', 0, 0, [2.25, 0.8, 0.22], 1, 25), by = { playerId: 'b', vehicleId: 1, name: 'Blue', team: 'blue', defId: 't34_85', weapon: 'x' } as const;
  const blow = (tntKg: number) => explode(core(sim), new Vector3(0, 0.5, -1), { tntKg, surface: 'dirt', by, shell: null, skip: -1, dist: 0 });
  for (let i = 0; i < 200; i++) blow(0.1);
  assert.equal(core(sim).wear.size, 0);
  let n = 0;
  while (!sim.world.destroyed.has(wall.id) && n < 50) { blow(0.6); n++; }
  assert.ok(n > 2 && n < 12, `${n} charges`);
  const other = map.add('wall', 30, 0, [2.25, 0.8, 0.22], 1, 25);
  explode(core(sim), new Vector3(30, 0.5, -1), { tntKg: 0.6, surface: 'dirt', by, shell: null, skip: -1, dist: 0 });
  assert.ok(core(sim).wear.get(other.id)! > 0);
  sim.restart();
  assert.equal(core(sim).wear.size + sim.world.destroyed.size, 0);
});

test('the pilot chooses how many bombs one press releases', () => {
  const drop = (count: number | null) => {
    const { sim } = duel('ww2'), v = field(sim, 'b', 'b29', 0, 0, 0, 2000), i = getDef('b29').weapons.findIndex((w) => w.id === 'bombs'), full = total(v.weapons[i].ammo);
    sim.act('b', { type: 'selectWeapon', weapon: i });
    if (count !== null) sim.act('b', { type: 'salvo', weapon: i, count });
    inputOf(sim, 'b').fireSecondary = true;
    run(sim, 6);
    return full - total(v.weapons[i].ammo);
  };
  assert.deepEqual([null, 1, 5, 40].map(drop), [10, 1, 5, 40]);
  assert.equal(drop(7), 10, 'only the choices the aircraft has');
});

test('wind carries bombs, the bombsight knows it, and shells ignore it', () => {
  const map = new Range(), wind = [12, 0] as const, bomb = getDef('b29').weapons.find((w) => w.id === 'bombs')!.ammo[0].shell, shell = getDef('tiger1').weapons[0].ammo[0].shell;
  const fall = (s: ShellDef, vel: Vector3, y: number, w?: readonly [number, number]) => {
    const pos = new Vector3(0, y, 0), v = vel.clone();
    for (let t = 0; pos.y > 0 && t < 60; t += TICK) stepShell(pos, v, s, t, TICK, w);
    return pos;
  };
  const still = fall(bomb, new Vector3(0, 0, 110), 2000), blown = fall(bomb, new Vector3(0, 0, 110), 2000, wind), seen = predictImpact(map, new Vector3(0, 2000, 0), new Vector3(0, 0, 110), bomb, new Vector3(), 60, wind)!;
  assert.ok(blown.x - still.x > 8 && blown.x - still.x < 90, `${(blown.x - still.x).toFixed(0)} m of drift from 2000 m in 12 m/s`);
  assert.ok(Math.hypot(seen.x - blown.x, seen.z - blown.z) < 5);
  assert.equal(fall(shell, new Vector3(0, 0, 770), 30, wind).x, 0);
});

test('bomber gunners fire on their own', () => {
  const { sim } = duel('ww2'), b = field(sim, 'b', 'b29', 0, 0, 0, 2000);
  field(sim, 'r', 'bf109k', 0, -350, 0, 2010);
  const n = of(run(sim, 4), 'shot').filter((e) => e.vehicleId === b.id).length;
  assert.ok(n > 10, `${n} shots`);
});

test('phases: warmup, battle, end by tickets, then restart in place', () => {
  const { sim } = duel('ww2', { warmupS: 2, tickets: 30 }), w = sim.world;
  assert.ok(w.phase === 'warmup' as string);
  const v = field(sim, 'b', 'tiger1', 0, 900, 0);
  inputOf(sim, 'b').fire = true;
  assert.equal(of(run(sim, 1.8), 'shot').length, 0, 'weapons are safe before the start');
  assert.ok(of(run(sim, 0.5), 'phase').some((e) => e.phase === 'battle'));
  let over = 0;
  sim.onOver = () => { over++; sim.restart({ weather: fixedWeather('clear', 12) }); };
  for (let i = 0; i < 6 && w.phase === 'battle'; i++) {
    sim.destroy(field(sim, 'r', 't34_85', 0, 0, 0).id, 'crew', 'b');
    run(sim, 0.1);
  }
  assert.deepEqual([w.phase, w.winner, w.endReason], ['ended', 'blue', 'tickets']);
  assert.match(sim.spawn('r', 't34_85', GROUND)!, /over/);
  const time = w.time;
  run(sim, 21.2);
  assert.deepEqual([over, w.phase, w.weatherPlan.name, w.vehicles.size, w.players.get('b')!.kills], [1, 'warmup', 'Clear', 0, 0]);
  assert.ok(w.time > time);
  assert.equal(sim.spawn('b', 't34_85', GROUND), null);
  assert.ok(vehicleOf(sim, 'b').id > v.id, 'ids are never reused');
});

test('a player who leaves takes the vehicle out of the battle', () => {
  const { sim } = duel('ww2'), v = field(sim, 'b', 'tiger1', 0, 900, 0);
  sim.removePlayer('b');
  assert.equal(v.alive, false);
  run(sim, 95);
  assert.deepEqual([sim.world.players.size, sim.world.vehicles.size], [1, 0]);
});

function checkFinite(sim: MatchSim) {
  for (const v of sim.world.vehicles.values()) assert.ok(Number.isFinite(total([...v.pos.toArray(), ...v.quat.toArray(), ...v.vel.toArray(), v.turretYaw, v.gunPitch])), `${v.defId} is NaN`);
  for (const s of sim.world.shells.values()) assert.ok(Number.isFinite(total([...s.pos.toArray(), ...s.vel.toArray()])), `${s.def.id} is NaN`);
  for (const p of sim.world.players.values()) assert.ok(Number.isFinite(p.sp) && p.sp >= 0, `${p.name} has ${p.sp} SP`);
}

test('ten a side for six minutes: no NaN, tickets fall, sites change hands, nobody is stuck', async () => {
  for (const era of ['ww2', 'modern'] as const) {
    const sim = new MatchSim({ era, map: await createMap('valley', 7), weather: fixedWeather('clear', 12), seed: 11, warmupS: 1 }), w = sim.world;
    for (let i = 0; i < 20; i++) sim.addPlayer(`p${i}`, `P${i}`, true);
    const drive = scripted(sim), counts: Record<string, number> = {}, idle = new Map<string, number>();
    for (let k = 0; k < 6 * 60 * 60 && w.phase !== 'ended'; k++) {
      drive(k);
      sim.step(TICK);
      for (const e of sim.drainEvents()) counts[e.t] = (counts[e.t] ?? 0) + 1;
      if (k % 60) continue;
      checkFinite(sim);
      assert.ok([...w.vehicles.values()].filter((v) => !v.alive && getDef(v.defId).kind === 'ground').length <= 24);
      assert.ok(w.shells.size <= 700 && w.craters.filter((c) => !c.wall).length <= 200 && w.craters.length <= 800);
      for (const p of w.players.values()) {
        const s = p.vehicleId !== null && w.vehicles.get(p.vehicleId)?.alive ? 0 : (idle.get(p.id) ?? 0) + 1;
        idle.set(p.id, s);
        assert.ok(s <= 25, `${p.name} out of play for ${s} s with ${p.sp} SP`);
      }
    }
    assert.ok(w.tickets.blue < 1000 && w.tickets.red < 1000, `${era} tickets ${JSON.stringify(w.tickets)}`);
    for (const t of ['shot', 'hit', 'kill', 'zone', 'reward', 'spawn']) assert.ok((counts[t] ?? 0) > 0, `${era}: no ${t} events in ${JSON.stringify(counts)}`);
  }
});

test('the same seed replays the same battle', async () => {
  const play = async (seed: number) => {
    const sim = new MatchSim({ era: 'ww2', map: await createMap('valley', 7), weather: fixedWeather('fair', 17), seed, warmupS: 1 }), w = sim.world, bots: BotBrain[] = [];
    for (let i = 0; i < 12; i++) {
      sim.addPlayer(`b${i}`, `B${i}`, true);
      bots.push(new BotBrain(`b${i}`, 'regular', seed + i));
    }
    for (let k = 0; k < 75 * 60; k++) {
      for (const b of bots) {
        const p = w.players.get(b.playerId)!;
        if (p.vehicleId === null || !w.vehicles.get(p.vehicleId)?.alive) {
          if (w.time < p.respawnAt) continue;
          const c = b.chooseSpawn(sim);
          sim.spawn(p.id, c.defId, c.opts);
          continue;
        }
        const r = b.think(sim, TICK);
        sim.setInput(p.id, r.input);
        for (const a of r.actions) sim.act(p.id, a);
      }
      sim.step(TICK);
      sim.drainEvents();
    }
    return JSON.stringify([
      [...w.vehicles.values()].map((v) => [v.id, v.defId, ...v.pos.toArray(), v.turretYaw, v.weapons.map((s) => s.ammo), v.crew.map((c) => c.hp)]),
      [...w.players.values()].map((p) => [p.team, p.sp, p.score]), w.tickets, w.craters, [...w.destroyed],
    ]);
  };
  const first = await play(5);
  assert.equal(await play(5), first);
  assert.notEqual(await play(6), first);
});

test('solo session: smooth between ticks, survives stalls, rolls into the next battle', async () => {
  const s = new SoloSession({ map: await createMap('valley', 7), era: 'ww2', weather: fixedWeather('fair', 17), callsign: 'Me', own: 4, foes: 4, difficulty: 'regular', seed: 9 });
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
  const map = await createMap('valley', 7);
  for (const callsign of ['Kestrel', ' kestrel ']) {
    const s = new SoloSession({ map, era: 'ww2', weather: fixedWeather('fair', 17), callsign, own: 10, foes: 10, difficulty: 'regular', seed: 9 }), names = [...s.world.players.values()].map((p) => p.name.trim().toLowerCase());
    assert.equal(new Set(names).size, names.length);
  }
});

test('the next battle starts on whole ground', async () => {
  const map = await createMap('valley', 7), sim = new MatchSim({ era: 'ww2', map, weather: fixedWeather('fair', 17), seed: 1, warmupS: 0 }), spots = [[100, 100], [106, 103], [-340, 220]] as const;
  const by = { playerId: 'b', vehicleId: 0, name: 'Blue', team: 'blue', defId: 'tiger1', weapon: 'x' } as const;
  const heights = () => spots.flatMap(([x, z]) => [map.height(x, z), map.height(x + 1.5, z - 1)]), before = heights();
  for (const [x, z] of spots) explode(core(sim), new Vector3(x, map.height(x, z), z), { tntKg: 250, surface: 'dirt', by, shell: null, skip: -1, dist: 0 });
  assert.ok(sim.world.craters.length === 3 && heights().some((h, i) => h < before[i] - 0.3));
  const spans = map.bridges, over = spans[Math.floor(spans.length / 2)], c = Math.cos(over.yaw), s = Math.sin(over.yaw), away = over.length / 2 + 40;
  const crossing = () => JSON.stringify(map.findPath(over.x + c * away, over.z - s * away, over.x - c * away, over.z + s * away)), dry = crossing();
  for (const p of map.props) if (p.kind === 'bridge') destroyProp(core(sim), p.id, [0, -1, 0]);
  assert.notEqual(crossing(), dry, 'round the fallen bridge');
  sim.restart();
  assert.equal(crossing(), dry, 'bots cross the bridge again');
  assert.equal(sim.world.craters.length, 0);
  assert.deepEqual(heights(), before);
  const from = new Vector3(100, before[0] + 50, 100);
  assert.ok(Math.abs(map.raycastTerrain(from, new Vector3(0, -1, 0), 100) - 50) < 0.05);
});

test('shells fly under bridges', async () => {
  const map = await createMap('valley', 7), deck = map.props.find((p) => p.kind === 'bridge')!, sim = new MatchSim({ era: 'ww2', map, weather: fixedWeather('fair', 17), seed: 1, warmupS: 0 });
  sim.addPlayer('b', 'Blue', false, 'blue');
  const v = field(sim, 'b', 'tiger1', 0, 0, 0), top = map.height(deck.x, deck.z), y = Math.max(map.waterLevel, top - map.raycastTerrain(new Vector3(deck.x, top - 1.5, deck.z), new Vector3(0, -1, 0), 50) - 1.5) + 0.9;
  assert.ok(top - y > 1.5, `deck at ${top}, shell at ${y}`);
  const along = new Vector3(Math.sin(deck.yaw), 0, Math.cos(deck.yaw)), across = new Vector3(along.z, 0, -along.x);
  const flow = [along, across].map((d) => ({ d, open: [-11, 11].every((s) => map.height(deck.x + d.x * s, deck.z + d.z * s) < y) })).find((o) => o.open);
  assert.ok(flow);
  launch(core(sim), { shell: getDef('tiger1').weapons[0].ammo[0].shell, by: { playerId: 'b', vehicleId: v.id, name: 'Blue', team: 'blue', defId: v.defId, weapon: 'x' }, pos: new Vector3(deck.x, y, deck.z).addScaledVector(flow.d, -11), vel: flow.d.clone().multiplyScalar(770), advance: 0 });
  assert.equal(of(run(sim, 0.03), 'impact').length, 0);
});

test('a one-frame trigger pull is not lost between ticks', async () => {
  const s = new SoloSession({ map: await createMap('valley', 7), era: 'ww2', weather: fixedWeather('fair', 17), callsign: 'Me', own: 1, foes: 0, difficulty: 'regular', seed: 9 });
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

test('benchmark: 20 vehicles and 300 shells stay under 2.5 ms per tick', async (ctx) => {
  const sim = new MatchSim({ era: 'ww2', map: await createMap('valley', 7), weather: fixedWeather('fair', 17), seed: 4, warmupS: 0, tickets: 1e6 });
  for (let i = 0; i < 20; i++) sim.addPlayer(`p${i}`, `P${i}`, true);
  const drive = scripted(sim), kinds = (['p51d', 'wirbelwind', 'tiger1'] as const).map((id) => getDef(id).weapons[0].ammo[0].shell);
  const cost: number[] = [], vel = new Vector3(), pos = new Vector3();
  let shells = 0;
  for (let k = 0; k < 1800; k++) {
    drive(k);
    const vs = [...sim.world.vehicles.values()];
    for (let n = 0; sim.world.shells.size < 300 && vs.length; n++) {
      const v = vs[(k + n) % vs.length], shell = kinds[n % 3], a = (k * 7 + n) * 0.61;
      pos.copy(v.pos).setY(v.pos.y + 2.5);
      vel.set(Math.sin(a), 0.03 + (n % 5) * 0.02, Math.cos(a)).multiplyScalar(shell.velocity);
      launch(core(sim), { shell, by: { playerId: v.playerId, vehicleId: v.id, name: v.name, team: v.team, defId: v.defId, weapon: shell.name }, pos, vel, advance: 0 });
    }
    const t = performance.now();
    sim.step(TICK);
    if (k > 300) { cost.push(performance.now() - t); shells += sim.world.shells.size; }
    sim.drainEvents();
  }
  cost.sort((a, b) => a - b);
  const at = (f: number): string => cost[Math.floor(cost.length * f)].toFixed(2);
  ctx.diagnostic(`step: mean ${(total(cost) / cost.length).toFixed(2)} ms, median ${at(0.5)}, p95 ${at(0.95)}, ${(shells / cost.length).toFixed(0)} shells in flight`);
  assert.ok(Number(at(0.5)) < 2.5, `median ${at(0.5)} ms`);
});
