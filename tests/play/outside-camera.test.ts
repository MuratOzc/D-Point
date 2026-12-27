import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Quaternion, Vector3 } from 'three';
import { DEG } from '../../src/core/math.ts';
import { GROUND_TRAITS } from '../../src/content/traits.ts';
import type { GroundDef } from '../../src/core/types/vehicles.ts';
import { GroundView, type Rays } from '../../src/play/camera/groundView.ts';
import { stepGround } from '../../src/battle/ground/index.ts';
import { neutralInput } from '../../src/battle/match/index.ts';
import { FIT, makeVehicle, testMap } from '../helpers/dynamics.ts';
import { DT, GROUND, NONE, arena, at, crew } from '../helpers/gunner.ts';

const outside = (def: GroundDef, rays: Rays = arena) => {
  const v = makeVehicle(def), view = new GroundView(new Vector3(0, 0, 1), new Vector3(0, 0, 1), rays), pos = new Vector3(), quat = new Quaternion(), out = new Vector3();
  view.reset(v, def);
  const after = (s: number) => { for (let t = 0; t < s; t += DT) { view.turn('chase', 0, 0, 1, v, def, DT); view.command('chase', false, v, def); } view.place('chase', v, def, 1, pos, quat); return pos; };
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

test('the wheel goes from over the commander\'s hatch to under 14 m, and the camera never enters the vehicle or the ground', () => {
  for (const def of GROUND) {
    const c = outside(def), [w, , l] = def.dims, slope = new Quaternion().setFromAxisAngle(new Vector3(0.6, 0, 0.8), 0.25), local = new Vector3();
    c.view.slide(40, def);
    c.after(1.5);
    const far = c.pos.distanceTo(c.v.pos);
    assert.ok(far > 8 && far < 14, `${def.id}: farthest ${far.toFixed(1)} m`);
    c.view.slide(-60, def);
    c.after(1.5);
    const near = local.copy(c.pos).sub(c.v.pos), dish = def.modules.find((m) => m.id === 'radar_search'), seat = def.crew.find((x) => x.role === 'commander') ?? def.crew.find((x) => x.role === 'gunner')!, [x, z] = [0, 2].map((i) => seat.center[i] + (seat.group === 'hull' ? 0 : def.turret.pivot[i])), top = GROUND_TRAITS[def.id].crownM;
    assert.ok(c.view.camDist === 0 && Math.hypot(near.x - x, near.z - z) < 0.05 && near.y > top + 0.3 && near.y < top + 0.4, `${def.id}: nearest ${near.toArray().map((x) => x.toFixed(1)).join(', ')}`);
    for (const tilt of [new Quaternion(), slope]) for (let n = 0; n < 16; n++) {
      c.v.quat.copy(tilt);
      for (let yaw = 0; yaw < 360; yaw += 30) for (const pitch of [-50, -20, 0, 15, 35, 65]) {
        c.view.look.set(Math.sin(yaw * DEG) * Math.cos(pitch * DEG), Math.sin(pitch * DEG), Math.cos(yaw * DEG) * Math.cos(pitch * DEG));
        c.after(DT);
        local.copy(c.pos).sub(c.v.pos).applyQuaternion(tilt.clone().invert());
        const over = Math.abs(local.x) < w / 2 + 0.2 && Math.abs(local.z) < l / 2 + 0.2;
        assert.ok(!over || local.y > top + 0.3, `${def.id}: ${local.toArray().map((x) => x.toFixed(2)).join(', ')} at ${yaw}/${pitch} deg, ${c.view.camDist.toFixed(1)} m`);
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

test('looking around locks the gun to a turning hull, moves the camera only with the mouse, and lets the gun follow after', () => {
  for (const def of GROUND) {
    const c = crew(def), { v, view } = c, input = neutralInput(), map = testMap(), side = def.turret.yawLimit ? 4 : 50;
    c.lookAt(at(side));
    c.run(2);
    const step = (free: boolean, dx = 0) => {
      view.turn('chase', dx, 0, 1, v, def, DT);
      input.freeLook = free;
      input.aim.copy(view.command('chase', free, v, def));
      stepGround(v, def, input, FIT, map, NONE, [], 0, DT);
    };
    for (let i = 0; i < 60; i++) step(true, 0.03);
    const yaw = v.turretYaw, pitch = v.gunPitch, look = view.look.clone(), nose = new Vector3(0, 0, 1).applyQuaternion(v.quat);
    input.throttle = 0.6;
    input.steer = 1;
    for (let i = 0; i < 240; i++) step(true);
    const turned = nose.angleTo(new Vector3(0, 0, 1).applyQuaternion(v.quat)) / DEG;
    assert.ok(turned > 8, `${def.id}: the hull only turned ${turned.toFixed(1)} deg`);
    assert.ok(Math.abs(v.turretYaw - yaw) < 0.1 * DEG && Math.abs(v.gunPitch - pitch) < 0.1 * DEG, `${def.id}: the gun moved ${((v.turretYaw - yaw) / DEG).toFixed(2)}, ${((v.gunPitch - pitch) / DEG).toFixed(2)} deg`);
    assert.ok(view.look.angleTo(look) < 1e-6, `${def.id}: the camera turned by itself`);
    input.throttle = input.steer = 0;
    for (let t = 0; t < 200 / def.turret.traverseDegS + 3; t += DT) step(false);
    assert.ok(view.look.angleTo(look) < 1e-6, `${def.id}: the camera turned after letting go`);
    const off = view.aim.angleTo(view.sightDir(v, def, new Vector3())) / DEG;
    if (!def.turret.yawLimit) assert.ok(off < 1, `${def.id}: the gun is ${off.toFixed(1)} deg from where the camera looks`);
  }
});
