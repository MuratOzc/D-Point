import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import type { AirDef } from '../../src/core/types/vehicles.ts';
import { readyFlaps } from '../../src/battle/air/flaps.ts';
import { makeVehicle } from './dynamics.ts';
import { fly, input, safe, within } from './flight.ts';
import { createMap } from './maps.ts';
import { turnAim } from './trials.ts';

export async function circuits(defs: readonly AirDef[]): Promise<void> {
  const map = await createMap('valley');
  for (const d of defs) {
    const f = map.spawns.blue.airfield, y0 = map.height(f.x, f.z), dir = new Vector3(Math.sin(f.yaw), 0, Math.cos(f.yaw)), v = makeVehicle(d, { x: f.x - dir.x * 700, z: f.z - dir.z * 700, y: y0 + d.gearHeight, yaw: f.yaw });
    const i = input(1.1);
    v.gearDown = true;
    v.throttle = 0;
    Object.assign(v, readyFlaps(d));
    i.aim.copy(dir).setY(0.17).normalize();
    fly(v, d, i, 120, (r) => { safe(d)(r); if (v.pos.y > y0 + 30) v.gearDown = false; if (v.pos.y > y0 + 80) v.flapsSet = 0; return v.pos.y > y0 + 250; }, { map });
    assert.ok(v.pos.y > y0 + 200, `${d.id} does not get off the real runway`);
    fly(v, d, i, 165, (r) => { turnAim(v, 700, 0.6, i.aim); safe(d)(r); }, { map });
    within(v.pos.y, 640, 760, `${d.id} circuit altitude`);
  }
}
