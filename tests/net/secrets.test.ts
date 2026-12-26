import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Vector3 } from 'three';
import type { BattleMap, MapProp } from '../../src/world/types.ts';
import { statOf } from '../../src/net/protocol.ts';
import { PropGrid } from '../../src/world/props/proptree.ts';
import { mayShow } from '../../server/sight.ts';
import { table, block } from '../helpers/table.ts';

describe('secrets', () => {
  test('two walls hide a tank in a town, one wall with windows does not, and a breach shows it', async () => {
    const t = await table(2);
    t.spawn(0, 'tiger1'); t.spawn(1, 't34_85');
    const near = block(1, 0, 300, 30, 0.3, { half: [30, 9, 0.3] }), back = block(2, 0, 312, 30, 0.3, { half: [30, 9, 0.3] });
    const a = t.tank(0), b = t.tank(1), p = t.sim.world.players.get('p1')!, w = t.sim.world;
    const sees = (props: MapProp[], buildings: boolean) => {
      const grid = new PropGrid(props), n = new Vector3();
      const map = {
        ...t.sim.map, id: 'city', spawns: t.sim.map.spawns, zones: t.sim.map.zones, buildings: buildings ? [{}] : [], height: () => 10, raycastTerrain: () => -1, normal: () => n,
        raycastProps: (o: Vector3, d: Vector3, max: number, dead: ReadonlySet<number>) => { const dist = grid.cast(o.x, o.y, o.z, d.x, d.y, d.z, max, dead, 1); return dist < 0 ? null : { dist, out: grid.out, prop: props[grid.hit], normal: grid.normal() }; },
      } as unknown as BattleMap;
      return mayShow(w, map, p, a, b);
    };
    a.pos.set(0, 10, 0); b.pos.set(0, 10, 600);
    a.vel.set(0, 0, 0); b.vel.set(0, 0, 0);
    b.spottedUntil = b.loudUntil = 0;
    t.sim.map.spawns[p.team].ground.forEach((s) => { s.x = 3000; s.z = 3000; });
    assert.ok(sees([], true));
    assert.ok(sees([near], true), 'one wall');
    assert.ok(!sees([near, back], true), 'a house in between');
    assert.ok(sees([near, { ...back, kind: 'glass_cell' }], true), 'glass is no wall');
    assert.ok(sees([near, { ...back, kind: 'oak', part: undefined }], true), 'nor are trees');
    w.destroyed.add(2);
    assert.ok(sees([near, back], true), 'a breach');
    w.destroyed.delete(2);
    b.vel.set(35, 0, 0);
    assert.ok(sees([near, back], true), 'about to drive out of cover');
    b.vel.set(0, 0, 0);
    b.pos.set(0, 10, 390);
    assert.ok(sees([near, back], true), 'close enough to be heard');
  });
  test('an enemy screen learns that something is damaged, not how much is left', async () => {
    const t = await table(1);
    t.spawn(0, 'tiger1');
    const v = t.tank(0), i = v.modules.findIndex((m) => m.max > 10);
    v.modules[i].hp = v.modules[i].max * 0.61;
    const own = statOf(v, 0, 'own').mods[i], foe = statOf(v, 0, 'enemy');
    assert.ok(Math.abs(own / v.modules[i].max - 0.61) < 0.01);
    assert.ok(Math.abs(foe.mods[i] / v.modules[i].max - 0.75) < 0.01);
    assert.ok(foe.crew === undefined && foe.own === undefined);
    v.modules[i].hp = 0.1;
    assert.ok(statOf(v, 0, 'enemy').mods[i] > 0, 'not shown as broken before it is');
    v.modules[i].hp = 0;
    assert.equal(statOf(v, 0, 'enemy').mods[i], 0);
  });
});
