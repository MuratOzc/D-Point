import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeVehicle, noseOf } from '../../helpers/dynamics.ts';
import { DEFS, AGILE, RATES, fly, safe, input, upOf, within, FIGHTERS } from '../../helpers/flight.ts';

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
