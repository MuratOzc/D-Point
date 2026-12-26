import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import type { AirId } from '../../../src/core/types/ids.ts';
import { AIR_IDS } from '../../../src/content/index.ts';
import { AIR_TRAITS } from '../../../src/content/traits.ts';
import { readyFlaps } from '../../../src/battle/air/flaps.ts';
import { createMap } from '../../helpers/maps.ts';
import { makeVehicle } from '../../helpers/dynamics.ts';
import { flightTrial, turnAim, type AirTrial } from '../../helpers/trials.ts';
import { DEFS, fly, safe, input, within } from '../../helpers/flight.ts';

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
