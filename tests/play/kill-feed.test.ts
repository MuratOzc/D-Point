import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Era } from '../../src/core/types/ids.ts';
import type { SimEvent } from '../../src/core/types/events.ts';
import type { VehicleDef } from '../../src/core/types/vehicles.ts';
import { roster } from '../../src/content/index.ts';
import type { KillKind } from '../../src/play/hud/glyphs.ts';
import { fitKill, killKind, killLine } from '../../src/play/hud/kills.ts';
import { killVehicle } from '../../src/battle/match/kill.ts';
import { core, duel, field } from '../helpers/match-range.ts';

type Kill = Extract<SimEvent, { t: 'kill' }>;
const kill = (o: Partial<Kill> = {}): Kill => ({ t: 'kill', victimId: 50, victimName: 'Kestrel', victimTeam: 'red', victimDef: 't34_85', killerId: 1, killerName: 'Hale', killerTeam: 'blue', killerDef: 'tiger1', weapon: 'PzGr. 39', cause: 'crew', assist: null, pos: [0, 0, 0], ...o });
const alone = (o: Partial<Kill>): Kill => kill({ killerId: null, killerName: null, killerTeam: null, killerDef: null, weapon: '', ...o });
const words = (o: Partial<Kill>) => { const l = killLine(alone(o), 0, false, false); assert.equal(l.killer, null); return [l.kind, l.text]; };

test('every round of every vehicle has the symbol of its kind', () => {
  const seen = new Set<KillKind>();
  for (const def of (['ww2', 'modern'] as Era[]).flatMap(roster) as VehicleDef[]) {
    const shells = [...def.weapons.flatMap((w) => w.ammo.map((a) => a.shell)), ...(def.kind === 'air' ? (def.turrets ?? []).map((t) => t.shell) : [])];
    for (const s of shells) { const kind = killKind(s.name, def.id); assert.ok(kind, `${def.id}: ${s.name}`); seen.add(kind); }
  }
  assert.deepEqual([...seen].sort(), ['ap', 'bomb', 'dart', 'gun', 'he', 'heat', 'missile', 'nuke', 'rocket']);
  const table: [string, Kill['victimDef'], KillKind | null][] = [
    ['PzGr. 39', 'tiger1', 'ap'], ['PzGr. 40', 'tiger1', 'ap'], ['Gr. 39 HL', 'tiger1', 'heat'], ['Sprgr. L/4.5', 'tiger1', 'he'], ['DM53 APFSDS', 'leopard2a7', 'dart'], ['L31 HESH', 'challenger2', 'he'], ['3UBR8 APDS', 'bmp2m', 'gun'], ['7.92 mm SmK', 'tiger1', 'gun'],
    ['PTAB-2.5-1.5', 'il2m', 'bomb'], ['RS-132', 'il2m', 'rocket'], ['M-8 rocket', 'nkl42', 'rocket'], ['AIM-9M Sidewinder', 'f16c', 'missile'], ['B61 strategic bomb', 'b2', 'nuke'],
    ['Artillery', 'tiger1', 'artillery'], ['Ramming', 'kv2', 'ram'], ['Collision', 'p51d', 'ram'], ['Destroyed', 'kv2', null], ['PzGr. 39', 'kv2', null],
  ];
  for (const [weapon, by, kind] of table) assert.equal(killKind(weapon, by), kind, `${weapon} of ${by}`);
});

test('a kill names both vehicles and the ammunition', () => {
  const l = killLine(kill(), 3, true, false);
  assert.deepEqual([l.killer, l.kind, l.text, l.victim], [{ name: 'Hale', vehicle: 'Tiger I', team: 'blue' }, 'ap', 'PzGr. 39', { name: 'Kestrel', vehicle: 'T-34-85', team: 'red' }]);
});

test('without a killer the line says what happened', () => {
  assert.deepEqual(words({ victimDef: 'bf109k', cause: 'crash' }), [null, 'crashed']);
  assert.deepEqual(words({ victimDef: 'bf109k', cause: 'crash', leftArea: true }), [null, 'left the battle area']);
  assert.deepEqual(words({ cause: 'drowned' }), [null, 'drowned']);
  assert.deepEqual(words({ cause: 'bailout' }), [null, 'bailed out']);
  assert.deepEqual(words({ cause: 'fire' }), ['fire', 'burned out']);
  assert.deepEqual(words({ cause: 'nuke', weapon: 'Mark I atomic bomb' }), ['nuke', 'killed by own nuclear bomb']);
  assert.deepEqual(words({ victimDef: 'il2m', cause: 'overpressure', weapon: 'FAB-100' }), ['bomb', 'killed by own FAB-100']);
  assert.deepEqual(words({ cause: 'crew', weapon: 'Artillery' }), ['artillery', 'killed by own artillery']);
  assert.deepEqual(words({ cause: 'crew', weapon: 'Burst barrel' }), [null, 'killed by a burst barrel']);
});

test('who falls to the own weapon is told so, and an enemy who hit before still gets the kill', () => {
  for (const hit of [false, true]) {
    const { sim } = duel('ww2'), v = field(sim, 'b', 'il2m', 0, 0, 0), foe = field(sim, 'r', 'tiger1', 300, 0, 0), c = core(sim), rt = c.vehs.get(v.id)!;
    const by = (o: typeof v, weapon: string) => ({ playerId: o.playerId, vehicleId: o.id, name: o.name, team: o.team, defId: o.defId, weapon });
    if (hit) rt.lastHitBy = { by: by(foe, 'PzGr. 39'), amount: 1, at: sim.world.time };
    killVehicle(c, rt, 'overpressure', by(v, 'FAB-100'));
    const e = sim.drainEvents().find((x): x is Kill => x.t === 'kill')!;
    assert.deepEqual([e.killerName, e.weapon], hit ? [foe.name, 'PzGr. 39'] : [null, 'FAB-100']);
  }
});

test('a long line gives up the ammunition first, then the ends of long names, never a vehicle', () => {
  const width = (s: string, size: number): number => Array.from(s).length * size * 0.55, long = 'Wolfgang_the_Great';
  const l = killLine(kill({ killerName: long, victimName: 'Bo', killerDef: 'kv2', victimDef: 'nkl42', weapon: 'G-530 concrete-piercing' }), 0, false, false);
  assert.deepEqual(fitKill(l, 900, width), { killer: long, helper: '', victim: 'Bo', text: 'G-530 concrete-piercing' });
  assert.deepEqual(fitKill(l, 360, width), { killer: long, helper: '', victim: 'Bo', text: '' });
  const tight = fitKill(l, 280, width);
  assert.equal(tight.victim, 'Bo');
  assert.match(tight.killer, /^Wolf.*…$/);
  const both = fitKill(killLine(kill({ killerName: long, victimName: long }), 0, false, false), 400, width);
  assert.match(both.killer, /…$/);
  assert.equal(both.killer, both.victim);
});
