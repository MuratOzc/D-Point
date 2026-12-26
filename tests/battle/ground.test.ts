import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Quaternion, Vector3 } from 'three';
import { DEG, Rng, clamp, groupPose, wrapPi } from '../../src/core/math.ts';
import type { ControlInput } from '../../src/core/types/input.ts';
import type { GroundDef } from '../../src/core/types/vehicles.ts';
import type { MapProp } from '../../src/world/types.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { GROUND_IDS, getGround } from '../../src/content/index.ts';
import { GROUND_TRAITS } from '../../src/content/traits.ts';
import { gunFloor, kickHull, recoilImpulse, stepGround, stepHulk } from '../../src/battle/ground/index.ts';
import { neutralInput } from '../../src/battle/match/index.ts';
import { createMap } from '../helpers/maps.ts';
import { FIT, finite, headingOf, makeVehicle, noseOf, testMap, tiltOf } from '../helpers/dynamics.ts';
import { driveTrial, kmh, type GroundTrial } from '../helpers/trials.ts';

const DEFS = [...GROUND_IDS.ww2, ...GROUND_IDS.modern].map(getGround);
const NONE: ReadonlySet<number> = new Set<number>();
const RATES = [60, 30];
type Map = ReturnType<typeof testMap>;
type Step = ReturnType<typeof stepGround>;

function run(v: VehicleState, def: GroundDef, i: ControlInput, map: Map, seconds: number, hz = 60, each?: (r: Step, t: number) => boolean | void, others: VehicleState[] = [], destroyed = NONE) {
  const n = Math.round(seconds * hz);
  for (let k = 1; k <= n; k++) {
    const r = stepGround(v, def, i, FIT, map, destroyed, others, 0, 1 / hz);
    assert.ok(finite(v), `${def.id}: state is not finite`);
    if (each?.(r, k / hz)) return k / hz;
  }
  return Infinity;
}
const drive = (throttle: number, steer = 0): ControlInput => Object.assign(neutralInput(), { throttle, steer });
const prop = (id: number, x: number, z: number, hx: number, hz: number, o: Partial<MapProp> = {}): MapProp =>
  ({ id, kind: 'wall', x, y: 0, z, yaw: 0, scale: 1, half: [hx, 1.5, hz], crushT: Infinity, hp: Infinity, solid: true, variant: 0, ...o });
const bore = (v: VehicleState, def: GroundDef) => {
  const pose = { pos: new Vector3(), quat: new Quaternion() };
  groupPose(v, { turret: def.turret.pivot, gun: def.gun.pivot }, 'gun', pose);
  return new Vector3(0, 0, 1).applyQuaternion(pose.quat);
};
const within = (x: number, lo: number, hi: number, what: string) => assert.ok(x >= lo && x <= hi, `${what}: ${x.toFixed(2)} not in ${lo}..${hi}`);

test('the registry has every ground vehicle', () => {
  assert.deepEqual(DEFS.flatMap((d) => (d.winterId ? [d.id, getGround(d.winterId).id] : [d.id])).sort(), Object.keys(GROUND_TRAITS).sort());
});

test('road and cross-country performance matches the real vehicles', () => {
  const road = new Map<string, GroundTrial>(), grass = new Map<string, GroundTrial>();
  for (const d of DEFS) {
    const r = driveTrial(d, 'road'), g = driveTrial(d, 'grass');
    road.set(d.id, r);
    grass.set(d.id, g);
    within(r.top / d.topKmh, 0.93, 1.02, `${d.id} road top speed ratio`);
    within(g.top / r.top, 0.45, 0.8, `${d.id} grass/road top speed`);
    within(r.to20, 2.6, 7, `${d.id} road 0-20`);
    within(g.to20, 2.8, 12, `${d.id} grass 0-20`);
    within(r.pivot, 8, 45, `${d.id} 360 at walking pace or on the spot`);
    within(r.turnTop, 18, 45, `${d.id} 360 at top speed`);
    assert.ok(g.turnKmh < g.top + 0.5, `${d.id} gains speed in a turn`);
    assert.ok(r.rollDeg < 9, `${d.id} rolls ${r.rollDeg.toFixed(1)} deg in a flat turn`);
    within(r.brakeM / (r.top / 3.6) ** 2, 0.06, 0.16, `${d.id} braking distance over v^2`);
  }
  within(road.get('tiger1')!.to40, 18, 25, 'tiger1 0-40');
  within(road.get('m1a2')!.to32, 5.5, 8, 'm1a2 0-32');
  within(road.get('m18')!.top, 78, 90, 'm18 road');
  within(grass.get('m18')!.top, 44, 51, 'm18 cross-country');
  assert.ok(grass.get('kv2')!.to20 > 1.5 * grass.get('m18')!.to20);
});

test('30 Hz and 60 Hz drive the same', () => {
  for (const d of DEFS) {
    const a = driveTrial(d, 'grass', 1 / 60), b = driveTrial(d, 'grass', 1 / 30);
    for (const k of ['top', 'to20', 'turnTop', 'pivot'] as const) within(b[k] / a[k], 0.94, 1.06, `${d.id} ${k} 30/60 Hz`);
  }
});

test('gears shift one at a time with a torque gap and believable revs', () => {
  for (const d of DEFS) {
    const v = makeVehicle(d), seen = new Set<number>();
    let last = v.gear, dips = 0, before = 0;
    run(v, d, drive(1), testMap({ surface: 'road' }), 60, 60, () => {
      assert.ok(v.rpm >= 0 && v.rpm <= 1);
      if (v.gear !== last) { assert.ok(v.gear > 0); last = v.gear; before = kmh(v); seen.add(v.gear); dips++; }
    });
    if (d.airscrew) assert.deepEqual([dips, v.gear], [0, 1], `${d.id} has a propeller and no gearbox`);
    else {
      assert.ok(seen.size >= 3, `${d.id} used ${seen.size} gears`);
      assert.ok(dips <= 9, `${d.id} hunts between gears: ${dips} shifts`);
      assert.ok(before > 0);
    }
    const back = makeVehicle(d);
    run(back, d, drive(-1), testMap({ surface: 'road' }), 15);
    assert.equal(back.gear, -1);
    if (d.airscrew) within(kmh(back), 4, 6.5, `${d.id} pushed back by its crew`);
    assert.ok(back.pos.z < -10 && kmh(back) < d.topKmh * 0.65, `${d.id} reverse ${kmh(back).toFixed(0)}`);
  }
});

test('stands still on flat ground and slopes without creep or jitter', () => {
  for (const hz of RATES) for (const d of DEFS) for (const deg of [0, 12, 25]) for (const yaw of [0, Math.PI / 2, 0.7]) {
    const k = Math.tan(deg * DEG), map = testMap({ height: (_x, z) => z * k }), v = makeVehicle(d, { yaw });
    run(v, d, neutralInput(), map, 6, hz);
    const p = v.pos.clone(), q = v.quat.clone();
    let shake = 0;
    run(v, d, neutralInput(), map, 60, hz, () => { shake = Math.max(shake, v.quat.angleTo(q)); });
    assert.ok(v.pos.distanceTo(p) < 0.02, `${d.id} creeps ${v.pos.distanceTo(p).toFixed(3)} m on ${deg} deg`);
    assert.ok(shake < 0.0015, `${d.id} shakes ${(shake * 1000).toFixed(2)} mrad on ${deg} deg at ${hz} Hz`);
    assert.ok(Math.abs(tiltOf(v) / DEG - deg) < 5.5, `${d.id} sits at ${(tiltOf(v) / DEG).toFixed(1)} on ${deg} deg`);
  }
});

test('climbs steep hills slowly and slides back from cliffs', () => {
  for (const d of DEFS) {
    const climb = (deg: number) => {
      const k = Math.tan(deg * DEG), v = makeVehicle(d);
      run(v, d, drive(1), testMap({ height: (_x, z) => z * k }), 25);
      return v;
    };
    const easy = climb(12), steep = climb(27), cliff = climb(40);
    if (d.airscrew) {
      assert.ok(climb(8).vel.z > 1.5, `${d.id} stalls on 8 deg`);
      assert.ok(Math.abs(climb(15).vel.z) < 0.3 && steep.pos.z < 8, `${d.id} climbs like a tank`);
      assert.ok(cliff.pos.z < 2, `${d.id} climbs 40 deg`);
      continue;
    }
    assert.ok(easy.vel.z > 1.5, `${d.id} stalls on 12 deg`);
    assert.ok(steep.vel.z > 0.4 && steep.vel.z < easy.vel.z * 0.85, `${d.id} on 27 deg: ${steep.vel.z.toFixed(2)}`);
    assert.ok(cliff.pos.z < 2, `${d.id} climbs 40 deg`);
  }
});

test('minutes over rolling ground: stays upright, on the surface and in one piece', () => {
  for (const hz of RATES) for (const d of DEFS) {
    const map = testMap({ height: (x, z) => 3 * Math.sin(z / 12) + 1.5 * Math.sin(x / 7 + z / 9) }), v = makeVehicle(d), i = drive(1), rng = new Rng(5);
    let tilt = 0, sunk = 0;
    run(v, d, i, map, 150, hz, (_r, t) => {
      if (Math.abs(t % 3) < 1 / hz) { i.steer = rng.range(-1, 1); i.throttle = rng.next() < 0.15 ? -1 : 1; i.brake = rng.next() < 0.08; }
      tilt = Math.max(tilt, tiltOf(v) / DEG);
      sunk = Math.max(sunk, map.height(v.pos.x, v.pos.z) - v.pos.y);
    });
    assert.ok(tilt < 55, `${d.id} tips to ${tilt.toFixed(0)} deg`);
    assert.ok(sunk < 0.75, `${d.id} sinks ${sunk.toFixed(2)} m`);
  }
});

test('jumps land on the suspension', () => {
  for (const hz of RATES) for (const d of DEFS) {
    const map = testMap({ surface: 'road', height: (_x, z) => (z > 150 && z < 162 ? (z - 150) * 0.18 : 0) }), v = makeVehicle(d);
    let air = 0, hit = 0, tilt = 0;
    run(v, d, drive(1), map, 50, hz, (r) => { if (!v.grounded) air += 1 / hz; hit = Math.max(hit, r.landing); tilt = Math.max(tilt, tiltOf(v) / DEG); });
    assert.ok(air > 0.2 && hit > 1, `${d.id} never left the ramp`);
    assert.ok(tilt < 40, `${d.id} pitches to ${tilt.toFixed(0)} deg`);
    assert.ok(tiltOf(v) < 0.02 && Math.abs(v.pos.y) < 0.1 && v.vel.z > 3, `${d.id} does not drive on after the jump`);
  }
});

test('never passes through a wall, whatever the speed, angle and tick rate', () => {
  for (const hz of RATES) for (const d of DEFS) for (const yaw of [0, 0.35, 0.9, -0.6]) {
    const wall = prop(1, 0, 130, 3000, 0.12), v = makeVehicle(d, { yaw, speed: d.topKmh / 3.6 }), i = drive(1);
    let depth = -9;
    run(v, d, i, testMap({ surface: 'road', props: [wall] }), 45, hz, () => {
      const c = Math.cos(headingOf(v)), s = Math.sin(headingOf(v));
      const reach = Math.abs(c) * (d.dims[2] / 2) + Math.abs(s) * (d.dims[0] / 2);
      depth = Math.max(depth, v.pos.z + Math.min(reach, d.dims[0] / 2) - (130 - 0.12));
    });
    assert.ok(depth < 0.35, `${d.id} is ${depth.toFixed(2)} m into the wall at yaw ${yaw}, ${hz} Hz`);
    if (yaw === 0.9) assert.ok(v.pos.x > 150, `${d.id} sticks to the wall instead of sliding along it`);
  }
});

test('light props are crushed with a small loss of speed, strong ones stop the vehicle until it has leaned on them', () => {
  for (const d of DEFS) {
    const trees = [70, 85, 100].map((z, k) => prop(k + 1, 0, z, 0.25, 0.25, { kind: 'pine', crushT: d.airscrew ? 0.5 : 6, half: [0.25, 5, 0.25] }));
    const run1 = (props: MapProp[], destroyed: Set<number>) => {
      const v = makeVehicle(d), map = testMap({ surface: 'road', props });
      run(v, d, drive(1), map, 40, 60, (r) => { for (const id of r.crushed) { assert.ok(!destroyed.has(id)); destroyed.add(id); } return v.pos.z > 110; }, [], destroyed);
      return v;
    };
    if (d.airscrew) {
      const pine = new Set<number>(), stopped = run1([prop(1, 0, 70, 0.25, 0.25, { kind: 'pine', crushT: 6, half: [0.25, 5, 0.25] })], pine);
      assert.ok(pine.size === 0 && stopped.pos.z < 70, `${d.id} fells a grown pine`);
    }
    const gone = new Set<number>(), v = run1(trees, gone), free = run1([], new Set());
    assert.equal(gone.size, 3, `${d.id} crushed ${gone.size}`);
    within(kmh(v) / kmh(free), 0.55, 0.995, `${d.id} speed kept through trees`);
    const kept = new Set<number>(), stuck = run1([prop(9, 0, 80, 3, 3, { kind: 'house', crushT: d.massT * 3.8 })], kept);
    assert.equal(kept.size, 0);
    assert.ok(stuck.pos.z < 80);
    const bent = new Set<number>(), through = run1([prop(9, 0, 80, 3, 3, { kind: 'house', crushT: d.massT * 3.6 })], bent);
    assert.equal(bent.size, 1, `${d.id} cannot push a stout thing over`);
    assert.ok(through.pos.z > 80);
  }
});

test('hulls push each other by mass, wrecks too', () => {
  const light = getGround('m18'), heavy = getGround('tiger1');
  const ram = (a: GroundDef, b: GroundDef, alive = true) => {
    const va = makeVehicle(a), vb = makeVehicle(b, { z: 60, yaw: Math.PI / 2 }), map = testMap({ surface: 'road' }), idle = neutralInput();
    vb.alive = alive;
    let speed = 0;
    run(va, a, drive(1), map, 16, 60, (r) => {
      if (r.rammed) { assert.equal(r.rammed.id, vb.id); speed = Math.max(speed, r.rammed.speed); }
      if (alive) stepGround(vb, b, idle, FIT, map, NONE, [va, vb], 0, 1 / 60); else stepHulk(vb, b, map, NONE, [], 1 / 60);
    }, [va, vb]);
    return { moved: vb.pos.z - 60, speed, a: va, b: vb };
  };
  const big = ram(heavy, light), small = ram(light, heavy), wreck = ram(heavy, light, false), rock = ram(light, heavy, false);
  assert.ok(big.speed > 5 && small.speed > 5);
  assert.ok(big.moved > small.moved + 1, `tiger moves m18 ${big.moved.toFixed(1)}, m18 moves tiger ${small.moved.toFixed(1)}`);
  assert.ok(wreck.moved > rock.moved + 1, `tiger moves a dead m18 ${wreck.moved.toFixed(1)}, m18 moves a dead tiger ${rock.moved.toFixed(1)}`);
  for (const r of [big, small, wreck]) assert.ok(Math.abs(r.a.pos.z - r.b.pos.z) + Math.abs(r.a.pos.x - r.b.pos.x) > 2.5, 'hulls overlap');
});

test('fords are passable, deep water drowns after six seconds', () => {
  for (const d of DEFS) {
    const wade = makeVehicle(d);
    run(wade, d, drive(1), testMap({ surface: 'water', water: 0.7 }), 40, 60, (r) => { assert.ok(!r.drowned); });
    assert.ok(wade.pos.z > 40, `${d.id} is stuck in a ford at ${wade.pos.z.toFixed(0)} m`);
    const v = makeVehicle(d), t = run(v, d, neutralInput(), testMap({ surface: 'water', water: 3 }), 20, 60, (r) => r.drowned);
    within(t, 5.9, 6.3, `${d.id} drowning time`);
  }
});

test('the turret keeps to its published rate, settles on target and never overshoots', () => {
  for (const hz of RATES) for (const d of DEFS) {
    const v = makeVehicle(d), i = neutralInput(), map = testMap(), full = !d.turret.yawLimit, a = full ? 2.6 : (d.turret.yawLimit![1] * DEG) * 0.8;
    run(v, d, i, map, 1, hz);
    i.aim.set(Math.sin(a), 0.02, Math.cos(a)).normalize();
    let prev = v.turretYaw, rate = 0, over = 0, on = 0, bloom = 0;
    run(v, d, i, map, 120, hz, (_r, t) => {
      rate = Math.max(rate, Math.abs(wrapPi(v.turretYaw - prev)) * hz / DEG);
      prev = v.turretYaw;
      const e = bore(v, d).angleTo(i.aim);
      bloom = Math.max(bloom, v.spread);
      if (!on && e < 0.002) on = t;
      if (on) over = Math.max(over, e);
    });
    assert.ok(on > 0 && over < 0.004, `${d.id} aim ends ${(over * 1000).toFixed(1)} mrad off`);
    assert.ok(rate <= d.turret.traverseDegS * 1.02 && on >= (a / DEG / d.turret.traverseDegS) * 0.98, `${d.id} traverses at ${rate.toFixed(1)} deg/s`);
    assert.ok(v.spread < bloom * 0.6, `${d.id} spread does not settle`);
  }
});

test('stabilizers rank full, vertical, none on the move', () => {
  const error = (d: GroundDef) => {
    const map = testMap({ height: (_x, z) => 0.5 * Math.sin(z / 9) + 0.15 * Math.sin(z / 3.1) }), v = makeVehicle(d), i = drive(0.5);
    i.aim.set(0.3, 0.03, 1).normalize();
    let sum = 0, n = 0;
    run(v, d, i, map, 40, 60, (_r, t) => { i.steer = t % 8 < 2 ? 0.4 : 0; if (t > 10) { sum += bore(v, d).angleTo(i.aim) * 1000; n++; } });
    return sum / n;
  };
  const by = (k: string) => DEFS.filter((d) => d.gun.stabilizer === k && !d.turret.yawLimit).map(error);
  const full = by('full'), vertical = by('vertical'), none = by('none');
  assert.ok(Math.max(...full) < 6, `full ${full.map((e) => e.toFixed(1))}`);
  assert.ok(Math.min(...none) > 2 * Math.max(...full), `none ${none.map((e) => e.toFixed(1))} full ${full.map((e) => e.toFixed(1))}`);
  assert.ok(Math.max(...vertical) < Math.max(...none) && Math.min(...vertical) > Math.min(...full));
});

test('gun limits hold and a casemate never turns its hull', () => {
  for (const d of DEFS) {
    const v = makeVehicle(d), i = neutralInput(), rng = new Rng(9), h0 = headingOf(v);
    run(v, d, i, testMap(), 120, 60, (_r, t) => {
      if (Math.abs(t % 4) < 1 / 60) i.aim.set(rng.range(-1, 1), rng.range(-0.9, 0.9), rng.range(-1, 1)).normalize();
      assert.ok(v.gunPitch >= gunFloor(d, v.turretYaw) - 0.03 && v.gunPitch <= d.gun.elevMax * DEG + 1e-6, `${d.id} gun at ${(v.gunPitch / DEG).toFixed(1)}`);
      if (d.turret.yawLimit) assert.ok(v.turretYaw / DEG >= d.turret.yawLimit[0] - 0.01 && v.turretYaw / DEG <= d.turret.yawLimit[1] + 0.01);
    });
    assert.ok(Math.abs(wrapPi(headingOf(v) - h0)) < 1e-3, `${d.id} hull turned by aiming`);
    if (!d.turret.yawLimit) assert.ok(gunFloor(d, Math.PI) >= gunFloor(d, 0));
  }
});

test('recoil rocks the hull and dies out', () => {
  for (const hz of RATES) for (const d of DEFS) {
    const v = makeVehicle(d), map = testMap();
    run(v, d, neutralInput(), map, 1, hz);
    const gun = d.weapons.flatMap((w) => w.ammo.map((a) => a.shell)).filter((s) => !s.guidance).reduce((a, b) => (recoilImpulse(b) > recoilImpulse(a) ? b : a));
    const p = v.pos.clone();
    kickHull(v, d, noseOf(v).negate(), recoilImpulse(gun));
    let tilt = 0, settled = 0;
    run(v, d, neutralInput(), map, 6, hz, (_r, t) => { const a = tiltOf(v) / DEG; tilt = Math.max(tilt, a); if (a > 0.1) settled = t; });
    assert.ok(tilt < 7, `${d.id} rocks ${tilt.toFixed(1)} deg`);
    if (gun.caliberMm >= 75) assert.ok(tilt > 0.3, `${d.id} does not rock: ${tilt.toFixed(2)}`);
    assert.ok(settled < 4 && v.pos.distanceTo(p) < 0.8, `${d.id} settles in ${settled.toFixed(1)} s`);
  }
});

test('a cloned state carries on without a jolt', () => {
  for (const d of DEFS) {
    const v = makeVehicle(d), i = drive(1, 0.3), map = testMap({ height: (_x, z) => 0.6 * Math.sin(z / 14) });
    run(v, d, i, map, 12);
    const c: VehicleState = { ...v, pos: v.pos.clone(), quat: v.quat.clone(), vel: v.vel.clone(), angVel: v.angVel.clone(), stick: v.stick.clone() };
    run(v, d, i, map, 2);
    run(c, d, i, map, 2);
    assert.ok(c.pos.distanceTo(v.pos) < 2.6, `${d.id} clone is ${c.pos.distanceTo(v.pos).toFixed(2)} m away after 2 s`);
    assert.ok(c.quat.angleTo(v.quat) < 0.12);
  }
});

test('every vehicle drives from its spawn across the real map to a zone', async () => {
  const map = await createMap('valley', 42), destroyed = new Set<number>();
  for (const [n, d] of DEFS.entries()) {
    const k = d.airscrew ? 0 : n, zone = map.zones[k % map.zones.length], spawn = map.spawns.blue.ground[k % map.spawns.blue.ground.length];
    const v = makeVehicle(d, { x: spawn.x, z: spawn.z, y: map.height(spawn.x, spawn.z), yaw: spawn.yaw }), i = drive(1);
    const path = [...map.findPath(v.pos.x, v.pos.z, zone.x, zone.z)], total = path.length;
    let best = Infinity, tilt = 0, stuck = 0, back = 0;
    const time = run(v, d, i, map, 420, 30, (r, t) => {
      for (const id of r.crushed) destroyed.add(id);
      while (path.length > 1 && Math.hypot(path[0].x - v.pos.x, path[0].z - v.pos.z) < 9) path.shift();
      const go = path[0] ?? zone, err = wrapPi(Math.atan2(go.x - v.pos.x, go.z - v.pos.z) - headingOf(v));
      stuck = v.vel.length() < 0.3 ? stuck + 1 / 30 : 0;
      if (stuck > 3) { back = t + 3; stuck = 0; }
      i.steer = t < back ? (d.wheeled ? 1 : 0.6) : clamp(err * 2.5, -1, 1);
      i.throttle = t < back ? -0.8 : Math.abs(err) > 0.7 ? 0.35 : 1;
      tilt = Math.max(tilt, tiltOf(v) / DEG);
      best = Math.min(best, Math.hypot(zone.x - v.pos.x, zone.z - v.pos.z));
      return best < 25;
    }, [], destroyed);
    assert.ok(Number.isFinite(time), `${d.id} gets no closer than ${best.toFixed(0)} m to zone ${k % map.zones.length} (${path.length}/${total} waypoints left)`);
    assert.ok(tilt < 45, `${d.id} tips to ${tilt.toFixed(0)}`);
  }
});
