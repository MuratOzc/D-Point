import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { VehicleId } from '../../../src/core/types/ids.ts';
import { DrillSession } from '../../../src/battle/drill.ts';
import { TICK } from '../../../src/battle/match/index.ts';
import { createMap } from '../../helpers/maps.ts';

const start = async (vehicle: VehicleId) => new DrillSession({ map: await createMap('desert'), vehicle, load: {}, callsign: 'Me', seed: 5 });
const go = (s: DrillSession, seconds: number) => { const e = []; for (let i = 0; i < seconds / TICK; i++) { s.update(TICK); e.push(...s.drainEvents()); } return e; };

for (const id of ['tiger1', 't90m', 'nkl26', 'wirbelwind', 'ka52', 'p51d', 'b2'] as const) test(`test drive of the ${id}: targets stand in view and never shoot`, async () => {
  const s = await start(id), own = () => s.world.vehicles.get(s.world.players.get('local')!.vehicleId!)!;
  assert.equal(own().defId, id);
  const foes = [...s.world.players.values()].filter((p) => p.id !== 'local'), at = foes.map((p) => s.world.vehicles.get(p.vehicleId!)!);
  assert.ok(foes.length >= 6 && at.every((v) => v?.alive));
  const was = at.map((v) => v.pos.clone()), e = go(s, 12);
  assert.equal(e.filter((x) => x.t === 'shot' || x.t === 'reward').length, 0);
  at.forEach((v, i) => { assert.ok(v.alive, v.defId); if (foes[i].id.startsWith('target')) assert.ok(v.pos.distanceTo(was[i]) < 3, `${v.defId} moved ${v.pos.distanceTo(was[i])}`); });
  assert.ok(own().alive);
});

test('nothing is counted, and what is lost comes back', async () => {
  const s = await start('tiger1'), me = s.world.players.get('local')!, foe = s.world.players.get('target0')!, first = foe.vehicleId!, own = me.vehicleId!;
  s.sim.destroy(first, 'ammo', 'local');
  s.sim.destroy(own, 'fire');
  const e = go(s, 15);
  assert.deepEqual([me.score, me.kills, me.deaths], [0, 0, 0]);
  assert.ok(e.some((x) => x.t === 'kill') && !e.some((x) => x.t === 'reward'));
  assert.notEqual(foe.vehicleId, first);
  assert.ok(s.world.vehicles.get(foe.vehicleId!)!.alive);
  assert.notEqual(me.vehicleId, own);
  assert.ok(s.world.vehicles.get(me.vehicleId!)!.alive);
  assert.equal(s.world.phase, 'battle');
});
