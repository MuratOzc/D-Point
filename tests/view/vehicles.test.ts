import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import type { Climate, V3 } from '../../src/core/types/ids.ts';
import type { GroundDef } from '../../src/core/types/vehicles.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { GROUND_IDS, getDef, getGround, isSled } from '../../src/content/index.ts';
import { Skeleton } from '../../src/view/men/pose.ts';
import '../../src/view/vehicles/made/make.ts';
import { getModel } from '../../src/view/vehicles/index.ts';
import type { PartGeo } from '../../src/view/vehicles/kit.ts';
import { liveryOf, setTheatre } from '../../src/view/vehicles/livery.ts';
import { Rig } from '../../src/view/vehicles/rig.ts';
import { trackLoop } from '../../src/view/vehicles/stand.ts';
import { setEraSpent } from '../../src/battle/damage/index.ts';
import { groundSpec } from '../../src/battle/ground/spec.ts';

const WW2 = GROUND_IDS.ww2.filter((id) => !isSled(getDef(id)) && !getGround(id).glides), ALL = [...WW2, ...GROUND_IDS.modern];
const tris = (p: PartGeo | undefined) => [...(p?.values() ?? [])].reduce((s, g) => s + (g.index ? g.index.count : g.getAttribute('position').count) / 3, 0);
const stateOf = (def: GroundDef) => ({
  id: 1, defId: def.id, alive: true, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), vel: new THREE.Vector3(), stick: new THREE.Vector3(), turretYaw: 0, gunPitch: 0, trackL: 0, trackR: 0, throttle: 0, gearDown: true,
  modules: def.modules.map((m) => ({ hp: m.hp, max: m.hp })), crew: def.crew.map(() => ({ hp: 1, max: 1 })), weapons: def.weapons.map((w) => ({ ammo: w.ammo.map((a) => a.count), reload: 0, heat: 0, shell: 0 })),
}) as unknown as VehicleState;

for (const id of WW2) test(`${id}: a full near shape stays within budget and names only known surfaces`, (t) => {
  const m = getModel(id), run = m.running!, links = getGround(id).wheeled ? 0 : Math.round(trackLoop(run).length / run.linkPitch!);
  let sum = [...m.groups.values()].reduce((s, g) => s + tris(g), 0) + (m.nodes ?? []).reduce((s, n) => s + tris(n.parts), 0);
  sum += 2 * (links * tris(run.linkGeo) + run.roadWheels.length * tris(run.wheelGeo) + tris(run.sprocketGeo) + tris(run.idlerGeo) + (run.rollers?.length ?? 0) * tris(run.rollerGeo));
  for (const e of [...(run.extra ?? []), ...(run.arms ?? [])]) sum += 2 * e.spots.length * tris(e.geo);
  t.diagnostic(`${sum} triangles, ${links} links a side`);
  assert.ok(sum < 66000, `${sum} triangles`);
  for (const g of m.groups.values()) for (const geo of g.values()) {
    const surf = geo.getAttribute('surf');
    for (let i = 0; surf && i < surf.count; i++) { const v = surf.getX(i), k = Math.round(v); assert.ok(k >= 0 && k < 24 && Math.abs(v - k) < 0.45, `surface ${v}`); }
  }
});

test('the toilet stays within its own budget', () => {
  const m = getModel('toilet'), sum = [...m.groups.values()].reduce((s, g) => s + tris(g), 0) + m.nodes!.reduce((s, n) => s + tris(n.parts), 0);
  assert.ok(sum < 160000, `${sum} triangles`);
});

test('the teeth of every sprocket fit the pitch of its track', () => {
  for (const id of ALL.filter((i) => !getGround(i).wheeled)) {
    const run = getModel(id).running!, n = (Math.PI * 2 * (run.sprocket!.r + (run.linkOffset ?? 0.03))) / run.linkPitch!;
    assert.ok(Math.abs(n - Math.round(n)) < 0.25, `${id}: ${n.toFixed(2)} teeth`);
  }
});

test('men sit in seats of the data, inside their hit boxes, and are gone when hit', async () => {
  const b = JSON.parse(readFileSync('public/assets/men/men.json', 'utf8')) as { names: string[]; up: number[]; men: Record<string, V3[]> };
  for (const id of ['wirbelwind', 'm18', 'm19', 'nkl26', 'nkl42'] as const) {
    const def = getDef(id) as GroundDef, m = getModel(id), men = m.men!, rig = new Rig(def, m), s = stateOf(def);
    for (const seat of men) {
      const c = def.crew.find((x) => x.id === seat.tag)!, k = new Skeleton({ names: b.names, up: b.up, at: b.men[seat.face] });
      assert.equal(c.group, seat.group, `${id}: ${seat.tag}`);
      k.set(seat.pose);
      for (const part of ['pelvis', 'spine_03', 'head']) {
        const p = k.joint(part).clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), seat.yaw ?? 0).add(new THREE.Vector3(...seat.at)).toArray();
        p.forEach((v, i) => assert.ok(Math.abs(v - c.center[i]) <= c.size[i] / 2 + 0.03, `${id} ${seat.tag}: ${part} ${p.map((x) => x.toFixed(2))} outside ${c.center} ${c.size}`));
      }
    }
    const shown = () => { let n = 0; rig.root.traverseVisible((o) => { if (o.name === 'man') n++; }); return n; };
    rig.update(s, 0.016);
    assert.equal(shown(), men.length);
    s.crew[def.crew.findIndex((c) => c.id === men[0].tag)].hp = 0;
    rig.update(s, 0.016);
    assert.equal(shown(), men.length - 1);
    s.alive = false;
    rig.update(s, 0.016);
    assert.equal(shown(), 0);
    rig.dispose();
  }
});

for (const id of ['t90m', 't80bvm', 't72b3m'] as const) test(`${id}: every reactive plate has tiles of its own, close to it, that a spent plate takes away`, () => {
  const def = getDef(id) as GroundDef, m = getModel(id), plates = def.plates.filter((p) => p.material === 'era');
  assert.deepEqual([...m.reactive!].sort(), plates.map((p) => p.id).sort());
  const near = new Map<number, THREE.Box3>(), v = new THREE.Vector3();
  for (const group of ['hull', 'turret'] as const) for (const g of m.groups.get(group)!.values()) {
    const pos = g.getAttribute('position'), surf = g.getAttribute('surf');
    for (let i = 0; surf && i < pos.count; i++) { const k = Math.round(surf.getX(i)) >> 5; if (k) { if (!near.has(k)) near.set(k, new THREE.Box3()); near.get(k)!.expandByPoint(v.fromBufferAttribute(pos, i)); } }
  }
  m.reactive!.forEach((tile, i) => {
    const plate = new THREE.Box3().setFromPoints(plates.find((p) => p.id === tile)!.verts.map((p) => new THREE.Vector3(...p))).expandByScalar(0.3), box = near.get(i + 1);
    assert.ok(box && plate.containsBox(box), `tile of ${tile}`);
  });
  const rig = new Rig(def, m), s = stateOf(def), last = m.reactive!.length - 1;
  setEraSpent(s, [m.reactive![0], m.reactive![last]].map((tile) => def.plates.findIndex((p) => p.id === tile)));
  rig.update(s, 0.016);
  const paint = (rig.root.getObjectByProperty('type', 'Mesh') as THREE.Mesh).material as THREE.Material, spent = (paint.userData.uniforms as { spent: { value: THREE.Vector2 } }).spent.value;
  assert.deepEqual([spent.x, spent.y], last < 32 ? [(1 | (1 << last)) >>> 0, 0] : [1, (1 << (last - 32)) >>> 0]);
  rig.dispose();
});

test('every ground vehicle has paint for every climate, and snow brings whitewash to the war machines', () => {
  for (const id of ALL) for (const c of ['temperate', 'arid', 'snow', 'coastal'] as Climate[]) {
    const l = liveryOf(getDef(id), c, undefined);
    assert.ok(l.base > 0 && l.size > 0 && l.cover[0] + l.cover[1] < 1, `${id} ${c}`);
    if (c === 'snow' && WW2.includes(id)) assert.ok((l.wash ?? 0) > 0, `${id} is not washed white`);
  }
});

test('a vehicle on show keeps the paint it asked for, whatever the last battle was', () => {
  const def = getDef('tiger1') as GroundDef, washed = (r: Rig) => { let w = -1; r.root.traverse((o) => { const u = ((o as THREE.Mesh).material as THREE.Material | undefined)?.userData.uniforms as { wash?: { value: THREE.Vector3 } } | undefined; if (u?.wash) w = Math.max(w, u.wash.value.x); }); return w; };
  setTheatre('snow');
  const battle = new Rig(def, getModel('tiger1')), show = new Rig(def, getModel('tiger1'), undefined, 'temperate');
  setTheatre('temperate');
  assert.ok(washed(battle) > 0.5);
  assert.equal(washed(show), 0);
  show.reset({ foliage: 0, decal: null, paint: 'whitewash' });
  assert.ok(washed(show) > 0);
  show.reset();
  assert.equal(washed(show), 0);
  battle.dispose();
  show.dispose();
});

test('all wheels of the Puma steer round one point, also backwards, and it reverses as fast as it runs ahead', () => {
  const def = getDef('puma') as GroundDef, model = getModel('puma'), rig = new Rig(def, model), s = stateOf(def), m = new THREE.Matrix4(), v = new THREE.Vector3(), spots = model.running!.roadWheels;
  const wheels = rig.root.getObjectsByProperty('isInstancedMesh', true)[0] as THREE.InstancedMesh;
  const angles = (u: number) => {
    Object.assign(s, { trackL: u, trackR: u, angVel: new THREE.Vector3(0, u / 10, 0) });
    for (let i = 0; i < 90; i++) rig.update(s, 1 / 60);
    return spots.map((_, i) => { wheels.getMatrixAt(i, m); v.setFromMatrixColumn(m, 0); return Math.atan2(-v.z, v.x); });
  };
  for (const u of [8, -8]) angles(u).forEach((a, i) => assert.ok(Math.abs(a - Math.atan(spots[i].z / 10)) < 0.01, `axle ${i + 1} at ${u} m/s: ${a.toFixed(3)}`));
  rig.dispose();
  const { fwd, rev } = groundSpec(def);
  assert.equal(rev.length, fwd.length);
  assert.ok(Math.abs(rev.at(-1)! * 3.6 - def.reverseKmh) < 1e-6);
});

test('the wheels of the Centauro steer round its third axle', () => {
  const def = getDef('centauro') as GroundDef, model = getModel('centauro'), rig = new Rig(def, model), s = stateOf(def), m = new THREE.Matrix4(), v = new THREE.Vector3(), spots = model.running!.roadWheels;
  const wheels = rig.root.getObjectsByProperty('isInstancedMesh', true)[0] as THREE.InstancedMesh;
  Object.assign(s, { trackL: 4, trackR: 4, angVel: new THREE.Vector3(0, 0.4, 0) });
  for (let i = 0; i < 90; i++) rig.update(s, 1 / 60);
  const angles = spots.map((_, i) => { wheels.getMatrixAt(i, m); v.setFromMatrixColumn(m, 0); return Math.atan2(-v.z, v.x); });
  angles.forEach((a, i) => assert.ok(Math.abs(a - Math.atan((spots[i].z - spots[2].z) / 10)) < 0.01, `axle ${i + 1}: ${a.toFixed(3)}`));
  assert.ok(angles[0] > 0.2 && angles[1] > 0.1 && angles[3] < -0.1);
  rig.dispose();
});

test('vehicles of one kind share the simple track link of the second step', () => {
  const def = getDef('tiger1') as GroundDef, model = getModel('tiger1'), of = (r: Rig) => (r as unknown as { running: { farLinks: THREE.InstancedMesh[] } }).running.farLinks.map((m) => m.geometry);
  const a = of(new Rig(def, model)), b = of(new Rig(def, model));
  assert.ok(a.length > 0);
  a.forEach((g, i) => { assert.equal(g, b[i]); });
});
