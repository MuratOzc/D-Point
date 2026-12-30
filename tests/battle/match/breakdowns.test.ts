import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Quaternion, Vector3 } from 'three';
import { groupPose } from '../../../src/core/math.ts';
import { getDef, getGround } from '../../../src/content/index.ts';
import { Predictor } from '../../../src/net/predict.ts';
import { duel, field, inputOf, of, run, total } from '../../helpers/match-range.ts';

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

test('repair stops a moving tank, locks movement while repairing, and toggles off on a second press', () => {
  const { sim } = duel('ww2'), v = field(sim, 'b', 't34_85', 300, 300, 0), k = getDef('t34_85').modules.findIndex((m) => m.type === 'barrel');
  v.modules[k].hp = 0;
  inputOf(sim, 'b').throttle = 1;
  run(sim, 4);
  assert.ok(v.vel.length() > 3.5, `tank is moving before repair (${v.vel.length().toFixed(2)} m/s)`);

  // Pressing repair while moving starts repairing and brakes the tank to a stop.
  sim.act('b', { type: 'repair' });
  assert.equal(v.repair.kind, 'repair');
  inputOf(sim, 'b').throttle = 1;
  inputOf(sim, 'b').steer = 1;
  run(sim, 2.5);
  assert.equal(v.repair.kind, 'repair', 'driving input does not cancel repair');
  assert.ok(v.vel.length() < 0.2, `tank stopped during repair (${v.vel.length().toFixed(2)} m/s)`);

  // Pressing repair again cancels it and unlocks driving.
  inputOf(sim, 'b').steer = 0;
  sim.act('b', { type: 'repair' });
  assert.equal(v.repair.kind, 'none');
  const ev = run(sim, 3);
  assert.ok(of(ev, 'notice').some((n) => n.text === 'Repair interrupted'));
  assert.ok(v.vel.length() > 2, `tank drives again after cancelling repair (${v.vel.length().toFixed(2)} m/s)`);

  // A fire still interrupts repair automatically.
  sim.act('b', { type: 'repair' });
  assert.equal(v.repair.kind, 'repair');
  v.fire = 1;
  run(sim, 0.2);
  assert.equal(v.repair.kind, 'none');
});

test('coax and roof machine guns still fire when the main barrel or breech is destroyed', () => {
  for (const broken of ['barrel', 'breech'] as const) {
    const { sim } = duel('ww2'), v = field(sim, 'b', 'sherman76', 0, 0, 0), def = getGround('sherman76');
    const crew = () => total(v.crew.map((c) => c.hp)), before = crew();
    v.modules[def.modules.findIndex((m) => m.type === broken)].hp = 0;
    inputOf(sim, 'b').fireSecondary = true;
    const ev = run(sim, 0.35), shots = of(ev, 'shot');
    assert.ok(shots.some((s) => s.weapon === 1), `coax fires with destroyed ${broken}`);
    assert.ok(shots.some((s) => s.weapon === 2), `roof MG fires with destroyed ${broken}`);
    assert.equal(crew(), before, `MG fire does not hurt crew when ${broken} is destroyed`);
  }

  // Knocking out gunner and commander stops the machine guns too.
  const { sim } = duel('ww2'), v = field(sim, 'b', 'sherman76', 0, 0, 0), def = getGround('sherman76');
  def.crew.forEach((c, i) => { if (c.role === 'gunner' || c.role === 'commander') v.crew[i].hp = 0; });
  inputOf(sim, 'b').fireSecondary = true;
  assert.equal(of(run(sim, 0.25), 'shot').length, 0);
});

test('roof and casemate machine guns fire from their turret or hull barrel tips regardless of main gun pitch', () => {
  // Roof MG stays on the turret roof when the main gun elevates high.
  const { sim } = duel('modern'), v = field(sim, 'b', 'm1a2', 0, 0, 0), def = getGround('m1a2');
  const pose = { pos: new Vector3(), quat: new Quaternion() };
  v.gunPitch = 0.3;
  inputOf(sim, 'b').aim.set(0, Math.sin(0.3), Math.cos(0.3)).normalize();
  inputOf(sim, 'b').fireSecondary = true;
  const roofShot = of(run(sim, 0.15), 'shot').find((s) => s.weapon === 2)!;
  assert.ok(roofShot, 'roof MG fired');
  groupPose(v, { turret: def.turret.pivot, gun: def.gun.pivot }, 'turret', pose);
  const expectedRoof = new Vector3(...def.weapons[2].muzzles[0]).applyQuaternion(pose.quat).add(pose.pos);
  assert.ok(new Vector3(...roofShot.pos).distanceTo(expectedRoof) < 0.05, `roof shot ${roofShot.pos} vs expected ${expectedRoof.toArray()}`);

  // Casemate hull MG stays on the hull when the casemate gun traverses and elevates.
  const { sim: sim2 } = duel('ww2'), b = field(sim2, 'b', 'brummbar', 0, 0, 0), bDef = getGround('brummbar');
  b.turretYaw = 0.15;
  b.gunPitch = 0.45;
  inputOf(sim2, 'b').aim.set(Math.sin(0.15), Math.sin(0.45), Math.cos(0.45)).normalize();
  inputOf(sim2, 'b').fireSecondary = true;
  const hullShot = of(run(sim2, 0.15), 'shot').find((s) => s.weapon === 1)!;
  assert.ok(hullShot, 'casemate roof MG fired');
  groupPose(b, { turret: bDef.turret.pivot, gun: bDef.gun.pivot }, 'hull', pose);
  const expectedHull = new Vector3(...bDef.weapons[1].muzzles[0]).applyQuaternion(pose.quat).add(pose.pos);
  assert.ok(new Vector3(...hullShot.pos).distanceTo(expectedHull) < 0.05, `hull shot ${hullShot.pos} vs expected ${expectedHull.toArray()}`);
});

test('client prediction still fires secondary machine guns when the main barrel is broken', () => {
  const { sim, map } = duel('ww2'), v = field(sim, 'b', 'sherman76', 0, 0, 0), def = getGround('sherman76');
  v.modules[def.modules.findIndex((m) => m.type === 'barrel')].hp = 0;
  const pred = new Predictor(v, sim.world, map, () => undefined);
  const input = { ...inputOf(sim, 'b'), fire: true, fireSecondary: true };
  let mainShots = 0, mgShots = 0;
  for (let i = 0; i < 15; i++) {
    const res = pred.tick(input, i / 60, i / 60);
    for (const e of res.events) if (e.t === 'shot') { if (e.weapon === 0) mainShots++; else mgShots++; }
  }
  assert.equal(mainShots, 0, 'broken main barrel is not predicted');
  assert.ok(mgShots >= 2, `predicted ${mgShots} secondary MG shots`);
});
