import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ShellDef } from '../../../src/core/types/weapons.ts';
import type { VehicleId } from '../../../src/core/types/ids.ts';
import { GROUND_IDS, getDef } from '../../../src/content/index.ts';
import { AUTO30, MG50, hail, medium, volley, between } from '../../helpers/damage-range.ts';

test('autocannon and machine-gun fire wears a tank down instead of deleting it', () => {
  between(volley(medium, AUTO30, 90, { x: [-2.4, 2.4], y: [0.6, 1.5] }).perPen, 0.01, 0.15, '30 mm kill chance per pen');
  assert.equal(volley(medium, MG50, 90, { x: [-2.4, 2.4], y: [0.6, 1.5] }).pens, 0);
});

const THIN: VehicleId[] = ['m18', 'centauro', 'sprutsd', 'm901'];
const PZ4: VehicleId[] = ['panzer4h', 'brummbar'];
const TANKS = [...GROUND_IDS.ww2, ...GROUND_IDS.modern].filter((id) => ['medium', 'heavy', 'mbt', 'td'].includes(getDef(id).cls) && !THIN.includes(id));
const round = (id: VehicleId, weapon: number, type = 0) => getDef(id).weapons[weapon].ammo[type].shell;
const FROM: [string, number, number][] = [['front', 0, 0], ['side', 90, 0], ['rear', 180, 0], ['above', 180, 30]];

test('300 rifle-calibre hits do nothing at all to a closed tank', () => {
  for (const shell of [round('tiger1', 1), round('il2m', 1), round('leopard2a7', 1)]) {
    assert.ok(shell.caliberMm < 8);
    for (const id of [...TANKS, 'm901' as const]) for (const [name, yaw, elev] of FROM) {
      const r = hail(getDef(id), shell, yaw, elev, 300, 1);
      assert.equal(r.hits, 300);
      assert.deepEqual([...r.worn].filter(([, w]) => w > 0), [], `${shell.name} on ${id}, ${name}`);
    }
  }
});

test('.50 AP wears only the sights of a tank and kills what is really thin', () => {
  const ap = round('sherman76', 2);
  for (const id of TANKS) {
    const r = hail(getDef(id), ap, 90, 0, 300, 2), worn = (k: string) => r.worn.get(k) ?? 0;
    assert.equal(r.kills, 0);
    assert.deepEqual([worn('track_l'), worn('track_r'), worn('barrel')], [0, 0, 0], id);
    if (PZ4.includes(id)) assert.ok(worn('crew') < 0.75, 'only splinters from the 20 mm engine sides reach the crew');
    else assert.deepEqual([worn('crew'), worn('radiator')], [0, 0], id);
    assert.ok(worn('optics') < 0.4, `${id} sights ${worn('optics')}`);
  }
  for (const [id, lo, hi] of [['m18', 6, 40], ['bmp2m', 12, 50], ['centauro', 10, 90]] as const) {
    const r = hail(getDef(id), ap, 90, 0, 400, 12);
    assert.ok(r.kills >= 10, `${id}: ${r.kills} of 12 killed`);
    between(r.atKill, lo, hi, `${id}: hits to kill`);
  }
  between(hail(getDef('m18'), ap, 90, 0, 8, 12).kills, 0, 9, 'one short burst is no sure kill');
  for (let seed = 1; seed <= 8; seed++) {
    const r = hail(getDef('wirbelwind'), ap, 90, 0, 100, 1, seed);
    assert.ok(r.kills || r.worn.get('crew') === 1, `seed ${seed}: nobody in the open turret is hit`);
  }
});

test('autocannons break tracks, but not with a handful of hits', () => {
  const track = (id: VehicleId, shell: ShellDef, hits: number) => hail(getDef(id), shell, 90, 0, hits, 3).worn.get('track_l')!;
  for (const id of ['t34_85', 'tiger1', 'm1a2'] as const) {
    between(track(id, round('wirbelwind', 0, 2), 100), 0.02, 0.2, `${id}: 100 hits of 20 mm AP`);
    between(track(id, round('wirbelwind', 0, 0), 100), 0.15, 0.6, `${id}: 100 hits of 20 mm HE`);
    assert.ok(track(id, round('bmp2m', 0, 0), 8) < 1, `${id}: 8 hits of 30 mm`);
    assert.ok(track(id, round('bmp2m', 0, 0), 60) >= 0.9, `${id}: 60 hits of 30 mm`);
  }
});

test('fighter guns need a steep dive to hurt a tank', () => {
  const api = round('p51d', 0), inside = ['crew', 'engine', 'radiator', 'fuel', 'ammo', 'transmission', 'breech'];
  const hurt = (id: VehicleId, elev: number) => { const r = hail(getDef(id), api, 180, elev, 200, 2); return Math.max(...inside.map((k) => r.worn.get(k) ?? 0)); };
  for (const id of TANKS) if (getDef(id).era === 'ww2' && !PZ4.includes(id)) assert.equal(hurt(id, 20), 0, `${id} from a shallow dive`);
  for (const id of ['t34_85', 'sherman76', 'panzer4h', 'panther_g'] as const) assert.ok(hurt(id, 60) > 0.3, `${id} from a steep dive`);
  assert.equal(hail(getDef('tiger1'), api, 180, 60, 200, 2).kills, 0);
});
