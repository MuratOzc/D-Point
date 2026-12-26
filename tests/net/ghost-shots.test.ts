import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NetLab } from '../helpers/netlab.ts';

const mine = (lab: NetLab) => lab.session.world.vehicles.get(lab.tank.id)!.weapons[0];
const rounds = (w: { ammo: number[] }) => w.ammo.reduce((n, x) => n + x, 0);
async function loaded() {
  const lab = await NetLab.open('ww2');
  lab.spawn('t34_85');
  for (let i = 0; i < 1500 && (lab.now < 6000 || mine(lab).reload > 0); i++) lab.run(10);
  lab.shown.length = lab.fired.length = 0;
  return lab;
}

const FAULTS: [name: string, make: (lab: NetLab) => void][] = [
  ['the line is good', () => {}],
  ['what the client sends comes 3 s late', (l) => { l.hold('server', 3000); }],
  ['what the client sends comes 9 s late', (l) => { l.hold('server', 9000); }],
  ['what the server sends comes 3 s late', (l) => { l.hold('client', 3000); }],
  ['the server hangs for 3 s', (l) => { l.stall('server', 3000); }],
  ['the page hangs for 3 s', (l) => { l.stall('client', 3000); }],
  ['both hang for 3 s', (l) => { l.stall('server', 3000); l.stall('client', 3000); }],
];
for (const [name, make] of FAULTS) {
  test(`a held trigger never shows a shot of an unloaded gun: ${name}`, async () => {
    const lab = await loaded();
    try {
      for (const wait of [0, 30, 2000]) {
        lab.shown.length = lab.fired.length = 0;
        const total = mine(lab).reloadTotal * 1000;
        if (wait) { lab.input.fire = true; lab.run(wait); make(lab); } else { make(lab); lab.run(60); lab.input.fire = true; }
        lab.run(20_000);
        lab.input.fire = false;
        lab.run(total + 3000);
        const gaps = lab.shown.slice(1).map((s, i) => s.at - lab.shown[i].at);
        assert.ok(lab.shown.length >= 2 && gaps.every((g) => g > total - 200), `${wait} ms after the trigger: ${gaps.map((g) => (g / 1000).toFixed(2)).join(', ')} s apart for a reload of ${total / 1000} s`);
        assert.equal(lab.shown.length, lab.fired.length, `${wait} ms after the trigger: shown and fired`);
        assert.deepEqual(mine(lab).ammo, lab.tank.weapons[0].ammo);
      }
    } finally { lab.close(); }
  });
}

test('a refused shot is taken back: the round, the reload and the shell', async () => {
  const lab = await loaded();
  try {
    const full = rounds(mine(lab)), gun = lab.tank.weapons[0];
    lab.hold('client', 400);
    gun.reload = gun.reloadTotal = 7;
    lab.input.fire = true;
    lab.run(60);
    lab.input.fire = false;
    lab.run(100);
    assert.deepEqual([lab.shown.length, rounds(mine(lab))], [1, full - 1], 'the shot leaves at once');
    lab.run(3000);
    assert.deepEqual([lab.shown.length, lab.fired.length, rounds(mine(lab))], [1, 0, full], 'shown, fired, rounds');
    assert.ok(Math.abs(mine(lab).reload - gun.reload) < 0.3, `${mine(lab).reload.toFixed(2)} s to go, ${gun.reload.toFixed(2)} s on the server`);
    assert.equal([...lab.session.world.shells.values()].filter((s) => s.ownerId === lab.tank.id).length, 0);
  } finally { lab.close(); }
});
