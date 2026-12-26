import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { DEG } from '../../src/core/math.ts';
import type { AirDef } from '../../src/core/types/vehicles.ts';
import type { ShellDef } from '../../src/core/types/weapons.ts';
import type { ShellState, WorldState } from '../../src/core/types/state.ts';
import { AIR_IDS, getDef } from '../../src/content/index.ts';
import { BombCam } from '../../src/play/camera/bombCam.ts';
import { NukeView } from '../../src/play/camera/nukeView.ts';
import { blastSize, nukeAt, shockArrival } from '../../src/battle/explosions.ts';
import { stepAir } from '../../src/battle/air/index.ts';
import { stepShell } from '../../src/battle/ballistics.ts';
import { neutralInput } from '../../src/battle/match/index.ts';
import { FIT, makeVehicle, noseOf, testMap } from '../helpers/dynamics.ts';
import { NONE, DT } from '../helpers/gunner.ts';

const lens = () => new PerspectiveCamera(50, 16 / 9, 0.25, 3e4);
const inPicture = (cam: PerspectiveCamera, p: Vector3) => { cam.updateMatrixWorld(); return p.clone().project(cam); };

test('the bomb camera keeps the bomb in the picture, stops clear of the blast and shows the whole of it', () => {
  const hills = testMap({ height: (x, z) => 60 + 40 * Math.sin(x / 260) * Math.cos(z / 310) });
  const stores = new Map<string, ShellDef>();
  for (const id of [...AIR_IDS.ww2, ...AIR_IDS.modern]) for (const w of (getDef(id) as AirDef).weapons) if (w.kind === 'bombs' || w.kind === 'rockets') stores.set(w.ammo[0].shell.id, w.ammo[0].shell);
  assert.ok(stores.size >= 4);
  for (const def of stores.values()) for (const [alt, dive, speed] of [[1600, 0, 150], [500, -0.35, 190], [260, 0, 220]] as const) {
    const plane = getDef('p51d') as AirDef, v = makeVehicle(plane, { y: alt, speed, yaw: 0.7 }), cam = lens(), rig = new BombCam();
    const vel = new Vector3(Math.sin(0.7) * Math.cos(dive), Math.sin(dive), Math.cos(0.7) * Math.cos(dive)).multiplyScalar(speed);
    const s: ShellState = { id: 1, def, ownerId: v.id, team: v.team, pos: v.pos.clone(), vel, age: 0, dist: 0, targetId: null };
    const w = { shells: new Map([[1, s]]), weather: { wind: [4, 2] } } as unknown as WorldState, what = `${def.id} from ${alt} m`;
    assert.ok(rig.open(w, v, hills, noseOf(v)));
    let turned = 0, before: Quaternion | null = null, t = 0, last = 0;
    for (; w.shells.size && t < 60; t += DT) {
      stepShell(s.pos, s.vel, def, s.age, DT, [4, 2]);
      s.age += DT;
      last = rig.fallS;
      if (s.pos.y <= hills.height(s.pos.x, s.pos.z)) { w.shells.clear(); rig.onEvent({ t: 'explosion', pos: [s.pos.x, s.pos.y, s.pos.z], tntKg: def.tntKg, surface: 'dirt' }); }
      assert.ok(rig.update(w, hills, DT));
      cam.fov = rig.place(cam);
      cam.updateProjectionMatrix();
      if (before) turned = Math.max(turned, (before.angleTo(cam.quaternion) / DEG) / DT);
      before = cam.quaternion.clone();
      const seen = inPicture(cam, s.pos);
      assert.ok(seen.z < 1 && Math.abs(seen.x) < 0.75 && Math.abs(seen.y) < 0.85, `${what}: bomb at ${seen.x.toFixed(2)}, ${seen.y.toFixed(2)} after ${t.toFixed(1)} s`);
      assert.ok(cam.position.y > hills.height(cam.position.x, cam.position.z) + 3.9, `${what}: camera in the ground`);
    }
    const size = blastSize(def.tntKg), far = cam.position.distanceTo(rig.hit);
    assert.ok(last < 0.4 && rig.fallS === 0, `${what}: ${last.toFixed(1)} s left at the hit`);
    assert.ok(far > size.dustM && far < Math.max(size.dustM * 3, rig.speed * 0.27) + 60, `${what}: ${far.toFixed(0)} m from a blast of ${size.dustM.toFixed(0)} m`);
    assert.ok(turned < 110, `${what}: turned ${turned.toFixed(0)} deg/s`);
    let after = 0;
    while (rig.update(w, hills, DT)) after += DT, rig.place(cam);
    assert.ok(after > size.riseS + 1 && after < size.riseS + 1.5, `${what}: stayed ${after.toFixed(1)} s`);
    const top = inPicture(cam, rig.hit.clone().setY(rig.hit.y + size.columnM)), foot = inPicture(cam, rig.hit);
    assert.ok(top.y < 1 && foot.y > -0.9, `${what}: column from ${foot.y.toFixed(2)} to ${top.y.toFixed(2)}`);
  }
});

test('while the bomb camera watches, the aircraft comes out of its dive and stays clear of the ground', () => {
  const map = testMap({ height: (x, z) => 80 + 70 * Math.sin(x / 700) * Math.cos(z / 640) });
  for (const id of [...AIR_IDS.ww2, ...AIR_IDS.modern]) {
    const def = getDef(id) as AirDef, v = makeVehicle(def, { y: 900, speed: def.cornerMs }), input = neutralInput(), rig = new BombCam();
    v.grounded = false;
    v.quat.setFromAxisAngle(new Vector3(1, 0, 0), def.cls === 'bomber' ? 0.12 : 0.6);
    v.vel.copy(noseOf(v)).multiplyScalar(def.cornerMs);
    let low = Infinity;
    for (let t = 0; t < 20; t += DT) {
      rig.fly(v, def, map, 0.9, input);
      stepAir(v, def, input, FIT, map, DT, NONE);
      low = Math.min(low, v.pos.y - map.height(v.pos.x, v.pos.z));
    }
    assert.ok(low > 60 && Math.abs(v.vel.y) < Math.max(1, v.vel.length() * 0.15), `${id}: lowest ${low.toFixed(0)} m, sinking ${(-v.vel.y).toFixed(0)} m/s`);
  }
});

test('the nuke view holds the whole cloud and the ground below it on hills, wherever the bomb falls', () => {
  const map = testMap({ height: (x, z) => 120 + 110 * Math.sin(x / 520) * Math.cos(z / 610) });
  for (const [x, z] of [[0, 0], [1500, -900], [-1700, 1700], [300, 1650]] as const) for (const sun of [[0.7, 0.4, 0.6], [-0.5, 0.1, 0.8]] as const) {
    const view = new NukeView(), cam = lens(), y = map.height(x, z), what = `${x}, ${z}`;
    view.start([x, y + 60, z], map, new Vector3(...sun));
    let before: Vector3 | null = null;
    for (let t = 0; t < 22; t += DT) {
      cam.fov = view.place(cam, map, DT);
      cam.updateProjectionMatrix();
      const n = nukeAt(view.t), top = inPicture(cam, new Vector3(x, y + n.topM, z)), foot = inPicture(cam, new Vector3(x, y, z)), side = new Vector3(1, 0, 0).applyQuaternion(cam.quaternion).multiplyScalar(n.halfM), wide = inPicture(cam, new Vector3(x, y + n.heightM, z).add(side));
      assert.ok(top.y < 0.82 && foot.y > -0.97 && Math.abs(wide.x) < 0.95, `${what} at ${t.toFixed(1)} s: top ${top.y.toFixed(2)}, foot ${foot.y.toFixed(2)}, side ${wide.x.toFixed(2)}`);
      assert.ok(cam.position.y > map.height(cam.position.x, cam.position.z) + 11, `${what}: camera ${(cam.position.y - map.height(cam.position.x, cam.position.z)).toFixed(0)} m up`);
      if (before) assert.ok(before.distanceTo(cam.position) / DT < 160, `${what}: camera at ${(before.distanceTo(cam.position) / DT).toFixed(0)} m/s`);
      before = cam.position.clone();
    }
    assert.ok(shockArrival(1700) < 5);
    const first = new NukeView();
    first.start([x, y + 60, z], map, new Vector3(...sun));
    first.place(cam, map, DT);
    const flash = new Vector3(x, y + 60, z), on = new Vector3();
    for (let k = 0; k <= 1; k += 0.01) { on.copy(cam.position).lerp(flash, k); assert.ok(on.y > map.height(on.x, on.z), `${what}: a hill hides the flash`); }
  }
});
