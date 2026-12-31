import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACTIONS, NO_KEY, REALMS, applyKeys, assign, cleanGrasps, cleanKeys, codesOf, graspOf, hits, keyLabel, noChoice, pairLabel, restore, rivals } from '../../src/play/input/keys.ts';
import { Commands } from '../../src/play/input/commands.ts';
import { Steering } from '../../src/play/input/steering.ts';
import { Vector3 } from 'three';
import { GROUND_IDS, getGround } from '../../src/content/index.ts';
import { stepGround } from '../../src/battle/ground/index.ts';
import { neutralInput } from '../../src/battle/match/index.ts';
import { FIT, makeVehicle, testMap } from '../helpers/dynamics.ts';
import { KEYS_REV, cleanSettings, dropOldKeys } from '../../src/play/store.ts';

test('the keys the game comes with never clash', () => {
  for (const a of ACTIONS) for (const realm of REALMS) for (const code of a[realm]?.codes ?? []) assert.deepEqual(rivals(noChoice(), { realm, id: a.id }, code), [], `${a.id} on ${code}`);
});

test('a key given to another action is taken from whoever had it in the same vehicle, and only there', () => {
  const { keys, lost } = assign(noChoice(), { realm: 'ground', id: 'smoke' }, 0, 'KeyR');
  assert.deepEqual(lost, [{ realm: 'ground', id: 'range' }]);
  assert.deepEqual([codesOf('smoke', 'ground', keys), codesOf('range', 'ground', keys), codesOf('lock', 'air', keys)], [['KeyR'], [], ['KeyR']]);
  const common = assign(noChoice(), { realm: 'common', id: 'map' }, 0, 'KeyG');
  assert.deepEqual(common.lost, [{ realm: 'ground', id: 'smoke' }, { realm: 'air', id: 'landingGear' }]);
  const second = assign(noChoice(), { realm: 'ground', id: 'range' }, 1, 'KeyF');
  assert.deepEqual([codesOf('range', 'ground', second.keys), codesOf('repair', 'ground', second.keys)], [['KeyR', 'KeyF'], []]);
});

test('the wheel sets the distance in the sight and the camera outside without a clash', () => {
  assert.deepEqual(rivals(noChoice(), { realm: 'ground', id: 'zeroUp' }, 'WheelDown'), []);
  const { lost } = assign(noChoice(), { realm: 'ground', id: 'tow' }, 0, 'WheelDown');
  assert.deepEqual(lost.map((l) => l.id).sort(), ['camFar', 'zeroUp']);
  assert.deepEqual(rivals(noChoice(), { realm: 'air', id: 'powerUp' }, 'WheelUp'), []);
  assert.deepEqual(rivals(noChoice(), { realm: 'air', id: 'camNear' }, 'WheelUp'), []);
});

test('wheel throttle notches step cleanly with a detent at 100 % before WEP', () => {
  const c = new Commands({} as never, {} as never, {} as never);
  c.throttle = 0.88;
  c.stepThrottle(1);
  assert.ok(Math.abs(c.throttle - 0.96) < 1e-9);
  c.stepThrottle(1);
  assert.equal(c.throttle, 1);
  c.stepThrottle(1);
  assert.equal(c.throttle, 1.1);
  c.stepThrottle(-1);
  assert.equal(c.throttle, 1);
  c.stepThrottle(-1);
  assert.ok(Math.abs(c.throttle - 0.92) < 1e-9);
  for (let i = 0; i < 20; i++) c.stepThrottle(-1);
  assert.equal(c.throttle, 0);
});

test('back to default takes the key back, and no choice is stored for it', () => {
  const { keys } = assign(noChoice(), { realm: 'ground', id: 'smoke' }, 0, 'KeyR'), back = restore(keys, { realm: 'ground', id: 'range' });
  assert.deepEqual(back.lost, [{ realm: 'ground', id: 'smoke' }]);
  assert.equal(back.keys.ground.range, undefined);
  assert.deepEqual(restore(back.keys, { realm: 'ground', id: 'smoke' }).keys, noChoice());
  assert.deepEqual(codesOf('smoke', 'ground', assign(noChoice(), { realm: 'ground', id: 'smoke' }, 0, null).keys), []);
});

test('what is printed follows the choice', () => {
  applyKeys(assign(noChoice(), { realm: 'ground', id: 'smoke' }, 0, 'AltLeft').keys, { map: 'toggle' });
  assert.deepEqual([keyLabel('smoke'), keyLabel('freeLook', 'ground'), keyLabel('freeLook', 'air'), keyLabel('map', 'air'), graspOf('map'), graspOf('sight')], ['Left Alt', NO_KEY, 'C', 'M', 'toggle', 'toggle']);
  assert.ok(hits('AltLeft', 'smoke', 'ground') && !hits('AltLeft', 'smoke', 'air'));
  applyKeys(noChoice(), {});
  assert.deepEqual([keyLabel('zoom', 'air'), pairLabel('zeroUp', 'zeroDown'), pairLabel('forward', 'back'), pairLabel('noseDown', 'noseUp', 'air'), pairLabel('powerUp', 'powerDown', 'air')], ['Right mouse', 'Wheel', 'W / S', 'W / S', 'Left Shift / Left Ctrl']);
});

test('saved settings of any age load, and nonsense in them is dropped', () => {
  const old = cleanSettings({ master: 0.3, sensitivity: 2 });
  assert.deepEqual([old.master, old.sensitivity, old.keys, old.grasps, old.reverse], [0.3, 2, noChoice(), {}, 'nose']);
  assert.deepEqual(cleanKeys({ ground: { smoke: ['KeyP', 'KeyP', 7, 'Escape', 'KeyO', 'KeyI'], nothing: ['KeyA'], drop: ['KeyA'] }, air: 3 }), { ground: { smoke: ['KeyP', 'KeyO'] }, air: {}, common: {} });
  assert.deepEqual(cleanGrasps({ sight: 'hold', zoom: 'both', fire: 'toggle' }), { sight: 'hold' });
  assert.equal(cleanSettings({ reverse: 'car' }).reverse, 'car');
  const saved = cleanSettings({ master: 0.7, keys: { air: { powerUp: ['KeyW'] } }, grasps: { map: 'toggle' }, padKeys: { ground: { smoke: ['PadX'] } }, padGrasps: { sight: 'hold' } });
  const reset = dropOldKeys(saved, undefined);
  assert.deepEqual([reset.master, reset.keys, reset.grasps, reset.padKeys, reset.padGrasps], [0.7, noChoice(), {}, noChoice(), {}]);
  assert.deepEqual(dropOldKeys(saved, KEYS_REV), saved);
});

test('one rule for wheels and tracks in reverse, both ways', () => {
  for (const wheeled of [true, false]) for (const rule of ['nose', 'car'] as const) {
    const s = new Steering(), run = (ahead: number, throttle: number) => { let out = 0; for (let i = 0; i < 60; i++) out = s.turn(1, ahead, throttle, wheeled, rule, 1 / 60); return out; };
    const nose = (steer: number, ahead: number) => (wheeled ? steer * Math.sign(ahead) : steer);
    assert.equal(nose(run(5, 1), 5), 1);
    assert.equal(nose(run(-3, -1), -3), rule === 'nose' ? 1 : -1);
    assert.equal(nose(run(-3, 0), -3), rule === 'nose' ? 1 : -1, 'rolling back without the pedal');
    assert.equal(nose(run(5, 1), 5), 1);
  }
});

test('every vehicle holds the left key from full speed through standstill into reverse without a jerk', () => {
  const DT = 1 / 60, none = new Set<number>(), map = testMap();
  for (const id of [...GROUND_IDS.ww2, ...GROUND_IDS.modern]) for (const rule of ['nose', 'car'] as const) {
    const def = getGround(id), v = makeVehicle(def), input = neutralInput(), s = new Steering(), ahead = new Vector3(), rates: [number, number][] = [];
    const run = (seconds: number, throttle: number, key: number) => {
      for (let t = 0; t < seconds; t += DT) {
        const u = ahead.set(0, 0, 1).applyQuaternion(v.quat).dot(v.vel);
        input.throttle = throttle;
        input.steer = s.turn(key, u, throttle, def.wheeled === true, rule, DT);
        stepGround(v, def, input, FIT, map, none, [], 0, DT);
        rates.push([u, v.angVel.y]);
      }
    };
    run(6, 1, 0);
    run(2, 1, 1);
    assert.ok(rates.at(-1)![1] > 0.05, `${id}: forwards the nose turns ${rates.at(-1)![1].toFixed(2)} rad/s`);
    const from = rates.length;
    run(9, -1, 1);
    const [u, end] = rates.at(-1)!, way = rates.slice(from);
    assert.ok(u < -0.8 && (rule === 'nose' ? end > 0.04 : end < -0.04), `${id} ${rule}: at ${u.toFixed(1)} m/s the nose turns ${end.toFixed(2)} rad/s`);
    let jerk = 0;
    for (let i = 6; i < way.length; i++) if (Math.abs(way[i][0]) < 2) jerk = Math.max(jerk, Math.abs(way[i][1] - way[i - 6][1]));
    assert.ok(jerk < 0.2, `${id} ${rule}: the turn changes by ${jerk.toFixed(2)} rad/s within a tenth of a second`);
    const least = Math.min(...way.map((w) => w[1]));
    assert.ok(rule === 'car' || least > -0.03, `${id}: the nose swings back by ${least.toFixed(2)} rad/s`);
  }
});
