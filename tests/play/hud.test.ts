import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameSession } from '../../src/battle/session.ts';
import type { HitReport } from '../../src/core/types/hits.ts';
import type { PlayerState, VehicleState } from '../../src/core/types/state.ts';
import type { SimEvent } from '../../src/core/types/events.ts';
import { NUKE_KILLS, getDef } from '../../src/content/index.ts';
import { Feeds } from '../../src/play/hud/feeds.ts';
import { hitDetail } from '../../src/play/hud/panels.ts';
import { Pen } from '../../src/play/hud/pen.ts';
import { CHAIN_S, Praise } from '../../src/play/hud/praise.ts';

type Kill = Extract<SimEvent, { t: 'kill' }>;
interface Stage { s: GameSession; me: PlayerState; other: PlayerState; }
function stage(): Stage {
  const player = (id: string, team: 'blue' | 'red') => ({ id, name: id, team, bot: false, vehicleId: 1, kills: 0, nukeUsed: false }) as PlayerState;
  const me = player('local', 'blue'), other = player('foe', 'red');
  const world = { time: 0, clock: 600, phase: 'battle', tickets: { blue: 800, red: 800 }, stake: 800, players: new Map([['local', me], ['foe', other]]), vehicles: new Map([[1, { id: 1, alive: true } as VehicleState]]) };
  return { s: { world, localPlayerId: 'local' } as unknown as GameSession, me, other };
}
const kill = (o: Partial<Kill> = {}): Kill => ({ t: 'kill', victimId: 50, victimName: 'Kestrel', victimTeam: 'red', victimDef: 't34_85', killerId: 1, killerName: 'local', killerTeam: 'blue', killerDef: 'tiger1', weapon: 'PzGr. 39', cause: 'crew', assist: null, pos: [0, 0, 0], ...o });
const report = (o: Partial<HitReport> = {}) => ({ victimId: 50, shooterId: 1, outcome: 'kill', shellType: 'APHE', distM: 400, parts: [], ...o }) as HitReport;
function score(p: Praise, g: Stage, now: number, e: Partial<Kill> = {}, r?: Partial<HitReport>) {
  g.me.kills++;
  if (r) p.hit(report(r), now);
  p.kill(kill(e), g.s, true, false, now);
  const c = p.tick(now);
  assert.ok(c, 'the message goes up at once');
  return c;
}
const warm = (p: Praise, g: Stage): void => { g.other.kills = 1; p.kill(kill({ killerId: 9, killerName: 'foe', killerTeam: 'red', victimTeam: 'blue' }), g.s, false, false, 0); };

test('a chain grows inside its window and starts over after it', () => {
  const g = stage(), p = new Praise(() => 0);
  warm(p, g);
  assert.equal(score(p, g, 10).level, 1);
  assert.equal(score(p, g, 10 + CHAIN_S - 1).level, 2);
  assert.equal(score(p, g, 10 + 2 * CHAIN_S - 3).level, 3);
  assert.equal(p.left(10 + 2 * CHAIN_S - 3), 1);
  assert.equal(score(p, g, 60 + 2 * CHAIN_S).level, 1);
  assert.equal(p.left(60 + 4 * CHAIN_S), 0);
});

test('the first message of a battle is GET REKT, unless it is the first kill of all', () => {
  const g = stage(), p = new Praise(() => 0.5);
  warm(p, g);
  assert.equal(score(p, g, 5).line, 'Get rekt');
  const g2 = stage(), p2 = new Praise(() => 0.5), first = score(p2, g2, 5);
  assert.equal(first.line, 'First blood');
  assert.deepEqual(first.tags, []);
  p2.reset();
  g2.me.kills = 0;
  assert.equal(score(p2, g2, 100).line, 'First blood');
});

test('lines do not repeat until all have been used', () => {
  const g = stage(), p = new Praise(() => 0.99), seen = new Set<string>();
  warm(p, g);
  for (let i = 0; i < 14; i++) { p.died(null); seen.add(score(p, g, 100 + i * 40).line); }
  assert.equal(seen.size, 14);
});

test('special kills are named', () => {
  const one = (e: Partial<Kill>, r?: Partial<HitReport>, before?: (p: Praise, g: Stage) => void) => {
    const g = stage(), p = new Praise(() => 0);
    warm(p, g);
    before?.(p, g);
    return score(p, g, 100, e, r).tags;
  };
  assert.deepEqual(one({}), []);
  assert.deepEqual(one({ cause: 'ammo' }, { distM: 1640 }), ['Long shot, 1640 m']);
  assert.deepEqual(one({ killerDef: 'm1a2', victimDef: 't90m' }, { distM: 1640 }), [], 'modern guns have to reach further');
  assert.deepEqual(one({ victimDef: 'p51d', cause: 'breakup' }), ['Tank beats plane']);
  assert.deepEqual(one({ killerDef: 'bf109k', victimDef: 'p51d' }), []);
  assert.deepEqual(one({ weapon: 'Ramming' }), ['Rammed']);
  assert.deepEqual(one({ killerDef: 'm18', victimDef: 'tiger1' }), ['Giant slayer']);
  assert.deepEqual(one({}, undefined, (p) => p.died('Kestrel')), ['Revenge']);
  assert.deepEqual(one({}, undefined, (_, g) => { g.me.vehicleId = 7; }), ['After death']);
});

test('the propeller sled has lines of its own, for its kills and for its end', () => {
  const line = (e: Partial<Kill>) => { const g = stage(), p = new Praise(() => 0); warm(p, g); return score(p, g, 100, e).line; };
  assert.equal(line({ killerDef: 'nkl26s', victimDef: 'il2m' }), 'Beaten by plywood');
  assert.equal(line({ killerDef: 'tiger1', victimDef: 'nkl26' }), 'Kindling');
});

test('several kills with one drop count together, each with its own message', () => {
  const g = stage(), p = new Praise(() => 0), said: (string | undefined)[] = [];
  warm(p, g);
  for (let i = 0; i < 3; i++) {
    g.me.kills++;
    p.hit(report({ victimId: 50 + i, shellType: 'BOMB' }), 100);
    p.kill(kill({ victimId: 50 + i, killerDef: 'b29', weapon: 'AN-M64' }), g.s, true, false, 100);
  }
  for (let t = 100; t < 103; t += 1 / 60) { const c = p.tick(t); if (c) said.push(`${c.level} ${c.tags[0] ?? ''}`); }
  assert.deepEqual(said, ['1 ', '2 2 with one drop', '3 3 with one drop']);
});

test('points that arrive with a kill belong to its message, later ones do not', () => {
  const g = stage(), p = new Praise(() => 0);
  warm(p, g);
  const c = score(p, g, 100);
  assert.ok(p.earn(126, 100) && p.earn(35, 100.1));
  assert.equal(c.points, 161);
  assert.equal(p.earn(10, 101), false);
});

test('the way to the nuclear bomber is counted and ends with it', () => {
  const g = stage(), p = new Praise(() => 0);
  warm(p, g);
  let last = 0;
  for (let i = 1; i <= NUKE_KILLS; i++) last = score(p, g, i * 100).toNuke;
  assert.equal(last, NUKE_KILLS);
  assert.equal(score(p, g, 5000).toNuke, 0);
});

test('team kills by others, own losses and the nuclear blast say nothing', () => {
  const g = stage(), p = new Praise(() => 0);
  warm(p, g);
  p.kill(kill({ killerId: 4, killerName: 'Pike' }), g.s, false, false, 10);
  p.kill(kill({ cause: 'nuke', weapon: 'Atomic bomb' }), g.s, true, false, 10);
  assert.equal(p.tick(10), null);
  assert.equal(p.chain, 0);
});

test('a capture in the last minute is a clutch one', () => {
  const g = stage(), p = new Praise(() => 0);
  p.capture('B', 'Town square', 80, g.s, 5);
  assert.equal(p.tick(5)!.line, 'Site taken');
  g.s.world.clock = 12.4;
  p.capture('A', 'Mill', 80, g.s, 50);
  const c = p.tick(50)!;
  assert.equal(c.line, 'Clutch capture');
  assert.equal(c.how, 'Taken with 13 s left');
  assert.equal(p.chain, 0, 'captures do not open a chain');
});

test('the nuke warning swallows the notice that repeats it, and nothing else', () => {
  const g = stage(), fd = new Feeds(), bad = (text: string): SimEvent => ({ t: 'notice', to: 'local', text, tone: 'bad' });
  fd.onEvent({ t: 'nuke', stage: 'inbound', team: 'red', by: 'foe', vehicleId: 9, pos: null }, g.s);
  fd.onEvent(bad('Nuclear strike inbound'), g.s);
  assert.equal(fd.notices.length, 0);
  fd.tick(1);
  fd.onEvent(bad('Fuel low'), g.s);
  assert.deepEqual(fd.notices.map((n) => n.text), ['Fuel low']);
});

test('a hit is told by the armour it came through, and names keep their capitals', () => {
  const plate = (name: string, result: 'pen' | 'nopen', effectiveMm: number) => ({ name, result, effectiveMm, thicknessMm: 100, angleDeg: 10, penMm: 500 });
  const part = (name: string, kind: 'crew' | 'module') => ({ name, kind, before: 1, after: 0, killed: true });
  const plates = [plate('Upper glacis', 'pen', 400), plate('Turret rear', 'nopen', 90)] as HitReport['plates'];
  const parts = [part('Driver', 'crew'), part('AK 7-200 gearbox and steering', 'module'), part('Maybach HL 230 P30', 'module')] as HitReport['parts'];
  const through = hitDetail(report({ outcome: 'kill', plates, parts }));
  assert.match(through.plate, /^Upper glacis, 100 mm at/);
  assert.equal(through.parts, 'Driver knocked out, AK 7-200 gearbox and steering destroyed, Maybach HL 230 P30 destroyed');
  assert.match(hitDetail(report({ outcome: 'nopen', plates })).plate, /^Turret rear/);
  assert.match(hitDetail(report({ outcome: 'nopen', plates: plates.map((x) => ({ ...x, material: 'cast' as const })) })).plate, /^Turret rear, 100 mm cast at/);
});

test('text after drawing around the plates has its own font again', () => {
  const drawn: [string, string][] = [], saved: string[] = [], c = {
    font: '', save() { saved.push(this.font); }, restore() { this.font = saved.pop()!; }, fillText(s: string) { drawn.push([s, this.font]); },
    setTransform() {}, strokeText() {}, beginPath() {}, rect() {}, clip() {}, strokeRect() {}, fillRect() {},
  }, p = new Pen(c as unknown as CanvasRenderingContext2D);
  p.begin(1600, 900, 1);
  p.back(0, 0, 40, 40, 1);
  p.begin(1600, 900, 1);
  p.text('site', 0, 0, 13, '#fff');
  p.aroundPlates(-20, 0, 40, 40, () => { p.text('name', 0, 0, 40, '#fff'); });
  p.text('score', 0, 0, 40, '#fff');
  p.text('site', 0, 0, 13, '#fff');
  p.aroundPlates(5, 5, 9, 9, () => assert.fail('all of it is behind a plate'));
  assert.equal(drawn[2]![1], drawn[1]![1]);
  assert.equal(drawn[3]![1], drawn[0]![1]);
  assert.notEqual(drawn[2]![1], drawn[3]![1]);
});

test('a new battle starts with fresh panels, although its vehicles carry the old numbers', async () => {
  Object.assign(globalThis, { addEventListener: () => {}, location: { search: '' }, matchMedia: () => ({ matches: false }), document: { fonts: { load: async () => [] } }, Path2D: class { }, fetch: async () => ({ ok: true, blob: async () => null }), createImageBitmap: async () => ({ width: 256, height: 256 }) });
  const { HudOverlay } = await import('../../src/play/hud/index.ts');
  const c: Record<string, unknown> = { measureText: (s: string) => ({ width: s.length * 7 }) }, any = new Proxy(c, { get: (t, k) => t[k as string] ?? (() => {}), set: (t, k, v) => { t[k as string] = v; return true; } });
  const hud = new HudOverlay({ width: 1280, height: 720, getContext: () => any } as unknown as HTMLCanvasElement), bar = hud['bar'], pen = hud['pen'];
  const show = (id: 'kv2' | 'm1a2') => { const def = getDef(id), weapons = def.weapons.map((w) => ({ ammo: w.ammo.map((a) => a.count), loaded: 0, next: 0, reload: 0, reloadTotal: 0, magazine: 0 })); pen.begin(1280, 720, 1); bar['follow']({ id: 3, defId: id, activeWeapon: 0, weapons } as unknown as VehicleState, def, 0.1); };
  show('kv2');
  hud.clear();
  show('m1a2');
  assert.deepEqual(bar.full.map((x) => x.length), getDef('m1a2').weapons.map((w) => w.ammo.length));
});
