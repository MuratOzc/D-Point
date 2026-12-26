import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEG, clamp } from '../../../src/core/math.ts';
import type { AirDef } from '../../../src/core/types/vehicles.ts';
import type { VehicleState } from '../../../src/core/types/state.ts';
import { stallNow } from '../../../src/battle/air/index.ts';
import { flapLimit, flapLift, flapNext, flapStrain, indicated, partOf, pressFlaps, readyFlaps } from '../../../src/battle/air/flaps.ts';
import { makeVehicle, noseOf, testMap } from '../../helpers/dynamics.ts';
import { DEFS, fly, safe, input, bankOf, within, glide } from '../../helpers/flight.ts';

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
