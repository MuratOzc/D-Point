import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { DEG } from '../../src/core/math.ts';
import type { AirDef } from '../../src/core/types/vehicles.ts';
import { AIR_IDS, getDef } from '../../src/content/index.ts';
import { impactPoint } from '../../src/play/sights/airSight.ts';
import { Bombsight, fallTime } from '../../src/play/sights/bombsight.ts';
import { stepAir } from '../../src/battle/air/index.ts';
import { predictImpact, stepShell } from '../../src/battle/ballistics.ts';
import { neutralInput } from '../../src/battle/match/index.ts';
import { FIT, makeVehicle, noseOf, testMap } from '../helpers/dynamics.ts';
import { NONE, DT } from '../helpers/gunner.ts';

const BOMBERS = [...AIR_IDS.ww2, ...AIR_IDS.modern].map((id) => getDef(id) as AirDef).filter((d) => d.cls === 'bomber');
test('through the bombsight a bomber steers its falling point over the mark, level and without steep turns', () => {
  const map = testMap({ height: () => 40 }), wind = [6, -3] as const;
  for (const def of BOMBERS) for (const [side, along] of [[250, 2600], [-420, 3400], [0, 1800]] as const) {
    const v = makeVehicle(def, { y: 1800, speed: def.cornerMs * 1.2, yaw: 0.4 }), input = neutralInput(), sight = new Bombsight(), strike = new Vector3();
    const w = def.weapons.find((k) => k.kind === 'bombs')!, st = { ammo: w.ammo.map((a) => a.count), loaded: 0, next: 0, reload: 0, reloadTotal: 0, magazine: 0, muzzle: 0 };
    v.grounded = false;
    const see = (dt: number) => { impactPoint(map, v, w, st, w.ammo[0].shell, strike, wind); sight.update(v, strike, dt); };
    sight.open(v, 40);
    for (let t = 0; t < 4; t += DT) { see(DT); sight.fly(v, def, map, 0.9, input); stepAir(v, def, input, FIT, map, DT, NONE); }
    const track = new Vector3(v.vel.x, 0, v.vel.z).normalize(), right = new Vector3().crossVectors(track, new Vector3(0, 1, 0)), start = v.pos.y;
    sight.zoom = 1;
    const px = 1000 / (2 * sight.field(v));
    sight.steer(side * px, Math.min(along, sight.field(v) * 1.6) * px, 0, 1000, v, map);
    const goal = sight.mark.clone();
    assert.ok(Math.abs(goal.clone().sub(sight.hit).dot(right) - side) < 1);
    let miss = Infinity, bank = 0, high = 0;
    for (let t = 0; t < 60 && sight.marked; t += DT) {
      see(DT);
      sight.fly(v, def, map, 0.9, input);
      stepAir(v, def, input, FIT, map, DT, NONE);
      miss = Math.min(miss, Math.hypot(strike.x - goal.x, strike.z - goal.z));
      bank = Math.max(bank, Math.acos(Math.min(1, new Vector3(0, 1, 0).applyQuaternion(v.quat).y)) / DEG);
      high = Math.max(high, Math.abs(v.pos.y - start));
    }
    const what = `${def.id} ${side} m aside: missed by ${miss.toFixed(0)} m, banked ${bank.toFixed(0)} deg, height changed ${high.toFixed(0)} m`;
    assert.ok(miss < 20 && bank < 50 && high < 60, what);
    assert.equal(sight.marked, false, `${def.id} never passed the mark`);
  }
});

test('the bombsight looks straight down with the track up and keeps cross and mark in the picture', () => {
  const map = testMap(), def = BOMBERS[0], v = makeVehicle(def, { y: 2000, speed: 110, yaw: 1.1 }), sight = new Bombsight(), pos = new Vector3(), quat = new Quaternion();
  const strike = v.pos.clone().addScaledVector(noseOf(v), 1500).setY(0);
  sight.open(v, 0);
  sight.update(v, strike, DT);
  sight.steer(90, 5000, 0, 1000, v, map);
  for (let i = 0; i < 200; i++) sight.update(v, strike, DT);
  const cam = new PerspectiveCamera(sight.place(v, pos, quat), 1, 1, 1e4);
  cam.position.copy(pos);
  cam.quaternion.copy(quat);
  cam.updateMatrixWorld();
  const cross = sight.hit.clone().project(cam), mark = sight.mark.clone().project(cam);
  assert.ok(Math.abs(cross.x) < 1e-6 && cross.y < -0.7 && cross.y > -0.85, `cross at ${cross.x.toFixed(3)}, ${cross.y.toFixed(3)}`);
  assert.ok(mark.x > 0.1 && mark.y > 0.7 && mark.y < 0.85, `mark at ${mark.x.toFixed(3)}, ${mark.y.toFixed(3)}`);
  assert.ok(cam.getWorldDirection(new Vector3()).y < -0.9999);
});

test('fall time agrees with the predicted hit', () => {
  const map = testMap(), shell = BOMBERS[0].weapons.find((k) => k.kind === 'bombs')!.ammo[0].shell, from = new Vector3(0, 2500, 0), vel = new Vector3(30, 5, 100), hit = new Vector3();
  assert.ok(predictImpact(map, from, vel, shell, hit, 60, [5, 0]));
  const t = fallTime(from, vel, shell, 0, [5, 0]), p = from.clone(), u = vel.clone();
  for (let s = 0; s < t; s += 0.01) stepShell(p, u, shell, s, 0.01, [5, 0]);
  assert.ok(p.distanceTo(hit) < 4, `${p.distanceTo(hit).toFixed(1)} m apart after ${t.toFixed(1)} s`);
});
