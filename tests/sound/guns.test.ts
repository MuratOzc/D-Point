import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Breaking } from '../../src/sound/breaking.ts';
import { SOUND_MS } from '../../src/sound/ear.ts';
import { Engines } from '../../src/sound/engines.ts';
import { Guns } from '../../src/sound/guns.ts';
import { Impacts } from '../../src/sound/impacts.ts';
import type { Play } from '../../src/sound/voices.ts';
import type { BattleMap } from '../../src/world/types.ts';
import type { VehicleId } from '../../src/core/types/ids.ts';
import type { SimEvent } from '../../src/core/types/events.ts';
import { getDef, roster } from '../../src/content/index.ts';
import { stage, hull, spot } from '../helpers/sound.ts';

type Shot = Extract<SimEvent, { t: 'shot' }>;
function burst(defId: VehicleId, rounds: number, o: { own?: boolean; z?: number; y?: number } = {}) {
  const def = getDef(defId), w = def.weapons[0], gap = 60 / w.rpm!, v = hull(1, defId, o.z ?? 0), g = stage(o.own ? { own: v } : {}), guns = new Guns(new Engines()), shot: Shot = { t: 'shot', vehicleId: 1, weapon: 0, shell: w.ammo[0].shell, pos: [0, o.y ?? 2, o.z ?? 0], dir: [0, 0, 1] };
  g.s.world.vehicles.set(1, v);
  g.s.ear.map = { height: () => 0, queryProps: () => [], raycastTerrain: () => -1, raycastProps: () => null } as unknown as BattleMap;
  let fired = 0, last = 0;
  const heard: { p: Play; t: number }[] = [];
  for (let t = 0; t < rounds * gap + 6; t += 1 / 120) {
    g.s.now = t;
    while (fired < rounds && fired * gap <= t) { guns.shot(g.s, shot); fired++; last = t; }
    guns.update(g.s);
    g.s.travel.flush(t);
    for (const p of g.played.splice(0)) heard.push({ p, t });
  }
  return { last, shots: heard.filter((h) => !h.p.name.startsWith('end_')), ends: heard.filter((h) => h.p.name.startsWith('end_')) };
}
const AUTOMATIC = [...roster('ww2'), ...roster('modern')].filter((d) => (d.kind === 'air' ? d.cls !== 'bomber' : d.weapons[0].kind === 'autocannon')).map((d) => d.id);
test('a burst ends in one echo that is as old as its last shot, near and far', () => {
  for (const id of AUTOMATIC) for (const rounds of [1, 2, 40]) for (const z of [0, 900]) {
    const { last, ends } = burst(id, rounds, { own: z === 0, z }), what = `${id}, ${rounds} rounds at ${z} m`;
    assert.equal(ends.length, 1, what);
    const { p, t } = ends[0];
    assert.ok(Math.abs(t - z / SOUND_MS - p.from! - last) < 0.06, `${what}: ${t} - ${p.from} against ${last}`);
    assert.ok(t - z / SOUND_MS - last < Math.max(0.25, (1.7 * 60) / getDef(id).weapons[0].rpm!), `${what}: ${t - last} s late`);
  }
});
test('the echo is quieter than the burst, grows with it, and hardly comes back high in the air', () => {
  for (const id of AUTOMATIC) {
    const long = burst(id, 60, { own: true }), tap = burst(id, 1, { own: true }), up = burst(id, 60, { own: true, y: 600 });
    assert.ok(tap.ends[0].p.lufs < long.ends[0].p.lufs, id);
    assert.ok(long.ends[0].p.lufs <= -20, `${id} ${long.ends[0].p.lufs}`);
    assert.ok(up.ends[0].p.lufs < long.ends[0].p.lufs - 15, id);
  }
});

test('what somebody else fires, loads, throws or suffers is heard from where it is, never as my own', () => {
  const cases = (['tiger1', 'bmp2m', 'gepard', 'm1a2', 'f16c', 'p51d', 'su25'] as const).flatMap((id) => getDef(id).weapons.map((_, weapon) => ({ id, weapon })));
  for (const cabin of ['open', 'hull', 'cockpit'] as const) for (const { id, weapon } of cases) {
    const me = hull(1, id, 0), other = hull(2, id, 60), g = stage({ own: me, cabin }), engines = new Engines(), guns = new Guns(engines), impacts = new Impacts(new Breaking());
    g.s.world.vehicles.set(2, other);
    g.s.ear.map = { height: () => 0, queryProps: () => [], raycastTerrain: () => -1, raycastProps: () => null } as unknown as BattleMap;
    const { shell } = getDef(id).weapons[weapon]!.ammo[0]!, pos = spot(60);
    for (let k = 0; k < 3; k++) guns.shot(g.s, { t: 'shot', vehicleId: 2, weapon, shell, pos, dir: [0, 0, 1] });
    impacts.armor(g.s, { t: 'armorHit', pos, normal: [0, 0, 1], outcome: 'nopen', shell, victimId: 2, dir: [0, 0, 1] });
    impacts.smoke(g.s, { t: 'smoke', vehicleId: 2, pos } as unknown as Extract<SimEvent, { t: 'smoke' }>);
    impacts.flare(g.s, { t: 'flare', vehicleId: 2, pos } as unknown as Extract<SimEvent, { t: 'flare' }>);
    impacts.barrel(g.s, other);
    for (let t = 0; t < 3; t += 1 / 60) { g.s.now = t; guns.update(g.s); g.s.travel.flush(t); }
    assert.ok(g.played.length > 3, `${id} ${weapon}`);
    for (const p of g.played) assert.ok(p.pos && p.bus === 'combat', `${id} ${weapon} ${cabin}: ${p.name} on ${p.bus} without a place`);
  }
});
