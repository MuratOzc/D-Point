import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { DEG, Rng } from '../../../src/core/math.ts';
import type { HitReport } from '../../../src/core/types/hits.ts';
import type { ShellDef } from '../../../src/core/types/weapons.ts';
import type { V3 } from '../../../src/core/types/ids.ts';
import type { VehicleDef } from '../../../src/core/types/vehicles.ts';
import type { VehicleState } from '../../../src/core/types/state.ts';
import { eraIndices, eraSpent, probeArmor, setEraSpent } from '../../../src/battle/damage/index.ts';
import { AP75, APHE88, AUTO30, HEAT105, HESH120, MG50, ROD120, make, mbt, medium, shoot, volley, between, share } from '../../helpers/damage-range.ts';

test('kill rates per penetration sit in the design bands', () => {
  between(volley(medium, APHE88, 0, { x: [-1.1, 1.1], y: [0.5, 2.3] }, 1500).perPen, 0.38, 0.6, 'frontal pen on a medium');
  between(volley(medium, APHE88, 90, { x: [-1, 0.4], y: [1.1, 1.45] }, 1000).perPen, 0.66, 0.88, 'APHE side pen through ammo');
  between(volley(medium, AP75, 90, { x: [-1, 0.4], y: [1.1, 1.45] }, 1000).perPen, 0.65, 0.85, 'AP side pen through ammo');
  between(volley(mbt, ROD120, 90, { x: [-1.6, 0.9], y: [0.7, 1.4] }, 1000).perPen, 0.48, 0.72, 'APFSDS into an MBT hull side');
});

test('an 80 degree strike bounces, a square one does not', () => {
  const at = (deg: number, shell: ShellDef): number => share(300, (rng) => {
    const d: V3 = [Math.cos(deg * DEG), 0, -Math.sin(deg * DEG)], aim: V3 = [1.25, 1.2, -0.4];
    const r = shoot(make(medium), medium, shell, [aim[0] + d[0] * 9, aim[1], aim[2] - d[2] * 9], aim, rng)!;
    if (r.plates[0].result === 'ricochet') assert.ok(Math.abs(r.plates[0].angleDeg - deg) < 0.6);
    return r.plates[0].result === 'ricochet';
  });
  between(at(80, APHE88), 0.97, 1, 'APHE at 80');
  assert.equal(at(20, APHE88), 0);
  assert.equal(at(60, ROD120), 0, 'long rods do not bounce at 60');
  between(at(84, ROD120), 0.6, 1, 'long rod at 84');
});

test('slope, spaced plate and material act on effective thickness', () => {
  const hit = (deg: number, s: ShellDef) => {
    const a = deg * DEG, r = probeArmor(medium, 0, 0, [1.25 + Math.cos(a) * 5, 1.2, Math.sin(a) * 5], [-Math.cos(a), 0, -Math.sin(a)], s, 500)!;
    assert.ok(Math.abs(r.angleDeg - deg) < 0.01);
    return r.effectiveMm / 45;
  };
  assert.ok(Math.abs(hit(0, APHE88) - 1) < 0.01);
  between(hit(60, ROD120), 1.85, 2, 'rod at 60 is close to line of sight');
  between(hit(60, HEAT105), 1.99, 2.01, 'HEAT is line of sight');
  assert.ok(hit(45, { ...APHE88, type: 'APCR' }) > hit(45, APHE88) * 1.15, 'APCR suffers on slopes');
  assert.ok(hit(60, HESH120) < 1.4, 'HESH hardly cares');
  assert.ok(hit(45, { ...APHE88, caliberMm: 152 }) < hit(45, { ...APHE88, caliberMm: 37 }), 'overmatch');
});

test('a round glancing off the mantlet underside drops into the hull roof', () => {
  let roof = 0, pens = 0;
  const rng = new Rng(11);
  for (let i = 0; i < 400; i++) {
    const y = rng.range(1.66, 1.74), x = rng.range(-0.4, 0.4);
    const r = shoot(make(medium), medium, APHE88, [x, y, 20], [x, y, 0], rng);
    if (!r || r.plates.length < 2 || r.plates[0].name !== 'Mantlet' || r.plates[0].result !== 'ricochet' || r.plates[1].name !== 'Hull roof') continue;
    roof++;
    if (r.plates[1].result === 'pen') pens++;
    assert.ok(r.plates[1].penMm < r.plates[0].penMm);
  }
  assert.ok(roof > 25 && pens > 10, `roof ${roof} pens ${pens}`);
});

test('turret plates and crew turn with the turret', () => {
  const rng = new Rng(2), v = make(medium), y = 2.05;
  const front = shoot(v, medium, MG50, [0.6, y, 20], [0.6, y, 0], rng)!;
  assert.equal(front.plates[0].group, 'turret');
  assert.equal(front.plates[0].name, 'Turret front');
  v.turretYaw = 90 * DEG;
  const left = shoot(v, medium, MG50, [20, y, 0.35 - 0.6], [0, y, 0.35 - 0.6], rng)!;
  assert.equal(left.plates[0].name, 'Turret front');
  assert.ok(Math.abs(left.plates[0].angleDeg - front.plates[0].angleDeg) < 0.01, 'same strike angle after rotating shooter and turret together');
  assert.deepEqual(left.plates[0].point, front.plates[0].point);
  v.quat.setFromAxisAngle(new Vector3(0, 1, 0), -90 * DEG);
  v.pos.set(300, 12, -80);
  const world = shoot(v, medium, MG50, [300 - 0.6, y + 12, -80 + 20], [300 - 0.6, y + 12, -80], rng);
  assert.ok(world, 'hull turned under the turret still lines up in world space');
  v.quat.identity();
  v.pos.set(0, 0, 0);
  v.turretYaw = 0;
  v.gunPitch = 15 * DEG;
  const barrel = shoot(v, medium, AUTO30, [20, 2 + Math.sin(15 * DEG) * 3, 1.4 + Math.cos(15 * DEG) * 3], [0, 2 + Math.sin(15 * DEG) * 3, 1.4 + Math.cos(15 * DEG) * 3], rng)!;
  assert.equal(barrel.parts[0].name, 'Gun barrel');
  assert.equal(barrel.outcome, 'external');
});

test('left and right sides are mirror images', () => {
  const rng = new Rng(8);
  for (let i = 0; i < 400; i++) {
    const o: V3 = [8, rng.range(0.2, 3), rng.range(-4, 4)], aim: V3 = [0, rng.range(0.4, 2.4), rng.range(-2.5, 2.5)];
    const d: V3 = [aim[0] - o[0], aim[1] - o[1], aim[2] - o[2]];
    const l = probeArmor(medium, 0.4, 0.05, o, d, APHE88, 400), r = probeArmor(medium, -0.4, 0.05, [-o[0], o[1], o[2]], [-d[0], d[1], d[2]], APHE88, 400);
    assert.equal(!l, !r);
    if (!l || !r) continue;
    assert.ok(Math.abs(l.effectiveMm - r.effectiveMm) < 1e-6 && Math.abs(l.chance - r.chance) < 1e-9 && Math.abs(l.normal[0] + r.normal[0]) < 1e-9);
  }
});

test('APHE bursts behind armour thick enough to arm it and passes through thin plate whole', () => {
  const rng = new Rng(6), frags = (def: VehicleDef) => {
    const r = shoot(make(def), def, APHE88, [20, 1.25, 1.55], [0, 1.25, 1.55], rng)!;
    return r.rays.filter((k) => k.kind === 'frag').length;
  };
  assert.ok(frags(medium) > 10);
  assert.equal(frags({ ...medium, plates: medium.plates.map((p) => ({ ...p, thicknessMm: 8 })) }), 0);
});

test('ERA defeats one jet, is used up, and does not come back', () => {
  const rng = new Rng(9), v = make(mbt), fire = () => shoot(v, mbt, HEAT105, [20, 1.2, 0.4], [0, 1.2, 0.4], rng)!;
  const first = fire();
  assert.equal(first.plates[0].material, 'era');
  assert.notEqual(first.outcome, 'pen');
  assert.deepEqual(eraSpent(v, mbt), ['era_l']);
  const second = fire();
  assert.ok(second.plates.every((p) => p.material !== 'era'));
  assert.ok(second.outcome === 'pen' || second.outcome === 'kill');
  assert.deepEqual(eraSpent(make(mbt), mbt), []);
});

test('a tandem warhead sets the ERA off and goes on to the plate behind it', () => {
  const single: ShellDef = { ...HEAT105, id: 'mono', pen: [[0, 200]] }, tandem: ShellDef = { ...single, id: 'twin', tandem: true };
  const from: V3 = [30, 1, 0.4], aim: V3 = [0, 1, 0.4];
  const at = (shell: ShellDef): { v: VehicleState; r: HitReport } => { const v = make(mbt); return { v, r: shoot(v, mbt, shell, from, aim, new Rng(5))! }; };
  const one = at(single), two = at(tandem);
  assert.ok(one.r.outcome !== 'pen' && one.r.outcome !== 'kill', one.r.outcome);
  assert.ok(two.r.outcome === 'pen' || two.r.outcome === 'kill', two.r.outcome);
  assert.deepEqual([eraSpent(one.v, mbt), eraSpent(two.v, mbt)], [['era_l'], ['era_l']]);
  const probe = (shell: ShellDef): number => probeArmor(mbt, 0, 0, from, [-1, 0, 0], shell, 500)!.effectiveMm;
  assert.ok(probe(single) > probe(tandem) + 100, `${probe(single)} against ${probe(tandem)} mm`);
});

test('spent ERA travels as plate numbers', () => {
  const v = make(mbt), copy = make(mbt);
  shoot(v, mbt, HEAT105, [30, 1, 0.4], [0, 1, 0.4], new Rng(5));
  assert.equal(eraIndices(v).length, 1);
  setEraSpent(copy, eraIndices(v));
  assert.deepEqual(eraSpent(copy, mbt), ['era_l']);
  setEraSpent(copy, []);
  assert.deepEqual(eraSpent(copy, mbt), []);
});

test('HESH scabs plate it can shake and dies on spaced armour', () => {
  const rng = new Rng(3);
  const glacis = shoot(make(medium), medium, HESH120, [0.6, 1.3, 20], [0.6, 1.3, 0], rng)!;
  assert.ok(glacis.rays.some((r) => r.kind === 'spall') && glacis.outcome !== 'nopen');
  between(volley(mbt, HESH120, 90, { x: [-1.6, 0.9], y: [0.7, 1.35] }, 200).pens / 200, 0, 0.12, 'HESH through a skirt');
});
