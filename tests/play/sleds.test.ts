import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { Vector3 } from 'three';
import type { GroundDef } from '../../src/core/types/vehicles.ts';
import type { VehicleId } from '../../src/core/types/ids.ts';
import { nukeCarrier, enlisted, fielded, getDef, isSled } from '../../src/content/index.ts';
import { parseClientMsg } from '../../src/net/protocol.ts';
import { rackRounds } from '../../src/battle/damage/index.ts';
import { dropAngle } from '../../src/battle/ballistics.ts';
import { hung } from '../../src/battle/match/fire.ts';
import { AIRSPAWN, GROUND, aimAt, duel, field, inputOf, of, run, vehicleOf } from '../helpers/match-range.ts';
import { runBattle } from '../helpers/battle.ts';
import { Duo, strip } from '../helpers/duo.ts';
import { createMap } from '../helpers/maps.ts';

(globalThis as { localStorage?: unknown }).localStorage ??= { getItem: () => null, setItem: () => undefined };
(globalThis as { addEventListener?: unknown }).addEventListener ??= () => undefined;
const { groundSlots } = await import('../../src/play/hud/bar.ts');

const ROCKETS = 1, def = getDef('nkl42') as GroundDef, rail = def.weapons[ROCKETS]!, M8 = rail.ammo[0]!.shell;
let duo: Duo | null = null;
afterEach(() => { duo?.close(); duo = null; });

test('four rockets leave one by one, and the commander hangs up new ones only while the sled stands and is quiet', () => {
  const { sim } = duel('ww2'), v = field(sim, 'b', 'nkl42', 200, 0, 0), s = v.weapons[ROCKETS], i = inputOf(sim, 'b');
  sim.act('b', { type: 'selectWeapon', weapon: ROCKETS });
  assert.deepEqual(hung(rail, s), [true, true, true, true]);
  const times: number[] = [], left: number[] = [];
  i.fire = true;
  run(sim, 4, (t, last) => { for (const _ of of(last, 'shot')) { times.push(t); left.push(hung(rail, s).filter(Boolean).length); } });
  assert.deepEqual(left, [3, 2, 1, 0]);
  for (let k = 1; k < times.length; k++) assert.ok(times[k]! - times[k - 1]! > 0.55, `${times}`);
  assert.deepEqual([s.magazine, s.ammo[0]], [0, 4]);
  i.fire = false;
  run(sim, 0.2);
  i.fire = true;
  assert.ok(of(run(sim, 0.2), 'notice').some((n) => /rails are empty/.test(n.text)));
  i.fire = false;
  run(sim, rail.byHandS! * 0.8);
  v.vel.set(0, 0, 4);
  run(sim, 0.1);
  assert.equal(s.reload, 0, 'driving off drops the work');
  v.vel.set(0, 0, 0);
  run(sim, 4 * rail.byHandS! + 14);
  assert.deepEqual([s.magazine, s.ammo[0]], [4, 4]);
  i.fire = true;
  run(sim, 4);
  i.fire = false;
  run(sim, 20);
  assert.deepEqual([s.magazine, s.ammo[0]], [0, 0]);
});

function salvo(target: VehicleId, yaw: number, dist: number, seed: number) {
  const { sim } = duel('ww2', { seed }), a = field(sim, 'b', 'nkl42', 0, 0, 0), b = field(sim, 'r', target, 0, dist, yaw), up = Math.tan(dropAngle(M8, dist));
  sim.act('b', { type: 'selectWeapon', weapon: ROCKETS });
  const mark = new Vector3(0, getDef(target).dims[1] * 0.5, dist);
  run(sim, 6, (t) => { aimAt(sim, a, mark, up); inputOf(sim, 'b').fire = t > 1; });
  return b;
}
test('a salvo ends light things and breaks tracks, a Tiger keeps its crew', () => {
  let light = 0, tracks = 0;
  for (let seed = 1; seed <= 24; seed++) if (!salvo('m18', Math.PI, 80, seed).alive) light++;
  for (let seed = 1; seed <= 8; seed++) {
    const t = salvo('tiger1', seed % 2 ? Math.PI : Math.PI / 2, 80, seed), d = getDef('tiger1');
    assert.ok(t.alive && t.crew.every((c) => c.hp > 0), `seed ${seed}`);
    if (d.modules.some((m, k) => m.type.startsWith('track') && t.modules[k].hp <= 0)) tracks++;
  }
  assert.ok(light >= 15, `${light} of 24 M18`);
  assert.ok(tracks >= 4, `${tracks} of 8 Tigers lost a track`);
});

test('a repair in an own site comes to its end', () => {
  const { sim } = duel('ww2'), z = sim.world.zones[0], v = field(sim, 'b', 'nkl26', z.x, z.z, 0), i = getDef('nkl26').modules.findIndex((m) => m.type === 'engine');
  z.owner = 'blue';
  v.modules[i].hp = 0;
  sim.act('b', { type: 'repair' });
  assert.equal(v.repair.kind, 'repair');
  run(sim, 10);
  assert.equal(v.repair.kind, 'none');
  assert.ok(v.modules[i].hp > 0);
});
test('only the rockets inside can burn, those on the rails do not count', () => {
  const { sim } = duel('ww2'), v = field(sim, 'b', 'nkl42', 200, 0, 0), i = def.modules.findIndex((m) => m.type === 'ammo'), s = v.weapons[ROCKETS];
  assert.equal(rackRounds(v, def, i), 4);
  Object.assign(s, { magazine: 1, ammo: [3] });
  assert.equal(rackRounds(v, def, i), 2);
  Object.assign(s, { magazine: 3, ammo: [3] });
  assert.equal(rackRounds(v, def, i), 0);
});
test('a sleds only battle lets nothing else in', () => {
  const { sim } = duel('ww2', { sleds: true }), p = sim.world.players.get('b')!;
  p.sp = 5000;
  for (const id of ['tiger1', 'm18', 'il2m'] as const) assert.equal(sim.spawn('b', id, getDef(id).kind === 'air' ? AIRSPAWN : GROUND), 'Only sleds in this battle');
  assert.deepEqual(enlisted(sim.world, 'blue').map((d) => d.id).sort(), ['nkl26', 'nkl42']);
  assert.equal(sim.spawn('b', 'nkl42', GROUND), null);
  assert.ok(isSled(getDef(vehicleOf(sim, 'b').defId)));
  assert.equal(fielded('nkl42', 'snow'), 'nkl42s');
});
test('the nuclear strike stays in a sleds only battle: ten kills, one free bomber, and nothing else through that door', () => {
  const { sim } = duel('ww2', { sleds: true }), p = sim.world.players.get('b')!, strike = { ...AIRSPAWN, nuke: true };
  assert.match(sim.spawn('b', nukeCarrier(sim.world, 'blue'), strike)!, /unlocks at 10/);
  field(sim, 'b', 'nkl42', 800, 900, 0);
  for (let i = 0; i < 10; i++) sim.destroy(field(sim, 'r', 'nkl26', 0, 0, 0).id, 'crew', 'b');
  assert.equal(p.nukeReady, true);
  sim.act('b', { type: 'bail' });
  run(sim, 5.1);
  p.sp = 0;
  assert.equal(sim.spawn('b', nukeCarrier(sim.world, 'blue'), AIRSPAWN), 'Only sleds in this battle');
  for (const id of ['tiger1', 'il2m'] as const) assert.match(sim.spawn('b', id, id === 'il2m' ? strike : { ...GROUND, nuke: true })!, /carries the strike/);
  assert.equal(sim.spawn('b', nukeCarrier(sim.world, 'blue'), strike), null);
  vehicleOf(sim, 'b').pos.set(0, 1500, 200);
  inputOf(sim, 'b').aim.set(0, 0, -1);
  inputOf(sim, 'b').fireSecondary = true;
  const stages = of(run(sim, 0.2), 'nuke').map((e) => e.stage);
  assert.ok(stages.includes('released'), `${stages}`);
  assert.ok(of(run(sim, 60), 'nuke').some((e) => e.stage === 'detonated'));
  assert.equal(sim.world.phase, 'ended');
});
test('the server turns down a hand-made message that asks for a Tiger', async () => {
  const d = (duo = await Duo.open(60, ['Alpha', 'Bravo'], 'ww2', { sleds: true })), a = d.seats[0], p = d.sim.world.players.get(a.id)!;
  p.sp = 1e6;
  for (const [def, opts] of [['tiger1', { point: 1 }], ['il2m', { point: 'air' }], ['b29', { point: 'air', nuke: true }]] as const) {
    d.runner.receive({ k: 'msg', cid: a.cid, m: { t: 'spawn', req: 99, def, opts } });
    d.run(600);
    assert.equal(p.vehicleId, null, def);
  }
  d.runner.receive({ k: 'msg', cid: a.cid, m: { t: 'spawn', req: 100, def: 'nkl26', opts: { point: 1 } } });
  d.run(600);
  assert.equal(d.truth(a).defId, 'nkl26');
});
test('the wish for a sleds only lobby survives the wire and brings its own era', () => {
  const ask = (o: object) => parseClientMsg(JSON.stringify({ t: 'create', name: 'Ice', era: 'modern', max: 20, map: 'snow', private: false, bots: 'mixed', ...o })) as { era: string; sleds?: boolean };
  assert.deepEqual([ask({ sleds: true }).era, ask({ sleds: true }).sleds], ['ww2', true]);
  for (const sleds of [undefined, false, 1, 'yes']) assert.deepEqual([ask({ sleds }).era, ask({ sleds }).sleds], ['modern', undefined]);
});

test('the bar shows what hangs on the rails and what lies inside', () => {
  const { sim, map } = duel('ww2'), v = field(sim, 'b', 'nkl42', 0, 900, 0), full = v.weapons.map((w) => [...w.ammo]);
  const slot = () => groundSlots({ session: { world: sim.world, map }, me: sim.world.players.get('b'), vehicle: v, def } as never, v, def, full).find((q) => q.picture === 'rocket_old')!;
  assert.deepEqual([slot().amount, slot().tag, slot().lit, slot().key], ['4', '+4', true, 'round2']);
  Object.assign(v.weapons[ROCKETS], { magazine: 0, ammo: [4], reload: 6.5, reloadTotal: 13 });
  assert.deepEqual([slot().amount, slot().tag, slot().lit, slot().progress], ['0', undefined, false, 0.5]);
  assert.match(slot().why!, /Stand still/);
});

test('others see how many rockets still hang', async () => {
  const d = (duo = await Duo.open(60, ['Alpha', 'Bravo'], 'ww2', { sleds: true })), [a, b] = d.seats as [Duo['seats'][0], Duo['seats'][0]];
  const at = strip(d.map, 60);
  d.team(b, d.sim.world.players.get(a.id)!.team);
  d.spawn(a, 'nkl42', at.x, at.z, at.yaw);
  d.spawn(b, 'nkl42', at.x + Math.sin(at.yaw) * 20, at.z + Math.cos(at.yaw) * 20, at.yaw);
  assert.ok(a.sees(b), 'both are there');
  b.session.act({ type: 'selectWeapon', weapon: ROCKETS });
  d.run(1200);
  b.input.fire = true;
  d.run(900);
  b.input.fire = false;
  d.run(600);
  const truth = d.sim.world.vehicles.get(b.me.id)!.weapons[ROCKETS].magazine;
  assert.ok(truth < 4, `${truth} left`);
  assert.equal(a.sees(b)!.weapons[ROCKETS].magazine, truth);
  assert.equal(b.me.weapons[ROCKETS].magazine, truth);
});

test('sled bots set out on snow, fight and take a site', async () => {
  const s = runBattle({ map: await createMap('snow'), era: 'ww2', sleds: true, seed: 3, seconds: 150, perTeam: 4 });
  assert.deepEqual([Object.keys(s.spawns), s.airSpawns, s.stuckBots], [['light'], 0, 0]);
  assert.ok(s.shots > 0 && s.sitesTaken > 0, `${s.shots} shots, ${s.sitesTaken} sites`);
});

test('pressing fire with empty rails does not restart rocket loading while restocking at a site', () => {
  const { sim } = duel('ww2'), z = sim.world.zones[0], v = field(sim, 'b', 'nkl42', z.x, z.z, 0), s = v.weapons[ROCKETS], i = inputOf(sim, 'b');
  z.owner = 'blue';
  sim.act('b', { type: 'selectWeapon', weapon: ROCKETS });
  s.ammo[0] = 0;
  s.magazine = 0;
  run(sim, 8);
  assert.ok(s.ammo[0] >= 1 && s.magazine === 0 && s.reload > 0 && s.reload < rail.byHandS!, 'commander started hanging a refilled rocket');
  const before = s.reload;
  i.fire = true;
  i.fireSecondary = true;
  run(sim, 1);
  assert.ok(s.reload > 0 && s.reload < before - 0.5, 'firing empty rails did not restart loading');
  i.fire = i.fireSecondary = false;
  run(sim, s.reload + 0.5);
  assert.equal(s.magazine, 1, 'first rocket finished loading onto the rails');

  // Once a rocket is on the rails, pressing fire interrupts hanging the next one and launches it.
  run(sim, 3);
  assert.ok(s.reload > 0, 'commander started hanging a second rocket');
  i.fire = true;
  const fired = of(run(sim, 0.2), 'shot');
  assert.equal(fired.length, 1);
  assert.equal(s.magazine, 0);
});

test('online client mirrors base service progress and keeps empty-rail rocket loading on fire', async () => {
  const d = (duo = await Duo.open(60, ['Alpha'], 'ww2', { sleds: true })), a = d.seats[0], z = d.sim.world.zones[0];
  z.owner = 'blue';
  d.team(a, 'blue');
  d.spawn(a, 'nkl42', z.x, z.z, 0);
  const truth = d.truth(a);
  truth.weapons[ROCKETS].ammo[0] = 0;
  truth.weapons[ROCKETS].magazine = 0;
  a.session.act({ type: 'selectWeapon', weapon: ROCKETS });
  d.run(8000);
  assert.ok(a.me.service && a.me.service.rearm < 1, 'online client sees base resupply progress');
  const before = truth.weapons[ROCKETS].reload;
  assert.ok(before > 0 && before < rail.byHandS!);
  a.input.fire = true;
  d.run(1000);
  assert.ok(truth.weapons[ROCKETS].reload > 0 && truth.weapons[ROCKETS].reload < before - 0.5);
  assert.ok(a.me.weapons[ROCKETS].reload > 0 && a.me.weapons[ROCKETS].reload < before);
});
