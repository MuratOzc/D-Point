import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { DeathFilm, Stance } from '../../src/core/types/hits.ts';
import type { MapId, V3, VehicleId } from '../../src/core/types/ids.ts';
import { getDef } from '../../src/content/index.ts';
import { WRECK_S } from '../../src/play/camera/film.ts';
import { KillCam } from '../../src/play/camera/killCam.ts';
import { flightTime } from '../../src/battle/ballistics.ts';
import type { GameMap } from '../../src/world/map.ts';
import { createMap } from '../helpers/maps.ts';

const NONE: ReadonlySet<number> = new Set(), STEP = 1 / 60;
const V = (p: V3) => new Vector3(...p);
const stance = (pos: V3, toward: Vector3, vel: V3 = [0, 0, 0]): Stance => {
  const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(toward.x - pos[0], toward.z - pos[2]));
  return { pos, quat: [q.x, q.y, q.z, q.w], vel, turretYaw: 0, gunPitch: 0 };
};
function shot(from: Vector3, to: Vector3, by: VehicleId, victim: DeathFilm['victim'], shooter: DeathFilm['shooter']): DeathFilm {
  const shell = getDef(by).weapons[0].ammo[0].shell, r = from.distanceTo(to), T = flightTime(shell, r), path: DeathFilm['path'] = [];
  for (let i = 0; i <= 14; i++) {
    const t = (T * i) / 14, p = from.clone().lerp(to, i / 14);
    p.y += 4.905 * t * (T - t);
    path.push([t, p.x, p.y, p.z]);
  }
  return { why: 'shot', cause: 'ammo', by: { id: 'r', name: 'Red', team: 'red', def: by, weapon: shell.name }, shooter, victim, path, report: null, lateS: 0 };
}
function duels(map: GameMap, n: number): [Vector3, Vector3][] {
  const out: [Vector3, Vector3][] = [], a = new Vector3(), b = new Vector3(), dir = new Vector3();
  for (let i = 0; i < 40_000 && out.length < n; i++) {
    const x = Math.sin(i * 12.9898) * map.groundHalf * 0.8, z = Math.sin(i * 78.233) * map.groundHalf * 0.8, az = i * 2.4, r = 60 + ((i * 97) % 1100);
    a.set(x, map.height(x, z), z);
    b.set(x + Math.sin(az) * r, 0, z + Math.cos(az) * r);
    b.y = map.height(b.x, b.z);
    if (Math.max(Math.abs(b.x), Math.abs(b.z)) > map.groundHalf || Math.min(a.y, b.y) < map.waterLevel + 0.5) continue;
    const f = a.clone().setY(a.y + 2.1), t = b.clone().setY(b.y + 1.1), d = f.distanceTo(t);
    dir.copy(t).sub(f).normalize();
    if (map.raycastTerrain(f, dir, d) >= 0 || map.raycastProps(f, dir, d, NONE, true) || map.queryProps(a.x, a.z, 5, []).length || map.queryProps(b.x, b.z, 5, []).length) continue;
    out.push([a.clone(), b.clone()]);
  }
  return out;
}
interface Report { under: number; inside: number; jump: number; turn: number; lost: number; top: number; jerk: number; }
function watch(cam: KillCam, map: GameMap): Report {
  const eye = new PerspectiveCamera(40, 16 / 9), last = new Vector3(), way = new Vector3(), p = new Vector3(), look = new Vector3(), was = new Vector3(), out: Report = { under: 0, inside: 0, jump: 0, turn: 0, lost: 0, top: 0, jerk: 0 };
  let speed = 0;
  while (!cam.survey());
  for (let t = 0, first = true, flown = 0; t <= cam.end; t += STEP, first = false) {
    eye.fov = cam.place(eye, t);
    eye.updateMatrixWorld();
    eye.updateProjectionMatrix();
    const e = eye.position, s = cam.flown(t);
    if (e.y < map.height(e.x, e.z, e.y + 1) + 0.4) out.under++;
    for (const [dx, dy, dz] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const) {
      const d = p.set(dx, dy, dz), hits = [map.raycastProps(e, d, 40, NONE), map.raycastProps(e, d, 40, NONE, 'soft')];
      if (hits.some((h) => h && h.dist <= 0)) { out.inside++; break; }
    }
    eye.getWorldDirection(look);
    if (!first) {
      const v = e.distanceTo(last) / STEP;
      out.top = Math.max(out.top, v);
      out.jerk = Math.max(out.jerk, Math.abs(v - speed));
      speed = v;
      out.jump = Math.max(out.jump, e.distanceTo(last) - (s - flown));
      out.turn = Math.max(out.turn, look.angleTo(was));
    }
    if (cam.round(t, p, way)) { const q = p.clone().project(eye); if (q.z > 1 || Math.abs(q.x) > 1 || Math.abs(q.y) > 1) out.lost++; }
    last.copy(e);
    was.copy(look);
    flown = s;
  }
  return out;
}

for (const id of ['valley', 'city', 'snow', 'coast', 'desert'] as MapId[]) test(`one flowing camera from the gun to the tank, never in the ground or in a tree: ${id}`, async () => {
  const map = await createMap(id, 7), list = duels(map, 24), sum = { under: 0, inside: 0, lost: 0, frames: 0 };
  assert.ok(list.length >= 12, `${list.length} duels`);
  for (const [a, b] of list) {
    const from = a.clone().setY(a.y + 2.1).lerp(b, 4 / a.distanceTo(b)), victim = stance([b.x, b.y, b.z], new Vector3(b.x + 50, 0, b.z));
    const cam = new KillCam(shot(from, b.clone().setY(b.y + 1.1), 'tiger1', victim, { ...stance([a.x, a.y, a.z], b), weapon: 0 }), 't34_85', map, NONE), r = watch(cam, map), where = `${id} ${a.toArray().map(Math.round)} to ${b.toArray().map(Math.round)}`;
    const all = cam.end + WRECK_S, last = cam.flown(cam.hitAt) - cam.flown(cam.hitAt - 1), before = cam.flown(cam.hitAt - 1) - cam.flown(cam.hitAt - 2);
    if (process.env.TELL) console.log(`${where}: ${all.toFixed(1)} s, flight ${(cam.hitAt - cam.fireAt).toFixed(1)} s, last second ${last.toFixed(0)} m, before ${before.toFixed(0)} m, camera ${r.top.toFixed(0)} m/s, change ${r.jerk.toFixed(1)}, turn ${r.turn.toFixed(3)}, jump ${r.jump.toFixed(1)}, lost ${r.lost}`);
    assert.ok(all > 13 && all < 15, `${where}: ${all} s`);
    assert.ok(last < 50 && last < before * 0.45, `${where}: ${last.toFixed(0)} m in the last second, ${before.toFixed(0)} m in the one before`);
    assert.ok(r.jump < 1.2 + r.top / 200, `${where}: jumps ${r.jump.toFixed(1)} m in one frame`);
    assert.ok(r.top < 1.1 * a.distanceTo(b) + 40 && r.jerk < 4 + r.top * 0.06, `${where}: the camera reaches ${r.top.toFixed(0)} m/s and changes by ${r.jerk.toFixed(1)} m/s in one frame`);
    assert.ok(r.turn < 0.06, `${where}: turns ${r.turn.toFixed(2)} rad in one frame`);
    sum.under += r.under; sum.inside += r.inside; sum.lost += r.lost; sum.frames += cam.end / STEP;
  }
  assert.equal(sum.under, 0, 'never in the ground');
  assert.ok(sum.inside / sum.frames < 0.002, `${sum.inside} of ${Math.round(sum.frames)} pictures inside something`);
  assert.ok(sum.lost / sum.frames < 0.01, `the shell is out of the picture in ${sum.lost} of ${Math.round(sum.frames)}`);
});

test('aircraft, falling shells, short ways and collisions have their own films', async () => {
  const map = await createMap('valley', 7), g = (x: number, z: number) => map.height(x, z), tank = stance([0, g(0, 900), 900], new Vector3(40, 0, 900));
  const air: V3 = [300, g(0, 900) + 260, 500], dive = new Vector3(0, tank.pos[1] + 1, 900).sub(V(air)).normalize().multiplyScalar(150);
  const strafe = new KillCam(shot(V(air).addScaledVector(dive, 0.02), new Vector3(0, tank.pos[1] + 1, 900), 'p51d', tank, { ...stance(air, V(tank.pos), [dive.x, dive.y, dive.z]), weapon: 0 }), 't34_85', map, NONE);
  assert.equal(strafe.kind, 'shot');
  assert.equal(watch(strafe, map).under, 0);

  const fall = shot(new Vector3(200, tank.pos[1] + 900, 700), new Vector3(3, tank.pos[1], 900), 'tiger1', tank, null), arty = new KillCam(fall, 't34_85', map, NONE);
  assert.equal(arty.kind, 'fall');
  assert.equal(arty.fireAt, 0);
  assert.equal(watch(arty, map).under, 0);

  const near = new KillCam({ ...fall, path: [fall.path.at(-1)!] }, 't34_85', map, NONE), p = new Vector3();
  assert.equal(near.kind, 'near');
  assert.equal(near.round(near.hitAt - 0.01, p, p), false);
  assert.ok(watch(near, map).jump < 1);

  const plane = stance([0, 800, 0], new Vector3(0, 0, 100), [0, 0, 120]), other = { ...stance([0, 802, 5], new Vector3(0, 0, -100), [0, 0, -120]), weapon: 0 };
  const crash = new KillCam({ ...fall, why: 'ram', shooter: other, victim: plane, path: [] }, 'bf109k', map, NONE), one = { pos: new Vector3(), quat: new Quaternion() }, two = { pos: new Vector3(), quat: new Quaternion() };
  assert.equal(crash.kind, 'ram');
  crash.victim(0, one); crash.shooter(0, two);
  assert.ok(one.pos.distanceTo(two.pos) > 60, 'they start apart');
  crash.victim(crash.hitAt, one); crash.shooter(crash.hitAt, two);
  assert.ok(one.pos.distanceTo(V(plane.pos)) < 0.01 && two.pos.distanceTo(V(other.pos)) < 0.01, 'and meet where they met');
  assert.ok(watch(crash, map).jump < 1.5);
});

test('a moving tank is where it was hit when the shell arrives', async () => {
  const map = await createMap('valley', 7), y = map.height(0, 900), v = { ...stance([0, y, 900], new Vector3(100, 0, 900)), vel: [12, 0, 0] as V3 }, a = new Vector3(0, y + 60, 100);
  const cam = new KillCam(shot(a, new Vector3(0, y + 1, 900), 'tiger1', v, { ...stance([a.x, a.y, a.z], V(v.pos)), weapon: 0 }), 't34_85', map, NONE), at = { pos: new Vector3(), quat: new Quaternion() };
  cam.victim(cam.fireAt, at);
  assert.ok(at.pos.x < -8, `${at.pos.x} m`);
  cam.victim(cam.hitAt, at);
  assert.ok(at.pos.distanceTo(V(v.pos)) < 0.01);
});
