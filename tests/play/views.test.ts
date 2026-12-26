import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { DEG } from '../../src/core/math.ts';
import type { AirDef, GroundDef } from '../../src/core/types/vehicles.ts';
import type { ShellDef } from '../../src/core/types/weapons.ts';
import type { ShellState, WorldState } from '../../src/core/types/state.ts';
import { AIR_IDS, GROUND_IDS, getDef, getGround } from '../../src/content/index.ts';
import { impactPoint } from '../../src/play/sights/airSight.ts';
import { BombCam } from '../../src/play/camera/bombCam.ts';
import { Bombsight, fallTime } from '../../src/play/sights/bombsight.ts';
import { Feel } from '../../src/play/camera/feel.ts';
import { GroundView, gunPose, sightFov, type Rays, type Seat } from '../../src/play/camera/groundView.ts';
import { holdCourse } from '../../src/play/input/holdCourse.ts';
import { NukeView } from '../../src/play/camera/nukeView.ts';
import { blastSize, nukeAt, shockArrival } from '../../src/battle/explosions.ts';
import { stepAir } from '../../src/battle/air/index.ts';
import { predictImpact, stepShell } from '../../src/battle/ballistics.ts';
import { stepGround } from '../../src/battle/ground/index.ts';
import { neutralInput } from '../../src/battle/match/index.ts';
import { FIT, makeVehicle, noseOf, testMap } from '../helpers/dynamics.ts';

const NONE: ReadonlySet<number> = new Set<number>(), DT = 1 / 60;
const GROUND = [...GROUND_IDS.ww2, ...GROUND_IDS.modern].map(getGround);
const WALL_M = 500;
const arena: Rays = {
  cast: (from, dir, max) => {
    const a = dir.x ** 2 + dir.z ** 2, b = from.x * dir.x + from.z * dir.z, wall = (-b + Math.sqrt(b * b - a * (from.x ** 2 + from.z ** 2 - WALL_M ** 2))) / a, ground = dir.y < 0 ? from.y / -dir.y : Infinity, d = Math.min(wall, ground);
    return d <= max ? d : -1;
  },
  height: () => 0,
  wall: (_from, _dir, max) => max,
};
const at = (deg: number) => new Vector3(Math.sin(deg * DEG) * WALL_M, 6, Math.cos(deg * DEG) * WALL_M);

function crew(def: GroundDef, moving = 0) {
  const v = makeVehicle(def), view = new GroundView(new Vector3(0, 0, 1), new Vector3(0, 0, 1), arena), map = testMap(), input = neutralInput();
  view.reset(v, def);
  let seat: Seat = 'chase';
  const pos = new Vector3(), quat = new Quaternion(), out = new Vector3();
  const self = {
    v, view, get seat() { return seat; },
    lookAt(p: Vector3) { for (let i = 0; i < 6; i++) { view.focus(seat, v, def, out); view.place(seat, v, def, 3, pos, quat); view.look.copy(p).sub(pos).normalize(); } },
    run(s: number, bino = false) {
      for (let i = 0; i < s / DT; i++) {
        seat = view.raise(bino, seat, v, def);
        view.turn(seat, 0, 0, 3, v, def, DT);
        input.throttle = moving;
        input.aim.copy(view.command(seat, false, v, def));
        stepGround(v, def, input, FIT, map, NONE, [], 0, DT);
      }
    },
    shift() { seat = view.toggleSight(seat, v, def); },
    seen() { return view.focus(seat, v, def, out) < 0 ? null : out.clone(); },
    gunOff(p: Vector3) { return view.sightDir(v, def, out).angleTo(p.clone().sub(v.pos)) / DEG; },
  };
  return self;
}
const near = (p: Vector3 | null, q: Vector3, m: number, what: string) => assert.ok(p && p.distanceTo(q) < m, `${what}: ${p ? p.toArray().map((x) => x.toFixed(1)).join(', ') : 'sky'} instead of ${q.toArray().join(', ')}`);

test('binoculars raised in the sight show the same point and lowering them brings the sight back on it', () => {
  for (const def of GROUND) {
    const c = crew(def), target = at(2);
    c.lookAt(target);
    c.run(6);
    c.shift();
    c.run(3);
    assert.equal(c.seat, 'sight');
    const before = c.seen();
    near(before, target, 1.5, `${def.id} sight`);
    c.run(DT, true);
    assert.equal(c.seat, 'binocular');
    near(c.seen(), before!, 0.5, `${def.id} binoculars`);
    c.lookAt(at(-50));
    c.run(2, true);
    assert.ok(c.gunOff(target) < 1.5, `${def.id}: the gun left its target by ${c.gunOff(target).toFixed(1)} deg`);
    c.run(1);
    assert.equal(c.seat, 'sight');
    near(c.seen(), before!, 1.5, `${def.id} back in the sight`);
  }
});

test('the sight opened from binoculars turns the gun onto the point seen in them, and B has to be pressed again', () => {
  for (const def of GROUND) {
    const lim = def.turret.yawLimit, a = (lim ? Math.min(8, lim[1] * 0.7) : 70), target = at(a), c = crew(def);
    c.run(1, true);
    c.lookAt(target);
    c.run(0.5, true);
    c.shift();
    assert.equal(c.seat, 'sight');
    c.run(70 / def.turret.traverseDegS + 6, true);
    assert.equal(c.seat, 'sight', `${def.id}: a B still held reopened the binoculars`);
    near(c.seen(), target, 1.5, def.id);
    c.run(DT);
    c.run(DT, true);
    assert.equal(c.seat, 'binocular');
  }
});

test('a click in the binoculars turns the gun there, and it stays there when they come down', () => {
  for (const def of GROUND) for (const sight of [false, true]) {
    const lim = def.turret.yawLimit, target = at(lim ? Math.min(8, lim[1] * 0.7) : 60), c = crew(def), s = 60 / def.turret.traverseDegS + 5;
    c.run(1);
    if (sight) c.shift();
    c.run(1, true);
    c.lookAt(target);
    c.view.layOn(c.v, def);
    c.lookAt(at(-30));
    c.run(s, true);
    assert.ok(c.gunOff(target) < 1.5, `${def.id}: the gun is ${c.gunOff(target).toFixed(1)} deg off after the click`);
    if (!sight) continue;
    c.run(1);
    assert.equal(c.seat, 'sight');
    near(c.seen(), target, 1.5, `${def.id} back in the sight`);
  }
});

test('a click in the binoculars lays the gun on close points as well', () => {
  for (const def of GROUND) for (const m of [25, 45, 90]) {
    const lim = def.turret.yawLimit, a = (lim ? Math.min(8, lim[1] * 0.7) : 40) * DEG, p = new Vector3(Math.sin(a) * m, 2, Math.cos(a) * m), c = crew(def), rays = arena.cast, eye = new Vector3(), quat = new Quaternion();
    c.run(0.5);
    c.shift();
    c.run(DT, true);
    p.add(c.v.pos);
    c.lookAt(p);
    arena.cast = (from) => from.distanceTo(p);
    c.view.layOn(c.v, def);
    arena.cast = rays;
    c.run(60 / def.turret.traverseDegS + 5, true);
    c.run(1);
    assert.equal(c.seat, 'sight');
    c.view.place('sight', c.v, def, 3, eye, quat);
    const off = new Vector3(0, 0, -1).applyQuaternion(quat).angleTo(p.clone().sub(eye)) / DEG;
    assert.ok(off < 0.3, `${def.id}: point ${m} m away, ${off.toFixed(2)} deg off`);
  }
});

test('the sight finds close points too: on any side, on a slope and with the sight set to a distance', () => {
  for (const def of GROUND) for (const m of [10, 25, 60]) for (const deg of [-150, -70, 8, 100]) for (const zero of [0, 800]) {
    const lim = def.turret.yawLimit;
    if (lim && (deg < lim[0] + 3 || deg > lim[1] - 3)) continue;
    const c = crew(def), { v, view } = c, eye = new Vector3(), quat = new Quaternion();
    v.quat.setFromAxisAngle(new Vector3(0.6, 0, 0.8), 0.07);
    view.zeroM = zero;
    const p = new Vector3(Math.sin(deg * DEG) * m, 2.4, Math.cos(deg * DEG) * m).add(v.pos), rays = arena.cast;
    c.run(DT, true);
    view.look.copy(p).sub(v.pos).addScaledVector(new Vector3(0, 1, 0), -def.dims[1] - 0.45).normalize();
    arena.cast = (from) => from.distanceTo(p);
    c.shift();
    arena.cast = rays;
    for (let i = 0; i < 3; i++) {
      const bore = view.look.clone().applyQuaternion(quat.copy(v.quat).invert()), up = view.sightDir(v, def, eye).applyQuaternion(quat);
      v.turretYaw += Math.atan2(bore.x, bore.z) - Math.atan2(up.x, up.z);
      v.gunPitch += Math.asin(bore.y) - Math.asin(up.y);
    }
    view.place('sight', v, def, 3, eye, quat);
    const off = new Vector3(0, 0, -1).applyQuaternion(quat).angleTo(p.clone().sub(eye)) / DEG;
    assert.ok(off < 0.15, `${def.id}: point ${m} m away at ${deg} deg, set to ${zero} m: ${off.toFixed(2)} deg off`);
  }
});

test('from the outside view binoculars keep the point both ways, and so does leaving the sight', () => {
  const def = getGround('t34_85'), c = crew(def), p = at(8), q = at(-19);
  c.lookAt(p);
  c.run(DT, true);
  near(c.seen(), p, 0.5, 'raised');
  c.lookAt(q);
  c.run(1, true);
  c.run(DT);
  assert.equal(c.seat, 'chase');
  near(c.seen(), q, 1, 'lowered');
  c.run(12);
  c.shift();
  c.run(3);
  c.shift();
  near(c.seen(), q, 1.5, 'sight closed');
});

test('a gun kept on its point by the binoculars follows it from a moving vehicle', () => {
  const c = crew(getGround('m1a2'), 0.5), target = at(60);
  c.lookAt(target);
  c.run(4);
  c.run(8, true);
  assert.ok(c.v.pos.length() > 40, `only drove ${c.v.pos.length().toFixed(0)} m`);
  assert.ok(c.gunOff(target) < 2, `${c.gunOff(target).toFixed(1)} deg off`);
});

test('in the sight the mouse stays inside the picture, and a target the gun cannot reach is let go', () => {
  const def = getGround('jagdpanther'), c = crew(def);
  c.lookAt(at(90));
  c.shift();
  c.run(8);
  const lim = sightFov(3) * DEG * 0.42, off = c.view.sightDir(c.v, def, new Vector3()).angleTo(c.view.look);
  assert.ok(off < lim * 1.05, `look is ${(off / DEG).toFixed(1)} deg from the gun, the picture ends at ${(lim / DEG).toFixed(1)}`);
});

test('an aircraft left alone levels out, clears the hills ahead and stays inside the battle', () => {
  const hills = testMap({ height: (x, z) => 180 * (1 + Math.sin(x / 700) * Math.cos(z / 900)) });
  const map = { ...hills, airHalf: 6000 };
  for (const id of [...AIR_IDS.ww2, ...AIR_IDS.modern]) {
    const def = getDef(id) as AirDef, v = makeVehicle(def, { y: 1100, speed: def.cornerMs, yaw: 0.7 }), input = neutralInput();
    v.grounded = false;
    v.vel.y = -def.cornerMs * 0.25;
    v.quat.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.9));
    let low = Infinity;
    for (let t = 0; t < 90; t += DT) {
      holdCourse(v, def, map, 0.6, input);
      const s = stepAir(v, def, input, FIT, map, DT, NONE);
      assert.ok(!s.crashed && !s.breakup, `${id} was lost after ${t.toFixed(0)} s`);
      low = Math.min(low, v.pos.y - map.height(v.pos.x, v.pos.z));
      if (t > 25 && Math.max(Math.abs(v.pos.x), Math.abs(v.pos.z)) < 3000) assert.ok(Math.abs(noseOf(v).y) < 0.45, `${id} nose at ${noseOf(v).y.toFixed(2)}`);
    }
    assert.ok(low > 45, `${id} came down to ${low.toFixed(0)} m`);
    assert.ok(Math.max(Math.abs(v.pos.x), Math.abs(v.pos.z)) < 6000, `${id} left the battle`);
  }
});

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

test('knocks move the camera a little and never for long, and the setting turns them off', () => {
  const def = GROUND.find((d) => d.id === 'tiger1')!, v = makeVehicle(def), cam = lens(), gun = def.weapons[0].ammo[0].shell;
  const run = (fps: number, strength: number, s: number, shake: (t: number) => number) => {
    const feel = new Feel(), seen = { far: 0, tilt: 0, end: 0 };
    feel.update(1 / fps, v, def, 0, [0, 0]);
    feel.shot(gun, [0, 0, 1]);
    v.vel.set(0, 3, 0);
    for (let t = 0; t < s; t += 1 / fps) {
      if (t > 0.05) v.vel.set(0, 0, 0);
      feel.update(1 / fps, v, def, shake(t), [0, 0]);
      cam.position.set(0, 0, 0);
      cam.quaternion.identity();
      feel.apply(cam, 'chase', 1, strength);
      seen.end = cam.position.length() + cam.quaternion.angleTo(new Quaternion());
      seen.far = Math.max(seen.far, cam.position.length());
      seen.tilt = Math.max(seen.tilt, cam.quaternion.angleTo(new Quaternion()) / DEG);
    }
    v.vel.set(0, 0, 0);
    return seen;
  };
  for (const fps of [30, 60, 144]) {
    const hard = run(fps, 1, 2, (t) => 1.6 * Math.exp(-3 * t)), knock = run(fps, 1, 1, () => 0);
    assert.ok(hard.far < 0.7 && hard.tilt < 1.8, `${fps} fps: moved ${hard.far.toFixed(2)} m, tilted ${hard.tilt.toFixed(2)} deg`);
    assert.ok(knock.far > 0.02 && knock.tilt > 0.15 && knock.end < 0.001, `${fps} fps: a shot moves ${knock.far.toFixed(3)} m, ${knock.tilt.toFixed(2)} deg, ${knock.end.toFixed(5)} left after a second`);
  }
  const none = run(60, 0, 1, () => 1.6);
  assert.deepEqual([none.far, none.tilt], [0, 0]);
});

const outside = (def: GroundDef, rays: Rays = arena) => {
  const v = makeVehicle(def), view = new GroundView(new Vector3(0, 0, 1), new Vector3(0, 0, 1), rays), pos = new Vector3(), quat = new Quaternion(), out = new Vector3();
  view.reset(v, def);
  const after = (s: number, free = false) => { for (let t = 0; t < s; t += DT) { view.turn('chase', 0, 0, 1, v, def, DT, free); view.command('chase', free, v, def); } view.place('chase', v, def, 1, pos, quat); return pos; };
  return { v, view, pos, quat, out, after };
};

test('the outside camera stays in front of a wall behind the vehicle and eases back once it is clear', () => {
  const rays: Rays & { back: number } = { ...arena, back: 6, wall: (_from, _dir, max) => Math.min(max, rays.back) };
  for (const def of GROUND) {
    rays.back = 6;
    const c = outside(def, rays), away = () => Math.hypot(c.pos.x - c.v.pos.x, c.pos.z - c.v.pos.z);
    c.after(0.25);
    assert.ok(away() < 6, `${def.id}: ${away().toFixed(1)} m from the vehicle, the wall is at 6`);
    rays.back = 1;
    c.after(1);
    assert.ok(c.pos.y - c.v.pos.y > def.dims[1] + 0.3, `${def.id}: camera inside the vehicle`);
    rays.back = Infinity;
    c.after(0.1);
    const soon = away();
    c.after(3);
    assert.ok(soon < c.view.camDist * 0.6 && Math.abs(away() - c.view.camDist) < 0.15, `${def.id}: ${soon.toFixed(1)} m, then ${away().toFixed(1)} of ${c.view.camDist.toFixed(1)}`);
  }
});

test('the wheel goes from just over the turret roof to well under 32 m, and the camera never enters the vehicle or the ground', () => {
  for (const def of GROUND) {
    const c = outside(def), [w, h, l] = def.dims, slope = new Quaternion().setFromAxisAngle(new Vector3(0.6, 0, 0.8), 0.25), local = new Vector3();
    c.view.slide(40, def);
    c.after(1.5);
    const far = c.pos.distanceTo(c.v.pos);
    assert.ok(far > 9 && far < 18.5, `${def.id}: farthest ${far.toFixed(1)} m`);
    c.view.slide(-60, def);
    c.after(1.5);
    const near = local.copy(c.pos).sub(c.v.pos), dish = def.modules.find((m) => m.id === 'radar_search'), back = def.turret.pivot[2] - near.z;
    assert.ok((dish ? back < -dish.center[2] - 1.2 : Math.abs(back - c.view.camDist) < 0.1) && near.y - h < 1.2 && near.y > h + 0.5, `${def.id}: nearest ${near.toArray().map((x) => x.toFixed(1)).join(', ')}`);
    for (const tilt of [new Quaternion(), slope]) for (let n = 0; n < 16; n++) {
      c.v.quat.copy(tilt);
      for (let yaw = 0; yaw < 360; yaw += 30) for (const pitch of [-50, -20, 0, 15, 35, 65]) {
        c.view.look.set(Math.sin(yaw * DEG) * Math.cos(pitch * DEG), Math.sin(pitch * DEG), Math.cos(yaw * DEG) * Math.cos(pitch * DEG));
        c.after(DT);
        local.copy(c.pos).sub(c.v.pos).applyQuaternion(tilt.clone().invert());
        const over = Math.abs(local.x) < w / 2 + 0.2 && Math.abs(local.z) < l / 2 + 0.2;
        assert.ok(!over || local.y > h + 0.3, `${def.id}: ${local.toArray().map((x) => x.toFixed(2)).join(', ')} at ${yaw}/${pitch} deg, ${c.view.camDist.toFixed(1)} m`);
        if (dish) {
          const swept = Math.hypot(local.x - dish.center[0], local.z - def.turret.pivot[2] - dish.center[2]) < dish.size[0] / 2 + 0.1 && local.y < def.turret.pivot[1] + dish.center[1] + dish.size[1] / 2 + 0.2;
          assert.ok(!swept, `${def.id}: the radar turns through the camera at ${yaw}/${pitch} deg, ${c.view.camDist.toFixed(1)} m`);
        }
        assert.ok(c.pos.y > 0.69, `${def.id}: camera ${c.pos.y.toFixed(2)} m over the ground`);
      }
      c.view.slide(1, def);
      for (let i = 0; i < 20; i++) c.after(DT);
    }
  }
});

test('looking around leaves the aim on its point, also from a moving vehicle, and swings back to it', () => {
  for (const def of GROUND) {
    const c = outside(def), target = at(6);
    for (let i = 0; i < 8; i++) { c.view.place('chase', c.v, def, 1, c.pos, c.quat); c.view.look.copy(target).sub(c.pos).normalize(); }
    c.after(1);
    near(c.view.focus('chase', c.v, def, c.out) < 0 ? null : c.out, target, 1.5, def.id);
    for (let i = 0; i < 60; i++) {
      c.view.turn('chase', 0.03, 0.004, 1, c.v, def, DT, true);
      c.view.command('chase', true, c.v, def);
      c.v.pos.x += 0.2;
      const off = c.view.aim.angleTo(target.clone().sub(gunPose(c.v, def).pos)) / DEG;
      assert.ok(off < 0.35, `${def.id}: aim ${off.toFixed(2)} deg off after ${i} frames`);
    }
    assert.ok(c.view.gaze.angleTo(c.view.look) / DEG > 80, `${def.id}: the camera turned ${(c.view.gaze.angleTo(c.view.look) / DEG).toFixed(0)} deg`);
    c.after(2);
    assert.equal(c.view.astray, false);
    near(c.view.focus('chase', c.v, def, c.out) < 0 ? null : c.out, target, 1.5, `${def.id} after letting go`);
  }
});

test('from the sight a look outside comes back to the same point, and not to a sight given up meanwhile', () => {
  for (const def of GROUND) {
    const c = crew(def), target = at(3);
    c.lookAt(target);
    c.run(6);
    c.shift();
    c.run(3);
    const before = c.seen()!;
    let seat = c.view.peek(true, 'sight', c.v, def);
    assert.equal(seat, 'chase');
    for (let i = 0; i < 40; i++) { seat = c.view.peek(true, seat, c.v, def); c.view.turn(seat, 0.05, 0, 1, c.v, def, DT, true); c.view.command(seat, true, c.v, def); }
    seat = c.view.peek(false, seat, c.v, def);
    assert.equal(seat, 'sight');
    near(c.view.focus('sight', c.v, def, new Vector3()) < 0 ? null : c.seen(), before, 1.5, def.id);
    assert.ok(c.view.look.angleTo(before.clone().sub(gunPose(c.v, def).pos)) / DEG < 0.5);
    seat = c.view.peek(true, 'sight', c.v, def);
    c.view.leaveSight();
    assert.equal(c.view.peek(false, seat, c.v, def), 'chase');
  }
});
