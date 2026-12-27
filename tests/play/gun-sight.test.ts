import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Quaternion, Vector3 } from 'three';
import { DEG } from '../../src/core/math.ts';
import { getGround } from '../../src/content/index.ts';
import { gunPose, sightFov } from '../../src/play/camera/groundView.ts';
import { DT, GROUND, arena, at, crew, near } from '../helpers/gunner.ts';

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

test('the crosshair stands on the line of the gun, so that nothing in front of the gun is overlooked', () => {
  for (const def of GROUND) {
    const { v, view } = crew(def), eye = new Vector3(), quat = new Quaternion(), gun = gunPose(v, def), pos = gun.pos.clone(), line = new Vector3(0, 0, 1).applyQuaternion(gun.quat);
    view.place('sight', v, def, 3, eye, quat);
    const off = eye.sub(pos).cross(line).length(), turned = new Vector3(0, 0, -1).applyQuaternion(quat).angleTo(line);
    assert.ok(off < 1e-6 && turned < 1e-6, `${def.id}: ${off.toFixed(3)} m beside the gun`);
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
