import { randomBytes, randomInt } from 'node:crypto';
import { setFlagsFromString } from 'node:v8';
import { Worker } from 'node:worker_threads';
import type { BattleSize, BotFill, LobbyInfo } from '../src/core/types/lobby.ts';
import type { Era, MapId } from '../src/core/types/ids.ts';
import { blocsFor } from '../src/content/blocs.ts';
import { MAPS } from '../src/world/maps/list.ts';
import { WARMUP_S } from '../src/battle/match/consts.ts';
import { TEAMS } from '../src/net/sides.ts';
import { ROUND, SIZES } from '../src/battle/match/size.ts';
import { runRoom, type RoomRunner } from './runner.ts';
import type { BattleNote } from './stats/battle.ts';
import { stakesOf, type FromRoom, type Payload, type RoomInfo, type RoomOptions, type RoomStats, type ToRoom } from './roomTypes.ts';

setFlagsFromString('--expose-gc');

/** How long a lobby outlives its last player: long enough for an invite link to a private one to stay useful. */
const IDLE_MS = 120_000, EMPTY_MS = 5_000, PRIVATE_MS = 300_000;
/** Longer than a battle: its players come only when theirs on the old version has ended. */
const HELD_MS = 40 * 60_000;

export interface Lobby {
  id: string;
  name: string;
  host: string;
  hostIp: string;
  era: Era;
  sleds?: boolean;
  countries?: boolean;
  max: number;
  map: MapId | null;
  first?: MapId;
  private: boolean;
  official: boolean;
  size?: BattleSize;
  heardAt: number;
  bots: BotFill;
  info: RoomInfo;
  stats: RoomStats | null;
  engine: Engine | null;
  emptyAt: number;
  heldTill?: number;
}
export type Carried = Pick<Lobby, 'id' | 'name' | 'host' | 'hostIp' | 'era' | 'sleds' | 'countries' | 'max' | 'map' | 'private' | 'bots'>;
interface Engine { post(m: ToRoom): void; stop(): unknown; runner: RoomRunner | null; }
export interface LobbyHooks {
  out(lobby: Lobby, cids: number[], data: Payload): void;
  drop(lobby: Lobby, cid: number, reason: string): void;
  crashed(lobby: Lobby, why: unknown): void;
  note(lobby: Lobby, n: BattleNote | null): void;
  changed(): void;
}
export interface LobbyConfig { threads: boolean; maxCustom: number; perIp: number; bots?: BotFill; countries?: boolean; tickets?: number; durationS?: number; warmupS?: number; origin?: string; }

const shape = ({ clock: _, tickets: __, ...rest }: RoomInfo) => JSON.stringify(rest);
const ERAS: { era: Era; name: string }[] = [{ era: 'ww2', name: 'Second World War' }, { era: 'modern', name: 'Modern' }];
interface Official { id: string; name: string; era: Era; size: BattleSize; max: number; sleds?: boolean; first?: MapId; }
const OFFICIAL: readonly Official[] = [
  ...SIZES.flatMap((size, si) => ERAS.map(({ era, name }, ei): Official => ({ id: `official-${si * ERAS.length + ei + 1}`, name: `${name}, ${size} v ${size}`, era, size, max: size * 2 }))),
  { id: 'official-sleds', name: 'Sleds only, 12 v 12', era: 'ww2', size: 12, max: 24, sleds: true, first: 'snow' },
];

export class LobbyManager {
  readonly lobbies = new Map<string, Lobby>();
  private readonly cfg: LobbyConfig;
  private readonly hooks: LobbyHooks;
  private readonly sweep: NodeJS.Timeout;

  constructor(cfg: LobbyConfig, hooks: LobbyHooks) {
    this.cfg = cfg;
    this.hooks = hooks;
    for (const o of OFFICIAL) this.add({ ...o, host: 'Official', hostIp: '', map: null, private: false, official: true, bots: cfg.bots ?? 'mixed', countries: cfg.countries ?? true });
    this.sweep = setInterval(() => this.clean(), 1000);
    this.sweep.unref();
  }
  private add(o: Pick<Lobby, 'id' | 'name' | 'host' | 'hostIp' | 'era' | 'sleds' | 'countries' | 'max' | 'map' | 'first' | 'private' | 'official' | 'bots' | 'size'>): Lobby {
    const l: Lobby = { ...o, info: this.blank(o), stats: null, engine: null, emptyAt: Date.now(), heardAt: Date.now() };
    this.lobbies.set(l.id, l);
    return l;
  }
  private blank(l: Pick<Lobby, 'map' | 'first' | 'max' | 'bots' | 'era' | 'sleds' | 'countries' | 'size'>): RoomInfo {
    const first = l.map ?? l.first ?? this.rareMap(), t = stakesOf({ ...l, tickets: this.cfg.tickets }, first).tickets;
    return { players: 0, seats: 0, sides: { blue: [], red: [] }, tickets: { blue: t, red: t }, phase: 'warmup', clock: this.cfg.warmupS ?? (l.size ? ROUND[l.size].musterS : WARMUP_S), map: first, host: null, ...(l.countries && !l.sleds && { blocs: blocsFor(l.era, TEAMS[randomInt(2)]) }) };
  }
  private rareMap(): MapId {
    const played = [...[...this.lobbies.values()].map((l) => l.info.map), ...OFFICIAL.filter((o) => o.first && !this.lobbies.has(o.id)).map((o) => o.first!)], times = MAPS.map((m) => played.filter((id) => id === m.id).length), least = MAPS.filter((_, i) => times[i] === Math.min(...times));
    return least[randomInt(least.length)].id;
  }
  create(o: { name: string; host: string; hostIp: string; era: Era; sleds?: boolean; countries?: boolean; max: number; map: MapId | null; private: boolean; bots?: BotFill }): Lobby | string {
    const custom = [...this.lobbies.values()].filter((l) => !l.official && (l.engine || !l.heldTill));
    if (custom.length >= this.cfg.maxCustom) return 'The server has no room for another lobby right now';
    if (custom.filter((l) => l.hostIp === o.hostIp).length >= this.cfg.perIp) return 'You already host the maximum number of lobbies';
    const l = this.add({ ...o, id: randomBytes(9).toString('base64url'), name: o.name || `${o.host}'s battle`, official: false, bots: o.bots ?? 'off' });
    l.info.seats = 1;
    this.hooks.changed();
    return l;
  }
  get busy(): boolean { return [...this.lobbies.values()].some((l) => l.engine && l.info.seats > 0); }
  retire(): Carried[] {
    for (const l of this.lobbies.values()) if (l.engine) this.post(l, { k: 'retire' });
    return [...this.lobbies.values()].filter((l) => !l.official).map(({ id, name, host, hostIp, era, sleds, countries, max, map, private: closed, bots }) => ({ id, name, host, hostIp, era, sleds, countries, max, map, private: closed, bots }));
  }
  adopt(list: readonly Carried[]) {
    for (const o of list) if (!this.lobbies.has(o.id)) this.add({ ...o, official: false }).heldTill = Date.now() + HELD_MS;
    this.hooks.changed();
  }
  private run(l: Lobby) { return (l.engine ??= this.start(l)); }
  post(l: Lobby, m: ToRoom) {
    if (!l.engine && m.k !== 'join') return;
    const engine = this.run(l);
    if (m.k === 'join') l.emptyAt = Infinity;
    engine.post(m);
  }
  private start(l: Lobby) {
    const { tickets, durationS, warmupS, origin = null } = this.cfg;
    const options: RoomOptions = { id: l.id, name: l.name, official: l.official, private: l.private, era: l.era, sleds: l.sleds, blocs: l.info.blocs, max: l.max, size: l.size, bots: l.bots, map: l.map, first: l.info.map, origin, tickets, durationS, warmupS, ...(l.heldTill && { owner: l.hostIp }) };
    const receive = (m: FromRoom) => {
      if (l.engine !== engine) return;
      if (m.k === 'out') for (const [cids, data] of m.list) this.hooks.out(l, cids, data);
      else if (m.k === 'drop') {
        if (!l.info.seats && l.emptyAt === Infinity) l.emptyAt = Date.now();
        this.hooks.drop(l, m.cid, m.reason);
      }
      else {
        const before = shape(l.info);
        l.info = m.i;
        l.heardAt = Date.now();
        l.host = m.i.host ?? l.host;
        l.stats = m.s;
        this.hooks.note(l, m.n);
        if (m.i.seats) l.emptyAt = Infinity;
        else if (l.emptyAt === Infinity) l.emptyAt = Date.now();
        if (before !== shape(m.i)) this.hooks.changed();
      }
    };
    let engine: Engine;
    if (!this.cfg.threads) {
      const runner = runRoom(options, (m) => queueMicrotask(() => receive(m)));
      engine = { post: (m) => runner.receive(m), stop: () => runner.stop(), runner };
      return engine;
    }
    const w = new Worker(new URL('./roomWorker.ts', import.meta.url), { workerData: options, name: `lobby ${l.id}` });
    engine = { post: (m) => w.postMessage(m), stop: () => w.terminate(), runner: null };
    const down = (why: unknown): void => {
      if (l.engine !== engine) return;
      console.error(`[lobby ${l.id}]`, why);
      l.engine = null;
      l.info = this.blank(l);
      l.emptyAt = Date.now();
      this.hooks.crashed(l, why);
      this.hooks.changed();
    };
    w.on('message', receive);
    w.on('error', down);
    w.on('exit', (code) => down(`worker exited with code ${code}`));
    return engine;
  }
  private clean() {
    const now = Date.now();
    for (const l of this.lobbies.values()) {
      const empty = now - l.emptyAt;
      if (l.engine && empty > (l.official ? IDLE_MS : EMPTY_MS)) this.stop(l, l.emptyAt);
      if (!l.official && now > (l.heldTill ?? 0) && empty > (l.private ? PRIVATE_MS : EMPTY_MS)) { this.lobbies.delete(l.id); this.hooks.changed(); }
    }
  }
  private stop(l: Lobby, emptyAt: number): void {
    const e = l.engine;
    l.engine = null;
    l.stats = null;
    l.info = this.blank(l);
    l.emptyAt = emptyAt;
    void e?.stop();
    this.hooks.changed();
  }
  list(): LobbyInfo[] {
    return [...this.lobbies.values()].filter((l) => !l.private).map((l) => ({
      id: l.id, name: l.name, host: l.host, map: l.map, playing: l.info.map, era: l.era, ...(l.sleds && { sleds: true }), ...(l.info.blocs && { blocs: l.info.blocs }), players: l.info.seats, max: l.max, sides: l.info.sides, bots: l.bots, tickets: l.info.tickets, official: l.official, ...(l.size && { size: l.size }), phase: l.info.phase, ...((!l.info.seats || l.info.waits) && { asleep: true }), clock: Math.max(0, l.info.clock - (l.info.seats && !l.info.waits && l.info.clock ? Math.round((Date.now() - l.heardAt) / 1000) : 0)),
    }));
  }
  async close() {
    clearInterval(this.sweep);
    const all = [...this.lobbies.values()].map((l) => l.engine);
    for (const l of this.lobbies.values()) l.engine = null;
    this.lobbies.clear();
    await Promise.all(all.map((e) => e?.stop()));
  }
}
