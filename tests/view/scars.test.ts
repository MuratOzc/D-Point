import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import type { GroundDef } from '../../src/core/types/vehicles.ts';
import type { V3 } from '../../src/core/types/ids.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { getDef, GROUND_IDS } from '../../src/content/index.ts';
import { decodeSnapshot, encodeFx, encodeSnapshot, ShellTable } from '../../src/net/protocol.ts';
import { Rope } from '../../src/view/fx/cable.ts';
import { scarOf } from '../../src/view/fx/guns.ts';
import '../../src/view/vehicles/made/make.ts';
import { barrelModules, tornBarrels } from '../../src/view/vehicles/burst.ts';
import { getModel } from '../../src/view/vehicles/index.ts';
import { Rig } from '../../src/view/vehicles/rig.ts';
import { SCAR, Scars, SCARS } from '../../src/view/vehicles/scars.ts';
import { probeArmor } from '../../src/battle/damage/probe.ts';

const ALL = [...GROUND_IDS.ww2, ...GROUND_IDS.modern];
const stateOf = (def: GroundDef) => ({
  id: 1, defId: def.id, alive: true, pos: new THREE.Vector3(40, 3, -20), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, 0.9, -0.08)), vel: new THREE.Vector3(), angVel: new THREE.Vector3(), stick: new THREE.Vector3(), turretYaw: 0, gunPitch: 0, trackL: 0, trackR: 0, throttle: 0, gearDown: true, weapons: [],
  modules: def.modules.map((m) => ({ hp: m.hp, max: m.hp })), crew: def.crew.map(() => ({ hp: 1, max: 1 })),
}) as unknown as VehicleState;
const listOf = (r: Rig) => (r as unknown as { coats: { scars: Map<string, Scars> } }).coats.scars;

for (const id of ALL) test(`${id}: hits land on what is drawn, from every side`, (t) => {
  const def = getDef(id) as GroundDef, rig = new Rig(def, getModel(id)), s = stateOf(def), shell = def.weapons[0].ammo[0].shell, d0 = new THREE.Vector3(), [w, h, l] = def.dims;
  s.turretYaw = 0.6;
  rig.update(s, 0);
  let seed = 5, shots = 0, drawn = 0;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  while (shots < 160) {
    const a = rnd() * 6.283, d: V3 = [-Math.sin(a) * 0.98, -0.2 * rnd(), -Math.cos(a) * 0.98], at: V3 = [(rnd() - 0.5) * w, rnd() * h, (rnd() - 0.5) * l], p = probeArmor(def, s.turretYaw, 0, [at[0] - d[0] * 30, at[1] - d[1] * 30, at[2] - d[2] * 30], d, shell, 100);
    if (!p || def.crew.some((c) => c.name === p.plate)) continue;
    shots++;
    const c = rig.struck(s, p.point, d0.set(...d).applyQuaternion(s.quat).toArray());
    if (!c) continue;
    drawn++;
    assert.ok(c.nor.dot(d0) < 0, 'the mark looks back at the gun');
    assert.ok(Math.abs(c.off) <= 0.71);
  }
  t.diagnostic(`${drawn} of ${shots} on the drawn shape`);
  assert.ok(drawn / shots > 0.88, `${drawn}`);
});

test('a scar on the turret stays there when the turret turns', () => {
  const def = getDef('tiger1') as GroundDef, rig = new Rig(def, getModel('tiger1')), s = stateOf(def);
  s.quat.identity();
  rig.update(s, 0);
  const y = def.turret.pivot[1] + 0.35, c = rig.struck(s, [1.1, y, def.turret.pivot[2]], [-1, 0, 0])!;
  c.mark!(scarOf(def.weapons[0].ammo[0].shell, 'pen'));
  const list = listOf(rig).get('turret')!, before = [...list.data.value.slice(0, 3)];
  assert.equal(list.count, 1);
  assert.equal(listOf(rig).get('hull')!.count, 0);
  s.turretYaw = 1;
  rig.update(s, 0.02);
  assert.deepEqual([...list.data.value.slice(0, 3)], before);
  assert.ok(Math.abs(before[0] - (c.pos.x - s.pos.x)) < 0.02);
});

test('a scar on a wheel goes round with it', () => {
  const def = getDef('centauro') as GroundDef, model = getModel('centauro'), rig = new Rig(def, model), s = stateOf(def), w = model.running!.roadWheels[0];
  s.quat.identity();
  rig.update(s, 0);
  const c = rig.struck(s, [def.dims[0] / 2, w.y + w.r * 0.6, w.z], [-1, 0, 0])!;
  c.mark!(scarOf(def.weapons[0].ammo[0].shell, 'nopen'));
  const d = listOf(rig).get('hull')!.data.value, y0 = d[1], r0 = Math.hypot(d[1] - w.y, d[2] - w.z);
  s.trackL = s.trackR = 3;
  for (let i = 0; i < 20; i++) rig.update(s, 0.02);
  assert.ok(Math.abs(d[1] - y0) > 0.1, 'moved');
  assert.ok(Math.abs(Math.hypot(d[1] - w.y, d[2] - w.z) - r0) < 0.02, 'at the same place of the wheel');
});

test('rifle bullets never push out the hole of a shell', () => {
  const l = new Scars(), at = new THREE.Vector3(), n = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(1, 0, 0);
  l.add({ kind: SCAR.hole, radius: 0.3, core: 0.2, heat: 1 }, at, n, a);
  for (let i = 0; i < SCARS * 3; i++) l.add({ kind: SCAR.splash, radius: 0.04, core: 0.2, heat: 0 }, at, n, a);
  assert.equal(l.count, SCARS);
  assert.ok(Math.abs(l.data.value[3] - 0.3) < 1e-6);
});

for (const id of ALL.filter((id) => barrelModules(getDef(id) as GroundDef).length)) test(`${id}: a broken barrel is torn, shorter and whole again after repair`, () => {
  const def = getDef(id) as GroundDef, model = getModel(id), mods = barrelModules(def), whole = model.groups.get('barrel')!.get('paint')!, rig = new Rig(def, model), s = stateOf(def);
  const g = tornBarrels(def, model, mods)!.get('paint')!, P = g.getAttribute('position'), N = g.getAttribute('normal'), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  let z = -Infinity, wrong = 0;
  for (let i = 0; i < P.count; i += 3) {
    a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1).sub(a); c.fromBufferAttribute(P, i + 2).sub(a);
    n.fromBufferAttribute(N, i).add(new THREE.Vector3().fromBufferAttribute(N, i + 1)).add(new THREE.Vector3().fromBufferAttribute(N, i + 2));
    z = Math.max(z, a.z);
    b.cross(c);
    assert.ok(Number.isFinite(b.x + n.x));
    if (b.length() > 1e-9 && b.dot(n) < 0) wrong++;
  }
  assert.equal(wrong, 0, 'faces turned inside out');
  assert.ok(z < def.gun.barrelLength * 0.95 && z > def.gun.barrelLength * 0.7, `${z}`);
  const shown = () => (rig as unknown as { barrel: THREE.Group }).barrel.children.map((o) => (o as THREE.Mesh).geometry)[0];
  rig.update(s, 0.02);
  assert.equal(shown(), whole);
  for (const i of mods) s.modules[i].hp = 0;
  rig.update(s, 0.02);
  assert.equal(shown(), g);
  for (const i of mods) s.modules[i].hp = 1;
  rig.update(s, 0.02);
  assert.equal(shown(), whole);
});

test('a tow cable hangs when slack, lies on the ground and is straight when tight', () => {
  const rope = new Rope({ height: () => 0 }), a = new THREE.Vector3(0, 0.8, 0), b = new THREE.Vector3(0, 0.8, 5);
  const run = (l: number) => {
    for (let i = 0; i < 240; i++) rope.step(1 / 60, a, b, l);
    let len = 0, low = Infinity, bow = 0;
    for (let i = 0; i < rope.p.length; i += 3) {
      if (i) len += Math.hypot(rope.p[i] - rope.p[i - 3], rope.p[i + 1] - rope.p[i - 2], rope.p[i + 2] - rope.p[i - 1]);
      low = Math.min(low, rope.p[i + 1]);
      bow = Math.max(bow, Math.abs(rope.p[i + 1] - 0.8));
    }
    return { len, low, bow };
  };
  const slack = run(6);
  assert.ok(Math.abs(slack.len - 6) < 0.25, `${slack.len}`);
  assert.ok(slack.low > 0.01 && slack.low < 0.03, `${slack.low}`);
  const tight = run(5);
  assert.ok(tight.bow < 0.06, `${tight.bow}`);
});

test('flaps that are gone from the state are gone from the wing', () => {
  const def = getDef('p51d'), rig = new Rig(def, getModel('p51d')), s = { ...stateOf(getDef('tiger1') as GroundDef), defId: 'p51d', weapons: [], modules: def.modules.map((m) => ({ hp: m.hp, max: m.hp })), crew: [{ hp: 1, max: 1 }], flaps: 0.5 } as unknown as VehicleState;
  const flaps = (rig as unknown as { nodes: { list: { def: { name: string }; obj: THREE.Group }[] } }).nodes.list.filter((n) => n.def.name === 'flap'), shown = () => { rig.update(s, 0.02); return flaps.map((n) => n.obj.visible); };
  assert.ok(flaps.length > 0);
  assert.ok(shown().every(Boolean));
  s.flaps = undefined;
  assert.ok(!shown().some(Boolean));
});

test('online a hit still says where on the hull it sits, with or without a known place', () => {
  const table = new ShellTable(), shell = getDef('tiger1').weapons[0].ammo[0].shell, hit = (hull?: V3) => ({ t: 'armorHit' as const, pos: [10, 2, -30] as V3, normal: [0, 0, 1] as V3, dir: [0, 0, -1] as V3, outcome: 'pen' as const, shell, victimId: 9, hull });
  const back = decodeSnapshot(encodeSnapshot(5, [], [hit([-1.234, 0.75, 3.021]), hit()].map((e) => ({ ago: 0, bytes: encodeFx({ k: 'event', e }, table) }))), table, new Map()).fx.map((f) => (f.r.k === 'event' && f.r.e.t === 'armorHit' ? f.r.e : null));
  assert.equal(back.length, 2);
  back[0]!.hull!.forEach((v, i) => { assert.ok(Math.abs(v - [-1.234, 0.75, 3.021][i]) < 0.0011, `${v}`); });
  assert.equal(back[1]!.hull, undefined);
  assert.equal(back[1]!.victimId, 9);
});
