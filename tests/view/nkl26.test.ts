import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { battleSounds } from '../../src/sound/bank.ts';
import { groundVoice } from '../../src/sound/profiles.ts';
import type { GroundDef } from '../../src/core/types/vehicles.ts';
import type { SurfaceKind } from '../../src/core/types/events.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { fielded, getDef, GROUND_IDS } from '../../src/content/index.ts';
import { reachOf, GroundView } from '../../src/play/camera/groundView.ts';
import '../../src/view/vehicles/made/make.ts';
import { createRig, getModel } from '../../src/view/vehicles/index.ts';
import { viewer } from '../../src/view/vehicles/lod.ts';
import { stillState } from '../../src/view/xray/subject.ts';
import { Rig } from '../../src/view/vehicles/rig.ts';
import { gone, NEVER } from '../../src/view/vehicles/char.ts';
import { slump } from '../../src/view/vehicles/slump.ts';
import { stand } from '../../src/view/vehicles/stand.ts';
import { probeArmor } from '../../src/battle/damage/probe.ts';
import { stepGround } from '../../src/battle/ground/index.ts';
import { MatchSim, neutralInput } from '../../src/battle/match/index.ts';
import { fixedWeather } from '../../src/world/weather.ts';
import { FIT, headingOf, makeVehicle, testMap } from '../helpers/dynamics.ts';
import { HE88, volley } from '../helpers/damage-range.ts';
import { Range, field, inputOf, run } from '../helpers/match-range.ts';

const BOTH = ['nkl26', 'nkl26s'] as const, ALL = [...BOTH, 'nkl42', 'nkl42s'] as const;
const stateOf = (def: GroundDef) => ({
  id: 1, defId: def.id, alive: true, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), vel: new THREE.Vector3(), stick: new THREE.Vector3(), turretYaw: 0, gunPitch: 0, trackL: 0, trackR: 0, throttle: 0, rpm: 0,
  weapons: def.weapons.map((w) => ({ ammo: w.ammo.map((a) => a.count), loaded: 0, magazine: w.magazine ?? 0, muzzle: 0 })),
  modules: def.modules.map((m) => ({ hp: m.hp, max: m.hp })), crew: def.crew.map(() => ({ hp: 1, max: 1 })),
}) as unknown as VehicleState;
const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;

test('the map decides between wheels and skis, and only the wheeled one can be asked for', () => {
  for (const c of ['temperate', 'coastal', 'arid'] as const) assert.equal(fielded('nkl26', c), 'nkl26');
  assert.equal(fielded('nkl26', 'snow'), 'nkl26s');
  assert.equal(fielded('tiger1', 'snow'), 'tiger1');
  assert.ok(GROUND_IDS.ww2.includes('nkl26') && !GROUND_IDS.ww2.includes('nkl26s'));
  const [a, b] = BOTH.map((id) => getDef(id) as GroundDef) as [GroundDef, GroundDef];
  assert.deepEqual(a.modules.map((m) => m.id), b.modules.map((m) => m.id));
});
for (const id of ALL) {
  const def = getDef(id) as GroundDef;
  test(`${id}: budget, sound numbers and a closed far shape`, (t) => {
    const m = getModel(id), parts = [...m.groups.values(), ...(m.nodes ?? []).map((n) => n.parts)].flatMap((p) => [...p.values()]);
    const sum = parts.reduce((s, g) => s + tris(g), 0);
    t.diagnostic(`${sum} triangles`);
    assert.ok(sum < 66000, `${sum} triangles`);
    for (const g of parts) for (const k of ['position', 'normal']) assert.ok(g.getAttribute(k).array.every(Number.isFinite), `${k} not finite`);
    const far = stand(def, m).far.get('hull')!.reduce((s, x) => s + tris(x.geo[0]), 0);
    t.diagnostic(`${far} triangles far away`);
    assert.ok(far > 200 && far < 9000, `${far}`);
  });
  test(`${id}: the feet follow the ground, steer, and lie broken when shot`, () => {
    const model = getModel(id), rig = new Rig(def, model), s = stateOf(def), feet = (rig as unknown as { nodes: { list: { def: { name: string; pivot: number[] }; obj: THREE.Group }[] } }).nodes.list.filter((n) => n.def.name === 'flush' && Math.abs(n.def.pivot[0]) > 0.8);
    assert.equal(feet.length, 4);
    for (let i = 0; i < 60; i++) rig.update(s, 0.05, (x) => (x > 0 ? 0.08 : 0));
    for (const f of feet) assert.ok(Math.abs(f.obj.position.y - f.def.pivot[1] - (f.def.pivot[0] > 0 ? 0.08 : 0)) < 0.01, `${f.obj.position.y}`);
    s.vel.set(0, 0, 8);
    for (let i = 0; i < 40; i++) { s.quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 0.05 * 0.8); s.vel.set(0, 0, 8).applyQuaternion(s.quat); rig.update(s, 0.05, () => 0); }
    const side = (f: (typeof feet)[number]) => { const e = new THREE.Euler().setFromQuaternion(f.obj.quaternion, 'YXZ'); return Math.sin(e.y); };
    if (def.skis) for (const f of feet) assert.ok(side(f) * Math.sign(f.def.pivot[2]) > 0.08, 'front skis into the turn, rear ones out of it');
    const l = def.modules.findIndex((m) => m.type === 'track_l');
    s.modules[l].hp = 0;
    rig.update(s, 0.05, () => 0);
    const front = feet.find((f) => f.def.pivot[0] > 0 && f.def.pivot[2] > 0)!;
    assert.ok(new THREE.Vector3(1, 0, 0).applyQuaternion(front.obj.quaternion).y < -0.2);
    rig.dispose();
  });
}

const DT = 1 / 60, NONE = new Set<number>();
function trip(id: 'nkl26' | 'nkl26s' | 't34_85', surface: SurfaceKind) {
  const d = getDef(id) as GroundDef, map = testMap({ surface }), v = makeVehicle(d), i = neutralInput(), fit = { ...FIT };
  const go = (s: number, each?: () => void) => { for (let t = 0; t < s; t += DT) { stepGround(v, d, i, fit, map, NONE, [], 0, DT); each?.(); } };
  return { v, i, fit, go, kmh: () => v.vel.length() * 3.6, slip: () => { const a = headingOf(v) - Math.atan2(v.vel.x, v.vel.z); return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) / (Math.PI / 180); } };
}
const between = (x: number, lo: number, hi: number, what: string) => assert.ok(x >= lo && x <= hi, `${what}: ${x.toFixed(1)} not in ${lo}..${hi}`);

for (const id of BOTH) test(`${id}: it burns down to ribs, stern on the ground, four feet lying there`, (t) => {
  const def = getDef(id) as GroundDef, model = getModel(id), left = model.charred!(), parts = [...left.groups.values()].flatMap((p) => [...p.values()]), sum = parts.reduce((s, g) => s + tris(g), 0);
  t.diagnostic(`${sum} triangles`);
  assert.ok(sum < 66000, `${sum}`);
  for (const g of parts) assert.ok(g.getAttribute('position').array.every(Number.isFinite));
  const rig = new Rig(def, model), s = Object.assign(stateOf(def), { alive: false, deathCause: 'fire' });
  assert.ok(rig.setWreck('fire', 30));
  rig.update(s, 0.05, () => 0);
  rig.root.updateMatrixWorld(true);
  const low = new THREE.Vector3(), v = new THREE.Vector3(), { hull } = slump(s, def, 'fire'), wood = left.groups.get('hull')!.get('paint')!.getAttribute('position');
  low.y = 9;
  for (let i = 0; i < wood.count; i++) if (v.fromBufferAttribute(wood, i).applyMatrix4(hull).y < low.y) low.copy(v);
  assert.ok(low.y > -0.16 && low.y < 0.12, `lowest point at ${low.y}`);
  const feet = (rig as unknown as { nodes: { list: { def: { name: string; pivot: number[] }; obj: THREE.Group }[] } }).nodes.list.filter((n) => n.def.name === 'flush' && n.def.pivot[1] === 0.36).map((n) => new THREE.Box3().setFromObject(n.obj));
  assert.equal(feet.length, 4);
  for (const b of feet) assert.ok(b.min.y > -0.12 && b.min.y < 0.12, `foot at ${b.min.y}`);
  assert.ok(gone(0.06, 1.42, -0.56) < 3 && gone(0, 1, 1.6) === NEVER, 'the skin goes at the tank, the steel front stays');
  rig.dispose();
});
test('plywood counts as its hull: a round goes through it, high explosive wrecks it', () => {
  const def = getDef('nkl26') as GroundDef, side = { x: [-1.5, 1.4] as [number, number], y: [0.4, 1.5] as [number, number] }, ap = volley(def, (getDef('t34_85') as GroundDef).weapons[0].ammo[0].shell, 90, side, 200), he = volley(def, HE88, 90, side, 200);
  assert.ok(ap.pens > ap.shots * 0.95 && ap.kills < ap.shots * 0.4, `${ap.pens} through, ${ap.kills} kills`);
  assert.ok(he.kills > he.shots * 0.7, `${he.kills} of ${he.shots}`);
});
test('between the wheels of one side there is nothing to hit', () => {
  const def = getDef('nkl26') as GroundDef, shell = def.weapons[0].ammo[0].shell, at = (z: number) => probeArmor(def, 0, 0, [8, 0.2, z], [-1, 0, 0], shell, 10)?.plate;
  assert.equal(at(1.5), 'Left wheels');
  assert.equal(at(-1.5), 'Left wheels');
  assert.equal(at(0), undefined);
});
test('on skis it is fast on snow, slides wide, hardly brakes and never turns on the spot', () => {
  for (const [surface, top, glide] of [['snow', 70, 200], ['ice', 74, 420]] as const) {
    const s = trip('nkl26s', surface);
    s.i.throttle = 1;
    s.go(60);
    between(s.kmh(), top - 4, top + 5, `${surface} km/h`);
    let drift = 0;
    s.i.steer = 1;
    s.go(4, () => { drift = Math.max(drift, s.slip()); });
    between(drift, 12, 60, `${surface} drift, degrees`);
    s.i.steer = 0;
    s.go(40);
    const from = s.v.pos.clone();
    s.i.throttle = 0;
    s.go(90);
    assert.ok(s.v.pos.distanceTo(from) > glide, `${surface} glide ${s.v.pos.distanceTo(from).toFixed(0)} m`);
    const h = headingOf(s.v);
    s.i.steer = 1;
    s.go(5);
    assert.ok(Math.abs(headingOf(s.v) - h) < 0.02, `${surface}: turns on the spot`);
  }
  const tank = trip('t34_85', 'snow');
  tank.i.throttle = 1;
  tank.go(60);
  assert.ok(tank.kmh() < 35);
});
test('on wheels it is quick on a road, weaker on grass and poor in sand', () => {
  const top = (['road', 'grass', 'sand'] as const).map((s) => { const x = trip('nkl26', s); x.i.throttle = 1; x.go(70); return x.kmh(); }) as [number, number, number];
  between(top[0], 58, 66, 'road');
  assert.ok(top[1] < top[0] * 0.85 && top[2] < top[1] * 0.8, top.map((x) => x.toFixed(0)).join(', '));
});
test('without the propeller nothing pushes it, and it is still steered while it rolls', () => {
  const s = trip('nkl26s', 'snow');
  s.i.throttle = 1;
  s.go(30);
  Object.assign(s.fit, { canMove: false, power: 0 });
  const was = s.kmh(), h = headingOf(s.v);
  s.i.steer = 1;
  s.go(3);
  assert.ok(s.kmh() < was && Math.abs(headingOf(s.v) - h) > 0.15);
  s.i.steer = 0;
  s.go(90);
  assert.ok(s.kmh() < 0.5, `${s.kmh().toFixed(1)} km/h without an engine`);
});
test('a tank swats it away and keeps going, by the rules for everybody', () => {
  const sim = new MatchSim({ era: 'ww2', map: new Range(), weather: fixedWeather('fair', 17), seed: 3, warmupS: 0 });
  sim.addPlayer('b', 'Blue', false, 'blue');
  sim.addPlayer('r', 'Red', false, 'red');
  const tank = field(sim, 'b', 't34_85', 0, 14, Math.PI), sled = field(sim, 'r', 'nkl26', 0.2, 0, 0);
  tank.vel.set(0, 0, -14);
  tank.trackL = tank.trackR = 14;
  run(sim, 5, () => { inputOf(sim, 'b').throttle = 1; });
  assert.ok(tank.pos.z < -25 && sled.pos.length() > 20, `tank ${tank.pos.z.toFixed(0)}, sled ${sled.pos.length().toFixed(0)} m away`);
  assert.ok(sled.crew.some((c) => c.hp < c.max) && tank.crew.every((c) => c.hp > 0.9 * c.max));
});
test('the outside camera looks over the propeller at the ground ahead, near and far', () => {
  const def = getDef('nkl26s') as GroundDef, v = makeVehicle(def), look = new THREE.Vector3(0, 0, 1), view = new GroundView(look, look.clone(), { cast: () => -1, height: () => 0, wall: (_f, _d, max) => max }), screw = def.modules.find((m) => m.type === 'transmission')!.center, r = def.airscrew!.diameterM / 2;
  Object.assign(v, { weapons: def.weapons.map(() => ({ loaded: 0 })), activeWeapon: 0 });
  view.reset(v, def);
  const { near, usual, far } = reachOf(def), cam = new THREE.Vector3();
  for (const dist of [near, usual * 0.5, usual, far]) {
    view.camDist = dist;
    view.reset(v, def);
    view.camDist = dist;
    for (let i = 0; i < 200; i++) (view as unknown as { wish: number; dist: number }).wish = (view as unknown as { dist: number }).dist = dist;
    (view as unknown as { eyeOf(seat: string, v: VehicleState, d: GroundDef, out: THREE.Vector3): THREE.Vector3 }).eyeOf('chase', v, def, cam);
    if (cam.z < screw[2]) assert.ok(cam.y > screw[1] + r, `${dist.toFixed(1)} m: the line of sight at ${cam.y.toFixed(2)} m goes through the propeller`);
  }
});
test('every sound it makes is loaded on its maps', () => {
  for (const id of ALL) for (const [n] of groundVoice(id)!.motor.revs) assert.ok(battleSounds('snow', 'ww2').includes(n), n);
  assert.deepEqual([groundVoice('nkl26')!.run, groundVoice('nkl26s')!.run], ['tyre', 'ski']);
  assert.ok((['ski_snow', 'ski_ice', 'tyres'] as const).every((n) => battleSounds('snow', 'ww2').includes(n)) && battleSounds('desert', 'modern').includes('tyres'));
});
test('a burnt-out sled goes on through every level of detail', () => {
  for (const id of ALL) for (const near of [10, 60]) {
    const rig = createRig(id), s = stillState(getDef(id));
    rig.enlist(true);
    viewer.pos.set(near, 2, 0);
    rig.update(s, 0.016);
    Object.assign(s, { alive: false, deathCause: 'ammo' });
    rig.setWreck('ammo', 0);
    for (let m = near; m < 700; m += 20) { viewer.pos.set(m, 2, 0); rig.update(s, 0.016); }
    rig.dispose();
  }
});
