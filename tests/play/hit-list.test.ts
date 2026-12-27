import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { HitReport } from '../../src/core/types/hits.ts';
import type { VehicleId } from '../../src/core/types/ids.ts';
import { getDef, roster } from '../../src/content/index.ts';
import { LossPlate, PLATE_REM, drawLosses, lossesOf, whyOf, wordOf, worstOf } from '../../src/play/hud/losses.ts';
import { HitClock, MAX_BURST, worthShowing } from '../../src/view/xray/turn.ts';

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

test('hits without damage on the same vehicle never start the picture anew, with pauses too', () => {
  const { c, told, run } = clock();
  let begun = 0;
  c.listener = { begin: () => { begun++; }, tell: (r) => { told.push(r.id); } };
  for (let i = 0; i < 40; i++) { c.play(report(i, 7)); run(i % 10 === 9 ? 2.5 : 0.1); }
  assert.deepEqual([begun, told.length, c.on], [1, 40, true]);
  run(0.6);
  assert.equal(c.on, false);
});

test('a shot of the main gun between machine gun fire joins the same picture', () => {
  for (const shell of [report(20, 7), report(20, 7, { engine: 0 }), report(20, 7, {}, { outcome: 'kill' })]) {
    const { c, told, run } = clock();
    let begun = 0;
    c.listener = { begin: () => { begun++; }, tell: (r) => { told.push(r.id); } };
    for (let i = 0; i < 41; i++) { c.play(i === 20 ? shell : report(i, 7)); run(0.1); }
    assert.deepEqual([begun, told.length], [1, 41]);
  }
});

test('a machine gun bullet is shown only if it damages something, a shell always', () => {
  const shown = (down: Hurt, o: Partial<HitReport>) => worthShowing(report(1, 7, down, o));
  assert.equal(shown({}, { shellType: 'MG' }), false);
  assert.equal(shown({}, { shellType: 'MG', outcome: 'pen' }), false);
  assert.equal(shown({ radiator: 0.5 }, { shellType: 'MG' }), true);
  assert.equal(shown({}, { shellType: 'MG', outcome: 'kill' }), true);
  assert.equal(shown({}, { shellType: 'APHE' }), true);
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

const told = (l: ReturnType<typeof lossesOf> | null) => l?.map((q) => `${q.sign}${q.out ? '' : '?'}`).join(' ');
test('the signs show what is broken, once for each kind, then the men who are out before those only hurt', () => {
  const old = report(1, 7, { track_l: 0, Loader: 0 }), r = report(2, 7, { radiator: 0.5, fuel: 0, breech: 0, track_r: 0, Gunner: 0, Driver: 0.4 }, {}, 'tiger1', old);
  assert.equal(told(lossesOf(getDef('tiger1'), r)), 'fuel breech track man man man?');
});

test('a crew lost as a whole is shown as a whole, behind what blew up', () => {
  const r = report(2, 7, { ammo: 0 }, { outcome: 'kill', deathCause: 'ammo' }), n = getDef('tiger1').crew.length;
  assert.equal(told(lossesOf(getDef('tiger1'), r)), ['ammo', ...Array.from({ length: n }, () => 'man')].join(' '));
  assert.match(told(lossesOf(getDef('tiger1'), report(3, 7, {}, { outcome: 'kill', deathCause: 'fire' })))!, /^flame/);
});

test('a row without room for all signs ends with how many more there are', () => {
  const said: string[] = [], tiles: number[] = [], p = { k: 1, snap: (v: number) => v, rect: (x: number) => { tiles.push(x); }, text: (t: string) => { said.push(t); }, path: { stamp() {}, fixed() {} } } as unknown as Parameters<typeof drawLosses>[0], man = { sign: 'man', out: true } as const;
  drawLosses(p, Array.from({ length: 9 }, () => man), 0, 0, 35, 1);
  assert.deepEqual([said, tiles.length], [['+4'], 5]);
  drawLosses(p, Array.from({ length: 6 }, () => man), 0, 0, 35, 1);
  assert.deepEqual([said.length, tiles.length], [1, 11]);
});

test('every part of every vehicle has a sign', () => {
  for (const era of ['ww2', 'modern'] as const) for (const def of roster(era)) for (const q of lossesOf(def, { crewHp: def.crew.map(() => 0), moduleHp: def.modules.map(() => 0), deathCause: null, parts: [] })) assert.ok(q.sign, def.id);
});

test('the picture and its signs end above the chat', () => {
  const CHAT_REM = 34 + 7 * 4.4;
  for (const [w, h] of [[1280, 720], [1600, 900], [1920, 1080], [3840, 2160], [1280, 1024], [3440, 1440]] as const) {
    const rem = Math.min(w / 192, h / 108);
    assert.ok((3 + 21.4 + PLATE_REM) * rem <= h - CHAT_REM * rem, `${w}x${h}`);
  }
});

test('the plate keeps the list of the vehicle, shows none for a hit that broke nothing, and forgets it for another vehicle', () => {
  const plate = new LossPlate(), a = report(1, 7, { engine: 0 }), b = report(2, 7, { fuel: 0 }, {}, 'tiger1', a), names = () => told(plate.now);
  plate.begin(a); plate.tell(a);
  assert.equal(names(), 'engine');
  plate.tell(b);
  plate.tell(report(3, 7, { radiator: 0.5 }, {}, 'tiger1', b));
  assert.equal(names(), 'fuel engine');
  const c = report(4, 7, {}, {}, 'tiger1', b);
  plate.begin(c); plate.tell(c);
  assert.equal(names(), undefined);
  const e = report(5, 7, { ammo: 0 }, {}, 'tiger1', c);
  plate.begin(e); plate.tell(e);
  assert.equal(names(), 'ammo fuel engine');
  plate.begin(report(6, 8));
  assert.equal(plate.now, null);
});

test('one word says what a hit came to', () => {
  const plate = (result: 'pen' | 'nopen' | 'ricochet') => [{ name: 'Glacis', thicknessMm: 102, angleDeg: 55, effectiveMm: 180, penMm: 150, result }] as HitReport['plates'], say = (more: Partial<HitReport>) => wordOf(report(1, 7, {}, more));
  assert.equal(say({ outcome: 'kill', deathCause: 'ammo' }), 'Destroyed');
  assert.equal(say({ outcome: 'kill', deathCause: 'crew' }), 'Crew knocked out');
  assert.equal(say({ outcome: 'pen' }), 'Penetrated');
  assert.equal(say({ outcome: 'external' }), 'Outside hit');
  assert.equal(say({ outcome: 'ricochet', plates: plate('ricochet') }), 'Ricochet');
  assert.equal(say({ outcome: 'nopen', plates: plate('nopen') }), 'Not penetrated');
  for (const o of [{ outcome: 'nopen', plates: plate('pen') }, { outcome: 'external', spawnProtected: true }] as const) assert.equal(say(o), 'No effect');
  assert.equal(say({ outcome: 'nopen', plates: plate('nopen'), spawnProtected: true }), 'Not penetrated');
});

test('a shot that fails says why, one that works does not', () => {
  const plate = (result: 'pen' | 'nopen' | 'ricochet') => [{ name: 'Glacis', thicknessMm: 80, angleDeg: 30, effectiveMm: 110, penMm: 90, result }] as HitReport['plates'], why = (more: Partial<HitReport>, alive = true, broke = false) => whyOf(report(1, 7, {}, more), alive, broke);
  assert.equal(why({ outcome: 'nopen', plates: plate('nopen') }), '80 mm at 30°: needs 110 mm, you had 90');
  assert.equal(why({ outcome: 'ricochet', plates: plate('ricochet') }), 'Too steep: needs 110 mm, you had 90');
  assert.equal(why({ outcome: 'nopen', plates: plate('pen') }), 'Nothing vital in the path');
  assert.equal(why({ outcome: 'nopen', plates: plate('pen') }, false), 'It was already destroyed');
  assert.equal(why({ outcome: 'external', spawnProtected: true }), 'Just deployed, cannot be hurt yet');
  assert.equal(why({ outcome: 'external' }), 'The armour was not touched');
  for (const outcome of ['pen', 'kill'] as const) assert.equal(why({ outcome, plates: plate('pen') }), '');
});

test('the result names the worst thing a burst broke, then damage, then why nothing happened', () => {
  const plate = new LossPlate(), said = (...list: HitReport[]) => { plate.begin(list[0]); for (const r of list) plate.tell(r); return plate.say(plate.best!, true).word; };
  assert.equal(said(report(1, 7, { track_l: 0, engine: 0, Gunner: 0 })), 'Engine destroyed');
  assert.equal(said(report(2, 7, { track_l: 0, Gunner: 0 })), 'Gunner knocked out');
  assert.equal(said(report(3, 7, { track_l: 0 }), report(4, 7, { engine: 0.5 })), 'Track destroyed');
  assert.equal(said(report(5, 7, { engine: 0.5 })), 'Hit');
  assert.equal(said(report(6, 7)), 'Ricochet');
  assert.deepEqual(plate.say(report(7, 7, { ammo: 0 }, { outcome: 'kill', deathCause: 'ammo' }), false).why, 'Ammunition blew up');
});

test('every part of every vehicle has words for its loss', () => {
  for (const era of ['ww2', 'modern'] as const) for (const def of roster(era)) def.modules.forEach((m, index) => { assert.ok(worstOf(def, [{ kind: 'module', index, name: m.name, before: 1, after: 0, killed: true }]), `${def.id} ${m.type}`); });
});
