import assert from 'node:assert/strict';
import { appendFile, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { get as httpGet } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import type { VehicleId } from '../../src/core/types/ids.ts';
import { fielded, getDef, roster } from '../../src/content/index.ts';
import { DATA_HASH, PROTOCOL, type ServerMsg } from '../../src/net/protocol.ts';
import { startServer, type RunningServer, type ServerOptions } from '../../server/index.ts';
import type { Digest } from '../../server/stats/digest.ts';
import { Archive } from '../../server/stats/digest.ts';
import { balanceOf } from '../../server/stats/balance.ts';
import { Duels } from '../../server/stats/duels.ts';
import { Door } from '../../server/stats/door.ts';
import { Ledger } from '../../server/stats/ledger.ts';
import type { Fighter, Happening, Line } from '../../server/stats/lines.ts';
import { Shelf } from '../../server/stats/reader.ts';
import { speedOf, type Speed } from '../../server/stats/speed.ts';
import { cleanReport, type Report } from '../../src/net/report.ts';
import { duel, field } from '../helpers/match-range.ts';
import { printOf } from '../helpers/maps.ts';
import { sleep, until } from '../helpers/netkit.ts';

const made: string[] = [];
const folder = async () => { const f = await mkdtemp(join(tmpdir(), 'dpoint-stats-')); made.push(f); return f; };
const running: RunningServer[] = [];
after(async () => { for (const s of running) await s.close(); for (const f of made) await rm(f, { recursive: true, force: true }); });

const at = (s: string): number => Date.parse(s);
const line = (time: string, h: Happening, run = 'r1') => JSON.stringify({ at: new Date(time).toISOString(), run, ...h } as Line);
const archive = (...lines: string[]) => { const a = new Archive(); for (const l of lines) a.take(l); return a; };
const ask = (now: string, more = {}): Parameters<Archive['sum']>[0] => ({ from: 0, now: at(now), zone: 'UTC', run: 'r1', people: 50, visits: 50, battles: 50, log: 50, ...more });
const man = (who: string, more: Partial<Fighter> = {}): Fighter => ({ who, name: who, team: 'blue', used: { tiger1: 60 }, score: 100, kills: 1, deaths: 0, assists: 0, captures: 0, ...more });
const battle = (n: number, from: string, more: Partial<Extract<Happening, { what: 'battle' }>> = {}): Happening => ({ what: 'battle', battle: n, from, lobby: 'Steel Front', private: false, map: 'valley', era: 'ww2', secs: 600, end: 'tickets', winner: 'blue', bots: 18, people: [man('ann')], ...more });

describe('the file', () => {
  test('one file a month, one line each, and a torn last line spoils nothing', async () => {
    const f = await folder(), name = 'stats-2026-12.jsonl';
    await writeFile(join(f, name), `${line('2026-12-01T10:00Z', { what: 'start', node: 'v22' }, 'r0')}\n{"at":"2026-12-01T10:0`);
    const l = new Ledger(f);
    l.write(JSON.parse(line('2026-12-31T23:59:59Z', { what: 'start', node: 'v22' })) as Line);
    l.write(JSON.parse(line('2027-01-01T00:00:01Z', { what: 'stop' })) as Line);
    await l.flush();
    assert.deepEqual((await readdir(f)).sort(), [name, 'stats-2027-01.jsonl']);
    assert.equal((await readFile(join(f, name), 'utf8')).split('\n').length, 4);
    const s = new Shelf(f);
    await s.refresh();
    assert.equal(s.archive.broken, 1);
    assert.deepEqual(s.archive.sum(ask('2027-01-02')).log.rows.map((r) => r.kind), ['stop', 'start', 'lost', 'start']);
  });
  test('a line that is still being written is read when it is whole', async () => {
    const f = await folder(), p = join(f, 'stats-2026-12.jsonl'), whole = line('2026-12-01T10:00Z', { what: 'came', visit: 1, who: 'ann', name: 'Ann' }), s = new Shelf(f);
    await writeFile(p, whole.slice(0, 30));
    await s.refresh();
    assert.equal(s.archive.sum(ask('2026-12-01T10:05Z')).totals.visits, 0);
    await appendFile(p, `${whole.slice(30)}\n`);
    await s.refresh();
    assert.equal(s.archive.sum(ask('2026-12-01T10:05Z')).totals.visits, 1);
    assert.equal(s.archive.broken, 0);
  });
  test('a folder that cannot be used is named, keeps the lines and is tried again', async () => {
    const f = await folder(), blocked = join(f, 'data');
    await writeFile(blocked, 'a file stands where the folder should be');
    const l = new Ledger(blocked), said: string[] = [];
    l.onProblem = (c) => said.push(c);
    l.write(JSON.parse(line('2026-12-01T10:00Z', { what: 'stop' })) as Line);
    await l.flush();
    await l.flush();
    assert.equal(said.length, 1);
    assert.ok(l.problem);
    await rm(blocked);
    await l.flush();
    assert.equal(l.problem, null);
    assert.match(await readFile(join(blocked, 'stats-2026-12.jsonl'), 'utf8'), /"stop"/);
  });
  test('a full file takes no more, the next month does', async () => {
    const f = await folder(), l = new Ledger(f, 200);
    for (let i = 0; i < 5; i++) { l.write(JSON.parse(line('2026-12-01T10:00Z', { what: 'error', text: 'x'.repeat(90), times: 1 })) as Line); await l.flush(); }
    assert.equal(l.problem, 'FULL');
    assert.ok((await readFile(join(f, 'stats-2026-12.jsonl'))).length < 400);
    l.write(JSON.parse(line('2027-01-01T10:00Z', { what: 'stop' })) as Line);
    await l.flush();
    assert.equal(l.problem, null);
  });
});

describe('the sums', () => {
  const came = (time: string, visit: number, who: string, run = 'r1', name = who) => line(time, { what: 'came', visit, who, name }, run), left = (time: string, visit: number) => line(time, { what: 'left', visit });
  test('minutes on skis and on wheels add up to one favourite, online and alone', () => {
    const alone = (n: number, map: 'snow' | 'valley', vehicle: VehicleId, secs: number) => line('2026-12-01T11:00Z', { what: 'solo', battle: `solo${n}`, who: 'bob', name: 'bob', map, vehicle, secs, end: 'won', kills: 1, deaths: 0 });
    const d = archive(
      line('2026-12-01T10:10Z', battle(1, '2026-12-01T10:00Z', { people: [man('ann', { used: { tiger1: 100 } })] })), line('2026-12-01T10:20Z', battle(2, '2026-12-01T10:11Z', { people: [man('ann', { used: { nkl42: 60 } })] })), line('2026-12-01T10:30Z', battle(3, '2026-12-01T10:21Z', { map: 'snow', people: [man('ann', { used: { nkl42s: 60 } })] })),
      alone(1, 'valley', 'tiger1', 100), alone(2, 'valley', 'nkl26', 60), alone(3, 'snow', 'nkl26s', 60),
    ).sum(ask('2026-12-01T20:00Z'));
    assert.deepEqual(d.people.rows.map((p) => [p.name, p.vehicle]).sort(), [['ann', 'NKL-26-42'], ['bob', 'NKL-26']]);
  });
  test('a reload is no second visit, two windows are one person, and a name is not a person', () => {
    const d = archive(
      came('2026-12-01T10:00Z', 1, 'ann'), came('2026-12-01T10:01Z', 2, 'ann'), left('2026-12-01T10:20Z', 1), left('2026-12-01T10:30Z', 2), came('2026-12-01T10:35Z', 3, 'ann'), left('2026-12-01T10:50Z', 3),
      came('2026-12-01T12:00Z', 4, 'ann'), left('2026-12-01T12:10Z', 4), came('2026-12-01T10:40Z', 5, 'bob', 'r1', 'ann'), left('2026-12-01T10:45Z', 5),
    ).sum(ask('2026-12-01T20:00Z'));
    assert.deepEqual([d.totals.people, d.totals.visits, d.totals.most?.n], [2, 3, 2]);
    assert.equal(d.totals.longest?.ms, 50 * 60_000);
    assert.equal(d.totals.usualMs, 10 * 60_000);
    assert.equal(d.people.rows.find((p) => p.visits === 2)?.ms, 60 * 60_000);
  });
  test('visits of a server that died end with its last sign of life, those of the living one go on', () => {
    const d = archive(came('2026-12-01T10:00Z', 1, 'ann', 'r0'), line('2026-12-01T10:07Z', { what: 'alive', online: 1 }, 'r0'), line('2026-12-01T11:00Z', { what: 'start', node: 'v22' }), came('2026-12-01T11:00Z', 1, 'bob')).sum(ask('2026-12-01T11:30Z'));
    assert.deepEqual(d.visits.rows.map((v) => [v.name, v.ms / 60_000, v.here]), [['bob', 30, true], ['ann', 7, false]]);
    assert.deepEqual(d.log.rows.map((l) => l.kind), ['start', 'lost']);
  });
  test('the last line of a battle counts, wins go to the side that won', () => {
    const from = '2026-12-01T10:00:00.000Z', d = archive(
      line('2026-12-01T10:05Z', battle(1, from, { end: 'open', winner: null })),
      line('2026-12-01T10:10Z', battle(1, from, { people: [man('ann', { kills: 5, score: 900 }), man('bob', { team: 'red', kills: 2, deaths: 3, score: 300, used: { t34_85: 90, tiger1: 20 } })] })),
      line('2026-12-01T11:00Z', { what: 'solo', battle: 'solosolo', who: 'ann', name: 'ann', map: 'coast', vehicle: 'panther_a' as never, secs: 0, end: 'open', kills: 0, deaths: 0 }),
      line('2026-12-01T11:20Z', { what: 'solo', battle: 'solosolo', who: 'ann', name: 'ann', map: 'coast', vehicle: 'tiger1', secs: 1100, end: 'won', kills: 3, deaths: 1 }),
    ).sum(ask('2026-12-01T20:00Z')), [solo, online] = d.battles.rows, ann = d.people.rows.find((p) => p.name === 'ann')!, bob = d.people.rows.find((p) => p.name === 'bob')!;
    assert.deepEqual([d.totals.online, d.totals.solo, d.battles.total], [1, 1, 2]);
    assert.deepEqual([online.best, online.end, online.winner, online.people.map((p) => p.name)], ['ann', 'tickets', 'blue', ['ann', 'bob']]);
    assert.deepEqual([solo.end, solo.lobby, solo.from], ['won', null, at('2026-12-01T11:00Z')]);
    assert.deepEqual([ann.wins, ann.kills, ann.online, ann.solo], [1, 5, 1, 1]);
    assert.deepEqual([bob.wins, bob.deaths, bob.vehicle], [0, 3, 'T-34-85']);
  });
  test('days and hours are those of the reader, also when the clocks change', () => {
    const lines = [came('2026-10-24T22:30Z', 1, 'ann'), left('2026-10-24T22:40Z', 1), came('2026-10-25T21:30Z', 2, 'bob'), left('2026-10-25T21:40Z', 2)];
    const berlin = archive(...lines).sum(ask('2026-10-26T10:00Z', { zone: 'Europe/Berlin' })), utc = archive(...lines).sum(ask('2026-10-26T10:00Z'));
    assert.deepEqual(berlin.days.map((d) => [d.day, d.people]), [['2026-10-25', 2], ['2026-10-26', 0]]);
    assert.deepEqual([berlin.hours[0].people, berlin.hours[22].people], [1, 1]);
    assert.deepEqual(utc.days.map((d) => d.people), [1, 1, 0]);
    assert.deepEqual([utc.hours[22].people, utc.hours[21].people], [1, 1]);
  });
  test('a period shows its own numbers, and who came for the first time', () => {
    const a = archive(came('2026-11-01T10:00Z', 1, 'ann'), left('2026-11-01T11:00Z', 1), came('2026-12-01T10:00Z', 2, 'ann'), left('2026-12-01T10:10Z', 2), came('2026-12-01T10:00Z', 3, 'bob'), left('2026-12-01T10:10Z', 3)), d = a.sum(ask('2026-12-01T20:00Z', { from: at('2026-12-01T00:00Z') }));
    assert.deepEqual([d.totals.people, d.totals.fresh, d.totals.visits], [2, 1, 2]);
    assert.equal(d.people.rows.find((p) => p.name === 'ann')!.first, at('2026-11-01T10:00Z'));
    assert.equal(a.sum(ask('2026-12-01T20:00Z', { visits: 1 })).visits.rows.length, 1);
    assert.equal(a.sum(ask('2028-12-01T20:00Z')).unit, 'month');
  });
  test('the week shows how many people play at the same time, in the time of the reader', () => {
    const d = archive(came('2026-12-07T10:00Z', 1, 'ann'), came('2026-12-07T10:30Z', 2, 'bob'), left('2026-12-07T11:00Z', 1), left('2026-12-07T11:00Z', 2)), week = (more = {}) => d.sum(ask('2026-12-15T00:00Z', { from: at('2026-12-07T00:00Z'), ...more })).week;
    assert.equal(week()[0]![10], 0.75, 'two Mondays');
    assert.equal(week({ zone: 'Asia/Kolkata' })[0]![15], 0.25);
    assert.equal(week({ zone: 'Asia/Kolkata' })[0]![16], 0.5);
    assert.equal(week().flat().filter(Boolean).length, 1);
    assert.equal(week({ now: at('2026-12-07T12:00Z') })[6]![0], null);
  });
  test('the table is safe to open in a spreadsheet', () => {
    const csv = archive(came('2026-12-01T10:00Z', 1, 'ann', 'r1', '=HYPERLINK("x")'), left('2026-12-01T10:10Z', 1), line('2026-12-01T10:10Z', battle(1, '2026-12-01T10:00:00.000Z', { lobby: 'a;b' }))).csv(ask('2026-12-01T20:00Z', { zone: 'Europe/Istanbul' }), ';');
    assert.match(csv, /^\ufefftime;what;name;/);
    assert.match(csv, /2026-12-01 13:00:00;visit;"'=HYPERLINK\(""x""\)";ann;600;/);
    assert.match(csv, /;"a;b";18;blue;tickets;won;/);
    assert.equal(new Set(csv.trim().split('\r\n').map((l) => l.replace(/"[^"]*("")*[^"]*"/g, '').split(';').length)).size <= 2, true);
  });
  test('nonsense in the files is counted, not fatal', () => {
    const a = archive('null', '[]', '{}', 'x', '\0\0\0', '{"at":"2026-12-01T10:00Z","run":"r1","what":"battle"}', '{"at":"2026-12-01T10:00Z","run":"r1","what":"nothing we know"}', '');
    assert.equal(a.broken, 7);
    assert.equal(a.sum(ask('2026-12-01T20:00Z')).totals.people, 0);
  });
});

describe('the balance', () => {
  const fight = (more: Partial<Extract<Happening, { what: 'battle' }>>) => battle(1, '2026-12-01T10:00Z', more) as Extract<Happening, { what: 'battle' }>;
  test('people and bots are counted apart, the matchups together', () => {
    const { eras, maps } = balanceOf([
      fight({ people: [man('ann', { used: { tiger1: 300, nkl42: 30, nkl42s: 40 } }), man('bob', { team: 'red', used: { tiger1: 50 } })], duels: [['tiger1', 0, 'm18', 1, 8], ['m18', 1, 'tiger1', 0, 2], ['tiger1', 1, 'm18', 1, 3], [null, 1, 'p51d', 0, 1], ['kv2', 1, 'm18', 1, 9]] }),
      fight({ end: 'left', winner: null, people: [man('ann', { used: { tiger1: 80 } })] }),
    ], [{ what: 'solo', battle: 'x', who: 'cem', name: 'cem', map: 'snow', vehicle: 'tiger1', secs: 70, end: 'won', kills: 9, deaths: 9 }]), [ww2] = eras, tiger = ww2!.vehicles[0]!, of = (id: VehicleId) => ww2!.vehicles.find((v) => v.name === getDef(id).name)!;
    assert.equal(eras.length, 1);
    assert.deepEqual([tiger.name, tiger.secs, tiger.people, tiger.battles, tiger.decided, tiger.won, tiger.alone, tiger.kills, tiger.deaths, tiger.botKills, tiger.botDeaths], [getDef('tiger1').name, 500, 3, 2, 1, 1, 1, 8, 2, 3, 0]);
    assert.deepEqual([of('nkl42').secs, of('nkl42').battles], [70, 1], 'skis and wheels are one sled');
    assert.deepEqual(of('m18').losesTo, [{ name: getDef('tiger1').name, times: 11 }, { name: getDef('kv2').name, times: 9 }]);
    assert.deepEqual([of('p51d').unaided, of('p51d').deaths], [1, 1]);
    assert.deepEqual(ww2!.pairs.map((p) => [p.strong, p.weak, p.wins, p.losses]), [[getDef('tiger1').name, getDef('m18').name, 11, 2]]);
    assert.ok(ww2!.unused.includes(getDef('m18').name) && !ww2!.unused.includes(getDef('tiger1').name));
    assert.deepEqual(maps.map((m) => [m.battles, m.blue, m.red, m.unfinished, m.secs, m.alone]), [[2, 1, 0, 1, 600, 0], [0, 0, 0, 0, null, 1]]);
  });
  test('a battle keeps who killed whom, and nothing after its end', () => {
    const { sim } = duel('ww2'), d = new Duels(), foe = field(sim, 'r', 't34_85', 0, 150, 0);
    field(sim, 'b', 'tiger1', 0, 0, 0);
    sim.world.players.get('r')!.bot = foe.bot = true;
    sim.destroy(foe.id, 'ammo', 'b');
    const events = sim.drainEvents();
    d.see(sim.world, events);
    assert.deepEqual(d.list, [['tiger1', 0, 't34_85', 1, 1]]);
    sim.world.phase = 'ended';
    d.see(sim.world, events);
    assert.equal(d.list[0]![4], 1);
  });
});

describe('the door', () => {
  const req = (cookie: string) => ({ headers: { cookie } }) as never;
  test('only a cookie made with this password opens', () => {
    const d = new Door('right'), r = d.enter('right', 'a');
    assert.ok(r.ok);
    assert.match(r.cookie, /; Path=\/stats; Max-Age=2592000; HttpOnly; Secure; SameSite=Strict$/);
    const c = r.cookie.split(';')[0]!, [name, value] = c.split('=') as [string, string], [until, mark] = value.split('.') as [string, string];
    assert.ok(d.signedIn(req(`x=1; ${c}`)));
    assert.ok(new Door('right').signedIn(req(c)), 'a restart keeps people signed in');
    for (const bad of ['', name, `${name}=`, `${name}=${until}.`, `${name}=${Number(until) + 1}.${mark}`, `${name}=${until}.${mark}x`]) assert.ok(!d.signedIn(req(bad)), bad);
    assert.ok(!new Door('other').signedIn(req(c)));
    assert.ok(!d.signedIn(req(c), Date.now() + 31 * 86_400_000));
  });
  test('wrong tries wait longer and longer, and the right password waits as well', () => {
    const d = new Door('right'), waits: number[] = [];
    let now = 1e12;
    for (let i = 0; i < 12; i++) { const r = d.enter('wrong', 'a', now); assert.ok(!r.ok && r.tried); waits.push(r.waitS); now += r.waitS * 1000; }
    assert.deepEqual(waits, [0, 0, 2, 4, 8, 16, 32, 64, 128, 256, 300, 300]);
    assert.deepEqual(d.enter('right', 'a', now - 1000), { ok: false, waitS: 1, tried: false });
    assert.ok(d.enter('right', 'b', now).ok);
    assert.ok(d.enter('right', 'a', now).ok);
  });
  test('changing the address does not buy endless tries', () => {
    const d = new Door('right');
    let tried = 0;
    for (let i = 0; i < 200; i++) { const r = d.enter('wrong', `a${i}`); if (!r.ok && r.tried) tried++; }
    assert.ok(tried <= 65, `${tried}`);
  });
});

const report = (more: Partial<Report> = {}): Report => ({ version: '2.5.0 2026-12-28 abc1234', card: 'Intel UHD', browser: 'edge', system: 'windows', phone: false, threads: 8, end: 'over', map: 'city', mode: 'solo', weather: 'rain', vehicles: 24, quality: 'low', choice: 'auto', cap: 0, window: 2.1, drawn: 0.9, minutes: 12, fps: 30, low: 15, freezes: 3, workMs: 9.4, gpuMs: null, loadS: 22, lost: 0, faults: [], ...more });
describe('the speed', () => {
  test('the slowest combination leads, but only with enough reports behind it', () => {
    const v = speedOf([
      ...[28, 30, 90].map((fps) => report({ fps })), ...[110, 120, 130].map((fps) => report({ fps, low: 90, card: 'NVIDIA RTX 30', quality: 'high', gpuMs: 6 })), report({ fps: 5, card: 'Mali' }),
      report({ end: 'cut', fps: null, low: null, lost: 2, faults: ['Error: a', 'Error: b'] }), report({ end: 'loading', mode: null, weather: null, vehicles: null, fps: null, low: null, loadS: 90, faults: ['Error: a'], system: 'ios', browser: 'safari' }),
    ]);
    assert.deepEqual(v.worst.map((r) => [r.name, r.reports, r.fps, Math.round(r.slow * 100)]), [['Intel UHD, Varnburg, Low', 3, 30, 67], ['NVIDIA RTX 30, Varnburg, High', 3, 120, 0]]);
    assert.deepEqual([v.reports, v.measured, v.battles, v.cut, v.lost, v.gaveUp, v.loadS, v.fps], [9, 7, 8, 1, 1, 1, 22, 90]);
    assert.deepEqual(v.cards.map((r) => [r.name, r.gpuMs]), [['Intel UHD', null], ['NVIDIA RTX 30', 6], ['Mali', null]]);
    assert.deepEqual(v.faults[0], { text: 'Error: a', times: 2, version: '2.5.0 2026-12-28 abc1234', devices: ['Windows, Edge', 'iPhone or iPad, Safari'] });
  });
  test('a report from before the threads were told still counts', () => {
    const { threads: _, ...old } = report(), read = cleanReport(old)!;
    assert.equal(read.threads, null);
    assert.deepEqual(speedOf([read, report(), report()]).threads.map((r) => [r.name, r.reports]), [['8 threads', 2]]);
    assert.equal(speedOf([read]).cards[0]!.reports, 1);
  });
  test('without reports there is an empty answer', () => {
    const v = speedOf([]);
    assert.deepEqual([v.fps, v.slow, v.loadS, v.worst.length], [null, null, null, 0]);
  });
});

const PASSWORD = 'a test password';
interface Client { ws: WebSocket; told: ServerMsg[]; say(m: object): void; }
async function serve(o: ServerOptions): Promise<{ s: RunningServer; url: string; cookie(): Promise<string>; json<T>(path: string, cookie: string): Promise<T> }> {
  const s = await startServer({ port: 0, host: '127.0.0.1', quiet: true, statsPassword: PASSWORD, warmupS: 0, ...o });
  running.push(s);
  const url = `http://127.0.0.1:${s.port}`;
  return {
    s, url,
    cookie: async () => (await signIn(url, PASSWORD)).headers.get('set-cookie')!.split(';')[0],
    json: async <T>(path: string, cookie: string) => { const r = await fetch(url + path, { headers: { cookie } }); assert.equal(r.status, 200); return await r.json() as T; },
  };
}
const signIn = (url: string, password: string) => fetch(`${url}/stats/in`, { method: 'POST', body: new URLSearchParams({ password }), redirect: 'manual' });
async function client(port: number, name: string, who: string | null): Promise<Client> {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`), told: ServerMsg[] = [], c: Client = { ws, told, say: (m) => ws.send(JSON.stringify(m)) };
  ws.onmessage = (e) => {
    if (typeof e.data !== 'string') return;
    const m = JSON.parse(e.data) as ServerMsg;
    told.push(m);
    if (m.t === 'match') c.say({ t: 'ready', match: m.match, map: printOf(m.map) });
  };
  await until('the connection', () => ws.readyState === 1);
  c.say({ t: 'hello', v: PROTOCOL, data: DATA_HASH, name, who });
  await until('the welcome', () => told.some((m) => m.t === 'hi'));
  return c;
}
interface Now { people: { name: string; where: string; lobby: string | null; map: string | null; team: string | null; vehicle: string | null; ping: number | null }[]; lobbies: { name: string; people: number; tickMs: number }[]; problem: { text: string; fix: string | null } | null; }

describe('the server', () => {
  test('who plays is seen at once, and the battle is on record after a restart', async () => {
    const dataFolder = await folder(), a = await serve({ dataFolder }), cookie = await a.cookie();
    const ann = await client(a.s.port, 'Ann', 'a'.repeat(32)), bob = await client(a.s.port, '<b>Bob</b>', 'b'.repeat(32));
    ann.say({ t: 'create', name: 'Fox Company', era: 'ww2', max: 4, map: 'valley', private: true, bots: 'mixed' });
    await until('the battle', () => ann.told.some((m) => m.t === 'init'), 60_000);
    ann.say({ t: 'spawn', req: 1, def: 'm18', opts: { point: 1 } });
    const now = await untilAsync('Ann in the tank', async () => { const n = await a.json<Now>('/stats/now', cookie); return n.people.find((p) => p.name === 'Ann')?.vehicle ? n : null; });
    assert.deepEqual(now.lobbies.map((l) => [l.name, l.people]), [['Fox Company', 1]]);
    const row = now.people.find((p) => p.name === 'Ann')!;
    assert.deepEqual([row.where, row.lobby, row.map], ['lobby', 'Fox Company', 'Saint-Orme']);
    assert.match(row.team!, /blue|red/);
    assert.equal(now.people.find((p) => p.name !== 'Ann')!.where, 'list');
    await sleep(2500);
    await a.s.close();
    ann.ws.close();
    bob.ws.close();
    const b = await serve({ dataFolder }), d = await b.json<Digest>('/stats/past?from=0&zone=Europe/Istanbul', cookie);
    assert.equal(d.broken, 0);
    assert.deepEqual([d.totals.people, d.totals.visits, d.totals.online], [2, 2, 1]);
    assert.deepEqual([d.battles.rows[0].end, d.battles.rows[0].lobby, d.battles.rows[0].people[0].name], ['stop', 'Fox Company', 'Ann']);
    assert.deepEqual(d.log.rows.map((l) => l.kind), ['start', 'stop', 'start']);
    const files = await Promise.all((await readdir(dataFolder)).map((f) => readFile(join(dataFolder, f), 'utf8')));
    assert.ok(!files.join('').includes('127.0.0.1') && !files.join('').includes('a'.repeat(32)) && !files.join('').includes(PASSWORD));
    const csv = await (await fetch(`${b.url}/stats/table?comma=;`, { headers: { cookie } })).text();
    assert.match(csv, /battle online;Ann;/);
  });
  test('without the password there is nothing to see', async () => {
    const { url } = await serve({ dataFolder: await folder() });
    const door = await fetch(`${url}/stats`), html = await door.text();
    assert.match(html, /type="password"/);
    assert.equal(door.headers.get('cache-control'), 'private, no-store');
    assert.match(door.headers.get('content-security-policy')!, /default-src 'none'/);
    for (const p of ['now', 'past', 'table', 'work', 'speed']) assert.equal((await fetch(`${url}/stats/${p}`)).status, 401, p);
    const wrong = await signIn(url, 'guess');
    assert.equal(wrong.status, 403);
    assert.equal(wrong.headers.get('set-cookie'), null);
    await signIn(url, 'guess');
    assert.equal((await signIn(url, 'guess')).status, 429);
    assert.equal((await signIn(url, PASSWORD)).status, 429, 'also the right one has to wait');
    for (const p of ['/stats/page.html', '/stats/page/page.js', '/stats/../appsettings.json', '/server/stats.ts']) assert.notEqual(await status(url, p), 200, p);
  });
  test('no password, no page, but the record goes on', async () => {
    const dataFolder = await folder(), { url } = await serve({ dataFolder, statsPassword: '' });
    assert.equal((await fetch(`${url}/stats`)).status, 404);
    assert.equal((await signIn(url, '')).status, 404);
    await untilAsync('the first line', async () => (await readdir(dataFolder)).length);
  });
  test('battles alone: one message at the start, one at the end, and nothing else is believed', async () => {
    const dataFolder = await folder(), { url, json, cookie } = await serve({ dataFolder }), c = await cookie();
    const good = { battle: 'abcdef0123456789', who: 'c'.repeat(32), name: 'Cem', map: 'snow', vehicle: 'tiger1', secs: 0, end: 'open', kills: 0, deaths: 0 };
    const tell = async (m: unknown, headers = {}) => (await fetch(`${url}/solo`, { method: 'POST', body: typeof m === 'string' ? m : JSON.stringify(m), headers })).status;
    assert.equal(await tell(good), 204);
    assert.deepEqual((await json<Now>('/stats/now', c)).people.map((p) => [p.name, p.where, p.map, p.vehicle]), [['Cem', 'solo', 'Hvitdal', getDef('tiger1').name]]);
    for (const bad of ['', 'null', '[]', '{', { ...good, map: 'moon' }, { ...good, vehicle: '__proto__' }, { ...good, secs: -1 }, { ...good, secs: 1e9 }, { ...good, kills: '5' }, { ...good, end: 'glory' }, { ...good, who: '../..' }, { ...good, battle: {} }, { ...good, drill: 'yes' }]) assert.equal(await tell(bad), 400, JSON.stringify(bad));
    assert.equal(await tell('x'.repeat(5000)), 413);
    assert.equal(await tell(good, { 'sec-fetch-site': 'cross-site' }), 403);
    assert.equal(await tell({ ...good, secs: 900, end: 'won', kills: 4 }), 204);
    assert.equal((await json<Now>('/stats/now', c)).people.length, 0);
    const { battles, totals } = await json<Digest>('/stats/past?from=0', c);
    assert.deepEqual([totals.solo, totals.people, battles.rows[0].end, battles.rows[0].people[0].kills], [1, 1, 'won', 4]);
    assert.ok(battles.rows[0].secs <= 6, 'a battle cannot last longer than the time since its first message');
  });
  test('every vehicle that can be driven is taken, on skis too, and both kinds are one sled', async () => {
    const { url, json, cookie } = await serve({ dataFolder: await folder() }), c = await cookie(), ids = new Set([...roster('ww2'), ...roster('modern')].flatMap((d) => [d.id, fielded(d.id, 'snow')]));
    assert.ok(ids.has('nkl26s') && ids.has('nkl42s'));
    let n = 0;
    for (const vehicle of ids) assert.equal((await fetch(`${url}/solo`, { method: 'POST', body: JSON.stringify({ battle: `drive${String(++n).padStart(8, '0')}`, who: String(n).padStart(32, '0'), name: `D${n}`, map: 'snow', vehicle, secs: 0, end: 'open', kills: 0, deaths: 0 }) })).status, 204, vehicle);
    const seen = (await json<Now>('/stats/now', c)).people.map((p) => p.vehicle);
    for (const id of ['nkl26', 'nkl42'] as const) assert.equal(seen.filter((x) => x === getDef(id).name).length, 2);
  });
  test('reports hold what was asked for and nothing that tells who sent them, for 90 days', async () => {
    const dataFolder = await folder(), day = (ago: number) => `reports-${new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10)}.jsonl`;
    for (const ago of [91, 89]) await writeFile(join(dataFolder, day(ago)), '{}\n');
    await writeFile(join(dataFolder, 'stats-2020-01.jsonl'), '');
    const { url, s, json, cookie } = await serve({ dataFolder }), good = report({ faults: ['Error: x at 10.1.2.3'] });
    const tell = async (m: unknown, headers = {}) => (await fetch(`${url}/report`, { method: 'POST', body: JSON.stringify(m), headers })).status;
    assert.equal(await tell({ ...good, name: 'Ann', who: 'a'.repeat(32) }, { 'x-forwarded-for': '203.0.113.7' }), 204);
    for (const bad of [null, [], {}, { ...good, fps: -1 }, { ...good, fps: '41' }, { ...good, map: 'moon' }, { ...good, card: '<b>' }, { ...good, browser: 'lynx' }, { ...good, faults: ['a', 'b', 'c', 'd', 'e'] }, { ...good, faults: [1] }]) assert.equal(await tell(bad), 400, JSON.stringify(bad));
    assert.equal(await tell(good, { 'sec-fetch-site': 'cross-site' }), 403);
    const c = await cookie();
    for (const days of ['1', '90', 'x']) { const v = await json<Speed>(`/stats/speed?days=${days}`, c); assert.deepEqual([v.reports, v.fps, v.faults[0]?.text], [1, 30, 'Error: x at (address)'], days); }
    await s.close();
    assert.deepEqual((await readdir(dataFolder)).filter((f) => !f.includes(new Date().toISOString().slice(0, 7)) || f.startsWith('reports')).sort(), [day(89), day(0), 'stats-2020-01.jsonl'].sort());
    const lines = (await readFile(join(dataFolder, day(0)), 'utf8')).trim().split('\n').map((l) => JSON.parse(l) as unknown);
    assert.deepEqual(lines, [{ ...good, faults: ['Error: x at (address)'] }]);
  });
  test('one address cannot fill the record', async () => {
    const dataFolder = await folder(), { url } = await serve({ dataFolder }), send = (i: number) => fetch(`${url}/solo`, { method: 'POST', body: JSON.stringify({ battle: `flood${String(i).padStart(8, '0')}`, who: String(i).padStart(32, '0'), name: 'x', map: 'snow', vehicle: 'tiger1', secs: 0, end: 'open', kills: 0, deaths: 0 }) });
    for (let i = 0; i < 100; i += 20) await Promise.all(Array.from({ length: 20 }, (_, k) => send(i + k)));
    await sleep(1300);
    const lines = (await readFile(join(dataFolder, (await readdir(dataFolder))[0]), 'utf8')).split('\n');
    assert.ok(lines.filter((l) => l.includes('"solo"')).length <= 32);
    assert.equal(lines.filter((l) => l.includes('"flood"')).length, 1);
  });
  test('a folder that cannot be written stops the record, not the game', async () => {
    const f = await folder(), dataFolder = join(f, 'data');
    await writeFile(dataFolder, 'in the way');
    const { url, s, json, cookie } = await serve({ dataFolder }), c = await cookie();
    assert.equal((await fetch(`${url}/healthz`)).status, 200);
    const ann = await client(s.port, 'Ann', null);
    const n = await untilAsync('the reason', async () => { const x = await json<Now>('/stats/now', c); return x.problem ? x : null; });
    assert.ok(n.problem!.text.includes(dataFolder));
    assert.deepEqual(n.people.map((p) => p.name), ['Ann']);
    ann.ws.close();
  });
  test('nothing is recorded where no folder is set', async () => {
    const { json, cookie } = await serve({ dataFolder: '' }), c = await cookie();
    assert.ok((await json<Now>('/stats/now', c)).problem);
    assert.equal(await json('/stats/past?from=0', c), null);
  });
});

const status = (url: string, path: string): Promise<number> => new Promise((ok, bad) => { const u = new URL(url); httpGet({ host: u.hostname, port: u.port, path }, (r) => { r.resume(); ok(r.statusCode!); }).on('error', bad); });
async function untilAsync<T>(what: string, f: () => Promise<T | null | 0 | false>, ms = 20_000): Promise<T> {
  for (const end = Date.now() + ms; ;) {
    const v = await f().catch(() => null);
    if (v) return v;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await sleep(100);
  }
}
