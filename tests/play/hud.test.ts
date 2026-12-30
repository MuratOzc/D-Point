import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameSession } from '../../src/battle/session.ts';
import type { HitReport } from '../../src/core/types/hits.ts';
import type { PlayerState, VehicleState } from '../../src/core/types/state.ts';
import type { SimEvent } from '../../src/core/types/events.ts';
import { NUKE_KILLS, getDef } from '../../src/content/index.ts';
import { Feeds } from '../../src/play/hud/feeds.ts';
import { Pen } from '../../src/play/hud/pen.ts';
import { CHAIN_S, Praise } from '../../src/play/hud/praise.ts';
import { troubles } from '../../src/play/hud/status.ts';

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
function score(p: Praise, g: Stage, now: number, e: Partial<Kill> = {}) {
  g.me.kills++;
  p.kill(kill(e), g.s, true, false, now);
  const c = p.tick(now);
  assert.ok(c, 'the message goes up at once');
  return c;
}

test('a chain grows inside its window and starts over after it', () => {
  const g = stage(), p = new Praise();
  assert.equal(score(p, g, 10).level, 1);
  assert.equal(score(p, g, 10 + CHAIN_S - 1).level, 2);
  assert.equal(score(p, g, 10 + 2 * CHAIN_S - 3).level, 3);
  assert.equal(score(p, g, 60 + 2 * CHAIN_S).level, 1);
});

test('every kill has its line: the first of all, revenge, a chain, and no line twice before all were used', () => {
  const at = (before: (p: Praise, g: Stage) => void, e: Partial<Kill> = {}, r?: Partial<HitReport>) => {
    const g = stage(), p = new Praise(() => 0);
    g.other.kills = 1;
    p.kill(kill({ killerId: 9, killerName: 'foe', killerTeam: 'red', victimTeam: 'blue' }), g.s, false, false, 0);
    before(p, g);
    if (r) p.hit(report(r), 100);
    return score(p, g, 100, e).line;
  }, usual = () => {};
  assert.equal(score(new Praise(), stage(), 5).line, 'First blood');
  assert.equal(at(usual), 'Get rekt');
  assert.equal(at((p) => p.died('Kestrel')), 'Payback');
  assert.equal(at(usual, { cause: 'ammo' }), 'Turret toss');
  assert.equal(at(usual, { cause: 'ammo' }, { distM: 1640 }), 'Long-distance call');
  assert.equal(at(usual, { killerDef: 'm1a2', victimDef: 't90m' }, { distM: 1640 }), 'Get rekt', 'modern guns have to reach further');
  assert.equal(at(usual, { victimDef: 'p51d', cause: 'breakup' }), 'No-fly zone');
  assert.equal(at(usual, { weapon: 'Ramming' }), 'Road rage');
  assert.equal(at(usual, { killerDef: 'm18', victimDef: 'tiger1' }), 'David 1, Goliath 0');
  assert.equal(at(usual, { killerDef: 'nkl26s', victimDef: 'il2m' }), 'Beaten by plywood');
  assert.equal(at((_, g) => { g.me.vehicleId = 7; }), 'Last laugh');
  assert.equal(at((p, g) => { score(p, g, 95); }), 'Double kill');
  const g = stage(), p = new Praise(() => 0.99), seen = new Set<string>();
  for (let i = 0; i < 15; i++) seen.add(score(p, g, 100 + i * 40).line);
  assert.equal(seen.size, 15);
});

test('several kills with one drop count together, each with its own message', () => {
  const g = stage(), p = new Praise(), said: string[] = [];
  for (let i = 0; i < 3; i++) {
    g.me.kills++;
    p.kill(kill({ victimId: 50 + i, killerDef: 'b29', weapon: 'AN-M64' }), g.s, true, false, 100);
  }
  for (let t = 100; t < 103; t += 1 / 60) { const c = p.tick(t); if (c) said.push(`${c.level} ${c.vehicle}`); }
  assert.deepEqual(said, ['1 T-34-85', '2 T-34-85', '3 T-34-85']);
});

test('points that arrive with a kill belong to its message, later ones do not', () => {
  const g = stage(), p = new Praise();
  const c = score(p, g, 100);
  assert.ok(p.earn(126, 100) && p.earn(35, 100.1));
  assert.equal(c.points, 161);
  assert.equal(p.earn(10, 101), false);
});

test('the way to the nuclear bomber is counted and ends with it', () => {
  const g = stage(), p = new Praise();
  let last = 0;
  for (let i = 1; i <= NUKE_KILLS; i++) last = score(p, g, i * 100).toNuke;
  assert.equal(last, NUKE_KILLS);
  assert.equal(score(p, g, 5000).toNuke, 0);
});

test('team kills by others, own losses and the nuclear blast say nothing', () => {
  const g = stage(), p = new Praise();
  p.kill(kill({ killerId: 4, killerName: 'Pike' }), g.s, false, false, 10);
  p.kill(kill({ cause: 'nuke', weapon: 'Atomic bomb' }), g.s, true, false, 10);
  assert.equal(p.tick(10), null);
  assert.equal(p.chain, 0);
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

test('stopping a falling nuke clears the banner and announces who stopped it', () => {
  const g = stage(), fd = new Feeds();
  fd.onEvent({ t: 'nuke', stage: 'released', team: 'red', by: 'foe', vehicleId: 9, pos: [0, 500, 0] }, g.s);
  assert.equal(fd.nuke?.stage, 'released');
  fd.onEvent({ t: 'nuke', stage: 'stopped', team: 'red', by: 'Ace', vehicleId: 1, pos: [0, 400, 0] }, g.s);
  assert.equal(fd.nuke, null);
  assert.deepEqual(fd.notices.map((n) => [n.text, n.tone]), [['Ace stopped the nuclear bomb', 'good']]);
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
  const show = (id: 'kv2' | 'm1a2') => { const def = getDef(id), weapons = def.weapons.map((w) => ({ ammo: w.ammo.map((a) => a.count), loaded: 0, next: 0, reload: 0, reloadTotal: 0, magazine: 0 })); pen.begin(1280, 720, 1); bar['follow']({ id: 3, defId: id, activeWeapon: 0, weapons } as unknown as VehicleState); };
  show('kv2');
  hud.clear();
  show('m1a2');
  assert.deepEqual(bar.full.map((x) => x.length), getDef('m1a2').weapons.map((w) => w.ammo.length));
});

test('the points of a shot go to that shot, points for anything else to the notes', () => {
  const g = stage(), fd = new Feeds(), me = g.s.world.players.get('local')!, pay = (label: string): SimEvent => ({ t: 'reward', to: 'local', label, sp: 30, score: 40 });
  fd.onEvent({ t: 'hit', report: { id: 5, shooterId: me.vehicleId, victimId: 99, outcome: 'pen', parts: [] } as unknown as HitReport }, g.s);
  fd.onEvent(pay('Hit'), g.s);
  fd.onEvent(pay('Target scouted'), g.s);
  assert.deepEqual([[...fd.paid], fd.rewards.map((r) => r.label)], [[[5, 30]], ['Target scouted']]);
  fd.tick(1);
  fd.onEvent(pay('Hit'), g.s);
  assert.deepEqual(fd.rewards.map((r) => r.label), ['Hit', 'Target scouted'], 'a hit of a vehicle already left is still told');
});

test('the status names broken parts first and then damaged ones that slow a tank down', () => {
  const def = getDef('tiger1'), modules = def.modules.map((m) => ({ hp: m.hp, max: m.hp }));
  const hit = (type: string, share: number) => { def.modules.forEach((m, i) => { if (m.type === type) modules[i]!.hp = modules[i]!.max * share; }); };
  hit('engine', 0.7);
  assert.deepEqual(troubles({ modules }, def), []);
  hit('engine', 0.5);
  hit('transmission', 0.3);
  assert.deepEqual(new Set(troubles({ modules }, def)), new Set(['Engine damaged', 'Transmission damaged']));
  hit('track_l', 0);
  assert.equal(troubles({ modules }, def)[0], 'Left track broken');
  hit('engine', 0);
  assert.ok(troubles({ modules }, def).includes('Engine dead'));
  assert.ok(!troubles({ modules }, def).includes('Engine damaged'));
  hit('radiator', 0.2);
  assert.equal(troubles({ modules }, def).filter((t) => t === 'Radiator damaged').length, 1, 'two radiators share one line');
});

test('chat persists across warmup into battle, survives radio spam, deduplicates on reconnect, and resets on a new match', () => {
  const g = stage(), fd = new Feeds();
  let ticks = 0;
  const off = fd.onChat(() => { ticks++; });
  fd.chatAll = true;
  g.s.world.time = 12;
  fd.onEvent({ t: 'chat', text: 'hello everyone', by: 'Alpha', team: 'red', teamOnly: false }, g.s);
  fd.onEvent({ t: 'chat', text: 'team plan', by: 'local', team: 'blue', teamOnly: true }, g.s);
  fd.onEvent({ t: 'chat', text: 'enemy secret', by: 'foe', team: 'red', teamOnly: true }, g.s);
  assert.deepEqual(fd.chat.map((c) => [c.who, c.text, c.all]), [['Alpha', 'hello everyone', true], ['local', 'team plan', false]]);

  // Warmup -> battle keeps chat history and channel choice.
  fd.onEvent({ t: 'phase', phase: 'battle', winner: null }, g.s);
  assert.equal(fd.chat.length, 2);
  assert.equal(fd.chatAll, true);

  // Heavy radio chatter never evicts human chat.
  for (let i = 0; i < 130; i++) {
    g.s.world.time = 20 + i;
    fd.onEvent({ t: 'radio', msg: 'attackA', team: 'blue', by: `Bot${i}` }, g.s);
  }
  assert.equal(fd.chat.length, 120);
  assert.ok(fd.chat.some((c) => !c.radio && c.text === 'hello everyone'));
  assert.ok(fd.chat.some((c) => !c.radio && c.text === 'team plan'));

  // Reconnect sync deduplicates existing chat and adds missed messages.
  g.s.world.time = 160;
  fd.onEvent({ t: 'chatSync', list: [
    { time: 12, by: 'Alpha', team: 'red', text: 'hello everyone', teamOnly: false },
    { time: 12, by: 'local', team: 'blue', text: 'team plan', teamOnly: true },
    { time: 12, by: 'foe', team: 'red', text: 'enemy secret', teamOnly: true },
    { time: 155, by: 'Bravo', team: 'red', text: 'missed while offline', teamOnly: false },
  ] }, g.s);
  const human = fd.chat.filter((c) => !c.radio);
  assert.deepEqual(human.map((c) => [c.who, c.text, c.all]), [
    ['Alpha', 'hello everyone', true],
    ['local', 'team plan', false],
    ['Bravo', 'missed while offline', true],
  ]);

  // New match (warmup) clears history and channel choice.
  fd.onEvent({ t: 'phase', phase: 'warmup', winner: null }, g.s);
  assert.equal(fd.chat.length, 0);
  assert.equal(fd.chatAll, false);
  assert.ok(ticks > 0);
  off();
});
