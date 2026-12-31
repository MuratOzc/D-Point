import type { BotFill, LobbyInfo } from '../core/types/lobby.ts';
import type { Era, MapId, Team } from '../core/types/ids.ts';
import type { Spam } from '../core/types/input.ts';
import type { GameMap } from '../world/map.ts';
import { SMALL, type Battlefield } from '../world/maps/small.ts';
import { VERSION } from '../core/version.ts';
import { myId } from './person.ts';
import { DATA_HASH, PROTOCOL, RESUME_S, inviteQuery, invitedTo, type Ballot, type ClientMsg, type InviteLink, type LobbySeat, type ServerMsg } from './protocol.ts';
import type { Wish } from './sides.ts';
import { NetSession, type MatchMsg, type NetLink } from './link.ts';
import { OnlineSession } from './session.ts';

export { NetSession, inviteQuery, invitedTo, type InviteLink };
export type NetStatus = 'offline' | 'connecting' | 'online' | 'lost';
export type MapLoader = (id: MapId, era: Era, field?: Battlefield) => Promise<GameMap>;

export interface SocketLike {
  binaryType: string;
  readonly readyState: number;
  onopen: ((e: never) => void) | null;
  onclose: ((e: never) => void) | null;
  onerror: ((e: never) => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  send(d: string | Uint8Array<ArrayBuffer>): void;
  close(): void;
}
export interface LobbyClientOptions { url?: string; socket?: (url: string) => SocketLike; }

const OPEN = 1, CONNECT_MS = 8000, JOIN_MS = 12_000, SILENT_MS = 9000;
const RETRY_MS = [400, 800, 1500, 2500, 4000, 6000, 10_000];
const SEAT_KEY = 'hulldown.seat';

const defaultUrl = () => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
interface Seat { lobby: string; token: string; }
const seatStore = {
  get() {
    try { return typeof sessionStorage === 'undefined' ? null : (JSON.parse(sessionStorage.getItem(SEAT_KEY) ?? 'null') as Seat | null); } catch { return null; }
  },
  set(s: Seat | null) {
    try { if (typeof sessionStorage !== 'undefined') { if (s) sessionStorage.setItem(SEAT_KEY, JSON.stringify(s)); else sessionStorage.removeItem(SEAT_KEY); } } catch { }
  },
};
export interface NewLobby { name: string; era: Era; sleds?: boolean; countries?: boolean; max: number; map: MapId | null; private: boolean; bots: BotFill; }
interface Joining { ok(m: MatchMsg): void; fail(e: Error): void; }

export class LobbyClient {
  onStatus: ((s: NetStatus) => void) | null = null;
  onLobbies: ((l: LobbyInfo[]) => void) | null = null;
  onLobby: ((l: LobbySeat | null) => void) | null = null;
  onBallot: ((b: Ballot | null) => void) | null = null;
  onMoved: ((lobby: string) => void) | null = null;
  onWait: ((what: Spam, s: number) => void) | null = null;
  private readonly url: string | null;
  private readonly makeSocket: (url: string) => SocketLike;
  private ws: SocketLike | null = null;
  private wanted = false;
  private online = false;
  private callsign = 'Commander';
  private status: NetStatus = 'offline';
  private tries = 0;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private watch: ReturnType<typeof setTimeout> | null = null;
  private refused = false;
  lastError: string | null = null;
  private lastPacket = 0;

  private waiting: { ok: () => void; bad: (e: Error) => void }[] = [];
  private joining: Joining | null = null;
  private match: MatchMsg | null = null;
  private session: OnlineSession | null = null;
  private loadMap: MapLoader | null = null;
  private seat: Seat | null = null;
  private lostAt = 0;
  private side: Team | null = null;
  private wake: (() => void) | null = null;

  constructor(o: LobbyClientOptions = {}) {
    this.url = o.url ?? null;
    this.makeSocket = o.socket ?? ((url) => new WebSocket(url) as unknown as SocketLike);
    if (typeof addEventListener === 'function') addEventListener('online', () => this.hurry());
  }

  connect(callsign: string) {
    this.callsign = callsign;
    this.wanted = true;
    this.refused = false;
    if (this.online) { this.send({ t: 'name', name: callsign }); this.send({ t: 'list' }); this.setStatus('online'); return; }
    this.tries = 0;
    if (!this.ws) this.open();
  }
  disconnect() {
    this.wanted = false;
    this.clearTimers();
    this.dropSocket();
    this.setStatus('offline');
  }
  refresh() { if (this.online) this.send({ t: 'list' }); else this.hurry(); }
  whenOnline(): Promise<void> {
    if (this.online) return Promise.resolve();
    return new Promise((ok, bad) => { this.waiting.push({ ok, bad }); });
  }
  kick(playerId: string) { this.send({ t: 'kick', player: playerId }); }
  join(lobbyId: string, loadMap: MapLoader, side: Wish = 'auto', by: string | null = null): Promise<NetSession> {
    const old = seatStore.get();
    return this.enter({ t: 'join', lobby: lobbyId, token: old?.lobby === lobbyId ? old.token : null, side, by }, loadMap);
  }
  create(o: NewLobby, loadMap: MapLoader): Promise<NetSession> { return this.enter({ t: 'create', ...o }, loadMap); }

  private async enter(m: ClientMsg, loadMap: MapLoader): Promise<NetSession> {
    if (!this.online) throw new Error(this.lastError ?? 'Not connected to the server');
    if (this.joining) throw new Error('Already joining a lobby');
    this.retire();
    this.loadMap = loadMap;
    this.send(m);
    await this.awaitMatch();
    try { return await this.begin(); } catch (e) { this.link.leave(); throw e; }
  }
  private awaitMatch() {
    return new Promise<MatchMsg>((ok, bad) => {
      const timer = setTimeout(() => fail(new Error('The server did not answer. Try again')), JOIN_MS);
      const fail = (e: Error) => { clearTimeout(timer); this.joining = null; bad(e); };
      this.joining = { ok: (x) => { clearTimeout(timer); this.joining = null; ok(x); }, fail };
    });
  }
  private async begin(): Promise<NetSession> {
    for (;;) {
      const m = this.match;
      if (!m || !this.loadMap) throw new Error(this.lastError ?? 'Left the lobby');
      const map = await this.loadMap(m.map, m.era, m.small ? SMALL[m.map] : undefined);
      if (this.match !== m) continue;
      const s = new OnlineSession(map, m, this.link);
      this.session = s;
      if (this.online) this.send({ t: 'ready', match: m.match, map: map.print });
      while (!s.initialised && this.match === m) await new Promise<void>((r) => { this.wake = r; });
      if (this.match === m) return s;
    }
  }
  private readonly link: NetLink = {
    send: (m) => this.send(m),
    sendBytes: (b) => { if (this.online && this.ws?.readyState === OPEN) this.ws.send(b); },
    leave: () => { this.send({ t: 'leave' }); this.forget(); },
  };
  private setMatch(m: MatchMsg | null) {
    this.match = m;
    this.onBallot?.(null);
    this.wake?.();
    this.wake = null;
  }
  private retire() {
    if (this.session) this.session.superseded = true;
    this.session = null;
  }
  private forget() {
    this.retire();
    this.seat = this.side = null;
    seatStore.set(null);
    this.setMatch(null);
    this.onLobby?.(null);
  }

  /** While an update goes on two versions run: the one that holds our seat is found by its number. */
  private address() { return `${this.url ?? defaultUrl()}${this.seat ? `?v=${encodeURIComponent(VERSION.split(' ')[0]!)}` : ''}`; }
  private open() {
    this.clearTimers();
    this.setStatus(this.status === 'lost' ? 'lost' : 'connecting');
    let ws: SocketLike;
    try { ws = this.makeSocket(this.address()); } catch { this.closed(); return; }
    this.ws = ws;
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => { if (this.ws === ws) ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL, data: DATA_HASH, name: this.callsign, who: myId() } satisfies ClientMsg)); };
    ws.onmessage = (e) => { if (this.ws === ws) this.receive(e.data); };
    ws.onerror = () => { if (this.ws === ws) this.dropSocket(true); };
    ws.onclose = () => { if (this.ws === ws) this.dropSocket(true); };
    this.watch = setTimeout(() => { if (this.ws === ws && !this.online) this.dropSocket(true); }, CONNECT_MS);
  }
  private hangUp() {
    const ws = this.ws;
    this.ws = null;
    if (ws) { ws.onopen = ws.onclose = ws.onerror = ws.onmessage = null; try { ws.close(); } catch { } }
  }
  private moved(lobby: string | null) {
    this.hangUp();
    this.clearTimers();
    this.online = false;
    this.tries = 0;
    if (lobby === null) { this.open(); return; }
    this.wanted = false;
    this.onMoved?.(lobby);
  }
  private dropSocket(retry = false) {
    this.hangUp();
    if (retry) this.closed();
    else { this.online = false; this.end('Disconnected'); this.answered(); }
  }
  private closed() {
    const was = this.online;
    this.online = false;
    if (this.watch) { clearTimeout(this.watch); this.watch = null; }
    this.joining?.fail(new Error('Connection to the server was lost'));
    this.answered();
    if (!this.wanted || this.refused) { this.end(this.lastError ?? 'Disconnected'); this.setStatus('lost'); return; }
    if (this.seat) {
      if (was || !this.lostAt) {
        this.lostAt = performance.now();
        this.tries = 0;
        if (this.session) { this.session.reconnecting = true; this.session.notice('Connection lost. Reconnecting', 'bad'); }
      } else if (performance.now() - this.lostAt > RESUME_S * 1000) this.end('Connection to the server was lost');
    }
    this.setStatus('lost');
    const wait = RETRY_MS[Math.min(this.tries++, RETRY_MS.length - 1)] * (0.8 + Math.random() * 0.4);
    this.retry = setTimeout(() => this.open(), this.seat ? Math.min(wait, 3000) : wait);
  }
  private hurry() { if (this.wanted && !this.ws) { this.tries = 0; this.open(); } }
  private clearTimers() {
    if (this.retry) clearTimeout(this.retry);
    if (this.watch) clearTimeout(this.watch);
    this.retry = this.watch = null;
  }
  private setStatus(s: NetStatus) {
    if (s === this.status) return;
    this.status = s;
    this.onStatus?.(s);
  }
  private answered() {
    const list = this.waiting;
    this.waiting = [];
    for (const w of list) if (this.online) w.ok(); else w.bad(new Error(this.lastError ?? 'The server did not answer. Check your connection, then try again'));
  }
  private send(m: ClientMsg) { if (this.online && this.ws?.readyState === OPEN) this.ws.send(JSON.stringify(m)); }
  private end(reason: string) {
    const s = this.session;
    this.lostAt = 0;
    this.lastError = reason;
    this.forget();
    s?.onLost?.(reason);
  }

  private receive(data: unknown) {
    this.lastPacket = performance.now();
    if (typeof data !== 'string') { if (data instanceof ArrayBuffer) this.session?.bytes(data); return; }
    const m = JSON.parse(data) as ServerMsg;
    switch (m.t) {
      case 'hi':
        this.online = true;
        this.lastError = null;
        this.tries = 0;
        this.clearTimers();
        this.setStatus('online');
        this.answered();
        this.watchdog();
        if (this.seat) this.send({ t: 'join', lobby: this.seat.lobby, token: this.seat.token, side: this.side ?? 'auto', by: null });
        break;
      case 'lobbies': { const heardAt = performance.now(); this.onLobbies?.(m.list.map((l) => ({ ...l, heardAt }))); break; }
      case 'moved': this.moved(m.lobby); break;
      case 'refuse':
        if (!this.online && this.seat) { this.moved(this.seat.lobby); break; }
        if (!this.online) { this.refused = true; this.lastError = m.reason; this.onLobbies?.([]); }
        if (this.joining) this.joining.fail(new Error(m.reason));
        else if (m.fatal || this.lostAt) this.end(m.reason);
        break;
      case 'left': break;
      case 'wait':
        this.onWait?.(m.what, m.s);
        if (m.what === 'name') setTimeout(() => this.send({ t: 'name', name: this.callsign }), m.s * 1000);
        break;
      case 'lobby': this.side = m.l.side; this.onLobby?.(m.l); break;
      case 'ballot': this.onBallot?.(m.b); break;
      case 'match': this.gotMatch(m); break;
      default:
        this.session?.receive(m);
        if (m.t === 'init') { this.wake?.(); this.wake = null; }
    }
  }
  private gotMatch(m: MatchMsg) {
    const s = this.session, resuming = this.lostAt > 0, before = this.match;
    if (!this.joining && !this.seat) return;
    this.seat = { lobby: m.lobby, token: m.token };
    seatStore.set(this.seat);
    this.lostAt = 0;
    if (this.joining) { this.match = m; this.joining.ok(m); return; }
    if (resuming && before && m.resumed && before.match === m.match && before.me === m.me && before.map === m.map) {
      if (s) { this.send({ t: 'ready', match: m.match, map: s.map.print }); s.notice('Reconnected', 'good'); }
      return;
    }
    this.setMatch(m);
    if (!s?.initialised) return;
    this.retire();
    const next = this.begin();
    if (s.onRestart) s.onRestart(next);
    else next.catch(() => {});
  }
  private watchdog() {
    const due = performance.now() + 2000;
    this.watch = setTimeout(() => {
      if (!this.online) return;
      const now = performance.now();
      // Time the page was frozen is no silence: what came meanwhile is read only after this.
      this.lastPacket = Math.min(now, this.lastPacket + Math.max(0, now - due));
      if (this.session?.initialised && now - this.lastPacket > SILENT_MS) this.dropSocket(true);
      else this.watchdog();
    }, 2000);
  }
}
