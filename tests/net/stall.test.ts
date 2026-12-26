import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { VehicleId } from '../../src/core/types/ids.ts';
import { getDef } from '../../src/content/index.ts';
import { NetLab } from '../helpers/netlab.ts';

type Fault = (lab: NetLab) => void;
const FAULTS: [name: string, before: number, make: Fault][] = [
  ['the server stalls twice while the gun loads', 2600, (l) => { l.stall('server', 800); }],
  ['the server stalls just before the gun is ready', 900, (l) => { l.stall('server', 800); }],
  ['the server stalls as the round leaves', 60, (l) => { l.stall('server', 700); }],
  ['the client stalls just before the gun is ready', 300, (l) => { l.stall('client', 800); }],
  ['what the client sends arrives in one bunch', 250, (l) => { l.hold('server', 700); }],
  ['what the server sends arrives in one bunch', 250, (l) => { l.hold('client', 800); }],
  ['both stall together', 400, (l) => { l.stall('server', 800); l.stall('client', 800); }],
  ['both stall in the middle of the recoil', -250, (l) => { l.stall('server', 600); l.stall('client', 600); }],
];

for (const [id, held] of [['m18', true], ['t90m', true], ['t34_85', false]] as [VehicleId, boolean][]) {
  test(`${id}: every round leaves along the line the shooter saw, whichever side stalls`, async () => {
    const lab = await NetLab.open(getDef(id).era);
    try {
      lab.spawn(id);
      const v = lab.session.world.vehicles.get(lab.tank.id)!, gun = v.weapons[0], yaw = 2 * Math.atan2(v.quat.y, v.quat.w);
      let seen = 0, tap = -1e9;
      const crew = () => {
        const t = lab.now / 1000, y = yaw + 0.25 * Math.sin(t * 0.9), p = 0.03 + 0.02 * Math.sin(t * 1.3);
        lab.input.aim.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p));
        lab.input.throttle = 0.5 * Math.sign(Math.sin(t * 0.5));
        if (!held && gun.reload <= 0 && lab.now - tap > 700) tap = lab.now;
        lab.input.fire = held ? lab.now > 6000 : lab.now - tap < 60;
      };
      const to = (left: number) => { for (let i = 0; i < 3000 && !(left > 0 ? gun.reload > 0 && gun.reload * 1000 <= left : lab.shown.length > seen); i++) lab.run(10, crew); seen = lab.shown.length; };
      lab.run(6000, crew);
      to(0);
      for (const [name, before, make] of FAULTS) {
        const from = lab.fired.length - (lab.shown.length - lab.fired.length ? 0 : 1);
        if (before > 0) to(before); else { to(0); lab.run(-before, crew); }
        make(lab);
        if (name.includes('twice')) { lab.run(900, crew); make(lab); }
        to(0);
        lab.run(2600, crew);
        assert.equal(lab.fired.length, lab.shown.length, `${name}: ${lab.shown.length} rounds seen, ${lab.fired.length} fired`);
        for (let i = Math.max(0, from); i < lab.fired.length; i++) {
          const off = lab.fired[i].dir.angleTo(lab.shown[i].dir) * 1000;
          assert.ok(off < 0.5, `${name}: ${off.toFixed(1)} mrad off, ${(lab.fired[i].at - lab.shown[i].at).toFixed(0)} ms after the screen`);
        }
      }
    } finally { lab.close(); }
  });
}
