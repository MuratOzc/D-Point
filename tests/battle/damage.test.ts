import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { DEG, Rng } from '../../src/core/math.ts';
import type { HitReport } from '../../src/core/types/hits.ts';
import type { ShellDef } from '../../src/core/types/weapons.ts';
import type { V3, VehicleId } from '../../src/core/types/ids.ts';
import type { VehicleDef } from '../../src/core/types/vehicles.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { GROUND_IDS, getDef } from '../../src/content/index.ts';
import { eraIndices, eraSpent, fitness, probeArmor, rackRounds, resolveBlast, resolveHit, setEraSpent, sweepVehicle, tickDamage } from '../../src/battle/damage/index.ts';
import { AP75, APHE88, AUTO30, HE152, HE20, HEAT105, HESH120, MG50, ROD120, ctx, fighter, hail, light, make, mbt, medium, shoot, volley } from '../helpers/damage-range.ts';

const between = (v: number, lo: number, hi: number, what: string) => assert.ok(v >= lo && v <= hi, `${what}: ${v.toFixed(3)} not in ${lo}..${hi}`);
const ix = (def: VehicleDef, id: string) => def.modules.findIndex((m) => m.id === id);
const crewIx = (def: VehicleDef, id: string) => def.crew.findIndex((m) => m.id === id);
const run = (v: VehicleState, def: VehicleDef, seconds: number, rng = new Rng(4)): string | null => {
  for (let t = 0; t < seconds; t += 0.05) {
    const c = tickDamage(v, def, 0.05, rng);
    if (c) return c;
  }
  return null;
};
const share = (n: number, f: (rng: Rng) => boolean, seed = 5) => {
  const rng = new Rng(seed);
  let k = 0;
  for (let i = 0; i < n; i++) if (f(rng)) k++;
  return k / n;
};

test('kill rates per penetration sit in the design bands', () => {
  between(volley(medium, APHE88, 0, { x: [-1.1, 1.1], y: [0.5, 2.3] }, 1500).perPen, 0.38, 0.6, 'frontal pen on a medium');
  between(volley(medium, APHE88, 90, { x: [-1, 0.4], y: [1.1, 1.45] }, 1000).perPen, 0.66, 0.88, 'APHE side pen through ammo');
  between(volley(medium, AP75, 90, { x: [-1, 0.4], y: [1.1, 1.45] }, 1000).perPen, 0.65, 0.85, 'AP side pen through ammo');
  between(volley(mbt, ROD120, 90, { x: [-1.6, 0.9], y: [0.7, 1.4] }, 1000).perPen, 0.48, 0.72, 'APFSDS into an MBT hull side');
});

test('autocannon and machine-gun fire wears a tank down instead of deleting it', () => {
  between(volley(medium, AUTO30, 90, { x: [-2.4, 2.4], y: [0.6, 1.5] }).perPen, 0.01, 0.15, '30 mm kill chance per pen');
  assert.equal(volley(medium, MG50, 90, { x: [-2.4, 2.4], y: [0.6, 1.5] }).pens, 0);
});

test('racks empty in order, and an empty rack cannot detonate', () => {
  const v = make(medium, 0.4);
  assert.equal(rackRounds(v, medium, ix(medium, 'ready')), 0);
  assert.equal(rackRounds(v, medium, ix(medium, 'ammo_l')), 0);
  assert.ok(rackRounds(v, medium, ix(medium, 'ammo_r')) > 20);
  const left = ix(medium, 'ammo_l'), right = ix(medium, 'ammo_r'), rng = new Rng(3);
  let blown = 0, holed = 0;
  for (let i = 0; i < 300; i++) {
    const t = make(medium, 0.4), r = shoot(t, medium, AP75, [20, 1.25, rng.range(-0.3, 0.9)], [0, 1.25, 0.3], rng)!;
    if (t.modules[left].hp <= 0) holed++;
    if (r.deathCause !== 'ammo') continue;
    blown++;
    assert.equal(t.modules[right].hp, 0);
  }
  assert.ok(holed > 200 && blown > 100, `${holed} ${blown}`);
  assert.equal(volley(medium, AP75, 90, { x: [-1, 0.4], y: [1.1, 1.45] }, 300, 3, 0).causes.ammo, undefined);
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

test('the probe predicts live fire', () => {
  const rng = new Rng(21);
  for (const [def, s] of [[medium, APHE88], [medium, AP75], [mbt, ROD120], [mbt, HEAT105]] as const) {
    let predicted = 0, live = 0;
    for (let i = 0; i < 1500; i++) {
      const az = rng.range(0, 360) * DEG, aim: V3 = [rng.range(-1, 1), rng.range(0.7, 2.3), rng.range(-1.8, 1.8)];
      const from: V3 = [aim[0] + Math.sin(az) * 15, aim[1] + 0.5, aim[2] + Math.cos(az) * 15], v = make(def);
      const p = probeArmor(def, 0, 0, from, [aim[0] - from[0], aim[1] - from[1], aim[2] - from[2]], s, 500);
      const r = shoot(v, def, s, from, aim, rng);
      assert.equal(!p, !r);
      if (!p || !r) continue;
      predicted += p.chance;
      if (r.outcome === 'pen' || r.outcome === 'kill') live++;
    }
    assert.ok(Math.abs(predicted - live) / 1500 < 0.06, `${def.id} ${s.type}: probe ${predicted.toFixed(0)}, live ${live}`);
  }
});

test('the probe is pure and quick enough for a heat map', () => {
  const p = probeArmor(medium, 0, 0, [0.7, 1.3, 20], [0, 0, -1], APHE88, 500)!;
  assert.equal(p.plate, 'Glacis');
  assert.ok(p.behind.includes('Driver') && p.normal[2] > 0 && Math.abs(p.point[1] - 1.3) < 1e-6);
  assert.equal(probeArmor(medium, 0, 0, [9, 9, 9], [0, 1, 0], APHE88, 500), null);
  const t0 = performance.now();
  for (let i = 0; i < 20000; i++) probeArmor(medium, 0, 0, [(i % 200) / 100 - 1, 0.5 + (i % 170) / 100, 20], [0, 0, -1], APHE88, 500);
  assert.ok(performance.now() - t0 < 600, `${(performance.now() - t0).toFixed(0)} ms for 20000 probes`);
});

test('the same seed gives the same report', () => {
  const fire = () => {
    const rng = new Rng(77), v = make(medium);
    return [0, 1, 2, 3].map((i) => shoot(v, medium, APHE88, [12, 1.4, 12 - i], [0, 1.2, 0.3], rng)!);
  };
  assert.deepEqual(fire(), fire());
});

test('reports are complete and stay within budget', () => {
  const rng = new Rng(31);
  for (let i = 0; i < 300; i++) {
    const v = make(medium), a = rng.range(0, 6.28), r = shoot(v, medium, APHE88, [Math.sin(a) * 15, 1.9, Math.cos(a) * 15], [0, rng.range(0.7, 2), 0], rng);
    if (!r) continue;
    assert.ok(r.rays.length <= 60 && r.rays[0].kind === 'core' && r.plates.length + r.parts.length > 0);
    assert.ok(Math.abs(Math.hypot(...r.dir) - 1) < 0.01);
    assert.deepEqual(r.crewHp, v.crew.map((c) => c.hp));
    assert.deepEqual(r.moduleHp, v.modules.map((m) => m.hp));
    assert.equal(r.outcome === 'kill', r.deathCause !== null);
    for (const p of r.parts) assert.ok(p.after < p.before && p.killed === (p.after <= 0));
    for (const ray of r.rays) assert.ok([...ray.from, ...ray.to].every(Number.isFinite));
    assert.ok(v.alive, 'the match owns v.alive');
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

test('blow-out bustle ammunition vents: the tank lives but the rounds are gone', () => {
  const rng = new Rng(12);
  let vented = 0;
  for (let i = 0; i < 200; i++) {
    const v = make(mbt), r = shoot(v, mbt, ROD120, [20, 1.9, -1.45], [0, 1.9, -1.45], rng)!;
    assert.notEqual(r.deathCause, 'ammo');
    if (v.modules[ix(mbt, 'bustle')].hp > 0) continue;
    vented++;
    assert.ok(v.weapons[0].ammo[0] <= 6 && v.weapons[0].ammo[0] > 0, `left ${v.weapons[0].ammo[0]}`);
  }
  assert.ok(vented > 100, `vented ${vented}`);
});

test('HESH scabs plate it can shake and dies on spaced armour', () => {
  const rng = new Rng(3);
  const glacis = shoot(make(medium), medium, HESH120, [0.6, 1.3, 20], [0.6, 1.3, 0], rng)!;
  assert.ok(glacis.rays.some((r) => r.kind === 'spall') && glacis.outcome !== 'nopen');
  between(volley(mbt, HESH120, 90, { x: [-1.6, 0.9], y: [0.7, 1.35] }, 200).pens / 200, 0, 0.12, 'HESH through a skirt');
});

test('big HE crushes thin armour and is shrugged off by thick', () => {
  const on = (def: VehicleDef, from: V3, aim: V3) => share(150, (rng) => shoot(make(def), def, HE152, from, aim, rng)!.outcome === 'kill');
  assert.ok(on(light, [20, 1.3, 0.3], [0, 1.3, 0.3]) > 0.9);
  assert.ok(on(mbt, [0.4, 1.2, 20], [0.4, 1.2, 0]) < 0.05);
  const over = shoot(make(light), light, HE152, [20, 1.9, 0.3], [0, 1.9, 0.3], new Rng(1))!;
  assert.ok(over.deathCause === 'overpressure' || over.deathCause === 'ammo');
});

const near = (def: VehicleDef, shell: ShellDef, tnt: number, d: number) => {
  const rng = new Rng(14);
  let kill = 0, track = 0;
  for (let i = 0; i < 120; i++) {
    const v = make(def), side = rng.chance(0.5) ? 1 : -1;
    const r = resolveBlast(v, def, shell, new Vector3(side * (d + def.dims[0] / 2), 0.1, rng.range(-1.5, 1.5)), tnt, ctx(rng));
    if (r?.outcome === 'kill') kill++;
    if (v.modules[ix(def, 'track_l')].hp <= 0 || v.modules[ix(def, 'track_r')].hp <= 0) track++;
  }
  return { kill: kill / 120, track: track / 120 };
};
test('blast radii: 500 kg bomb, 152 mm near miss, light armour', () => {
  const bomb: ShellDef = { ...HE152, id: 'b500', type: 'BOMB', caliberMm: 390, tntKg: 240 };
  assert.ok(near(mbt, bomb, 240, 5).kill > 0.9, `MBT at 5 m ${near(mbt, bomb, 240, 5).kill}`);
  const loose = near(mbt, bomb, 240, 10);
  assert.ok(loose.kill < 0.1 && loose.track > 0.9, `MBT at 10 m ${JSON.stringify(loose)}`);
  assert.ok(near(light, bomb, 240, 10).kill > 0.8);
  assert.ok(near(light, bomb, 240, 45).kill < 0.05);
  const he = near(medium, HE152, 5.9, 1.4);
  assert.ok(he.kill < 0.1 && he.track > 0.8, JSON.stringify(he));
  assert.equal(resolveBlast(make(medium), medium, HE152, new Vector3(60, 0, 0), 5.9, ctx(new Rng(1))), null);
  assert.equal(near(medium, HE20, 0.011, 1).kill, 0);
});

test('aircraft: rifle-calibre holes add up, 20 mm bites, a near missile burst kills, a far one does not', () => {
  const hitsToKill = (s: ShellDef) => {
    const rng = new Rng(40);
    let hits = 0;
    for (let k = 0; k < 60; k++) {
      const v = make(fighter);
      for (let i = 0; i < 400; i++) {
        const x = rng.gauss() * 2, y = rng.gauss() * 0.5, r = shoot(v, fighter, s, [x, y + 1, -40], [x, y, 0], rng);
        if (r) hits++;
        if (r?.deathCause) break;
      }
    }
    return hits / 60;
  };
  between(hitsToKill(MG50), 8, 30, '.50 hits');
  between(hitsToKill(HE20), 2.5, 8, '20 mm HE hits');
  const missile = (d: number) => share(200, (rng) => {
    const a = rng.next() * 6.28;
    return !!resolveBlast(make(fighter), fighter, { ...HE152, type: 'IRAAM' }, new Vector3(Math.cos(a) * d, Math.sin(a) * d, 0), 5, ctx(rng))?.deathCause;
  });
  assert.ok(missile(4) > 0.85, `4 m ${missile(4)}`);
  assert.ok(missile(18) < 0.1, `18 m ${missile(18)}`);
  const v = make(fighter);
  v.crew[0].hp = 0;
  assert.equal(tickDamage(v, fighter, 0.02, new Rng(1)), 'crew');
});

test('sweep returns the contact distance and resolveHit confirms it', () => {
  const v = make(medium);
  v.pos.set(100, 5, -40);
  const from = new Vector3(100, 6.2, 0), to = new Vector3(100, 6.2, -60), t = sweepVehicle(v, medium, from, to);
  between(t, 37.2, 37.6, 'glacis distance');
  const p = from.clone().lerp(to, t / from.distanceTo(to));
  assert.ok(resolveHit(v, medium, APHE88, p, new Vector3(0, 0, -770), ctx(new Rng(1))));
  assert.equal(sweepVehicle(v, medium, from, new Vector3(100, 6.2, -20)), -1);
  assert.equal(sweepVehicle(v, medium, new Vector3(100, 9.5, 0), new Vector3(100, 9.5, -60)), -1, 'over the turret');
  assert.equal(resolveHit(v, medium, APHE88, new Vector3(100, 9.5, 0), new Vector3(0, 0, -770), ctx(new Rng(1))), null);
});

test('strike direction is taken in the moving frame of the victim', () => {
  const v = make(medium);
  v.vel.set(0, 0, 400);
  const r = resolveHit(v, medium, AP75, new Vector3(3, 1.2, 0), new Vector3(-400, 0, 0), ctx(new Rng(1)))!;
  assert.ok(Math.abs(r.plates[0].angleDeg - 45) < 0.5 && r.dir[2] < -0.7);
});

test('spawn protection and wrecks take the hit without losing parts', () => {
  for (const mod of [{ invulnerableUntil: 99 }, { alive: false }]) {
    const v = Object.assign(make(medium), mod), r = shoot(v, medium, APHE88, [20, 1.3, 0.3], [0, 1.3, 0.3], new Rng(2))!;
    assert.equal(r.parts.length, 0);
    assert.equal(r.outcome, 'nopen');
    assert.equal(!!r.spawnProtected, 'invulnerableUntil' in mod);
    assert.deepEqual(r.moduleHp, medium.modules.map((m) => m.hp));
  }
});

test('an unattended fire cooks off ammunition between 12 and 25 s; an extinguisher prevents it', () => {
  const times: number[] = [];
  for (let s = 1; s <= 60; s++) {
    const v = make(medium), rng = new Rng(s);
    v.fire = 0.01;
    let t = 0, cause = null;
    while (!cause && t < 60) { cause = tickDamage(v, medium, 0.05, rng); t += 0.05; }
    assert.equal(cause, 'ammo');
    times.push(t);
  }
  assert.ok(Math.min(...times) >= 11.9 && Math.max(...times) <= 25.2, `${Math.min(...times)}..${Math.max(...times)}`);
  const v = make(medium);
  v.fire = 0.01;
  assert.equal(run(v, medium, 5), null);
  v.repair = { kind: 'extinguish', left: 3, total: 3 };
  assert.equal(run(v, medium, 60), null);
  assert.equal(v.fire, 0);
  assert.equal(v.repair.kind, 'none');
  const empty = make(medium, 0);
  empty.fire = 0.01;
  assert.equal(run(empty, medium, 60), 'fire');
});

test('someone takes the gunner seat, and the vehicle fights again', () => {
  const v = make(medium), g = crewIx(medium, 'gunner');
  v.crew[g].hp = 0;
  assert.equal(fitness(v, medium).canFire, false);
  assert.equal(run(v, medium, 1), null);
  assert.equal(v.repair.kind, 'crew');
  assert.ok(v.repair.left > 0 && v.repair.left < v.repair.total);
  run(v, medium, 8);
  assert.ok(v.crew[g].hp > 0 && v.crew[crewIx(medium, 'commander')].hp === 0);
  assert.equal(fitness(v, medium).canFire, true);
  assert.equal(v.repair.kind, 'none');
  v.crew[crewIx(medium, 'driver')].hp = 0;
  v.repair = { kind: 'repair', left: 20, total: 20 };
  run(v, medium, 8);
  assert.ok(v.crew[crewIx(medium, 'driver')].hp > 0, 'swap runs alongside a repair');
  assert.equal(v.repair.kind, 'repair');
});

test('the vehicle is lost when one crewman is left', () => {
  const v = make(medium);
  for (const id of ['driver', 'radio', 'gunner']) v.crew[crewIx(medium, id)].hp = 0;
  assert.equal(tickDamage(v, medium, 0.02, new Rng(1)), null);
  v.crew[crewIx(medium, 'loader')].hp = 0;
  assert.equal(tickDamage(v, medium, 0.02, new Rng(1)), 'crew');
});

test('broken modules cripple the right function and field repair restores it', () => {
  const v = make(medium), set = (id: string, hp: number) => { v.modules[ix(medium, id)].hp = hp; };
  assert.deepEqual(fitness(v, medium), { drive: 1, steer: 1, traverse: 1, elevate: 1, reload: 1, aim: 1, canFire: true, canMove: true, canSee: true });
  set('track_l', 0);
  assert.deepEqual([fitness(v, medium).canMove, fitness(v, medium).steer], [false, 0]);
  set('engine', 40);
  set('traverse', 0);
  set('barrel', 0);
  set('ready', 0);
  assert.equal(fitness(v, medium).traverse, 0.15);
  assert.equal(fitness(v, medium).canFire, false);
  v.crew[crewIx(medium, 'loader')].hp = 0;
  assert.equal(fitness(v, medium).reload, 0.5);
  v.repair = { kind: 'repair', left: 2, total: 2 };
  run(v, medium, 2.5);
  const f = fitness(v, medium);
  assert.deepEqual([f.drive, f.traverse, f.canFire, f.canMove], [1, 1, true, true]);
  assert.equal(v.modules[ix(medium, 'ready')].hp, 0, 'a burnt-out rack stays empty');
});

const THIN: VehicleId[] = ['m18', 'centauro', 'sprutsd'];
const PZ4: VehicleId[] = ['panzer4h', 'brummbar'];
const TANKS = [...GROUND_IDS.ww2, ...GROUND_IDS.modern].filter((id) => ['medium', 'heavy', 'mbt', 'td'].includes(getDef(id).cls) && !THIN.includes(id));
const round = (id: VehicleId, weapon: number, type = 0) => getDef(id).weapons[weapon].ammo[type].shell;
const FROM: [string, number, number][] = [['front', 0, 0], ['side', 90, 0], ['rear', 180, 0], ['above', 180, 30]];

test('300 rifle-calibre hits do nothing at all to a closed tank', () => {
  for (const shell of [round('tiger1', 1), round('il2m', 1), round('leopard2a7', 1)]) {
    assert.ok(shell.caliberMm < 8);
    for (const id of TANKS) for (const [name, yaw, elev] of FROM) {
      const r = hail(getDef(id), shell, yaw, elev, 300, 1);
      assert.equal(r.hits, 300);
      assert.deepEqual([...r.worn].filter(([, w]) => w > 0), [], `${shell.name} on ${id}, ${name}`);
    }
  }
});

test('.50 AP wears only the sights of a tank and kills what is really thin', () => {
  const ap = round('sherman76', 2);
  for (const id of TANKS) {
    const r = hail(getDef(id), ap, 90, 0, 300, 2), worn = (k: string) => r.worn.get(k) ?? 0;
    assert.equal(r.kills, 0);
    assert.deepEqual([worn('track_l'), worn('track_r'), worn('barrel')], [0, 0, 0], id);
    if (PZ4.includes(id)) assert.ok(worn('crew') < 0.75, 'only splinters from the 20 mm engine sides reach the crew');
    else assert.deepEqual([worn('crew'), worn('radiator')], [0, 0], id);
    assert.ok(worn('optics') < 0.4, `${id} sights ${worn('optics')}`);
  }
  for (const [id, lo, hi] of [['m18', 6, 40], ['bmp2m', 12, 50], ['centauro', 10, 90]] as const) {
    const r = hail(getDef(id), ap, 90, 0, 400, 12);
    assert.ok(r.kills >= 10, `${id}: ${r.kills} of 12 killed`);
    between(r.atKill, lo, hi, `${id}: hits to kill`);
  }
  between(hail(getDef('m18'), ap, 90, 0, 8, 12).kills, 0, 9, 'one short burst is no sure kill');
  for (let seed = 1; seed <= 8; seed++) {
    const r = hail(getDef('wirbelwind'), ap, 90, 0, 100, 1, seed);
    assert.ok(r.kills || r.worn.get('crew') === 1, `seed ${seed}: nobody in the open turret is hit`);
  }
});

test('autocannons break tracks, but not with a handful of hits', () => {
  const track = (id: VehicleId, shell: ShellDef, hits: number) => hail(getDef(id), shell, 90, 0, hits, 3).worn.get('track_l')!;
  for (const id of ['t34_85', 'tiger1', 'm1a2'] as const) {
    between(track(id, round('wirbelwind', 0, 2), 100), 0.02, 0.2, `${id}: 100 hits of 20 mm AP`);
    between(track(id, round('wirbelwind', 0, 0), 100), 0.15, 0.6, `${id}: 100 hits of 20 mm HE`);
    assert.ok(track(id, round('bmp2m', 0, 0), 8) < 1, `${id}: 8 hits of 30 mm`);
    assert.ok(track(id, round('bmp2m', 0, 0), 60) >= 0.9, `${id}: 60 hits of 30 mm`);
  }
});

test('fighter guns need a steep dive to hurt a tank', () => {
  const api = round('p51d', 0), inside = ['crew', 'engine', 'radiator', 'fuel', 'ammo', 'transmission', 'breech'];
  const hurt = (id: VehicleId, elev: number) => { const r = hail(getDef(id), api, 180, elev, 200, 2); return Math.max(...inside.map((k) => r.worn.get(k) ?? 0)); };
  for (const id of TANKS) if (getDef(id).era === 'ww2' && !PZ4.includes(id)) assert.equal(hurt(id, 20), 0, `${id} from a shallow dive`);
  for (const id of ['t34_85', 'sherman76', 'panzer4h', 'panther_g'] as const) assert.ok(hurt(id, 60) > 0.3, `${id} from a steep dive`);
  assert.equal(hail(getDef('tiger1'), api, 180, 60, 200, 2).kills, 0);
});
