import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera } from 'three';
import { Cues } from '../../src/sound/cues.ts';
import { Service } from '../../src/sound/service.ts';
import { shockArrival } from '../../src/battle/explosions.ts';
import { stage, tank } from '../helpers/sound.ts';

test('the shock wave of the bomb reaches the camera where it is by then, and the verdict waits for it', () => {
  const c = new Cues(), g = stage(), cam = new PerspectiveCamera();
  c.nuke(g.s, { t: 'nuke', stage: 'detonated', team: 'blue', by: 'x', vehicleId: 1, pos: [3000, 0, 0] });
  g.s.world.phase = 'ended';
  c.phase(g.s, { t: 'phase', phase: 'ended', winner: 'blue' });
  assert.ok(!g.names().includes('ui_win'));
  cam.position.set(1000, 0, 0);
  g.s.ear.place(cam.position, cam.quaternion, 0);
  let heard = 0;
  for (let t = 0; t < 12 && !heard; t += 1 / 60) { g.s.now = t; c.update(g.s); if (g.names().includes('nuke_blast')) heard = t; }
  assert.ok(Math.abs(heard - shockArrival(2000)) < 0.05, `${heard}`);
  assert.ok(g.names().includes('ui_win'));
  assert.deepEqual(g.quiet.map((q) => q[0]), ['hush', 'unhush']);
});
test('stopping the falling nuke cuts the siren and plays feedback', () => {
  const c = new Cues(), g = stage();
  c.nuke(g.s, { t: 'nuke', stage: 'released', team: 'red', by: 'x', vehicleId: 1, pos: [0, 500, 0] });
  assert.equal(g.names().filter((n) => n === 'nuke_siren').length, 1);
  c.nuke(g.s, { t: 'nuke', stage: 'stopped', team: 'red', by: 'me', vehicleId: 2, pos: [0, 400, 0] });
  assert.ok(g.stopped.includes('nuke_siren'));
  assert.ok(g.names().includes('ui_ready'));
  g.s.now = 20;
  c.update(g.s);
  assert.equal(g.names().filter((n) => n === 'nuke_siren').length, 1);
});
test('praise rises with the chain and holds at its top', () => {
  const c = new Cues(), g = stage(), louder: number[] = [];
  for (const level of [1, 2, 3, 4, 5, 6, 7, 40, 0]) c.praise(g.s, level);
  assert.deepEqual(g.names(), [1, 2, 3, 4, 5, 6, 6, 6, 1].map((n) => `praise_${n}`));
  for (const p of g.played.slice(0, 6)) louder.push(p.lufs);
  assert.deepEqual(louder, [...louder].sort((a, b) => a - b));
});
test('the ground crew works on what is missing and says when it is done', () => {
  const own = tank(0, 0), x = new Service(), g = stage({ own });
  for (let t = 0; t < 12; t += 0.1) {
    g.s.now = t;
    own.service = { repair: 1, rearm: Math.min(1, t / 10), fuel: Math.min(1, 0.5 + t / 10), left: Math.max(0, 10 - t) };
    x.update(g.s);
  }
  assert.ok(g.names().includes('svc_arm') && !g.names().includes('svc_repair') && g.loops.includes('svc_fuel'));
  assert.equal(g.names().filter((n) => n === 'svc_done').length, 1);
});
