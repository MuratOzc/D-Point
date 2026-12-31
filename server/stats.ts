import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { userInfo } from 'node:os';
import { Worker } from 'node:worker_threads';
import type { MapId, VehicleId } from '../src/core/types/ids.ts';
import { isVehicleId } from '../src/content/index.ts';
import { isMapId } from '../src/world/maps/list.ts';
import { NAME_LEN, cleanText } from '../src/net/protocol.ts';
import { REPORT_DAYS, cleanReport } from '../src/net/report.ts';
import { Bucket, clientIp } from './limits.ts';
import type { Lobby } from './lobbies.ts';
import type { BattleNote } from './stats/battle.ts';
import type { Query } from './stats/digest.ts';
import { Door } from './stats/door.ts';
import { Ledger } from './stats/ledger.ts';
import type { BattleEnd, Fighter, Happening, Line, Refusal, SoloEnd } from './stats/lines.ts';
import { mapName, vehicleName } from './stats/names.ts';
import { Reports } from './stats/reports.ts';
import type { Answer, Ask, Question } from './stats/reader.ts';

const MINUTE = 60_000, ALIVE_EVERY = 10, SAVE_MS = 5 * MINUTE, SOLO_MAX_MS = 90 * MINUTE, REMEMBER_MS = 10 * MINUTE;
const READER_IDLE_MS = 10 * MINUTE, ANSWER_MS = 30_000, BODY_MAX = 2048, ROWS = 25, ROWS_MAX = 5000, TALLY_MAX = 40, KNOWN_MAX = 5000, SOLOS_MAX = 500;
const SOLO_ENDS = new Set<SoloEnd>(['open', 'won', 'lost', 'draw', 'left']);

export interface Visitor { id: number; hello: boolean; name: string; ping: number; lobby: Lobby | null; }
export interface BookOptions {
  folder: string | undefined;
  password: string | undefined;
  visitors(): Iterable<Visitor>;
  lobbies(): Iterable<Lobby>;
}
interface Person { who: string; name: string; since: number; written: boolean; }
interface Battle { id: number; note: BattleNote; who: Map<string, Person>; done: boolean; savedAt: number; }
interface Solo { who: string; name: string; map: MapId; vehicle: VehicleId; since: number; drill: boolean; }
const kindOf = (s: Solo) => (s.drill ? 'drill' : 'solo');

const pages = new Map<string, Buffer>();
/** Relative to server/: a packed server is bundled into files that lie directly there. */
const page = (name: string) => { let b = pages.get(name); if (!b) pages.set(name, b = readFileSync(new URL(`./stats/page/${name}`, import.meta.url))); return b; };
/** The random id itself stays out of the files, so that nobody who reads them can pass for somebody else. */
const personOf = (id: string) => createHash('sha256').update(id).digest('base64url').slice(0, 12);
const count = (v: unknown, max: number) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : null);
const wordsOf = (e: unknown) => {
  const [head = '', ...stack] = (e instanceof Error ? e.stack ?? e.message : String(e)).split('\n');
  return `${head} ${stack.find((s) => s.trim().startsWith('at '))?.trim() ?? ''}`.trim().replace(/\b\d{1,3}(\.\d{1,3}){3}\b|\b[\da-f]{0,4}(:[\da-f]{0,4}){3,7}\b/gi, '(address)').slice(0, 400);
};
const account = () => { if (process.env.APP_POOL_ID) return `IIS AppPool\\${process.env.APP_POOL_ID}`; try { return userInfo().username; } catch { return 'the account of the server'; } };

export class Book {
  private readonly o: BookOptions;
  private readonly run = randomBytes(4).toString('hex');
  private readonly ledger: Ledger | null;
  private readonly reports: Reports | null;
  private readonly door: Door | null;
  private readonly people = new Map<number, Person>();
  private readonly battles = new Map<Lobby, Battle>();
  private readonly solos = new Map<string, Solo>();
  private readonly pace = new Map<string, Bucket>();
  private readonly tally = new Map<string, { line: Extract<Happening, { times: number }>; more: number }>();
  private readonly minute: NodeJS.Timeout;
  private minutes = 0;
  private closed = false;
  private battleNo = 0;
  private reader: Worker | null = null;
  private readerIdle: NodeJS.Timeout | null = null;
  private asked = 0;
  private readonly asking = new Map<number, (a: Answer) => void>();
  private readonly crash = (e: unknown) => { this.trouble('The server crashed', e); this.ledger?.flushNow(); };

  constructor(o: BookOptions) {
    this.o = o;
    this.ledger = o.folder ? new Ledger(o.folder) : null;
    this.reports = o.folder ? new Reports(o.folder) : null;
    this.door = o.password ? new Door(o.password) : null;
    if (this.ledger) this.ledger.onProblem = () => { const p = this.problem()!; console.error(`Statistics are not being recorded. ${p.text} ${p.fix ?? ''}`); };
    this.minute = setInterval(() => this.everyMinute(), MINUTE);
    this.minute.unref();
  }
  open() {
    if (this.ledger) process.on('uncaughtExceptionMonitor', this.crash);
    this.write({ what: 'start', node: process.version });
    void this.ledger?.flush();
    void this.reports?.sweep();
  }

  retire() { this.write({ what: 'retired' }); }

  private write(h: Happening) { if (!this.closed) this.ledger?.write({ at: new Date().toISOString(), run: this.run, ...h } as Line); }
  arrive(id: number, who: string | null, name: string, address: string) {
    const p: Person = { who: who ? personOf(who) : `?${this.run}${id}`, name, since: Date.now(), written: this.fair(address) };
    this.people.set(id, p);
    if (p.written) this.write({ what: 'came', visit: id, who: p.who, name });
  }
  rename(id: number, name: string) {
    const p = this.people.get(id);
    if (!p || p.name === name) return;
    p.name = name;
    if (p.written) this.write({ what: 'renamed', visit: id, name });
  }
  depart(id: number) {
    const p = this.people.get(id);
    if (!p) return;
    if (p.written) this.write({ what: 'left', visit: id });
    setTimeout(() => this.people.delete(id), REMEMBER_MS).unref();
  }
  refused(why: Refusal) { this.often(why, { what: 'refused', why, times: 1 }); }
  trouble(where: string, e: unknown) { const text = `${where}: ${wordsOf(e)}`; this.often(text, { what: 'error', text, times: 1 }); }
  private often(key: string, line: Extract<Happening, { times: number }>) {
    const t = this.tally.get(key);
    if (t) { t.more++; return; }
    if (this.tally.size >= TALLY_MAX) return;
    this.tally.set(key, { line, more: 0 });
    this.write(line);
  }
  private fair(address: string) {
    if (this.pace.size > KNOWN_MAX) this.pace.clear();
    let b = this.pace.get(address);
    if (!b) this.pace.set(address, b = new Bucket(0.05, 30));
    if (b.take()) return true;
    this.refused('flood');
    return false;
  }
  note(lobby: Lobby, n: BattleNote | null) {
    const was = this.battles.get(lobby);
    if (was && (n?.match !== was.note.match || n.from !== was.note.from)) this.ended(lobby, 'left');
    if (!n) return;
    const b = this.battles.get(lobby) ?? { id: ++this.battleNo, note: n, who: new Map<string, Person>(), done: false, savedAt: Date.now() };
    b.note = n;
    for (const m of n.men) { const p = m.cid === null ? undefined : this.people.get(m.cid); if (p) b.who.set(m.seat, p); }
    this.battles.set(lobby, b);
    if (n.phase === 'ended' && !b.done) { b.done = true; this.save(lobby, b, n.end ?? 'time'); }
  }
  ended(lobby: Lobby, end: 'left' | 'stop' | 'crash') {
    const b = this.battles.get(lobby);
    this.battles.delete(lobby);
    if (b && !b.done) this.save(lobby, b, end);
  }
  private save(lobby: Lobby, b: Battle, end: BattleEnd) {
    const { note: n } = b, people = new Map<string, Fighter>();
    b.savedAt = Date.now();
    for (const m of n.men) {
      if (!Object.keys(m.used).length) continue;
      const who = b.who.get(m.seat)?.who ?? `?${this.run}${m.seat}`, f = people.get(who) ?? { who, name: m.name, team: m.team, used: {}, score: 0, kills: 0, deaths: 0, assists: 0, captures: 0 };
      f.team = m.team;
      for (const [id, s] of Object.entries(m.used) as [VehicleId, number][]) f.used[id] = Math.round((f.used[id] ?? 0) + s);
      for (const k of ['score', 'kills', 'deaths', 'assists', 'captures'] as const) f[k] += m[k];
      people.set(who, f);
    }
    if (!people.size) return;
    this.write({ what: 'battle', battle: b.id, from: new Date(n.from).toISOString(), lobby: lobby.name, private: lobby.private, map: n.map, era: lobby.era, secs: Math.round(n.secs), end, winner: end === n.end ? n.winner : null, bots: n.bots, people: [...people.values()], ...(end !== 'open' && { duels: n.duels }) });
  }
  private solo(text: string, address: string) {
    let m: Record<string, unknown>;
    try { m = JSON.parse(text) as Record<string, unknown>; } catch { return false; }
    const { battle, who: id, map, vehicle, end, drill = false } = m ?? {}, secs = count(m?.secs, 86_400), kills = count(m?.kills, 9999), deaths = count(m?.deaths, 9999);
    if (typeof battle !== 'string' || !/^[\w-]{8,24}$/.test(battle) || typeof id !== 'string' || !/^[\w-]{16,40}$/.test(id) || !isMapId(map) || !isVehicleId(vehicle)) return false;
    if (!SOLO_ENDS.has(end as SoloEnd) || secs === null || kills === null || deaths === null || typeof drill !== 'boolean') return false;
    if (!this.fair(address)) return true;
    const who = personOf(id), key = `${who} ${battle}`, name = cleanText(m.name, NAME_LEN) || 'Commander', was = this.solos.get(key), now = Date.now();
    if (end !== 'open') this.solos.delete(key);
    else if (this.solos.size < SOLOS_MAX) this.solos.set(key, { who, name, map, vehicle, since: was?.since ?? now, drill });
    this.write({ what: 'solo', battle, who, name, map, vehicle, secs: was ? Math.min(secs, Math.ceil((now - was.since) / 1000) + 5) : Math.min(secs, SOLO_MAX_MS / 1000), end: end as SoloEnd, kills, deaths, ...(drill && { drill }) });
    return true;
  }
  private report(text: string, address: string) {
    let raw: unknown;
    try { raw = JSON.parse(text); } catch { return false; }
    if (!cleanReport(raw)) return false;
    if (this.fair(address)) this.reports?.take(raw);
    return true;
  }
  private everyMinute() {
    const now = Date.now(), here = this.here().length;
    this.recount();
    void this.reports?.sweep();
    if (here || ++this.minutes % ALIVE_EVERY === 0) this.write({ what: 'alive', online: here });
    for (const [l, b] of this.battles) if (!b.done && now - b.savedAt > SAVE_MS) this.save(l, b, 'open');
    for (const [k, s] of this.solos) if (now - s.since > SOLO_MAX_MS) this.solos.delete(k);
  }
  private recount() {
    for (const t of this.tally.values()) if (t.more) this.write({ ...t.line, times: t.more });
    this.tally.clear();
  }
  async close() {
    clearInterval(this.minute);
    for (const l of [...this.battles.keys()]) this.ended(l, 'stop');
    this.recount();
    this.write({ what: 'stop' });
    this.closed = true;
    await Promise.all([this.ledger?.flush(), this.reports?.flush()]);
    process.off('uncaughtExceptionMonitor', this.crash);
    this.closeReader();
  }

  handle(req: IncomingMessage, res: ServerResponse) {
    const [path = '', search = ''] = (req.url ?? '').split('?', 2);
    if (path === '/solo' && req.method === 'POST') { this.believe(req, res, (text, address) => this.solo(text, address)); return true; }
    if (path === '/report' && req.method === 'POST') { this.believe(req, res, (text, address) => this.report(text, address)); return true; }
    if (path !== '/stats' && !path.startsWith('/stats/')) return false;
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
    if (!this.door) { this.send(res, 404, 'text/plain', 'Not found'); return true; }
    const q = new URLSearchParams(search), inside = this.door.signedIn(req), route = `${req.method} ${path.replace(/^\/stats\/?/, '')}`;
    if (route === 'GET look') this.send(res, 200, 'text/css', page('look.css'));
    else if (route === 'POST in') this.signIn(req, res);
    else if (route === 'GET ' && !inside) this.send(res, 200, 'text/html', this.signInPage(q.has('in') ? 'The browser did not keep the sign-in. Open this page over https, or on the server itself with localhost.' : ''));
    else if (!inside) this.send(res, 401, 'text/plain', 'Sign in first');
    else if (route === 'GET ') this.send(res, 200, 'text/html', page('page.html'));
    else if (route === 'GET work') this.send(res, 200, 'text/javascript', page('page.js'));
    else if (route === 'GET now') this.send(res, 200, 'application/json', JSON.stringify(this.now()));
    else if (route === 'GET past') void this.past(q, res);
    else if (route === 'GET speed') void this.speed(q, res);
    else if (route === 'GET table') void this.table(q, res);
    else if (route === 'POST out') { res.setHeader('Set-Cookie', this.door.farewell); res.writeHead(303, { Location: '/stats' }).end(); }
    else this.send(res, 404, 'text/plain', 'Not found');
    return true;
  }
  private send(res: ServerResponse, status: number, type: string, body: string | Uint8Array, more: Record<string, string> = {}) {
    res.writeHead(status, { 'Content-Type': `${type}; charset=utf-8`, 'Content-Length': Buffer.byteLength(body), ...more }).end(body);
  }
  private receive(req: IncomingMessage, res: ServerResponse, then: (text: string) => void): void {
    const parts: Buffer[] = [];
    let size = 0;
    req.on('data', (d: Buffer) => {
      if ((size += d.length) <= BODY_MAX) parts.push(d);
      else if (!res.headersSent) { res.setHeader('Connection', 'close'); this.send(res, 413, 'text/plain', 'Too long'); }
    });
    req.on('end', () => { if (!res.headersSent) then(Buffer.concat(parts).toString('utf8')); });
    req.on('error', () => res.destroy());
  }
  private believe(req: IncomingMessage, res: ServerResponse, take: (text: string, address: string) => boolean) {
    const site = req.headers['sec-fetch-site'];
    if (site !== undefined && site !== 'same-origin') { res.writeHead(403).end(); return; }
    this.receive(req, res, (text) => { res.writeHead(take(text, clientIp(req).ip) ? 204 : 400).end(); });
  }
  private signInPage(note: string) { return page('signin.html').toString('utf8').replace('NOTE', note); }
  private signIn(req: IncomingMessage, res: ServerResponse): void {
    this.receive(req, res, (text) => {
      const r = this.door!.enter(new URLSearchParams(text).get('password') ?? '', clientIp(req).ip);
      if (r.ok) { res.setHeader('Set-Cookie', r.cookie); res.writeHead(303, { Location: '/stats?in' }).end(); return; }
      if (r.tried) this.refused('password');
      const wait = r.waitS ? `Try again in ${r.waitS} seconds.` : 'Try again.';
      setTimeout(() => this.send(res, r.waitS ? 429 : 403, 'text/html', this.signInPage(r.tried ? `That is not the password. ${wait}` : `Too many wrong tries. ${wait}`)), r.tried ? 400 : 0);
    });
  }

  private here() { return [...this.o.visitors()].filter((v) => v.hello); }
  private problem(): { text: string; fix: string | null } | null {
    const l = this.ledger;
    if (!l) return { text: 'Nothing is recorded, because no folder is set. Without it this page only knows what happens right now.', fix: 'DATA_FOLDER' };
    if (!l.problem) return null;
    if (l.problem === 'FULL') return { text: `The file of this month in ${l.folder} has reached 64 MB, so nothing more is added to it. The next month begins a new one.`, fix: null };
    if (l.problem === 'ENOSPC') return { text: `The disk is full. Nothing can be written to ${l.folder}.`, fix: null };
    if (!/^E(ACCES|PERM|ROFS)$/.test(l.problem)) return { text: `The folder ${l.folder} cannot be used (${l.problem}). The game goes on without a record.`, fix: null };
    const give = process.platform === 'win32' ? `mkdir "${l.folder}" -Force; icacls "${l.folder}" /grant "${account()}:(OI)(CI)M" /T` : `sudo install -d -o ${account()} "${l.folder}"`;
    return { text: `The server may not write to ${l.folder}. The game goes on without a record. This command, in PowerShell as administrator on the server, gives it the right; within half a minute the record goes on:`, fix: give };
  }
  private now(): object {
    const now = Date.now(), alone = new Map([...this.solos.values()].map((s) => [s.who, s])), rows: object[] = [];
    for (const v of this.here()) {
      const p = this.people.get(v.id), l = v.lobby, solo = l ? undefined : alone.get(p?.who ?? ''), man = l && this.battles.get(l)?.note.men.findLast((m) => m.cid === v.id);
      if (solo) alone.delete(solo.who);
      rows.push({
        name: v.name, since: solo ? Math.min(solo.since, p!.since) : p?.since ?? now, ping: v.ping ? Math.round(v.ping) : null,
        where: l ? 'lobby' : solo ? kindOf(solo) : 'list', lobby: l?.name ?? null, map: l ? mapName(l.info.map) : solo ? mapName(solo.map) : null, team: man ? man.team : null, vehicle: vehicleName(man ? man.driving : solo?.vehicle ?? null),
      });
    }
    for (const s of alone.values()) rows.push({ name: s.name, since: s.since, ping: null, where: kindOf(s), lobby: null, map: mapName(s.map), team: null, vehicle: vehicleName(s.vehicle) });
    const all = [...this.o.lobbies()], busy = all.filter((l) => l.engine), memory = process.memoryUsage.rss();
    return {
      now, problem: this.problem(), folder: this.ledger?.folder ?? null, people: rows, lobbiesOpen: all.length,
      lobbies: busy.map((l) => ({ name: l.name, private: l.private, era: l.era, map: mapName(l.info.map), people: l.info.players, max: l.max, bots: this.battles.get(l)?.note.bots ?? 0, tickets: l.info.tickets, phase: l.info.phase, tickMs: l.stats?.tickMs ?? 0, tickMaxMs: l.stats?.tickMaxMs ?? 0 })),
      server: { upS: Math.round(process.uptime()), memoryMb: Math.round(memory / 1_048_576), tickMs: Math.max(0, ...busy.map((l) => l.stats?.tickMs ?? 0)) },
    };
  }

  private query(q: URLSearchParams): Query {
    const num = (k: string, or: number, max: number) => { const n = Math.floor(Number(q.get(k) ?? or)); return Number.isFinite(n) && n >= 0 && n <= max ? n : or; };
    let zone = q.get('zone') ?? 'UTC';
    try { new Intl.DateTimeFormat('en', { timeZone: zone }); } catch { zone = 'UTC'; }
    return { from: num('from', 0, 8.64e15), now: Date.now(), zone, run: this.run, people: num('people', ROWS, ROWS_MAX), visits: num('visits', ROWS, ROWS_MAX), battles: num('battles', ROWS, ROWS_MAX), log: num('log', ROWS, ROWS_MAX) };
  }
  private async past(q: URLSearchParams, res: ServerResponse): Promise<void> {
    if (!this.ledger) { this.send(res, 200, 'application/json', 'null'); return; }
    await this.ledger.flush();
    const a = await this.ask({ q: this.query(q), csv: null });
    if (a.body) this.send(res, 200, 'application/json', a.body, { 'Content-Encoding': 'gzip' });
    else this.send(res, 500, 'text/plain', `The files in ${this.ledger.folder} cannot be read (${a.error})`);
  }
  private async table(q: URLSearchParams, res: ServerResponse): Promise<void> {
    if (!this.ledger) { this.send(res, 404, 'text/plain', 'Nothing is recorded'); return; }
    await this.ledger.flush();
    const a = await this.ask({ q: { ...this.query(q), from: 0 }, csv: q.get('comma') === ';' ? ';' : ',' });
    if (a.body) this.send(res, 200, 'text/csv', a.body, { 'Content-Encoding': 'gzip', 'Content-Disposition': `attachment; filename="d-point-${new Date().toISOString().slice(0, 10)}.csv"` });
    else this.send(res, 500, 'text/plain', `The files in ${this.ledger.folder} cannot be read (${a.error})`);
  }
  private async speed(q: URLSearchParams, res: ServerResponse): Promise<void> {
    if (!this.reports) { this.send(res, 200, 'application/json', 'null'); return; }
    await this.reports.flush();
    const days = Math.floor(Number(q.get('days'))), a = await this.ask({ days: days >= 1 && days <= REPORT_DAYS ? days : REPORT_DAYS });
    if (a.body) this.send(res, 200, 'application/json', a.body, { 'Content-Encoding': 'gzip' });
    else this.send(res, 500, 'text/plain', `The files in ${this.ledger!.folder} cannot be read (${a.error})`);
  }
  private ask(question: Question): Promise<Answer> {
    const id = ++this.asked, reader = this.reader ??= this.openReader();
    if (this.readerIdle) clearTimeout(this.readerIdle);
    this.readerIdle = setTimeout(() => this.closeReader(), READER_IDLE_MS).unref();
    return new Promise((done) => {
      const late = setTimeout(() => this.answer({ id, body: null, error: 'it takes too long' }), ANSWER_MS).unref();
      this.asking.set(id, (a) => { clearTimeout(late); this.asking.delete(id); done(a); });
      reader.postMessage({ id, ...question } satisfies Ask);
    });
  }
  private answer(a: Answer) { this.asking.get(a.id)?.(a); }
  private openReader() {
    const w = new Worker(new URL('./stats/reader.ts', import.meta.url), { workerData: { folder: this.ledger!.folder }, name: 'statistics', resourceLimits: { maxOldGenerationSizeMb: 768 } });
    w.unref();
    w.on('message', (a: Answer) => this.answer(a));
    w.on('error', (e) => { this.trouble('Reading the statistics', e); if (this.reader === w) this.closeReader(); });
    return w;
  }
  private closeReader() {
    const w = this.reader;
    this.reader = null;
    if (this.readerIdle) clearTimeout(this.readerIdle);
    for (const id of [...this.asking.keys()]) this.answer({ id, body: null, error: 'the reader stopped' });
    void w?.terminate();
  }
}
