import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { WebSocketServer, type RawData, type WebSocket } from 'ws';
import { C_INPUT, DATA_HASH, MAX_CLIENT_BYTES, PROTOCOL, parseClientMsg, type ClientMsg, type ServerMsg } from '../src/net/protocol.ts';
import type { Wish } from '../src/net/sides.ts';
import { Patience } from '../src/battle/match/patience.ts';
import type { Spam } from '../src/core/types/input.ts';
import { Bucket, clientIp } from './limits.ts';
import { LobbyManager, type Carried, type Lobby, type LobbyConfig } from './lobbies.ts';
import { MOVED, type TestOrder } from './roomTypes.ts';
import { staticHandler } from './static.ts';
import { Book } from './stats.ts';

const PING_MS = 2000, DEAD_MS = 14_000, HELLO_MS = 8000, LIST_MS = 500;
const BUSY_BYTES = 96 * 1024, LOST_MS = 5000, STUCK_BYTES = 4 * 1024 * 1024, MAX_STRIKES = 60;

export interface ServerOptions extends Partial<LobbyConfig> { port?: number; host?: string; dist?: string; perIpConnections?: number; maxConnections?: number; quiet?: boolean; testHook?: boolean; dataFolder?: string; statsPassword?: string; }
export interface RunningServer { port: number; manager: LobbyManager; stats(): ServerStats; close(): Promise<void>;
  retire(): { lobbies: Carried[]; empty: Promise<void> };
  adopt(lobbies: readonly Carried[]): void;
}
interface ServerStats { connections: number; players: number; bytesOut: number; lobbies: { id: string; players: number; tickMs: number; tickMaxMs: number; ticks: number; vehicles: number; matches: number; rejected: number }[]; }
const publicOrigin = (v: string | undefined) => { try { return v ? new URL(v).origin : undefined; } catch { console.error(`PUBLIC_URL is not an address: ${v}`); return undefined; } };

interface Conn {
  id: number; ws: WebSocket; ip: string; name: string; hello: boolean; lobby: Lobby | null;
  born: number; seenAt: number; ping: number; busy: boolean; strikes: number;
  inputs: Bucket; msgs: Bucket; acts: Bucket; lists: Bucket;
  patience: Patience;
}

export async function startServer(o: ServerOptions = {}): Promise<RunningServer> {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const serve = staticHandler(o.dist ?? resolve(root, 'dist')), log = o.quiet ? () => {} : console.log;
  const conns = new Map<number, Conn>(), perIp = new Map<string, number>();
  const { perIpConnections = 16, maxConnections = 400, testHook = process.env.HULLDOWN_TEST === '1' } = o;
  let nextId = 1, bytesOut = 0, closing = false, retired: (() => void) | null = null, listTimer: NodeJS.Timeout | null = null, lastList = '';

  const tell = (c: Conn, m: ServerMsg) => { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(m)); };
  const browsing = (c: Conn) => c.hello && !c.lobby;
  const pushList = () => {
    listTimer ??= setTimeout(() => {
      listTimer = null;
      const text = JSON.stringify({ t: 'lobbies', list: manager.list() } satisfies ServerMsg);
      if (text === lastList) return;
      lastList = text;
      for (const c of conns.values()) if (browsing(c) && c.ws.readyState === 1) c.ws.send(text);
    }, LIST_MS);
  };
  const move = (c: Conn, lobby: string | null) => {
    c.lobby = null;
    tell(c, { t: 'moved', lobby });
    c.ws.close(1012, 'moved');
  };
  const browse = (c: Conn) => { if (retired) move(c, null); else tell(c, { t: 'lobbies', list: manager.list() }); };
  const release = (c: Conn, reason: string) => {
    c.lobby = null;
    tell(c, { t: 'refuse', reason, fatal: true });
    browse(c);
  };
  const manager = new LobbyManager({ threads: o.threads ?? process.env.THREADS !== '0', maxCustom: o.maxCustom ?? Number(process.env.MAX_LOBBIES ?? 12), perIp: o.perIp ?? 3, bots: o.bots, countries: o.countries, tickets: o.tickets, durationS: o.durationS, warmupS: o.warmupS, origin: o.origin ?? publicOrigin(process.env.PUBLIC_URL) }, {
    out(lobby, cids, data) {
      const binary = typeof data !== 'string';
      for (const id of cids) {
        const c = conns.get(id);
        if (c?.lobby !== lobby || c.ws.readyState !== 1) continue;
        c.ws.send(data, { binary });
        bytesOut += data.length;
        const queued = c.ws.bufferedAmount;
        if (queued > STUCK_BYTES) c.ws.terminate();
        else if (queued > BUSY_BYTES !== c.busy) { c.busy = !c.busy; manager.post(lobby, { k: 'busy', cid: id, on: c.busy }); }
      }
    },
    drop(lobby, cid, reason) { const c = conns.get(cid); if (c?.lobby !== lobby) return; if (reason === MOVED) move(c, lobby.id); else release(c, reason); },
    crashed(lobby, why) { book.ended(lobby, 'crash'); book.trouble(`Lobby ${lobby.name}`, why); for (const c of conns.values()) if (c.lobby === lobby) release(c, 'The battle stopped unexpectedly. Please join again'); },
    changed: pushList,
    note: (lobby, n) => book.note(lobby, n),
  });
  const book = new Book({ folder: o.dataFolder ?? process.env.DATA_FOLDER, password: o.statsPassword ?? process.env.STATS_PASSWORD, visitors: () => conns.values(), lobbies: () => manager.lobbies.values() });

  const enter = (c: Conn, lobby: Lobby, token: string | null = null, side: Wish = 'auto', by: string | null = null) => {
    c.lobby = lobby;
    c.busy = false;
    manager.post(lobby, { k: 'join', cid: c.id, name: c.name, token, ping: c.ping, who: c.ip, side, by });
  };
  const strike = (c: Conn, n = 1) => { if ((c.strikes += n) > MAX_STRIKES) c.ws.close(1008, 'Too many bad messages'); };
  const refuse = (c: Conn, reason: string) => tell(c, { t: 'refuse', reason, fatal: false });
  const tired = (c: Conn, what: Spam) => {
    const { ok, waitS } = c.patience.ask(what, performance.now() / 1000);
    if (waitS > 0) tell(c, { t: 'wait', what, s: waitS });
    return ok ? null : Math.ceil(waitS);
  };

  const handle = (c: Conn, m: ClientMsg) => {
    if (!c.hello) {
      if (m.t !== 'hello') { strike(c, 10); return; }
      if (m.v !== PROTOCOL || m.data !== DATA_HASH) { book.refused('version'); tell(c, { t: 'refuse', reason: 'The game was updated. Reload the page to play online', fatal: true }); c.ws.close(4000, 'version'); return; }
      c.hello = true;
      c.name = m.name || 'Commander';
      book.arrive(c.id, m.who, c.name, c.ip);
      tell(c, { t: 'hi', v: PROTOCOL });
      tell(c, { t: 'lobbies', list: manager.list() });
      return;
    }
    switch (m.t) {
      case 'hello': break;
      case 'name': if (m.name && m.name !== c.name && !c.lobby && tired(c, 'name') === null) book.rename(c.id, c.name = m.name); break;
      case 'list': if (!c.lobby && c.lists.take()) tell(c, { t: 'lobbies', list: manager.list() }); break;
      case 'join': {
        const wait = tired(c, 'join');
        if (wait !== null) { refuse(c, `You joined too often. Again in ${wait} s`); break; }
        const l = manager.lobbies.get(m.lobby);
        if (c.lobby) { manager.post(c.lobby, { k: 'leave', cid: c.id, hard: true }); c.lobby = null; }
        if (retired && !(l?.engine && l.info.seats)) move(c, m.lobby);
        else if (!l) refuse(c, 'That lobby no longer exists');
        else enter(c, l, m.token, m.side, m.by);
        break;
      }
      case 'create': {
        if (c.lobby) { refuse(c, 'Leave your lobby first'); break; }
        if (retired) { move(c, null); break; }
        const wait = tired(c, 'create');
        if (wait !== null) { refuse(c, `You created too many lobbies. Again in ${wait} s`); break; }
        const l = manager.create({ name: m.name, host: c.name, hostIp: c.ip, era: m.era, sleds: m.sleds, countries: m.countries, max: m.max, map: m.map, private: m.private, bots: m.bots });
        if (typeof l === 'string') refuse(c, l);
        else enter(c, l);
        break;
      }
      case 'side': case 'vote': if (c.lobby && tired(c, m.t) === null) manager.post(c.lobby, { k: 'msg', cid: c.id, m }); break;
      case 'leave':
        if (c.lobby) manager.post(c.lobby, { k: 'leave', cid: c.id, hard: true });
        c.lobby = null;
        tell(c, { t: 'left' });
        browse(c);
        break;
      case 'act':
        if (c.lobby && c.acts.take()) manager.post(c.lobby, { k: 'msg', cid: c.id, m });
        break;
      default: if (c.lobby) manager.post(c.lobby, { k: 'msg', cid: c.id, m });
    }
  };
  const receive = (c: Conn, data: RawData, binary: boolean) => {
    const b = Buffer.isBuffer(data) ? data : Array.isArray(data) ? Buffer.concat(data) : Buffer.from(data);
    if (binary) {
      if (!c.inputs.take()) { strike(c, 0.1); return; }
      if (b[0] !== C_INPUT || b.length > 128) { strike(c); return; }
      if (c.lobby) manager.post(c.lobby, { k: 'input', cid: c.id, b: Uint8Array.from(b) });
      return;
    }
    if (!c.msgs.take()) { strike(c, 0.5); return; }
    const m = parseClientMsg(b.toString('utf8'));
    if (m) handle(c, m);
    else strike(c, 2);
  };

  const testOrder = (req: IncomingMessage, res: ServerResponse): void => {
    const parts: Buffer[] = [];
    req.on('data', (d: Buffer) => parts.push(d)).on('end', () => {
      const l = manager.lobbies.get(req.url!.slice('/__test/'.length));
      let o: TestOrder;
      try { o = JSON.parse(Buffer.concat(parts).toString('utf8')) as TestOrder; } catch { res.writeHead(400).end(); return; }
      if (l) manager.post(l, { k: 'test', o });
      res.writeHead(l ? 204 : 404).end();
    });
  };
  const http = createServer((req, res) => {
    if (req.url === '/healthz') { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify({ ok: true, uptime: Math.round(process.uptime()), ...health() })); return; }
    if (testHook && req.method === 'POST' && req.url?.startsWith('/__test/')) { testOrder(req, res); return; }
    if (book.handle(req, res)) return;
    serve(req, res).catch((e: unknown) => { log('[http]', e); book.trouble('A page request failed', e); if (!res.headersSent) res.writeHead(500); res.end(); });
  });
  http.on('clientError', (_e, s) => { if (s.writable) s.end('HTTP/1.1 400 Bad Request\r\n\r\n'); });
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_CLIENT_BYTES, perMessageDeflate: false });
  http.on('upgrade', (req, socket, head) => {
    const no = (line: string) => { socket.end(`HTTP/1.1 ${line}\r\nConnection: close\r\n\r\n`); };
    socket.on('error', () => socket.destroy());
    if ((req.url ?? '').split('?')[0] !== '/ws') { no('404 Not Found'); return; }
    const { ip, shared } = clientIp(req);
    if (closing || conns.size >= maxConnections) { if (!closing) book.refused('full'); no('503 Service Unavailable'); return; }
    if (!shared && (perIp.get(ip) ?? 0) >= perIpConnections) { book.refused('address'); no('429 Too Many Requests'); return; }
    wss.handleUpgrade(req, socket, head, (ws) => accept(ws, ip, shared));
  });
  const accept = (ws: WebSocket, ip: string, shared: boolean) => {
    const now = Date.now(), id = nextId++;
    const c: Conn = {
      id, ws, ip: shared ? `${ip}#${id}` : ip, name: 'Commander', hello: false, lobby: null, born: now, seenAt: now, ping: 0, busy: false, strikes: 0,
      inputs: new Bucket(75, 90), msgs: new Bucket(25, 50), acts: new Bucket(12, 24), lists: new Bucket(2.5, 30), patience: new Patience(),
    };
    conns.set(c.id, c);
    perIp.set(ip, (perIp.get(ip) ?? 0) + 1);
    ws.on('message', (d, bin) => { try { receive(c, d, bin); } catch (e) { log('[ws]', e); book.trouble('A message failed', e); strike(c, 5); } });
    ws.on('pong', (d) => {
      const sent = Number(d.toString()), rtt = performance.now() - sent;
      c.seenAt = Date.now();
      if (!Number.isFinite(sent) || rtt < 0 || rtt > 60_000) return;
      c.ping = c.ping ? c.ping + (rtt - c.ping) * (rtt < c.ping ? 0.6 : 0.25) : rtt;
      if (c.lobby) manager.post(c.lobby, { k: 'ping', cid: c.id, ms: c.ping });
    });
    ws.on('error', () => ws.terminate());
    ws.on('close', () => {
      conns.delete(c.id);
      book.depart(c.id);
      const n = (perIp.get(ip) ?? 1) - 1;
      if (n > 0) perIp.set(ip, n); else perIp.delete(ip);
      if (c.lobby) manager.post(c.lobby, { k: 'leave', cid: c.id, hard: false });
    });
    ws.ping(String(performance.now()));
  };
  const beat = setInterval(() => {
    const now = Date.now();
    for (const c of conns.values()) {
      if (now - c.seenAt > DEAD_MS || (!c.hello && now - c.born > HELLO_MS)) { c.ws.terminate(); continue; }
      if (retired && browsing(c) && now - c.born > LOST_MS) { move(c, null); continue; }
      c.strikes = Math.max(0, c.strikes - 1);
      if (c.busy && c.lobby && c.ws.bufferedAmount < BUSY_BYTES / 2) { c.busy = false; manager.post(c.lobby, { k: 'busy', cid: c.id, on: false }); }
      if (c.ws.readyState === 1) c.ws.ping(String(performance.now()));
    }
    if (retired && !conns.size && !manager.busy) retired();
  }, PING_MS);

  const stats = (): ServerStats => ({
    connections: conns.size, players: [...conns.values()].filter((c) => c.lobby).length, bytesOut,
    lobbies: [...manager.lobbies.values()].filter((l) => l.stats).map((l) => ({ id: l.id, players: l.info.players, ...l.stats! })),
  });
  /** An id is all it takes to enter a private lobby, so the public page must not show any. */
  const health = (): object => { const s = stats(); return testHook ? s : { ...s, lobbies: s.lobbies.map(({ id: _, ...l }) => l) }; };
  await new Promise<void>((ok, bad) => {
    http.once('error', bad);
    http.listen(o.port ?? 8788, o.host, () => { http.off('error', bad); ok(); });
  });
  const port = (http.address() as AddressInfo).port;
  book.open();
  log(`D Point server on http://localhost:${port}`);
  if (testHook) log('HULLDOWN_TEST is on: anyone can move vehicles and end battles. Never expose this server');
  return {
    port, manager, stats,
    retire() {
      const empty = new Promise<void>((ok) => { retired = ok; });
      book.retire();
      const lobbies = manager.retire();
      for (const c of conns.values()) if (browsing(c)) move(c, null);
      return { lobbies, empty };
    },
    adopt(lobbies) { manager.adopt(lobbies); },
    async close() {
      if (closing) return;
      closing = true;
      clearInterval(beat);
      if (listTimer) clearTimeout(listTimer);
      for (const c of conns.values()) {
        if (retired) { move(c, c.lobby?.id ?? null); continue; }
        tell(c, { t: 'refuse', reason: 'The server is restarting', fatal: true });
        c.ws.close(1001, 'restart');
      }
      await new Promise((r) => setTimeout(r, conns.size ? 150 : 0));
      for (const c of conns.values()) c.ws.terminate();
      await book.close();
      await manager.close();
      wss.close();
      http.closeAllConnections();
      await new Promise<void>((r) => http.close(() => r()));
    },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = await startServer({ port: Number(process.env.PORT) || 8788, host: process.env.HOST }).catch((e: NodeJS.ErrnoException) => {
    console.error(e.code === 'EADDRINUSE' ? `Port ${process.env.PORT ?? 8788} is already in use. Close the other server or set PORT to another number.` : e);
    process.exit(1);
  });
  const stop = () => {
    setTimeout(() => process.exit(0), 3000).unref();
    void server.close().then(() => process.exit(0));
  };
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(s, stop);
  process.on('message', (m) => { if (m === 'stop') stop(); });
}
