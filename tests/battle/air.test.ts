import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { DEG, Rng, clamp } from '../../src/core/math.ts';
import type { AirDef } from '../../src/core/types/vehicles.ts';
import type { AirId } from '../../src/core/types/ids.ts';
import type { BattleMap, MapProp } from '../../src/world/types.ts';
import type { ControlInput } from '../../src/core/types/input.ts';
import type { ModuleType } from '../../src/core/types/armour.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { AIR_IDS, getAir } from '../../src/content/index.ts';
import { AIR_TRAITS } from '../../src/content/traits.ts';
import { stallNow, stepAir, type AirStep } from '../../src/battle/air/index.ts';
import { flapLimit, flapLift, flapNext, flapStrain, indicated, partOf, pressFlaps, readyFlaps } from '../../src/battle/air/flaps.ts';
import type { Fitness } from '../../src/battle/damage/index.ts';
import { neutralInput } from '../../src/battle/match/index.ts';
import { createMap } from '../helpers/maps.ts';
import { FIT, finite, headingOf, healthy, makeVehicle, noseOf, testMap } from '../helpers/dynamics.ts';
import { flightTrial, turnAim, type AirTrial } from '../helpers/trials.ts';

const DEFS = [...AIR_IDS.ww2, ...AIR_IDS.modern].map(getAir).filter((d) => !d.rotor);
const AGILE = DEFS.filter((d) => d.cls !== 'bomber'), BOMBERS = DEFS.filter((d) => d.cls === 'bomber'), FIGHTERS = DEFS.filter((d) => d.cls === 'fighter');
const RATES = [60, 30];
const SKY = testMap({ height: () => -30000 });

function fly(v: VehicleState, d: AirDef, i: ControlInput, seconds: number, each?: (r: AirStep, t: number) => boolean | void, o: { hz?: number; map?: BattleMap; fit?: () => Fitness; destroyed?: Set<number> } = {}) {
  const hz = o.hz ?? 60, n = Math.round(seconds * hz);
  for (let k = 1; k <= n; k++) {
    const r = stepAir(v, d, i, o.fit?.() ?? FIT, o.map ?? SKY, 1 / hz, o.destroyed);
    assert.ok(finite(v), `${d.id}: state is not finite`);
    if (each?.(r, k / hz)) return k / hz;
  }
  return Infinity;
}
const safe = (d: AirDef) => (r: AirStep) => { assert.ok(!r.breakup && !r.crashed, `${d.id} ${r.breakup ? 'breaks up' : 'crashes'}`); };
const input = (throttle: number, o: Partial<ControlInput> = {}): ControlInput => Object.assign(neutralInput(), { throttle }, o);
const bankOf = (v: VehicleState) => Math.abs(Math.asin(clamp(new Vector3(1, 0, 0).applyQuaternion(v.quat).y, -1, 1))) / DEG;
const upOf = (v: VehicleState) => new Vector3(0, 1, 0).applyQuaternion(v.quat).y;
const within = (x: number, lo: number, hi: number, what: string) => assert.ok(x >= lo && x <= hi, `${what}: ${x.toFixed(2)} not in ${lo}..${hi}`);
const wreck = (v: VehicleState, d: AirDef, type: ModuleType, share: number) => d.modules.forEach((m, k) => { if (m.type === type) v.modules[k].hp = v.modules[k].max * share; });
const glide = (v: VehicleState, i: ControlInput, d: AirDef, clear: number, wheels: boolean) => {
  const deg = clear > 12 ? (wheels ? -3 : -2.5) : clear > 4 ? -1.5 : wheels ? -0.6 : -0.4;
  i.aim.set(0, Math.sin(deg * DEG), Math.cos(deg * DEG));
  i.throttle = v.grounded ? 0 : clamp(0.35 + (d.stallMs * 1.25 - v.vel.length()) * 0.08, 0, 1);
};

test('the registry has every aircraft', () => {
  assert.deepEqual([...AIR_IDS.ww2, ...AIR_IDS.modern].sort(), Object.keys(AIR_TRAITS).sort());
});

test('speed, turn, climb and roll match the real aircraft', () => {
  const T = new Map<string, AirTrial>(DEFS.map((d) => [d.id, flightTrial(d)]));
  const rows: Partial<Record<AirId, { top: [number, number]; turn: [number, number]; climb: [number, number]; roll: [number, number] }>> = {
    p51d: { top: [600, 700], turn: [19, 24], climb: [15, 23], roll: [80, 120] },
    bf109k: { top: [580, 640], turn: [17, 23], climb: [18, 27], roll: [70, 120] },
    fw190a8: { top: [560, 590], turn: [21, 25], climb: [13, 19], roll: [140, 170] },
    la7: { top: [590, 620], turn: [17, 21], climb: [19, 25], roll: [95, 120] },
    il2m: { top: [380, 430], turn: [20, 27], climb: [6, 12], roll: [40, 80] },
    hs129: { top: [340, 385], turn: [19, 28], climb: [6, 11], roll: [40, 80] },
    b29: { top: [440, 510], turn: [32, 60], climb: [4, 10], roll: [8, 20] },
    he177: { top: [400, 460], turn: [28, 55], climb: [3, 9], roll: [12, 25] },
    f16c: { top: [1230, 1380], turn: [15, 23], climb: [170, 260], roll: [200, 330] },
    su27: { top: [1280, 1420], turn: [14, 22], climb: [170, 260], roll: [180, 300] },
    a10c: { top: [660, 740], turn: [19, 28], climb: [20, 36], roll: [80, 150] },
    su25: { top: [890, 980], turn: [19, 28], climb: [35, 62], roll: [75, 140] },
    b2: { top: [780, 900], turn: [50, 80], climb: [10, 26], roll: [12, 30] },
    tu160: { top: [980, 1070], turn: [85, 115], climb: [40, 75], roll: [12, 30] },
  };
  for (const d of DEFS) {
    const r = T.get(d.id)!, w = rows[d.id]!;
    within(r.top, ...w.top, `${d.id} top speed`);
    within(r.turnSustained, ...w.turn, `${d.id} sustained 360`);
    within(r.climb, ...w.climb, `${d.id} climb`);
    within(r.rollDegS, ...w.roll, `${d.id} roll rate`);
    assert.ok(r.altDrift < 25, `${d.id} drifts ${r.altDrift.toFixed(0)} m with the aim on the horizon`);
    assert.ok(r.peakG <= d.gLimit[1] + 0.2, `${d.id} instructor pulls ${r.peakG.toFixed(1)} g`);
  }
  assert.ok(T.get('p51d')!.turnKmh < 420, 'a hard turn must bleed speed');
});

test('hands off with the aim on the horizon it flies level for minutes', () => {
  for (const hz of RATES) for (const d of DEFS) for (const throttle of [0.7, 1]) {
    const v = makeVehicle(d, { y: 1500, speed: d.cornerMs }), i = input(throttle);
    let bank = 0, wave = 0, last = 0;
    fly(v, d, i, 180, (r, t) => {
      safe(d)(r);
      if (t < 60) return;
      bank = Math.max(bank, bankOf(v));
      wave = Math.max(wave, Math.abs(v.vel.y - last) * hz);
      last = v.vel.y;
      if (t < 60 + 2 / hz) wave = 0;
    }, { hz });
    within(v.pos.y, 1470, 1530, `${d.id} altitude after 3 min at ${throttle}`);
    assert.ok(bank < 0.5 && wave < 0.35, `${d.id} is not steady: bank ${bank.toFixed(2)}, ${wave.toFixed(2)} m/s^2`);
    assert.ok(Math.abs(headingOf(v)) < 0.01);
  }
});

const directions = (n: number) => {
  const rng = new Rng(11), out = [[0, 1, 0], [0, 0, -1], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0.7, -0.7], [0, -0.7, -0.7], [0.001, 0, -1]].map(([x, y, z]) => new Vector3(x, y, z).normalize());
  while (out.length < n) { const y = rng.range(-1, 1), a = rng.range(0, 2 * Math.PI), r = Math.sqrt(1 - y * y); out.push(new Vector3(r * Math.cos(a), y, r * Math.sin(a))); }
  return out;
};

function capture(d: AirDef, dir: Vector3, limit: number, hold: number, hz: number) {
  const v = makeVehicle(d, { y: 4000, speed: d.cornerMs * (dir.y < -0.2 ? 0.95 : 1.15) }), i = input(dir.y < -0.2 ? 0 : 1.1, { brake: dir.y < -0.2 });
  i.aim.copy(dir);
  let t = 0, over = 0;
  fly(v, d, i, limit, (r, now) => {
    assert.ok(!r.breakup, `${d.id} breaks up aiming at ${dir.toArray().map((c) => c.toFixed(2))}`);
    const e = noseOf(v).angleTo(dir) / DEG;
    if (!t && e < 3) t = now;
    if (t) over = Math.max(over, e);
    return t > 0 && now > t + hold;
  }, { hz });
  return { t, over };
}

test('mouse aim reaches 200 directions, straight up and behind included, without overshooting', () => {
  for (const hz of RATES) for (const d of AGILE) {
    let sum = 0, late = 0;
    const all = directions(200);
    for (const dir of all) {
      const { t, over } = capture(d, dir, 30, dir.y > 0.5 ? 3 : 6, hz), at = dir.toArray().map((c) => c.toFixed(2)).join();
      assert.ok(t > 0, `${d.id} never points at ${at} (${hz} Hz)`);
      assert.ok(over < 30, `${d.id} swings ${over.toFixed(0)} deg past ${at} (${hz} Hz)`);
      sum += t;
      late = Math.max(late, t);
    }
    assert.ok(sum / all.length < 10, `${d.id} needs ${(sum / all.length).toFixed(1)} s on average, ${late.toFixed(1)} at worst`);
  }
});

test('heavy bombers reach every direction they can sustain', () => {
  for (const d of BOMBERS) for (const dir of directions(200)) {
    const aim = dir.clone().setY(0);
    if (aim.lengthSq() < 1e-6) aim.set(0, 0, -1);
    aim.normalize().setY(clamp(dir.y, -0.25, 0.05)).normalize();
    const { t, over } = capture(d, aim, 110, 8, 30);
    assert.ok(t > 0 && over < 12, `${d.id} at ${aim.toArray().map((c) => c.toFixed(2))}: ${t.toFixed(0)} s, ${over.toFixed(0)} deg`);
  }
});

test('climbs straight up until the speed is gone, then recovers', () => {
  for (const hz of RATES) for (const d of AGILE) {
    const v = makeVehicle(d, { y: 1000, speed: d.cornerMs * 1.4 }), i = input(1.1);
    i.aim.set(0, 1, 0);
    let best = 0, slow = Infinity;
    fly(v, d, i, 60, (r) => { safe(d)(r); best = Math.max(best, noseOf(v).y); slow = Math.min(slow, v.vel.length()); }, { hz });
    assert.ok(best > 0.99, `${d.id} never points up: ${best.toFixed(2)}`);
    if (d.id !== 'f16c' && d.id !== 'su27') assert.ok(slow < d.stallMs * 0.6, `${d.id} hangs on its engine at ${slow.toFixed(0)} m/s`);
    else assert.ok(v.pos.y > 7000, `${d.id} only reaches ${v.pos.y.toFixed(0)} m`);
    i.aim.set(0, 0, 1);
    fly(v, d, i, 45, safe(d), { hz });
    assert.ok(upOf(v) > 0.98 && Math.abs(v.vel.y) < 6 && v.vel.length() > d.stallMs * 1.2, `${d.id} does not recover: up ${upOf(v).toFixed(2)}, vy ${v.vel.y.toFixed(0)}`);
  }
});

test('loops, rolls, inverted flight and split-S', () => {
  for (const d of AGILE) {
    const v = makeVehicle(d, { y: 2500, speed: d.cornerMs * 1.3 }), i = input(1.1, { pitch: 1 });
    let turned = 0, prev = noseOf(v), g = 0;
    const loop = fly(v, d, i, 40, (r) => { safe(d)(r); const n = noseOf(v); turned += n.angleTo(prev); prev = n; g = Math.max(g, v.gLoad); return turned > 2 * Math.PI; });
    assert.ok(loop < 30, `${d.id} cannot loop`);
    within(g / d.gLimit[1], 0.8, 1.12, `${d.id} pitch key g over limit`);

    const w = makeVehicle(d, { y: 4000, speed: d.cornerMs * 1.1 }), j = input(1, { roll: 1 });
    fly(w, d, j, 15, (r) => { safe(d)(r); return upOf(w) < -0.97; });
    assert.ok(upOf(w) < -0.9, `${d.id} does not roll inverted`);
    j.roll = 0.0001;
    j.pitch = -0.4;
    let low = -1;
    fly(w, d, j, 4, (r) => { safe(d)(r); low = Math.max(low, upOf(w)); });
    assert.ok(w.gLoad < 0 && low < -0.4, `${d.id} inverted g ${w.gLoad.toFixed(1)}, up ${low.toFixed(2)}`);
    assert.ok(w.pos.y > 3700, `${d.id} falls out of inverted flight`);
    j.roll = j.pitch = 0;
    fly(w, d, j, 14, safe(d));
    assert.ok(upOf(w) > 0.98, `${d.id} does not roll upright again`);

    const s = makeVehicle(d, { y: 4000, speed: d.cornerMs }), k = input(0.3);
    k.aim.set(0, -1, 0);
    fly(s, d, k, 20, (r) => { safe(d)(r); return noseOf(s).y < -0.95; });
    k.aim.set(0, 0, -1);
    const out = fly(s, d, k, 30, (r) => { safe(d)(r); return noseOf(s).z < -0.99; });
    assert.ok(out < 15 && s.pos.y < 3600, `${d.id} split-S takes ${out.toFixed(1)} s`);
  }
});

test('keys override the instructor axis by axis', () => {
  for (const d of DEFS) {
    const push = (o: Partial<ControlInput>, s = 1.2) => { const v = makeVehicle(d, { y: 3000, speed: d.cornerMs }); fly(v, d, input(1, o), s); return v; };
    assert.ok(push({ pitch: 1 }, 3).vel.y > 3 && push({ pitch: -1 }, 3).vel.y < -3, `${d.id} pitch keys`);
    const right = push({ roll: 1 }), left = push({ roll: -1 });
    assert.ok(right.angVel.z > 0.1 && left.angVel.z < -0.1 && right.stick.z > 0.5 && left.stick.z < -0.5, `${d.id} roll keys`);
    assert.ok(headingOf(push({ yaw: 1 }, 2.5)) < -0.01 && headingOf(push({ yaw: -1 }, 2.5)) > 0.01, `${d.id} yaw keys`);
    const v = makeVehicle(d, { y: 3000, speed: d.cornerMs });
    fly(v, d, input(1, { roll: 1 }), 2);
    fly(v, d, input(1), 25, safe(d));
    assert.ok(upOf(v) > 0.995, `${d.id} does not level its wings after a roll`);
  }
});

test('stalls when held nose high without power and flies out of it', () => {
  for (const hz of RATES) for (const d of DEFS) {
    const v = makeVehicle(d, { y: 5000, speed: d.cornerMs * 0.8 }), i = input(0, { pitch: 1 });
    let stalled = 0, least = Infinity;
    fly(v, d, i, 14, (r) => { assert.ok(!r.breakup); if (r.stalled) stalled += 1 / hz; least = Math.min(least, v.vel.length()); }, { hz });
    if (!(d.era === 'modern' && d.cls === 'fighter')) assert.ok(stalled > 1, `${d.id} never stalls`);
    assert.ok(least < d.stallMs * 1.4, `${d.id} keeps ${least.toFixed(0)} m/s`);
    i.pitch = 0;
    i.throttle = 0.9;
    fly(v, d, i, 60, (r) => { assert.ok(!r.breakup, `${d.id} breaks up in the recovery`); }, { hz });
    assert.ok(upOf(v) > 0.97 && Math.abs(v.vel.y) < 8 && v.pos.y > (d.cls === 'bomber' ? 1500 : 4000), `${d.id} at ${v.pos.y.toFixed(0)} m, vy ${v.vel.y.toFixed(0)}`);
  }
});

test('takes off, lands on its wheels and stops', () => {
  const map = testMap({ surface: 'road' });
  for (const hz of RATES) for (const d of DEFS) {
    const v = makeVehicle(d, { y: d.gearHeight }), i = input(0);
    v.gearDown = true;
    v.throttle = 0;
    Object.assign(v, readyFlaps(d));
    fly(v, d, i, 5, (r) => { assert.ok(!r.crashed && r.landed); }, { hz, map });
    assert.ok(Math.hypot(v.pos.x, v.pos.z) < 0.5, `${d.id} rolls away while parked`);
    i.throttle = 1.1;
    i.aim.set(0, Math.sin(10 * DEG), Math.cos(10 * DEG));
    let run = 0;
    const up = fly(v, d, i, 90, (r) => { safe(d)(r); if (!run && !v.grounded) run = v.pos.z; if (v.pos.y > 25) v.gearDown = false; return v.pos.y > 150; }, { hz, map });
    assert.ok(up < 90, `${d.id} does not climb away`);
    within(run, 150, d.cls === 'bomber' ? 1700 : 700, `${d.id} take-off run`);

    const w = makeVehicle(d, { y: 105, speed: d.stallMs * 1.35 }), j = input(0.3);
    w.gearDown = true;
    w.throttle = 0.3;
    let sink = 0, from = 0;
    const down = fly(w, d, j, 150, (r) => { glide(w, j, d, w.pos.y - d.gearHeight, true); safe(d)(r); if (r.touchdown) { sink = Math.max(sink, r.touchdown); from ||= w.pos.z; } return r.landed; }, { hz, map });
    assert.ok(down < 150 && sink < 3, `${d.id} lands at ${sink.toFixed(1)} m/s`);
    within(w.pos.z - from, 150, 1400, `${d.id} landing roll`);
  }
});

test('a gentle belly landing slides to a stop, anything else on the ground is a crash', () => {
  for (const hz of RATES) for (const d of DEFS) {
    const flat = testMap(), v = makeVehicle(d, { y: 40, speed: d.stallMs * 1.3 }), i = input(0.2);
    v.throttle = 0.2;
    const stop = fly(v, d, i, 120, (r) => { glide(v, i, d, v.pos.y, false); assert.ok(!r.crashed, `${d.id} crashes on a gentle belly landing`); return r.landed; }, { hz, map: flat });
    assert.ok(stop < 120);
    i.throttle = 1.1;
    i.aim.set(0, 0.3, 1).normalize();
    fly(v, d, i, 15, () => {}, { hz, map: flat });
    assert.ok(v.vel.length() < 3, `${d.id} takes off again without wheels`);

    const hit = (map: BattleMap, o: { y: number; pitch: number; speed: number; gear?: boolean }) => {
      const w = makeVehicle(d, { y: o.y, speed: o.speed }), j = input(1);
      w.gearDown = !!o.gear;
      w.quat.setFromAxisAngle(new Vector3(1, 0, 0), -o.pitch);
      w.vel.set(0, Math.sin(o.pitch), Math.cos(o.pitch)).multiplyScalar(o.speed);
      j.aim.copy(noseOf(w));
      return fly(w, d, j, 30, (r) => r.crashed, { hz, map });
    };
    assert.ok(hit(flat, { y: 60, pitch: -0.5, speed: d.cornerMs }) < 30, `${d.id} survives a dive into the ground`);
    assert.ok(hit(testMap({ height: (_x, z) => Math.max(0, z - 200) * 0.6 }), { y: 20, pitch: 0, speed: d.cornerMs }) < 30, `${d.id} survives a hillside`);
    assert.ok(hit(testMap({ water: 0, height: () => -8, surface: 'water' }), { y: 30, pitch: -0.08, speed: d.stallMs * 1.4, gear: true }) < 30, `${d.id} lands on water`);
  }
});

test('buildings and trees are deadly until they are destroyed', () => {
  const house: MapProp = { id: 7, kind: 'house', x: 0, y: 0, z: 400, yaw: 0.3, scale: 1, half: [12, 15, 1.5], crushT: Infinity, hp: 50, solid: true, variant: 0 };
  for (const hz of RATES) for (const d of DEFS) {
    const map = testMap({ props: [house] });
    const pass = (destroyed: Set<number>): number => { const v = makeVehicle(d, { y: 18, speed: d.cornerMs * 1.3 }); return fly(v, d, input(1), 6, (r) => r.crashed, { hz, map, destroyed }); };
    assert.ok(pass(new Set()) < 6, `${d.id} flies through a house at ${hz} Hz`);
    assert.equal(pass(new Set([7])), Infinity);
  }
});

test('pilots black out in long hard turns and recover', () => {
  for (const d of FIGHTERS) {
    const v = makeVehicle(d, { y: 6000, speed: d.vne * 0.8 }), i = input(1.1, { pitch: 1 });
    let peak = 0;
    fly(v, d, i, 8, (r) => { safe(d)(r); peak = Math.max(peak, v.gEffect); });
    assert.ok(peak > 0.12, `${d.id} feels nothing: ${peak.toFixed(2)}`);
    i.pitch = 0;
    fly(v, d, i, 12, safe(d));
    assert.ok(Math.abs(v.gEffect) < 0.02);
    const w = makeVehicle(d, { y: 6000, speed: d.vne * 0.8 }), j = input(1, { pitch: -1 });
    let red = 0;
    fly(w, d, j, 5, () => { red = Math.min(red, w.gEffect); });
    if (d.gLimit[0] <= -3) assert.ok(red <= 0);
    assert.ok(w.gLoad > d.gLimit[0] * 1.2);
  }
});

test('breaks up well above its limit speed and not below it', () => {
  for (const d of DEFS) {
    const dive = (from: number) => { const v = makeVehicle(d, { y: 1000, speed: from }); return fly(v, d, input(0), 3, (r) => r.breakup); };
    assert.equal(dive(d.vne * 0.97), Infinity, `${d.id} breaks below vne`);
    assert.ok(dive(d.vne * 1.25) < 3, `${d.id} survives 1.25 vne`);
  }
});

test('damage hurts but leaves something to fly', () => {
  for (const d of DEFS) {
    const hurt = (type: ModuleType, share: number, s = 25) => {
      const v = makeVehicle(d, { y: 3000, speed: d.cornerMs });
      wreck(v, d, type, share);
      fly(v, d, input(1), s, (r) => { assert.ok(!r.breakup); }, { fit: () => healthy(v, d) });
      return v;
    };
    const clean = makeVehicle(d, { y: 3000, speed: d.cornerMs });
    fly(clean, d, input(1), 25);
    const wing = hurt('wing_l', 0.4), dead = hurt('engine', 0);
    assert.ok(upOf(wing) > 0.9 && wing.pos.y > 2900, `${d.id} cannot hold a damaged wing up`);
    assert.ok(wing.vel.length() < clean.vel.length());
    assert.ok(dead.vel.length() < clean.vel.length() * 0.95 && dead.rpm < 0.3, `${d.id} keeps its power without engines`);
    const v = makeVehicle(d, { y: 3000, speed: d.cornerMs });
    wreck(v, d, 'fuel', 0.05);
    if (d.modules.some((m) => m.type === 'fuel')) {
      fly(v, d, input(1), 60);
      assert.ok(v.fuel! < 0.95, `${d.id} does not leak`);
    }
    const corpse = makeVehicle(d, { y: 1200, speed: d.cornerMs });
    const lost = fly(corpse, d, input(1), 120, (r) => r.crashed || r.breakup, { map: testMap(), fit: () => ({ ...FIT, steer: 0, drive: 0, canMove: false }) });
    assert.ok(lost < 120, `${d.id} flies on without a pilot`);
  }
});

test('three minutes of wild inputs never corrupt the state', () => {
  for (const hz of RATES) for (const d of DEFS) {
    const rng = new Rng(3), v = makeVehicle(d, { y: 9000, speed: d.cornerMs }), i = input(1);
    let g = 0;
    fly(v, d, i, 180, (_r, t) => {
      if (t % 1.5 < 1 / hz) {
        i.aim.set(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).normalize();
        i.throttle = rng.range(0, 1.1);
        i.pitch = rng.next() < 0.3 ? rng.range(-1, 1) : 0;
        i.roll = rng.next() < 0.3 ? rng.range(-1, 1) : 0;
        i.yaw = rng.next() < 0.3 ? rng.range(-1, 1) : 0;
        i.brake = rng.next() < 0.2;
      }
      if (v.vel.length() < d.vne) g = Math.max(g, Math.abs(v.gLoad));
    }, { hz });
    assert.ok(g < d.gLimit[1] * 1.45, `${d.id} pulls ${g.toFixed(1)} g`);
    assert.ok(v.vel.length() < d.vne * 1.6);
  }
});

test('every aircraft flies circuits over the real map from its airfield', async () => {
  const map = await createMap('valley', 42);
  for (const d of DEFS) {
    const f = map.spawns.blue.airfield, y0 = map.height(f.x, f.z), dir = new Vector3(Math.sin(f.yaw), 0, Math.cos(f.yaw)), v = makeVehicle(d, { x: f.x - dir.x * 700, z: f.z - dir.z * 700, y: y0 + d.gearHeight, yaw: f.yaw });
    const i = input(1.1);
    v.gearDown = true;
    v.throttle = 0;
    Object.assign(v, readyFlaps(d));
    i.aim.copy(dir).setY(0.17).normalize();
    fly(v, d, i, 120, (r) => { safe(d)(r); if (v.pos.y > y0 + 30) v.gearDown = false; if (v.pos.y > y0 + 80) v.flapsSet = 0; return v.pos.y > y0 + 250; }, { map });
    assert.ok(v.pos.y > y0 + 200, `${d.id} does not get off the real runway`);
    fly(v, d, i, 150, (r) => { turnAim(v, 700, 0.6, i.aim); safe(d)(r); }, { map });
    within(v.pos.y, 640, 760, `${d.id} circuit altitude`);
  }
});

const flapped = DEFS.filter((d) => d.flaps), LEVER = flapped.filter((d) => !d.flaps!.auto);
const setFlaps = (v: VehicleState, d: AirDef, set: 0 | 1 | 2 | 3) => { v.flapsSet = set; v.flaps = partOf(d.flaps!, set); };

test('the lever steps through the settings the type really has, and says why it does not move', () => {
  const steps = (d: AirDef, speed: number): (number | string)[] => { const v = makeVehicle(d, { y: 20, speed }); return [0, 1, 2, 3].map(() => pressFlaps(v, d, indicated(v)) ?? v.flapsSet!); };
  const by = (id: string) => DEFS.find((d) => d.id === id)!;
  assert.deepEqual(steps(by('p51d'), 60), [1, 2, 3, 0]);
  assert.deepEqual(steps(by('il2m'), 55), [2, 3, 0, 2]);
  assert.deepEqual(steps(by('a10c'), 80), [1, 3, 0, 1]);
  assert.deepEqual(steps(by('p51d'), 150), [1, 0, 1, 0], 'at 540 km/h only the first ten degrees');
  assert.match(String(steps(by('b29'), 120)[0]), /Too fast/);
  assert.match(String(steps(by('f16c'), 100)[0]), /by themselves/);
  assert.match(String(steps(by('b2'), 80)[0]), /no flaps/);
});

test('flaps take their time, slow the stall and shorten take-off and landing', () => {
  const map = testMap({ surface: 'road' });
  for (const d of LEVER) {
    const v = makeVehicle(d, { y: 500, speed: d.stallMs * 1.3 });
    v.gearDown = true;
    v.flapsSet = 3;
    const took = fly(v, d, input(0.7), 60, (r) => { safe(d)(r); return v.flaps! >= Math.min(1, partOf(d.flaps!, 3)) - 1e-6; });
    within(took, d.flaps!.runS - 0.1, d.flaps!.runS + 0.1, `${d.id} running out`);
    within(stallNow(v, d) / d.stallMs, 0.78, 0.92, `${d.id} stall with landing flaps`);
    const off = (ready: boolean) => {
      const w = makeVehicle(d, { y: d.gearHeight }), i = input(1.1);
      w.gearDown = true;
      if (ready) Object.assign(w, readyFlaps(d));
      i.aim.set(0, Math.sin(10 * DEG), Math.cos(10 * DEG));
      fly(w, d, i, 90, (r) => { safe(d)(r); return !w.grounded; }, { map });
      return w.pos.z;
    };
    const land = (set: 0 | 3) => {
      const w = makeVehicle(d, { y: 105, speed: d.stallMs * 1.3 }), j = input(0.3);
      w.gearDown = true;
      w.throttle = 0.3;
      setFlaps(w, d, set);
      let from = 0, speed = 0, nose = 0;
      const down = fly(w, d, j, 150, (r) => {
        glide(w, j, d, w.pos.y - d.gearHeight, true);
        j.throttle = w.grounded ? 0 : clamp(0.35 + (stallNow(w, d) * 1.25 - w.vel.length()) * 0.08, 0, 1);
        safe(d)(r);
        if (!w.grounded && w.pos.y > 20) nose = Math.asin(noseOf(w).y) / DEG;
        if (r.touchdown && !from) { from = w.pos.z; speed = w.vel.length(); }
        return r.landed;
      }, { map });
      assert.ok(down < 150, `${d.id} does not land with flaps ${set}`);
      return { roll: w.pos.z - from, speed, nose };
    };
    const [clean, ready] = [off(false), off(true)], [a, b] = [land(0), land(3)];
    assert.ok(ready < clean * 0.93, `${d.id} take-off run ${clean.toFixed(0)} to ${ready.toFixed(0)} m`);
    assert.ok(b.speed < a.speed * 0.93 && b.roll < a.roll * 0.85 && b.nose < a.nose - 0.5, `${d.id} lands at ${(a.speed * 3.6).toFixed(0)} and ${(b.speed * 3.6).toFixed(0)} km/h, rolls ${a.roll.toFixed(0)} and ${b.roll.toFixed(0)} m, nose ${a.nose.toFixed(1)} and ${b.nose.toFixed(1)}`);
  }
});

test('with the ring on the horizon flaps run out and in without a leap', () => {
  for (const d of LEVER) {
    const v = makeVehicle(d, { y: 800, speed: d.stallMs * 1.4 }), i = input(0.45), pace = () => { i.throttle = clamp(0.4 + (d.stallMs * 1.35 - v.vel.length()) * 0.1, 0, 1.1); };
    v.gearDown = true;
    fly(v, d, i, 12, () => pace());
    const y = v.pos.y;
    let g = 0;
    v.flapsSet = 3;
    fly(v, d, i, 45, (r, t) => { pace(); safe(d)(r); if (t > 24) v.flapsSet = 0; g = Math.max(g, Math.abs(v.gLoad - 1)); within(v.pos.y, y - 12, y + 14, `${d.id} height while the flaps run`); });
    assert.ok(g < 0.3 && bankOf(v) < 3, `${d.id} pulls ${g.toFixed(2)} g`);
  }
});

test('beyond their speed flaps are pushed back in or torn off, automatic ones look after themselves', () => {
  for (const d of flapped) {
    const f = d.flaps!, limit = flapLimit(f, 1);
    const at = (share: number) => {
      const v = makeVehicle(d, { y: 0, speed: limit * share }), i = input(1);
      v.pos.y = 1000;
      v.vel.multiplyScalar(limit * share / indicated(v));
      v.gearDown = !!f.auto;
      setFlaps(v, d, 3);
      fly(v, d, i, 4, () => { v.vel.setLength((limit * share * v.vel.length()) / indicated(v)); });
      return v;
    };
    assert.ok(Math.abs(at(0.97).flaps! - 1) < 0.02, `${d.id} does not hold its flaps at the limit`);
    const fast = at(1.25);
    if (f.auto || f.yields) assert.ok(fast.flaps !== undefined && fast.flaps < 0.85 && flapStrain(fast, d) === 0, `${d.id} keeps ${fast.flaps}`);
    else {
      assert.equal(fast.flaps, undefined, `${d.id} keeps its flaps far beyond their speed`);
      assert.equal(flapLift(d, fast.flaps ?? 0), 0);
      assert.equal(flapNext(fast, d), null);
      assert.match(pressFlaps(fast, d, 50)!, /gone/);
    }
  }
});
