import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Quaternion, Vector3 } from 'three';
import { DEG } from '../../src/core/math.ts';
import type { GroundDef } from '../../src/core/types/vehicles.ts';
import { GroundView, gunPose, type Rays } from '../../src/play/camera/groundView.ts';
import { makeVehicle } from '../helpers/dynamics.ts';
import { DT, GROUND, arena, at, near } from '../helpers/gunner.ts';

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
