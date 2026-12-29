import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { PACKS } from '../../src/sound/radio/clips.ts';
import { Desk, type Said, type Speaker } from '../../src/sound/radio/desk.ts';
import { HQ, LINES, VOICES, crewVoice, mateVoice, type LineId } from '../../src/sound/radio/lines.ts';
import { Watch } from '../../src/sound/radio/watch.ts';
import { Rng } from '../../src/core/math.ts';
import { RADIO_MSGS } from '../../src/core/types/input.ts';
import type { SimEvent } from '../../src/core/types/events.ts';
import type { VehicleState, WorldState } from '../../src/core/types/state.ts';
import { getDef } from '../../src/content/index.ts';
import { BOT_NAMES, BotBrain, runHand } from '../../src/battle/bots/index.ts';
import { MatchSim, TICK } from '../../src/battle/match/index.ts';
import { RESTART_S } from '../../src/battle/match/consts.ts';
import { stakesFor } from '../../src/battle/match/size.ts';
import { createMap } from '../helpers/maps.ts';
import { planWeather } from '../../src/world/weather.ts';

const mate = (voice: Speaker['voice'] = 'drill', o: Partial<Speaker> = {}): Speaker => ({ part: 'mate', voice, far: 0.5, ...o });
const crew = (voice: Speaker['voice'] = 'drill'): Speaker => ({ part: 'crew', voice, far: 0 }), hq: Speaker = { part: 'hq', voice: HQ, far: 0.3 };
const desk = (n = 4, random: () => number = Math.random) => new Desk(() => Array.from({ length: n }, (_, i) => i), random);
function play(d: Desk, from: number, to: number, len = 1.5, each?: (t: number) => void): (Said & { at: number })[] {
  const out: (Said & { at: number })[] = [];
  for (let t = from; t < to; t += 0.05) {
    each?.(t);
    const s = d.next(t);
    if (s) { out.push({ ...s, at: t }); d.started(t + len); }
  }
  return out;
}
const names = (l: { line: LineId }[]) => l.map((x) => x.line);

test('of what happens at once only the most important is said, the rest is dropped and not queued', () => {
  const d = desk();
  for (const l of ['through', 'track', 'gunnerOut', 'fire'] as const) d.ask(l, crew(), 10);
  d.ask('attackA', mate(), 10);
  assert.deepEqual(names(play(d, 10, 60)), ['fire']);
});
test('one voice at a time, with a rest that is longer the less a line matters', () => {
  const gapTo = (next: LineId, by: Speaker): number => {
    const d = desk();
    d.ask('start', hq, 0);
    const said = play(d, 0, 90, 2, (t) => { if (t > 0.1) d.ask(next, by, t); });
    return said[1]!.at - said[0]!.at - 2;
  };
  const fire = gapTo('fire', crew()), took = gapTo('tookA', hq), order = gapTo('attackA', mate()), plane = gapTo('airOwn', hq);
  assert.ok(fire > 0 && fire < 0.6, `fire after ${fire}`);
  assert.ok(took > fire && order > took && plane > order, `${fire} ${took} ${order} ${plane}`);
  assert.ok(plane > 15, `${plane}`);
});
test('a missile cuts into small talk but not into something that matters as much', () => {
  const at = (first: LineId, by: Speaker): number => {
    const d = desk();
    d.ask(first, by, 0);
    return play(d, 0, 6, 3, (t) => { if (t > 0.5 && t < 0.6) d.ask('missile', crew(), t); }).find((s) => s.line === 'missile')?.at ?? Infinity;
  };
  assert.ok(at('attackA', mate()) < 0.7);
  assert.equal(at('nukeFoe', hq), Infinity);
});
test('news that comes too late is never said', () => {
  const d = desk();
  d.ask('victory', hq, 0);
  d.next(0);
  d.started(9);
  assert.equal(d.ask('kill', crew(), 2), false);
  assert.deepEqual(names(play(d, 9, 40)), []);
});
test('no version comes twice in a row and no line comes back within its time', () => {
  const d = desk(3), said = play(d, 0, 4000, 1.2, (t) => { d.ask('kill', crew(), t); });
  assert.ok(said.length > 100);
  for (let i = 1; i < said.length; i++) {
    assert.notEqual(said[i]!.version, said[i - 1]!.version);
    assert.ok(said[i].at - said[i - 1].at >= LINES.kill.gap - 0.06);
  }
});
test('the player hears himself at once, whoever is speaking, and every time; bots do not flood the radio', () => {
  const me = mate('east', { sent: 'self' }), d = desk();
  d.ask('nukeFoe', hq, 0);
  const own = play(d, 0, 8, 1, (t) => { for (const [i, at] of [0.4, 2, 3.5].entries()) if (t >= at && t < at + 0.05) d.ask(i ? 'yes' : 'attackD', me, t); }).filter((s) => s.speaker.sent);
  assert.deepEqual(names(own), ['attackD', 'yes', 'yes']);
  for (const [i, at] of [0.4, 2, 3.5].entries()) assert.ok(own[i].at - at < 0.11, `${at} came at ${own[i]!.at}`);
  const e = desk(), spam = play(e, 0, 60, 1, (t) => { e.ask(RADIO_MSGS[Math.floor(t * 20) % RADIO_MSGS.length]!, mate('east', { weight: -26 }), t); });
  assert.ok(spam.length <= 60 / 7, `${spam.length} lines a minute from one bot`);
});
test('what a team mate sends is heard within seconds, even after other lines', () => {
  const d = desk();
  d.ask('tookA', hq, 0);
  const said = play(d, 0, 12, 1, (t) => { if (t >= 0.5 && t < 0.55) d.ask('defendA', mate('drill', { sent: 'mate' }), t); if (t >= 4 && t < 4.05) d.ask('artillery', mate('drill', { sent: 'mate' }), t); });
  assert.deepEqual(names(said), ['tookA', 'defendA', 'artillery']);
  assert.ok(said[1]!.at < 2.7 && said[2]!.at < 5.3, said.map((s) => s.at).join());
});
test('without recordings nothing is asked for and nothing is said', () => {
  const d = desk(0);
  assert.equal(d.ask('fire', crew(), 0), false);
  assert.equal(d.next(0), null);
});

test('the two men are mixed: a name keeps his voice, a crew has both, the team radio is always the sergeant', () => {
  assert.deepEqual(['Kestrel', 'Bram', 'Ossian', 'Dagny'].map(mateVoice), ['east', 'drill', 'drill', 'drill']);
  const drill = BOT_NAMES.filter((n) => mateVoice(n) === 'drill').length / BOT_NAMES.length;
  assert.ok(drill > 0.35 && drill < 0.65, `${drill}`);
  for (const seed of [1, 2, 3, 4]) {
    const crewOf = (): string[] => [0, 1, 2, 3].map((seat) => crewVoice(seat, 'Ridge', seed));
    assert.equal(new Set(crewOf().slice(0, 2)).size, 2);
    assert.deepEqual(crewOf(), crewOf());
  }
  assert.equal(HQ, 'drill');
});
test('the word list of tools/voice holds every line of the game, each in at least three versions, and nothing else', () => {
  const text = readFileSync('tools/voice/lines.py', 'utf8').split('SETS =')[0], found = new Map([...text.matchAll(/^ {4}"(\w+)": (\[.*\]),$/gm)].map((m) => [m[1], (JSON.parse(m[2]) as string[])]));
  assert.deepEqual([...found.keys()].sort(), Object.keys(LINES).sort());
  for (const [k, v] of found) {
    assert.ok(new Set(v).size === v.length && v.length >= 3, `${k}: ${v.length}`);
    for (const t of v) assert.ok(t.length <= 21 && t.endsWith('!'), `not one short shout: ${t}`);
  }
  for (const m of RADIO_MSGS) assert.ok(LINES[m]);
});
test('every man on the radio has a recording of everything that falls to him, and the packs are whole', () => {
  const has = (id: keyof typeof PACKS, lines: readonly string[]) => {
    const pack = PACKS[id]!, bytes = readFileSync(`public/assets/audio/voice/${pack.file}`);
    assert.match(pack.file, new RegExp(`^${id}-[0-9a-f]{10}\\.ogg$`));
    assert.deepEqual(Object.keys(pack.lines).sort(), [...lines].sort());
    let at = 0;
    for (const [from, to] of Object.values(pack.lines).flat()) { assert.equal(from, at); assert.equal(bytes.toString('latin1', from, from + 4), 'OggS'); at = to; }
    assert.equal(at, bytes.length);
  };
  const crewLines = Object.keys(LINES).filter((l) => LINES[l as LineId].by), hqLines = Object.keys(LINES).filter((l) => !LINES[l as LineId].by && !(RADIO_MSGS as readonly string[]).includes(l));
  for (const v of VOICES) { has(`mate-${v}`, RADIO_MSGS); has(`crew-${v}`, crewLines); }
  has(`hq-${HQ}`, hqLines);
  assert.equal(Object.keys(PACKS).length, 5);
  for (const l of ['attackD', 'defendA', 'yes', 'no', 'cover'] as const) for (const v of VOICES) assert.ok(PACKS[`mate-${v}`]!.lines[l]!.length >= 6, `${v} ${l}`);
});

function tank(id: number, def: VehicleState['defId'], team: 'blue' | 'red', x = 0) {
  const d = getDef(def);
  return {
    id, defId: def, name: `P${id}`, playerId: `p${id}`, team, alive: true, pos: new Vector3(x, 0, 0), vel: new Vector3(), fire: 0, repair: { kind: 'none', left: 0, total: 0 },
    crew: d.crew.map(() => ({ hp: 10, max: 10 })), modules: d.modules.map((m) => ({ hp: m.hp, max: m.hp })), weapons: d.weapons.map((w) => ({ ammo: w.ammo.map((a) => a.count), reloadTotal: 7, loaded: 0 })),
  } as unknown as VehicleState;
}
function battle(own: VehicleState['defId'] = 'tiger1', others: VehicleState[] = []) {
  const me = tank(1, own, 'blue'), all = [me, ...others], asked: { line: LineId; by: Speaker }[] = [];
  const w = {
    phase: 'battle', weatherPlan: { seed: 7 }, stake: 1000, tickets: { blue: 1000, red: 1000 }, clock: 900, time: 0, winner: null, endReason: null, shells: new Map(), vehicles: new Map(all.map((v) => [v.id, v])),
    players: new Map(all.map((v) => [v.playerId, { id: v.playerId, name: v.name, team: v.team, bot: v !== me, vehicleId: v.id }])),
    zones: (['A', 'B', 'D'] as const).map((id) => ({ id, owner: null, control: 0, blueIn: 0, redIn: 0, x: 0, z: 0, radius: 50 })),
  } as unknown as WorldState;
  const watch = new Watch((line, by) => { asked.push({ line, by }); return true; });
  let now = 0;
  return {
    w, me, watch, asked,
    send: (e: SimEvent): boolean => watch.onEvent(e, w, 'p1', now),
    pass(sec = 0.1): LineId[] { asked.length = 0; for (const end = now + sec; now < end;) { now += 0.05; watch.update(w, 'p1', now); } return names(asked); },
    take: (): LineId[] => names(asked.splice(0)),
  };
}
const phase = (p: WorldState['phase'], winner: 'blue' | 'red' | null = null): SimEvent => ({ t: 'phase', phase: p, winner });

test('the crew reports what breaks, once, and the right one speaks', () => {
  const b = battle(), d = getDef('tiger1'), part = (t: string) => b.me.modules[d.modules.findIndex((m) => m.type === t)], seat = (r: string) => b.me.crew[d.crew.findIndex((c) => c.role === r)];
  b.pass();
  part('track_l').hp = 0;
  assert.deepEqual(b.pass(), ['track']);
  assert.deepEqual(b.pass(), []);
  part('barrel').hp = 0;
  assert.deepEqual(b.pass(), ['barrel']);
  seat('gunner').hp = 0;
  assert.deepEqual(b.pass(), ['gunnerOut']);
  assert.deepEqual(b.asked[0].by, { part: 'crew', voice: crewVoice(d.crew.findIndex((c) => c.role === 'commander'), 'P1', 7), far: 0 });
  b.me.fire = 0.1;
  assert.deepEqual(b.pass(), ['fire']);
  b.me.fire = 0;
  b.me.repair.kind = 'repair';
  assert.deepEqual(b.pass(), []);
  part('track_l').hp = 50;
  b.me.repair.kind = 'none';
  assert.deepEqual(b.pass(), ['repaired']);
  b.me.weapons[0].ammo[0] = 0;
  assert.deepEqual(b.pass().map((l) => l.slice(0, 3)), ['out']);
});
test('towed, hit, through and a kill of our own', () => {
  const mateTank = tank(2, 'panther_g', 'blue', 20), b = battle('tiger1', [mateTank, tank(3, 't34_85', 'red', 400)]);
  b.pass();
  (mateTank as { tow?: unknown }).tow = { otherId: 1 };
  assert.deepEqual(b.pass(), ['towed']);
  const hit = (outcome: string, o: object = {}) => ({ t: 'hit', report: { shooterId: 3, victimId: 1, outcome, shellType: 'AP', parts: [], ...o } }) as unknown as SimEvent;
  b.take();
  for (const [o, x] of [['ricochet', {}], ['nopen', {}], ['pen', {}], ['nopen', { shellType: 'MG' }], ['pen', { victimId: 2 }], ['nopen', { spawnProtected: true }]] as const) b.send(hit(o, x));
  assert.deepEqual(b.take(), ['held', 'held', 'through']);
  const kill = (killerId: number, victimTeam: string) => ({ t: 'kill', killerId, victimTeam, victimId: 3 }) as unknown as SimEvent;
  b.send(kill(1, 'red'));
  b.send(kill(2, 'red'));
  b.send(kill(1, 'blue'));
  assert.deepEqual(b.take(), ['kill']);
});
test('a missile is called out only when it comes for this tank', () => {
  const b = battle('m1a2');
  const shell = (id: number, z: number, x: number, vz: number, team = 'red') => b.w.shells.set(id, { id, team, pos: new Vector3(x, 0, z), vel: new Vector3(0, 0, vz), targetId: null, def: { guidance: { kind: 'saclos' } } } as never);
  b.pass();
  shell(1, 900, 0, 200);
  shell(2, 900, 60, -200);
  shell(3, 900, 0, -200, 'blue');
  assert.deepEqual(b.pass(), []);
  shell(4, 900, 3, -200);
  assert.deepEqual(b.pass(), ['missile']);
});
test('sites: ours, lost once, and a warning while the enemy stands in ours alone', () => {
  const b = battle(), z = b.w.zones[2]!, zone = (team: 'blue' | 'red', state: 'captured' | 'neutralized'): SimEvent => ({ t: 'zone', zone: 'D', team, by: [], state });
  b.send(phase('battle'));
  assert.deepEqual(b.take(), ['start']);
  b.send(zone('blue', 'captured'));
  z.owner = 'blue'; z.control = 1;
  assert.deepEqual(b.take(), ['tookD']);
  z.redIn = 1; z.control = 0.8;
  assert.ok(b.pass().every((l) => l === 'underD') && b.asked.length);
  z.blueIn = 1;
  assert.deepEqual(b.pass(), []);
  z.owner = null; z.control = 0;
  b.send(zone('red', 'neutralized'));
  b.send(zone('red', 'captured'));
  assert.deepEqual(b.take(), ['lostD']);
});
test('how the battle stands is told once per turn of fortune, and the last tickets once', () => {
  const b = battle();
  b.send(phase('battle'));
  b.take();
  b.w.tickets = { blue: 900, red: 700 };
  assert.deepEqual(b.pass(60), []);
  assert.deepEqual(b.pass(60), ['winning']);
  b.w.tickets = { blue: 500, red: 700 };
  assert.deepEqual(b.pass(60), ['losing']);
  b.w.tickets = { blue: 140, red: 700 };
  assert.deepEqual(b.pass(60), ['fewOurs']);
});
test('planes: a friend once, an enemy when he is near, neither of them twice', () => {
  const friend = tank(2, 'p51d', 'blue', 4000), foe = tank(3, 'bf109k', 'red', 6000), b = battle('tiger1', [friend, foe]);
  assert.deepEqual(b.pass(), ['airOwn']);
  foe.pos.set(2000, 500, 0);
  assert.deepEqual(b.pass(), ['airFoe']);
  assert.deepEqual(b.pass(5), []);
});
test('nothing is said from the falling bomb to the end of the nuke view; then comes the verdict', () => {
  const b = battle('tiger1', [tank(2, 'panther_g', 'blue')]), nuke = (stage: 'inbound' | 'released' | 'stopped' | 'detonated'): SimEvent => ({ t: 'nuke', stage, team: 'red', by: 'X', vehicleId: 9, pos: [0, 0, 0] });
  b.pass();
  b.send(nuke('inbound'));
  assert.deepEqual(b.take(), ['nukeFoe']);
  b.send(nuke('released'));
  b.me.fire = 1;
  b.send({ t: 'radio', msg: 'yes', team: 'blue', by: 'P2' });
  b.send(nuke('detonated'));
  b.w.endReason = 'nuke'; b.w.clock = RESTART_S + 14; b.w.phase = 'ended';
  b.send(phase('ended', 'red'));
  assert.deepEqual([...b.take(), ...b.pass(10)], []);
  b.w.clock = RESTART_S - 0.1;
  assert.deepEqual(b.pass(), ['defeat']);
  assert.deepEqual(b.pass(10), []);
});
test('stopping a falling nuke un-mutes the radio', () => {
  const b = battle('tiger1', [tank(2, 'panther_g', 'blue')]), nuke = (stage: 'released' | 'stopped'): SimEvent => ({ t: 'nuke', stage, team: 'red', by: 'X', vehicleId: 9, pos: [0, 0, 0] });
  b.pass();
  b.send(nuke('released'));
  assert.equal(b.send({ t: 'radio', msg: 'yes', team: 'blue', by: 'P2' }), false);
  b.send(nuke('stopped'));
  assert.equal(b.send({ t: 'radio', msg: 'yes', team: 'blue', by: 'P2' }), true);
});
test('messages are for the own team only, bots count for less, and the choice in the settings holds', () => {
  const b = battle('tiger1', [tank(2, 'panther_g', 'blue', 2600), tank(3, 't34_85', 'red')]), radio = (by: string, team: 'blue' | 'red') => b.send({ t: 'radio', msg: 'attackB', team, by });
  assert.ok(radio('P2', 'blue') && radio('P1', 'blue') && !radio('P3', 'red'));
  const [bot, self] = b.asked.map((a) => a.by);
  assert.ok(bot.weight! < 0 && bot.far === 1 && bot.voice === mateVoice('P2'));
  assert.ok(self.sent === 'self' && self.far === 0);
  b.take();
  b.pass();
  b.watch.mode = 'team';
  b.me.fire = 1;
  assert.ok(radio('P2', 'blue'));
  b.take();
  assert.deepEqual(b.pass(), []);
  b.watch.mode = 'off';
  assert.equal(radio('P2', 'blue'), false);
});
test('bots name the site: the one they hold is to be defended, any other attacked', async () => {
  const seed = 7, map = await createMap('valley'), sim = new MatchSim({ era: 'ww2', map, weather: planWeather(map.climate, seed), seed, stakes: stakesFor(map.id, 4, 4) }), rng = new Rng(seed), taste = new Rng(8);
  const hands = Array.from({ length: 8 }, (_, i) => { sim.addPlayer(`bot${i}`, BOT_NAMES[i], true, i % 2 ? 'red' : 'blue'); return { brain: new BotBrain(`bot${i}`, 'regular', i), spawnAt: 0.3 + i * 0.1 }; });
  const calls: string[] = [];
  for (let n = 0; sim.world.time < 900 && !['attack', 'defend'].every((o) => calls.some((c) => c.startsWith(o))); n++) {
    sim.world.zones.forEach((z, i) => { z.owner = sim.world.time % 60 < 30 ? 'blue' : i === Math.floor(sim.world.time / 60) % 3 ? null : 'red'; z.control = z.owner === 'blue' ? 1 : z.owner ? -1 : 0; });
    const owners = new Map(sim.world.zones.map((z) => [z.id, z.owner]));
    hands.forEach((h, i) => runHand(sim, h, n + i, rng, taste));
    sim.step(TICK);
    for (const e of sim.drainEvents()) if (e.t === 'radio') {
      const [, order, site] = /^(attack|defend)([ABD])$/.exec(e.msg)!;
      assert.equal(order, owners.get(site as 'A') === e.team ? 'defend' : 'attack', `${e.team}: ${e.msg} at ${sim.world.time.toFixed(0)} s`);
      calls.push(e.msg);
    }
  }
  for (const o of ['attack', 'defend']) assert.ok(calls.some((c) => c.startsWith(o)), calls.join());
});
