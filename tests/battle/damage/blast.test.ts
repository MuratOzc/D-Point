import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { Rng } from '../../../src/core/math.ts';
import type { ShellDef } from '../../../src/core/types/weapons.ts';
import type { V3 } from '../../../src/core/types/ids.ts';
import type { VehicleDef } from '../../../src/core/types/vehicles.ts';
import { resolveBlast, tickDamage } from '../../../src/battle/damage/index.ts';
import { HE152, HE20, MG50, ctx, fighter, light, make, mbt, medium, shoot, between, ix, share } from '../../helpers/damage-range.ts';

test('big HE crushes thin armour and is shrugged off by thick', () => {
  const on = (def: VehicleDef, from: V3, aim: V3) => share(150, (rng) => shoot(make(def), def, HE152, from, aim, rng)!.outcome === 'kill');
  assert.ok(on(light, [20, 1.3, 0.3], [0, 1.3, 0.3]) > 0.9);
  assert.ok(on(mbt, [0.4, 1.2, 20], [0.4, 1.2, 0]) < 0.05);
  const over = shoot(make(light), light, HE152, [20, 1.9, 0.3], [0, 1.9, 0.3], new Rng(1))!;
  assert.ok(over.deathCause === 'overpressure' || over.deathCause === 'ammo');
});

const near = (def: VehicleDef, shell: ShellDef, tnt: number, d: number) => {
  const rng = new Rng(14);
  let kill = 0, track = 0;
  for (let i = 0; i < 120; i++) {
    const v = make(def), side = rng.chance(0.5) ? 1 : -1;
    const r = resolveBlast(v, def, shell, new Vector3(side * (d + def.dims[0] / 2), 0.1, rng.range(-1.5, 1.5)), tnt, ctx(rng));
    if (r?.outcome === 'kill') kill++;
    if (v.modules[ix(def, 'track_l')].hp <= 0 || v.modules[ix(def, 'track_r')].hp <= 0) track++;
  }
  return { kill: kill / 120, track: track / 120 };
};

test('blast radii: 500 kg bomb, 152 mm near miss, light armour', () => {
  const bomb: ShellDef = { ...HE152, id: 'b500', type: 'BOMB', caliberMm: 390, tntKg: 240 };
  assert.ok(near(mbt, bomb, 240, 5).kill > 0.9, `MBT at 5 m ${near(mbt, bomb, 240, 5).kill}`);
  const loose = near(mbt, bomb, 240, 10);
  assert.ok(loose.kill < 0.1 && loose.track > 0.9, `MBT at 10 m ${JSON.stringify(loose)}`);
  assert.ok(near(light, bomb, 240, 10).kill > 0.8);
  assert.ok(near(light, bomb, 240, 45).kill < 0.05);
  const he = near(medium, HE152, 5.9, 1.4);
  assert.ok(he.kill < 0.1 && he.track > 0.8, JSON.stringify(he));
  assert.equal(resolveBlast(make(medium), medium, HE152, new Vector3(60, 0, 0), 5.9, ctx(new Rng(1))), null);
  assert.equal(near(medium, HE20, 0.011, 1).kill, 0);
});

test('aircraft: rifle-calibre holes add up, 20 mm bites, a near missile burst kills, a far one does not', () => {
  const hitsToKill = (s: ShellDef) => {
    const rng = new Rng(40);
    let hits = 0;
    for (let k = 0; k < 60; k++) {
      const v = make(fighter);
      for (let i = 0; i < 400; i++) {
        const x = rng.gauss() * 2, y = rng.gauss() * 0.5, r = shoot(v, fighter, s, [x, y + 1, -40], [x, y, 0], rng);
        if (r) hits++;
        if (r?.deathCause) break;
      }
    }
    return hits / 60;
  };
  between(hitsToKill(MG50), 8, 30, '.50 hits');
  between(hitsToKill(HE20), 2.5, 8, '20 mm HE hits');
  const missile = (d: number) => share(200, (rng) => {
    const a = rng.next() * 6.28;
    return !!resolveBlast(make(fighter), fighter, { ...HE152, type: 'IRAAM' }, new Vector3(Math.cos(a) * d, Math.sin(a) * d, 0), 5, ctx(rng))?.deathCause;
  });
  assert.ok(missile(4) > 0.85, `4 m ${missile(4)}`);
  assert.ok(missile(18) < 0.1, `18 m ${missile(18)}`);
  const v = make(fighter);
  v.crew[0].hp = 0;
  assert.equal(tickDamage(v, fighter, 0.02, new Rng(1)), 'crew');
});
