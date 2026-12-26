import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Rng } from '../../../src/core/math.ts';
import type { AirDef } from '../../../src/core/types/vehicles.ts';
import type { ModuleType } from '../../../src/core/types/armour.ts';
import type { VehicleState } from '../../../src/core/types/state.ts';
import { FIT, healthy, makeVehicle, testMap } from '../../helpers/dynamics.ts';
import { DEFS, RATES, fly, input, upOf } from '../../helpers/flight.ts';

const wreck = (v: VehicleState, d: AirDef, type: ModuleType, share: number) => d.modules.forEach((m, k) => { if (m.type === type) v.modules[k].hp = v.modules[k].max * share; });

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
