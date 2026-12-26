import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { HitReport } from '../../src/core/types/hits.ts';
import type { VehicleId } from '../../src/core/types/ids.ts';
import { getDef, roster } from '../../src/content/index.ts';
import { LossPlate, PLATE_HIGH, listed, tally, wordsOf } from '../../src/play/hud/losses.ts';
import { HitClock, MAX_BURST } from '../../src/view/xray/turn.ts';

const DT = 1 / 60;
type Hurt = Partial<Record<string, number>>;
function report(id: number, victimId: number, down: Hurt = {}, o: Partial<HitReport> = {}, victimDef: VehicleId = 'tiger1', before?: HitReport) {
  const def = getDef(victimDef), crewHp = before ? [...before.crewHp] : def.crew.map(() => 1), moduleHp = before ? [...before.moduleHp] : def.modules.map((m) => m.hp), parts: HitReport['parts'] = [];
  for (const [what, left] of Object.entries(down) as [string, number][]) {
    const c = def.crew.findIndex((x) => x.name === what), m = def.modules.findIndex((x, i) => x.type === what && moduleHp[i] > 0), crew = c >= 0, i = crew ? c : m, list = crew ? crewHp : moduleHp, was = list[i];
    assert.ok(i >= 0, what);
    list[i] = left * (crew ? 1 : def.modules[i].hp);
    parts.push({ kind: crew ? 'crew' : 'module', index: i, name: what, before: was, after: list[i], killed: left <= 0 });
  }
  return { id, time: id, victimId, victimDef, shooterId: 1, shooterDef: 't34_85', outcome: parts.length ? 'pen' : 'ricochet', parts, plates: [], rays: [], crewHp, moduleHp, deathCause: null, ...o } as unknown as HitReport;
}
function clock(): { c: HitClock; told: number[]; run: (s: number) => void } {
  const c = new HitClock(), told: number[] = [];
  c.listener = { begin: () => {}, tell: (r) => { told.push(r.id); } };
  return { c, told, run: (s) => { for (let t = 0; t < s - 1e-9; t += DT) c.update(DT); } };
}

test('a result with damage stands about 5 s, one without about 3 s', () => {
  for (const [r, s] of [[report(1, 7, { engine: 0 }), 5], [report(1, 7, {}, { outcome: 'kill' }), 5], [report(1, 7), 3]] as const) {
    const { c, run } = clock();
    c.play(r); run(s - 0.3);
    assert.equal(c.shade, 1);
    run(0.35);
    assert.equal(c.on, false);
  }
});

test('more hits on the same vehicle are added, and the time starts anew', () => {
  const { c, told, run } = clock();
  c.play(report(1, 7, { engine: 0 })); run(1);
  c.play(report(2, 7)); run(4.5);
  assert.deepEqual(told, [1, 2]);
  assert.equal(c.shade, 1);
  run(0.6);
  assert.equal(c.on, false);
  for (let i = 0; i < 60; i++) { c.play(report(10 + i, 7, i === 3 ? {} : { engine: 0.5 }, i === 3 ? { outcome: 'kill' } : {})); run(0.05); }
  assert.equal(told.length, 62);
  c.play(report(99, 8)); run(0.5);
  assert.ok(!told.includes(99), `the kill stands although ${MAX_BURST} hits came after it`);
});

test('another vehicle waits 2 s for a result with damage, 3 s for a kill, and not for a ricochet', () => {
  for (const [first, s] of [[report(1, 7, { engine: 0 }), 2], [report(1, 7, {}, { outcome: 'kill' }), 3], [report(1, 7), 0]] as const) {
    const { c, told, run } = clock();
    c.play(first);
    if (s) run(0.5);
    c.play(report(2, 8, { fuel: 0 }));
    if (s) { run(s - 0.6); assert.deepEqual(told, [1]); run(0.2); }
    assert.deepEqual(told, [1, 2]);
  }
});

test('while one waits, a kill takes its place and a ricochet does not', () => {
  const { c, told, run } = clock();
  c.play(report(1, 7, { engine: 0 }));
  c.play(report(2, 8, { fuel: 0 }));
  c.play(report(3, 8, { ammo: 0 }));
  c.play(report(4, 9)); run(2.1);
  assert.deepEqual(told, [1, 2, 3]);
  c.play(report(5, 9, { fuel: 0 }));
  c.play(report(6, 10, {}, { outcome: 'kill' })); run(2.1);
  assert.deepEqual(told, [1, 2, 3, 6]);
});

test('the list names only what is lost: the crew, then the modules by their weight', () => {
  const old = report(1, 7, { track_l: 0, Loader: 0 }), r = report(2, 7, { radiator: 0.5, fuel: 0, breech: 0, Gunner: 0, Driver: 0.4 }, {}, 'tiger1', old), def = getDef('tiger1');
  assert.deepEqual(tally(def, r), { down: 2, of: def.crew.length, men: ['Gunner', 'Loader'], parts: ['Gun breech', 'Left track', 'Fuel tank'] });
});

test('like parts are named once, and of a crew lost as a whole only the number is told', () => {
  const a = report(1, 7, { ammo: 0 }), r = report(2, 7, { ammo: 0 }, { outcome: 'kill', deathCause: 'ammo' }, 'tiger1', a), n = getDef('tiger1').crew.length;
  assert.deepEqual(tally(getDef('tiger1'), r), { down: n, of: n, men: [], parts: ['Ammunition'] });
});

test('a long list ends with how many more there are', () => {
  const l = ['a', 'b', 'c', 'd', 'e'], fits = (n: number) => (s: string) => s.length <= n;
  assert.deepEqual([listed('Broken: ', l, fits(99)), listed('Broken: ', l, fits(18)), listed('Broken: ', l, fits(3))], ['Broken: a, b, c, d, e', 'Broken: a, b, c +2', 'Broken: a +4']);
});

test('every part and every man of every vehicle has a name of one or two words', () => {
  for (const era of ['ww2', 'modern'] as const) for (const def of roster(era)) {
    const names = tally(def, { crewHp: def.crew.map((_, i) => (i ? 0 : 1)), moduleHp: def.modules.map(() => 0), deathCause: null });
    for (const n of [...names.men, ...names.parts]) assert.match(n, /^\S+( \S+)?$/, def.id);
  }
});

test('the plate ends above the chat and the numbers of the bombsight', () => {
  for (const [w, h] of [[1280, 720], [1600, 900], [1920, 1080], [3840, 2160], [1280, 1024], [3440, 1440]] as const) {
    const k = Math.max(0.84, Math.min(w / 1600, h / 900)), rem = Math.min(48, Math.max(13, Math.min(w / 100, h * 0.017778)));
    assert.ok(16.05 * rem + PLATE_HIGH * k <= Math.min(h - 412 * k, h / 2 - 101 * k), `${w}x${h}`);
  }
});

test('the plate keeps the list of the vehicle, shows none for a hit that broke nothing, and forgets it for another vehicle', () => {
  const plate = new LossPlate(), a = report(1, 7, { engine: 0 }), b = report(2, 7, { fuel: 0 }, {}, 'tiger1', a), names = () => plate.now?.parts;
  plate.begin(a); plate.tell(a);
  assert.deepEqual(names(), ['Engine']);
  plate.tell(b);
  plate.tell(report(3, 7, { radiator: 0.5 }, {}, 'tiger1', b));
  assert.deepEqual(names(), ['Engine', 'Fuel tank']);
  const c = report(4, 7, {}, {}, 'tiger1', b);
  plate.begin(c); plate.tell(c);
  assert.equal(names(), undefined);
  const e = report(5, 7, { ammo: 0 }, {}, 'tiger1', c);
  plate.begin(e); plate.tell(e);
  assert.deepEqual(names(), ['Ammunition', 'Engine', 'Fuel tank']);
  plate.begin(report(6, 8));
  assert.equal(plate.now, null);
});

test('one word and one line say what a hit came to', () => {
  const all = () => true, plate = (result: 'pen' | 'nopen' | 'ricochet') => [{ name: 'Glacis', thicknessMm: 102, angleDeg: 55, effectiveMm: 180, penMm: 150, result }] as HitReport['plates'];
  const say = (more: Partial<HitReport>, now: Parameters<typeof wordsOf>[1] = null, alive = true) => { const t = wordsOf(report(1, 7, {}, more), now, alive, all); return `${t.word}. ${t.line}`; };
  assert.equal(say({ outcome: 'kill', deathCause: 'ammo' }), 'Destroyed. Ammunition blew up');
  assert.equal(say({ outcome: 'pen' }, { down: 2, of: 5, men: ['Driver', 'Gunner'], parts: [] }), 'Penetrated. 2 of 5 crew out: driver, gunner');
  assert.equal(say({ outcome: 'pen' }, { down: 2, of: 5, men: ['Driver', 'Gunner'], parts: ['Engine'] }), 'Penetrated. 2 of 5 crew out. Broken: engine');
  assert.equal(say({ outcome: 'external' }, { down: 0, of: 5, men: [], parts: ['Left track'] }), 'Outside hit. Broken: left track');
  assert.equal(say({ outcome: 'ricochet', plates: plate('ricochet') }), 'Ricochet. Too steep: 180 mm to get through, you had 150');
  assert.equal(say({ outcome: 'nopen', plates: plate('nopen') }), 'Not penetrated. 102 mm at 55°: needs 180 mm, you had 150');
  assert.equal(say({ outcome: 'nopen', plates: plate('pen') }, null, false), 'No effect. It was already destroyed');
  for (const alive of [true, false]) for (const o of [{ outcome: 'nopen', plates: plate('pen') }, { outcome: 'external' }] as const) assert.equal(say({ ...o, spawnProtected: true }, null, alive), 'No effect. It has just deployed and cannot be hurt yet');
  assert.equal(say({ outcome: 'nopen', plates: plate('nopen'), spawnProtected: true }), 'Not penetrated. 102 mm at 55°: needs 180 mm, you had 150');
});
