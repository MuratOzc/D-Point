import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Quaternion, Vector3 } from 'three';
import { Breaking } from '../../src/sound/breaking.ts';
import { Ear, SOUND_MS, Travel } from '../../src/sound/ear.ts';
import { Engines } from '../../src/sound/engines.ts';
import { Guns } from '../../src/sound/guns.ts';
import { Impacts } from '../../src/sound/impacts.ts';
import type { Stage } from '../../src/sound/stage.ts';
import type { BattleMap } from '../../src/world/types.ts';
import type { VehicleId } from '../../src/core/types/ids.ts';
import { getDef } from '../../src/content/index.ts';
import { stage, hull, spot } from '../helpers/sound.ts';

test('sound takes its time, and a busy battle never drops a thunderclap', () => {
  const ear = new Ear(), t = new Travel(ear), at: number[] = [];
  ear.place(new Vector3(), new Quaternion(), 0);
  t.send({ x: 3400, y: 0, z: 0 }, 0, (_d, when) => at.push(when), true);
  for (let i = 0; i < 400; i++) t.send({ x: 5000, y: 0, z: 0 }, 0, () => {});
  t.flush(9.9);
  assert.equal(at.length, 0);
  t.flush(10);
  assert.ok(Math.abs(at[0]! - 3400 / SOUND_MS) < 0.02);
});

function curve(raise: (s: Stage, z: number) => void, far = 9000) {
  const out: number[] = [];
  for (let z = 20; z < far; z *= 1.03) {
    const g = stage();
    raise(g.s, z);
    g.s.now = z / SOUND_MS + 0.02;
    g.s.travel.flush(g.s.now);
    out.push(10 * Math.log10(g.played.reduce((n, p) => n + 10 ** (p.lufs / 10), 10 ** -6)));
  }
  return out;
}
const shellOf = (id: VehicleId) => getDef(id).weapons[0].ammo[0].shell;
test('nothing is cut off by distance: every sound sinks away step by step', () => {
  const cases: Record<string, (s: Stage, z: number) => void> = {
    crate: (s, z) => { const b = new Breaking(); b.land(s, spot(z), 'wood', 0.1); },
    wall: (s, z) => { const b = new Breaking(); b.land(s, spot(z), 'brick', 3); },
    house: (s, z) => { const b = new Breaking(); b.land(s, spot(z), 'concrete', 300); },
    bomb: (s, z) => { new Impacts(new Breaking()).boom(s, spot(z), 200, 'dirt'); },
    shell: (s, z) => { new Impacts(new Breaking()).boom(s, spot(z), 0.8, 'dirt'); },
    armour: (s, z) => { new Impacts(new Breaking()).armor(s, { t: 'armorHit', pos: spot(z), normal: [0, 0, 1], outcome: 'nopen', shell: shellOf('tiger1'), victimId: 7, dir: [0, 0, 1] }); },
    cannon: (s, z) => { s.world.vehicles.set(1, hull(1, 'tiger1', z)); new Guns(new Engines()).shot(s, { t: 'shot', vehicleId: 1, weapon: 0, shell: shellOf('tiger1'), pos: spot(z), dir: [0, 0, 1] }); },
  };
  const gone: Record<string, number> = {};
  for (const [name, raise] of Object.entries(cases)) {
    const c = curve(raise), rise = Math.max(...c.slice(1).map((v, i) => v - c[i])), drop = Math.max(...c.slice(1).map((v, i) => c[i]! - v));
    assert.ok(rise < 3.5 && drop < 3.5, `${name}: up ${rise.toFixed(1)}, down ${drop.toFixed(1)} dB within 3 % of the way`);
    gone[name] = 20 * 1.03 ** c.findIndex((v) => v < -58);
  }
  assert.ok(gone.crate! < 260, `crate to ${gone.crate}`);
  assert.ok(gone.wall! > gone.crate! && gone.house! > 2 * gone.wall!, JSON.stringify(gone));
  assert.ok(gone.cannon! > 3000 && gone.shell! > 2000, JSON.stringify(gone));
  assert.ok(curve(cases.bomb!, 6000).at(-1)! > -58, 'a bomb is heard across the map');
});

test('a house muffles, a hill more so, and what stands beside the source does not', () => {
  const ear = new Ear(), at = { x: 0, y: 0, z: 300 }, house = { dist: 100, out: 110, prop: { half: [6, 4, 6] } }, map = (hill: number, crest: number, hit: unknown) => ({ raycastTerrain: (_f: Vector3, d: Vector3) => (d.y > 0.03 ? crest : hill), raycastProps: (_f: Vector3, _d: Vector3, max: number) => (hit && (hit as typeof house).dist < max ? hit : null) }) as unknown as BattleMap;
  ear.place(new Vector3(0, 2, 0), new Quaternion(), 0);
  ear.map = map(-1, -1, null);
  assert.equal(ear.shade(at), 0);
  ear.map = map(-1, -1, house);
  assert.equal(ear.shade(at), 0.5);
  ear.map = map(-1, -1, { ...house, dist: 295 });
  assert.equal(ear.shade(at), 0);
  ear.map = map(120, 120, null);
  assert.equal(ear.shade(at), 1);
  ear.map = map(120, -1, null);
  assert.equal(ear.shade(at), 0.5);
});
