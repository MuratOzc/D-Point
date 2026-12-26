import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { getDef } from '../../src/content/index.ts';
import type { HudFrame } from '../../src/play/hud/frame.ts';
import { duel, field } from '../helpers/match-range.ts';

Object.assign(globalThis, { addEventListener: () => {}, location: { search: '' } });
const { Guide, restartGuide } = await import('../../src/play/hud/guide.ts');

test('no tip tells of an enemy behind leaves, only of one in the open', () => {
  const tip = (hedge: boolean) => {
    restartGuide();
    const { sim, map } = duel('ww2'), v = field(sim, 'b', 'tiger1', 300, 0, 0), foe = field(sim, 'r', 't34_85', 300, 200, 0), guide = new Guide();
    foe.spottedUntil = -1;
    if (hedge) map.add('hedge', 300, 190, [6, 1.6, 0.5], 1, 1);
    const camera = { position: new Vector3(300, 2.5, 0), matrixWorld: new Matrix4() }, f = {
      session: { world: sim.world, map, localPlayerId: 'b' }, vehicle: v, def: getDef('tiger1'), me: sim.world.players.get('b')!, camera, dt: 0.1, view: 'chase', hovered: foe, zeroM: 0, keysHeld: { map: false }, aim: { x: 0, y: 0, visible: true },
    } as unknown as HudFrame;
    let told = false;
    for (let i = 0; i < 60; i++) told ||= guide.next(f, false, false)?.id === 'mark';
    return told;
  };
  assert.equal(tip(false), true);
  assert.equal(tip(true), false);
});
